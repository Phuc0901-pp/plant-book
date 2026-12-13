(function (root) {
  const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

  const PRESET_META = {
    axistech: {
      label: 'Axistech / AxisStream',
      suggestedMethod: 'GET',
      placeholder: 'https://api.axistech.com.au/...',
      hint: 'Hỗ trợ Axistech Cloud (recentData / soilprobe / waterflow / waterlevel).'
    },
    xiaoma: {
      label: 'Xiaoma Cloud HTTP v6',
      suggestedMethod: 'POST',
      placeholder: 'https://.../end_data/one',
      hint: 'Hỗ trợ Xiaoma HTTP v6 (end_data/one, interval_one, special_device).'
    },
    tbsgagtech: {
      label: 'TBSG AgTech Module',
      suggestedMethod: 'GET',
      placeholder: 'https://axistech.tbsgagtech.synology.me/tbsgagtech/v1/modules/devices/...',
      hint: 'Hỗ trợ trang API Page nhúng (Page trong Page) hoặc JSON dự phòng /api/tbsgagtech/...'
    },
    custom: {
      label: 'Tùy chỉnh (Custom JSON / HTML)',
      suggestedMethod: 'GET',
      placeholder: 'https://...',
      hint: 'Hỗ trợ API HTTP/HTTPS trả về HTML (nhúng Iframe) hoặc JSON chuẩn hóa.'
    }
  };

  const DEVICE_TYPE_LABELS = {
    weather_station: 'Trạm thời tiết',
    weather_forecast: 'Dự báo thời tiết theo điểm',
    soil_sensor: 'Cảm biến đất đa tầng',
    water_monitor: 'Giám sát nước & tưới',
    gateway: 'Bộ điều khiển / Gateway',
    multi_sensor: 'Tổ hợp đa cảm biến'
  };

  const ISO_GROUP_LABELS = {
    soil_multidepth: 'Đất đa tầng (ISO 19156)',
    atmosphere: 'Khí tượng / Không khí',
    water: 'Nước & Tưới tiêu',
    device_health: 'Trạng thái thiết bị / Pin',
    identity_time: 'Định danh & Thời gian (ISO 8601)',
    other: 'Chỉ số khác'
  };

  const CHART_METRIC_OPTIONS = [
    { key: 'soil_all', label: 'Tất cả cảm biến đất đa tầng (N tầng)' },
    { key: 'soil_moisture', label: 'Độ ẩm đất (%)' },
    { key: 'soil_temperature', label: 'Nhiệt độ đất (°C)' },
    { key: 'soil_ph', label: 'Độ pH đất' },
    { key: 'soil_ec', label: 'Độ dẫn điện đất (EC)' },
    { key: 'soil_salinity', label: 'Độ mặn đất (ppm)' },
    { key: 'soil_n', label: 'Đạm đất (N)' },
    { key: 'soil_p', label: 'Lân đất (P)' },
    { key: 'soil_k', label: 'Kali đất (K)' },
    { key: 'temperature', label: 'Nhiệt độ không khí (°C)' },
    { key: 'humidity', label: 'Độ ẩm không khí (%)' },
    { key: 'atmos_pressure', label: 'Áp suất khí quyển (hPa)' },
    { key: 'wind_speed', label: 'Tốc độ gió (km/h)' },
    { key: 'wind_direction', label: 'Hướng gió (Radar)' },
    { key: 'rainfall_last_24hrs', label: 'Lượng mưa (mm)' },
    { key: 'all_fields', label: 'Tỷ trọng trường dữ liệu (Pie)' }
  ];

  const CHART_TYPE_OPTIONS = [
    { value: 'auto', label: 'Tự động (ISO)' },
    { value: 'linearea', label: 'Line-Area (Đường + Vùng đa tầng)' },
    { value: 'line', label: 'Line (Đường)' },
    { value: 'column', label: 'Column (Cột)' },
    { value: 'columnline', label: 'Column-Line (Cột + Đường)' },
    { value: 'pie', label: 'Pie (Tròn)' },
    { value: 'radar', label: 'Radar (Hướng gió)' },
    { value: 'none', label: 'Không vẽ đồ thị' }
  ];

  function createState() {
    return {
      customers: [],
      modules: [],
      editingModuleId: null,
      editingHasRequestBody: false,
      clearSavedRequestBody: false,
      headerRows: [],
      chartRules: [],
      isoFields: [],
      uidBindings: [],
      uidStats: null,
      activeStudioTab: 0,
      isSubmitting: false,
      isTesting: false,
      pendingDeleteId: null,
      eventsBound: false,
      resizeBound: false
    };
  }

  function el(id) {
    return document.getElementById(id);
  }

  function escapeHtml(v) {
    if (v === null || v === undefined) return '';
    return String(v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function isSafeDisplayUrl(rawUrl) {
    const trimmed = String(rawUrl || '').trim();
    if (!trimmed || trimmed.startsWith('//') || trimmed.startsWith('/\\')) return false;
    if (trimmed.startsWith('/')) return true;
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch (_) {
      return false;
    }
  }

  function formatDateTime(d) {
    if (!d) return 'Chưa pull';
    try {
      const dt = new Date(d);
      if (Number.isNaN(dt.getTime())) return String(d);
      return dt.toLocaleString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch (_) {
      return String(d);
    }
  }

  function notify(msg, type) {
    if (typeof root.toast === 'function') {
      root.toast(msg, type || 'success');
    }
  }

  function refreshLucideIcons() {
    if (typeof root.refreshIcons === 'function') {
      root.refreshIcons();
    }
  }

  root.PBAdminIotConfig = {
    DANGEROUS_KEYS,
    PRESET_META,
    DEVICE_TYPE_LABELS,
    ISO_GROUP_LABELS,
    CHART_METRIC_OPTIONS,
    CHART_TYPE_OPTIONS,
    createState,
    el,
    escapeHtml,
    isSafeDisplayUrl,
    formatDateTime,
    notify,
    refreshLucideIcons
  };
})(typeof window !== 'undefined' ? window : globalThis);
