(function (root) {
  function renderFarmDetailsPanel(farm, deps) {
    var esc = deps.esc || (root.PBAdminGisUx ? root.PBAdminGisUx.defaultEsc : function (v) { return String(v || ''); });
    var isOwnerPro = farm.user_account_tier === 'pro' || farm.user_role === 'admin';
    var tierBadgeHtml = isOwnerPro
      ? '<span style="background:#ecfdf5; color:#047857; border:1px solid #a7f3d0; font-size:11px; font-weight:800; padding:2px 8px; border-radius:12px;"><i data-lucide="crown" class="lucide-sm" style="color:#f59e0b;"></i> Gói PRO</span>'
      : '<span style="background:#fffbeb; color:#b45309; border:1px solid #fde68a; font-size:11px; font-weight:800; padding:2px 8px; border-radius:12px;">⚪ Gói NORMAL</span>';

    var ownerHtml =
      '<div style="background:#f8fafc; border:1.5px solid #e2e8f0; border-radius:12px; padding:12px; margin-bottom:12px;">' +
        '<div style="font-size:11px; font-weight:700; color:#64748b; text-transform:uppercase; margin-bottom:4px;">Nông hộ phụ trách Trang trại</div>' +
        '<div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;">' +
          '<span style="font-size:13.5px; font-weight:800; color:#0f172a;"><i data-lucide="user" class="lucide-sm" style="color:#059669"></i> ' + esc(farm.user_name || farm.owner_name || 'Chưa gán') + '</span>' +
          tierBadgeHtml +
        '</div>' +
        (!isOwnerPro
          ? '<div style="margin-top:10px; background:#fffbeb; border:1px solid #fde68a; border-radius:10px; padding:10px; font-size:11.5px; color:#78350f;">' +
              '<div style="font-weight:800; margin-bottom:4px;"><i data-lucide="alert-triangle" class="lucide-sm" style="color:#d97706;"></i> Nông hộ NORMAL (Giới hạn GIS)</div>' +
              '<div>Bản vẽ CAD quy hoạch, Chấm GIS cây lẻ &amp; Đường đồng mức 3D tối ưu cho Gói PRO.</div>' +
              '<button type="button" data-action="upgrade-tier" data-user-id="' + esc(farm.user_id) + '" style="margin-top:8px; width:100%; background:linear-gradient(135deg, #059669, #047857); color:#fff; border:none; border-radius:8px; padding:7px 10px; font-size:11.5px; font-weight:800; cursor:pointer;"><i data-lucide="crown" class="lucide-sm" style="color:#fde047;"></i> Kích hoạt Gói PRO cho Nông hộ này</button>' +
            '</div>'
          : '<div style="margin-top:8px; font-size:11px; color:#047857; font-weight:700; display:flex; align-items:center; gap:4px;"><i data-lucide="check-circle-2" class="lucide-sm"></i> Đã mở khóa 100% Công cụ GIS, Cảm biến IoT & CAD</div>') +
      '</div>';

    var descEl = typeof document !== 'undefined' ? document.getElementById('farm-details-desc') : null;
    if (descEl) {
      descEl.innerHTML = ownerHtml + (farm.description
        ? '<p class="gis-farm-info" style="margin-top:6px;">' + esc(farm.description) + '</p>'
        : '<p class="gis-farm-info" style="font-style:italic; color:#94a3b8; margin-top:6px;">Không có mô tả.</p>');
      var upBtn = descEl.querySelector('[data-action="upgrade-tier"]');
      if (upBtn) {
        upBtn.addEventListener('click', function () {
          var uid = upBtn.getAttribute('data-user-id');
          if (typeof deps.openUserTierModalFromGis === 'function') deps.openUserTierModalFromGis(uid);
        });
      }
    }

    var sbTitle = typeof document !== 'undefined' ? document.getElementById('gis-sidebar-title') : null;
    if (sbTitle) sbTitle.textContent = farm.name;

    var areaVal = typeof deps.formatSmartArea === 'function' ? deps.formatSmartArea(farm.area) : '0 m²';
    var areaEl = typeof document !== 'undefined' ? document.getElementById('farm-details-area') : null;
    if (areaEl) {
      areaEl.classList.add('tabular-nums');
      areaEl.innerHTML = '<i data-lucide="trending-up" class="lucide-sm"></i> ' + areaVal;
    }
  }

  function bindSidebarPlantListEvents(listEl, handlers) {
    if (!listEl || listEl._gisSidebarPlantsBound) return;
    listEl._gisSidebarPlantsBound = true;
    listEl.addEventListener('click', function (ev) {
      var btn = ev.target && ev.target.closest ? ev.target.closest('[data-plant-action]') : null;
      if (btn) {
        ev.stopPropagation();
        var action = btn.getAttribute('data-plant-action');
        var pid = parseInt(btn.getAttribute('data-plant-id'), 10);
        var code = btn.getAttribute('data-tree-code') || pid;
        if (action === 'pin' && typeof handlers.startPinSinglePlantGps === 'function') handlers.startPinSinglePlantGps(pid, code);
        else if (action === 'edit' && typeof handlers.openPlantModal === 'function') handlers.openPlantModal(pid);
        else if (action === 'delete' && typeof handlers.deletePlantFromGis === 'function') handlers.deletePlantFromGis(pid, code);
        return;
      }
      var row = ev.target && ev.target.closest ? ev.target.closest('.gis-plant-item[data-plant-id]') : null;
      if (row) {
        var rowId = parseInt(row.getAttribute('data-plant-id'), 10);
        if (typeof handlers.focusPlantOnGisMap === 'function' && !isNaN(rowId)) handlers.focusPlantOnGisMap(rowId);
      }
    });
  }

  function renderSidebarPlantsList(opts) {
    var listEl = typeof document !== 'undefined' ? document.getElementById('farm-details-plants-list') : null;
    var plantCountEl = typeof document !== 'undefined' ? document.getElementById('farm-details-plant-count') : null;
    if (!listEl) return [];

    var esc = opts.esc;
    var rawPlants = opts.rawPlants || [];
    if (plantCountEl) {
      plantCountEl.classList.add('tabular-nums');
      plantCountEl.textContent = rawPlants.length;
    }
    if (!rawPlants.length) {
      listEl.innerHTML = '<p style="font-size:12px;color:#94a3b8;text-align:center;padding:12px">Chưa có cây nào trong trang trại này.</p>';
      return [];
    }

    var sortedPlants = opts.sortPlantsNaturally(rawPlants);
    var q = String(opts.searchQuery || '').trim().toLowerCase();
    var filteredPlants = q
      ? sortedPlants.filter(function (p) {
          var codeStr = String(p.tree_code || p.id || '').toLowerCase();
          var shortNum = String(opts.getShortTreeCode(p.tree_code, p.id) || '').toLowerCase();
          var typeStr = String(p.plant_type || '').toLowerCase();
          var varStr = String(p.plant_variety || '').toLowerCase();
          var healthStr = String(p.health_status || '').toLowerCase();
          return codeStr.indexOf(q) >= 0 || shortNum.indexOf(q) >= 0 || ('cây ' + codeStr).indexOf(q) >= 0 ||
            typeStr.indexOf(q) >= 0 || varStr.indexOf(q) >= 0 || healthStr.indexOf(q) >= 0;
        })
      : sortedPlants;

    if (!filteredPlants.length) {
      listEl.innerHTML =
        '<div style="text-align:center; padding:14px 8px; color:#64748b; font-size:11.5px; background:#f8fafc; border-radius:8px; border:1px dashed #cbd5e1;">' +
          '<i data-lucide="search-x" class="lucide-sm" style="color:#94a3b8; display:block; margin:0 auto 4px auto;"></i>' +
          'Không tìm thấy cây khớp với <strong>"' + esc(opts.searchQuery) + '"</strong>' +
        '</div>';
      if (root.lucide && typeof root.lucide.createIcons === 'function') root.lucide.createIcons();
      return [];
    }

    var healthColors = { 'Tốt': '#10b981', 'Bình thường': '#f59e0b', 'Cần chú ý': '#f97316', 'Bệnh': '#ef4444' };
    listEl.innerHTML = filteredPlants.map(function (p) {
      var hasGps = !!(p.latitude && p.longitude && !isNaN(parseFloat(p.latitude)) && !isNaN(parseFloat(p.longitude)));
      var isPinningThis = String(opts.pinningPlantTargetId) === String(p.id);
      var shortCode = opts.getShortTreeCode(p.tree_code, p.id);
      var codeSafe = esc(p.tree_code || p.id);
      var pinTip = isPinningThis ? 'Đang chọn vị trí trên bản đồ (Click để hủy)' : (hasGps ? 'Gắn lại / Dời điểm Point GPS trên bản đồ' : 'Import gắn điểm Point GPS cho cây này trên bản đồ');

      return '<div class="gis-plant-item ' + (isPinningThis ? 'pinning-active' : '') + '" data-plant-id="' + esc(p.id) + '">' +
        '<div style="display:flex; align-items:center; gap:7px; flex:1; min-width:0;">' +
          '<span class="tabular-nums" style="min-width:22px; height:22px; padding:0 5px; border-radius:6px; background:' + (hasGps ? '#ecfdf5' : '#f1f5f9') + '; color:' + (hasGps ? '#047857' : '#64748b') + '; border:1px solid ' + (hasGps ? '#a7f3d0' : '#cbd5e1') + '; font-size:10.5px; font-weight:800; display:inline-flex; align-items:center; justify-content:center; flex-shrink:0;">' + esc(shortCode) + '</span>' +
          '<div style="flex:1; min-width:0;">' +
            '<strong style="font-size:11.5px; color:#0f172a; display:block; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">Cây ' + codeSafe + ': ' + esc(p.plant_type || '—') + '</strong>' +
            '<div style="display:flex; align-items:center; gap:5px; font-size:10px; color:#64748b; margin-top:1px;">' +
              (p.plant_variety ? '<span style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:85px;">' + esc(p.plant_variety) + '</span><span>·</span>' : '') +
              '<span style="color:' + (hasGps ? '#059669' : '#94a3b8') + '; font-weight:600; display:inline-flex; align-items:center; gap:2px; white-space:nowrap;"><i data-lucide="' + (hasGps ? 'map-pin' : 'circle-dashed') + '" class="lucide-xs" style="width:10px!important;height:10px!important;"></i>' + (hasGps ? 'Đã định vị' : 'Chưa có GPS') + '</span>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div style="display:flex; align-items:center; gap:4px; flex-shrink:0;">' +
          '<span class="gis-plant-health-dot" data-ux-tooltip="Trạng thái: ' + esc(p.health_status || 'Tốt') + '" style="background:' + (healthColors[p.health_status] || '#10b981') + '; margin-right:2px;"></span>' +
          '<button type="button" class="gis-plant-action-btn ' + (isPinningThis ? 'pin-btn-active' : (hasGps ? 'pin-btn-has-gps' : 'pin-btn-needs-gps')) + '" data-plant-action="pin" data-plant-id="' + esc(p.id) + '" data-tree-code="' + codeSafe + '" data-ux-tooltip="' + pinTip + '" aria-label="' + pinTip + '">' +
            '<i data-lucide="' + (isPinningThis ? 'crosshair' : 'map-pin') + '" class="lucide-xs"></i><span>' + (isPinningThis ? 'Hủy' : (hasGps ? 'Đổi point' : 'Gắn point')) + '</span>' +
          '</button>' +
          '<button type="button" class="gis-plant-action-btn" data-plant-action="edit" data-plant-id="' + esc(p.id) + '" data-ux-tooltip="Chỉnh sửa hồ sơ & tọa độ cây" aria-label="Chỉnh sửa hồ sơ cây"><i data-lucide="edit-3" class="lucide-xs"></i></button>' +
          '<button type="button" class="gis-plant-action-btn" data-plant-action="delete" data-plant-id="' + esc(p.id) + '" data-tree-code="' + codeSafe + '" data-ux-tooltip="Xóa cây này (đưa vào thùng rác)" aria-label="Xóa cây" style="color:#dc2626; border-color:#fecaca; background:#fef2f2;"><i data-lucide="trash-2" class="lucide-xs"></i></button>' +
        '</div>' +
      '</div>';
    }).join('');

    bindSidebarPlantListEvents(listEl, opts);
    if (typeof opts.bindPlantTooltips === 'function') opts.bindPlantTooltips(filteredPlants);
    if (root.LucianTooltip076 && typeof root.LucianTooltip076.init === 'function') root.LucianTooltip076.init(listEl);
    if (root.lucide && typeof root.lucide.createIcons === 'function') root.lucide.createIcons();
    return filteredPlants;
  }

  root.PBAdminGisSidebarPlants = {
    renderFarmDetailsPanel: renderFarmDetailsPanel,
    renderSidebarPlantsList: renderSidebarPlantsList
  };
})(typeof window !== 'undefined' ? window : globalThis);
