const ALLOWED_OPERATORS = Object.freeze(['<', '<=', '>', '>=', '=', '!=']);
const ALLOWED_FREQUENCIES = Object.freeze(['always', 'hourly', 'daily', 'once_per_day', 'once', 'cooldown']);
const ALLOWED_CATEGORIES = Object.freeze(['danger', 'warning', 'info', 'success']);

const ALERT_METRICS = Object.freeze({
  soil_moisture_10cm: { name: 'Độ ẩm đất tầng 10cm', unit: '%', uom: 'P1', gs1Type: 'gs1:RelativeHumidity', min: 0, max: 100 },
  soil_moisture_20cm: { name: 'Độ ẩm đất tầng 20cm', unit: '%', uom: 'P1', gs1Type: 'gs1:RelativeHumidity', min: 0, max: 100 },
  soil_moisture_30cm: { name: 'Độ ẩm đất tầng 30cm', unit: '%', uom: 'P1', gs1Type: 'gs1:RelativeHumidity', min: 0, max: 100 },
  soil_moisture_50cm: { name: 'Độ ẩm đất tầng 50cm', unit: '%', uom: 'P1', gs1Type: 'gs1:RelativeHumidity', min: 0, max: 100 },
  soil_moisture:      { name: 'Độ ẩm đất', unit: '%', uom: 'P1', gs1Type: 'gs1:RelativeHumidity', min: 0, max: 100 },
  soil_temp_10cm:     { name: 'Nhiệt độ đất tầng 10cm', unit: '°C', uom: 'CEL', gs1Type: 'gs1:Temperature', min: -20, max: 80 },
  soil_temp_20cm:     { name: 'Nhiệt độ đất tầng 20cm', unit: '°C', uom: 'CEL', gs1Type: 'gs1:Temperature', min: -20, max: 80 },
  soil_ph:            { name: 'Độ pH đất', unit: 'pH', uom: 'Q30', gs1Type: 'gs1:PHLevel', min: 0, max: 14 },
  soil_ec:            { name: 'Độ EC dẫn điện đất', unit: 'mS/cm', uom: 'D10', gs1Type: 'gs1:Conductivity', min: 0, max: 50 },
  soil_salinity:      { name: 'Độ mặn đất', unit: '‰', uom: 'NX', gs1Type: 'gs1:Salinity', min: 0, max: 100 },
  soil_nitrogen:      { name: 'Dinh dưỡng Nitơ (N)', unit: 'mg/kg', uom: 'NA', gs1Type: 'gs1:Concentration', min: 0, max: 10000 },
  soil_phosphorus:    { name: 'Dinh dưỡng Phốt pho (P)', unit: 'mg/kg', uom: 'NA', gs1Type: 'gs1:Concentration', min: 0, max: 10000 },
  soil_potassium:     { name: 'Dinh dưỡng Kali (K)', unit: 'mg/kg', uom: 'NA', gs1Type: 'gs1:Concentration', min: 0, max: 10000 },
  air_temp:           { name: 'Nhiệt độ không khí', unit: '°C', uom: 'CEL', gs1Type: 'gs1:Temperature', min: -20, max: 70 },
  air_humidity:       { name: 'Độ ẩm không khí', unit: '%', uom: 'P1', gs1Type: 'gs1:RelativeHumidity', min: 0, max: 100 },
  wind_speed:         { name: 'Tốc độ gió', unit: 'km/h', uom: 'KMH', gs1Type: 'gs1:Speed', min: 0, max: 300 },
  rainfall:           { name: 'Lượng & Cường độ mưa', unit: 'mm', uom: 'MMT', gs1Type: 'gs1:Precipitation', min: 0, max: 2000 },
  uv_index:           { name: 'Chỉ số bức xạ UV', unit: 'Index', uom: 'C62', gs1Type: 'gs1:UVIndex', min: 0, max: 20 },
  solar_radiation:    { name: 'Cường độ nắng / Bức xạ', unit: 'W/m²', uom: 'D54', gs1Type: 'gs1:Irradiance', min: 0, max: 2000 },
  water_ph:           { name: 'pH Nước tưới', unit: 'pH', uom: 'Q30', gs1Type: 'gs1:PHLevel', min: 0, max: 14 },
  water_do:           { name: 'Oxy hòa tan (DO)', unit: 'mg/L', uom: 'M1', gs1Type: 'gs1:DissolvedOxygen', min: 0, max: 30 },
  water_turbidity:    { name: 'Độ đục nước', unit: 'NTU', uom: 'C62', gs1Type: 'gs1:Turbidity', min: 0, max: 5000 },
  water_level:        { name: 'Mực nước bể lưu', unit: '%', uom: 'P1', gs1Type: 'gs1:FillLevel', min: 0, max: 100 },
  rain_chance:        { name: 'Khả năng mưa ngày mai', unit: '%', uom: 'P1', gs1Type: 'gs1:PrecipitationProbability', min: 0, max: 100 },
  forecast_temp_max:  { name: 'Dự báo Nhiệt độ cao nhất', unit: '°C', uom: 'CEL', gs1Type: 'gs1:Temperature', min: -20, max: 70 },
  forecast_temp_min:  { name: 'Dự báo Nhiệt độ thấp nhất', unit: '°C', uom: 'CEL', gs1Type: 'gs1:Temperature', min: -20, max: 70 },
  forecast_humidity:  { name: 'Dự báo Độ ẩm không khí', unit: '%', uom: 'P1', gs1Type: 'gs1:RelativeHumidity', min: 0, max: 100 },
  forecast_wind:      { name: 'Dự báo Tốc độ gió', unit: 'km/h', uom: 'KMH', gs1Type: 'gs1:Speed', min: 0, max: 300 },
  system_event:       { name: 'Sự kiện Hệ thống', unit: '', uom: 'C62', gs1Type: 'gs1:Event', min: 0, max: 1 }
});

function resolveMetricMeta(metricKey, fallbackUnit = '%') {
  const key = String(metricKey || 'soil_moisture_10cm').trim();
  const known = ALERT_METRICS[key];
  if (known) return { metric_key: key, ...known };
  return { metric_key: key, name: key, unit: String(fallbackUnit ?? ''), uom: 'C62', gs1Type: 'gs1:CustomMeasurement', min: -1e6, max: 1e6 };
}

function validateConditionItem(cond, idx) {
  if (!cond || typeof cond !== 'object') return `Điều kiện #${idx + 1} không hợp lệ.`;
  const op = String(cond.operator || cond.op || '<').trim();
  if (!ALLOWED_OPERATORS.includes(op)) return `Toán tử không hợp lệ ở điều kiện #${idx + 1}.`;
  const rawVal = cond.threshold_value ?? cond.value ?? cond.threshold;
  const numVal = Number(rawVal);
  if (rawVal === undefined || rawVal === null || rawVal === '' || !Number.isFinite(numVal)) {
    return `Giá trị ngưỡng ở điều kiện #${idx + 1} phải là số hợp lệ.`;
  }
  const key = String(cond.metric_key || cond.metric || '').trim();
  const known = ALERT_METRICS[key];
  if (known && (numVal < known.min || numVal > known.max)) {
    return `${known.name} phải nằm trong khoảng [${known.min}..${known.max}] ${known.unit}.`.trim();
  }
  return null;
}

function validateRulePayload(body, { isUpdate = false } = {}) {
  const b = body && typeof body === 'object' ? body : {};
  if (!isUpdate) {
    if (!String(b.title || '').trim() || !String(b.action_recommendation || '').trim()) {
      return { ok: false, error: 'Vui lòng điền đầy đủ Tên thông báo và Nội dung khuyến nghị.' };
    }
  }
  if (b.operator !== undefined && !ALLOWED_OPERATORS.includes(String(b.operator).trim())) {
    return { ok: false, error: 'Toán tử so sánh ngưỡng không hợp lệ.' };
  }
  if (b.category_type !== undefined && !ALLOWED_CATEGORIES.includes(String(b.category_type).toLowerCase())) {
    return { ok: false, error: 'Mức cảnh báo không hợp lệ.' };
  }
  if (b.frequency !== undefined && !ALLOWED_FREQUENCIES.includes(String(b.frequency).toLowerCase())) {
    return { ok: false, error: 'Tần suất thông báo không hợp lệ.' };
  }
  if (b.threshold_value !== undefined) {
    const val = Number(b.threshold_value);
    if (b.threshold_value === null || b.threshold_value === '' || !Number.isFinite(val)) {
      return { ok: false, error: 'Giá trị ngưỡng phải là số hợp lệ.' };
    }
    const meta = ALERT_METRICS[String(b.metric_key || '').trim()];
    if (meta && (val < meta.min || val > meta.max)) {
      return { ok: false, error: `${meta.name} phải nằm trong khoảng [${meta.min}..${meta.max}] ${meta.unit}.`.trim() };
    }
  }
  if (b.conditions_json !== undefined) {
    if (!Array.isArray(b.conditions_json) || b.conditions_json.length > 10) {
      return { ok: false, error: 'Danh sách điều kiện phải là mảng tối đa 10 phần tử.' };
    }
    for (let i = 0; i < b.conditions_json.length; i++) {
      const err = validateConditionItem(b.conditions_json[i], i);
      if (err) return { ok: false, error: err };
    }
  }
  return { ok: true };
}

module.exports = {
  ALLOWED_OPERATORS,
  ALLOWED_FREQUENCIES,
  ALERT_METRICS,
  resolveMetricMeta,
  validateRulePayload
};
