const express = require('express');
const router = express.Router();
const pool = require('../../config/db');
const auth = require('../../middleware/auth');
const admin = require('../../middleware/admin');
const { logAuditAction } = require('../history');
const jwt = require('jsonwebtoken');
const nfcSecurity = require('../../services/nfcSecurityService');
const { singleflight } = require('../../services/singleflight');
const { invalidateAndBroadcast } = require('../../services/eventBus');
const { logAudit } = require('../../services/auditLogger');
const { calculateSmartReminders } = require('../../services/agriReminder');

const checkTier = require('../../middleware/checkTier');
const crypto = require('crypto');
const { normalizeGpsPayload } = require('../../utils/geoIsoValidator');
const { withFarmHashChainLock } = require('../../services/hashChain.service');

function canonicalizeLogDetailsForHash(rawDetails) {
  let obj = rawDetails;
  if (typeof obj === 'string') {
    try { obj = JSON.parse(obj); } catch (_) { obj = {}; }
  }
  if (!obj || typeof obj !== 'object') return '{}';
  const volatileKeys = new Set(['edit_history', 'record_hash', 'prev_log_hash']);
  function sortValue(val) {
    if (Array.isArray(val)) return val.map(sortValue);
    if (val && typeof val === 'object' && !(val instanceof Date)) {
      const sorted = {};
      for (const k of Object.keys(val).sort()) {
        if (volatileKeys.has(k)) continue;
        const v = val[k];
        if (v !== undefined) sorted[k] = sortValue(v);
      }
      return sorted;
    }
    return val;
  }
  return JSON.stringify(sortValue(obj));
}

function normalizeHashLogDate(dVal) {
  if (!dVal) return '';
  if (dVal instanceof Date) return isNaN(dVal.getTime()) ? '' : dVal.toISOString().slice(0, 10);
  const s = String(dVal).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const parsed = new Date(s);
  return isNaN(parsed.getTime()) ? s : parsed.toISOString().slice(0, 10);
}

function computeCanonicalPlantLogHash(prevHash, logRow) {
  const safePrev = prevHash || 'GENESIS_00000000000000000000000000000000000000000000000000000000';
  const normDate = normalizeHashLogDate(logRow.log_date);
  const normOp = String(logRow.operator_name || '').trim();
  const normNote = String(logRow.note || '').trim();
  const canonDetails = canonicalizeLogDetailsForHash(logRow.details);
  const canonicalStr = `${safePrev}|${logRow.id}|${logRow.plant_id}|${logRow.log_type}|${normDate}|${logRow.batch_code || ''}|${normOp}|${normNote}|${canonDetails}`;
  return crypto.createHash('sha256').update(canonicalStr).digest('hex');
}

async function sealPlantLogHashChain(pool, logRow) {
  if (!logRow || !logRow.id) return logRow;
  let lockClient = null;
  let inTx = false;
  try {
    if (typeof pool.connect === 'function') {
      lockClient = await pool.connect();
      await lockClient.query('BEGIN');
      inTx = true;
    }
    const qClient = lockClient || pool;
    const farmRes = await qClient.query(`SELECT farm_id FROM plants WHERE id = $1 LIMIT 1`, [logRow.plant_id]);
    const farmId = (farmRes.rows[0] && farmRes.rows[0].farm_id) ? farmRes.rows[0].farm_id : 'GLOBAL';
    const lockKey = `farm_${farmId}`;

    await withFarmHashChainLock(lockKey, async () => {
      const prevRes = await qClient.query(
        `SELECT pl.record_hash
         FROM plant_logs pl
         LEFT JOIN plants p ON p.id = pl.plant_id
         WHERE pl.id < $1
           AND (pl.is_deleted IS NOT TRUE)
           AND pl.record_hash IS NOT NULL
           AND (p.farm_id IS NOT DISTINCT FROM (SELECT farm_id FROM plants WHERE id = $2 LIMIT 1))
         ORDER BY pl.id DESC
         LIMIT 1`,
        [logRow.id, logRow.plant_id]
      );
      const prevHash = (prevRes.rows[0] && prevRes.rows[0].record_hash)
        ? prevRes.rows[0].record_hash
        : 'GENESIS_00000000000000000000000000000000000000000000000000000000';
      const recordHash = computeCanonicalPlantLogHash(prevHash, logRow);
      await qClient.query(
        `UPDATE plant_logs SET prev_log_hash = $1, record_hash = $2, is_locked = true WHERE id = $3`,
        [prevHash, recordHash, logRow.id]
      );
      logRow.prev_log_hash = prevHash;
      logRow.record_hash = recordHash;
      logRow.is_locked = true;
    }, lockClient);

    if (inTx && lockClient) {
      await lockClient.query('COMMIT');
      inTx = false;
    }
  } catch (e) {
    if (inTx && lockClient) {
      await lockClient.query('ROLLBACK').catch(() => {});
    }
    console.warn('ISO27001 Hash-Chain warning:', e.message);
  } finally {
    if (lockClient && typeof lockClient.release === 'function') {
      lockClient.release();
    }
  }
  return logRow;
}

function isUserFinanceRedacted(user) {
  if (!user || user.role === 'admin') return false;
  if (user.allow_view_finance === false) return true;
  if (['care_worker', 'auditor_readonly'].includes(user.sub_role) && user.allow_view_finance !== true) return true;
  return false;
}

function sanitizeLogRowForUser(log, user) {
  if (!log || !isUserFinanceRedacted(user)) return log;
  let d = log.details || {};
  if (typeof d === 'string') {
    try { d = JSON.parse(d); } catch (_) { d = {}; }
  } else {
    d = { ...d };
  }
  delete d.total_revenue;
  delete d.revenue;
  delete d.price_per_tree;
  delete d.avg_price_per_fruit;
  delete d.total_cost;
  delete d.unit_price;
  delete d.package_price;
  d.finance_redacted = true;
  return {
    ...log,
    cost: 0,
    finance_redacted: true,
    details: d
  };
}

async function authorizeFarmAccess(db, reqUser, farmId, requireWrite = false) {
  const fId = parseInt(farmId, 10);
  if (isNaN(fId) || fId <= 0) {
    return { ok: false, status: 400, code: 'INVALID_FARM_ID', error: 'Mã trang trại không hợp lệ.' };
  }
  const farmRes = await db.query('SELECT id, user_id, name FROM farms WHERE id = $1 AND (is_deleted IS NOT TRUE) LIMIT 1', [fId]);
  if (farmRes.rows.length === 0) {
    return { ok: false, status: 404, code: 'FARM_NOT_FOUND', error: 'Trang trại không tồn tại.' };
  }
  const farm = farmRes.rows[0];
  if (reqUser && reqUser.role === 'admin') {
    return { ok: true, farm };
  }
  if (requireWrite && reqUser && reqUser.sub_role === 'auditor_readonly') {
    return { ok: false, status: 403, code: 'READONLY_ROLE_FORBIDDEN', error: 'Tài khoản Chỉ đọc (Auditor) không được phép thực hiện thao tác thay đổi dữ liệu.' };
  }
  const isOwner = reqUser && Number(farm.user_id) === Number(reqUser.id);
  const isAssigned = reqUser && reqUser.farm_id && Number(reqUser.farm_id) === Number(farm.id);
  const isParentOwner = reqUser && reqUser.parent_user_id && Number(reqUser.parent_user_id) === Number(farm.user_id);
  if (!isOwner && !isAssigned && !isParentOwner) {
    return { ok: false, status: 403, code: 'FARM_ACCESS_DENIED', error: 'Bạn không có quyền truy cập trang trại này.' };
  }
  return { ok: true, farm };
}

async function authorizePlantAccess(db, reqUser, plantId, requireWrite = false) {
  const pId = parseInt(plantId, 10);
  if (isNaN(pId) || pId <= 0) {
    return { ok: false, status: 400, code: 'INVALID_PLANT_ID', error: 'Mã cây trồng không hợp lệ.' };
  }
  const plantRes = await db.query(
    `SELECT p.id, p.farm_id, p.created_by, p.assigned_to_user_id, p.tree_code, p.nfc_uid, p.latitude, p.longitude, f.user_id as farm_owner_id, f.name as farm_name
     FROM plants p
     LEFT JOIN farms f ON f.id = p.farm_id
     WHERE p.id = $1 AND (p.deleted_at IS NULL)
     LIMIT 1`,
    [pId]
  );
  if (plantRes.rows.length === 0) {
    return { ok: false, status: 404, code: 'PLANT_NOT_FOUND', error: 'Không tìm thấy cây trồng.' };
  }
  const plant = plantRes.rows[0];
  if (reqUser && reqUser.role === 'admin') {
    return { ok: true, plant };
  }
  if (requireWrite && reqUser && reqUser.sub_role === 'auditor_readonly') {
    return { ok: false, status: 403, code: 'READONLY_ROLE_FORBIDDEN', error: 'Tài khoản Chỉ đọc (Auditor) không được phép thực hiện thao tác thay đổi dữ liệu.' };
  }
  const isOwner = reqUser && Number(plant.farm_owner_id) === Number(reqUser.id);
  const isSameFarm = reqUser && reqUser.farm_id && plant.farm_id && Number(reqUser.farm_id) === Number(plant.farm_id);
  const isParentOwner = reqUser && reqUser.parent_user_id && Number(plant.farm_owner_id) === Number(reqUser.parent_user_id);
  const isAssigned = reqUser && plant.assigned_to_user_id && Number(plant.assigned_to_user_id) === Number(reqUser.id);
  const isCreator = reqUser && plant.created_by && Number(plant.created_by) === Number(reqUser.id);
  if (!isOwner && !isSameFarm && !isParentOwner && !isAssigned && !isCreator) {
    return { ok: false, status: 403, code: 'PLANT_ACCESS_DENIED', error: 'Bạn không có quyền truy cập cây trồng thuộc trang trại khác.' };
  }
  return { ok: true, plant };
}

async function verifyPlantAccess(req, plantId) {
  if (req && req.user) {
    const authRes = await authorizePlantAccess(pool, req.user, plantId, false);
    return authRes.ok ? { ok: true, user: req.user, plant: authRes.plant } : authRes;
  }
  const authHeader = req.headers['authorization'];
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return {
      ok: false,
      status: 401,
      error: 'Vui lòng đăng nhập tài khoản thuộc trang trại này để thực hiện thao tác.'
    };
  }
  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const userRes = await pool.query('SELECT id, email, role, full_name, farm_id FROM users WHERE id = $1', [decoded.id]);
    if (userRes.rows.length === 0) {
      return { ok: false, status: 401, error: 'Tài khoản không tồn tại hoặc đã bị khóa.' };
    }
    const user = userRes.rows[0];

    const plantRes = await pool.query(`
      SELECT p.id, p.farm_id, p.created_by, p.assigned_to_user_id, f.user_id as farm_owner_id, f.name as farm_name
      FROM plants p
      LEFT JOIN farms f ON f.id = p.farm_id
      WHERE p.id = $1
    `, [plantId]);

    if (plantRes.rows.length === 0) {
      return { ok: false, status: 404, error: 'Không tìm thấy cây trồng.' };
    }
    const plant = plantRes.rows[0];

    if (user.role === 'admin') {
      return { ok: true, user, plant };
    }

    const isSameFarm = user.farm_id && plant.farm_id && (Number(user.farm_id) === Number(plant.farm_id));
    const isAssigned = plant.assigned_to_user_id && (Number(user.id) === Number(plant.assigned_to_user_id));
    const isCreator = plant.created_by && (Number(user.id) === Number(plant.created_by));
    const isOwner = plant.farm_owner_id && (Number(user.id) === Number(plant.farm_owner_id));

    if (isSameFarm || isAssigned || isCreator || isOwner) {
      return { ok: true, user, plant };
    }

    return {
      ok: false,
      status: 403,
      error: `Tài khoản "${user.full_name || user.email}" không thuộc trang trại "${plant.farm_name || 'này'}". Bạn chỉ có quyền xem thông tin mở (chỉ đọc), không có quyền điều chỉnh hoặc ghi nhật ký.`
    };
  } catch (err) {
    return { ok: false, status: 401, error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.' };
  }
}

function convertLogAmountToBaseSupplyQty(rawAmount, rawUnit, supplyUnit, logType) {
  const amt = parseFloat(rawAmount) || 0;
  if (amt <= 0) return 0;

  const rUnit = (rawUnit || '').toLowerCase().trim();
  const sUnit = (supplyUnit || 'kg').toLowerCase().trim();

  if (sUnit === 'kg' || sUnit === 'kilogram' || sUnit === 'ký' || sUnit === 'ky') {
    if (rUnit === 'gam' || rUnit === 'g' || rUnit === 'gram' || rUnit === 'gr') {
      return amt / 1000;
    }
    if (rUnit === 'mg' || rUnit === 'miligam') {
      return amt / 1000000;
    }
    if (rUnit === 'tạ' || rUnit === 'ta') {
      return amt * 100;
    }
    if (rUnit === 'tấn' || rUnit === 'tan') {
      return amt * 1000;
    }
    return amt;
  }

  if (sUnit === 'lít' || sUnit === 'lit' || sUnit === 'l') {
    if (rUnit === 'ml' || rUnit === 'cc' || rUnit === 'mililit') {
      return amt / 1000;
    }
    if (rUnit === 'm3' || rUnit === 'm³' || rUnit === 'khối') {
      return amt * 1000;
    }
    return amt;
  }

  if (sUnit === 'm3' || sUnit === 'm³' || sUnit === 'khối') {
    if (rUnit === 'lít' || rUnit === 'lit' || rUnit === 'l' || logType === 'Tưới nước') {
      return amt / 1000;
    }
    if (rUnit === 'ml' || rUnit === 'cc') {
      return amt / 1000000;
    }
    return amt;
  }

  if (sUnit === 'gam' || sUnit === 'g' || sUnit === 'gram') {
    if (rUnit === 'kg' || rUnit === 'kilogram' || rUnit === 'ký') {
      return amt * 1000;
    }
    return amt;
  }

  if (sUnit === 'ml') {
    if (rUnit === 'lít' || rUnit === 'lit' || rUnit === 'l') {
      return amt * 1000;
    }
    return amt;
  }

  return amt;
}

const multer = require('multer');
const storageService = require('../../services/storageService');
const { uploadFile, deleteFile } = {
  uploadFile: (name, buf, mime) => storageService.uploadFile(name, buf, mime),
  deleteFile: (name) => storageService.deleteFile(name)
};
const { v4: uuidv4 } = require('uuid');
const path = require('path');

const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: { fileSize: 100 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = /jpeg|jpg|png|gif|webp|mp4|mov|avi|mkv/;
    const ext = path.extname(file.originalname).toLowerCase().slice(1);
    if (allowed.test(ext)) cb(null, true);
    else cb(new Error('Chỉ chấp nhận ảnh và video.'));
  }
});

function generateSlug(plantType) {
  const base = (plantType || 'plant').toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, '-')
    .slice(0, 30);
  return `${base}-${uuidv4().slice(0, 8)}`;
}

function generatePublicPlantUrl(farmId, plantId, nfcUid, host, proto) {
  const fId = farmId || 0;
  const pId = plantId || 0;
  const baseUrl = host ? `${proto || 'https'}://${host}` : (process.env.BASE_URL || 'https://plant-book.onrender.com');
  if (nfcUid && String(nfcUid).trim()) {
    return `${baseUrl}/${fId}/${pId}/${encodeURIComponent(String(nfcUid).trim())}`;
  }
  return `${baseUrl}/${fId}/${pId}`;
}

function formatStandardNfcUid(rawUid) {
  if (!rawUid || typeof rawUid !== 'string') return null;
  let clean = decodeURIComponent(rawUid).trim().toUpperCase();
  if (!clean) return null;
  const pureHex = clean.replace(/[^0-9A-F]/g, '');
  if (/^[0-9A-F]+$/.test(clean) && (clean.length === 8 || clean.length === 14 || clean.length === 20)) {
    return clean.match(/.{1,2}/g).join(':');
  }
  if (/^[0-9A-F]{2}([-\s][0-9A-F]{2}){3,9}$/.test(clean)) {
    return clean.replace(/[-\s]+/g, ':');
  }
  if (pureHex.length === 14 && !clean.includes(':')) {
    return pureHex.match(/.{1,2}/g).join(':');
  }
  return clean;
}

async function syncPlantNfcToInventory(dbClient, { nfcUid, farmId, plantId, userId = null, lat = null, lng = null, hmacSig = null }) {
  const cleanUid = formatStandardNfcUid(nfcUid);
  if (!cleanUid) return null;
  const cleanRaw = cleanUid.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  const parsedLat = (lat !== undefined && lat !== null && lat !== '' && !isNaN(parseFloat(lat))) ? parseFloat(lat) : null;
  const parsedLng = (lng !== undefined && lng !== null && lng !== '' && !isNaN(parseFloat(lng))) ? parseFloat(lng) : null;

  try {
    const existing = await dbClient.query(
      `SELECT id, nfc_uid FROM nfc_tags_inventory
       WHERE UPPER(TRIM(nfc_uid)) = UPPER($1)
          OR UPPER(regexp_replace(COALESCE(nfc_uid, ''), '[^A-Za-z0-9]', '', 'g')) = $2
       LIMIT 1`,
      [cleanUid, cleanRaw]
    );

    if (existing.rows.length > 0) {
      await dbClient.query(
        `UPDATE nfc_tags_inventory
         SET farm_id = COALESCE($1, farm_id),
             plant_id = $2,
             status = 'assigned',
             hmac_signature = COALESCE($3, hmac_signature),
             last_scanned_lat = COALESCE($4, last_scanned_lat),
             last_scanned_lng = COALESCE($5, last_scanned_lng),
             last_scanned_at = NOW(),
             tagged_at = COALESCE(tagged_at, NOW())
         WHERE id = $6`,
        [farmId || null, plantId || null, hmacSig, parsedLat, parsedLng, existing.rows[0].id]
      );
      return existing.rows[0].id;
    } else {
      const ins = await dbClient.query(
        `INSERT INTO nfc_tags_inventory (nfc_uid, farm_id, plant_id, status, hmac_signature, last_scanned_lat, last_scanned_lng, last_scanned_at, tagged_at, created_by)
         VALUES ($1, $2, $3, 'assigned', $4, $5, $6, NOW(), NOW(), $7)
         ON CONFLICT (nfc_uid) DO UPDATE
         SET farm_id = COALESCE(EXCLUDED.farm_id, nfc_tags_inventory.farm_id),
             plant_id = EXCLUDED.plant_id,
             status = 'assigned',
             hmac_signature = COALESCE(EXCLUDED.hmac_signature, nfc_tags_inventory.hmac_signature),
             last_scanned_lat = COALESCE(EXCLUDED.last_scanned_lat, nfc_tags_inventory.last_scanned_lat),
             last_scanned_lng = COALESCE(EXCLUDED.last_scanned_lng, nfc_tags_inventory.last_scanned_lng),
             last_scanned_at = NOW(),
             tagged_at = COALESCE(nfc_tags_inventory.tagged_at, NOW())
         RETURNING id`,
        [cleanUid, farmId || null, plantId || null, hmacSig, parsedLat, parsedLng, userId || null]
      );
      return ins.rows[0]?.id || null;
    }
  } catch (err) {
    console.warn('syncPlantNfcToInventory warning:', err.message);
    return null;
  }
}

let _nfcColumnsEnsured = false;
async function ensureNfcInventoryColumns(dbClient) {
  if (_nfcColumnsEnsured) return;
  try {
    await dbClient.query(`
      CREATE TABLE IF NOT EXISTS nfc_tags_inventory (
        id SERIAL PRIMARY KEY,
        farm_id INTEGER REFERENCES farms(id) ON DELETE CASCADE,
        nfc_uid VARCHAR(100) UNIQUE NOT NULL,
        status VARCHAR(50) DEFAULT 'unassigned',
        plant_id INTEGER REFERENCES plants(id) ON DELETE SET NULL,
        last_counter INT DEFAULT 0,
        hmac_signature VARCHAR(128) NULL,
        signature VARCHAR(128) NULL,
        lock_password_hash VARCHAR(128) NULL,
        last_scanned_lat NUMERIC NULL,
        last_scanned_lng NUMERIC NULL,
        last_scanned_at TIMESTAMPTZ NULL,
        scanned_at TIMESTAMPTZ DEFAULT NOW(),
        assigned_at TIMESTAMPTZ DEFAULT NOW(),
        tagged_at TIMESTAMPTZ NULL,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW(),
        created_by INTEGER REFERENCES users(id)
      );
      ALTER TABLE nfc_tags_inventory ADD COLUMN IF NOT EXISTS farm_id INTEGER REFERENCES farms(id) ON DELETE CASCADE;
      ALTER TABLE nfc_tags_inventory ADD COLUMN IF NOT EXISTS status VARCHAR(50) DEFAULT 'unassigned';
      ALTER TABLE nfc_tags_inventory ADD COLUMN IF NOT EXISTS plant_id INTEGER REFERENCES plants(id) ON DELETE SET NULL;
      ALTER TABLE nfc_tags_inventory ADD COLUMN IF NOT EXISTS scanned_at TIMESTAMPTZ DEFAULT NOW();
      ALTER TABLE nfc_tags_inventory ADD COLUMN IF NOT EXISTS assigned_at TIMESTAMPTZ DEFAULT NOW();
      ALTER TABLE nfc_tags_inventory ADD COLUMN IF NOT EXISTS tagged_at TIMESTAMPTZ NULL;
      ALTER TABLE nfc_tags_inventory ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();
      ALTER TABLE nfc_tags_inventory ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();
      ALTER TABLE nfc_tags_inventory ADD COLUMN IF NOT EXISTS signature VARCHAR(128) NULL;
      ALTER TABLE nfc_tags_inventory ADD COLUMN IF NOT EXISTS last_scanned_lat NUMERIC NULL;
      ALTER TABLE nfc_tags_inventory ADD COLUMN IF NOT EXISTS last_scanned_lng NUMERIC NULL;
      CREATE UNIQUE INDEX IF NOT EXISTS idx_nfc_tags_inventory_uid_uniq ON nfc_tags_inventory(nfc_uid);
    `);
    _nfcColumnsEnsured = true;
  } catch (err) {
    console.warn('ensureNfcInventoryColumns notice:', err.message);
  }
}

async function reconcileFarmNfcInventory(dbClient, farmId) {
  if (!farmId || isNaN(parseInt(farmId, 10))) return;
  const fId = parseInt(farmId, 10);
  try {
    await ensureNfcInventoryColumns(dbClient);
    await dbClient.query(
      `UPDATE nfc_tags_inventory n
       SET farm_id = p.farm_id,
           plant_id = p.id,
           status = 'assigned',
           tagged_at = COALESCE(n.tagged_at, p.updated_at, NOW()),
           last_scanned_lat = COALESCE(p.latitude, n.last_scanned_lat),
           last_scanned_lng = COALESCE(p.longitude, n.last_scanned_lng)
       FROM plants p
       WHERE p.farm_id = $1
         AND p.deleted_at IS NULL
         AND p.nfc_uid IS NOT NULL
         AND TRIM(p.nfc_uid) != ''
         AND (
           UPPER(TRIM(n.nfc_uid)) = UPPER(TRIM(p.nfc_uid))
           OR UPPER(regexp_replace(COALESCE(n.nfc_uid, ''), '[^A-Za-z0-9]', '', 'g')) = UPPER(regexp_replace(p.nfc_uid, '[^A-Za-z0-9]', '', 'g'))
         )
         AND (n.plant_id IS DISTINCT FROM p.id OR n.farm_id IS DISTINCT FROM p.farm_id OR n.status != 'assigned')`,
      [fId]
    );

    await dbClient.query(
      `INSERT INTO nfc_tags_inventory (nfc_uid, farm_id, plant_id, status, tagged_at, last_scanned_lat, last_scanned_lng, created_by)
       SELECT DISTINCT ON (UPPER(TRIM(p.nfc_uid)))
         UPPER(TRIM(p.nfc_uid)),
         p.farm_id,
         p.id,
         'assigned',
         COALESCE(p.updated_at, NOW()),
         p.latitude,
         p.longitude,
         p.created_by
       FROM plants p
       WHERE p.farm_id = $1
         AND p.deleted_at IS NULL
         AND p.nfc_uid IS NOT NULL
         AND TRIM(p.nfc_uid) != ''
         AND NOT EXISTS (
           SELECT 1 FROM nfc_tags_inventory n
           WHERE UPPER(TRIM(n.nfc_uid)) = UPPER(TRIM(p.nfc_uid))
              OR UPPER(regexp_replace(COALESCE(n.nfc_uid, ''), '[^A-Za-z0-9]', '', 'g')) = UPPER(regexp_replace(p.nfc_uid, '[^A-Za-z0-9]', '', 'g'))
         )
       ORDER BY UPPER(TRIM(p.nfc_uid)), p.id DESC
       ON CONFLICT (nfc_uid) DO UPDATE
       SET farm_id = EXCLUDED.farm_id,
           plant_id = EXCLUDED.plant_id,
           status = 'assigned',
           tagged_at = COALESCE(nfc_tags_inventory.tagged_at, EXCLUDED.tagged_at),
           last_scanned_lat = COALESCE(EXCLUDED.last_scanned_lat, nfc_tags_inventory.last_scanned_lat),
           last_scanned_lng = COALESCE(EXCLUDED.last_scanned_lng, nfc_tags_inventory.last_scanned_lng)`,
      [fId]
    );

    await dbClient.query(
      `UPDATE nfc_tags_inventory n
       SET status = 'unassigned',
           plant_id = NULL,
           tagged_at = NULL
       WHERE n.farm_id = $1
         AND n.status = 'assigned'
         AND NOT EXISTS (
           SELECT 1 FROM plants p
           WHERE p.deleted_at IS NULL
             AND p.nfc_uid IS NOT NULL
             AND TRIM(p.nfc_uid) != ''
             AND (
               p.id = n.plant_id
               OR UPPER(regexp_replace(p.nfc_uid, '[^A-Za-z0-9]', '', 'g')) = UPPER(regexp_replace(COALESCE(n.nfc_uid, ''), '[^A-Za-z0-9]', '', 'g'))
             )
         )`,
      [fId]
    );
  } catch (err) {
    console.warn('reconcileFarmNfcInventory warning:', err.message);
  }
}

const LEGACY_LABOR_LOG_TYPES = [
  'Nhân công', 'Cắt lá', 'Cắt tỉa', 'Cắt cành', 'Tỉa cành/lá',
  'Tỉa hoa', 'Tỉa quả', 'Tỉa quả/hoa', 'Thụ phấn', 'Làm cỏ'
];

const FRUIT_AUDIT_STAGES = ['Đậu quả', 'Quả non', 'Quả chín'];

function normalizeFruitAuditStage(rawStage) {
  const s = String(rawStage || '').trim();
  const lower = s.toLowerCase();
  if (!s) return 'Đậu quả';
  if (lower.includes('đậu') || lower.includes('dau')) return 'Đậu quả';
  if (lower.includes('non')) return 'Quả non';
  if (lower.includes('chín') || lower.includes('chin')) return 'Quả chín';
  return FRUIT_AUDIT_STAGES.includes(s) ? s : 'Đậu quả';
}

function formatViShortDate(dateVal) {
  if (!dateVal) return '';
  const str = String(dateVal).slice(0, 10);
  const parts = str.split('-');
  if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
  const d = new Date(dateVal);
  if (isNaN(d.getTime())) return str;
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function buildAuditDeltaLabel(deltaCount, deltaPct) {
  if (deltaCount < 0) {
    return `Suy giảm ${Math.abs(deltaCount)} quả (${deltaPct}%)`;
  }
  if (deltaCount > 0) {
    return `Tăng ${deltaCount} quả (+${deltaPct}%)`;
  }
  return 'Giữ nguyên số quả (0%)';
}

function normalizeCareLogType(rawLogType, parsedDetails = {}) {
  const effectiveLogType = rawLogType || 'Nhật ký chăm sóc';
  const lower = String(effectiveLogType).toLowerCase();
  if (
    lower.includes('kiểm toán quả') ||
    lower.includes('kiem toan qua') ||
    lower.includes('đếm quả') ||
    (parsedDetails && (parsedDetails.audit_stage || parsedDetails.fruit_stage))
  ) {
    const stage = normalizeFruitAuditStage(parsedDetails.audit_stage || parsedDetails.fruit_stage);
    parsedDetails.audit_stage = stage;
    parsedDetails.fruit_stage = stage;
    return 'Kiểm toán quả';
  }
  if (
    lower.includes('thu hoạch') ||
    lower.includes('harvest') ||
    parseFloat(parsedDetails.fruit_count) > 0 ||
    parseFloat(parsedDetails.price_per_tree) > 0 ||
    parseFloat(parsedDetails.total_revenue) > 0
  ) {
    return 'Thu hoạch';
  }
  const laborAliases = LEGACY_LABOR_LOG_TYPES.filter(t => t !== 'Nhân công');
  if (laborAliases.some(alias => alias.toLowerCase() === lower.trim())) {
    if (!parsedDetails.work_content) {
      parsedDetails.work_content = String(effectiveLogType).trim();
    }
    return 'Nhân công';
  }
  return effectiveLogType;
}

async function enrichFruitAuditAndHarvestDetails(dbPool, { plantId, logDate, logType, details = {}, excludeLogId = null }) {
  if (!dbPool || !plantId || (logType !== 'Kiểm toán quả' && logType !== 'Thu hoạch')) {
    return details;
  }

  const effectiveDateStr = logDate ? String(logDate).slice(0, 10) : new Date().toISOString().slice(0, 10);
  let prevRow = null;

  try {
    const excludeClause = excludeLogId ? 'AND id != $3' : '';
    const params = excludeLogId
      ? [plantId, effectiveDateStr, parseInt(excludeLogId, 10)]
      : [plantId, effectiveDateStr];

    const resBefore = await dbPool.query(
      `SELECT id, log_date, details
       FROM plant_logs
       WHERE plant_id = $1
         AND log_type = 'Kiểm toán quả'
         AND (is_deleted IS NOT TRUE)
         AND log_date::date <= $2::date
         ${excludeClause}
       ORDER BY log_date DESC, id DESC
       LIMIT 1`,
      params
    );
    if (resBefore.rows.length > 0) {
      prevRow = resBefore.rows[0];
    } else {
      const fbParams = excludeLogId ? [plantId, parseInt(excludeLogId, 10)] : [plantId];
      const fbClause = excludeLogId ? 'AND id != $2' : '';
      const resAny = await dbPool.query(
        `SELECT id, log_date, details
         FROM plant_logs
         WHERE plant_id = $1
           AND log_type = 'Kiểm toán quả'
           AND (is_deleted IS NOT TRUE)
           ${fbClause}
         ORDER BY log_date DESC, id DESC
         LIMIT 1`,
        fbParams
      );
      if (resAny.rows.length > 0) prevRow = resAny.rows[0];
    }
  } catch (err) {
    console.warn('enrichFruitAuditAndHarvestDetails query warning:', err.message);
    return details;
  }

  if (logType === 'Kiểm toán quả') {
    const currStage = normalizeFruitAuditStage(details.audit_stage || details.fruit_stage);
    details.audit_stage = currStage;
    details.fruit_stage = currStage;
    const currCount = parseInt(details.fruit_count ?? details.amount ?? 0, 10);
    if (!isNaN(currCount) && currCount >= 0) {
      details.fruit_count = currCount;
      details.amount = currCount;
      details.unit = details.unit || 'quả';
    }

    if (prevRow && !isNaN(currCount)) {
      let prevDet = {};
      try {
        prevDet = typeof prevRow.details === 'string' ? JSON.parse(prevRow.details) : (prevRow.details || {});
      } catch (_) { prevDet = {}; }
      const prevCount = parseInt(prevDet.fruit_count ?? prevDet.amount, 10);
      if (!isNaN(prevCount)) {
        const prevStage = normalizeFruitAuditStage(prevDet.audit_stage || prevDet.fruit_stage);
        const prevDateIso = prevRow.log_date ? new Date(prevRow.log_date).toISOString().slice(0, 10) : '';
        const deltaCount = currCount - prevCount;
        const deltaPct = prevCount > 0 ? Number(((deltaCount / prevCount) * 100).toFixed(1)) : 0;
        const deltaLabel = buildAuditDeltaLabel(deltaCount, deltaPct);

        details.prev_stage = prevStage;
        details.prev_fruit_count = prevCount;
        details.prev_log_date = prevDateIso;
        details.delta_count = deltaCount;
        details.delta_pct = deltaPct;
        details.comparison_text = `${prevStage} (${formatViShortDate(prevDateIso)}): ${prevCount} quả → ${currStage} (${formatViShortDate(effectiveDateStr)}): ${currCount} quả (${deltaLabel})`;
      }
    } else if (!isNaN(currCount)) {
      delete details.prev_stage;
      delete details.prev_fruit_count;
      delete details.prev_log_date;
      delete details.delta_count;
      delete details.delta_pct;
      details.comparison_text = `Khởi tạo mốc ${currStage} (${formatViShortDate(effectiveDateStr)}): ${currCount} quả`;
    }
  } else if (logType === 'Thu hoạch') {
    const harvestCount = parseInt(details.fruit_count, 10);
    if (prevRow && !isNaN(harvestCount) && harvestCount > 0) {
      let prevDet = {};
      try {
        prevDet = typeof prevRow.details === 'string' ? JSON.parse(prevRow.details) : (prevRow.details || {});
      } catch (_) { prevDet = {}; }
      const prevCount = parseInt(prevDet.fruit_count ?? prevDet.amount, 10);
      if (!isNaN(prevCount)) {
        const prevStage = normalizeFruitAuditStage(prevDet.audit_stage || prevDet.fruit_stage);
        const prevDateIso = prevRow.log_date ? new Date(prevRow.log_date).toISOString().slice(0, 10) : '';
        const deltaCount = harvestCount - prevCount;
        const deltaPct = prevCount > 0 ? Number(((deltaCount / prevCount) * 100).toFixed(1)) : 0;
        const deltaLabel = buildAuditDeltaLabel(deltaCount, deltaPct);

        details.prev_audit_stage = prevStage;
        details.prev_audit_count = prevCount;
        details.prev_audit_date = prevDateIso;
        details.harvest_delta_count = deltaCount;
        details.harvest_delta_pct = deltaPct;
        details.harvest_comparison_text = `So với Kiểm toán ${prevStage} (${formatViShortDate(prevDateIso)}: ${prevCount} quả): Thu hoạch ${harvestCount} quả (${deltaLabel})`;
      }
    }
  }

  return details;
}

function buildLogFilterQuery(req, bodyOrQuery) {
  let baseQuery = `
    FROM plant_logs pl
    LEFT JOIN plants p ON pl.plant_id = p.id
    LEFT JOIN farms f ON f.id = p.farm_id
    LEFT JOIN users u ON pl.created_by = u.id
    WHERE (pl.is_deleted IS NOT TRUE)
  `;
  const params = [];
  let idx = 1;

  if (req.user && req.user.role !== 'admin') {
    baseQuery += ` AND (pl.created_by = $${idx} OR f.user_id = $${idx} OR f.id = (SELECT farm_id FROM users WHERE id = $${idx}) OR p.assigned_to_user_id = $${idx}) `;
    params.push(req.user.id);
    idx++;
  }

  if (Array.isArray(bodyOrQuery.log_ids) && bodyOrQuery.log_ids.length > 0) {
    const ids = bodyOrQuery.log_ids.map(Number).filter(n => !isNaN(n) && n > 0);
    if (ids.length > 0) {
      baseQuery += ` AND pl.id = ANY($${idx}::int[]) `;
      params.push(ids);
      idx++;
    }
  }

  if (bodyOrQuery.farm_id && bodyOrQuery.farm_id !== 'all') {
    baseQuery += ` AND (p.farm_id = $${idx} OR (pl.plant_id IS NULL AND f.id = $${idx})) `;
    params.push(Number(bodyOrQuery.farm_id));
    idx++;
  }

  if (bodyOrQuery.plant_id && bodyOrQuery.plant_id !== 'all') {
    if (!isNaN(Number(bodyOrQuery.plant_id))) {
      baseQuery += ` AND (pl.plant_id = $${idx} OR p.tree_code = $${idx}::text) `;
      params.push(Number(bodyOrQuery.plant_id));
      idx++;
    } else {
      baseQuery += ` AND p.tree_code = $${idx} `;
      params.push(String(bodyOrQuery.plant_id).trim());
      idx++;
    }
  }

  if (bodyOrQuery.log_type && bodyOrQuery.log_type !== 'all') {
    const cleanLogType = String(bodyOrQuery.log_type).trim();
    if (cleanLogType === 'Nhân công') {
      baseQuery += ` AND pl.log_type = ANY($${idx}::text[]) `;
      params.push(LEGACY_LABOR_LOG_TYPES);
    } else {
      baseQuery += ` AND pl.log_type = $${idx} `;
      params.push(cleanLogType);
    }
    idx++;
  }

  if (bodyOrQuery.date_mode === 'single' && bodyOrQuery.date) {
    baseQuery += ` AND pl.log_date = $${idx}::date `;
    params.push(bodyOrQuery.date);
    idx++;
  } else if (bodyOrQuery.date_mode === 'range') {
    if (bodyOrQuery.from_date) {
      baseQuery += ` AND pl.log_date >= $${idx}::date `;
      params.push(bodyOrQuery.from_date);
      idx++;
    }
    if (bodyOrQuery.to_date) {
      baseQuery += ` AND pl.log_date <= $${idx}::date `;
      params.push(bodyOrQuery.to_date);
      idx++;
    }
  } else if (bodyOrQuery.date) {
    baseQuery += ` AND pl.log_date = $${idx}::date `;
    params.push(bodyOrQuery.date);
    idx++;
  }

  if (bodyOrQuery.keyword && String(bodyOrQuery.keyword).trim()) {
    baseQuery += ` AND (
      p.tree_code ILIKE $${idx}
      OR pl.note ILIKE $${idx}
      OR pl.log_type ILIKE $${idx}
      OR f.name ILIKE $${idx}
      OR CAST(pl.details AS TEXT) ILIKE $${idx}
    ) `;
    params.push(`%${String(bodyOrQuery.keyword).trim()}%`);
    idx++;
  }

  return { baseQuery, params };
}

function isFullNfcUid(uid) {
  if (!uid || typeof uid !== 'string') return false;
  const clean = decodeURIComponent(uid).trim();
  if (/^([0-9A-Fa-f]{2}[:-]){3,9}[0-9A-Fa-f]{2}$/.test(clean)) return true;
  if (/^[0-9A-Fa-f]{8,20}$/.test(clean) && !isNaN(Number('0x' + clean))) return true;
  return false;
}

const queueService = require('../../services/queueService');
const notificationDispatcher = require('../../services/notificationDispatcher');

module.exports = {
  pool, auth, admin, logAuditAction, jwt, nfcSecurity,
  singleflight, invalidateAndBroadcast, logAudit, calculateSmartReminders,
  checkTier, crypto, normalizeGpsPayload, multer, storageService,
  uploadFile, deleteFile, uuidv4, path, upload, queueService, notificationDispatcher,
  withFarmHashChainLock, sealPlantLogHashChain, canonicalizeLogDetailsForHash, computeCanonicalPlantLogHash, isUserFinanceRedacted,
  sanitizeLogRowForUser, verifyPlantAccess, authorizeFarmAccess, authorizePlantAccess, convertLogAmountToBaseSupplyQty,
  generateSlug, generatePublicPlantUrl, formatStandardNfcUid,
  syncPlantNfcToInventory, ensureNfcInventoryColumns, reconcileFarmNfcInventory,
  buildLogFilterQuery, isFullNfcUid, LEGACY_LABOR_LOG_TYPES, normalizeCareLogType,
  FRUIT_AUDIT_STAGES, normalizeFruitAuditStage, enrichFruitAuditAndHarvestDetails
};
