const pool = require('../../config/db');
const { getCache, setCache, delCache } = require('../../config/redis');
const { singleflight } = require('../singleflight');
const iotPullService = require('../iotPullService');
const { deepCleanMojibake } = require('./farms-iot-mojibake.service');
const { verifyFarmOwnership, getFarmAppOrigin, buildEmptyIotResponse } = require('./farms-iot-helpers.service');
const { buildConnectedModuleResponse, buildTelemetrySensorPayload } = require('./farms-iot-response.service');

async function getFarmIotData(req, res) {
  try {
    const rawFarmId = String(req.params.id || '').trim();
    const farmId = /^\d+$/.test(rawFarmId) ? Number(rawFarmId) : NaN;
    const access = await verifyFarmOwnership(req.user, farmId);
    if (!access.ok) {
      return res.status(access.status).json({ error: access.error, code: access.code });
    }
    const cacheKey = `farm_iot_${farmId}`;
    const cachedData = await getCache(cacheKey);
    if (cachedData) {
      return res.json(deepCleanMojibake(cachedData));
    }

    const payload = await singleflight.do(cacheKey, async () => {
      const recheck = await getCache(cacheKey);
      if (recheck) return deepCleanMojibake(recheck);
      const readDb = pool.readPool || pool;

      let modCheckRows = [];
      try {
        const modRes = await readDb.query(
          'SELECT id, is_active FROM farm_iot_modules WHERE farm_id = $1 ORDER BY is_active DESC, id DESC LIMIT 1',
          [farmId]
        );
        modCheckRows = (modRes && modRes.rows) || [];
      } catch (_) {
        modCheckRows = [];
      }

      if (modCheckRows.length > 0 && modCheckRows[0].is_active === false) {
        return buildEmptyIotResponse(farmId);
      }

      if (modCheckRows.length > 0 && modCheckRows[0].is_active !== false) {
        const pulled = await iotPullService.getOrPullFarmIotData(farmId, {
          forceRefresh: false,
          appOrigin: getFarmAppOrigin(req),
          dbPool: pool,
          redisDel: delCache
        });
        if (pulled && pulled.module) {
          const built = buildConnectedModuleResponse(farmId, pulled);
          const pullFailed = Boolean(
            (pulled.diagnostic && pulled.diagnostic.ok === false)
            || pulled.module.render_mode === 'NONE'
            || Boolean(pulled.module.last_error)
          );
          if (!pullFailed) {
            const ttlSec = Math.min(300, Math.max(15, Number(pulled.module.poll_interval_sec) || 60));
            await setCache(cacheKey, built, ttlSec);
          }
          return built;
        }
      }

      const result = await readDb.query('SELECT * FROM farm_iot_sensors WHERE farm_id = $1', [farmId]);
      if (!result.rows || result.rows.length === 0) {
        return buildEmptyIotResponse(farmId);
      }

      const row = result.rows[0];
      if (row.source_module_id !== null && row.source_module_id !== undefined) {
        return buildEmptyIotResponse(farmId);
      }

      const { payload: built, rawForecast, cleanedForecast } = buildTelemetrySensorPayload(farmId, row);
      if (JSON.stringify(rawForecast) !== JSON.stringify(cleanedForecast)) {
        pool.query('UPDATE farm_iot_sensors SET weather_forecast = $1, updated_at = NOW() WHERE farm_id = $2', [JSON.stringify(cleanedForecast), farmId]).catch(() => {});
      }

      await setCache(cacheKey, built, 300);
      return built;
    });
    res.json(payload);
  } catch (err) {
    console.error('Error fetching farm IoT data:', err);
    res.status(500).json({ error: 'Lỗi server khi lấy dữ liệu cảm biến IoT.' });
  }
}

module.exports = { getFarmIotData };
