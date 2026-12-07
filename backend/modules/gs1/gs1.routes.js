const express = require('express');
const router = express.Router();
const pool = require('../../config/db');
const auth = require('../../middleware/auth');
const { GS1_ALLOWED_LENGTHS, GS1_ENTITY_TYPES, GS1_MODES } = require('./gs1.constants');
const { validateGs1Numeric } = require('./gs1.checkdigit');
const { buildGs1Path, parseGs1DigitalLink, validateIso11784Rfid } = require('./gs1.digitalLink');
const { resolvePublicOrigin } = require('./gs1.origin');
const repo = require('./gs1.repository');

async function canAccessFarm(reqUser, farmId) {
  if (!reqUser) return false;
  if (reqUser.role === 'admin') return true;
  if (farmId === null || farmId === undefined) return false;
  const fid = Number(farmId);
  if (Number(reqUser.farm_id) === fid) return true;
  const r = await pool.query('SELECT user_id FROM public.farms WHERE id = $1 LIMIT 1', [fid]);
  if (r.rows.length === 0) return false;
  const ownerId = Number(r.rows[0].user_id);
  return ownerId === Number(reqUser.id) || (reqUser.parent_user_id && ownerId === Number(reqUser.parent_user_id));
}

router.get('/identities', auth, async (req, res) => {
  try {
    const farmId = req.query.farm_id ? parseInt(req.query.farm_id, 10) : null;
    if (req.user.role !== 'admin') {
      if (!farmId || !(await canAccessFarm(req.user, farmId))) {
        return res.status(403).json({ error: 'Không có quyền truy cập định danh GS1 của trang trại này.' });
      }
    }
    const entityType = GS1_ENTITY_TYPES.includes(req.query.entity_type) ? req.query.entity_type : null;
    const { items, pagination } = await repo.listGs1Identities(pool, {
      farmId,
      entityType,
      q: req.query.q || '',
      page: req.query.page || 1,
      pageSize: req.query.page_size || 5,
    });
    const origin = resolvePublicOrigin(req);
    res.json({
      success: true,
      origin,
      items: items.map((row) => repo.toUnifiedGs1Dto(row, origin)),
      pagination,
    });
  } catch (err) {
    res.status(500).json({ error: 'Lỗi tải danh sách định danh GS1.' });
  }
});

router.post('/identities', auth, async (req, res) => {
  try {
    const body = req.body || {};
    const entityType = String(body.entity_type || '').trim();
    const entityId = parseInt(body.entity_id, 10);
    const farmId = body.farm_id !== undefined && body.farm_id !== null ? parseInt(body.farm_id, 10) : null;

    if (!GS1_ENTITY_TYPES.includes(entityType) || isNaN(entityId) || entityId <= 0) {
      return res.status(400).json({ error: 'entity_type hoặc entity_id không hợp lệ.' });
    }
    if (!(await canAccessFarm(req.user, entityType === 'farm' ? entityId : farmId))) {
      return res.status(403).json({ error: 'Không có quyền cập nhật định danh GS1 cho trang trại này.' });
    }

    let gln = null;
    if (body.gln !== undefined && body.gln !== null && String(body.gln).trim() !== '') {
      const glnCheck = validateGs1Numeric(body.gln, GS1_ALLOWED_LENGTHS.GLN);
      if (!glnCheck.valid) return res.status(400).json({ error: `GLN không hợp lệ: ${glnCheck.reason}` });
      gln = glnCheck.normalized;
    }

    let gtin = null;
    let gs1Path = '';
    if (body.gtin !== undefined && body.gtin !== null && String(body.gtin).trim() !== '') {
      const built = buildGs1Path({
        gtin: body.gtin,
        lot: body.lot_code || null,
        serial: body.serial_number || null,
        expiryYymmdd: body.expiry_yymmdd || null,
      });
      if (!built.ok) return res.status(400).json({ error: built.error });
      gtin = validateGs1Numeric(body.gtin, GS1_ALLOWED_LENGTHS.GTIN).normalized;
      gs1Path = built.gs1Path;
    } else if (gln && entityType === 'farm') {
      gs1Path = `/414/${gln}`;
    } else {
      return res.status(400).json({ error: 'Cần cung cấp GTIN (hoặc GLN cho farm).' });
    }

    const mode = GS1_MODES.includes(body.mode) ? body.mode : 'sandbox';
    const saved = await repo.upsertGs1Identity(pool, {
      entityType,
      entityId,
      farmId: entityType === 'farm' ? entityId : farmId,
      gln,
      gtin,
      lotCode: body.lot_code ? String(body.lot_code).trim() : null,
      serialNumber: body.serial_number ? String(body.serial_number).trim() : null,
      expiryYymmdd: body.expiry_yymmdd ? String(body.expiry_yymmdd).trim() : null,
      gs1Path,
      mode,
    });
    const dto = repo.toUnifiedGs1Dto(saved, req);
    res.json({ success: true, identity: dto });
  } catch (err) {
    if (err && err.code === '23505') {
      return res.status(409).json({ error: 'Đường dẫn gs1_path đã được gán cho đối tượng khác.' });
    }
    res.status(500).json({ error: 'Lỗi lưu định danh GS1.' });
  }
});

router.get('/resolve', auth, async (req, res) => {
  try {
    const input = String(req.query.input || '').trim();
    if (!input) return res.status(400).json({ error: 'Thiếu tham số input.' });
    const origin = resolvePublicOrigin(req);

    const parsedUri = parseGs1DigitalLink(input);
    if (parsedUri) {
      const row = await repo.findIdentityByPath(pool, parsedUri.gs1Path);
      if (row && req.user.role !== 'admin' && !(await canAccessFarm(req.user, row.farm_id))) {
        return res.status(403).json({ error: 'Không có quyền xem định danh trang trại khác.' });
      }
      return res.json({
        success: true,
        kind: 'gs1_digital_link',
        parsed: parsedUri,
        identity: repo.toUnifiedGs1Dto(row, origin),
        digital_link_url: `${origin}${parsedUri.gs1Path}`,
      });
    }

    const rfidCheck = validateIso11784Rfid(input);
    if (rfidCheck.valid) {
      const rfidRow = await repo.findRfidMapping(pool, rfidCheck.rfid15Digit);
      if (rfidRow && req.user.role !== 'admin' && !(await canAccessFarm(req.user, rfidRow.farm_id))) {
        return res.status(403).json({ error: 'Không có quyền xem thẻ RFID trang trại khác.' });
      }
      const identityRow = rfidRow?.sgtin_path
        ? await repo.findIdentityByPath(pool, rfidRow.sgtin_path)
        : null;
      return res.json({
        success: true,
        kind: 'rfid_iso_11784',
        parsed: rfidCheck,
        rfid_mapping: rfidRow,
        identity: repo.toUnifiedGs1Dto(identityRow, origin),
      });
    }

    res.status(422).json({ error: 'Không nhận diện được chuẩn GS1 Digital Link hoặc RFID 15 số.' });
  } catch (err) {
    res.status(500).json({ error: 'Lỗi phân giải định danh GS1.' });
  }
});

router.get('/rfid-mappings', auth, async (req, res) => {
  try {
    const farmId = req.query.farm_id ? parseInt(req.query.farm_id, 10) : null;
    if (req.user.role !== 'admin') {
      if (!farmId || !(await canAccessFarm(req.user, farmId))) {
        return res.status(403).json({ error: 'Không có quyền truy cập thẻ RFID của trang trại này.' });
      }
    }
    const { items, pagination } = await repo.listRfidMappings(pool, {
      farmId,
      q: req.query.q || '',
      page: req.query.page || 1,
      pageSize: req.query.page_size || 5,
    });
    res.json({ success: true, items, pagination });
  } catch (err) {
    res.status(500).json({ error: 'Lỗi tải danh sách ánh xạ RFID.' });
  }
});

router.post('/rfid-mappings', auth, async (req, res) => {
  try {
    const body = req.body || {};
    const check = validateIso11784Rfid(body.rfid_15_digit || body.rfid);
    if (!check.valid) return res.status(400).json({ error: check.reason });

    const farmId = body.farm_id !== undefined && body.farm_id !== null ? parseInt(body.farm_id, 10) : null;
    if (!(await canAccessFarm(req.user, farmId))) {
      return res.status(403).json({ error: 'Không có quyền ánh xạ RFID cho trang trại này.' });
    }

    let sgtinPath = null;
    if (body.gtin && body.serial_number) {
      const built = buildGs1Path({ gtin: body.gtin, lot: body.lot_code, serial: body.serial_number });
      if (!built.ok) return res.status(400).json({ error: built.error });
      sgtinPath = built.gs1Path;
    } else if (body.sgtin_path) {
      const parsed = parseGs1DigitalLink(body.sgtin_path);
      if (!parsed) return res.status(400).json({ error: 'sgtin_path không đúng chuẩn GS1 Digital Link.' });
      sgtinPath = parsed.gs1Path;
    }

    const saved = await repo.upsertRfidMapping(pool, {
      rfid15Digit: check.rfid15Digit,
      rfidHex: body.rfid_hex ? String(body.rfid_hex).trim() : null,
      animalId: body.animal_id ? parseInt(body.animal_id, 10) : null,
      farmId,
      sgtinPath,
      countryCode: check.countryCode,
    });
    res.json({ success: true, rfid_mapping: saved });
  } catch (err) {
    res.status(500).json({ error: 'Lỗi lưu ánh xạ RFID 15 số.' });
  }
});

module.exports = router;
