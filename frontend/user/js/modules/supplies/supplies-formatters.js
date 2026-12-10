(function (root) {
  function formatVND(amount, isRedacted) {
    if (isRedacted) return 'Đã bảo mật (Redacted)';
    var val = parseFloat(amount) || 0;
    return new Intl.NumberFormat('vi-VN').format(Math.round(val)) + ' VNĐ';
  }

  function getCategoryBadge(category) {
    switch (category) {
      case 'Bón phân':
        return '<span class="badge-cat-fertilizer"><i data-lucide="flask-conical" class="lucide-sm"></i> Bón phân</span>';
      case 'Tiền nước':
        return '<span class="badge-cat-water"><i data-lucide="droplet" class="lucide-sm"></i> Tiền nước</span>';
      case 'Phun thuốc':
        return '<span class="badge-cat-pesticide"><i data-lucide="shield-alert" class="lucide-sm"></i> Phun thuốc</span>';
      case 'Nhân công':
        return '<span class="badge-cat-labor"><i data-lucide="user-cog" class="lucide-sm"></i> Nhân công</span>';
      default:
        return '<span class="badge-gray">' + category + '</span>';
    }
  }

  function normalizeSupplyCategory(cat, name) {
    var text = ((cat || '') + ' ' + (name || '')).toLowerCase();
    if (/thuốc|bvtv|trừ\s*sâu|trừ\s*bệnh|trị\s*nấm|diệt|anvil|score|amistar|ridomil|tilt|antracol|mancozeb|nativo|pes|fungi|hoạt chất|phun|kháng\s*sinh|rầy|sâu/i.test(text)) {
      return 'Phun thuốc';
    }
    if (/nước|tưới|thủy lợi/i.test(text) && !/phân|thuốc/i.test(text)) return 'Tiền nước';
    if (/nhân\s*công|tiền\s*công|lao\s*động|công\s*nhân/i.test(text)) return 'Nhân công';
    return 'Bón phân';
  }

  function normalizePackageUnit(rawUnit) {
    if (!rawUnit) return 'kg';
    var u = rawUnit.toString().toLowerCase().trim();
    if (['chai', 'lọ', 'bình', 'ống'].indexOf(u) >= 0) return 'chai';
    if (['gói', 'bịch', 'túi'].indexOf(u) >= 0) return 'gói';
    if (['can', 'thùng'].indexOf(u) >= 0) return 'can';
    if (['lít', 'lit', 'l'].indexOf(u) >= 0) return 'lít';
    if (['ml', 'mililit', 'cc'].indexOf(u) >= 0) return 'ml';
    if (['g', 'gam', 'gram'].indexOf(u) >= 0) return 'g';
    if (['kg', 'kí', 'ký', 'bao'].indexOf(u) >= 0) return 'kg';
    if (['m3', 'm³', 'khối'].indexOf(u) >= 0) return 'm3';
    if (['ngày công', 'công'].indexOf(u) >= 0) return 'ngày công';
    return 'khác';
  }

  function formatSupplyRealtimeVi(rawVal) {
    if (!rawVal) return 'Vừa cập nhật';
    var d = new Date(rawVal);
    if (isNaN(d.getTime())) return String(rawVal);
    var p = function (n) { return String(n).padStart(2, '0'); };
    return p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds()) + ' ' +
      p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear();
  }

  function toIsoDateStr(date) {
    var d = new Date(date);
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + day;
  }

  root.PBSuppliesFmt = {
    formatVND: formatVND,
    getCategoryBadge: getCategoryBadge,
    normalizeSupplyCategory: normalizeSupplyCategory,
    normalizePackageUnit: normalizePackageUnit,
    formatSupplyRealtimeVi: formatSupplyRealtimeVi,
    toIsoDateStr: toIsoDateStr
  };
})(typeof window !== 'undefined' ? window : globalThis);
