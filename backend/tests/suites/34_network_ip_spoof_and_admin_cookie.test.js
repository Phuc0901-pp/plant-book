const jwt = require('jsonwebtoken');
const { describe, test, assert } = require('../test-framework');
const { extractTrustedClientIp } = require('../../middleware/clientIp');
const { isOriginAllowed, securityHeaders } = require('../../middleware/securityHeaders');
const { shouldAutoRevoke, recordDlpAccess, resetDlpBuckets } = require('../../services/dlpGuard.service');
const { extractAuthCredential, generateCsrfToken, clearAuthL1Cache } = require('../../services/authSession.service');

describe('Suite 34: Network IP Anti-Spoof, Admin HttpOnly Cookie + CSRF, DLP Production & CORS', () => {
  test('34.1 extractTrustedClientIp blocks X-Forwarded-For spoofing from untrusted public peers & leftmost proxy spoofs', () => {
    const directSpoof = extractTrustedClientIp({
      ip: '203.0.113.9',
      headers: { 'x-forwarded-for': '127.0.0.1' }
    });
    assert.strictEqual(directSpoof, '203.0.113.9');

    const multiHopSpoof = extractTrustedClientIp({
      ip: '127.0.0.1',
      headers: { 'x-forwarded-for': '127.0.0.1, 203.0.113.45' }
    });
    assert.strictEqual(multiHopSpoof, '203.0.113.45');

    const trustedSingleHop = extractTrustedClientIp({
      ip: '127.0.0.1',
      headers: { 'x-forwarded-for': '203.113.10.99' }
    });
    assert.strictEqual(trustedSingleHop, '203.113.10.99');
  });

  test('34.2 authMiddleware authenticates Admin HttpOnly cookie and enforces Double-Submit CSRF on mutating methods', async () => {
    clearAuthL1Cache();
    const prevSecret = process.env.JWT_SECRET;
    process.env.JWT_SECRET = 'suite34_zero_trust_jwt_secret_min_32_chars';

    const dbPath = require.resolve('../../config/db');
    const authMwPath = require.resolve('../../middleware/auth');
    const origDb = require.cache[dbPath];
    const origAuthMw = require.cache[authMwPath];

    try {
      require.cache[dbPath] = {
        id: dbPath,
        filename: dbPath,
        loaded: true,
        exports: {
          async query() {
            return {
              rows: [{
                id: 9,
                email: 'admin@tanbao.vn',
                role: 'admin',
                sub_role: 'farm_owner',
                full_name: 'Admin',
                farm_id: 1,
                token_version: 1
              }]
            };
          }
        }
      };

      delete require.cache[authMwPath];
      const authMw = require('../../middleware/auth');
      const token = jwt.sign({ id: 9, role: 'admin', tv: 1 }, process.env.JWT_SECRET, { expiresIn: '30m' });
      const csrf = generateCsrfToken();

      const getCred = extractAuthCredential({
        method: 'GET',
        headers: { cookie: `pb_admin_session=${token}; pb_csrf=${csrf}` }
      });
      assert.strictEqual(getCred.source, 'cookie');
      assert.strictEqual(getCred.csrfValid, true);

      let getPassed = false;
      await authMw(
        { method: 'GET', headers: { cookie: `pb_admin_session=${token}` } },
        { status() { throw new Error('Should not fail GET'); } },
        () => { getPassed = true; }
      );
      assert.strictEqual(getPassed, true);

      let csrfBlocked = null;
      await authMw(
        { method: 'POST', headers: { cookie: `pb_admin_session=${token}; pb_csrf=${csrf}` } },
        { statusCode: 200, status(c) { this.statusCode = c; return this; }, json(p) { csrfBlocked = { status: this.statusCode, body: p }; return this; } },
        () => { throw new Error('POST without X-CSRF-Token must be blocked'); }
      );
      assert.strictEqual(csrfBlocked.status, 403);
      assert.strictEqual(csrfBlocked.body.code, 'CSRF_TOKEN_INVALID');

      let postPassed = false;
      await authMw(
        { method: 'POST', headers: { cookie: `pb_admin_session=${token}; pb_csrf=${csrf}`, 'x-csrf-token': csrf } },
        { status() { throw new Error('Valid CSRF should pass'); } },
        () => { postPassed = true; }
      );
      assert.strictEqual(postPassed, true);
    } finally {
      if (origDb) require.cache[dbPath] = origDb; else delete require.cache[dbPath];
      if (origAuthMw) require.cache[authMwPath] = origAuthMw; else delete require.cache[authMwPath];
      if (prevSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = prevSecret;
      clearAuthL1Cache();
    }
  });

  test('34.3 Production CORS blocks localhost, CSP strips unsafe-eval, and DLP auto-revoke defaults true in production', async () => {
    assert.strictEqual(isOriginAllowed('http://localhost:3000', { NODE_ENV: 'development' }), true);
    assert.strictEqual(isOriginAllowed('http://localhost:3000', { NODE_ENV: 'production' }), false);
    assert.strictEqual(isOriginAllowed('https://tanbaocorp.vn', { NODE_ENV: 'production' }), true);

    const hdrs = {};
    securityHeaders({ secure: true, headers: {} }, { setHeader(k, v) { hdrs[k] = v; } }, () => {});
    assert.strictEqual(hdrs['Content-Security-Policy'].includes('unsafe-eval'), false);

    assert.strictEqual(shouldAutoRevoke({ NODE_ENV: 'production' }), true);
    assert.strictEqual(shouldAutoRevoke({ NODE_ENV: 'production', DLP_AUTO_REVOKE: 'false' }), false);
    assert.strictEqual(shouldAutoRevoke({ NODE_ENV: 'development' }), false);

    resetDlpBuckets();
    const mockRedis = {
      async eval() { return [31, 2]; }
    };
    const luaRes = await recordDlpAccess('user:9', '10', 300000, Date.now(), mockRedis);
    assert.strictEqual(luaRes.backend, 'redis_lua');
    assert.strictEqual(luaRes.bulkOpsCount, 31);
    assert.strictEqual(luaRes.distinctFarmsCount, 2);
  });
});
