import { esc, toast, sanitizeCoordinates } from '../core/utils.js';
import { api } from '../core/api.js';
import { getFarmsCache, getActiveFarmId } from './plants.js';

let _currentFarmIoTData = null;
let _selectedSoilDepth = null;
let _activeIotFarmId = null;
let _lastIotFarmId = null;
let _lastIotFetchAt = 0;
let _iotFetchSeq = 0;
let _iotRefreshTimer = null;
let _activeViewMode = 'page';
let _iframeRuntimeBlocked = false;
let _iframeRuntimeBlockReason = null;
let _iframeBlockedPageUrl = null;
let _inFlightFetch = null;
let _lastForecastFarmId = null;
let _lastForecastAt = 0;
let _iotTimelineState = { columns: [], rawRows: [], rows: [], page: 1, pageSize: 10, readings: [], chartConfig: [] };
let _iotRainfallPeriod = 'day';
let _iotGlobalPeriod = 'all';
let _iotSortOrder = 'desc';
let _iotKpiExpanded = false;
let _userCachedForecastData = null;
let _userSelectedHourlyDayMode = 'live24';

function isSafeHttpUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.startsWith('//')) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    if (parsed.username || parsed.password) return false;
    return true;
  } catch (_) {
    return false;
  }
}

function isSafeLogoUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//') || trimmed.startsWith('/\\') || /^\/[\x00-\x20\\]*[\/\\]/.test(trimmed)) {
      return false;
    }
    try {
      const resolved = new URL(trimmed, 'https://local.invalid');
      return resolved.origin === 'https://local.invalid';
    } catch (_) {
      return false;
    }
  }
  return isSafeHttpUrl(trimmed);
}

const IOT_METRIC_ORDER = [
  'temperature',
  'humidity',
  'atmos_pressure',
  'msl_pressure',
  'dew_point',
  'delta_t',
  'wind_speed',
  'wind_gust',
  'wind_direction',
  'rainfall_last_24hrs',
  'rainfall_total',
  'solar_radiation',
  'uv_index'
];

const IOT_PIE_PALETTE = [
  '#059669', '#0284c7', '#d97706', '#7c3aed', '#dc2626',
  '#0d9488', '#2563eb', '#ea580c', '#9333ea', '#16a34a',
  '#0369a1', '#b45309', '#6d28d9'
];

const COMPASS_SECTORS_8 = ['Bắc (N)', 'Đông Bắc (NE)', 'Đông (E)', 'Đông Nam (SE)', 'Nam (S)', 'Tây Nam (SW)', 'Tây (W)', 'Tây Bắc (NW)'];

const IOT_VI_LABELS = {
  temperature: 'Nhiệt độ không khí',
  humidity: 'Độ ẩm không khí',
  atmos_pressure: 'Áp suất khí quyển',
  msl_pressure: 'Áp suất mực nước biển',
  pressure: 'Áp suất khí quyển',
  dew_point: 'Điểm sương',
  delta_t: 'Chỉ số Delta-T',
  wind_speed: 'Tốc độ gió TB',
  wind_gust: 'Gió giật',
  wind_direction: 'Hướng gió',
  rainfall: 'Lượng mưa',
  rainfall_last_24hrs: 'Lượng mưa 24 giờ',
  rainfall_total: 'Lượng mưa tích lũy',
  rain_intensity: 'Cường độ mưa',
  solar_radiation: 'Bức xạ mặt trời',
  uv_index: 'Chỉ số UV',
  co2: 'Nồng độ CO₂',
  illumination: 'Cường độ ánh sáng',
  soil_temperature: 'Nhiệt độ đất',
  soil_moisture: 'Độ ẩm đất',
  soil_ph: 'Độ pH đất',
  soil_ec: 'Độ dẫn điện đất (EC)',
  soil_salinity: 'Độ mặn đất',
  soil_vic: 'Chỉ số VIC đất',
  soil_n: 'Đạm đất (N)',
  soil_p: 'Lân đất (P)',
  soil_k: 'Kali đất (K)',
  water_ph: 'Độ pH nước',
  water_do: 'Oxy hòa tan (DO)',
  water_ec: 'Độ dẫn điện nước (EC)',
  water_turbidity: 'Độ đục nước',
  water_level: 'Mực nước',
  water_temperature: 'Nhiệt độ nước',
  water_orp: 'Chỉ số ORP nước',
  flow_volume: 'Lưu lượng nước',
  cumulative_water: 'Tổng lượng nước',
  instantaneous_flow: 'Lưu lượng tức thời',
  raw_distance: 'Khoảng cách mặt nước',
  full_pct: 'Mức đầy bể',
  battery_voltage: 'Điện áp pin',
  battery_level: 'Pin thiết bị',
  solar_panel_voltage: 'Điện áp pin mặt trời',
  cell_signal_quality: 'Tín hiệu CSQ',
  device_id: 'Mã thiết bị',
  external_id: 'Mã định danh ngoài',
  feels_like: 'Nhiệt độ cảm nhận',
  cloud_cover: 'Độ che phủ mây',
  precipitation_1h: 'Lượng mưa 1 giờ',
  precipitation_6h: 'Lượng mưa 6 giờ',
  kill_bugs: 'Số côn trùng bẫy',
  lamp_status: 'Trạng thái đèn'
};

const PRIMARY_KPI_KEYS = [
  'temperature', 'atmos_pressure', 'humidity', 'wind_gust',
  'soil_moisture', 'soil_temperature', 'soil_ph', 'soil_ec'
];

const LOW_PRIORITY_KPI_KEYS = new Set([
  'device_id', 'external_id', 'mac', 'uid',
  'battery_level', 'solar_panel_voltage', 'cell_signal_quality', 'rssi', 'signal_strength_dbm'
]);

const IOT_METRIC_VISUALS = {
  temperature: { icon: 'thermometer', accent: '#ea580c', bg: '#fff7ed', iconBg: '#ffedd5', border: '#fed7aa' },
  atmos_pressure: { icon: 'gauge', accent: '#0284c7', bg: '#f0f9ff', iconBg: '#e0f2fe', border: '#bae6fd' },
  msl_pressure: { icon: 'gauge', accent: '#0369a1', bg: '#f0f9ff', iconBg: '#e0f2fe', border: '#bae6fd' },
  pressure: { icon: 'gauge', accent: '#0284c7', bg: '#f0f9ff', iconBg: '#e0f2fe', border: '#bae6fd' },
  humidity: { icon: 'droplets', accent: '#059669', bg: '#ecfdf5', iconBg: '#d1fae5', border: '#a7f3d0' },
  wind_gust: { icon: 'wind', accent: '#7c3aed', bg: '#f5f3ff', iconBg: '#ede9fe', border: '#ddd6fe' },
  wind_speed: { icon: 'wind', accent: '#2563eb', bg: '#eff6ff', iconBg: '#dbeafe', border: '#bfdbfe' },
  wind_direction: { icon: 'compass', accent: '#6d28d9', bg: '#f5f3ff', iconBg: '#ede9fe', border: '#ddd6fe' },
  dew_point: { icon: 'droplet', accent: '#0d9488', bg: '#f0fdfa', iconBg: '#ccfbf1', border: '#99f6e4' },
  delta_t: { icon: 'activity', accent: '#b45309', bg: '#fffbeb', iconBg: '#fef3c7', border: '#fde68a' },
  rainfall_last_24hrs: { icon: 'cloud-rain', accent: '#0284c7', bg: '#eff6ff', iconBg: '#dbeafe', border: '#bfdbfe' },
  rainfall_total: { icon: 'cloud-drizzle', accent: '#0369a1', bg: '#f0f9ff', iconBg: '#e0f2fe', border: '#bae6fd' },
  rainfall: { icon: 'cloud-rain', accent: '#0284c7', bg: '#eff6ff', iconBg: '#dbeafe', border: '#bfdbfe' },
  solar_radiation: { icon: 'sun', accent: '#d97706', bg: '#fffbeb', iconBg: '#fef3c7', border: '#fde68a' },
  uv_index: { icon: 'sun-medium', accent: '#dc2626', bg: '#fef2f2', iconBg: '#fee2e2', border: '#fecaca' },
  soil_moisture: { icon: 'layers', accent: '#059669', bg: '#ecfdf5', iconBg: '#d1fae5', border: '#a7f3d0' },
  soil_temperature: { icon: 'thermometer', accent: '#d97706', bg: '#fffbeb', iconBg: '#fef3c7', border: '#fde68a' },
  soil_ph: { icon: 'flask-conical', accent: '#7c3aed', bg: '#f5f3ff', iconBg: '#ede9fe', border: '#ddd6fe' },
  water_ph: { icon: 'waves', accent: '#0284c7', bg: '#f0f9ff', iconBg: '#e0f2fe', border: '#bae6fd' }
};

const DEPTH_LINE_COLORS = [
  { border: '#059669', bg: 'rgba(5, 150, 105, 0.16)' },
  { border: '#0284c7', bg: 'rgba(2, 132, 199, 0.14)' },
  { border: '#d97706', bg: 'rgba(217, 119, 6, 0.14)' },
  { border: '#7c3aed', bg: 'rgba(124, 58, 237, 0.14)' },
  { border: '#dc2626', bg: 'rgba(220, 38, 38, 0.14)' }
];

export function buildMultiDepthSoilCharts(timelineRows, columns, chartConfig) {
  const safeRows = Array.isArray(timelineRows) ? timelineRows : [];
  const safeCols = Array.isArray(columns) ? columns : [];
  if (safeRows.length === 0 || safeCols.length === 0) return [];

  const chronological = safeRows.slice(0, 24).slice().reverse();
  const labels = chronological.map(r => {
    if (r.period_label) return r.period_label;
    if (!r.timestamp_utc) return '--';
    const dt = new Date(r.timestamp_utc);
    if (Number.isNaN(dt.getTime())) return String(r.timestamp_utc);
    return `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
  });

  const depthGroups = new Map();
  safeCols.forEach(col => {
    if (!col || !col.depth_cm) return;
    const mk = String(col.metric_key || '').trim();
    if (!mk) return;
    if (!depthGroups.has(mk)) {
      depthGroups.set(mk, {
        metric_key: mk,
        title: localizeMetricLabel(mk, col.label),
        unit: col.unit || '',
        cols: []
      });
    }
    depthGroups.get(mk).cols.push(col);
  });

  const configList = Array.isArray(chartConfig) ? chartConfig : [];
  const typeByMetric = new Map();
  const labelByMetric = new Map();
  configList.forEach(c => {
    if (!c || !c.metric_key) return;
    const mk = String(c.metric_key).trim();
    if (c.chart_type) {
      typeByMetric.set(mk, String(c.chart_type).trim().toLowerCase());
    }
    if (c.label_vi && String(c.label_vi).trim()) {
      labelByMetric.set(mk, String(c.label_vi).trim());
    }
  });

  const charts = [];
  depthGroups.forEach(group => {
    const sortedCols = group.cols.slice().sort((a, b) => Number(a.depth_cm) - Number(b.depth_cm));
    const configuredType = typeByMetric.get(group.metric_key) || typeByMetric.get('soil_all') || 'linearea';
    if (configuredType === 'none') return;
    const customTitle = labelByMetric.get(group.metric_key);
    const chartTitle = customTitle || group.title;
    const chartKind = configuredType === 'column' ? 'bar' : 'line';
    const fillArea = configuredType !== 'line' && configuredType !== 'column';

    const series = sortedCols.map((col, idx) => {
      const palette = DEPTH_LINE_COLORS[idx % DEPTH_LINE_COLORS.length];
      return {
        depth_cm: col.depth_cm,
        label: `Tầng ${col.depth_cm}cm`,
        borderColor: palette.border,
        backgroundColor: palette.bg,
        fill: fillArea,
        data: chronological.map(r => {
          const entry = r.values && r.values[col.key];
          if (!entry || entry.value === undefined || entry.value === null) return null;
          const n = Number(entry.value);
          return Number.isFinite(n) ? n : null;
        })
      };
    });

    const hasAnyValue = series.some(s => s.data.some(v => v !== null));
    if (hasAnyValue) {
      charts.push({
        metric_key: group.metric_key,
        title: group.unit ? `${chartTitle} (${group.unit})` : chartTitle,
        unit: group.unit,
        chart_type: chartKind,
        fill: fillArea,
        badge: chartKind === 'bar' ? 'Column · Đa tầng' : (fillArea ? 'Line-Area · Đa tầng' : 'Line · Đa tầng'),
        labels,
        series
      });
    }
  });

  return charts;
}

export function getMetricVisualMeta(metricKey) {
  const cleanKey = String(metricKey || '').trim().toLowerCase();
  return IOT_METRIC_VISUALS[cleanKey] || {
    icon: 'cpu',
    accent: '#475569',
    bg: '#f8fafc',
    iconBg: '#e2e8f0',
    border: '#cbd5e1'
  };
}

export function partitionKpiCards(latestReadings) {
  const list = Array.isArray(latestReadings) ? latestReadings.filter(r => r && typeof r === 'object') : [];
  const primary = [];
  const used = new Set();

  PRIMARY_KPI_KEYS.forEach(pk => {
    if (primary.length >= 4) return;
    const idx = list.findIndex((r, i) => !used.has(i) && String(r.metric_key || '').trim().toLowerCase() === pk);
    if (idx !== -1) {
      used.add(idx);
      primary.push(list[idx]);
    }
  });

  const normalExtra = [];
  const lowExtra = [];
  list.forEach((r, i) => {
    if (used.has(i)) return;
    const k = String(r.metric_key || '').trim().toLowerCase();
    const isLow = LOW_PRIORITY_KPI_KEYS.has(k);
    if (primary.length < 4 && !isLow) {
      used.add(i);
      primary.push(r);
    } else if (isLow) {
      lowExtra.push(r);
    } else {
      normalExtra.push(r);
    }
  });

  while (primary.length < 4 && lowExtra.length > 0) {
    primary.push(lowExtra.shift());
  }

  return { primary, extra: normalExtra.concat(lowExtra) };
}

export function filterAndAggregateTimeline(timelineRows, period = 'all', sortOrder = 'desc') {
  const safeRows = Array.isArray(timelineRows) ? timelineRows : [];
  const safeSort = sortOrder === 'asc' ? 'asc' : 'desc';
  const safePeriod = ['all', 'day', 'month', 'quarter', 'year'].includes(period) ? period : 'all';

  if (safePeriod === 'all') {
    const sorted = safeRows.slice().sort((a, b) =>
      safeSort === 'asc'
        ? (a.timestamp_ms || 0) - (b.timestamp_ms || 0)
        : (b.timestamp_ms || 0) - (a.timestamp_ms || 0)
    );
    return sorted;
  }

  const buckets = new Map();
  safeRows.forEach(r => {
    if (!r || !r.timestamp_utc) return;
    const dt = new Date(r.timestamp_utc);
    if (Number.isNaN(dt.getTime())) return;
    const yr = dt.getFullYear();
    const mo = String(dt.getMonth() + 1).padStart(2, '0');
    const dy = String(dt.getDate()).padStart(2, '0');
    let label = `${dy}/${mo}/${yr}`;
    let sortMs = new Date(yr, dt.getMonth(), dt.getDate()).getTime();
    if (safePeriod === 'month') {
      label = `${mo}/${yr}`;
      sortMs = new Date(yr, dt.getMonth(), 1).getTime();
    } else if (safePeriod === 'quarter') {
      const q = Math.floor(dt.getMonth() / 3) + 1;
      label = `Q${q}/${yr}`;
      sortMs = new Date(yr, (q - 1) * 3, 1).getTime();
    } else if (safePeriod === 'year') {
      label = `${yr}`;
      sortMs = new Date(yr, 0, 1).getTime();
    }

    if (!buckets.has(label)) {
      buckets.set(label, {
        label,
        timestamp_utc: r.timestamp_utc,
        timestamp_ms: sortMs,
        source_vendor: r.source_vendor || null,
        sums: {},
        counts: {},
        maxVals: {},
        units: {}
      });
    }
    const b = buckets.get(label);
    const vals = r.values || {};
    Object.keys(vals).forEach(k => {
      const entry = vals[k];
      if (!entry) return;
      const num = Number(entry.value);
      if (!Number.isFinite(num)) return;
      b.sums[k] = (b.sums[k] || 0) + num;
      b.counts[k] = (b.counts[k] || 0) + 1;
      b.maxVals[k] = b.maxVals[k] === undefined ? num : Math.max(b.maxVals[k], num);
      if (entry.unit && !b.units[k]) b.units[k] = entry.unit;
    });
  });

  const aggregated = Array.from(buckets.values()).map(b => {
    const values = {};
    Object.keys(b.counts).forEach(k => {
      const isCumulative = k === 'rainfall_last_24hrs' || k === 'rainfall_total';
      const val = isCumulative ? b.maxVals[k] : (b.sums[k] / b.counts[k]);
      values[k] = {
        value: Math.round(val * 100) / 100,
        unit: b.units[k] || ''
      };
    });
    return {
      period_label: b.label,
      timestamp_utc: b.timestamp_utc,
      timestamp_ms: b.timestamp_ms,
      source_vendor: b.source_vendor,
      values
    };
  });

  aggregated.sort((a, b) =>
    safeSort === 'asc'
      ? a.timestamp_ms - b.timestamp_ms
      : b.timestamp_ms - a.timestamp_ms
  );
  return aggregated;
}

export function localizeMetricLabel(metricKey, fallbackLabel) {
  const cleanKey = String(metricKey || '').trim().toLowerCase();
  if (cleanKey && IOT_VI_LABELS[cleanKey]) {
    return IOT_VI_LABELS[cleanKey];
  }
  return fallbackLabel ? String(fallbackLabel) : (metricKey ? String(metricKey) : 'Chỉ số');
}

export function groupReadingsByTimestamp(readings) {
  if (!Array.isArray(readings) || readings.length === 0) {
    return { columns: [], rows: [] };
  }
  const colMap = new Map();
  const rowMap = new Map();

  readings.forEach(r => {
    if (!r || typeof r !== 'object') return;
    const rawKey = String(r.metric_key || r.label || '').trim();
    if (!rawKey) return;
    const colKey = r.depth_cm ? `${rawKey}__${r.depth_cm}cm` : rawKey;
    if (!colMap.has(colKey)) {
      const baseLabel = localizeMetricLabel(rawKey, r.label);
      const fullLabel = r.depth_cm ? `${baseLabel} (${r.depth_cm}cm)` : baseLabel;
      colMap.set(colKey, {
        key: colKey,
        metric_key: rawKey,
        label: fullLabel,
        unit: r.unit ? String(r.unit) : '',
        depth_cm: r.depth_cm || null
      });
    }
    const tsKey = r.recorded_at_utc ? String(r.recorded_at_utc).trim() : '__no_ts__';
    if (!rowMap.has(tsKey)) {
      rowMap.set(tsKey, {
        timestamp_utc: tsKey === '__no_ts__' ? null : tsKey,
        timestamp_ms: tsKey === '__no_ts__' ? 0 : (Date.parse(tsKey) || 0),
        source_vendor: r.source_vendor ? String(r.source_vendor) : null,
        values: {}
      });
    }
    const bucket = rowMap.get(tsKey);
    if (!bucket.source_vendor && r.source_vendor) {
      bucket.source_vendor = String(r.source_vendor);
    }
    bucket.values[colKey] = {
      value: r.value,
      unit: r.unit ? String(r.unit) : ''
    };
  });

  const columns = Array.from(colMap.values()).sort((a, b) => {
    const ia = IOT_METRIC_ORDER.indexOf(a.metric_key);
    const ib = IOT_METRIC_ORDER.indexOf(b.metric_key);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.label.localeCompare(b.label);
  });

  const rows = Array.from(rowMap.values()).sort((a, b) => b.timestamp_ms - a.timestamp_ms);
  return { columns, rows };
}

export function paginateTimelineRows(rows, page = 1, pageSize = 10) {
  const safeRows = Array.isArray(rows) ? rows : [];
  const safeSize = Math.max(1, parseInt(pageSize, 10) || 10);
  const totalRows = safeRows.length;
  const totalPages = Math.max(1, Math.ceil(totalRows / safeSize));
  const safePage = Math.min(Math.max(1, parseInt(page, 10) || 1), totalPages);
  const startIndex = (safePage - 1) * safeSize;
  const endIndex = Math.min(startIndex + safeSize, totalRows);
  return {
    items: safeRows.slice(startIndex, endIndex),
    page: safePage,
    pageSize: safeSize,
    totalRows,
    totalPages,
    startIndex: totalRows === 0 ? 0 : startIndex + 1,
    endIndex
  };
}

export function aggregateRainfallByPeriod(timelineRows, period = 'day') {
  const safePeriod = ['day', 'month', 'quarter', 'year'].includes(period) ? period : 'day';
  const safeRows = Array.isArray(timelineRows) ? timelineRows : [];
  const chronological = safeRows.slice().sort((a, b) => (a.timestamp_ms || 0) - (b.timestamp_ms || 0));
  const buckets = new Map();

  chronological.forEach(r => {
    if (!r || !r.timestamp_utc) return;
    const dt = new Date(r.timestamp_utc);
    if (Number.isNaN(dt.getTime())) return;
    const yr = dt.getFullYear();
    const mo = String(dt.getMonth() + 1).padStart(2, '0');
    const dy = String(dt.getDate()).padStart(2, '0');
    let key = `${dy}/${mo}/${yr}`;
    if (safePeriod === 'month') key = `${mo}/${yr}`;
    else if (safePeriod === 'quarter') key = `Q${Math.floor(dt.getMonth() / 3) + 1}/${yr}`;
    else if (safePeriod === 'year') key = `${yr}`;

    const vals = r.values || {};
    const rain24 = vals.rainfall_last_24hrs ? Number(vals.rainfall_last_24hrs.value) : null;
    const rainTotal = vals.rainfall_total ? Number(vals.rainfall_total.value) : null;
    const rainInst = vals.rainfall ? Number(vals.rainfall.value) : null;

    if (!buckets.has(key)) {
      buckets.set(key, { rain24: null, rainTotal: null, rainInstSum: 0, hasInst: false });
    }
    const b = buckets.get(key);
    if (rain24 !== null && Number.isFinite(rain24)) {
      b.rain24 = b.rain24 === null ? rain24 : Math.max(b.rain24, rain24);
    }
    if (rainTotal !== null && Number.isFinite(rainTotal)) {
      b.rainTotal = b.rainTotal === null ? rainTotal : Math.max(b.rainTotal, rainTotal);
    }
    if (rainInst !== null && Number.isFinite(rainInst)) {
      b.rainInstSum += rainInst;
      b.hasInst = true;
    }
  });

  const labels = Array.from(buckets.keys());
  const values = labels.map(k => {
    const b = buckets.get(k);
    if (b.rain24 !== null) return Math.round(b.rain24 * 100) / 100;
    if (b.hasInst) return Math.round(b.rainInstSum * 100) / 100;
    if (b.rainTotal !== null) return Math.round(b.rainTotal * 100) / 100;
    return 0;
  });

  return { period: safePeriod, labels, values };
}

export function buildTelemetryChartDatasets(timelineRows, readings, rainfallPeriod = 'day') {
  const safeRows = Array.isArray(timelineRows) ? timelineRows : [];
  const chronological = safeRows.slice(0, 24).slice().reverse();
  const labels = chronological.map(r => {
    if (!r.timestamp_utc) return '--';
    const dt = new Date(r.timestamp_utc);
    if (Number.isNaN(dt.getTime())) return String(r.timestamp_utc);
    const hh = String(dt.getHours()).padStart(2, '0');
    const mm = String(dt.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  });

  const pickSeries = (keys) => chronological.map(r => {
    for (const k of keys) {
      if (r.values && r.values[k] && r.values[k].value !== undefined && r.values[k].value !== null) {
        const num = Number(r.values[k].value);
        if (Number.isFinite(num)) return num;
      }
    }
    return null;
  });

  const fieldCounts = new Map();
  (Array.isArray(readings) ? readings : []).forEach(r => {
    if (!r || typeof r !== 'object') return;
    const lbl = localizeMetricLabel(r.metric_key, r.label);
    fieldCounts.set(lbl, (fieldCounts.get(lbl) || 0) + 1);
  });

  const sectorCounts = new Array(8).fill(0);
  chronological.forEach(r => {
    const dirEntry = r.values && r.values.wind_direction;
    if (!dirEntry) return;
    const deg = Number(dirEntry.value);
    if (!Number.isFinite(deg)) return;
    const normDeg = ((deg % 360) + 360) % 360;
    const idx = Math.round(normDeg / 45) % 8;
    sectorCounts[idx] += 1;
  });

  return {
    labels,
    pressureHumidity: {
      pressure: pickSeries(['atmos_pressure', 'msl_pressure', 'pressure']),
      humidity: pickSeries(['humidity'])
    },
    tempColumnLine: {
      temperature: pickSeries(['temperature']),
      secondary: pickSeries(['dew_point', 'delta_t'])
    },
    fieldsPie: {
      labels: Array.from(fieldCounts.keys()),
      counts: Array.from(fieldCounts.values()),
      colors: Array.from(fieldCounts.keys()).map((_, i) => IOT_PIE_PALETTE[i % IOT_PIE_PALETTE.length])
    },
    windRadar: {
      labels: COMPASS_SECTORS_8,
      counts: sectorCounts
    },
    windSpeedColumn: {
      windSpeed: pickSeries(['wind_speed']),
      windGust: pickSeries(['wind_gust'])
    },
    rainfallColumn: aggregateRainfallByPeriod(safeRows, rainfallPeriod)
  };
}

export function stopIoTAutoRefresh() {
  if (_iotRefreshTimer) {
    clearTimeout(_iotRefreshTimer);
    _iotRefreshTimer = null;
  }
  if (window.PBIotIframe) window.PBIotIframe.resetIframeElement();
  _iotFetchSeq += 1;
  _activeIotFarmId = null;
  _lastIotFetchAt = 0;
  _inFlightFetch = null;
}
window.stopIoTAutoRefresh = stopIoTAutoRefresh;

function _scheduleNextAutoRefresh(farmId, intervalSec) {
  if (_iotRefreshTimer) {
    clearTimeout(_iotRefreshTimer);
    _iotRefreshTimer = null;
  }
  if (!farmId || String(_activeIotFarmId) !== String(farmId)) return;
  const parsed = Number(intervalSec);
  const clampedSec = Number.isFinite(parsed) ? Math.min(300, Math.max(30, parsed)) : 60;
  _iotRefreshTimer = setTimeout(() => {
    _iotRefreshTimer = null;
    if (String(_activeIotFarmId) !== String(farmId) || String(getActiveFarmId()) !== String(farmId)) return;
    const detailView = document.getElementById('farm-detail-view');
    if (detailView && detailView.style.display === 'none') return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      _scheduleNextAutoRefresh(farmId, clampedSec);
      return;
    }
    renderIoTDemoData(farmId, true);
  }, clampedSec * 1000);
}

function _triggerIframeRuntimeFallback(pageUrl, reasonCode) {
  _iframeRuntimeBlocked = true;
  _iframeRuntimeBlockReason = reasonCode || 'FRAME_LOAD_ERROR';
  _iframeBlockedPageUrl = pageUrl ? String(pageUrl).trim() : null;
  _activeViewMode = 'telemetry';
  if (window.PBIotIframe) {
    window.PBIotIframe.resetIframeElement();
    const pagePanel = document.getElementById('iot-api-page-panel');
    const telemetryPanel = document.getElementById('iot-telemetry-panel');
    const btnPage = document.getElementById('iot-mode-btn-page');
    const btnTelemetry = document.getElementById('iot-mode-btn-telemetry');
    if (pagePanel) pagePanel.style.display = 'none';
    if (telemetryPanel) telemetryPanel.style.display = 'block';
    if (btnPage) {
      btnPage.classList.remove('active');
      btnPage.disabled = true;
      btnPage.style.display = 'none';
    }
    if (btnTelemetry) btnTelemetry.classList.add('active');
    window.PBIotIframe.renderFallbackNotice(pageUrl, _iframeRuntimeBlockReason, isSafeHttpUrl);
  }
  if (window.PBIotLucian) {
    window.PBIotLucian.pushConnectionAlert({
      id: 'iframe-runtime-fallback',
      type: 'warn',
      title: 'Không thể nhúng trang thiết bị trực tiếp',
      message: 'Hệ thống đã tự động chuyển sang chế độ dữ liệu cảm biến.',
      details: _iframeRuntimeBlockReason
    });
  }
}

function _applyApiPageAndMode(res) {
  const iframeUi = window.PBIotIframe;
  if (!iframeUi) return;
  iframeUi.bindViewSwitcherHandlers((nextMode) => {
    _activeViewMode = nextMode;
    if (_currentFarmIoTData && _currentFarmIoTData.status === 'CONNECTED' && _currentFarmIoTData.device_connected) {
      _applyApiPageAndMode(_currentFarmIoTData);
    }
  });
  const apiPage = res.api_page || {};
  const safePageUrl = isSafeHttpUrl(apiPage.page_url) ? apiPage.page_url.trim() : null;
  const renderMode = String(apiPage.render_mode || 'TELEMETRY_JSON').toUpperCase();
  const serverBlocked = Boolean(apiPage.iframe_blocked);

  if (_iframeRuntimeBlocked && safePageUrl && _iframeBlockedPageUrl && safePageUrl !== _iframeBlockedPageUrl) {
    _iframeRuntimeBlocked = false;
    _iframeRuntimeBlockReason = null;
    _iframeBlockedPageUrl = null;
    _activeViewMode = 'page';
  }

  const canUseIframe = Boolean(apiPage.attached && safePageUrl && renderMode === 'IFRAME' && !serverBlocked && !_iframeRuntimeBlocked);
  const isFallbackMode = renderMode === 'TELEMETRY_FALLBACK' || serverBlocked || (_iframeRuntimeBlocked && apiPage.attached);
  if (canUseIframe && _activeViewMode !== 'telemetry') _activeViewMode = 'page';

  iframeUi.applyIframeModeView({
    safePageUrl,
    canUseIframe,
    activeViewMode: _activeViewMode,
    isFallbackMode,
    reasonCode: apiPage.block_reason || _iframeRuntimeBlockReason || 'IFRAME_BLOCKED',
    onRuntimeFallback: _triggerIframeRuntimeFallback
  });
}

export function selectSoilDepth(depth) {
  const cleanDepth = String(depth || '').replace(/^depth_/i, '').trim();
  if (cleanDepth) _selectedSoilDepth = cleanDepth;
  const soil = _currentFarmIoTData && _currentFarmIoTData.soil_data && typeof _currentFarmIoTData.soil_data === 'object'
    ? _currentFarmIoTData.soil_data
    : null;
  const readings = _currentFarmIoTData && Array.isArray(_currentFarmIoTData.normalized_readings)
    ? _currentFarmIoTData.normalized_readings
    : [];
  if (window.PBIotEnvCards) {
    const activeSuffix = window.PBIotEnvCards.applySoilDepthSelection(soil, readings, _selectedSoilDepth);
    if (activeSuffix) _selectedSoilDepth = activeSuffix;
  }
}
window.selectSoilDepth = selectSoilDepth;

function _bindAndRenderTimelineCharts(filteredRows, readings, columns, chartConfig) {
  if (window.PBIotChartsAnalytics) {
    window.PBIotChartsAnalytics.renderAnalyticsCharts({
      timelineRows: filteredRows,
      rawRows: _iotTimelineState.rawRows,
      readings,
      columns: columns || _iotTimelineState.columns,
      chartConfig: chartConfig || _iotTimelineState.chartConfig,
      rainfallPeriod: _iotRainfallPeriod,
      buildMultiDepthSoilCharts,
      buildTelemetryChartDatasets,
      aggregateRainfallByPeriod,
      onBindControls: () => {
        if (!window.PBIotPivot) return;
        window.PBIotPivot.bindTimelineControls({
          onRainfallPeriod: (nextPeriod) => {
            _iotRainfallPeriod = nextPeriod;
            if (window.PBIotChartsCore) {
              window.PBIotChartsCore.renderRainfallColumnChart(_iotTimelineState.rawRows, _iotRainfallPeriod, aggregateRainfallByPeriod);
            }
          },
          onGlobalPeriod: (nextPeriod) => {
            _iotGlobalPeriod = nextPeriod;
            _applyTimelineFilterAndRender();
          },
          onSortChange: (nextSort) => {
            _iotSortOrder = nextSort;
            _applyTimelineFilterAndRender();
          },
          onToggleKpi: () => {
            _iotKpiExpanded = !_iotKpiExpanded;
            if (window.PBIotKpi) window.PBIotKpi.syncKpiExpandState(_iotKpiExpanded);
          }
        });
      }
    });
  }
}

function _applyTimelineFilterAndRender() {
  const filtered = filterAndAggregateTimeline(_iotTimelineState.rawRows, _iotGlobalPeriod, _iotSortOrder);
  _iotTimelineState.rows = filtered;
  _bindAndRenderTimelineCharts(filtered, _iotTimelineState.readings, _iotTimelineState.columns, _iotTimelineState.chartConfig);
  if (window.PBIotPivot) {
    window.PBIotPivot.renderPivotTablePage(_iotTimelineState, 1, paginateTimelineRows);
  }
}

function _renderTelemetryCards(res) {
  const readings = Array.isArray(res.normalized_readings) ? res.normalized_readings : [];
  let hasSoil = false;
  let hasWater = false;
  if (window.PBIotEnvCards) {
    const envRes = window.PBIotEnvCards.renderSoilAndWaterCards(res, _selectedSoilDepth, selectSoilDepth);
    hasSoil = envRes.hasSoil;
    hasWater = envRes.hasWater;
    _selectedSoilDepth = envRes.selectedDepth;
  }

  const normSection = document.getElementById('iot-normalized-section');
  const normCount = document.getElementById('iot-normalized-count');
  const normCardsGrid = document.getElementById('iot-normalized-cards-grid');
  const extraKpiGrid = document.getElementById('iot-extra-kpi-grid');
  const toggleRow = document.getElementById('iot-kpi-toggle-row');

  let latestList = [];
  if (readings.length > 0) {
    if (normSection) normSection.style.display = 'block';
    const grouped = groupReadingsByTimestamp(readings);
    const filteredRows = filterAndAggregateTimeline(grouped.rows, _iotGlobalPeriod, _iotSortOrder);
    const modChartCfg = Array.isArray(res.chart_config) ? res.chart_config : [];
    const cfgByMetric = new Map();
    modChartCfg.forEach(c => {
      if (c && c.metric_key) cfgByMetric.set(String(c.metric_key).trim(), c);
    });
    const tableColumns = grouped.columns
      .filter(col => {
        const cfg = cfgByMetric.get(String(col.metric_key || '').trim());
        return !cfg || cfg.show_in_table !== false;
      })
      .map(col => {
        const cfg = cfgByMetric.get(String(col.metric_key || '').trim());
        if (cfg && cfg.label_vi && String(cfg.label_vi).trim()) {
          const depthSuffix = col.depth_cm ? ` (${col.depth_cm}cm)` : '';
          return { ...col, label: `${String(cfg.label_vi).trim()}${depthSuffix}` };
        }
        return col;
      });
    _iotTimelineState = {
      columns: grouped.columns,
      tableColumns,
      rawRows: grouped.rows,
      rows: filteredRows,
      page: 1,
      pageSize: 10,
      readings,
      chartConfig: modChartCfg
    };
    if (normCount) {
      const uidCount = Array.isArray(res.uid_bindings) ? res.uid_bindings.length : 0;
      const uidPart = uidCount > 0 ? ` · ${uidCount} UID` : '';
      normCount.textContent = `${tableColumns.length} trường · ${grouped.rows.length} mốc thời gian${uidPart}`;
    }
    if (window.PBIotKpi) {
      latestList = window.PBIotKpi.extractLatestByMetric(readings, cfgByMetric);
      const { primary, extra } = partitionKpiCards(latestList);
      window.PBIotKpi.renderKpiBucket(normCardsGrid, primary, getMetricVisualMeta, localizeMetricLabel);
      window.PBIotKpi.renderKpiBucket(extraKpiGrid, extra, getMetricVisualMeta, localizeMetricLabel);
      if (toggleRow) toggleRow.style.display = extra.length > 0 ? 'flex' : 'none';
      window.PBIotKpi.syncKpiExpandState(_iotKpiExpanded);
    }
    _bindAndRenderTimelineCharts(filteredRows, readings, grouped.columns, modChartCfg);
    if (window.PBIotPivot) {
      window.PBIotPivot.renderPivotTablePage(_iotTimelineState, 1, paginateTimelineRows);
    }
  } else {
    _iotTimelineState = { columns: [], rawRows: [], rows: [], page: 1, pageSize: 10, readings: [], chartConfig: [] };
    if (window.PBIotKpi) {
      window.PBIotKpi.clearKpiGrid(normCardsGrid);
      window.PBIotKpi.clearKpiGrid(extraKpiGrid);
    }
    if (toggleRow) toggleRow.style.display = 'none';
    _bindAndRenderTimelineCharts([], [], [], []);
    if (window.PBIotPivot) window.PBIotPivot.renderPivotTablePage(_iotTimelineState, 1, paginateTimelineRows);
    if (normSection) normSection.style.display = 'none';
    if (normCount) normCount.textContent = '0 chỉ số';
  }

  if (window.PBIotLucian) window.PBIotLucian.syncTelemetryAlerts(res, latestList);

  const emptyNote = document.getElementById('iot-telemetry-empty-note');
  if (emptyNote) {
    emptyNote.style.display = (hasSoil || hasWater || readings.length > 0) ? 'none' : 'block';
  }
}

function _applyIoTDemoDataToUI(res) {
  const emptyStateEl = document.getElementById('iot-unassigned-empty-state');
  const connectedEl = document.getElementById('iot-connected-container');
  const forecast = Array.isArray(res && res.weather_forecast) ? res.weather_forecast : [];
  const iframeUi = window.PBIotIframe;

  if (!res || !res.device_connected || res.status === 'NO_DEVICE_CONNECTED') {
    if (iframeUi) iframeUi.setStatusBadge('iot-status-unassigned', 'Chưa gắn thiết bị IoT');
    if (emptyStateEl) emptyStateEl.style.display = 'block';
    if (connectedEl) connectedEl.style.display = 'none';
    if (iframeUi) iframeUi.resetIframeElement();
    ['iot-api-page-panel', 'iot-telemetry-panel', 'iot-iframe-fallback-notice', 'iot-view-switcher-bar'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.style.display = 'none';
    });
    if (forecast.length > 0 && window.PBIotWeatherForecast) {
      window.PBIotWeatherForecast.renderForecastGrid(forecast, _userSelectedHourlyDayMode, selectUserHourlyForecastDay);
    }
    if (window.lucide) {
      try { lucide.createIcons(); } catch (_) {}
    }
    return;
  }

  if (iframeUi) iframeUi.setStatusBadge('iot-status-connected', 'Đã kết nối thiết bị IoT');
  if (emptyStateEl) emptyStateEl.style.display = 'none';
  if (connectedEl) connectedEl.style.display = 'block';

  if (window.PBIotDeviceMeta) window.PBIotDeviceMeta.renderDeviceMetaBar(res, isSafeLogoUrl);
  _renderTelemetryCards(res);
  _applyApiPageAndMode(res);

  if (forecast.length > 0 && window.PBIotWeatherForecast) {
    window.PBIotWeatherForecast.renderForecastGrid(forecast, _userSelectedHourlyDayMode, selectUserHourlyForecastDay);
  }
  if (window.lucide) {
    try { lucide.createIcons(); } catch (_) {}
  }
}

export async function refreshIoTDemoData() {
  const farmId = getActiveFarmId();
  if (!farmId) return;
  const refreshBtn = document.getElementById('btn-refresh-iot-data');
  const retryBtn = document.getElementById('btn-retry-iot-fetch');
  if (refreshBtn) refreshBtn.disabled = true;
  if (retryBtn) retryBtn.disabled = true;
  try {
    const res = await renderIoTDemoData(farmId, true);
    if (res && res.success && window.toast) {
      window.toast('Đã làm mới dữ liệu IoT thành công!', 'success');
    }
  } catch (err) {
    console.warn('Lỗi làm mới dữ liệu IoT:', err);
  } finally {
    if (refreshBtn) refreshBtn.disabled = false;
    if (retryBtn) retryBtn.disabled = false;
  }
}
window.refreshIoTDemoData = refreshIoTDemoData;

export async function fetchLiveOpenMeteoForecast(lat, lng, opts = {}) {
  try {
    if (window.PBIotLucian) window.PBIotLucian.setWeatherLoading(true);
    const isStaleFn = opts && typeof opts.isStale === 'function' ? opts.isStale : null;
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,rain,weather_code,surface_pressure,wind_speed_10m,wind_direction_10m,wind_gusts_10m,uv_index&hourly=temperature_2m,relative_humidity_2m,dew_point_2m,apparent_temperature,precipitation_probability,precipitation,weather_code,surface_pressure,et0_fao_evapotranspiration,soil_temperature_0cm,soil_temperature_18cm,soil_moisture_0_to_1cm,soil_moisture_1_to_3cm,wind_speed_10m,wind_gusts_10m,uv_index,direct_normal_irradiance&daily=weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,precipitation_sum,rain_sum,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,uv_index_max,et0_fao_evapotranspiration,shortwave_radiation_sum&forecast_days=7&timezone=auto`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 7000);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timeoutId);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (isStaleFn && isStaleFn()) return null;
    _userCachedForecastData = data;

    const forecastList = window.PBIotWeatherCfg ? window.PBIotWeatherCfg.buildForecastListFromOpenMeteo(data) : null;
    if (!forecastList) return null;

    if (isStaleFn && isStaleFn()) return null;
    renderUser24HourHourlySection(data.hourly, data.daily, _userSelectedHourlyDayMode);
    return forecastList;
  } catch (err) {
    console.warn('[IoTWeather] Could not fetch live Open-Meteo forecast:', err);
    return null;
  } finally {
    if (window.PBIotLucian) window.PBIotLucian.setWeatherLoading(false);
  }
}
window.fetchLiveOpenMeteoForecast = fetchLiveOpenMeteoForecast;

export function renderUser24HourHourlySection(hourlyData, dailyData, selectedMode = 'live24') {
  _userSelectedHourlyDayMode = selectedMode;
  if (window.PBIotWeatherHourly) {
    window.PBIotWeatherHourly.render24HourHourlySection(hourlyData, dailyData, selectedMode, selectUserHourlyForecastDay);
  }
}
window.renderUser24HourHourlySection = renderUser24HourHourlySection;

export function selectUserHourlyForecastDay(dayMode) {
  _userSelectedHourlyDayMode = dayMode;
  if (_userCachedForecastData && _userCachedForecastData.hourly && _userCachedForecastData.daily) {
    renderUser24HourHourlySection(_userCachedForecastData.hourly, _userCachedForecastData.daily, dayMode);
  }
}
window.selectUserHourlyForecastDay = selectUserHourlyForecastDay;

function _loadFarmWeatherForecast(farmId, seq, forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && String(_lastForecastFarmId) === String(farmId) && (now - _lastForecastAt) < 300000) return;
  const farmObj = (getFarmsCache() && getFarmsCache().length) ? getFarmsCache().find(f => String(f.id) === String(farmId)) : null;
  let lat = null;
  let lng = null;
  if (farmObj) {
    if (farmObj.latitude && farmObj.longitude && !isNaN(parseFloat(farmObj.latitude)) && !isNaN(parseFloat(farmObj.longitude))) {
      lat = parseFloat(farmObj.latitude);
      lng = parseFloat(farmObj.longitude);
    } else if (farmObj.polygon_coordinates) {
      const validPts = sanitizeCoordinates(farmObj.polygon_coordinates);
      if (validPts.length > 0) {
        let sumLat = 0;
        let sumLng = 0;
        validPts.forEach(pt => { sumLng += pt[0]; sumLat += pt[1]; });
        lat = sumLat / validPts.length;
        lng = sumLng / validPts.length;
      }
    }
  }
  if (!lat || !lng || isNaN(lat) || isNaN(lng)) {
    lat = null;
    lng = null;
  }

  const badge = document.getElementById('iot-weather-source-badge');
  if (lat && lng) {
    const isStale = () => seq !== _iotFetchSeq || String(_activeIotFarmId) !== String(farmId);
    fetchLiveOpenMeteoForecast(lat, lng, { isStale }).then(liveForecast => {
      if (isStale()) return;
      if (liveForecast && liveForecast.length > 0) {
        _lastForecastFarmId = farmId;
        _lastForecastAt = Date.now();
        if (window.PBIotWeatherForecast) {
          window.PBIotWeatherForecast.renderForecastGrid(liveForecast, _userSelectedHourlyDayMode, selectUserHourlyForecastDay);
        }
        if (badge) {
          badge.innerHTML = `<i data-lucide="satellite" class="lucide-xs" style="color:#059669;"></i> Realtime (${lat.toFixed(2)}°, ${lng.toFixed(2)}°)`;
        }
        if (window.lucide) {
          try { lucide.createIcons(); } catch (_) {}
        }
      }
    });
  } else if (badge) {
    badge.innerHTML = '<i data-lucide="map-pin-off" class="lucide-xs" style="color:#f59e0b;"></i> GPS: null (Chưa thiết lập tọa độ)';
  }
}

export async function renderIoTDemoData(farmId, forceRefresh = false) {
  if (!farmId) return null;
  if (!forceRefresh && _inFlightFetch && String(_inFlightFetch.farmId) === String(farmId)) {
    return _inFlightFetch.promise;
  }

  if (!forceRefresh && _currentFarmIoTData && String(_lastIotFarmId) === String(farmId) && (Date.now() - _lastIotFetchAt) < 2000) {
    _activeIotFarmId = farmId;
    _applyIoTDemoDataToUI(_currentFarmIoTData);
    if (_currentFarmIoTData.status === 'CONNECTED' && _currentFarmIoTData.device_connected) {
      const intervalSec = (_currentFarmIoTData.api_page && _currentFarmIoTData.api_page.poll_interval_sec) || _currentFarmIoTData.poll_interval_sec || 60;
      _scheduleNextAutoRefresh(farmId, intervalSec);
    }
    return _currentFarmIoTData;
  }

  if (_iotRefreshTimer) {
    clearTimeout(_iotRefreshTimer);
    _iotRefreshTimer = null;
  }

  const iframeUi = window.PBIotIframe;
  if (String(_activeIotFarmId) !== String(farmId)) {
    _iframeRuntimeBlocked = false;
    _iframeRuntimeBlockReason = null;
    _iframeBlockedPageUrl = null;
    _activeViewMode = 'page';
    _currentFarmIoTData = null;
    _selectedSoilDepth = null;
    if (iframeUi) {
      iframeUi.resetIframeElement();
      iframeUi.hideIoTContentContainers();
    }
  } else if (forceRefresh) {
    if (_iframeRuntimeBlocked) _activeViewMode = 'page';
    _iframeRuntimeBlocked = false;
    _iframeRuntimeBlockReason = null;
    _iframeBlockedPageUrl = null;
  }

  _activeIotFarmId = farmId;
  const seq = ++_iotFetchSeq;

  if (iframeUi) iframeUi.setStatusBadge('iot-status-loading', 'Đang kiểm tra kết nối...');
  const errBanner = document.getElementById('iot-fetch-error-banner');
  if (errBanner) errBanner.style.display = 'none';
  if (window.PBIotLucian) {
    window.PBIotLucian.clearConnectionAlerts();
    if (!_currentFarmIoTData || forceRefresh) window.PBIotLucian.setTelemetryLoading(true);
  }

  _loadFarmWeatherForecast(farmId, seq, forceRefresh);

  const runPromise = (async () => {
    try {
      const endpoint = forceRefresh ? `/farms/${farmId}/iot-data/refresh` : `/farms/${farmId}/iot-data`;
      const method = forceRefresh ? 'POST' : 'GET';
      const res = await api(endpoint, { method });

      if (seq !== _iotFetchSeq || String(_activeIotFarmId) !== String(farmId)) return null;

      if (res && res.success) {
        _currentFarmIoTData = res;
        _lastIotFarmId = farmId;
        _lastIotFetchAt = Date.now();
        _applyIoTDemoDataToUI(res);
        if (res.status === 'CONNECTED' && res.device_connected) {
          const intervalSec = (res.api_page && res.api_page.poll_interval_sec) || res.poll_interval_sec || 60;
          _scheduleNextAutoRefresh(farmId, intervalSec);
        }
        return res;
      }

      if (iframeUi) iframeUi.setStatusBadge('iot-status-error', 'Lỗi phản hồi IoT');
      if (!_currentFarmIoTData && iframeUi) {
        iframeUi.resetIframeElement();
        iframeUi.hideIoTContentContainers();
      }
      const errMsg = (res && res.error) ? String(res.error) : 'Không thể tải dữ liệu thiết bị IoT.';
      const errTextEl = document.getElementById('iot-fetch-error-text');
      if (errTextEl) errTextEl.textContent = errMsg;
      if (errBanner) errBanner.style.display = 'flex';
      if (window.PBIotLucian) {
        window.PBIotLucian.pushConnectionAlert({
          id: 'iot-api-fail',
          type: 'danger',
          title: 'Lỗi phản hồi máy chủ IoT',
          message: errMsg
        });
      }
      return res;
    } catch (err) {
      if (seq !== _iotFetchSeq || String(_activeIotFarmId) !== String(farmId)) return null;
      if (iframeUi) iframeUi.setStatusBadge('iot-status-error', 'Lỗi kết nối IoT');
      if (!_currentFarmIoTData && iframeUi) {
        iframeUi.resetIframeElement();
        iframeUi.hideIoTContentContainers();
      }
      const errMsg = (err && err.message) ? String(err.message) : 'Không thể tải dữ liệu thiết bị IoT.';
      const errTextEl = document.getElementById('iot-fetch-error-text');
      if (errTextEl) errTextEl.textContent = errMsg;
      if (errBanner) errBanner.style.display = 'flex';
      if (window.PBIotLucian) {
        window.PBIotLucian.pushConnectionAlert({
          id: 'iot-net-fail',
          type: 'danger',
          title: 'Mất kết nối dữ liệu IoT',
          message: errMsg
        });
      }
      console.warn('Lỗi tải dữ liệu IoT từ Database:', err);
      return null;
    } finally {
      if (window.PBIotLucian) window.PBIotLucian.setTelemetryLoading(false);
      if (_inFlightFetch && _inFlightFetch.seq === seq) _inFlightFetch = null;
    }
  })();

  _inFlightFetch = { farmId, seq, promise: runPromise };
  return runPromise;
}
window.renderIoTDemoData = renderIoTDemoData;
