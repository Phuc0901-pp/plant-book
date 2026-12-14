const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const pool = require('../../config/db');
const { generateFarmLiveApiKey } = require('./farms-api-control.service');

function timingSafeCompareStr(a, b) {
  if (!a || !b) return false;
  const bufA = Buffer.from(String(a), 'utf8');
  const bufB = Buffer.from(String(b), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function authenticateDatasetRequest(req, farm, farmId, providedApiKey) {
  const expectedApiKey = generateFarmLiveApiKey(farmId, farm.current_api_key_version);
  const legacyApiKeyV1 = `tb_live_${farmId}_` + crypto.createHmac('sha256', process.env.JWT_SECRET || 'tanbao-agtech-erp-secret').update(`farm_live_dataset_v1_${farmId}`).digest('hex').slice(0, 32);

  let authorizedViaApiKey = false;
  let authUser = null;

  if (providedApiKey && (timingSafeCompareStr(providedApiKey, expectedApiKey) || (Number(farm.current_api_key_version) === 1 && timingSafeCompareStr(providedApiKey, legacyApiKeyV1)))) {
    authorizedViaApiKey = true;
  } else if (providedApiKey) {
    return {
      ok: false,
      status: 401,
      body: {
        error: 'Mã API Key không hợp lệ hoặc đã bị Quản trị viên thu hồi / thay đổi.',
        code: 'INVALID_OR_REVOKED_API_KEY'
      }
    };
  } else {
    const authHeader = req.headers['authorization'];
    const rawToken = (authHeader && authHeader.startsWith('Bearer ')) ? authHeader.split(' ')[1] : req.query.token;
    if (!rawToken) {
      return {
        ok: false,
        status: 401,
        body: {
          error: 'Chưa xác thực. Vui lòng truyền ?api_key=<FARM_API_KEY> hoặc Header Authorization: Bearer <TOKEN>.'
        }
      };
    }
    try {
      const decoded = jwt.verify(rawToken, process.env.JWT_SECRET);
      const uRes = await pool.query("SELECT id, role, COALESCE(sub_role, 'owner') as sub_role, parent_user_id, farm_id, allow_view_finance, COALESCE(token_version, 1) as token_version FROM users WHERE id = $1 LIMIT 1", [decoded.id]);
      if (uRes.rows.length === 0) {
        return { ok: false, status: 401, body: { error: 'Tài khoản không tồn tại.' } };
      }
      const candidateUser = uRes.rows[0];
      const currentTv = Number(candidateUser.token_version || 1);
      if ((decoded.tv !== undefined && Number(decoded.tv) !== currentTv) || (decoded.tv === undefined && currentTv > 1)) {
        return { ok: false, status: 401, body: { error: 'Phiên đăng nhập đã bị thu hồi.', code: 'TOKEN_REVOKED' } };
      }
      authUser = candidateUser;
    } catch (_) {
      return { ok: false, status: 401, body: { error: 'Token không hợp lệ hoặc đã hết hạn.' } };
    }
  }

  if (!authorizedViaApiKey && authUser) {
    const isAssigned = authUser.farm_id && Number(farm.id) === Number(authUser.farm_id);
    const isParentOwner = authUser.parent_user_id && Number(farm.user_id) === Number(authUser.parent_user_id);
    if (authUser.role !== 'admin' && Number(farm.user_id) !== Number(authUser.id) && !isAssigned && !isParentOwner) {
      return { ok: false, status: 403, body: { error: 'Bạn không có quyền truy cập dữ liệu trang trại này.' } };
    }
  }

  const effectiveSubRole = String((authUser && authUser.sub_role) || 'owner').toLowerCase();
  const requestedCareWorkerMode = String(req.query.role || '').toLowerCase() === 'care_worker';
  const isRestrictedCareWorker = requestedCareWorkerMode || (
    !authorizedViaApiKey && authUser && authUser.role !== 'admin' && (
      effectiveSubRole === 'care_worker' || effectiveSubRole === 'auditor_readonly' || authUser.allow_view_finance === false
    )
  );

  return { ok: true, authorizedViaApiKey, authUser, effectiveSubRole, isRestrictedCareWorker };
}

async function fetchDatasetQueries(farmId, ownerId) {
  return Promise.all([
    pool.query('SELECT * FROM farm_plots WHERE farm_id = $1 ORDER BY plot_code ASC', [farmId]).catch(() => ({ rows: [] })),
    pool.query('SELECT * FROM plants WHERE farm_id = $1 AND deleted_at IS NULL ORDER BY id ASC', [farmId]),
    pool.query(`
      SELECT pl.*, u.full_name as actor_name
      FROM plant_logs pl
      JOIN plants p ON pl.plant_id = p.id
      LEFT JOIN users u ON u.id = pl.created_by
      WHERE p.farm_id = $1 AND (pl.is_deleted IS NOT TRUE)
      ORDER BY pl.id ASC
    `, [farmId]),
    pool.query(`
      SELECT pm.*
      FROM plant_media pm
      JOIN plants p ON pm.plant_id = p.id
      WHERE p.farm_id = $1
      ORDER BY pm.uploaded_at DESC
    `, [farmId]).catch(() => ({ rows: [] })),
    pool.query(`
      SELECT s.*,
             COALESCE(SUM(su.quantity), 0) as total_consumed_qty,
             COALESCE(SUM(su.total_cost), 0) as total_consumed_cost
      FROM supplies s
      LEFT JOIN supply_usages su ON su.supply_id = s.id AND (su.farm_id = $1 OR su.plant_id IN (SELECT id FROM plants WHERE farm_id = $1))
      WHERE s.farm_id = $1
         OR s.user_id = $2
         OR s.id IN (SELECT supply_id FROM supply_usages WHERE farm_id = $1 OR plant_id IN (SELECT id FROM plants WHERE farm_id = $1))
      GROUP BY s.id
      ORDER BY s.category ASC, s.name ASC
    `, [farmId, ownerId || 0]),
    pool.query(`
      SELECT su.*, s.name as supply_name, s.category as supply_category, s.unit as supply_unit,
             p.tree_code, p.plant_type
      FROM supply_usages su
      LEFT JOIN supplies s ON su.supply_id = s.id
      LEFT JOIN plants p ON su.plant_id = p.id
      WHERE su.farm_id = $1 OR p.farm_id = $1
      ORDER BY su.usage_date DESC, su.id DESC
    `, [farmId]),
    pool.query(`
      SELECT * FROM nfc_tags_inventory
      WHERE farm_id = $1 OR plant_id IN (SELECT id FROM plants WHERE farm_id = $1)
      ORDER BY id ASC
    `, [farmId]).catch(() => ({ rows: [] })),
    pool.query('SELECT * FROM devices WHERE farm_id = $1 ORDER BY id ASC', [farmId]).catch(() => ({ rows: [] })),
    pool.query('SELECT * FROM farm_iot_sensors WHERE farm_id = $1 LIMIT 1', [farmId]).catch(() => ({ rows: [] }))
  ]);
}

module.exports = { authenticateDatasetRequest, fetchDatasetQueries };
