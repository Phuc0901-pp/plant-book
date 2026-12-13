(function (root) {
  var LEGACY_LABOR_ALIASES = ['Nhân công', 'Cắt lá', 'Cắt tỉa', 'Cắt cành', 'Tỉa cành/lá', 'Tỉa hoa', 'Tỉa quả', 'Tỉa quả/hoa', 'Thụ phấn', 'Làm cỏ'];
  var BASE_REPORT_CATEGORIES = [
    { value: 'Kiểm toán quả', label: 'Kiểm toán quả (Đậu quả → Quả non → Quả chín)' },
    { value: 'Phun thuốc', label: 'Phun thuốc BVTV & Kiểm soát PHI' },
    { value: 'Bón phân', label: 'Bón phân & Dinh dưỡng cây trồng' },
    { value: 'Tưới nước', label: 'Tưới nước & Điều tiết ẩm độ' },
    { value: 'Nhân công', label: 'Thuê nhân công & Cắt tỉa vườn' },
    { value: 'Bệnh cây', label: 'Theo dõi bệnh cây & Dịch hại' },
    { value: 'Thu hoạch', label: 'Thu hoạch & Đối soát sản lượng' }
  ];

  function isReportFruitAuditLog(logOrType) {
    if (!logOrType) return false;
    var lt = typeof logOrType === 'string' ? logOrType : (logOrType.log_type || '');
    var norm = String(lt).trim().toLowerCase();
    if (norm === 'kiểm toán quả' || norm === 'kiểm đếm quả' || norm === 'fruit_audit' || norm === 'fruit audit' || norm.startsWith('kiểm toán quả')) {
      return true;
    }
    if (typeof logOrType === 'object' && logOrType.details && (logOrType.details.audit_stage || logOrType.details.fruit_stage) && norm !== 'thu hoạch') {
      return true;
    }
    return false;
  }

  function toReportLocalYmd(dVal) {
    if (!dVal) return '';
    var s = String(dVal).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    if (/^\d{4}-\d{2}-\d{2}T00:00:00(\.000)?Z$/i.test(s)) return s.slice(0, 10);
    var d = new Date(dVal);
    if (isNaN(d.getTime())) return s.slice(0, 10);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function matchesReportCategory(checkedCats, logOrType) {
    if (!checkedCats) return true;
    if (checkedCats.length === 0) return false;
    var logType = typeof logOrType === 'string' ? logOrType : (logOrType && logOrType.log_type ? logOrType.log_type : '');
    if (checkedCats.includes(logType)) return true;
    if (checkedCats.includes('Kiểm toán quả') && isReportFruitAuditLog(logOrType)) return true;
    if (checkedCats.includes('Nhân công') && LEGACY_LABOR_ALIASES.includes(logType)) return true;
    return false;
  }

  function trReportTerm(text) {
    if (!text) return text;
    if (typeof window !== 'undefined' && window.PlantBookI18n && typeof window.PlantBookI18n.translateDynamicTerm === 'function') {
      var lang = window.PlantBookI18n.getLanguage ? window.PlantBookI18n.getLanguage() : 'vi';
      if (lang && lang !== 'vi') {
        return window.PlantBookI18n.translateDynamicTerm(String(text), lang);
      }
    }
    return String(text);
  }

  function esc(s) {
    if (s === undefined || s === null) return '';
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function formatDate(d) {
    if (!d) return '—';
    var s = String(d);
    var iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (iso) return iso[3] + '/' + iso[2] + '/' + iso[1];
    var dateObj = new Date(d);
    return !isNaN(dateObj.getTime())
      ? dateObj.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })
      : s;
  }

  function formatTime(d) {
    if (!d) return '';
    var dateObj = new Date(d);
    if (isNaN(dateObj.getTime())) return '';
    return dateObj.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  }

  function formatReportLogTime(log) {
    if (!log) return '';
    var d = (log.details && typeof log.details === 'object') ? log.details : {};
    if (d.audit_time && /^\d{1,2}:\d{2}/.test(String(d.audit_time))) {
      return String(d.audit_time).slice(0, 5);
    }
    var raw = d.performed_at || log.created_at;
    if (raw) {
      var dt = new Date(raw);
      if (!isNaN(dt.getTime())) {
        var hh = String(dt.getHours()).padStart(2, '0');
        var mm = String(dt.getMinutes()).padStart(2, '0');
        if (hh !== '00' || mm !== '00') return hh + ':' + mm;
      }
    }
    return '';
  }

  function getReportOperatorName(log) {
    if (!log) return 'Kỹ thuật viên trang trại';
    var d = (log.details && typeof log.details === 'object') ? log.details : {};
    return log.operator_name || log.creator_name || d.operator_name || 'Kỹ thuật viên trang trại';
  }

  function computeReportTreeAge(plant) {
    if (!plant) return '—';
    if (plant.plant_age) return plant.plant_age;
    if (!plant.planting_date) return '—';
    var planted = new Date(plant.planting_date);
    if (isNaN(planted.getTime())) return '—';
    var years = (Date.now() - planted.getTime()) / (1000 * 60 * 60 * 24 * 365.25);
    if (years < 1) {
      var months = Math.max(1, Math.round(years * 12));
      return months + ' tháng tuổi';
    }
    return years.toFixed(1) + ' năm tuổi';
  }

  function getReportStandardLabel(code) {
    if (code === 'vietgap') return 'Tiêu chuẩn áp dụng: VietGAP Trồng Trọt (TCVN 11892-1:2017) · ISO 22005:2007';
    if (code === 'globalgap_gacc') return 'Tiêu chuẩn áp dụng: GlobalG.A.P. IFA v6.0 · Nghị định thư GACC · ISO 22005:2007';
    return 'Tiêu chuẩn áp dụng: VietGAP (TCVN 11892-1:2017) · GlobalG.A.P. (IFA v6.0) · ISO 22005:2007';
  }

  function getReportTargetSlug() {
    var urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('slug')) return urlParams.get('slug');
    if (urlParams.get('nfc_uid')) return urlParams.get('nfc_uid');
    if (urlParams.get('plant_id')) return urlParams.get('plant_id');
    var pathParts = window.location.pathname.split('/').filter(function (p) { return p.length > 0; });
    var reportIdx = pathParts.indexOf('report');
    if (reportIdx > 0) return decodeURIComponent(pathParts[reportIdx - 1]);
    if (pathParts.length >= 2) return decodeURIComponent(pathParts[pathParts.length - 1]);
    return '';
  }

  function filterReportLogsByConfig(logs, config) {
    var cfg = config || {};
    var checkedCats = cfg.explicitCats ? (cfg.checkedCats || []) : null;
    var fromDate = cfg.fromDate || '';
    var toDate = cfg.toDate || '';
    var filtered = (logs || []).filter(function (log) {
      var rawDt = log.log_date || log.created_at;
      var logDateStr = toReportLocalYmd(rawDt);
      var isWithinDate = (!fromDate || !logDateStr || logDateStr >= fromDate) && (!toDate || !logDateStr || logDateStr <= toDate);
      var isMatchedCat = !checkedCats || matchesReportCategory(checkedCats, log);
      return isWithinDate && isMatchedCat;
    });
    filtered.sort(function (a, b) {
      return new Date(a.log_date || a.created_at) - new Date(b.log_date || b.created_at);
    });
    return filtered;
  }

  root.PBReportHelpers = {
    LEGACY_LABOR_ALIASES: LEGACY_LABOR_ALIASES,
    BASE_REPORT_CATEGORIES: BASE_REPORT_CATEGORIES,
    isReportFruitAuditLog: isReportFruitAuditLog,
    toReportLocalYmd: toReportLocalYmd,
    matchesReportCategory: matchesReportCategory,
    trReportTerm: trReportTerm,
    esc: esc,
    formatDate: formatDate,
    formatTime: formatTime,
    formatReportLogTime: formatReportLogTime,
    getReportOperatorName: getReportOperatorName,
    computeReportTreeAge: computeReportTreeAge,
    getReportStandardLabel: getReportStandardLabel,
    getReportTargetSlug: getReportTargetSlug,
    filterReportLogsByConfig: filterReportLogsByConfig
  };
})(typeof window !== 'undefined' ? window : globalThis);
