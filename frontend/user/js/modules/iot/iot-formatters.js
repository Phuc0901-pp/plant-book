(function (root) {
  function esc(v) {
    if (typeof root.esc === 'function') return root.esc(v);
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function pickFiniteNumber() {
    for (var i = 0; i < arguments.length; i++) {
      var val = arguments[i];
      if (val === null || val === undefined || val === '') continue;
      var num = Number(val);
      if (Number.isFinite(num)) return num;
    }
    return null;
  }

  function formatMetricValue(val, unitSuffix) {
    var suffix = unitSuffix || '';
    if (val === null || val === undefined || val === '') return '--';
    var num = Number(val);
    if (Number.isFinite(num)) {
      var rounded = Math.round(num * 100) / 100;
      return suffix ? rounded + ' ' + suffix : String(rounded);
    }
    return suffix ? String(val) + ' ' + suffix : String(val);
  }

  function formatUtcTimestamp(isoStr) {
    if (!isoStr) return '';
    try {
      var d = new Date(isoStr);
      if (Number.isNaN(d.getTime())) return String(isoStr);
      return d.toLocaleString('vi-VN', {
        hour12: false,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch (_) {
      return String(isoStr);
    }
  }

  function describeBlockReason(reasonCode) {
    var code = String(reasonCode || '').trim();
    if (!code) {
      return 'Trang thiết bị không cho phép nhúng trực tiếp trong khung xem. Hệ thống đã tự động chuyển sang dữ liệu cảm biến thu thập được.';
    }
    var upper = code.toUpperCase();
    if (upper.indexOf('X_FRAME_OPTIONS') !== -1 || upper.indexOf('FRAME_ANCESTORS') !== -1 || upper === 'IFRAME_BLOCKED') {
      return 'Nhà cung cấp thiết bị chặn hiển thị nhúng (X-Frame-Options / CSP). Hệ thống đang hiển thị dữ liệu cảm biến tự động và bạn có thể mở trang gốc ở tab mới.';
    }
    if (upper.indexOf('MIXED_CONTENT') !== -1) {
      return 'Trang thiết bị sử dụng giao thức HTTP không tương thích nhúng trên kết nối bảo mật HTTPS.';
    }
    if (upper.indexOf('TIMEOUT') !== -1 || upper === 'REQUEST_TIMEOUT') {
      return 'Trang thiết bị phản hồi quá thời gian cho phép khi nhúng khung xem. Hệ thống đang hiển thị dữ liệu cảm biến gần nhất.';
    }
    if (upper.indexOf('SSRF') !== -1) {
      return 'Địa chỉ trang thiết bị không đáp ứng chính sách an toàn mạng để nhúng trực tiếp.';
    }
    if (upper.indexOf('HTTP_') === 0) {
      return 'Máy chủ thiết bị trả về mã trạng thái ' + code + '. Đang hiển thị dữ liệu cảm biến khả dụng.';
    }
    return 'Không thể nhúng trực tiếp trang thiết bị (' + code + '). Hệ thống đang hiển thị dữ liệu cảm biến tự động.';
  }

  function getSoilDepthKeys(soil) {
    if (!soil || typeof soil !== 'object') return [];
    return Object.keys(soil)
      .filter(function (k) { return /^depth_(.+)$/i.test(k) && soil[k] && typeof soil[k] === 'object'; })
      .sort(function (a, b) {
        var na = parseInt(a.replace(/\D+/g, ''), 10);
        var nb = parseInt(b.replace(/\D+/g, ''), 10);
        if (Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
        return a.localeCompare(b);
      });
  }

  function findSoilReadingUnit(readings, depthLabel, metricKey, defaultUnit) {
    var list = Array.isArray(readings) ? readings : [];
    var depthNum = parseInt(String(depthLabel || '').replace(/\D+/g, ''), 10);
    var match = list.find(function (r) {
      if (!r || r.metric_key !== metricKey) return false;
      if (Number.isFinite(depthNum) && r.depth_cm) {
        return Number(r.depth_cm) === depthNum;
      }
      return true;
    });
    return (match && match.unit) ? String(match.unit) : defaultUnit;
  }

  root.PBIotFmt = {
    esc: esc,
    pickFiniteNumber: pickFiniteNumber,
    formatMetricValue: formatMetricValue,
    formatUtcTimestamp: formatUtcTimestamp,
    describeBlockReason: describeBlockReason,
    getSoilDepthKeys: getSoilDepthKeys,
    findSoilReadingUnit: findSoilReadingUnit
  };
})(typeof window !== 'undefined' ? window : globalThis);
