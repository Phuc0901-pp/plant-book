(function (root) {
  var SVG_CHECK = '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:middle;display:inline-block;flex-shrink:0;"><path d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z"/><path d="m9 12 2 2 4-4"/></svg>';
  var SVG_CLOCK = '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#e11d48" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:middle;display:inline-block;flex-shrink:0;"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>';
  var SVG_CROSSHAIR = '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#0284c7" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:middle;display:inline-block;flex-shrink:0;"><circle cx="12" cy="12" r="10"/><line x1="22" x2="18" y1="12" y2="12"/><line x1="6" x2="2" y1="12" y2="12"/><line x1="12" x2="12" y1="6" y2="2"/><line x1="12" x2="12" y1="22" y2="18"/></svg>';
  var SVG_FILE_CHECK = '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:middle;display:inline-block;flex-shrink:0;"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="m9 15 2 2 4-4"/></svg>';
  var SVG_EXT_LINK = '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:middle;display:inline-block;flex-shrink:0;"><path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>';
  var SVG_CALENDAR = '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#64748b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:middle;display:inline-block;flex-shrink:0;"><rect width="18" height="18" x="3" y="4" rx="2" ry="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="21" y1="10" y2="10"/></svg>';
  var SVG_HOURGLASS = '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#64748b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:middle;display:inline-block;flex-shrink:0;"><path d="M5 22h14"/><path d="M5 2h14"/><path d="M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22"/><path d="M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2"/></svg>';
  var SVG_TRENDING = '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#047857" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:middle;display:inline-block;flex-shrink:0;"><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/></svg>';
  var SVG_SHIELD_ALERT = '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#b45309" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:middle;display:inline-block;flex-shrink:0;"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><line x1="12" x2="12" y1="8" y2="12"/><line x1="12" x2="12.01" y1="16" y2="16"/></svg>';

  function handlePopupActionClick(e) {
    var btn = e && e.target && e.target.closest ? e.target.closest('[data-map-popup-action]') : null;
    if (!btn) return;
    var act = btn.getAttribute('data-map-popup-action');
    var pid = btn.getAttribute('data-plant-id');
    if (act === 'care') {
      if (typeof root.openCareModal === 'function') {
        root.openCareModal(pid, btn.getAttribute('data-tree-code') || pid, btn.getAttribute('data-plant-type') || '');
      }
    } else if (act === 'profile') {
      if (typeof root.viewInternalPlantProfile === 'function') {
        root.viewInternalPlantProfile(pid);
      }
    }
  }

  function ensurePopupDelegation(scope) {
    if (typeof document === 'undefined') return;
    if (!root.__pbUserMapPopupDocBound && document.addEventListener) {
      root.__pbUserMapPopupDocBound = true;
      document.addEventListener('click', handlePopupActionClick);
    }
    if (scope && scope.addEventListener && scope.dataset && scope.dataset.pbMapPopupBound !== '1') {
      scope.dataset.pbMapPopupBound = '1';
      scope.addEventListener('click', handlePopupActionClick);
    }
  }

  function formatPastDiseasesHtml(plant, esc) {
    var dataDiseases = plant.data && plant.data.past_diseases;
    var hasData = dataDiseases && (Array.isArray(dataDiseases) ? dataDiseases.length : dataDiseases);
    var hasRoot = plant.past_diseases && plant.past_diseases.length;
    if (!hasData && !hasRoot) return '';
    var fullList = Array.isArray(dataDiseases) ? dataDiseases.join(', ') : (dataDiseases || plant.past_diseases);
    var shortList = Array.isArray(dataDiseases)
      ? dataDiseases.slice(0, 2).join(', ') + (dataDiseases.length > 2 ? '...' : '')
      : String(dataDiseases || plant.past_diseases);
    return '<p style="margin:0 0 3px 0; color:#b45309; font-size:11.5px; display:flex; align-items:center; gap:4px;" data-ux-tooltip="Tiền sử bệnh: ' + esc(fullList) + '">' +
      SVG_SHIELD_ALERT + ' <span><strong>Tiền sử bệnh:</strong> ' + esc(shortList) + '</span></p>';
  }

  function buildPlantPopupHtml(plant, lat, lng, deps) {
    ensurePopupDelegation();
    var d = deps || {};
    var utils = root.PBUserMapUtils || {};
    var esc = d.esc || utils.esc || function (v) { return String(v == null ? '' : v); };
    var healthBadge = d.healthBadge || root.healthBadge || function (s) { return esc(s || ''); };
    var getCropImageSrc = d.getCropImageSrc || root.getCropImageSrc;
    var pLat = parseFloat(lat) || 0;
    var pLng = parseFloat(lng) || 0;
    var imgSrc = typeof getCropImageSrc === 'function' ? getCropImageSrc(plant) : '/assets/crop/durian.png';
    var treeLabel = esc(plant.tree_code || plant.id);
    var initialYield = (plant.data && plant.data.initial_yield) || plant.initial_yield;
    var careCheckHtml = plant.last_care_date
      ? '<span style="color:#059669; font-weight:700; display:inline-flex; align-items:center; gap:5px;">' + SVG_CHECK + ' Đã chăm sóc: ' + esc(plant.last_care_date) + (plant.last_care_type ? ' (' + esc(plant.last_care_type) + ')' : '') + '</span>'
      : '<span style="color:#e11d48; font-weight:700; display:inline-flex; align-items:center; gap:5px;">' + SVG_CLOCK + ' Chưa có nhật ký</span>';

    return '<div class="map-plant-card" style="font-family:inherit;font-size:12px;min-width:225px;padding:4px;">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;border-bottom:1px solid #e2e8f0;padding-bottom:6px;">' +
        '<div style="display:flex;align-items:center;gap:8px;">' +
          '<div style="width:32px;height:32px;border-radius:8px;overflow:hidden;border:1.5px solid #10b981;background:#f0fdf4;flex-shrink:0;display:flex;align-items:center;justify-content:center;">' +
            '<img src="' + esc(imgSrc) + '" alt="' + esc(plant.plant_type || 'Cây') + '" style="width:100%;height:100%;object-fit:cover;" data-fallback-src="/assets/crop/durian.png">' +
          '</div>' +
          '<div style="font-weight:800;font-size:13.5px;color:#064e3b;">Cây #' + treeLabel + '</div>' +
        '</div>' +
        healthBadge(plant.health_status) +
      '</div>' +
      '<div style="margin-bottom:6px;line-height:1.5;color:#334155;font-size:12px;">' +
        '<p style="margin:0 0 3px 0;"><strong>Loại cây:</strong> ' + esc(plant.plant_type || 'Cây trồng') + (plant.plant_variety ? ' (' + esc(plant.plant_variety) + ')' : '') + '</p>' +
        (plant.planting_date ? '<p style="margin:0 0 3px 0; display:flex; align-items:center; gap:4px;">' + SVG_CALENDAR + ' <span><strong>Ngày trồng:</strong> ' + esc(plant.planting_date) + '</span></p>' : '') +
        (plant.plant_age ? '<p style="margin:0 0 3px 0; display:flex; align-items:center; gap:4px;">' + SVG_HOURGLASS + ' <span><strong>Tuổi cây:</strong> ' + esc(plant.plant_age) + '</span></p>' : '') +
        (initialYield ? '<p style="margin:0 0 3px 0; color:#047857; font-weight:700; display:flex; align-items:center; gap:4px;">' + SVG_TRENDING + ' <span><strong>Năng suất vụ trước:</strong> ' + esc(initialYield) + '</span></p>' : '') +
        formatPastDiseasesHtml(plant, esc) +
        '<p style="margin:0 0 3px 0;"><strong>Lô trồng:</strong> ' + esc(plant.location || 'Chưa phân lô') + '</p>' +
        '<p style="margin:3px 0 0 0;color:#0284c7;font-size:11px;font-weight:600;display:flex;align-items:center;gap:4px;">' + SVG_CROSSHAIR + ' <span>GPS: ' + pLat.toFixed(6) + ', ' + pLng.toFixed(6) + '</span></p>' +
      '</div>' +
      '<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;padding:6px 8px;margin-bottom:8px;font-size:11.5px;">' + careCheckHtml + '</div>' +
      '<div style="display:flex;gap:6px;margin-top:6px;">' +
        '<button type="button" class="btn btn-secondary btn-xs" data-map-popup-action="care" data-plant-id="' + esc(plant.id) + '" data-tree-code="' + treeLabel + '" data-plant-type="' + esc(plant.plant_type || '') + '" data-ux-tooltip="Mở nhật ký chăm sóc cây trồng" style="flex:1;padding:6px 8px;font-size:11px;font-weight:700;border-radius:6px;background:#ecfdf5;border:1px solid #a7f3d0;color:#047857;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:5px;">' + SVG_FILE_CHECK + ' <span>Nhật ký</span></button>' +
        '<button type="button" class="btn btn-primary btn-xs" data-map-popup-action="profile" data-plant-id="' + esc(plant.id) + '" data-ux-tooltip="Xem hồ sơ chi tiết cây trồng" style="flex:1;padding:6px 8px;font-size:11px;font-weight:700;border-radius:6px;background:#059669;border:none;color:#fff;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:5px;">' + SVG_EXT_LINK + ' <span>Xem chi tiết</span></button>' +
      '</div>' +
    '</div>';
  }

  function enhancePopupDom(popup, targetMap, coords) {
    ensurePopupDelegation(popup && popup.getElement ? popup.getElement() : null);
    var el = popup && popup.getElement ? popup.getElement() : null;
    if (el) {
      el.querySelectorAll('img[data-fallback-src]').forEach(function (img) {
        if (img.dataset && img.dataset.pbFallbackBound === '1') return;
        if (img.dataset) img.dataset.pbFallbackBound = '1';
        img.addEventListener('error', function () {
          var fb = img.getAttribute('data-fallback-src');
          if (fb && img.getAttribute('src') !== fb) img.setAttribute('src', fb);
        }, { once: true });
      });
      if (root.LucianTooltip076 && typeof root.LucianTooltip076.init === 'function') {
        root.LucianTooltip076.init(el);
      }
    }
    if (root.lucide && typeof root.lucide.createIcons === 'function') {
      try { root.lucide.createIcons(); } catch (_) {}
    }
    if (targetMap && coords && typeof targetMap.easeTo === 'function') {
      targetMap.easeTo({ center: coords, offset: [0, -110], duration: 350 });
    }
  }

  root.PBUserMapPopup = {
    buildPlantPopupHtml: buildPlantPopupHtml,
    ensurePopupDelegation: ensurePopupDelegation,
    enhancePopupDom: enhancePopupDom
  };
})(typeof window !== 'undefined' ? window : globalThis);
