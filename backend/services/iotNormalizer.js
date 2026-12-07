const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const CARDINAL_WIND_DEGREES = Object.freeze({
  N: 0,
  NNE: 22.5,
  NE: 45,
  ENE: 67.5,
  E: 90,
  ESE: 112.5,
  SE: 135,
  SSE: 157.5,
  S: 180,
  SSW: 202.5,
  SW: 225,
  WSW: 247.5,
  W: 270,
  WNW: 292.5,
  NW: 315,
  NNW: 337.5
});

const XIAOMA_ERROR_MAP = Object.freeze({
  0: { ok: true, status: 'CONNECTED', label: 'OK' },
  1000: { ok: false, status: 'ERROR', label: 'Parameter verification failed' },
  1001: { ok: true, status: 'NO_DATA', label: 'Data does not exist' },
  1005: { ok: false, status: 'ERROR', label: 'Token expired or invalid' },
  40002: { ok: false, status: 'ERROR', label: 'Device type error' },
  90001: { ok: false, status: 'ERROR', label: 'Device permission verification failed' },
  90002: { ok: false, status: 'ERROR', label: 'Device class type error' },
  90003: { ok: false, status: 'ERROR', label: 'Rate limit exceeded' }
});

const AXISTECH_KEY_ALIASES = Object.freeze({
  temperature: 'temperature',
  temp: 'temperature',
  air_temp: 'temperature',
  air_temperature: 'temperature',
  humidity: 'humidity',
  rh: 'humidity',
  rainfall: 'rainfall',
  rain: 'rainfall',
  rainfalltotal: 'rainfall_total',
  rainfall_total: 'rainfall_total',
  rain_intensity: 'rain_intensity',
  atmos_pressure: 'atmos_pressure',
  atmospressure: 'atmos_pressure',
  pressure: 'atmos_pressure',
  air_pressure: 'atmos_pressure',
  msl_pressure: 'msl_pressure',
  mslpressure: 'msl_pressure',
  deltat: 'delta_t',
  delta_t: 'delta_t',
  dewpoint: 'dew_point',
  dew_point: 'dew_point',
  windspeed: 'wind_speed',
  wind_speed: 'wind_speed',
  wind_velocity: 'wind_speed',
  winddirection: 'wind_direction',
  wind_direction: 'wind_direction',
  windgust: 'wind_gust',
  wind_gust: 'wind_gust',
  solarradiation: 'solar_radiation',
  solar_radiation: 'solar_radiation',
  uvindex: 'uv_index',
  uv_index: 'uv_index',
  ultraviolet: 'uv_index',
  apparent_temperature_avg: 'apparent_temperature',
  apparent_temperature: 'apparent_temperature',
  vapour_pressure_deficit: 'vapour_pressure_deficit',
  vapour_pressure: 'vapour_pressure',
  watervolume: 'flow_volume',
  water_volume: 'flow_volume',
  cumulativewater: 'cumulative_water',
  cumulative_water: 'cumulative_water',
  rawdistance: 'raw_distance',
  raw_distance: 'raw_distance',
  fluidlevel: 'level',
  fluid_level: 'level',
  full: 'full_pct',
  battery: 'battery_level',
  illumination: 'illumination',
  co2: 'co2',
  pm25: 'pm25',
  pm10: 'pm10',
  noise: 'noise'
});

const XIAOMA_DEFAULT_UNITS = Object.freeze({
  temperature: '°C',
  humidity: '%',
  air_pressure: 'kPa',
  pressure: 'kPa',
  wind_velocity: 'm/s',
  wind_speed: 'm/s',
  wind_direction: 'deg',
  rainfall: 'mm',
  solar_radiation: 'W/m²',
  ultraviolet: 'µW/cm²',
  uv_index: 'index',
  illumination: 'lx',
  co2: 'ppm',
  soil_temperature: '°C',
  soil_humidity: '%',
  soil_moisture: '%',
  soil_ph: 'pH',
  soil_ec: 'µS/cm',
  soil_salinity: 'ppm',
  soil_nitrogen: 'mg/kg',
  soil_phosphorus: 'mg/kg',
  soil_potassium: 'mg/kg',
  water_ph: 'pH',
  water_ec: 'µS/cm',
  water_oxygen: 'mg/L',
  water_turbidity: 'NTU',
  water_temperature: '°C',
  level: 'm',
  level_cm: 'cm',
  flow: 'L',
  flow_m: 'm³',
  instantaneous_flow: 'm³/h',
  orp: 'mV',
  kill_bugs: 'count',
  lamp_status: 'state',
  battery_voltage: 'V',
  solar_panel_voltage: 'V'
});

const AXISTECH_DEFAULT_UNITS = Object.freeze({
  temperature: '°C',
  humidity: '%',
  rainfall: 'mm',
  rainfall_total: 'mm',
  rainfall_last_24hrs: 'mm',
  rain_intensity: 'mm/h',
  atmos_pressure: 'hPa',
  msl_pressure: 'hPa',
  delta_t: '°C',
  dew_point: '°C',
  wind_speed: 'km/h',
  wind_direction: 'deg',
  wind_gust: 'km/h',
  solar_radiation: 'W/m²',
  uv_index: 'index',
  apparent_temperature: '°C',
  vapour_pressure_deficit: 'kPa',
  vapour_pressure: 'kPa',
  moisture: '%',
  vic: 'VIC',
  ph: 'pH',
  ec: 'µS/cm',
  salinity: 'ppm',
  flow_volume: 'L/min',
  cumulative_water: 'm³',
  raw_distance: 'm',
  level: 'm',
  full_pct: '%',
  battery_level: '%'
});

const METRIC_LABELS = Object.freeze({
  temperature: 'Air Temperature',
  humidity: 'Air Humidity',
  atmos_pressure: 'Atmospheric Pressure',
  msl_pressure: 'MSL Pressure',
  pressure: 'Atmospheric Pressure',
  wind_speed: 'Wind Speed',
  wind_direction: 'Wind Direction',
  wind_gust: 'Wind Gust',
  rainfall: 'Rainfall',
  rainfall_total: 'Rainfall Total',
  rainfall_last_24hrs: 'Rainfall (24h)',
  rain_intensity: 'Rain Intensity',
  solar_radiation: 'Solar Radiation',
  uv_index: 'UV Index',
  dew_point: 'Dew Point',
  delta_t: 'Delta T',
  co2: 'CO2',
  illumination: 'Illumination',
  soil_temperature: 'Soil Temperature',
  soil_moisture: 'Soil Moisture',
  soil_ph: 'Soil pH',
  soil_ec: 'Soil EC',
  soil_salinity: 'Soil Salinity',
  soil_vic: 'Soil VIC',
  soil_n: 'Soil Nitrogen',
  soil_p: 'Soil Phosphorus',
  soil_k: 'Soil Potassium',
  water_ph: 'Water pH',
  water_do: 'Dissolved Oxygen',
  water_ec: 'Water EC',
  water_turbidity: 'Water Turbidity',
  water_level: 'Water Level',
  water_temperature: 'Water Temperature',
  water_orp: 'Water ORP',
  flow_volume: 'Water Flow Volume',
  cumulative_water: 'Cumulative Water',
  instantaneous_flow: 'Instantaneous Flow',
  raw_distance: 'Water Distance',
  full_pct: 'Tank Fill',
  kill_bugs: 'Insects Trapped',
  lamp_status: 'Lamp Status',
  battery_voltage: 'Battery Voltage'
});

const AXISTECH_EPOCH_CUTOFF_MS = Date.UTC(1970, 0, 2, 0, 0, 0);
const XIAOMA_EPOCH_CUTOFF_MS = Date.UTC(1971, 0, 1, 0, 0, 0);

function isPlainSafeObject(val) {
  return Boolean(val && typeof val === 'object' && !Array.isArray(val));
}

function safeEntries(obj) {
  if (!isPlainSafeObject(obj)) return [];
  const entries = [];
  for (const key of Object.keys(obj)) {
    if (DANGEROUS_KEYS.has(key)) continue;
    entries.push([key, obj[key]]);
  }
  return entries;
}

function sanitizeDeep(input, depth = 0) {
  if (depth > 10 || input === null || input === undefined) return input;
  if (Array.isArray(input)) {
    return input.map((item) => sanitizeDeep(item, depth + 1));
  }
  if (typeof input === 'object') {
    const out = {};
    for (const [k, v] of safeEntries(input)) {
      out[k] = sanitizeDeep(v, depth + 1);
    }
    return out;
  }
  return input;
}

function parseFiniteNumber(val) {
  if (val === null || val === undefined || typeof val === 'boolean') return null;
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : null;
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return null;
    if (/^(nan|n\/a|na|null|none|-|--|---)$/i.test(trimmed)) return null;
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function normalizeUnitString(rawUnit) {
  if (rawUnit === null || rawUnit === undefined) return '';
  const u = String(rawUnit).trim();
  if (!u) return '';
  const lower = u.toLowerCase();
  if (u === '℃' || lower === 'c' || lower === 'degc') return '°C';
  if (lower === '%rh' || lower === 'rh%') return '%';
  if (lower === 'kpa') return 'kPa';
  if (lower === 'hpa') return 'hPa';
  if (lower === 'lux') return 'lx';
  if (lower === 'us/cm' || lower === 'µs/cm') return 'µS/cm';
  if (lower === 'ph') return 'pH';
  if (lower === 'ug/m3') return 'µg/m³';
  if (lower === 'm/s') return 'm/s';
  if (lower === 'km/h') return 'km/h';
  return u;
}

function parseWindDirection(val) {
  if (val === null || val === undefined) return null;
  if (typeof val === 'string') {
    const upper = val.trim().toUpperCase();
    if (!upper) return null;
    if (Object.prototype.hasOwnProperty.call(CARDINAL_WIND_DEGREES, upper)) {
      return { deg: CARDINAL_WIND_DEGREES[upper], cardinal: upper };
    }
  }
  const num = parseFiniteNumber(val);
  if (num !== null && num >= 0 && num <= 360) {
    return { deg: num, cardinal: null };
  }
  return null;
}

function parseAxistechTimestamp(val) {
  if (val === null || val === undefined || val === '') return null;
  let ms = NaN;
  if (typeof val === 'number') {
    if (!Number.isFinite(val) || val <= 0) return null;
    ms = val < 1e12 ? val * 1000 : val;
  } else if (typeof val === 'string') {
    const s = val.trim();
    if (!s || s === '0' || /^\d{1,9}(?:\.\d+)?$/.test(s)) return null;
    if (/^\d{10,13}(?:\.\d+)?$/.test(s)) {
      const n = Number(s);
      ms = n < 1e12 ? n * 1000 : n;
    } else {
      const usLocale = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:,\s*(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?)?$/i.exec(s);
      if (usLocale) {
        const month = parseInt(usLocale[1], 10) - 1;
        const day = parseInt(usLocale[2], 10);
        const year = parseInt(usLocale[3], 10);
        let hour = usLocale[4] ? parseInt(usLocale[4], 10) : 0;
        const min = usLocale[5] ? parseInt(usLocale[5], 10) : 0;
        const sec = usLocale[6] ? parseInt(usLocale[6], 10) : 0;
        const ampm = usLocale[7] ? usLocale[7].toUpperCase() : null;
        if (ampm === 'PM' && hour < 12) hour += 12;
        if (ampm === 'AM' && hour === 12) hour = 0;
        ms = Date.UTC(year, month, day, hour, min, sec);
      } else {
        ms = Date.parse(s);
      }
    }
  }
  if (!Number.isFinite(ms) || ms <= AXISTECH_EPOCH_CUTOFF_MS) return null;
  return new Date(ms).toISOString();
}

function parseXiaomaTimestamp(val) {
  if (val === null || val === undefined || val === '' || val === 0 || val === '0') return null;
  let ms = NaN;
  if (typeof val === 'number') {
    if (!Number.isFinite(val) || val <= 0) return null;
    ms = val < 1e12 ? val * 1000 : val;
  } else if (typeof val === 'string') {
    const s = val.trim();
    if (!s) return null;
    if (/^\d{10}$/.test(s)) {
      ms = Number(s) * 1000;
    } else if (/^\d{13}$/.test(s)) {
      ms = Number(s);
    } else if (/(?:Z|[+-]\d{2}:?\d{2})$/i.test(s)) {
      ms = Date.parse(s);
    } else {
      const naiveMatch = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})[T ](\d{1,2}):(\d{2})(?::(\d{2})(\.\d+)?)?$/.exec(s);
      if (naiveMatch) {
        const yyyy = naiveMatch[1];
        const mm = naiveMatch[2].padStart(2, '0');
        const dd = naiveMatch[3].padStart(2, '0');
        const hh = naiveMatch[4].padStart(2, '0');
        const min = naiveMatch[5];
        const sec = naiveMatch[6] || '00';
        const frac = naiveMatch[7] || '';
        ms = Date.parse(`${yyyy}-${mm}-${dd}T${hh}:${min}:${sec}${frac}+08:00`);
      } else {
        const dateOnlyMatch = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(s);
        if (dateOnlyMatch) {
          const yyyy = dateOnlyMatch[1];
          const mm = dateOnlyMatch[2].padStart(2, '0');
          const dd = dateOnlyMatch[3].padStart(2, '0');
          ms = Date.parse(`${yyyy}-${mm}-${dd}T00:00:00+08:00`);
        } else {
          ms = Date.parse(s);
        }
      }
    }
  }
  if (!Number.isFinite(ms) || ms <= XIAOMA_EPOCH_CUTOFF_MS) return null;
  return new Date(ms).toISOString();
}

function trimNullableStr(val) {
  if (val === null || val === undefined) return null;
  const s = String(val).trim();
  return s || null;
}

function buildBaseDeviceMeta(options = {}) {
  return {
    name: options.deviceName || null,
    device_type: options.deviceType || null,
    vendor: options.vendorName || null,
    logo_url: options.vendorLogoUrl || null,
    external_id: null,
    power_status: 'UNKNOWN',
    battery_level: null,
    battery_voltage: null,
    signal_strength_dbm: null,
    reading_interval: null,
    last_reported_utc: null
  };
}

function createCollector(sourceVendor, options = {}) {
  const air = {};
  const soilDepths = {};
  const soilTop = {};
  const water = {};
  const readings = [];
  const meta = buildBaseDeviceMeta(options);
  if (!meta.vendor && sourceVendor) meta.vendor = sourceVendor;

  let latestIso = null;

  function trackTime(isoStr) {
    if (!isoStr) return;
    if (!latestIso || isoStr > latestIso) {
      latestIso = isoStr;
    }
    if (!meta.last_reported_utc || isoStr > meta.last_reported_utc) {
      meta.last_reported_utc = isoStr;
    }
  }

  function addReading(metricKey, value, unit, depthLevel, recordedAtUtc, labelOverride) {
    if (!Number.isFinite(value)) return;
    const dl = Number.isInteger(depthLevel) && depthLevel > 0 ? depthLevel : null;
    readings.push({
      metric_key: metricKey,
      label: labelOverride || METRIC_LABELS[metricKey] || metricKey,
      value,
      unit: unit || '',
      depth_level: dl,
      depth_cm: dl ? dl * 10 : null,
      recorded_at_utc: recordedAtUtc || null,
      source_vendor: sourceVendor
    });
    if (recordedAtUtc) trackTime(recordedAtUtc);
  }

  function getSoilDepthBucket(depthLevel) {
    const dl = Number.isInteger(depthLevel) && depthLevel > 0 ? depthLevel : 1;
    const cm = dl * 10;
    const key = `depth_${cm}cm`;
    if (!soilDepths[key]) {
      soilDepths[key] = {
        moisture: null,
        temperature: null,
        ph: null,
        ec: null,
        salinity: null,
        vic: null,
        npk: { n: null, p: null, k: null }
      };
    }
    return soilDepths[key];
  }

  function setSoilField(depthLevel, field, value) {
    if (!Number.isFinite(value)) return;
    const bucket = getSoilDepthBucket(depthLevel);
    if (field === 'n' || field === 'p' || field === 'k') {
      bucket.npk[field] = value;
      if (!soilTop.npk) soilTop.npk = { n: null, p: null, k: null };
      if (soilTop.npk[field] === null || Number(depthLevel) === 2) {
        soilTop.npk[field] = value;
      }
    } else if (Object.prototype.hasOwnProperty.call(bucket, field)) {
      bucket[field] = value;
      if (soilTop[field] === undefined || soilTop[field] === null || Number(depthLevel) === 2) {
        soilTop[field] = value;
      }
    }
  }

  function finalize(extra = {}) {
    const hasAir = Object.keys(air).length > 0;
    let finalAir = null;
    if (hasAir) {
      if (air.temperature !== undefined && air.temperature !== null) {
        air.temp = air.temperature;
      } else if (air.temp !== undefined && air.temp !== null) {
        air.temperature = air.temp;
      }
      air.recorded_at = latestIso;
      finalAir = air;
    }

    const depthKeys = Object.keys(soilDepths);
    let finalSoil = null;
    if (depthKeys.length > 0 || Object.keys(soilTop).length > 0) {
      finalSoil = {};
      for (const dk of depthKeys) {
        finalSoil[dk] = soilDepths[dk];
      }
      const primary = soilDepths.depth_20cm || soilDepths.depth_10cm || soilDepths.depth_30cm || soilDepths[depthKeys[0]] || {};
      const pick = (k) => (soilTop[k] !== undefined && soilTop[k] !== null ? soilTop[k] : (primary[k] !== undefined ? primary[k] : null));
      finalSoil.moisture = pick('moisture');
      finalSoil.temperature = pick('temperature');
      finalSoil.ph = pick('ph');
      finalSoil.ec = pick('ec');
      finalSoil.salinity = pick('salinity');
      finalSoil.vic = pick('vic');
      finalSoil.npk = soilTop.npk || primary.npk || { n: null, p: null, k: null };
      finalSoil.recorded_at = latestIso;
    }

    let finalWater = null;
    if (Object.keys(water).length > 0) {
      water.recorded_at = latestIso;
      finalWater = water;
    }

    const defaultStatus = readings.length > 0 || finalAir || finalSoil || finalWater ? 'CONNECTED' : 'NO_DATA';
    return {
      ok: extra.ok !== undefined ? extra.ok : true,
      status: extra.status || defaultStatus,
      business_error_code: extra.business_error_code !== undefined ? extra.business_error_code : null,
      source_vendor: sourceVendor,
      air_data: finalAir,
      soil_data: finalSoil,
      water_data: finalWater,
      normalized_readings: readings,
      device_meta: meta,
      diagnostic_message: extra.diagnostic_message || (readings.length > 0 ? `Normalized ${readings.length} readings from ${sourceVendor}` : `No telemetry readings from ${sourceVendor}`)
    };
  }

  return { air, water, meta, addReading, setSoilField, trackTime, finalize };
}

function assignCanonicalMetric(collector, rawMetric, value, unit, depthLevel, timestampIso) {
  if (!Number.isFinite(value)) return;
  const key = String(rawMetric || '').trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_');
  if (!key || key === 'time' || key === 'sensor') return;

  const cleanUnit = normalizeUnitString(unit);

  if (key === 'soil_temperature' || (depthLevel && (key === 'temperature' || key === 'temp'))) {
    collector.setSoilField(depthLevel || 1, 'temperature', value);
    collector.addReading('soil_temperature', value, cleanUnit || '°C', depthLevel || 1, timestampIso);
    return;
  }
  if (key === 'soil_humidity' || key === 'soil_moisture' || key === 'moist' || (depthLevel && key === 'moisture')) {
    collector.setSoilField(depthLevel || 1, 'moisture', value);
    collector.addReading('soil_moisture', value, cleanUnit || '%', depthLevel || 1, timestampIso);
    return;
  }
  if (key === 'soil_ph') {
    collector.setSoilField(depthLevel || 1, 'ph', value);
    collector.addReading('soil_ph', value, cleanUnit || 'pH', depthLevel || 1, timestampIso);
    return;
  }
  if (key === 'soil_ec') {
    collector.setSoilField(depthLevel || 1, 'ec', value);
    collector.addReading('soil_ec', value, cleanUnit || 'µS/cm', depthLevel || 1, timestampIso);
    return;
  }
  if (key === 'soil_salinity') {
    collector.setSoilField(depthLevel || 1, 'salinity', value);
    collector.addReading('soil_salinity', value, cleanUnit || 'ppm', depthLevel || 1, timestampIso);
    return;
  }
  if (key === 'vic' || key === 'soil_vic') {
    collector.setSoilField(depthLevel || 1, 'vic', value);
    collector.addReading('soil_vic', value, cleanUnit || 'VIC', depthLevel || 1, timestampIso);
    return;
  }
  if (key === 'soil_nitrogen' || key === 'nitrogen') {
    collector.setSoilField(depthLevel || 1, 'n', value);
    collector.addReading('soil_n', value, cleanUnit || 'mg/kg', depthLevel || 1, timestampIso);
    return;
  }
  if (key === 'soil_phosphorus' || key === 'phosphorus') {
    collector.setSoilField(depthLevel || 1, 'p', value);
    collector.addReading('soil_p', value, cleanUnit || 'mg/kg', depthLevel || 1, timestampIso);
    return;
  }
  if (key === 'soil_potassium' || key === 'potassium') {
    collector.setSoilField(depthLevel || 1, 'k', value);
    collector.addReading('soil_k', value, cleanUnit || 'mg/kg', depthLevel || 1, timestampIso);
    return;
  }

  if (key === 'water_ph') {
    collector.water.ph = value;
    collector.addReading('water_ph', value, cleanUnit || 'pH', null, timestampIso);
    return;
  }
  if (key === 'water_ec') {
    collector.water.ec = value;
    collector.addReading('water_ec', value, cleanUnit || 'µS/cm', null, timestampIso);
    return;
  }
  if (key === 'water_oxygen' || key === 'do' || key === 'dissolved_oxygen') {
    collector.water.do = value;
    collector.addReading('water_do', value, cleanUnit || 'mg/L', null, timestampIso);
    return;
  }
  if (key === 'water_turbidity' || key === 'turbidity') {
    collector.water.turbidity = value;
    collector.addReading('water_turbidity', value, cleanUnit || 'NTU', null, timestampIso);
    return;
  }
  if (key === 'water_temperature') {
    collector.water.temperature = value;
    collector.addReading('water_temperature', value, cleanUnit || '°C', null, timestampIso);
    return;
  }
  if (key === 'orp' || key === 'water_orp') {
    collector.water.orp = value;
    collector.addReading('water_orp', value, cleanUnit || 'mV', null, timestampIso);
    return;
  }
  if (key === 'level' || key === 'level_cm' || key === 'fluid_level' || key === 'fluidlevel' || key === 'water_level') {
    const meters = key === 'level_cm' ? value / 100 : value;
    collector.water.level = meters;
    collector.addReading('water_level', value, cleanUnit || (key === 'level_cm' ? 'cm' : 'm'), null, timestampIso);
    return;
  }
  if (key === 'raw_distance' || key === 'rawdistance') {
    collector.water.raw_distance = value;
    collector.addReading('raw_distance', value, cleanUnit || 'm', null, timestampIso);
    return;
  }
  if (key === 'full' || key === 'full_pct') {
    collector.water.full_pct = value;
    collector.addReading('full_pct', value, cleanUnit || '%', null, timestampIso);
    return;
  }
  if (key === 'flow_volume' || key === 'water_volume' || key === 'watervolume' || key === 'flow') {
    collector.water.flow_volume = value;
    collector.addReading('flow_volume', value, cleanUnit || 'L/min', null, timestampIso);
    return;
  }
  if (key === 'cumulative_water' || key === 'cumulativewater' || key === 'flow_m') {
    collector.water.cumulative_water = value;
    collector.addReading('cumulative_water', value, cleanUnit || 'm³', null, timestampIso);
    return;
  }
  if (key === 'instantaneous_flow') {
    collector.water.instantaneous_flow = value;
    collector.addReading('instantaneous_flow', value, cleanUnit || 'm³/h', null, timestampIso);
    return;
  }

  if (key === 'temperature' || key === 'temp' || key === 'air_temp' || key === 'air_temperature' || key === 'at') {
    collector.air.temperature = value;
    collector.air.temp = value;
    collector.addReading('temperature', value, cleanUnit || '°C', null, timestampIso);
    return;
  }
  if (key === 'humidity' || key === 'air_humidity' || key === 'ah') {
    collector.air.humidity = value;
    collector.addReading('humidity', value, cleanUnit || '%', null, timestampIso);
    return;
  }
  if (key === 'atmos_pressure' || key === 'air_pressure' || key === 'pressure' || key === 'msl_pressure') {
    const hpa = cleanUnit === 'kPa' ? Number((value * 10).toFixed(2)) : value;
    if (key !== 'msl_pressure' || collector.air.pressure === undefined) {
      collector.air.pressure = hpa;
    }
    collector.addReading(key === 'msl_pressure' ? 'msl_pressure' : 'atmos_pressure', hpa, 'hPa', null, timestampIso);
    return;
  }
  if (key === 'wind_speed' || key === 'wind_velocity' || key === 'windspeed') {
    const kmh = cleanUnit === 'm/s' ? Number((value * 3.6).toFixed(2)) : value;
    collector.air.wind_speed = kmh;
    collector.addReading('wind_speed', kmh, cleanUnit === 'm/s' ? 'km/h' : (cleanUnit || 'km/h'), null, timestampIso);
    return;
  }
  if (key === 'wind_direction' || key === 'winddirection' || key === 'wind_dir_deg') {
    collector.air.wind_direction = value;
    collector.air.wind_dir_deg = value;
    collector.air.wind_direction_deg = value;
    if (collector.air.wind_dir === undefined) collector.air.wind_dir = value;
    collector.addReading('wind_direction', value, cleanUnit || 'deg', null, timestampIso);
    return;
  }
  if (key === 'wind_gust' || key === 'windgust') {
    collector.air.wind_gust = value;
    collector.addReading('wind_gust', value, cleanUnit || 'km/h', null, timestampIso);
    return;
  }
  if (key === 'rainfall' || key === 'rainfall_total' || key === 'rainfall_last_24hrs' || key === 'rain_intensity') {
    collector.air[key] = value;
    collector.addReading(key, value, cleanUnit || 'mm', null, timestampIso);
    return;
  }
  if (key === 'solar_radiation' || key === 'solarradiation') {
    collector.air.solar_radiation = value;
    collector.addReading('solar_radiation', value, cleanUnit || 'W/m²', null, timestampIso);
    return;
  }
  if (key === 'uv_index' || key === 'uvindex' || key === 'ultraviolet') {
    collector.air.uv_index = value;
    collector.addReading('uv_index', value, cleanUnit || 'index', null, timestampIso);
    return;
  }
  if (key === 'dew_point' || key === 'dewpoint') {
    collector.air.dew_point = value;
    collector.addReading('dew_point', value, cleanUnit || '°C', null, timestampIso);
    return;
  }
  if (key === 'delta_t' || key === 'deltat') {
    collector.air.delta_t = value;
    collector.addReading('delta_t', value, cleanUnit || '°C', null, timestampIso);
    return;
  }
  if (key === 'co2' || key === 'illumination' || key === 'pm25' || key === 'pm10' || key === 'noise' || key === 'apparent_temperature') {
    collector.air[key] = value;
    collector.addReading(key, value, cleanUnit || '', null, timestampIso);
    return;
  }
  if (key === 'battery' || key === 'battery_level') {
    if (collector.meta.battery_level === null) collector.meta.battery_level = value;
    collector.addReading('battery_level', value, cleanUnit || '%', null, timestampIso);
    return;
  }
  if (key === 'battery_voltage' || key === 'b_v') {
    collector.meta.battery_voltage = value;
    collector.addReading('battery_voltage', value, cleanUnit || 'V', null, timestampIso);
    return;
  }
  if (key === 'cell_signal_quality' || key === 'csq') {
    const sigUnit = cleanUnit && cleanUnit.toLowerCase() !== 'mv' ? cleanUnit : 'CSQ';
    collector.addReading(key, value, sigUnit, depthLevel || null, timestampIso);
    return;
  }

  collector.addReading(key, value, cleanUnit, depthLevel || null, timestampIso);
}

function normalizeAxistechSingle(payload, options = {}) {
  const collector = createCollector('axistech', options);
  const recent = isPlainSafeObject(payload.recentData) ? payload.recentData : {};
  const metadata = isPlainSafeObject(payload.metadata) ? payload.metadata : {};
  const uom = isPlainSafeObject(payload.uom) ? payload.uom : {};
  const timeSegments = isPlainSafeObject(payload.timeSegments) ? payload.timeSegments : {};

  const topTs = parseAxistechTimestamp(recent.time)
    || parseAxistechTimestamp(metadata.time)
    || parseAxistechTimestamp(timeSegments.latestDate);

  if (topTs) collector.trackTime(topTs);

  const battery = parseFiniteNumber(metadata.batteryLevel);
  if (battery !== null) collector.meta.battery_level = battery;
  const rssi = parseFiniteNumber(metadata.signalStrength);
  if (rssi !== null) collector.meta.signal_strength_dbm = rssi;
  if (metadata.readingInterval !== undefined && metadata.readingInterval !== null) {
    collector.meta.reading_interval = trimNullableStr(metadata.readingInterval);
  }
  const activeFlag = payload.active !== undefined ? payload.active : (payload.isOnline !== undefined ? payload.isOnline : payload.online);
  const rawStatus = String(payload.status || '').trim().toLowerCase();
  if (activeFlag === false || ['offline', 'off', 'inactive', 'disabled'].includes(rawStatus)) {
    collector.meta.power_status = 'OFF';
  } else if (activeFlag === true || Object.keys(recent).length > 0) {
    collector.meta.power_status = 'ON';
  }

  const lookupUom = (rawKey, canonicalKey) => {
    const candidates = [
      uom[`recentData.${rawKey}`],
      uom[`recentData.${canonicalKey}`],
      uom[`timeSeriesData.${rawKey}`],
      uom[`timeSeriesData.${canonicalKey}`],
      uom[rawKey],
      uom[canonicalKey]
    ];
    for (const c of candidates) {
      if (c) return normalizeUnitString(c);
    }
    return AXISTECH_DEFAULT_UNITS[canonicalKey] || '';
  };

  const recentEntries = safeEntries(recent);
  const depthEntries = recentEntries.filter(([k, v]) => /^\d+$/.test(k) && isPlainSafeObject(v));

  if (depthEntries.length > 0) {
    for (const [depthKey, depthObj] of depthEntries) {
      const depthLevel = parseInt(depthKey, 10);
      const depthTs = parseAxistechTimestamp(depthObj.time) || topTs;
      for (const [rawMetric, rawVal] of safeEntries(depthObj)) {
        if (rawMetric === 'time' || rawMetric === 'sensor') continue;
        const num = parseFiniteNumber(rawVal);
        if (num === null) continue;
        const lower = rawMetric.toLowerCase();
        const canonical = lower === 'moist' ? 'moisture' : lower;
        const unit = lookupUom(rawMetric, canonical);
        if (canonical === 'moisture') {
          collector.setSoilField(depthLevel, 'moisture', num);
          collector.addReading('soil_moisture', num, unit || '%', depthLevel, depthTs);
        } else if (canonical === 'temperature' || canonical === 'temp') {
          collector.setSoilField(depthLevel, 'temperature', num);
          collector.addReading('soil_temperature', num, unit || '°C', depthLevel, depthTs);
        } else if (canonical === 'vic') {
          collector.setSoilField(depthLevel, 'vic', num);
          collector.addReading('soil_vic', num, unit || 'VIC', depthLevel, depthTs);
        } else if (canonical === 'ph' || canonical === 'soil_ph') {
          collector.setSoilField(depthLevel, 'ph', num);
          collector.addReading('soil_ph', num, unit || 'pH', depthLevel, depthTs);
        } else if (canonical === 'ec' || canonical === 'soil_ec') {
          collector.setSoilField(depthLevel, 'ec', num);
          collector.addReading('soil_ec', num, unit || 'µS/cm', depthLevel, depthTs);
        } else if (canonical === 'salinity' || canonical === 'soil_salinity') {
          collector.setSoilField(depthLevel, 'salinity', num);
          collector.addReading('soil_salinity', num, unit || 'ppm', depthLevel, depthTs);
        } else {
          assignCanonicalMetric(collector, canonical, num, unit, depthLevel, depthTs);
        }
      }
    }
  }
  for (const [rawKey, rawVal] of recentEntries) {
    if (/^\d+$/.test(rawKey) && isPlainSafeObject(rawVal)) continue;
    const lower = rawKey.toLowerCase();
    if (lower === 'time' || lower === 'sensor') continue;
    if (lower === 'winddirection' || lower === 'wind_direction') {
      const wind = parseWindDirection(rawVal);
      if (wind) {
        collector.air.wind_direction = wind.deg;
        collector.air.wind_dir_deg = wind.deg;
        collector.air.wind_direction_deg = wind.deg;
        collector.air.wind_dir = wind.cardinal || wind.deg;
        collector.addReading('wind_direction', wind.deg, lookupUom(rawKey, 'wind_direction') || 'deg', null, topTs);
      }
      continue;
    }
    const num = parseFiniteNumber(rawVal);
    if (num === null) continue;
    const compactKey = lower.replace(/_/g, '');
    const canonical = AXISTECH_KEY_ALIASES[lower] || AXISTECH_KEY_ALIASES[compactKey] || lower;
    const unit = lookupUom(rawKey, canonical);
    assignCanonicalMetric(collector, canonical, num, unit, null, topTs);
  }

  if (isPlainSafeObject(payload.summaryData) && isPlainSafeObject(payload.summaryData.rainfall)) {
    const r24 = parseFiniteNumber(payload.summaryData.rainfall.rainfallLast24hrs);
    if (r24 !== null) {
      collector.air.rainfall_last_24hrs = r24;
      collector.addReading('rainfall_last_24hrs', r24, 'mm', null, topTs);
    }
  }

  const out = collector.finalize();
  if (out.normalized_readings.length === 0 && !out.air_data && !out.soil_data && !out.water_data) {
    out.status = collector.meta.power_status === 'OFF' ? 'OFFLINE' : 'NO_DATA';
  }
  return out;
}

function normalizeAxistechBatch(payload, options = {}) {
  const results = Array.isArray(payload.results) ? payload.results : [];
  const validItem = results.find((r) => r && Number(r.status) < 400 && isPlainSafeObject(r.body));
  if (!validItem) {
    const collector = createCollector('axistech', options);
    return collector.finalize({ ok: false, status: 'ERROR', diagnostic_message: 'No valid batch telemetry body' });
  }
  return normalizeAxistechSingle(validItem.body, options);
}

function normalizeTbsgagtech(payload, options = {}) {
  const collector = createCollector('tbsgagtech', options);
  const device = isPlainSafeObject(payload.device) ? payload.device : {};
  const metadata = isPlainSafeObject(payload.metadata) ? payload.metadata : {};
  const powerState = isPlainSafeObject(payload.power_state) ? payload.power_state : {};
  const location = isPlainSafeObject(payload.location) ? payload.location : {};
  const current = isPlainSafeObject(payload.current) ? payload.current : {};

  if (device.name && !collector.meta.name) collector.meta.name = trimNullableStr(device.name);
  if (device.source_code && !collector.meta.device_type) collector.meta.device_type = trimNullableStr(device.source_code);
  if (device.external_id) collector.meta.external_id = trimNullableStr(device.external_id);
  if (powerState.status) {
    const ps = String(powerState.status).trim().toUpperCase();
    collector.meta.power_status = ps === 'ON' ? 'ON' : (ps === 'OFF' ? 'OFF' : 'UNKNOWN');
  } else if (device.active !== undefined) {
    collector.meta.power_status = device.active ? 'ON' : 'OFF';
  }

  const batt = parseFiniteNumber(metadata.battery_level);
  if (batt !== null) collector.meta.battery_level = batt;
  const rssi = parseFiniteNumber(metadata.signal_strength_dbm);
  if (rssi !== null) collector.meta.signal_strength_dbm = rssi;
  if (metadata.reading_interval) collector.meta.reading_interval = trimNullableStr(metadata.reading_interval);

  const metaTs = parseAxistechTimestamp(metadata.last_reported_utc) || parseAxistechTimestamp(current.time_utc);
  if (metaTs) collector.trackTime(metaTs);

  if (!collector.meta.name && location.name) {
    collector.meta.name = trimNullableStr(location.name);
  }
  if (!collector.meta.device_type && Object.keys(current).length > 0) {
    collector.meta.device_type = 'weather_forecast';
  }

  const chart = isPlainSafeObject(payload.chart) ? payload.chart : {};
  const rows = isPlainSafeObject(payload.table) && Array.isArray(payload.table.rows) ? payload.table.rows : [];
  for (const row of rows) {
    if (!isPlainSafeObject(row)) continue;
    const rowTs = parseAxistechTimestamp(row.timestamp_utc || row.time_utc) || metaTs;
    const metric = row.metric || chart.metric || 'temperature';
    const rowUnit = row.unit || chart.unit || '';
    const metricNorm = String(metric).trim().toLowerCase().replace(/[^a-z0-9]+/g, '');
    if (metricNorm === 'winddirection' || metricNorm === 'winddirdeg') {
      const w = parseWindDirection(row.value);
      if (w) {
        collector.air.wind_direction = w.deg;
        collector.air.wind_dir_deg = w.deg;
        collector.air.wind_direction_deg = w.deg;
        collector.air.wind_dir = w.cardinal || w.deg;
        collector.addReading('wind_direction', w.deg, normalizeUnitString(rowUnit) || 'deg', null, rowTs);
      }
    } else {
      const val = parseFiniteNumber(row.value);
      if (val !== null) {
        const dl = Number.isInteger(Number(row.depth_level)) && Number(row.depth_level) > 0 ? Number(row.depth_level) : null;
        assignCanonicalMetric(collector, metric, val, rowUnit, dl, rowTs);
      }
    }
    for (const [rk, rv] of safeEntries(row)) {
      if (rk === 'time_utc' || rk === 'timestamp_utc' || rk === 'time_local' || rk === 'symbol' || rk === 'value' || rk === 'unit' || rk === 'metric' || rk === 'depth_level' || rk === 'is_night') continue;
      const rVal = parseFiniteNumber(rv);
      if (rVal === null) continue;
      const rkLower = rk.trim().toLowerCase();
      const rkNorm = rkLower.replace(/[^a-z0-9]+/g, '');
      const canonical = AXISTECH_KEY_ALIASES[rkLower] || AXISTECH_KEY_ALIASES[rkNorm] || rkLower;
      if (canonical === String(metric).trim().toLowerCase()) continue;
      const rUnit = AXISTECH_DEFAULT_UNITS[canonical] || AXISTECH_DEFAULT_UNITS[rk] || '';
      assignCanonicalMetric(collector, canonical, rVal, rUnit, null, rowTs);
    }
  }

  if (Object.keys(current).length > 0) {
    const curTs = parseAxistechTimestamp(current.time_utc) || metaTs;
    for (const [k, v] of safeEntries(current)) {
      if (k === 'time_utc' || k === 'time_local' || k === 'symbol' || k === 'interval_hours') continue;
      const kLower = k.trim().toLowerCase();
      const kNorm = kLower.replace(/[^a-z0-9]+/g, '');
      if (kNorm === 'winddirection' || kNorm === 'winddirdeg') {
        const w = parseWindDirection(v);
        if (w) {
          collector.air.wind_direction = w.deg;
          collector.air.wind_dir_deg = w.deg;
          collector.air.wind_direction_deg = w.deg;
          collector.air.wind_dir = w.cardinal || w.deg;
          collector.addReading('wind_direction', w.deg, 'deg', null, curTs);
        }
        continue;
      }
      const val = parseFiniteNumber(v);
      if (val !== null) {
        const canonical = AXISTECH_KEY_ALIASES[kLower] || AXISTECH_KEY_ALIASES[kNorm] || kLower;
        const unit = AXISTECH_DEFAULT_UNITS[canonical] || AXISTECH_DEFAULT_UNITS[k] || '';
        assignCanonicalMetric(collector, canonical, val, unit, null, curTs);
      }
    }
  }

  return collector.finalize();
}

function normalizeBridge(payload, options = {}) {
  const collector = createCollector(options.protocolPreset === 'xiaoma' ? 'xiaoma' : 'axistech', options);
  const items = Array.isArray(payload.data) ? payload.data : [];
  for (const item of items) {
    if (!isPlainSafeObject(item)) continue;
    if (item.external_id && !collector.meta.external_id) {
      collector.meta.external_id = trimNullableStr(item.external_id);
    }
    if (item.status) {
      const st = String(item.status).trim().toUpperCase();
      if (st === 'LIVE' || st === 'LATE') collector.meta.power_status = 'ON';
      else if (st === 'OFFLINE') collector.meta.power_status = 'OFF';
    }
    const m = isPlainSafeObject(item.metadata) ? item.metadata : {};
    const batt = parseFiniteNumber(m.battery_level);
    if (batt !== null && collector.meta.battery_level === null) collector.meta.battery_level = batt;
    const rssi = parseFiniteNumber(m.signal_strength_dbm);
    if (rssi !== null && collector.meta.signal_strength_dbm === null) collector.meta.signal_strength_dbm = rssi;
    if (m.reading_interval && !collector.meta.reading_interval) collector.meta.reading_interval = trimNullableStr(m.reading_interval);
    const metaTs = parseAxistechTimestamp(m.last_reported_utc || item.latest_timestamp_utc);
    if (metaTs) collector.trackTime(metaTs);

    const readings = Array.isArray(item.readings) ? item.readings : [];
    for (const r of readings) {
      if (!isPlainSafeObject(r)) continue;
      const val = parseFiniteNumber(r.value);
      if (val === null) continue;
      const rTs = parseAxistechTimestamp(r.timestamp_utc) || metaTs;
      const dl = Number.isInteger(Number(r.depth_level)) && Number(r.depth_level) > 0 ? Number(r.depth_level) : null;
      assignCanonicalMetric(collector, r.metric, val, r.unit, dl, rTs);
    }
  }
  return collector.finalize();
}

function isXiaomaSoilClass(dataClass) {
  const dc = String(dataClass || '').trim().toLowerCase();
  return dc.startsWith('soil_') || dc === 'moisture' || dc === 'moist' || dc === 'vic';
}

function parseXiaomaValue(val) {
  const n = parseFiniteNumber(val);
  if (n === null || n <= -9999) return null;
  return n;
}

function normalizeXiaoma(payload, options = {}) {
  const collector = createCollector('xiaoma', options);
  const code = Number(payload.error_code);
  const errMeta = XIAOMA_ERROR_MAP[code] || { ok: false, status: 'ERROR', label: 'Upstream Xiaoma error' };

  if (code !== 0) {
    if (code === 1001) {
      return collector.finalize({
        ok: true,
        status: 'NO_DATA',
        business_error_code: 1001,
        diagnostic_message: 'Xiaoma business error_code 1001: Data does not exist'
      });
    }
    return collector.finalize({
      ok: false,
      status: 'ERROR',
      business_error_code: code,
      diagnostic_message: `Xiaoma business error_code ${code}: ${errMeta.label}`
    });
  }

  const data = payload.data;
  if (!data) {
    return collector.finalize({ status: 'NO_DATA', business_error_code: 0 });
  }

  if (isPlainSafeObject(data) && data.mac) {
    collector.meta.external_id = trimNullableStr(data.mac);
  }

  const dataRows = isPlainSafeObject(data) && Array.isArray(data.data)
    ? data.data
    : (Array.isArray(data) ? data : []);

  for (const item of dataRows) {
    if (!isPlainSafeObject(item)) continue;
    if (item.mac && !collector.meta.external_id) {
      collector.meta.external_id = trimNullableStr(item.mac);
    }
    if (item.device_name && !collector.meta.name) {
      collector.meta.name = trimNullableStr(item.device_name);
    }

    if (item.mean_number !== undefined) {
      const val = parseXiaomaValue(item.mean_number);
      const ts = parseXiaomaTimestamp(item.time);
      if (val !== null) {
        const metricClass = String(item.data_class || options.defaultMetric || 'temperature').trim().toLowerCase();
        const addrNum = parseInt(String(item.address !== undefined ? item.address : (options.defaultAddress || '')).trim(), 10);
        const depthLevel = isXiaomaSoilClass(metricClass) && Number.isInteger(addrNum) && addrNum > 0
          ? addrNum
          : null;
        const unit = XIAOMA_DEFAULT_UNITS[metricClass] || '';
        assignCanonicalMetric(collector, metricClass, val, unit, depthLevel, ts);
      }
      continue;
    }

    if (item.data_class !== undefined) {
      const dc = String(item.data_class).trim().toLowerCase();
      const ts = parseXiaomaTimestamp(item.time);
      if (dc === 'wind_direction') {
        const w = parseWindDirection(item.number);
        if (w) {
          collector.air.wind_direction = w.deg;
          collector.air.wind_dir_deg = w.deg;
          collector.air.wind_direction_deg = w.deg;
          collector.air.wind_dir = w.cardinal || w.deg;
          collector.addReading('wind_direction', w.deg, 'deg', null, ts);
        }
        continue;
      }
      const val = parseXiaomaValue(item.number);
      if (val === null) continue;
      const addrNum = parseInt(String(item.address || '').trim(), 10);
      const depthLevel = isXiaomaSoilClass(dc) && Number.isInteger(addrNum) && addrNum > 0
        ? addrNum
        : null;
      const unit = XIAOMA_DEFAULT_UNITS[dc] || '';
      assignCanonicalMetric(collector, dc, val, unit, depthLevel, ts);
      continue;
    }

    const nestedData = isPlainSafeObject(item.device_data) ? item.device_data : null;
    const sporeData = nestedData && isPlainSafeObject(nestedData.sporeAnalyzerRealData)
      ? nestedData.sporeAnalyzerRealData
      : null;
    const flatSource = sporeData || nestedData || item;
    const rawItemTs = flatSource.update_time
      || flatSource.timeStamp
      || flatSource.time
      || (nestedData && (nestedData.update_time || nestedData.timeStamp || nestedData.time))
      || item.update_time
      || item.timeStamp
      || item.time;
    const itemTs = parseXiaomaTimestamp(rawItemTs);
    if (itemTs) collector.trackTime(itemTs);

    const rawCsq = flatSource.signal_number !== undefined
      ? flatSource.signal_number
      : (flatSource.signal !== undefined
        ? flatSource.signal
        : (nestedData && (nestedData.signal_number !== undefined ? nestedData.signal_number : nestedData.signal)));
    const csq = parseXiaomaValue(rawCsq);
    if (csq !== null && csq >= 0 && csq <= 31 && collector.meta.signal_strength_dbm === null) {
      collector.meta.signal_strength_dbm = -113 + 2 * csq;
    }

    const specialMappings = [
      ['at', 'temperature'],
      ['ah', 'humidity'],
      ['b_v', 'battery_voltage'],
      ['pest', 'kill_bugs'],
      ['heating_chamber_temperature', 'temperature'],
      ['temperature', 'temperature'],
      ['humidity', 'humidity'],
      ['battery_voltage', 'battery_voltage'],
      ['solar_panel_voltage', 'solar_panel_voltage'],
      ['kill_bugs', 'kill_bugs'],
      ['lamp_status', 'lamp_status'],
      ['PulseCurrent', 'spore_pulse_current'],
      ['PulseTotal', 'spore_pulse_total'],
      ['ZBDMotorPulse', 'spore_motor_pulse']
    ];

    for (const [srcKey, targetKey] of specialMappings) {
      const rawMetricVal = flatSource[srcKey] !== undefined
        ? flatSource[srcKey]
        : (nestedData ? nestedData[srcKey] : undefined);
      if (rawMetricVal === undefined) continue;
      const val = parseXiaomaValue(rawMetricVal);
      if (val === null) continue;
      const unit = XIAOMA_DEFAULT_UNITS[targetKey] || '';
      assignCanonicalMetric(collector, targetKey, val, unit, null, itemTs);
    }
    const rawDeviceStatus = flatSource.status !== undefined
      ? flatSource.status
      : (nestedData && nestedData.status !== undefined ? nestedData.status : item.status);
    if (rawDeviceStatus !== undefined && rawDeviceStatus !== null && String(rawDeviceStatus).trim() !== '') {
      const statusStr = String(rawDeviceStatus).trim().toLowerCase();
      if (['offline', 'off', '0', 'false', 'inactive'].includes(statusStr)) {
        collector.meta.power_status = 'OFF';
      } else {
        collector.meta.power_status = 'ON';
      }
    } else if (
      flatSource.work_status !== undefined ||
      flatSource.lamp_status !== undefined ||
      (nestedData && (nestedData.work_status !== undefined || nestedData.lamp_status !== undefined))
    ) {
      collector.meta.power_status = 'ON';
    }
  }

  return collector.finalize({ business_error_code: 0 });
}

function normalizeGeneric(payload, options = {}) {
  const vendor = options.protocolPreset && options.protocolPreset !== 'custom' ? options.protocolPreset : 'generic';
  const collector = createCollector(vendor, options);
  const ts = parseAxistechTimestamp(payload.timestamp || payload.recorded_at || payload.time)
    || parseXiaomaTimestamp(payload.timestamp || payload.recorded_at || payload.time);

  if (Array.isArray(payload.metrics) || Array.isArray(payload.readings)) {
    const arr = Array.isArray(payload.metrics) ? payload.metrics : payload.readings;
    for (const item of arr) {
      if (!isPlainSafeObject(item)) continue;
      const k = item.metric_key || item.metric || item.key || item.name;
      const val = parseFiniteNumber(item.metric_value !== undefined ? item.metric_value : item.value);
      if (!k || val === null) continue;
      const itemTs = parseAxistechTimestamp(item.recorded_at_utc || item.timestamp_utc || item.timestamp) || ts;
      const dl = Number.isInteger(Number(item.depth_level)) && Number(item.depth_level) > 0 ? Number(item.depth_level) : null;
      assignCanonicalMetric(collector, k, val, item.unit || '', dl, itemTs);
    }
    return collector.finalize();
  }

  const soilKeyMap = {
    moisture: 'soil_moisture',
    moist: 'soil_moisture',
    humidity: 'soil_moisture',
    temperature: 'soil_temperature',
    temp: 'soil_temperature',
    ph: 'soil_ph',
    ec: 'soil_ec',
    salinity: 'soil_salinity',
    vic: 'soil_vic',
    n: 'soil_nitrogen',
    nitrogen: 'soil_nitrogen',
    p: 'soil_phosphorus',
    phosphorus: 'soil_phosphorus',
    k: 'soil_potassium',
    potassium: 'soil_potassium'
  };
  const waterKeyMap = {
    ph: 'water_ph',
    ec: 'water_ec',
    temperature: 'water_temperature',
    temp: 'water_temperature',
    do: 'water_oxygen',
    oxygen: 'water_oxygen',
    dissolved_oxygen: 'water_oxygen',
    turbidity: 'water_turbidity',
    orp: 'water_orp',
    level: 'water_level',
    flow: 'flow_volume',
    flow_volume: 'flow_volume'
  };

  const walkFlat = (obj, contextDomain = null, depthLevel = null) => {
    for (const [k, v] of safeEntries(obj)) {
      if (k === 'timestamp' || k === 'recorded_at' || k === 'time' || k === 'status' || k === 'device_id' || k === 'farm_id' || k === 'updated_at') continue;
      if (isPlainSafeObject(v)) {
        if (k === 'air_data') {
          walkFlat(v, 'air', null);
        } else if (k === 'soil_data') {
          walkFlat(v, 'soil', null);
        } else if (k === 'water_data') {
          walkFlat(v, 'water', null);
        } else if (contextDomain === 'soil') {
          const dm = /^depth_(\d+)cm$/i.exec(k);
          if (dm) {
            const dl = Math.max(1, Math.round(Number(dm[1]) / 10));
            walkFlat(v, 'soil', dl);
          } else if (k === 'npk') {
            walkFlat(v, 'soil', depthLevel);
          }
        }
        continue;
      }
      const val = parseFiniteNumber(v);
      if (val === null) continue;
      const lower = k.trim().toLowerCase();
      let mappedKey = k;
      if (contextDomain === 'soil') {
        mappedKey = soilKeyMap[lower] || k;
      } else if (contextDomain === 'water') {
        mappedKey = waterKeyMap[lower] || k;
      }
      assignCanonicalMetric(collector, mappedKey, val, '', contextDomain === 'soil' ? depthLevel : null, ts);
    }
  };
  walkFlat(payload);

  return collector.finalize();
}

function normalizePayload(rawPayload, options = {}) {
  let payload = rawPayload;
  if (typeof payload === 'string') {
    const trimmed = payload.trim();
    if (!trimmed) {
      return createCollector(options.protocolPreset || 'generic', options).finalize({
        ok: false,
        status: 'NO_DATA',
        diagnostic_message: 'Empty payload'
      });
    }
    try {
      payload = JSON.parse(trimmed);
    } catch (_) {
      return createCollector(options.protocolPreset || 'generic', options).finalize({
        ok: false,
        status: 'ERROR',
        diagnostic_message: 'Invalid JSON payload'
      });
    }
  }

  if (!payload || typeof payload !== 'object') {
    return createCollector(options.protocolPreset || 'generic', options).finalize({
      ok: false,
      status: 'NO_DATA',
      diagnostic_message: 'Unsupported non-object payload'
    });
  }

  const clean = sanitizeDeep(payload);

  if (
    isPlainSafeObject(clean) &&
    clean.error_code !== undefined &&
    clean.error_code !== null &&
    typeof clean.error_code !== 'boolean' &&
    String(clean.error_code).trim() !== '' &&
    Number.isFinite(Number(clean.error_code))
  ) {
    return normalizeXiaoma(clean, options);
  }

  if (isPlainSafeObject(clean) && clean.namespace === 'tbsgagtech') {
    return normalizeTbsgagtech(clean, options);
  }

  if (isPlainSafeObject(clean) && Array.isArray(clean.data) && clean.data.some((d) => isPlainSafeObject(d) && Array.isArray(d.readings) && d.device_id !== undefined)) {
    return normalizeBridge(clean, options);
  }

  if (isPlainSafeObject(clean) && Array.isArray(clean.results)) {
    return normalizeAxistechBatch(clean, options);
  }

  if (isPlainSafeObject(clean) && isPlainSafeObject(clean.recentData)) {
    return normalizeAxistechSingle(clean, options);
  }

  return normalizeGeneric(clean, options);
}

module.exports = {
  CARDINAL_WIND_DEGREES,
  XIAOMA_ERROR_MAP,
  parseFiniteNumber,
  parseWindDirection,
  parseAxistechTimestamp,
  parseXiaomaTimestamp,
  normalizePayload
};
