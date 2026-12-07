const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');
const { describe, it, expect } = require('../test-framework');
const { suggestCompleteGs1Code } = require('../../modules/gs1/gs1.checkdigit');
const { validateGs1Numeric } = require('../../modules/gs1/gs1.checkdigit');
const { buildSandboxFarmGln, buildSandboxFarmGtin14, runGs1MigrationAndBackfill } = require('../../modules/gs1/gs1.backfill');
const repo = require('../../modules/gs1/gs1.repository');

function createMockDbPool() {
  const identities = new Map();
  const rfids = new Map();
  let seq = 1;

  return {
    identities,
    rfids,
    async query(sql, params = []) {
      const s = String(sql);
      if (s.includes('FROM users WHERE id=$1')) {
        return {
          rows: [{ id: 99991, email: 'admin@test.local', role: 'admin', token_version: 1 }],
        };
      }
      if (s.includes('INSERT INTO public.gs1_identities')) {
        const [entityType, entityId, farmId, gln, gtin, lotCode, serialNumber, expiryYymmdd, gs1Path, mode, vnuidHash] = params;
        const key = `${entityType}:${entityId}`;
        const prev = identities.get(key);
        const row = {
          id: prev ? prev.id : seq++,
          identity_uuid: prev ? prev.identity_uuid : '11111111-1111-4111-8111-111111111111',
          entity_type: entityType,
          entity_id: entityId,
          farm_id: farmId ?? prev?.farm_id ?? null,
          gln: gln ?? prev?.gln ?? null,
          gtin: gtin ?? prev?.gtin ?? null,
          lot_code: lotCode ?? prev?.lot_code ?? null,
          serial_number: serialNumber ?? prev?.serial_number ?? null,
          expiry_yymmdd: expiryYymmdd ?? prev?.expiry_yymmdd ?? null,
          gs1_path: gs1Path,
          mode: mode || 'sandbox',
          vnuid_hash: vnuidHash ?? prev?.vnuid_hash ?? null,
          updated_at: new Date().toISOString(),
        };
        identities.set(key, row);
        return { rows: [row] };
      }
      if (s.includes('FROM public.gs1_identities WHERE gs1_path = $1')) {
        const row = Array.from(identities.values()).find((r) => r.gs1_path === params[0]);
        return { rows: row ? [row] : [] };
      }
      if (s.includes('SELECT COUNT(*)::int AS total FROM public.gs1_identities')) {
        return { rows: [{ total: identities.size }] };
      }
      if (s.includes('FROM public.gs1_identities') && s.includes('LIMIT')) {
        const limit = params[params.length - 2];
        const offset = params[params.length - 1];
        const list = Array.from(identities.values());
        return { rows: list.slice(offset, offset + limit) };
      }
      if (s.includes('INSERT INTO public.rfid_epc_mapping')) {
        const [rfid15, rfidHex, animalId, farmId, sgtinPath, countryCode] = params;
        const prev = rfids.get(rfid15);
        const row = {
          id: prev ? prev.id : seq++,
          rfid_15_digit: rfid15,
          rfid_hex: rfidHex ?? prev?.rfid_hex ?? null,
          animal_id: animalId ?? prev?.animal_id ?? null,
          farm_id: farmId ?? prev?.farm_id ?? null,
          sgtin_path: sgtinPath ?? prev?.sgtin_path ?? null,
          country_code: countryCode,
          updated_at: new Date().toISOString(),
        };
        rfids.set(rfid15, row);
        return { rows: [row] };
      }
      if (s.includes('FROM public.rfid_epc_mapping WHERE rfid_15_digit = $1')) {
        const row = rfids.get(params[0]);
        return { rows: row ? [row] : [] };
      }
      if (s.includes('FROM public.farms')) {
        return { rows: [{ id: 29 }] };
      }
      if (s.includes('FROM public.plants')) {
        return { rows: [{ id: 228, farm_id: 29, tree_code: '001' }] };
      }
      if (s.includes('FROM public.livestock_animals')) {
        return { rows: [{ id: 7, farm_id: 18, animal_code: 'B01', rfid_tag: '704000123456789' }] };
      }
      return { rows: [] };
    },
  };
}

function invokeRouter(router, method, urlPath, body = {}, headers = {}) {
  return new Promise((resolve, reject) => {
    const [pathOnly, queryStr] = urlPath.split('?');
    const query = {};
    if (queryStr) {
      for (const [k, v] of new URLSearchParams(queryStr).entries()) query[k] = v;
    }
    const req = {
      method,
      url: urlPath,
      originalUrl: `/api/gs1${urlPath}`,
      path: pathOnly,
      headers: { ...headers },
      query,
      body,
      params: {},
      protocol: 'https',
      ip: '127.0.0.1',
      get(name) {
        return this.headers[String(name).toLowerCase()];
      },
    };
    const res = {
      statusCode: 200,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(payload) {
        resolve({ status: this.statusCode, body: payload });
      },
    };
    router.handle(req, res, (err) => (err ? reject(err) : resolve({ status: 404, body: {} })));
  });
}

describe('Suite 55: GS1 Dual-DB Migration, Idempotent Upsert & Cross-Platform API Contract', () => {
  it('55.1 [MIGRATION] 027_gs1_vnuid_identities.sql is pure PostgreSQL and idempotent', () => {
    const sqlPath = path.join(__dirname, '../../db/migrations/027_gs1_vnuid_identities.sql');
    const sql = fs.readFileSync(sqlPath, 'utf8');
    expect(sql.includes('CREATE TABLE IF NOT EXISTS public.gs1_identities')).toBe(true);
    expect(sql.includes('CREATE TABLE IF NOT EXISTS public.rfid_epc_mapping')).toBe(true);
    expect(sql.includes('CONSTRAINT uq_gs1_identities_entity UNIQUE (entity_type, entity_id)')).toBe(true);
    expect(sql.includes('CREATE INDEX IF NOT EXISTS idx_gs1_identities_gtin_serial')).toBe(true);
  });

  it('55.2 [DUAL-DB-IDEMPOTENT] upserts gs1_identities & rfid_epc_mapping twice without duplicating rows or shifting origin path', async () => {
    const mockPool = createMockDbPool();
    const gtin = suggestCompleteGs1Code('0893850123456');
    const r1 = await repo.upsertGs1Identity(mockPool, {
      entityType: 'plant',
      entityId: 42,
      farmId: 29,
      gtin,
      serialNumber: 'TREE042',
      gs1Path: `/01/${gtin}/21/TREE042`,
    });
    const r2 = await repo.upsertGs1Identity(mockPool, {
      entityType: 'plant',
      entityId: 42,
      farmId: 29,
      gtin,
      serialNumber: 'TREE042',
      gs1Path: `/01/${gtin}/21/TREE042`,
      mode: 'official',
    });
    expect(mockPool.identities.size).toBe(1);
    expect(r2.identity_uuid).toBe(r1.identity_uuid);
    expect(r2.mode).toBe('official');

    // Same DB row renders dynamically for Render vs NAS without changing gs1_path
    const dtoRender = repo.toUnifiedGs1Dto(r2, 'https://dev.plant-book.onrender.com');
    const dtoNas = repo.toUnifiedGs1Dto(r2, 'https://nas.tbsg.vn');
    expect(dtoRender.gs1_path).toBe(dtoNas.gs1_path);
    expect(dtoRender.digital_link_url).toBe(`https://dev.plant-book.onrender.com/01/${gtin}/21/TREE042`);
    expect(dtoNas.digital_link_url).toBe(`https://nas.tbsg.vn/01/${gtin}/21/TREE042`);
  });

  it('55.3 [API-PARITY] /api/gs1 routes enforce Mod-10 + ISO 11784 and keep 5/page default pagination', async () => {
    const mockPool = createMockDbPool();
    const dbPath = require.resolve('../../config/db');
    const authPath = require.resolve('../../middleware/auth');
    const sessionPath = require.resolve('../../services/authSession.service');
    const routesPath = require.resolve('../../modules/gs1/gs1.routes');

    const prevDb = require.cache[dbPath];
    const prevAuth = require.cache[authPath];
    const prevSession = require.cache[sessionPath];

    require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: mockPool };
    delete require.cache[authPath];
    delete require.cache[sessionPath];
    delete require.cache[routesPath];
    const gs1Router = require('../../modules/gs1/gs1.routes');

    const prevSecret = process.env.JWT_SECRET;
    process.env.JWT_SECRET = 'test_gs1_secret_1234567890';
    const token = jwt.sign({ id: 99991, role: 'admin', tv: 1 }, process.env.JWT_SECRET);

    try {
      const gtin = suggestCompleteGs1Code('0893850123456');
      // Invalid Mod-10 rejected with 400
      const badRes = await invokeRouter(
        gs1Router,
        'POST',
        '/identities',
        { entity_type: 'plant', entity_id: 1, farm_id: 29, gtin: '8938501234569' },
        { authorization: `Bearer ${token}` }
      );
      expect(badRes.status === 400).toBe(true);

      // Valid create returns dynamic digital_link_url
      const okRes = await invokeRouter(
        gs1Router,
        'POST',
        '/identities',
        { entity_type: 'plant', entity_id: 1, farm_id: 29, gtin, serial_number: 'TREE001' },
        { authorization: `Bearer ${token}`, host: 'dev.plant-book.onrender.com' }
      );
      expect(okRes.status).toBe(200);
      expect(okRes.body.identity.gs1_path).toBe(`/01/${gtin}/21/TREE001`);

      // Valid RFID 15-digit mapping
      const rfidRes = await invokeRouter(
        gs1Router,
        'POST',
        '/rfid-mappings',
        { rfid_15_digit: '704000123456789', animal_id: 7, farm_id: 18, gtin, serial_number: 'COW007' },
        { authorization: `Bearer ${token}` }
      );
      expect(rfidRes.status).toBe(200);
      expect(rfidRes.body.rfid_mapping.country_code).toBe('704');

      // Resolve by RFID 15-digit
      const resolveRes = await invokeRouter(
        gs1Router,
        'GET',
        '/resolve?input=704000123456789',
        {},
        { authorization: `Bearer ${token}` }
      );
      expect(resolveRes.status).toBe(200);
      expect(resolveRes.body.kind).toBe('rfid_iso_11784');
      expect(resolveRes.body.rfid_mapping.animal_id).toBe(7);

      // Default pageSize is 5
      const listRes = await invokeRouter(
        gs1Router,
        'GET',
        '/identities',
        {},
        { authorization: `Bearer ${token}` }
      );
      expect(listRes.status).toBe(200);
      expect(listRes.body.pagination.pageSize).toBe(5);
    } finally {
      if (prevDb) require.cache[dbPath] = prevDb;
      else delete require.cache[dbPath];
      if (prevAuth) require.cache[authPath] = prevAuth;
      else delete require.cache[authPath];
      if (prevSession) require.cache[sessionPath] = prevSession;
      else delete require.cache[sessionPath];
      delete require.cache[routesPath];
      if (prevSecret === undefined) delete process.env.JWT_SECRET;
      else process.env.JWT_SECRET = prevSecret;
    }
  });

  it('55.4 [BACKFILL] generates valid Mod-10 GLN/GTIN-14 and runs idempotent farm/plant/animal/RFID backfill', async () => {
    const gln = buildSandboxFarmGln(29);
    const gtin = buildSandboxFarmGtin14(29);
    expect(validateGs1Numeric(gln, [13]).valid).toBe(true);
    expect(validateGs1Numeric(gtin, [14]).valid).toBe(true);

    const mockPool = createMockDbPool();
    const s1 = await runGs1MigrationAndBackfill(mockPool);
    const s2 = await runGs1MigrationAndBackfill(mockPool);
    expect(s1.farmsSynced).toBe(1);
    expect(s1.plantsSynced).toBe(1);
    expect(s1.animalsSynced).toBe(1);
    expect(s1.rfidsSynced).toBe(1);
    expect(mockPool.identities.size).toBe(3);
    expect(mockPool.rfids.size).toBe(1);
    expect(s2.plantsSynced).toBe(1);
    expect(mockPool.identities.size).toBe(3);
  });
});
