const { describe, test, assert } = require('../test-framework');
const { encodeCursor, decodeCursor } = require('../../utils/cursorCodec');
const { computeWeakEtag, checkConditionalEtag } = require('../../utils/etagHelper');
const { withFarmHashChainLock, _getActiveLockCount } = require('../../services/hashChain.service');
const { recordDlpAccess, resetDlpBuckets } = require('../../services/dlpGuard.service');
const { encryptField, decryptField } = require('../../utils/cryptoVault');
const { HKDF_DOMAINS } = require('../../constants/security.constants');

describe('Suite 38: Keyset Cursor Pagination, ETag 304, Zero-Leak Hash-Chain Lock & Perf Budget', () => {
  test('38.1 encodeCursor/decodeCursor prevents tampering and iterates datasets without duplicates or skips on concurrent inserts', () => {
    const secret = 'cursor-hmac-secret-tanbao-2026-32bytes';
    const token = encodeCursor({ d: '2026-11-30', id: 42 }, secret);
    const decoded = decodeCursor(token, secret);
    assert.deepStrictEqual(decoded, { d: '2026-11-30', id: 42 });

    const parts = token.split('.');
    const badSig = parts[0] + '.tamperedSignature';
    assert.strictEqual(decodeCursor(badSig, secret), null);
    assert.strictEqual(decodeCursor(token, 'wrong-secret-minimum-16chars'), null);

    const rows = Array.from({ length: 50 }, (_, idx) => ({ id: 50 - idx, ts: 1000 - idx }));
    const fetchPage = (cursorToken, limit = 15) => {
      const c = cursorToken ? decodeCursor(cursorToken, secret) : null;
      const filtered = c
        ? rows.filter(r => r.ts < c.ts || (r.ts === c.ts && r.id < c.id))
        : rows;
      const page = filtered.slice(0, limit);
      const last = page[page.length - 1];
      const nextCursor = page.length === limit && last ? encodeCursor({ ts: last.ts, id: last.id }, secret) : null;
      return { page, nextCursor };
    };

    const collected = [];
    const p1 = fetchPage(null, 20);
    collected.push(...p1.page);

    rows.unshift({ id: 51, ts: 1001 }, { id: 52, ts: 1002 });

    let cur = p1.nextCursor;
    while (cur) {
      const nextP = fetchPage(cur, 20);
      collected.push(...nextP.page);
      cur = nextP.nextCursor;
    }

    assert.strictEqual(collected.length, 50);
    const uniqueIds = new Set(collected.map(r => r.id));
    assert.strictEqual(uniqueIds.size, 50);
  });

  test('38.2 etagHelper generates deterministic weak ETags and signals 304 matches', () => {
    const payload = { farmId: 1, totalPlants: 120, updated: '2026-11-30' };
    const etag1 = computeWeakEtag(payload);
    const etag2 = computeWeakEtag(payload);
    assert.ok(etag1.startsWith('W/"'));
    assert.strictEqual(etag1, etag2);

    const headers = {};
    const hit = checkConditionalEtag(
      { headers: { 'if-none-match': etag1 } },
      { setHeader(k, v) { headers[k] = v; } },
      payload
    );
    assert.strictEqual(hit.matched, true);
    assert.strictEqual(headers.ETag, etag1);

    const miss = checkConditionalEtag(
      { headers: { 'if-none-match': 'W/"stale-tag"' } },
      { setHeader() {} },
      payload
    );
    assert.strictEqual(miss.matched, false);
  });

  test('38.3 hashChain.service serializes concurrent locks, leaks zero Map entries, and uses pg_advisory_xact_lock with DB client', async () => {
    const order = [];
    await Promise.all([
      withFarmHashChainLock('farm:99', async () => {
        order.push('start-1');
        await new Promise(r => setTimeout(r, 15));
        order.push('end-1');
      }),
      withFarmHashChainLock('farm:99', async () => {
        order.push('start-2');
        order.push('end-2');
      })
    ]);
    assert.deepStrictEqual(order, ['start-1', 'end-1', 'start-2', 'end-2']);

    for (let i = 0; i < 500; i++) {
      await withFarmHashChainLock(`ephemeral-farm:${i}`, async () => i);
    }
    assert.strictEqual(_getActiveLockCount(), 0);

    const queries = [];
    const mockDbClient = {
      async query(sql, params) {
        queries.push({ sql, params });
        return { rows: [] };
      }
    };
    const dbRes = await withFarmHashChainLock('farm:7', async () => 'locked-ok', mockDbClient);
    assert.strictEqual(dbRes, 'locked-ok');
    assert.ok(queries[0].sql.includes('pg_advisory_xact_lock(hashtextextended($1, 0))'));
    assert.strictEqual(queries[0].params[0], 'farm:7');
  });

  test('38.4 Performance budget gate: combined middleware/crypto/DLP/cursor pipeline averages < 2ms per op', async () => {
    resetDlpBuckets();
    const keyRing = { activeKid: 'k1', keys: { k1: 'perf-budget-key-tanbao-iso-2026-32bytes' } };
    const cursorSecret = 'perf-budget-cursor-secret-32bytes';

    const iterations = 200;
    const start = performance.now();
    for (let i = 0; i < iterations; i++) {
      await recordDlpAccess(`user:${i % 5}`, String(i % 3), 300000);
      const token = encodeCursor({ id: i }, cursorSecret);
      decodeCursor(token, cursorSecret);
      const enc = encryptField('0909000111', { domain: HKDF_DOMAINS.PII, aad: `u:${i}`, keyRing });
      decryptField(enc, { domain: HKDF_DOMAINS.PII, aad: `u:${i}`, keyRing });
      computeWeakEtag({ i });
    }
    const avgMs = (performance.now() - start) / iterations;
    assert.ok(avgMs < 2, `Expected < 2ms per pipeline op, got ${avgMs.toFixed(3)}ms`);
    resetDlpBuckets();
  });
});
