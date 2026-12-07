const { resolvePublicOrigin } = require('./gs1.origin');

function toUnifiedGs1Dto(row, reqOrOrigin = null) {
  if (!row) return null;
  const origin =
    typeof reqOrOrigin === 'string' && reqOrOrigin
      ? reqOrOrigin.replace(/\/+$/, '')
      : resolvePublicOrigin(reqOrOrigin);
  return {
    id: row.id,
    identity_uuid: row.identity_uuid,
    entity_type: row.entity_type,
    entity_id: Number(row.entity_id),
    farm_id: row.farm_id !== null && row.farm_id !== undefined ? Number(row.farm_id) : null,
    gln: row.gln || null,
    gtin: row.gtin || null,
    lot_code: row.lot_code || null,
    serial_number: row.serial_number || null,
    expiry_yymmdd: row.expiry_yymmdd || null,
    gs1_path: row.gs1_path,
    digital_link_url: `${origin}${row.gs1_path}`,
    mode: row.mode || 'sandbox',
    vnuid_hash: row.vnuid_hash || null,
    updated_at: row.updated_at,
  };
}

async function upsertGs1Identity(pool, input) {
  const res = await pool.query(
    `INSERT INTO public.gs1_identities
      (entity_type, entity_id, farm_id, gln, gtin, lot_code, serial_number, expiry_yymmdd, gs1_path, mode, vnuid_hash, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW())
     ON CONFLICT (entity_type, entity_id)
     DO UPDATE SET
       farm_id = COALESCE(EXCLUDED.farm_id, public.gs1_identities.farm_id),
       gln = COALESCE(EXCLUDED.gln, public.gs1_identities.gln),
       gtin = COALESCE(EXCLUDED.gtin, public.gs1_identities.gtin),
       lot_code = COALESCE(EXCLUDED.lot_code, public.gs1_identities.lot_code),
       serial_number = COALESCE(EXCLUDED.serial_number, public.gs1_identities.serial_number),
       expiry_yymmdd = COALESCE(EXCLUDED.expiry_yymmdd, public.gs1_identities.expiry_yymmdd),
       gs1_path = EXCLUDED.gs1_path,
       mode = EXCLUDED.mode,
       vnuid_hash = COALESCE(EXCLUDED.vnuid_hash, public.gs1_identities.vnuid_hash),
       updated_at = NOW()
     RETURNING *`,
    [
      input.entityType,
      input.entityId,
      input.farmId ?? null,
      input.gln ?? null,
      input.gtin ?? null,
      input.lotCode ?? null,
      input.serialNumber ?? null,
      input.expiryYymmdd ?? null,
      input.gs1Path,
      input.mode || 'sandbox',
      input.vnuidHash ?? null,
    ]
  );
  return res.rows[0];
}

async function findIdentityByPath(pool, gs1Path) {
  const res = await pool.query(
    `SELECT * FROM public.gs1_identities WHERE gs1_path = $1 LIMIT 1`,
    [gs1Path]
  );
  return res.rows[0] || null;
}

async function listGs1Identities(
  pool,
  { farmId = null, entityType = null, q = '', page = 1, pageSize = 5 } = {}
) {
  const safeSize = Math.min(Math.max(Number(pageSize) || 5, 1), 20);
  const safePage = Math.max(Number(page) || 1, 1);
  const where = [];
  const params = [];

  if (farmId !== null) {
    params.push(Number(farmId));
    where.push(`farm_id = $${params.length}`);
  }
  if (entityType) {
    params.push(entityType);
    where.push(`entity_type = $${params.length}`);
  }
  const cleanQ = String(q || '').trim();
  if (cleanQ) {
    params.push(`%${cleanQ}%`);
    const p = `$${params.length}`;
    where.push(
      `(gtin ILIKE ${p} OR gln ILIKE ${p} OR COALESCE(serial_number,'') ILIKE ${p} OR COALESCE(lot_code,'') ILIKE ${p} OR gs1_path ILIKE ${p})`
    );
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const countRes = await pool.query(
    `SELECT COUNT(*)::int AS total FROM public.gs1_identities ${whereSql}`,
    params
  );
  const total = countRes.rows[0]?.total || 0;
  const totalPages = Math.max(Math.ceil(total / safeSize), 1);
  const clampedPage = Math.min(safePage, totalPages);
  const offset = (clampedPage - 1) * safeSize;

  const listParams = [...params, safeSize, offset];
  const rowsRes = await pool.query(
    `SELECT * FROM public.gs1_identities ${whereSql}
     ORDER BY updated_at DESC, id DESC
     LIMIT $${listParams.length - 1} OFFSET $${listParams.length}`,
    listParams
  );
  return {
    items: rowsRes.rows,
    pagination: { page: clampedPage, pageSize: safeSize, total, totalPages },
  };
}

async function upsertRfidMapping(pool, input) {
  const res = await pool.query(
    `INSERT INTO public.rfid_epc_mapping
      (rfid_15_digit, rfid_hex, animal_id, farm_id, sgtin_path, country_code, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, NOW())
     ON CONFLICT (rfid_15_digit)
     DO UPDATE SET
       rfid_hex = COALESCE(EXCLUDED.rfid_hex, public.rfid_epc_mapping.rfid_hex),
       animal_id = COALESCE(EXCLUDED.animal_id, public.rfid_epc_mapping.animal_id),
       farm_id = COALESCE(EXCLUDED.farm_id, public.rfid_epc_mapping.farm_id),
       sgtin_path = COALESCE(EXCLUDED.sgtin_path, public.rfid_epc_mapping.sgtin_path),
       country_code = EXCLUDED.country_code,
       updated_at = NOW()
     RETURNING *`,
    [
      input.rfid15Digit,
      input.rfidHex ?? null,
      input.animalId ?? null,
      input.farmId ?? null,
      input.sgtinPath ?? null,
      input.countryCode || input.rfid15Digit.slice(0, 3),
    ]
  );
  return res.rows[0];
}

async function findRfidMapping(pool, rfid15Digit) {
  const res = await pool.query(
    `SELECT * FROM public.rfid_epc_mapping WHERE rfid_15_digit = $1 LIMIT 1`,
    [rfid15Digit]
  );
  return res.rows[0] || null;
}

async function listRfidMappings(pool, { farmId = null, q = '', page = 1, pageSize = 5 } = {}) {
  const safeSize = Math.min(Math.max(Number(pageSize) || 5, 1), 20);
  const safePage = Math.max(Number(page) || 1, 1);
  const where = [];
  const params = [];
  if (farmId !== null) {
    params.push(Number(farmId));
    where.push(`farm_id = $${params.length}`);
  }
  const cleanQ = String(q || '').trim();
  if (cleanQ) {
    params.push(`%${cleanQ}%`);
    const p = `$${params.length}`;
    where.push(`(rfid_15_digit ILIKE ${p} OR COALESCE(rfid_hex,'') ILIKE ${p} OR COALESCE(sgtin_path,'') ILIKE ${p})`);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const countRes = await pool.query(
    `SELECT COUNT(*)::int AS total FROM public.rfid_epc_mapping ${whereSql}`,
    params
  );
  const total = countRes.rows[0]?.total || 0;
  const totalPages = Math.max(Math.ceil(total / safeSize), 1);
  const clampedPage = Math.min(safePage, totalPages);
  const offset = (clampedPage - 1) * safeSize;
  const rowsRes = await pool.query(
    `SELECT * FROM public.rfid_epc_mapping ${whereSql}
     ORDER BY updated_at DESC, id DESC
     LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, safeSize, offset]
  );
  return {
    items: rowsRes.rows,
    pagination: { page: clampedPage, pageSize: safeSize, total, totalPages },
  };
}

module.exports = {
  toUnifiedGs1Dto,
  upsertGs1Identity,
  findIdentityByPath,
  listGs1Identities,
  upsertRfidMapping,
  findRfidMapping,
  listRfidMappings,
};
