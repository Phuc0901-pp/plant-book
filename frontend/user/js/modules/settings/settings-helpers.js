(function (root) {
  var SUB_ROLE_META = {
    farm_owner: { label: 'Chủ Trang Trại (Owner)', icon: 'crown', bg: '#ecfdf5', border: '#6ee7b7', color: '#065f46' },
    manager: { label: 'Quản Đốc / Kỹ Sư (manager)', icon: 'user-check', bg: '#f0fdf4', border: '#86efac', color: '#166534' },
    care_worker: { label: 'Nhân Công Chăm Sóc (care_worker)', icon: 'eye-off', bg: '#fffbeb', border: '#fcd34d', color: '#b45309' },
    auditor_readonly: { label: 'Kiểm Định Viên VietGAP (auditor_readonly)', icon: 'shield', bg: '#eff6ff', border: '#93c5fd', color: '#1e40af' }
  };

  var CATEGORY_STYLES = {
    danger: { bg: '#fef2f2', border: '#fecaca', badgeBg: '#fee2e2', badgeText: '#dc2626', icon: 'alert-triangle', label: 'Cảnh báo' },
    warning: { bg: '#fff7ed', border: '#fed7aa', badgeBg: '#ffedd5', badgeText: '#d97706', icon: 'megaphone', label: 'Khuyến cáo' },
    info: { bg: '#f0fdf4', border: '#bbf7d0', badgeBg: '#dcfce7', badgeText: '#16a34a', icon: 'info', label: 'Thông báo' }
  };

  var QUICK_THRESHOLD_TEMPLATES = {
    soil_dry: {
      title: 'Cảnh báo Độ ẩm đất tầng 10cm xuống thấp',
      category_type: 'danger',
      alert_level: 'danger',
      metric_key: 'soil_moisture_10cm',
      operator: '<',
      threshold_value: 50,
      action_type: 'Tưới nước',
      action_recommendation: 'Độ ẩm đất tầng 10cm dưới 50%. Khuyến nghị tưới bổ sung đến khi độ ẩm đạt >= 50%.',
      frequency: 'hourly',
      match_type: 'AND',
      conditions_json: [{ device_source: 'soil', is_custom: false, metric_key: 'soil_moisture_10cm', metric_name: 'Độ ẩm đất tầng 10cm', operator: '<', threshold_value: 50, unit: '%' }]
    },
    air_humid: {
      title: 'Khuyến cáo phòng nấm bệnh khi độ ẩm không khí cao',
      category_type: 'warning',
      alert_level: 'warning',
      metric_key: 'air_humidity',
      operator: '>=',
      threshold_value: 80,
      action_type: 'Phun thuốc',
      action_recommendation: 'Độ ẩm không khí >= 80%. Kiểm tra vườn và phun phòng nấm theo hướng dẫn VietGAP.',
      frequency: 'once_per_day',
      match_type: 'AND',
      conditions_json: [{ device_source: 'air', is_custom: false, metric_key: 'air_humidity', metric_name: 'Độ ẩm không khí', operator: '>=', threshold_value: 80, unit: '%' }]
    },
    heat_stress: {
      title: 'Cảnh báo Sốc nhiệt cao >= 38°C',
      category_type: 'danger',
      alert_level: 'danger',
      metric_key: 'air_temp',
      operator: '>=',
      threshold_value: 38,
      action_type: 'Tưới nước',
      action_recommendation: 'Nhiệt độ không khí vượt 38°C. Tăng cường che mát và tưới giữ ẩm gốc kịp thời.',
      frequency: 'hourly',
      match_type: 'AND',
      conditions_json: [{ device_source: 'air', is_custom: false, metric_key: 'air_temp', metric_name: 'Nhiệt độ không khí', operator: '>=', threshold_value: 38, unit: '°C' }]
    }
  };

  function isSubAccountUser(user) {
    if (!user || user.role === 'admin') return false;
    return user.parent_user_id != null || Boolean(user.sub_role && user.sub_role !== 'farm_owner');
  }

  function setVal(id, val) {
    var el = document.getElementById(id);
    if (el) el.value = val;
  }

  function getVal(id) {
    var el = document.getElementById(id);
    return el ? el.value.trim() : '';
  }

  function escHtml(v, escFn) {
    if (typeof escFn === 'function') return escFn(v);
    if (v === null || v === undefined) return '';
    return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
  }

  function notify(deps, msg, type) {
    if (deps && typeof deps.toast === 'function') return deps.toast(msg, type);
    if (typeof root.toast === 'function') return root.toast(msg, type);
    if (typeof root.__lucianToast === 'function') return root.__lucianToast(msg, type);
  }

  function refreshIcons(scope) {
    if (scope && root.lucide && typeof root.lucide.createIcons === 'function') {
      try { root.lucide.createIcons({ attrs: {}, nameAttr: 'data-lucide', root: scope }); return; } catch (_) {}
    }
    if (typeof root.refreshIcons === 'function') root.refreshIcons();
    else if (root.lucide && typeof root.lucide.createIcons === 'function') root.lucide.createIcons();
  }

  function initTooltips(scope) {
    if (root.LucianTooltip076 && typeof root.LucianTooltip076.init === 'function') {
      root.LucianTooltip076.init(scope || document);
    }
  }

  function syncTabs(scope) {
    if (root.LucianTabs039) {
      if (typeof root.LucianTabs039.init === 'function') root.LucianTabs039.init(scope || document);
      if (typeof root.LucianTabs039.syncAll === 'function') root.LucianTabs039.syncAll();
    }
  }

  root.PBSettingsHelpers = {
    SUB_ROLE_META: SUB_ROLE_META,
    CATEGORY_STYLES: CATEGORY_STYLES,
    QUICK_THRESHOLD_TEMPLATES: QUICK_THRESHOLD_TEMPLATES,
    isSubAccountUser: isSubAccountUser,
    setVal: setVal,
    getVal: getVal,
    escHtml: escHtml,
    notify: notify,
    refreshIcons: refreshIcons,
    initTooltips: initTooltips,
    syncTabs: syncTabs
  };
})(typeof window !== 'undefined' ? window : globalThis);
