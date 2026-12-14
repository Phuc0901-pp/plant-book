const { deepCleanMojibake } = require('./farms-iot-mojibake.service');
const { parseJsonField, normalizeSensorBucket, deriveModuleBlockReason } = require('./farms-iot-helpers.service');

function buildConnectedModuleResponse(farmId, pulled, message = null) {
  const mod = pulled.module;
  const sensorRow = pulled.sensorRow;
  const diag = pulled.diagnostic;

  const rawAir = sensorRow ? normalizeSensorBucket(sensorRow.air_data) : normalizeSensorBucket(diag ? diag.air_data : null);
  const rawSoil = sensorRow ? normalizeSensorBucket(sensorRow.soil_data) : normalizeSensorBucket(diag ? diag.soil_data : null);
  const rawWater = sensorRow ? normalizeSensorBucket(sensorRow.water_data) : normalizeSensorBucket(diag ? diag.water_data : null);
  const rawForecast = sensorRow ? parseJsonField(sensorRow.weather_forecast, []) : [];
  const rawReadings = sensorRow && sensorRow.normalized_readings
    ? parseJsonField(sensorRow.normalized_readings, [])
    : (diag && Array.isArray(diag.preview_readings) ? diag.preview_readings : []);
  const rawMeta = sensorRow && sensorRow.device_meta
    ? parseJsonField(sensorRow.device_meta, null)
    : (diag ? diag.device_meta : null);

  const deviceMeta = {
    name: (rawMeta && rawMeta.name) || mod.device_name || null,
    device_type: (rawMeta && rawMeta.device_type) || mod.device_type || null,
    vendor: (rawMeta && rawMeta.vendor) || mod.vendor_name || null,
    logo_url: (rawMeta && rawMeta.logo_url) || mod.vendor_logo_url || null,
    external_id: (rawMeta && rawMeta.external_id) || null,
    power_status: (rawMeta && rawMeta.power_status) || 'UNKNOWN',
    battery_level: rawMeta && rawMeta.battery_level !== undefined ? rawMeta.battery_level : null,
    battery_voltage: rawMeta && rawMeta.battery_voltage !== undefined ? rawMeta.battery_voltage : null,
    signal_strength_dbm: rawMeta && rawMeta.signal_strength_dbm !== undefined ? rawMeta.signal_strength_dbm : null,
    reading_interval: (rawMeta && rawMeta.reading_interval) || null,
    last_reported_utc: (rawMeta && rawMeta.last_reported_utc) || mod.last_pulled_at || null
  };

  const payload = {
    success: true,
    farm_id: farmId,
    status: 'CONNECTED',
    device_connected: true,
    air_data: deepCleanMojibake(rawAir),
    soil_data: deepCleanMojibake(rawSoil),
    water_data: deepCleanMojibake(rawWater),
    weather_forecast: Array.isArray(rawForecast) ? deepCleanMojibake(rawForecast) : [],
    api_page: {
      attached: true,
      render_mode: mod.render_mode || (diag && diag.render_mode) || 'AUTO',
      page_url: mod.api_page_url,
      iframe_blocked: Boolean(mod.iframe_blocked),
      block_reason: deriveModuleBlockReason(mod, diag),
      last_checked_at: mod.last_pulled_at || null
    },
    device_meta: deepCleanMojibake(deviceMeta),
    chart_config: parseJsonField(mod.chart_config, []) || [],
    uid_bindings: parseJsonField(mod.uid_bindings, []) || [],
    normalized_readings: Array.isArray(rawReadings) ? deepCleanMojibake(rawReadings) : [],
    updated_at: (sensorRow && sensorRow.updated_at) || mod.last_pulled_at || mod.updated_at || new Date().toISOString()
  };

  if (message) {
    payload.message = message;
  }
  return payload;
}

function buildTelemetrySensorPayload(farmId, row, message = null) {
  const rawAir = normalizeSensorBucket(row.air_data);
  const rawSoil = normalizeSensorBucket(row.soil_data);
  const rawWater = normalizeSensorBucket(row.water_data);
  const rawForecast = parseJsonField(row.weather_forecast, []);
  const rawReadings = parseJsonField(row.normalized_readings, []);
  const rawMeta = parseJsonField(row.device_meta, null);
  const cleanedForecast = deepCleanMojibake(rawForecast);

  const payload = {
    success: true,
    farm_id: farmId,
    status: 'CONNECTED',
    device_connected: true,
    air_data: deepCleanMojibake(rawAir),
    soil_data: deepCleanMojibake(rawSoil),
    water_data: deepCleanMojibake(rawWater),
    weather_forecast: cleanedForecast,
    api_page: {
      attached: false,
      render_mode: 'TELEMETRY_JSON',
      page_url: null,
      iframe_blocked: false,
      block_reason: null
    },
    device_meta: deepCleanMojibake(rawMeta),
    normalized_readings: Array.isArray(rawReadings) ? deepCleanMojibake(rawReadings) : [],
    updated_at: row.updated_at
  };

  if (message) {
    payload.message = message;
  }
  return { payload, rawForecast, cleanedForecast };
}

module.exports = { buildConnectedModuleResponse, buildTelemetrySensorPayload };
