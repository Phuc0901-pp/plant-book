(function (root) {
  var supplyCategoryConfigs = {
    'Bón phân': { bg: '#fef3c7', color: '#78350f', border: '#fde68a', icon: 'sprout', iconColor: '#92400e', label: 'Bón phân' },
    'Phun thuốc': { bg: '#f3e8ff', color: '#6b21a8', border: '#ddd6fe', icon: 'spray-can', iconColor: '#8b5cf6', label: 'Phun thuốc' },
    'Tiền nước': { bg: '#eff6ff', color: '#1d4ed8', border: '#bfdbfe', icon: 'droplets', iconColor: '#3b82f6', label: 'Tiền nước' },
    'Nhân công': { bg: '#ecfdf5', color: '#047857', border: '#a7f3d0', icon: 'user-cog', iconColor: '#10b981', label: 'Nhân công' }
  };

  function defaultEsc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function getSupplyCatConfig(catName) {
    return supplyCategoryConfigs[catName] || { bg: '#f1f5f9', color: '#334155', border: '#cbd5e1', icon: 'package', iconColor: '#64748b', label: catName || 'Vật tư khác' };
  }

  function isVideoUrl(url) {
    if (!url) return false;
    var s = String(url).toLowerCase();
    return s.endsWith('.mp4') || s.endsWith('.webm') || s.endsWith('.ogg') || s.endsWith('.mov') || s.endsWith('.m4v') || s.includes('video') || s.includes('.mp4?');
  }

  function renderMediaThumbnail(m, escFn) {
    var esc = escFn || defaultEsc;
    var url = typeof m === 'string' ? m : (m && (m.url || m.file_url)) || '';
    if (!url) return '';
    if (isVideoUrl(url)) {
      return '<div style="position:relative; display:inline-block;">' +
        '<video src="' + esc(url) + '" controls preload="metadata" style="max-width:280px; max-height:160px; border-radius:10px; border:1.5px solid #cbd5e1; background:#000; display:block;"></video>' +
        '<span style="position:absolute; top:6px; left:6px; background:rgba(0,0,0,0.7); color:#fff; font-size:10px; font-weight:800; padding:2px 6px; border-radius:4px; backdrop-filter:blur(2px);"><i data-lucide="play" class="lucide-sm"></i> Video</span></div>';
    }
    return '<img src="' + esc(url) + '" alt="Hình ảnh nhật ký" style="width:70px; height:70px; object-fit:cover; border-radius:10px; border:1.5px solid #cbd5e1; cursor:pointer;" onclick="window.open(\'' + esc(url) + '\')">';
  }

  function getCanonicalActivityCategory(logType, aliases) {
    if (!logType) return 'Khác';
    if (Array.isArray(aliases) && aliases.indexOf(logType) >= 0) return 'Nhân công';
    return logType;
  }

  function renderStockGauge(stockQty, unit, isEndless, escFn) {
    var esc = escFn || defaultEsc;
    if (isEndless) {
      return '<span class="badge" style="background:#ecfdf5; color:#047857; font-weight:800; padding:4px 10px; border-radius:20px; border:1px solid #a7f3d0; font-size:11.5px;"><i data-lucide="infinity" class="lucide-sm"></i> Vô hạn</span>';
    }
    var qty = parseFloat(stockQty || 0);
    var isLow = qty <= 5, isMed = qty > 5 && qty <= 20;
    var barColor = isLow ? '#dc2626' : (isMed ? '#f59e0b' : '#059669');
    var barPct = Math.min(100, Math.max(12, isLow ? 20 : (isMed ? 55 : 90)));
    var lowBadge = isLow ? '<span style="font-size:10px; font-weight:800; background:#fee2e2; color:#dc2626; padding:2px 6px; border-radius:6px; border:1px solid #fecaca;"><i data-lucide="alert-triangle" class="lucide-sm"></i> Cần nhập</span>' : '';
    return '<div style="display:flex; flex-direction:column; gap:4px; min-width:140px;">' +
      '<div style="display:flex; justify-content:space-between; align-items:center;">' +
        '<span style="font-weight:800; font-size:13px; color:' + barColor + ';">' + qty + ' ' + esc(unit || '') + '</span>' + lowBadge +
      '</div><div style="width:100%; height:6px; background:#e2e8f0; border-radius:4px; overflow:hidden;">' +
        '<div style="width:' + barPct + '%; height:100%; background:' + barColor + '; border-radius:4px;"></div></div></div>';
  }

  function formatRelativeTime(dateInput) {
    if (!dateInput) return '—';
    var d = new Date(dateInput);
    if (isNaN(d.getTime())) return '—';
    var diffSec = Math.floor((new Date() - d) / 1000);
    if (diffSec < 60) return 'Vừa xong';
    if (diffSec < 3600) return Math.floor(diffSec / 60) + ' phút trước';
    if (diffSec < 86400) return Math.floor(diffSec / 3600) + ' giờ trước';
    if (diffSec < 172800) return 'Hôm qua lúc ' + d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    return d.toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  root.PBAdminDbFmt = {
    supplyCategoryConfigs: supplyCategoryConfigs,
    getSupplyCatConfig: getSupplyCatConfig,
    isVideoUrl: isVideoUrl,
    renderMediaThumbnail: renderMediaThumbnail,
    getCanonicalActivityCategory: getCanonicalActivityCategory,
    renderStockGauge: renderStockGauge,
    formatRelativeTime: formatRelativeTime
  };
})(typeof window !== 'undefined' ? window : globalThis);
