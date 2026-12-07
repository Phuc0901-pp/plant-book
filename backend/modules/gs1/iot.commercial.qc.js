const IOT_QC_FLAGS = Object.freeze({
  GOOD: 1,
  SUSPECT: 2,
  BAD: 3,
  MISSING: 9,
});

const METRIC_PHYSICAL_BOUNDS = Object.freeze({
  temperature_c: { min: -10, max: 60 },
  air_humidity: { min: 0, max: 100 },
  soil_moisture_10cm: { min: 0, max: 100 },
  soil_ph: { min: 2.5, max: 10.5 },
  ec_ms_cm: { min: 0, max: 20 },
  rainfall_mm: { min: 0, max: 500 },
});

function evaluateTelemetryQcFlag(metricKey, value) {
  if (value === null || value === undefined || value === '' || !Number.isFinite(Number(value))) {
    return IOT_QC_FLAGS.MISSING;
  }
  const num = Number(value);
  const key = String(metricKey || '').trim().toLowerCase();
  const bounds = METRIC_PHYSICAL_BOUNDS[key];
  if (!bounds) {
    return Math.abs(num) > 1e6 ? IOT_QC_FLAGS.SUSPECT : IOT_QC_FLAGS.GOOD;
  }
  if (num < bounds.min || num > bounds.max) {
    return IOT_QC_FLAGS.BAD;
  }
  return IOT_QC_FLAGS.GOOD;
}

function quantizeToRegionGrid(lat, lng, stepDeg = 0.05, countryPrefix = 'VN') {
  const nLat = Number(lat);
  const nLng = Number(lng);
  if (!Number.isFinite(nLat) || !Number.isFinite(nLng) || nLat < -90 || nLat > 90 || nLng < -180 || nLng > 180) {
    return null;
  }
  const step = Number(stepDeg) > 0 ? Number(stepDeg) : 0.05;
  const qLat = (Math.floor(nLat / step) * step).toFixed(2);
  const qLng = (Math.floor(nLng / step) * step).toFixed(2);
  const prefix = String(countryPrefix || 'VN').trim().toUpperCase().slice(0, 4);
  return `${prefix}-G5KM-${qLat}_${qLng}`;
}

function buildAnonymizedTelemetryRecord({ metricKey, value, lat, lng, commercialConsent = false }) {
  return {
    metric_key: String(metricKey || '').trim(),
    metric_value: value === null || value === undefined ? null : Number(value),
    qc_flag: evaluateTelemetryQcFlag(metricKey, value),
    region_grid_id: quantizeToRegionGrid(lat, lng),
    commercial_consent: Boolean(commercialConsent),
  };
}

module.exports = {
  IOT_QC_FLAGS,
  METRIC_PHYSICAL_BOUNDS,
  evaluateTelemetryQcFlag,
  quantizeToRegionGrid,
  buildAnonymizedTelemetryRecord,
};
