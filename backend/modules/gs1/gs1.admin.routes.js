const express = require('express');
const router = express.Router();
const pool = require('../../config/db');
const { GS1_ALLOWED_LENGTHS } = require('./gs1.constants');
const { validateGs1Numeric } = require('./gs1.checkdigit');
const { buildGs1Path } = require('./gs1.digitalLink');
const { resolvePublicOrigin } = require('./gs1.origin');
const { serializeHarvestLotToEpcis } = require('./epcis.serializer');
const outboxRepo = require('./vnuid.outbox.repository');
const { processOutboxOnce, isWorkerEnabled } = require('./vnuid.outbox.worker');
const resolverRouter = require('./gs1.resolver.routes');

router.get('/lots', async (req, res) => {
  try {
    const farmId = req.query.farm_id ? parseInt(req.query.farm_id, 10) : null;
    const data = await outboxRepo.listHarvestLots(pool, {
      farmId: Number.isFinite(farmId) ? farmId : null,
      q: req.query.q || '',
      page: req.query.page || 1,
      pageSize: req.query.page_size || 5,
    });
    const origin = resolvePublicOrigin(req);
    res.json({
      success: true,
      origin,
      items: data.items.map((lot) => ({ ...lot, digital_link_url: `${origin}${lot.lgtin_path}` })),
      pagination: data.pagination,
    });
  } catch (err) {
    res.status(500).json({ error: 'Lỗi tải danh sách lô thu hoạch LGTIN.' });
  }
});

router.post('/lots', async (req, res) => {
  try {
    const body = req.body || {};
    const farmId = parseInt(body.farm_id, 10);
    const lotCode = String(body.lot_code || '').trim();
    if (!Number.isFinite(farmId) || farmId <= 0 || !lotCode) {
      return res.status(400).json({ error: 'Thiếu farm_id hoặc lot_code hợp lệ.' });
    }

    const gtinCheck = validateGs1Numeric(body.gtin, GS1_ALLOWED_LENGTHS.GTIN);
    if (!gtinCheck.valid) {
      return res.status(400).json({ error: `GTIN không hợp lệ: ${gtinCheck.reason}` });
    }

    let gln = null;
    if (body.gln !== undefined && body.gln !== null && String(body.gln).trim() !== '') {
      const glnCheck = validateGs1Numeric(body.gln, GS1_ALLOWED_LENGTHS.GLN);
      if (!glnCheck.valid) {
        return res.status(400).json({ error: `GLN không hợp lệ: ${glnCheck.reason}` });
      }
      gln = glnCheck.normalized;
    }

    const built = buildGs1Path({ gtin: gtinCheck.normalized, lot: lotCode });
    if (!built.ok) return res.status(400).json({ error: built.error });

    const origin = resolvePublicOrigin(req);
    const result = await outboxRepo.upsertHarvestLotWithOutbox(
      pool,
      {
        farmId,
        lotCode,
        gtin: gtinCheck.normalized,
        gln,
        lgtinPath: built.gs1Path,
        expiryYymmdd: body.expiry_yymmdd ? String(body.expiry_yymmdd).trim() : null,
        harvestDate: body.harvest_date || null,
        quantityKg: Number(body.quantity_kg || 0),
        sourcePlantIds: Array.isArray(body.source_plant_ids) ? body.source_plant_ids : [],
        phiVerified: body.phi_verified !== false,
        status: ['active', 'shipped', 'recalled', 'archived'].includes(body.status) ? body.status : 'active',
        notes: body.notes ? String(body.notes).trim() : null,
        mode: body.mode === 'official' ? 'official' : 'sandbox',
      },
      ({ lot, identity, farm }) => serializeHarvestLotToEpcis({ lot, identity, farm, origin })
    );

    if (resolverRouter?.gs1SsrCache?.clear) resolverRouter.gs1SsrCache.clear();

    res.json({
      success: true,
      lot: { ...result.lot, digital_link_url: `${origin}${result.lot.lgtin_path}` },
      outbox_event_id: result.outbox?.event_id || null,
    });
  } catch (err) {
    if (err && err.code === '23505') {
      return res.status(409).json({ error: 'Đường dẫn LGTIN đã tồn tại cho trang trại hoặc mã lô khác.' });
    }
    res.status(500).json({ error: 'Lỗi tạo/cập nhật lô thu hoạch LGTIN.' });
  }
});

router.get('/outbox', async (req, res) => {
  try {
    const farmId = req.query.farm_id ? parseInt(req.query.farm_id, 10) : null;
    const status = req.query.status ? String(req.query.status).trim() : null;
    const data = await outboxRepo.listOutboxEvents(pool, {
      farmId: Number.isFinite(farmId) ? farmId : null,
      status: status || null,
      q: req.query.q || '',
      page: req.query.page || 1,
      pageSize: req.query.page_size || 5,
    });
    res.json({
      success: true,
      worker_enabled: isWorkerEnabled(process.env),
      origin: resolvePublicOrigin(req),
      ...data,
    });
  } catch (err) {
    res.status(500).json({ error: 'Lỗi tải hàng đợi VNUID Outbox.' });
  }
});

router.post('/outbox/:id/retry', async (req, res) => {
  try {
    const updated = await outboxRepo.requeueOutboxEvent(pool, req.params.id);
    if (!updated) return res.status(404).json({ error: 'Không tìm thấy bản ghi Outbox.' });
    res.json({ success: true, item: updated });
  } catch (err) {
    res.status(500).json({ error: 'Lỗi đưa sự kiện vào hàng đợi thử lại.' });
  }
});

router.post('/outbox/process', async (req, res) => {
  try {
    const force = req.body?.force_dry_run === true;
    const result = await processOutboxOnce({ pool, env: process.env, force, limit: 10 });
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({ error: 'Lỗi chạy tiến trình đồng bộ VNUID Outbox.' });
  }
});

router.get('/epcis/preview', async (req, res) => {
  try {
    const id = parseInt(req.query.outbox_id, 10);
    if (!Number.isFinite(id) || id <= 0) {
      return res.status(400).json({ error: 'Thiếu outbox_id hợp lệ.' });
    }
    const r = await pool.query(
      'SELECT id, event_id, gs1_path, status, payload_sha256, tx_hash, epcis_payload FROM public.vnuid_sync_outbox WHERE id = $1 LIMIT 1',
      [id]
    );
    if (r.rows.length === 0) return res.status(404).json({ error: 'Không tìm thấy sự kiện EPCIS.' });
    res.json({ success: true, event: r.rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Lỗi xem trước JSON-LD EPCIS 2.0.' });
  }
});

module.exports = router;
