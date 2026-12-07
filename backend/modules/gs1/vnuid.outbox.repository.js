async function enqueueOutboxEvent(db, input) {
  const res = await db.query(
    `INSERT INTO public.vnuid_sync_outbox
      (event_id, entity_type, entity_id, farm_id, gs1_path, biz_step, epcis_payload, payload_sha256, status, next_retry_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, NOW(), NOW())
     ON CONFLICT (event_id) DO NOTHING RETURNING *`,
    [input.eventId, input.entityType, input.entityId, input.farmId ?? null, input.gs1Path, input.bizStep, JSON.stringify(input.epcisPayload || {}), input.payloadSha256, input.status || 'pending']
  );
  return res.rows[0] || null;
}

async function upsertHarvestLotWithOutbox(pool, input, buildEpcisFn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const lotRes = await client.query(
      `INSERT INTO public.harvest_lots
        (farm_id, lot_code, gtin, lgtin_path, expiry_yymmdd, harvest_date, quantity_kg, source_plant_ids, phi_verified, status, notes, updated_at)
       VALUES ($1, $2, $3, $4, $5, COALESCE($6::date, CURRENT_DATE), $7, $8::jsonb, $9, $10, $11, NOW())
       ON CONFLICT (farm_id, lot_code) DO UPDATE SET
         gtin = EXCLUDED.gtin, lgtin_path = EXCLUDED.lgtin_path,
         expiry_yymmdd = COALESCE(EXCLUDED.expiry_yymmdd, public.harvest_lots.expiry_yymmdd),
         harvest_date = COALESCE(EXCLUDED.harvest_date, public.harvest_lots.harvest_date),
         quantity_kg = EXCLUDED.quantity_kg, source_plant_ids = EXCLUDED.source_plant_ids,
         phi_verified = EXCLUDED.phi_verified, status = EXCLUDED.status,
         notes = COALESCE(EXCLUDED.notes, public.harvest_lots.notes), updated_at = NOW()
       RETURNING *`,
      [input.farmId, input.lotCode, input.gtin, input.lgtinPath, input.expiryYymmdd ?? null, input.harvestDate ?? null, Number(input.quantityKg || 0), JSON.stringify(Array.isArray(input.sourcePlantIds) ? input.sourcePlantIds : []), input.phiVerified !== false, input.status || 'active', input.notes ?? null]
    );
    const lot = lotRes.rows[0];
    const idRes = await client.query(
      `INSERT INTO public.gs1_identities
        (entity_type, entity_id, farm_id, gln, gtin, lot_code, expiry_yymmdd, gs1_path, mode, updated_at)
       VALUES ('lot', $1, $2, $3, $4, $5, $6, $7, $8, NOW())
       ON CONFLICT (entity_type, entity_id) DO UPDATE SET
         farm_id = EXCLUDED.farm_id, gln = COALESCE(EXCLUDED.gln, public.gs1_identities.gln),
         gtin = EXCLUDED.gtin, lot_code = EXCLUDED.lot_code,
         expiry_yymmdd = COALESCE(EXCLUDED.expiry_yymmdd, public.gs1_identities.expiry_yymmdd),
         gs1_path = EXCLUDED.gs1_path, mode = EXCLUDED.mode, updated_at = NOW()
       RETURNING *`,
      [lot.id, lot.farm_id, input.gln ?? null, lot.gtin, lot.lot_code, lot.expiry_yymmdd, lot.lgtin_path, input.mode || 'sandbox']
    );
    const identity = idRes.rows[0];
    const farmRes = await client.query('SELECT id, name, puc_code FROM public.farms WHERE id = $1 LIMIT 1', [lot.farm_id]);
    const epcis = buildEpcisFn({ lot, identity, farm: farmRes.rows[0] || null });
    const outbox = await enqueueOutboxEvent(client, {
      eventId: epcis.eventId, entityType: 'lot', entityId: lot.id, farmId: lot.farm_id,
      gs1Path: lot.lgtin_path, bizStep: epcis.bizStep, epcisPayload: epcis.epcisPayload, payloadSha256: epcis.payloadSha256,
    });
    await client.query('COMMIT');
    return { lot, identity, outbox };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function listHarvestLots(pool, { farmId = null, q = '', page = 1, pageSize = 5 } = {}) {
  const safeSize = Math.min(20, Math.max(1, Number(pageSize) || 5));
  const safePage = Math.max(1, Number(page) || 1);
  const where = [];
  const params = [];
  if (farmId) { params.push(Number(farmId)); where.push(`farm_id = $${params.length}`); }
  if (q && String(q).trim()) { params.push(`%${String(q).trim()}%`); where.push(`(lot_code ILIKE $${params.length} OR lgtin_path ILIKE $${params.length})`); }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const countRes = await pool.query(`SELECT COUNT(*)::int AS total FROM public.harvest_lots ${whereSql}`, params);
  const rowsRes = await pool.query(
    `SELECT * FROM public.harvest_lots ${whereSql} ORDER BY updated_at DESC, id DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, safeSize, (safePage - 1) * safeSize]
  );
  const total = countRes.rows[0]?.total || 0;
  return { items: rowsRes.rows, pagination: { page: safePage, page_size: safeSize, total, total_pages: Math.max(1, Math.ceil(total / safeSize)) } };
}

async function listOutboxEvents(pool, { farmId = null, status = null, q = '', page = 1, pageSize = 5 } = {}) {
  const safeSize = Math.min(20, Math.max(1, Number(pageSize) || 5));
  const safePage = Math.max(1, Number(page) || 1);
  const where = [];
  const params = [];
  if (farmId) { params.push(Number(farmId)); where.push(`farm_id = $${params.length}`); }
  if (status) { params.push(String(status)); where.push(`status = $${params.length}`); }
  if (q && String(q).trim()) {
    params.push(`%${String(q).trim()}%`);
    where.push(`(gs1_path ILIKE $${params.length} OR event_id ILIKE $${params.length} OR COALESCE(tx_hash,'') ILIKE $${params.length})`);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const metricsRes = await pool.query(`
    SELECT COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE status IN ('pending','processing'))::int AS pending,
      COUNT(*) FILTER (WHERE status IN ('anchored','dry_run'))::int AS anchored,
      COUNT(*) FILTER (WHERE status = 'failed')::int AS failed
    FROM public.vnuid_sync_outbox
  `);
  const countRes = await pool.query(`SELECT COUNT(*)::int AS total FROM public.vnuid_sync_outbox ${whereSql}`, params);
  const rowsRes = await pool.query(
    `SELECT id, event_id, entity_type, entity_id, farm_id, gs1_path, biz_step, payload_sha256, status, attempts, next_retry_at, tx_hash, last_error, created_at, updated_at
     FROM public.vnuid_sync_outbox ${whereSql} ORDER BY created_at DESC, id DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, safeSize, (safePage - 1) * safeSize]
  );
  const total = countRes.rows[0]?.total || 0;
  return {
    metrics: metricsRes.rows[0] || { total: 0, pending: 0, anchored: 0, failed: 0 },
    items: rowsRes.rows,
    pagination: { page: safePage, page_size: safeSize, total, total_pages: Math.max(1, Math.ceil(total / safeSize)) },
  };
}

async function claimDueOutboxBatch(pool, limit = 10) {
  const res = await pool.query(
    `WITH due AS (
       SELECT id FROM public.vnuid_sync_outbox
       WHERE status = 'pending' AND next_retry_at <= NOW()
       ORDER BY next_retry_at ASC, id ASC LIMIT $1 FOR UPDATE SKIP LOCKED
     )
     UPDATE public.vnuid_sync_outbox o SET status = 'processing', updated_at = NOW()
     FROM due WHERE o.id = due.id RETURNING o.*`,
    [Math.min(50, Math.max(1, Number(limit) || 10))]
  );
  return res.rows;
}

async function markOutboxAnchored(pool, { id, status = 'anchored', txHash, gs1Path }) {
  await pool.query(
    `UPDATE public.vnuid_sync_outbox SET status = $2, tx_hash = $3, last_error = NULL, updated_at = NOW() WHERE id = $1`,
    [id, status, txHash]
  );
  if (gs1Path && txHash) {
    await pool.query(`UPDATE public.gs1_identities SET vnuid_hash = $2, updated_at = NOW() WHERE gs1_path = $1`, [gs1Path, txHash]);
  }
}

async function markOutboxRetry(pool, { id, attempts, errorMsg }) {
  const nextAttempts = Number(attempts || 0) + 1;
  const backoffSec = Math.min(3600, 30 * Math.pow(2, nextAttempts - 1));
  const nextStatus = nextAttempts >= 5 ? 'failed' : 'pending';
  await pool.query(
    `UPDATE public.vnuid_sync_outbox
     SET status = $2, attempts = $3, last_error = $4, next_retry_at = NOW() + ($5 || ' seconds')::interval, updated_at = NOW()
     WHERE id = $1`,
    [id, nextStatus, nextAttempts, String(errorMsg || '').slice(0, 500), String(backoffSec)]
  );
}

async function requeueOutboxEvent(pool, id) {
  const res = await pool.query(
    `UPDATE public.vnuid_sync_outbox SET status = 'pending', next_retry_at = NOW(), last_error = NULL, updated_at = NOW() WHERE id = $1 RETURNING *`,
    [Number(id)]
  );
  return res.rows[0] || null;
}

module.exports = {
  enqueueOutboxEvent, upsertHarvestLotWithOutbox, listHarvestLots, listOutboxEvents,
  claimDueOutboxBatch, markOutboxAnchored, markOutboxRetry, requeueOutboxEvent,
};
