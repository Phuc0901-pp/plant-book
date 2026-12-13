(function (root) {
  function defaultEsc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function renderPlantRow(p, opts) {
    var cfg = opts || {};
    var esc = typeof cfg.esc === 'function' ? cfg.esc : defaultEsc;
    var selectable = cfg.selectable !== false;
    var isChecked = selectable && root.PBPlantsBulk && root.PBPlantsBulk.isSelected(p.id);
    var treeCodeSafe = esc(p.tree_code || String(p.id));
    var plantTypeSafe = esc(p.plant_type || '');
    var plantTypeFormatted = plantTypeSafe.replace(/([^\s])\(/g, '$1 (');
    var slugSafe = esc(p.public_slug || '');
    var careAttr = cfg.careActionAttr || 'data-action="open-plant-care"';
    var linkRel = cfg.linkRel || 'rel="noopener noreferrer"';
    var urls = cfg.urls || (root.PBPlantsTable
      ? root.PBPlantsTable.resolvePlantUrls(p, cfg.activeFarmId)
      : { pubUrl: p.public_url || '', copyUrl: p.public_url || '', shortUrlText: '' });

    var checkboxHtml = selectable
      ? '<input type="checkbox" class="pb-plant-bulk-cb" data-plant-id="' + Number(p.id) + '" ' + (isChecked ? 'checked' : '') + ' aria-label="Chọn cây ' + treeCodeSafe + '" style="accent-color:#059669;width:15px;height:15px;cursor:pointer;flex-shrink:0;">'
      : '';

    var nfcBadge = p.nfc_uid
      ? '<span class="u008 badge-nfc-tag" title="Mã thẻ NFC: ' + esc(p.nfc_uid) + '" style="display:inline-flex;align-items:center;gap:4px;font-size:11px;font-family:monospace;font-weight:700;color:#059669;background:#ecfdf5;border:1px solid #a7f3d0;padding:2px 7px;border-radius:6px;"><i data-lucide="tag" class="lucide-xs"></i> ' + esc(p.nfc_uid) + '<button type="button" data-copy-text="' + esc(p.nfc_uid) + '" title="Copy NFC UID" style="border:none;background:transparent;color:#047857;padding:0 2px;cursor:pointer;display:inline-flex;align-items:center;"><i data-lucide="copy" class="lucide-xs"></i></button></span>'
      : '<span title="Chưa gắn thẻ NFC" style="display:inline-flex;align-items:center;gap:3px;font-size:10.5px;color:#94a3b8;background:#f8fafc;border:1px dashed #cbd5e1;padding:2px 6px;border-radius:6px;"><i data-lucide="unlink" class="lucide-xs"></i> Chưa thẻ</span>';

    var publicUrlCell = urls.pubUrl
      ? '<div style="display:flex;align-items:center;gap:6px;"><a href="' + esc(urls.pubUrl) + '" target="_blank" ' + linkRel + ' title="' + esc(urls.copyUrl) + '" style="font-size:11.5px;font-family:monospace;color:#059669;font-weight:700;text-decoration:none;background:#ecfdf5;border:1px solid #a7f3d0;padding:3px 8px;border-radius:6px;max-width:130px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;display:inline-block;">' + esc(urls.shortUrlText) + '</a><button type="button" class="u008" data-action="copy-plant-url" data-url="' + esc(urls.copyUrl) + '" data-copy-text="' + esc(urls.copyUrl) + '" title="Copy URL / GS1 Digital Link" style="border:none;background:#f1f5f9;color:#475569;border-radius:4px;padding:4px 7px;font-size:11px;cursor:pointer;"><i data-lucide="copy" class="lucide-sm"></i></button></div>'
      : '<span style="font-size:11px;color:#94a3b8;">Chưa gán</span>';

    var hasGps = p.latitude != null && p.longitude != null && !isNaN(Number(p.latitude)) && !isNaN(Number(p.longitude)) && (Number(p.latitude) !== 0 || Number(p.longitude) !== 0);
    var gpsStr = hasGps ? (Number(p.latitude).toFixed(6) + ', ' + Number(p.longitude).toFixed(6)) : '';
    var gpsChipHtml = hasGps
      ? '<div class="tabular-nums u008" style="margin-top:3px;display:inline-flex;align-items:center;gap:4px;font-size:10.5px;color:#0284c7;font-family:monospace;font-weight:700;"><span>' + esc(gpsStr) + '</span><button type="button" data-copy-text="' + esc(gpsStr) + '" title="Copy GPS" style="border:none;background:#f1f5f9;color:#475569;border-radius:4px;padding:1px 5px;cursor:pointer;display:inline-flex;align-items:center;"><i data-lucide="copy" class="lucide-xs"></i></button></div>'
      : '';

    var nfcBtnText = p.nfc_uid ? 'Đổi thẻ NFC' : 'Gán thẻ NFC';
    var nfcBtnClass = p.nfc_uid ? 'btn-erp-plant-action btn-erp-plant-nfc btn-erp-plant-nfc-active' : 'btn-erp-plant-action btn-erp-plant-nfc';
    var nfcBtnTitle = p.nfc_uid ? ('Thẻ hiện tại: ' + esc(p.nfc_uid) + ' (Bấm để đổi thẻ hoặc cập nhật GPS)') : 'Gán hoặc định danh thẻ NFC cho cây';
    var careTime = root.PBPlantsTable ? root.PBPlantsTable.formatRealtimeCareAtVi(p.last_care_at || p.last_care_date) : '';
    var latestCareHtml = p.last_care_type
      ? '<div class="plant-latest-care-pill" style="margin-top:4px;padding:4px 8px;border-radius:7px;background:#f0fdf4;border:1px solid #bbf7d0;font-size:10.5px;color:#065f46;line-height:1.35;"><div><strong>Gần nhất:</strong> ' + esc(p.last_care_type) + (p.last_care_material ? (' (' + esc(p.last_care_material) + ')') : '') + '</div><div style="color:#047857;font-weight:700;">' + esc(p.last_care_operator || 'Kỹ thuật viên') + ' · ' + esc(careTime) + '</div></div>'
      : '';

    var initYield = (p.data && p.data.initial_yield) || p.initial_yield;
    var rawPast = (p.data && p.data.past_diseases) || p.past_diseases;
    var hasPast = Array.isArray(rawPast) ? rawPast.length > 0 : Boolean(rawPast);
    var pastText = Array.isArray(rawPast) ? (rawPast.slice(0, 2).join(', ') + (rawPast.length > 2 ? '...' : '')) : String(rawPast || '');
    var pastFull = Array.isArray(rawPast) ? rawPast.join(', ') : String(rawPast || '');
    var cropSrc = typeof cfg.getCropImageSrc === 'function' ? cfg.getCropImageSrc(p) : '/assets/crop/durian.png';
    var badgeHtml = typeof cfg.healthBadge === 'function' ? cfg.healthBadge(p.health_status) : esc(p.health_status || '');

    return '<tr id="plant-row-' + p.id + '" style="transition:all 0.3s ease;">' +
      '<td data-label="Mã cây"><div class="plant-code-cell-wrap" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' + checkboxHtml + '<strong class="tabular-nums" style="font-family:var(--font-mono);font-size:13px;color:#0f172a;font-weight:800;">' + treeCodeSafe + '</strong>' + nfcBadge + '</div></td>' +
      '<td data-label="Loại & Giống"><div style="display:flex;align-items:center;gap:10px;"><div style="width:36px;height:36px;border-radius:8px;overflow:hidden;border:1px solid #cbd5e1;background:#f8fafc;flex-shrink:0;display:flex;align-items:center;justify-content:center;"><img src="' + cropSrc + '" alt="' + esc(p.plant_type || 'Cây') + '" style="width:100%;height:100%;object-fit:cover;"></div><div style="min-width:0;"><strong>' + plantTypeFormatted + '</strong>' + (p.plant_variety ? ('<br><small style="color:var(--gray-400)">' + esc(p.plant_variety) + '</small>') : '') + '</div></div></td>' +
      '<td data-label="Tuổi cây" class="tabular-nums"><div>' + esc(p.plant_age || '—') + (p.planting_date ? ('<br><small style="color:var(--text-muted);font-size:11px;"><i data-lucide="calendar" class="lucide-xs"></i> ' + esc(p.planting_date) + '</small>') : '') + '</div></td>' +
      '<td data-label="Sức khỏe"><div>' + badgeHtml + (initYield ? ('<div style="margin-top:3px;font-size:11px;color:#047857;font-weight:700;"><i data-lucide="trending-up" class="lucide-xs"></i> Vụ trước: ' + esc(initYield) + '</div>') : '') + (hasPast ? ('<div style="margin-top:2px;font-size:10.5px;color:#b45309;line-height:1.2;" title="Tiền sử bệnh: ' + esc(pastFull) + '"><i data-lucide="shield-alert" class="lucide-xs"></i> ' + esc(pastText) + '</div>') : '') + '</div></td>' +
      '<td data-label="Vị trí"><div>' + esc(p.location || '—') + gpsChipHtml + latestCareHtml + '</div></td>' +
      '<td data-label="URL Công khai"><div>' + publicUrlCell + '</div></td>' +
      '<td data-label="Thao tác" class="plant-actions-cell"><div class="erp-plant-action-btns">' +
        '<button type="button" class="btn-erp-plant-action btn-erp-plant-profile" data-action="open-plant-profile" data-plant-id="' + Number(p.id) + '" title="Xem hồ sơ nội bộ cây trồng (Bảo toàn GPS)"><i data-lucide="file-text" class="lucide-sm"></i> <span>Hồ sơ ERP</span></button>' +
        '<button type="button" class="btn-erp-plant-action btn-erp-plant-care" ' + careAttr + ' data-plant-id="' + Number(p.id) + '" data-tree-code="' + treeCodeSafe + '" data-plant-type="' + plantTypeSafe + '" title="Ghi chép hoạt động chăm sóc & canh tác"><i data-lucide="file-check" class="lucide-sm"></i> <span>Ghi nhật ký</span></button>' +
        '<button type="button" class="' + nfcBtnClass + '" data-action="open-plant-nfc" data-plant-id="' + Number(p.id) + '" data-tree-code="' + treeCodeSafe + '" data-slug="' + slugSafe + '" data-nfc-uid="' + esc(p.nfc_uid || '') + '" title="' + nfcBtnTitle + '"><i data-lucide="tag" class="lucide-sm"></i> <span>' + nfcBtnText + '</span></button>' +
      '</div></td></tr>';
  }

  function togglePlantMenuDom(elOrId, event) {
    if (event && event.stopPropagation) event.stopPropagation();
    var menu = (typeof elOrId === 'object' && elOrId !== null)
      ? (elOrId.closest('.plant-action-menu') && elOrId.closest('.plant-action-menu').querySelector('.plant-action-dropdown'))
      : (elOrId ? document.getElementById('pad-' + elOrId) : null);
    var isOpen = menu && menu.classList.contains('open');
    document.querySelectorAll('.plant-action-dropdown.open').forEach(function (d) { d.classList.remove('open'); });
    if (menu && !isOpen) menu.classList.add('open');
  }

  function closePlantMenuDom(elOrId) {
    if (typeof elOrId === 'object' && elOrId !== null) {
      var dd = elOrId.closest('.plant-action-dropdown');
      if (dd) dd.classList.remove('open');
    } else if (elOrId) {
      var el = document.getElementById('pad-' + elOrId);
      if (el) el.classList.remove('open');
    }
  }

  function fitFarmBoundsOnMap(targetMap, farm, plantsCache, sanitizeFn) {
    if (!targetMap || !farm || typeof root.mapboxgl === 'undefined') return;
    try { targetMap.resize(); } catch (_) {}
    var bounds = new root.mapboxgl.LngLatBounds();
    var hasPoints = false;
    var validCoords = typeof sanitizeFn === 'function' ? sanitizeFn(farm.polygon_coordinates) : null;
    if (validCoords && validCoords.length > 0) {
      validCoords.forEach(function (pt) { bounds.extend(pt); hasPoints = true; });
    }
    if (!hasPoints) {
      (Array.isArray(plantsCache) ? plantsCache : []).filter(function (p) {
        return String(p.farm_id) === String(farm.id) && p.latitude && p.longitude;
      }).forEach(function (p) {
        var lat = parseFloat(p.latitude), lng = parseFloat(p.longitude);
        if (!isNaN(lat) && !isNaN(lng)) {
          if (lat > 50 && lng < 50) { var tmp = lat; lat = lng; lng = tmp; }
          if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
            bounds.extend([lng, lat]);
            hasPoints = true;
          }
        }
      });
    }
    if (hasPoints) targetMap.fitBounds(bounds, { padding: 60, maxZoom: 19.5, duration: 800 });
  }

  root.PBPlantsRow = {
    renderPlantRow: renderPlantRow,
    togglePlantMenuDom: togglePlantMenuDom,
    closePlantMenuDom: closePlantMenuDom,
    fitFarmBoundsOnMap: fitFarmBoundsOnMap
  };
})(typeof window !== 'undefined' ? window : globalThis);
