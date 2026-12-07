const { describe, it, expect } = require('../test-framework');
const { suggestCompleteGs1Code } = require('../../modules/gs1/gs1.checkdigit');
const { serializePlantLogToEpcis, serializeHarvestLotToEpcis, scrubSensitiveFields } = require('../../modules/gs1/epcis.serializer');
const { isWorkerEnabled, processOutboxOnce } = require('../../modules/gs1/vnuid.outbox.worker');

function createOutboxMockPool() {
  const outboxRows = [
    {
      id: 1,
      event_id: 'ni:///sha-256;evt1',
      entity_type: 'lot',
      entity_id: 10,
      farm_id: 1,
      gs1_path: '/01/08939999000291/10/LOT01',
      biz_step: 'urn:epcglobal:cbv:bizstep:commissioning',
      epcis_payload: { type: 'EPCISDocument' },
      payload_sha256: 'abc123',
      status: 'pending',
      attempts: 0,
      tx_hash: null,
    },
  ];
  let clientReleased = false;
  const mockClient = {
    async query(sql, params = []) {
      const s = String(sql);
      if (s.includes('INSERT INTO public.harvest_lots')) {
        return { rows: [{ id: 10, farm_id: params[0], lot_code: params[1], gtin: params[2], lgtin_path: params[3], harvest_date: '2026-12-07', quantity_kg: params[6], source_plant_ids: [], phi_verified: true }] };
      }
      if (s.includes('INSERT INTO public.gs1_identities')) {
        return { rows: [{ id: 20, entity_type: 'lot', entity_id: 10, farm_id: params[1], gln: params[2], gtin: params[3], lot_code: params[4], gs1_path: params[6] }] };
      }
      if (s.includes('FROM public.farms')) return { rows: [{ id: 1, name: 'Vườn A', puc_code: 'PUC-01' }] };
      if (s.includes('INSERT INTO public.vnuid_sync_outbox')) return { rows: [{ event_id: params[0] }] };
      return { rows: [] };
    },
    release() { clientReleased = true; },
  };
  return {
    outboxRows,
    get clientReleased() { return clientReleased; },
    async connect() { return mockClient; },
    async query(sql, params = []) {
      const s = String(sql);
      if (s.includes('WITH due AS')) return { rows: outboxRows.filter((r) => r.status === 'pending').map((r) => ({ ...r })) };
      if (s.includes('UPDATE public.vnuid_sync_outbox SET status = $2')) {
        const row = outboxRows.find((r) => r.id === Number(params[0]));
        if (row) { row.status = params[1]; row.tx_hash = params[2]; }
        return { rows: row ? [row] : [] };
      }
      if (s.includes('UPDATE public.vnuid_sync_outbox') && s.includes('attempts = $3')) {
        const row = outboxRows.find((r) => r.id === Number(params[0]));
        if (row) { row.status = params[1]; row.attempts = params[2]; row.last_error = params[3]; }
        return { rows: [] };
      }
      if (s.includes("SET status = 'pending'") && s.includes('RETURNING *')) {
        const row = outboxRows.find((r) => r.id === Number(params[0]));
        if (row) row.status = 'pending';
        return { rows: row ? [row] : [] };
      }
      if (s.includes('FILTER (WHERE status IN')) return { rows: [{ total: 6, pending: 2, anchored: 3, failed: 1 }] };
      if (s.includes('COUNT(*)::int AS total FROM public.vnuid_sync_outbox')) return { rows: [{ total: 6 }] };
      if (s.includes('FROM public.vnuid_sync_outbox') && s.includes('LIMIT')) {
        return { rows: Array.from({ length: Number(params[0]) || 5 }, (_, i) => ({ id: i + 1, gs1_path: `/01/08939999000291/10/L0${i}`, status: 'pending' })) };
      }
      return { rows: [] };
    },
  };
}

function invokeAdmin(router, method, urlPath, body = null, query = {}) {
  return new Promise((resolve, reject) => {
    const req = { method, url: urlPath, originalUrl: urlPath, path: urlPath, query, body: body || {}, headers: {} };
    let bodyOut = '';
    const res = {
      statusCode: 200,
      status(c) { this.statusCode = c; return this; },
      json(obj) { bodyOut = JSON.stringify(obj); resolve({ status: this.statusCode, json: obj }); return this; },
      send(b) { bodyOut = String(b || ''); resolve({ status: this.statusCode, body: bodyOut }); return this; },
    };
    router.handle(req, res, (err) => (err ? reject(err) : resolve({ status: 404 })));
  });
}

describe('Suite 57: Phase 3 LGTIN, EPCIS 2.0 + DLP & VNUID Outbox Worker', () => {
  it('57.1 [EPCIS-4W-DLP] produces 4W EPCIS 2.0 +07:00 JSON-LD and scrubs finance/PII fields', () => {
    const gtin = suggestCompleteGs1Code('0893999900029');
    const scrubbed = scrubSensitiveFields({ cost: 485000, revenue: 900000, phone: '0909111222', email: 'a@b.vn', note: 'Ok' });
    expect(scrubbed.cost).toBe(undefined);
    expect(scrubbed.phone).toBe(undefined);
    expect(scrubbed.note).toBe('Ok');

    const epcis = serializePlantLogToEpcis({
      log: { id: 9, log_type: 'Thu hoạch', log_date: '2026-12-07', note: 'Lứa 1', details: { unit_price: 55000, labor_cost: 200000, brix: 14.5 } },
      identity: { gtin, gln: '8939999000291', gs1_path: `/01/${gtin}/21/TREE01` },
      plant: { plant_type: 'Sầu riêng' },
      farm: { name: 'Vườn A', puc_code: 'PUC-01' },
      origin: 'https://dev.plant-book.onrender.com',
    });

    expect(epcis.epcisPayload.type).toBe('EPCISDocument');
    expect(epcis.epcisPayload.epcisBody.eventList[0].eventTimeZoneOffset).toBe('+07:00');
    const raw = JSON.stringify(epcis.epcisPayload);
    expect(raw.includes('55000')).toBe(false);
    expect(raw.includes('200000')).toBe(false);
    expect(raw.includes('14.5')).toBe(true);

    const lotEpcis = serializeHarvestLotToEpcis({ lot: { id: 2, lot_code: 'LOT01', gtin, lgtin_path: `/01/${gtin}/10/LOT01`, quantity_kg: 120 }, identity: { gln: '8939999000291' } });
    expect(lotEpcis.epcisPayload.epcisBody.eventList[0].quantityList[0].uom).toBe('KGM');
  });

  it('57.2 [OUTBOX-IDEMPOTENT-WORKER] enforces VNUID_SYNC_WORKER_ENABLED flag, dry_run tx_hash, and retry backoff', async () => {
    const mockPool = createOutboxMockPool();
    expect(isWorkerEnabled({})).toBe(false);

    const skipped = await processOutboxOnce({ pool: mockPool, env: { VNUID_SYNC_WORKER_ENABLED: 'false' } });
    expect(skipped.skipped).toBe(true);

    const ran = await processOutboxOnce({ pool: mockPool, env: { VNUID_SYNC_WORKER_ENABLED: 'true' } });
    expect(ran.skipped).toBe(false);
    expect(ran.anchored).toBe(1);
    expect(mockPool.outboxRows[0].status).toBe('dry_run');
    expect(mockPool.outboxRows[0].tx_hash.startsWith('0x')).toBe(true);

    // Force gateway failure retry -> attempts incremented
    mockPool.outboxRows[0].status = 'pending';
    const failRun = await processOutboxOnce({
      pool: mockPool,
      env: { VNUID_SYNC_WORKER_ENABLED: 'true', VNUID_GATEWAY_URL: 'https://vnuid.invalid/events' },
      fetchImpl: async () => ({ ok: false, status: 503 }),
    });
    expect(failRun.failed).toBe(1);
    expect(mockPool.outboxRows[0].attempts).toBe(1);
  });

  it('57.3 [ADMIN-API-5-PER-PAGE] validates LGTIN Mod-10, enqueues outbox in transaction, and caps Outbox at 5/page', async () => {
    const dbPath = require.resolve('../../config/db');
    const prevDb = require.cache[dbPath];
    const mockPool = createOutboxMockPool();
    require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: mockPool };
    delete require.cache[require.resolve('../../modules/gs1/gs1.admin.routes')];
    const freshAdminRouter = require('../../modules/gs1/gs1.admin.routes');

    try {
      const gtin = suggestCompleteGs1Code('0893999900029');
      const bad = await invokeAdmin(freshAdminRouter, 'POST', '/lots', { farm_id: 1, gtin: '08939999000299', lot_code: 'LOT99' });
      expect(bad.status).toBe(400);

      const good = await invokeAdmin(freshAdminRouter, 'POST', '/lots', { farm_id: 1, gtin, lot_code: 'LOT202612A', quantity_kg: 320 });
      expect(good.status).toBe(200);
      expect(good.json.lot.lgtin_path).toBe(`/01/${gtin}/10/LOT202612A`);
      expect(Boolean(good.json.outbox_event_id)).toBe(true);
      expect(mockPool.clientReleased).toBe(true);

      const outboxRes = await invokeAdmin(freshAdminRouter, 'GET', '/outbox', null, { page: 1, page_size: 5 });
      expect(outboxRes.status).toBe(200);
      expect(outboxRes.json.items.length).toBe(5);
      expect(outboxRes.json.metrics.total).toBe(6);

      const retryRes = await invokeAdmin(freshAdminRouter, 'POST', '/outbox/1/retry', {});
      expect(retryRes.status).toBe(200);
    } finally {
      if (prevDb) require.cache[dbPath] = prevDb;
      else delete require.cache[dbPath];
      delete require.cache[require.resolve('../../modules/gs1/gs1.admin.routes')];
    }
  });
});
