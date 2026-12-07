const { ALERT_METRICS, resolveMetricMeta } = require('./alert.metrics.ssot');

const CACHE_TTL_MS = 30 * 1000;
const _sourcesCache = new Map();
const _parseJson = (v, fb) => {
  if (typeof v !== 'string') return v && typeof v === 'object' ? v : fb;
  try { const p = JSON.parse(v); return p && typeof p === 'object' ? p : fb; } catch (_) { return fb; }
};

function isSubAccountUser(user) {
  if (!user || user.role === 'admin') return false;
  return user.parent_user_id != null || (Boolean(user.sub_role) && user.sub_role !== 'farm_owner');
}

function clearRuleSourcesCache(userId) {
  if (userId == null) _sourcesCache.clear();
  else _sourcesCache.delete(String(userId));
}

function _addMetric(map, key, rawUnit, val, ts) {
  const k = String(key || '').trim();
  if (!k || k === 'updated_at' || k === 'timestamp' || k === 'ts' || k === 'qc_flag') return;
  const meta = resolveMetricMeta(k, rawUnit || '');
  const prev = map.get(k);
  const numVal = val !== undefined && val !== null && val !== '' ? Number(val) : null;
  map.set(k, {
    metric_key: k,
    name: meta.name,
    unit: meta.unit || rawUnit || prev?.unit || '',
    uom: meta.uom || 'C62',
    gs1Type: meta.gs1Type || 'gs1:CustomMeasurement',
    min: meta.min,
    max: meta.max,
    latest_value: Number.isFinite(numVal) ? numVal : (prev?.latest_value ?? null),
    updated_at: ts || prev?.updated_at || null
  });
}

function _extractSensorMetrics(map, row) {
  if (!row) return;
  const ts = row.updated_at || null;
  const norm = _parseJson(row.normalized_readings, []);
  if (Array.isArray(norm)) {
    norm.forEach((r) => r && (r.metric_key || r.key || r.field) && _addMetric(map, r.metric_key || r.key || r.field, r.unit, r.value ?? r.metric_value, r.ts || ts));
  }
  for (const col of ['air_data', 'soil_data', 'water_data', 'weather_forecast']) {
    const obj = _parseJson(row[col], {});
    if (Array.isArray(obj)) continue;
    for (const [k, v] of Object.entries(obj)) {
      if (v && typeof v === 'object' && !Array.isArray(v)) _addMetric(map, k, v.unit, v.value ?? v.val, ts);
      else if (typeof v === 'number' || (typeof v === 'string' && v !== '' && !Number.isNaN(Number(v)))) _addMetric(map, k, undefined, v, ts);
    }
  }
}

function _extractModuleMetrics(mod, sensors) {
  const map = new Map();
  const cfg = _parseJson(mod.chart_config, []);
  if (Array.isArray(cfg)) {
    cfg.forEach((c) => { const k = c?.metric_key || c?.key || c?.field || c?.id; if (k) _addMetric(map, k, c.unit, null, mod.last_pulled_at); });
  }
  sensors.filter((s) => s.source_module_id && Number(s.source_module_id) === Number(mod.id))
    .forEach((s) => _extractSensorMetrics(map, s));
  return Array.from(map.values());
}

async function getOwnedAlertRuleSources(pool, user) {
  const cacheKey = `${user?.role === 'admin' ? 'admin' : 'owner'}:${user?.id || 0}`;
  const cached = _sourcesCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) return cached.data;

  const isAdmin = user?.role === 'admin';
  const farmsRes = isAdmin
    ? await pool.query('SELECT id, name, address FROM farms WHERE (is_deleted IS NOT TRUE) ORDER BY id ASC LIMIT 50')
    : await pool.query('SELECT id, name, address FROM farms WHERE user_id = $1 AND (is_deleted IS NOT TRUE) ORDER BY id ASC', [user.id]);

  const farmRows = farmsRes.rows || [];
  const fallback_metrics = Object.entries(ALERT_METRICS)
    .filter(([k]) => k !== 'system_event')
    .map(([key, meta]) => ({ metric_key: key, ...meta, latest_value: null, updated_at: null }));
  if (farmRows.length === 0) {
    const empty = { farms: [], fallback_metrics };
    _sourcesCache.set(cacheKey, { ts: Date.now(), data: empty });
    return empty;
  }

  const farmIds = farmRows.map((f) => Number(f.id)).filter((id) => Number.isInteger(id) && id > 0);
  const safeQ = (sql, p) => pool.query(sql, p).catch(() => ({ rows: [] }));
  const [modsR, devsR, sensR, gs1R] = await Promise.all([
    safeQ('SELECT id, farm_id, device_id, device_name, device_type, vendor_name, chart_config, is_active, last_pulled_at FROM farm_iot_modules WHERE farm_id = ANY($1::int[]) AND is_active = true ORDER BY id ASC', [farmIds]),
    safeQ('SELECT id, farm_id, name, device_type, status, last_seen FROM devices WHERE farm_id = ANY($1::int[]) ORDER BY id ASC', [farmIds]),
    safeQ('SELECT farm_id, source_module_id, air_data, soil_data, water_data, weather_forecast, normalized_readings, updated_at FROM farm_iot_sensors WHERE farm_id = ANY($1::int[]) ORDER BY updated_at DESC NULLS LAST', [farmIds]),
    safeQ("SELECT entity_id AS farm_id, gln FROM gs1_identities WHERE entity_type = 'farm' AND entity_id = ANY($1::int[]) AND gln IS NOT NULL", [farmIds])
  ]);

  const glnByFarm = new Map((gs1R.rows || []).map((r) => [Number(r.farm_id), r.gln]));
  const farms = farmRows.map((farm) => {
    const fid = Number(farm.id);
    const fMods = (modsR.rows || []).filter((m) => Number(m.farm_id) === fid);
    const fSens = (sensR.rows || []).filter((s) => Number(s.farm_id) === fid);
    const fDevs = (devsR.rows || []).filter((d) => Number(d.farm_id) === fid);
    const sensorMap = new Map();
    fSens.forEach((s) => _extractSensorMetrics(sensorMap, s));
    const farmSensorMetrics = Array.from(sensorMap.values());
    const linked = new Set();
    const devices = [];

    for (const m of fMods) {
      if (m.device_id) linked.add(Number(m.device_id));
      const ms = _extractModuleMetrics(m, fSens);
      devices.push({
        id: `module:${m.id}`, source_type: 'iot_module', module_id: m.id, device_id: m.device_id || null,
        name: m.device_name || `Module IoT #${m.id}`, device_type: m.device_type || 'weather_station',
        vendor_name: m.vendor_name || '', status: m.is_active ? 'ONLINE' : 'OFFLINE',
        metrics: ms.length > 0 ? ms : (farmSensorMetrics.length > 0 ? farmSensorMetrics : fallback_metrics)
      });
    }
    for (const d of fDevs) {
      if (linked.has(Number(d.id))) continue;
      devices.push({
        id: `device:${d.id}`, source_type: 'device', module_id: null, device_id: d.id,
        name: d.name || `Thiết bị IoT #${d.id}`, device_type: d.device_type || 'sensor',
        vendor_name: '', status: d.status || 'UNKNOWN',
        metrics: farmSensorMetrics.length > 0 ? farmSensorMetrics : fallback_metrics
      });
    }
    if (devices.length === 0 && farmSensorMetrics.length > 0) {
      devices.push({
        id: `farm_telemetry:${fid}`, source_type: 'telemetry', module_id: null, device_id: null,
        name: `Dữ liệu cảm biến vườn (${farm.name})`, device_type: 'telemetry_stream',
        vendor_name: '', status: 'ONLINE', metrics: farmSensorMetrics
      });
    }
    return { id: fid, name: farm.name, address: farm.address || '', gln: glnByFarm.get(fid) || null, devices };
  });

  const data = { farms, fallback_metrics };
  if (_sourcesCache.size >= 200) _sourcesCache.delete(_sourcesCache.keys().next().value);
  _sourcesCache.set(cacheKey, { ts: Date.now(), data });
  return data;
}

module.exports = { isSubAccountUser, clearRuleSourcesCache, getOwnedAlertRuleSources };
