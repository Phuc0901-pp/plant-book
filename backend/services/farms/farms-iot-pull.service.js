const pool = require('../../config/db');
const { setCache, delCache } = require('../../config/redis');
const iotPullService = require('../iotPullService');
const { verifyFarmOwnership, getFarmAppOrigin, buildEmptyIotResponse } = require('./farms-iot-helpers.service');
const { buildConnectedModuleResponse, buildTelemetrySensorPayload } = require('./farms-iot-response.service');

async function refreshFarmIotData(req, res) {
  try {
    const rawFarmId = String(req.params.id || '').trim();
    const farmId = /^\d+$/.test(rawFarmId) ? Number(rawFarmId) : NaN;
    const access = await verifyFarmOwnership(req.user, farmId);
    if (!access.ok) {
      return res.status(access.status).json({ error: access.error, code: access.code });
    }
    if (req.user && (req.user.role === 'auditor_readonly' || req.user.sub_role === 'auditor_readonly')) {
      return res.status(403).json({ error: 'Tài khoản kiểm toán viên chỉ có quyền xem (Read-Only).' });
    }

    await delCache(`farm_iot_${farmId}`);

    let modCheckRows = [];
    try {
      const modRes = await pool.query(
        'SELECT id, is_active FROM farm_iot_modules WHERE farm_id = $1 ORDER BY is_active DESC, id DESC LIMIT 1',
        [farmId]
      );
      modCheckRows = (modRes && modRes.rows) || [];
    } catch (_) {
      modCheckRows = [];
    }

    if (modCheckRows.length > 0 && modCheckRows[0].is_active === false) {
      return res.json(buildEmptyIotResponse(farmId));
    }

    if (modCheckRows.length > 0 && modCheckRows[0].is_active !== false) {
      const pulled = await iotPullService.getOrPullFarmIotData(farmId, {
        forceRefresh: true,
        appOrigin: getFarmAppOrigin(req),
        dbPool: pool,
        redisDel: delCache
      });
      if (pulled && pulled.module) {
        const pullFailed = Boolean(
          (pulled.diagnostic && pulled.diagnostic.ok === false)
          || pulled.module.render_mode === 'NONE'
          || Boolean(pulled.module.last_error)
        );
        const msg = pullFailed
          ? ((pulled.diagnostic && pulled.diagnostic.diagnostic_message) || 'Không thể làm mới dữ liệu từ thiết bị IoT.')
          : 'Đã làm mới dữ liệu cảm biến IoT thành công!';
        const payload = buildConnectedModuleResponse(farmId, pulled, msg);
        if (!pullFailed) {
          const ttlSec = Math.min(300, Math.max(15, Number(pulled.module.poll_interval_sec) || 60));
          await setCache(`farm_iot_${farmId}`, payload, ttlSec);
        }
        return res.json(payload);
      }
    }

    const updateRes = await pool.query('SELECT * FROM farm_iot_sensors WHERE farm_id = $1', [farmId]);
    if (!updateRes.rows || updateRes.rows.length === 0) {
      return res.json(buildEmptyIotResponse(farmId, 'Chưa kết nối thiết bị cảm biến IoT thực tế.'));
    }

    const row = updateRes.rows[0];
    if (row.source_module_id !== null && row.source_module_id !== undefined) {
      return res.json(buildEmptyIotResponse(farmId, 'Chưa kết nối thiết bị cảm biến IoT thực tế.'));
    }

    const { payload } = buildTelemetrySensorPayload(farmId, row, 'Đã làm mới dữ liệu cảm biến IoT thành công!');
    res.json(payload);
  } catch (err) {
    console.error('Error refreshing farm IoT data:', err);
    res.status(500).json({ error: 'Lỗi server khi làm mới dữ liệu cảm biến IoT.' });
  }
}

module.exports = { refreshFarmIotData };
