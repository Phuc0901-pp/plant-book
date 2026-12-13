(function (root) {
  var folderPages = new Map();
  var PAGE_SIZE = 20;

  function toggleFolderDom(folderId) {
    var content = document.getElementById(folderId);
    var icon = document.getElementById('folder-icon-' + folderId);
    var arrow = document.getElementById('folder-arrow-' + folderId);
    if (!content) return;
    if (content.style.display === 'none') {
      content.style.display = 'block';
      if (icon) { icon.setAttribute('data-lucide', 'folder-open'); if (root.lucide) root.lucide.createIcons({ targets: [icon.parentElement || icon] }); }
      if (arrow) arrow.style.transform = 'rotate(0deg)';
    } else {
      content.style.display = 'none';
      if (icon) { icon.setAttribute('data-lucide', 'folder'); if (root.lucide) root.lucide.createIcons({ targets: [icon.parentElement || icon] }); }
      if (arrow) arrow.style.transform = 'rotate(-90deg)';
    }
  }

  function renderFolderGroups(container, groups, opts) {
    var esc = opts.esc;
    var tableUi = root.PBAdminPlantsTable;
    var rowRenderer = root.PBAdminPlantsRow;
    container.innerHTML = groups.map(function (group) {
      var folderId = 'farm-folder-content-' + (group.farm_id || '0');
      var totHealthy = group.plants.filter(function (p) { return p.health_status === 'Tốt'; }).length;
      var totWatch = group.plants.filter(function (p) { return p.health_status === 'Cần chú ý'; }).length;
      var totSick = group.plants.filter(function (p) { return p.health_status === 'Bệnh'; }).length;
      var total = group.plants.length;
      var totalPages = Math.ceil(total / PAGE_SIZE) || 1;
      var curPage = Math.max(1, Math.min(totalPages, folderPages.get(folderId) || 1));
      folderPages.set(folderId, curPage);
      var startIdx = (curPage - 1) * PAGE_SIZE;
      var pageItems = group.plants.slice(startIdx, startIdx + PAGE_SIZE);
      var rowsHtml = pageItems.map(function (p) { return rowRenderer ? rowRenderer.renderPlantRow(p, folderId, opts) : ''; }).join('');

      return '<div class="farm-folder-card" style="background:#ffffff;border:1.5px solid #e2e8f0;border-radius:16px;overflow:hidden;box-shadow:0 4px 16px rgba(0,0,0,0.03);">' +
        '<div data-folder-toggle="' + esc(folderId) + '" style="background:linear-gradient(135deg,#0f172a,#1e293b);color:#ffffff;padding:14px 20px;display:flex;justify-content:space-between;align-items:center;cursor:pointer;flex-wrap:wrap;gap:10px;">' +
          '<div style="display:flex;align-items:center;gap:12px;">' +
            '<i data-lucide="folder-open" class="lucide-sm" id="folder-icon-' + esc(folderId) + '" style="font-size:22px;color:#10b981;"></i>' +
            '<div>' +
              '<div style="font-size:15px;font-weight:800;color:#ffffff;display:flex;align-items:center;gap:8px;">' + esc(group.farm_name) +
                (group.owner_name !== '—' ? '<span style="background:rgba(255,255,255,0.15);color:#e2e8f0;font-size:11px;font-weight:700;padding:2px 8px;border-radius:10px;display:inline-flex;align-items:center;gap:4px;"><i data-lucide="user" class="lucide-sm"></i> ' + esc(group.owner_name) + '</span>' : '') +
              '</div>' +
              '<div class="tabular-nums" style="font-size:12px;color:#94a3b8;margin-top:2px;">Tổng quy mô: <strong>' + total + ' cây trồng</strong></div>' +
            '</div>' +
          '</div>' +
          '<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">' +
            '<div class="tabular-nums" style="display:flex;gap:6px;font-size:11px;font-weight:700;">' +
              '<span style="background:#ecfdf5;color:#047857;padding:3px 10px;border-radius:12px;display:inline-flex;align-items:center;gap:4px;"><i data-lucide="check-circle-2" class="lucide-sm"></i> Tốt: ' + totHealthy + '</span>' +
              (totWatch > 0 ? '<span style="background:#fffbeb;color:#b45309;padding:3px 10px;border-radius:12px;display:inline-flex;align-items:center;gap:4px;"><i data-lucide="alert-triangle" class="lucide-sm"></i> Cần chú ý: ' + totWatch + '</span>' : '') +
              (totSick > 0 ? '<span style="background:#fef2f2;color:#b91c1c;padding:3px 10px;border-radius:12px;display:inline-flex;align-items:center;gap:4px;"><i data-lucide="shield-alert" class="lucide-sm"></i> Bệnh: ' + totSick + '</span>' : '') +
            '</div>' +
            '<button type="button" class="btn btn-primary btn-sm" data-admin-add-plant="1" data-farm-id="' + esc(group.farm_id || '') + '" style="font-size:12px;padding:5px 12px;"><i data-lucide="plus" class="lucide-sm"></i> Thêm cây</button>' +
            '<i data-lucide="chevron-down" class="lucide-sm" id="folder-arrow-' + esc(folderId) + '" style="color:#94a3b8;transition:transform 0.3s;"></i>' +
          '</div>' +
        '</div>' +
        '<div id="' + esc(folderId) + '" style="display:block;padding:0;border-top:1px solid #e2e8f0;">' +
          '<div class="pb-table-scroll">' +
            '<table class="tabular-nums" style="width:100%;border-collapse:collapse;">' +
              '<thead><tr style="background:#f8fafc;font-size:12px;color:#64748b;text-align:left;">' +
                '<th style="padding:10px 16px;"><label style="display:inline-flex;align-items:center;gap:8px;cursor:pointer;"><input type="checkbox" class="pb-admin-folder-select-all" data-folder-id="' + esc(folderId) + '" aria-label="Chọn tất cả trong trang" style="accent-color:#059669;width:15px;height:15px;cursor:pointer;"><span>Mã cây</span></label></th>' +
                '<th>Loại &amp; Giống</th><th>Sức khỏe</th><th>Tuổi cây</th><th>Vị trí GPS</th><th style="width:170px;text-align:center;">Thao tác</th>' +
              '</tr></thead>' +
              '<tbody>' + rowsHtml + '</tbody>' +
            '</table>' +
          '</div>' +
          '<div class="pb-folder-pagination" style="background:#f8fafc;border-top:1px solid #e2e8f0;padding:10px 16px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">' +
            '<div class="tabular-nums" style="font-size:12px;font-weight:600;color:#64748b;">Hiển thị ' + (startIdx + 1) + ' - ' + (startIdx + pageItems.length) + ' / ' + total + ' cây (Trang ' + curPage + '/' + totalPages + ')</div>' +
            '<div class="pb-folder-pager-btns" data-folder-id="' + esc(folderId) + '" style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;"></div>' +
          '</div>' +
        '</div>' +
      '</div>';
    }).join('');

    groups.forEach(function (group) {
      var folderId = 'farm-folder-content-' + (group.farm_id || '0');
      var pagerEl = container.querySelector('.pb-folder-pager-btns[data-folder-id="' + folderId + '"]');
      var totalPages = Math.ceil(group.plants.length / PAGE_SIZE) || 1;
      if (pagerEl && tableUi) {
        tableUi.renderPagination(pagerEl, folderPages.get(folderId) || 1, totalPages, function (nextPage) {
          folderPages.set(folderId, nextPage);
          renderFolderGroups(container, groups, opts);
        });
      }
    });

    if (tableUi) tableUi.bindCopyControls(container);
    if (root.PBAdminPlantsBulk) {
      root.PBAdminPlantsBulk.bindSelectionEvents(container, opts);
      root.PBAdminPlantsBulk.syncDock(container, opts);
    }
    if (root.lucide) root.lucide.createIcons();
  }

  function renderPlants(container, plants, opts) {
    if (!container) return;
    if (!plants || !plants.length) {
      if (root.PBAdminPlantsBulk) { root.PBAdminPlantsBulk.setPlants([]); root.PBAdminPlantsBulk.clearSelection(container); }
      container.innerHTML = '<div class="empty-state" style="padding:40px;background:#ffffff;border-radius:14px;border:1px solid #e2e8f0;text-align:center;"><i data-lucide="sprout" class="lucide-sm" style="font-size:36px;color:#94a3b8;margin-bottom:10px;"></i><p style="font-size:14px;font-weight:700;color:#475569;">Không tìm thấy cây trồng phù hợp.</p></div>';
      if (root.lucide) root.lucide.createIcons();
      return;
    }

    if (root.PBAdminPlantsBulk) root.PBAdminPlantsBulk.setPlants(plants);
    var grouped = {};
    plants.forEach(function (p) {
      var key = p.farm_id ? ('farm_' + p.farm_id) : 'unassigned';
      if (!grouped[key]) grouped[key] = { farm_id: p.farm_id, farm_name: p.farm_name || 'Cây trồng tự do (Chưa gán trang trại)', owner_name: p.farm_owner_name || '—', plants: [] };
      grouped[key].plants.push(p);
    });
    var groups = Object.values(grouped);

    container.__pbFolderOpts = opts;
    if (!container.dataset || container.dataset.pbAdminPlantsClickBound !== '1') {
      if (container.dataset) container.dataset.pbAdminPlantsClickBound = '1';
      container.addEventListener('click', function (e) {
        var curOpts = container.__pbFolderOpts || opts;
        var addBtn = e.target && e.target.closest ? e.target.closest('[data-admin-add-plant]') : null;
        if (addBtn) {
          e.stopPropagation();
          var fid = addBtn.getAttribute('data-farm-id');
          if (typeof curOpts.onAddPlant === 'function') curOpts.onAddPlant(fid ? Number(fid) : null);
          return;
        }
        var actBtn = e.target && e.target.closest ? e.target.closest('[data-admin-plant-action]') : null;
        if (actBtn) {
          var action = actBtn.getAttribute('data-admin-plant-action');
          var id = Number(actBtn.getAttribute('data-plant-id'));
          if (action === 'edit' && typeof curOpts.onEditPlant === 'function') curOpts.onEditPlant(id);
          if (action === 'delete' && typeof curOpts.onDeletePlant === 'function') curOpts.onDeletePlant(id, actBtn.getAttribute('data-plant-name') || '');
          return;
        }
        var toggleHdr = e.target && e.target.closest ? e.target.closest('[data-folder-toggle]') : null;
        if (toggleHdr) toggleFolderDom(toggleHdr.getAttribute('data-folder-toggle'));
      });
    }
    renderFolderGroups(container, groups, opts);
  }

  root.PBAdminPlantsFolder = { toggleFolderDom: toggleFolderDom, renderPlants: renderPlants };
})(typeof window !== 'undefined' ? window : globalThis);
