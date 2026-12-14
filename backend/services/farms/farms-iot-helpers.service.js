const pool = require('../../config/db');

async function verifyFarmOwnership(reqUser, farmId) {
  if (!Number.isInteger(farmId) || farmId <= 0) {
    return { ok: false, status: 400, error: 'Mã trang trại không hợp lệ.', code: 'INVALID_FARM_ID' };
  }
  const readDb = pool.readPool || pool;
  const farmRes = await readDb.query(
    'SELECT id, user_id FROM farms WHERE id = $1 AND (is_deleted IS NOT TRUE) LIMIT 1',
    [farmId]
  );
  if (farmRes.rows.length === 0) {
    return { ok: false, status: 404, error: 'Không tìm thấy trang trại.', code: 'FARM_NOT_FOUND' };
  }
  const farm = farmRes.rows[0];
  if (reqUser && reqUser.role === 'admin') {
    return { ok: true, farm };
  }
  const isOwner = reqUser && Number(farm.user_id) === Number(reqUser.id);
  const isParentOwner = reqUser && reqUser.parent_user_id && Number(farm.user_id) === Number(reqUser.parent_user_id);
  const isAssignedFarm = reqUser && reqUser.farm_id && Number(farm.id) === Number(reqUser.farm_id);
  if (isOwner || isParentOwner || isAssignedFarm) {
    return { ok: true, farm };
  }
  return {
    ok: false,
    status: 403,
    error: 'Bạn không có quyền truy cập dữ liệu IoT của trang trại này.',
    code: 'FARM_ACCESS_DENIED'
  };
}

function parseJsonField(val, fallback = null) {
  if (val === undefined || val === null) return fallback;
  if (typeof val === 'string') {
    try {
      return JSON.parse(val);
    } catch (_) {
      return fallback;
    }
  }
  return val;
}

function normalizeSensorBucket(val) {
  const parsed = parseJsonField(val, null);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || Object.keys(parsed).length === 0) {
    return null;
  }
  return parsed;
}

function getFarmAppOrigin(req) {
  const host = typeof req.get === 'function' ? req.get('host') : null;
  if (!host) return null;
  const proto = String((req.headers && req.headers['x-forwarded-proto']) || req.protocol || 'http').split(',')[0].trim();
  return `${proto}://${host}`;
}

function buildEmptyIotResponse(farmId, message = null) {
  const payload = {
    success: true,
    farm_id: farmId,
    status: 'NO_DEVICE_CONNECTED',
    device_connected: false,
    air_data: null,
    soil_data: null,
    water_data: null,
    weather_forecast: [],
    api_page: {
      attached: false,
      render_mode: 'NONE',
      page_url: null,
      iframe_blocked: false,
      block_reason: null
    },
    device_meta: null,
    normalized_readings: []
  };
  if (message) {
    payload.message = message;
  }
  return payload;
}

function deriveModuleBlockReason(mod, diag) {
  if (diag && diag.block_reason) {
    return diag.block_reason;
  }
  if (mod && mod.last_http_status !== null && mod.last_http_status !== undefined && Number(mod.last_http_status) >= 400) {
    return `HTTP_${Number(mod.last_http_status)}`;
  }
  if (mod && mod.last_error) {
    const errText = String(mod.last_error).trim();
    if (/^[A-Z][A-Z0-9_]+$/.test(errText)) return errText;
    if (/ssrf/i.test(errText)) return 'SSRF_BLOCKED';
    if (/timed out|timeout/i.test(errText)) return 'REQUEST_TIMEOUT';
    if (/decrypt/i.test(errText)) return 'VAULT_DECRYPT_ERROR';
    if (/malformed json/i.test(errText)) return 'INVALID_JSON';
    if (/unsupported upstream content type/i.test(errText)) return 'UNSUPPORTED_CONTENT_TYPE';
    return 'UPSTREAM_PULL_ERROR';
  }
  if (mod && mod.iframe_blocked) {
    return 'IFRAME_BLOCKED';
  }
  return null;
}

module.exports = {
  verifyFarmOwnership,
  parseJsonField,
  normalizeSensorBucket,
  getFarmAppOrigin,
  buildEmptyIotResponse,
  deriveModuleBlockReason
};
