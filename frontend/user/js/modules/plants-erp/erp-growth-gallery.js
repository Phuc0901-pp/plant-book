(function (root) {
  function fmt() {
    return root.PBPlantsErpFormatters || {};
  }

  function getGrowthStageLucideIcon(stageStr) {
    var s = (stageStr || '').toLowerCase();
    if (s.indexOf('hoa') !== -1 || s.indexOf('flower') !== -1 || s.indexOf('mầm') !== -1) {
      return { icon: 'flower-2', color: '#db2777' };
    }
    if (s.indexOf('trái non') !== -1 || s.indexOf('đậu trái') !== -1) {
      return { icon: 'circle-dot', color: '#16a34a' };
    }
    if (s.indexOf('nuôi trái') !== -1 || s.indexOf('phát triển quả') !== -1 || s.indexOf('quả') !== -1 || s.indexOf('trái') !== -1) {
      return { icon: 'apple', color: '#ea580c' };
    }
    if (s.indexOf('thu hoạch') !== -1 || s.indexOf('harvest') !== -1) {
      return { icon: 'shopping-bag', color: '#d97706' };
    }
    if (s.indexOf('phục hồi') !== -1 || s.indexOf('recovery') !== -1) {
      return { icon: 'rotate-ccw', color: '#0284c7' };
    }
    if (s.indexOf('cơi đọt') !== -1 || s.indexOf('dinh dưỡng') !== -1 || s.indexOf('lá') !== -1) {
      return { icon: 'leaf', color: '#059669' };
    }
    return { icon: 'sprout', color: '#059669' };
  }

  function renderGrowthPhotoGallery(mediaList, plant, deps) {
    var d = deps || {};
    var f = fmt();
    var esc = typeof d.esc === 'function' ? d.esc : f.defaultEsc;
    var isGrowth = typeof d.isGrowthMedia === 'function' ? d.isGrowthMedia : function () { return true; };
    var formatDateFn = typeof d.formatDate === 'function' ? d.formatDate : function (v) { return f.fmtShortDate(v) || 'Mới đây'; };
    var container = document.getElementById('erp-plant-growth-gallery-container');
    var countBadge = document.getElementById('erp-plant-media-count-badge');
    if (!container) return;

    var items = (Array.isArray(mediaList) ? mediaList : []).filter(isGrowth);
    if (countBadge) countBadge.textContent = items.length + ' ảnh';

    if (!items.length) {
      container.innerHTML = '<div style="grid-column:1 / -1;text-align:center;padding:22px 16px;background:#f8fafc;border:1.5px dashed #cbd5e1;border-radius:12px;color:#64748b;">' +
        '<div style="width:40px;height:40px;border-radius:10px;background:#ecfdf5;color:#059669;display:flex;align-items:center;justify-content:center;margin:0 auto 6px auto;">' +
          '<i data-lucide="image" class="lucide-sm"></i>' +
        '</div>' +
        '<div style="font-size:13px;font-weight:700;color:#334155;">Chưa có ảnh chụp sinh trưởng thực tế</div>' +
        '<div style="font-size:11.5px;color:#64748b;margin-top:3px;">Hệ thống đang hiển thị ảnh nhận diện chuẩn theo loài &amp; giống cây. Bấm nút <strong>+ Chụp / Tải ảnh mới</strong> để lưu mốc sinh trưởng.</div>' +
      '</div>';
      if (f.refreshIconsAndI18n) f.refreshIconsAndI18n(false);
      return;
    }

    container.innerHTML = items.map(function (m, idx) {
      var rawStage = m.caption || m.growth_stage || 'Cập nhật sinh trưởng';
      var stage = rawStage.replace(/[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu, '').trim();
      var stageIcon = getGrowthStageLucideIcon(stage);
      var dateStr = m.uploaded_at ? formatDateFn(m.uploaded_at) : (m.created_at ? formatDateFn(m.created_at) : 'Mới đây');
      var isLatest = idx === 0;
      return '<div style="background:#ffffff;border:1.5px solid ' + (isLatest ? '#10b981' : '#e2e8f0') + ';border-radius:12px;overflow:hidden;box-shadow:0 2px 6px rgba(0,0,0,0.04);display:flex;flex-direction:column;position:relative;">' +
        (isLatest ? '<span style="position:absolute;top:6px;left:6px;z-index:2;background:#059669;color:#fff;font-size:9.5px;font-weight:800;padding:2px 6px;border-radius:6px;box-shadow:0 1px 4px rgba(0,0,0,0.2);display:inline-flex;align-items:center;gap:3px;"><i data-lucide="sparkles" class="lucide-xs"></i> Mới nhất</span>' : '') +
        '<div style="height:105px;width:100%;overflow:hidden;position:relative;background:#f1f5f9;cursor:pointer;" onclick="if(window.openLightbox) openLightbox(\'' + esc(m.url) + '\', \'image\')">' +
          '<img src="' + esc(m.url) + '" alt="' + esc(stage) + '" style="width:100%;height:100%;object-fit:cover;transition:transform 0.25s;" onmouseover="this.style.transform=\'scale(1.06)\'" onmouseout="this.style.transform=\'scale(1)\'">' +
          '<button type="button" style="position:absolute;bottom:6px;right:6px;background:rgba(0,0,0,0.6);color:#fff;border:none;border-radius:6px;width:24px;height:24px;display:flex;align-items:center;justify-content:center;cursor:pointer;" title="Phóng to"><i data-lucide="maximize-2" class="lucide-xs"></i></button>' +
        '</div>' +
        '<div style="padding:8px 10px;flex:1;display:flex;flex-direction:column;justify-content:space-between;background:#ffffff;">' +
          '<div style="font-size:11.5px;font-weight:800;color:#064e3b;line-height:1.3;margin-bottom:4px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;display:flex;align-items:center;gap:5px;" title="' + esc(stage) + '">' +
            '<i data-lucide="' + stageIcon.icon + '" class="lucide-xs" style="color:' + stageIcon.color + ';flex-shrink:0;"></i>' +
            '<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + esc(stage) + '</span>' +
          '</div>' +
          '<div style="font-size:10.5px;color:#64748b;font-weight:600;display:flex;align-items:center;gap:3px;"><i data-lucide="calendar" class="lucide-xs"></i> <span>' + esc(dateStr) + '</span></div>' +
        '</div>' +
      '</div>';
    }).join('');

    if (root.lucide && typeof root.lucide.createIcons === 'function') root.lucide.createIcons();
    if (typeof root.refreshIcons === 'function') root.refreshIcons();
  }

  root.PBPlantsErpGrowthGallery = {
    getGrowthStageLucideIcon: getGrowthStageLucideIcon,
    renderGrowthPhotoGallery: renderGrowthPhotoGallery
  };
})(typeof window !== 'undefined' ? window : globalThis);
