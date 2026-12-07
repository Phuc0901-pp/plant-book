import { api } from '../core/api.js';

const CACHE_TTL_MS = 30 * 1000;
let _cache = null;
let _cacheTs = 0;

export const SSOT_FALLBACK_GROUPS = {
  soil: {
    id: 'soil',
    name: 'Cảm biến Đất Đa tầng (SSOT Mặc định)',
    badge: 'Đất đa tầng',
    metrics: [
      { metric_key: 'soil_moisture_10cm', name: 'Độ ẩm đất tầng 10cm', unit: '%', uom: 'P1' },
      { metric_key: 'soil_moisture_20cm', name: 'Độ ẩm đất tầng 20cm', unit: '%', uom: 'P1' },
      { metric_key: 'soil_moisture_30cm', name: 'Độ ẩm đất tầng 30cm', unit: '%', uom: 'P1' },
      { metric_key: 'soil_moisture_50cm', name: 'Độ ẩm đất tầng 50cm', unit: '%', uom: 'P1' },
      { metric_key: 'soil_temp_10cm', name: 'Nhiệt độ đất tầng 10cm', unit: '°C', uom: 'CEL' },
      { metric_key: 'soil_temp_20cm', name: 'Nhiệt độ đất tầng 20cm', unit: '°C', uom: 'CEL' },
      { metric_key: 'soil_ph', name: 'Độ pH Đất', unit: 'pH', uom: 'Q30' },
      { metric_key: 'soil_ec', name: 'Độ EC dẫn điện đất', unit: 'mS/cm', uom: 'D10' },
      { metric_key: 'soil_salinity', name: 'Độ mặn đất', unit: '‰', uom: 'NX' },
      { metric_key: 'soil_nitrogen', name: 'Dinh dưỡng Nitơ (N)', unit: 'mg/kg', uom: 'NA' },
      { metric_key: 'soil_phosphorus', name: 'Dinh dưỡng Phốt pho (P)', unit: 'mg/kg', uom: 'NA' },
      { metric_key: 'soil_potassium', name: 'Dinh dưỡng Kali (K)', unit: 'mg/kg', uom: 'NA' }
    ]
  },
  air: {
    id: 'air',
    name: 'Trạm Môi trường Không khí (SSOT Mặc định)',
    badge: 'Không khí',
    metrics: [
      { metric_key: 'air_temp', name: 'Nhiệt độ không khí', unit: '°C', uom: 'CEL' },
      { metric_key: 'air_humidity', name: 'Độ ẩm không khí', unit: '%', uom: 'P1' },
      { metric_key: 'wind_speed', name: 'Tốc độ gió', unit: 'km/h', uom: 'KMH' },
      { metric_key: 'rainfall', name: 'Lượng & Cường độ mưa', unit: 'mm', uom: 'MMT' },
      { metric_key: 'uv_index', name: 'Chỉ số bức xạ UV', unit: 'Index', uom: 'C62' },
      { metric_key: 'solar_radiation', name: 'Cường độ nắng / Bức xạ', unit: 'W/m²', uom: 'D54' }
    ]
  },
  water: {
    id: 'water',
    name: 'Môi trường Nước tưới (SSOT Mặc định)',
    badge: 'Nước tưới',
    metrics: [
      { metric_key: 'water_ph', name: 'pH Nước tưới', unit: 'pH', uom: 'Q30' },
      { metric_key: 'water_do', name: 'Oxy hòa tan (DO)', unit: 'mg/L', uom: 'M1' },
      { metric_key: 'water_turbidity', name: 'Độ đục nước', unit: 'NTU', uom: 'C62' },
      { metric_key: 'water_level', name: 'Mực nước bể lưu', unit: '%', uom: 'P1' }
    ]
  },
  weather: {
    id: 'weather',
    name: 'Dự báo Khí tượng Nông nghiệp (SSOT Mặc định)',
    badge: 'Khí tượng',
    metrics: [
      { metric_key: 'rain_chance', name: 'Khả năng mưa ngày mai', unit: '%', uom: 'P1' },
      { metric_key: 'forecast_temp_max', name: 'Dự báo Nhiệt độ cao nhất', unit: '°C', uom: 'CEL' },
      { metric_key: 'forecast_temp_min', name: 'Dự báo Nhiệt độ thấp nhất', unit: '°C', uom: 'CEL' },
      { metric_key: 'forecast_humidity', name: 'Dự báo Độ ẩm không khí', unit: '%', uom: 'P1' },
      { metric_key: 'forecast_wind', name: 'Dự báo Tốc độ gió', unit: 'km/h', uom: 'KMH' }
    ]
  }
};

export function clearAlertRuleSourcesCache() {
  _cache = null;
  _cacheTs = 0;
}

export async function getAlertRuleSources(forceRefresh = false) {
  if (!forceRefresh && _cache && Date.now() - _cacheTs < CACHE_TTL_MS) {
    return _cache;
  }
  try {
    const res = await api('/notifications/rule-sources');
    if (res && res.success) {
      _cache = { farms: res.farms || [], fallback_metrics: res.fallback_metrics || [] };
      _cacheTs = Date.now();
      return _cache;
    }
  } catch (_) {}
  return _cache || { farms: [], fallback_metrics: [] };
}

export function getOwnedFarms() {
  return _cache?.farms || [];
}

export function getDevicesForFarm(farmId) {
  const fid = Number(farmId);
  const farm = getOwnedFarms().find((f) => Number(f.id) === fid);
  const realDevices = (farm?.devices || []).map((d) => ({
    id: String(d.id),
    name: d.name,
    badge: d.source_type === 'iot_module' ? 'IoT Vườn' : (d.source_type === 'telemetry' ? 'Telemetry' : 'Thiết bị'),
    status: d.status || 'ONLINE',
    isReal: true,
    metrics: Array.isArray(d.metrics) ? d.metrics : []
  }));
  if (realDevices.length > 0) {
    return [...realDevices, { id: 'custom', name: 'Nguồn dữ liệu Khác (Tự nhập tay)', badge: 'Tự nhập', isReal: false, metrics: [] }];
  }
  return [
    ...Object.values(SSOT_FALLBACK_GROUPS).map((g) => ({ ...g, isReal: false })),
    { id: 'custom', name: 'Nguồn dữ liệu Khác (Tự nhập tay)', badge: 'Tự nhập', isReal: false, metrics: [] }
  ];
}

export function getMetricsForDevice(farmId, deviceId) {
  const devs = getDevicesForFarm(farmId);
  const match = devs.find((d) => String(d.id) === String(deviceId)) || devs[0];
  return match?.metrics || [];
}

export function findDeviceIdForMetric(farmId, metricKey, preferredSource) {
  const devs = getDevicesForFarm(farmId).filter((d) => d.id !== 'custom');
  if (preferredSource) {
    const exact = devs.find((d) => String(d.id) === String(preferredSource));
    if (exact && (!metricKey || exact.metrics.some((m) => m.metric_key === metricKey))) return exact.id;
  }
  if (metricKey) {
    const byMetric = devs.find((d) => (d.metrics || []).some((m) => m.metric_key === metricKey));
    if (byMetric) return byMetric.id;
  }
  return devs[0]?.id || 'custom';
}
