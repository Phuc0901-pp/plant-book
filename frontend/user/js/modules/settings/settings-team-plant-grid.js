(function (root) {
  function _bindPickerEvents(plotChipsEl, gridEl, deps) {
    var picker = root.PBSettingsTeamPlantPicker;
    if (plotChipsEl && (!plotChipsEl.dataset || plotChipsEl.dataset.pbPlotBound !== '1')) {
      if (plotChipsEl.dataset) plotChipsEl.dataset.pbPlotBound = '1';
      plotChipsEl.addEventListener('click', function (e) {
        var btn = e.target && e.target.closest ? e.target.closest('[data-plot-name]') : null;
        if (btn && picker) picker.togglePlotPlantsForMember(btn.getAttribute('data-plot-name'), deps);
      });
    }
    if (gridEl && (!gridEl.dataset || gridEl.dataset.pbGridBound !== '1')) {
      if (gridEl.dataset) gridEl.dataset.pbGridBound = '1';
      gridEl.addEventListener('click', function (e) {
        var card = e.target && e.target.closest ? e.target.closest('[data-plant-id]') : null;
        if (card && picker) picker.toggleSinglePlantForMember(Number(card.getAttribute('data-plant-id')), deps);
      });
    }
  }

  function _renderPlotChips(plotWrap, plotChipsEl, farmPlants, selectedSet, teamMod, h, escFn) {
    if (!plotWrap || !plotChipsEl) return;
    var plotGroups = new Map();
    farmPlants.forEach(function (p) {
      var plotName = teamMod.extractPlotLabel(p);
      if (!plotGroups.has(plotName)) plotGroups.set(plotName, []);
      plotGroups.get(plotName).push(p);
    });
    if (plotGroups.size === 0) { plotWrap.style.display = 'none'; return; }
    plotWrap.style.display = 'block';
    plotChipsEl.innerHTML = Array.from(plotGroups.entries()).map(function (entry) {
      var plotName = entry[0], pList = entry[1];
      var selCount = pList.filter(function (p) { return selectedSet.has(Number(p.id)); }).length;
      var allSel = selCount === pList.length && pList.length > 0;
      var someSel = selCount > 0 && !allSel;
      return '<button type="button" data-plot-name="' + h.escHtml(plotName, escFn) + '" style="padding:5px 11px; border-radius:999px; font-size:11.5px; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; gap:5px; transition:all 0.15s; border:1.5px solid ' + (allSel ? '#059669' : (someSel ? '#0284c7' : '#cbd5e1')) + '; background:' + (allSel ? '#059669' : (someSel ? '#e0f2fe' : '#ffffff')) + '; color:' + (allSel ? '#ffffff' : (someSel ? '#0369a1' : '#334155')) + ';"><i data-lucide="' + (allSel ? 'check-circle-2' : 'layers') + '" class="lucide-xs"></i><span>' + h.escHtml(plotName, escFn) + '</span><span style="font-size:10.5px; opacity:0.88;">(' + selCount + '/' + pList.length + ')</span></button>';
    }).join('');
  }

  function renderTeamMemberPlantGrid(selectedSet, deps) {
    var h = root.PBSettingsHelpers;
    var teamMod = root.PBSettingsTeamList;
    var escFn = deps && deps.esc;
    var farmSel = document.getElementById('team-member-farm-id');
    var gridEl = document.getElementById('team-member-plants-grid');
    var countEl = document.getElementById('team-member-selected-plants-count');
    var plotWrap = document.getElementById('team-member-plot-chips-wrap');
    var plotChipsEl = document.getElementById('team-member-plot-chips');
    var searchInput = document.getElementById('team-member-plant-search');
    var editIdEl = document.getElementById('team-member-edit-id');
    var editMemberId = Number((editIdEl && editIdEl.value) || 0);
    if (!gridEl) return;

    _bindPickerEvents(plotChipsEl, gridEl, deps);
    var farmId = farmSel ? farmSel.value : '';
    var farmPlants = teamMod.getPlantsForSelectedFarm(farmId);
    var selectedInFarmCount = farmPlants.filter(function (p) { return selectedSet.has(Number(p.id)); }).length;
    if (countEl) countEl.textContent = 'Đã chọn ' + selectedInFarmCount + ' / ' + farmPlants.length + ' cây';

    if (farmPlants.length === 0) {
      if (plotWrap) plotWrap.style.display = 'none';
      gridEl.innerHTML = '<div style="grid-column:1 / -1; text-align:center; padding:22px 14px; background:#ffffff; border:1px dashed #cbd5e1; border-radius:10px; color:#64748b; font-size:12.5px;"><i data-lucide="sprout" class="lucide-sm" style="color:#94a3b8; margin-bottom:4px;"></i><div>Trang trại này hiện chưa có cây trồng nào được khởi tạo.</div></div>';
      h.refreshIcons();
      return;
    }

    _renderPlotChips(plotWrap, plotChipsEl, farmPlants, selectedSet, teamMod, h, escFn);
    var kw = (searchInput ? searchInput.value : '').trim().toLowerCase();
    var filteredPlants = kw ? farmPlants.filter(function (p) {
      return String(p.tree_code || p.id || '').toLowerCase().includes(kw) ||
        String(p.plant_type || '').toLowerCase().includes(kw) ||
        String(p.plant_variety || '').toLowerCase().includes(kw) ||
        String(p.location || '').toLowerCase().includes(kw) ||
        teamMod.extractPlotLabel(p).toLowerCase().includes(kw);
    }) : farmPlants;

    if (filteredPlants.length === 0) {
      gridEl.innerHTML = '<div style="grid-column:1 / -1; text-align:center; padding:18px; color:#64748b; font-size:12px;">Không tìm thấy cây trồng nào khớp với từ khóa "' + h.escHtml(kw, escFn) + '".</div>';
      return;
    }

    gridEl.innerHTML = filteredPlants.map(function (p, idx) {
      var pid = Number(p.id);
      var isChecked = selectedSet.has(pid);
      var codeLabel = p.tree_code ? '#' + p.tree_code : '#Cây-' + (idx + 1);
      var plotLabel = teamMod.extractPlotLabel(p);
      var rowLabel = p.row_number ? ' · Hàng ' + p.row_number : '';
      var typeVariety = [p.plant_type || 'Cây trồng', p.plant_variety || ''].filter(Boolean).join(' · ');
      var health = p.health_status || 'Tốt';
      var healthColor = health === 'Tốt' ? '#10b981' : (health.includes('Bệnh') ? '#ef4444' : '#f59e0b');
      var assignedOther = p.assigned_to_user_id && Number(p.assigned_to_user_id) !== editMemberId ? (p.assigned_to_name || ('NV #' + p.assigned_to_user_id)) : null;
      return '<div data-plant-id="' + pid + '" style="cursor:pointer; user-select:none; border-radius:11px; padding:9px 11px; border:' + (isChecked ? '2px solid #059669' : '1.5px solid #e2e8f0') + '; background:' + (isChecked ? '#ecfdf5' : '#ffffff') + '; display:flex; align-items:flex-start; gap:9px; transition:all 0.12s; box-shadow:' + (isChecked ? '0 3px 10px rgba(5,150,105,0.12)' : 'none') + ';">' +
        '<div style="width:20px; height:20px; border-radius:6px; border:1.5px solid ' + (isChecked ? '#059669' : '#cbd5e1') + '; background:' + (isChecked ? '#059669' : '#f8fafc') + '; color:#ffffff; display:flex; align-items:center; justify-content:center; flex-shrink:0; margin-top:1px;">' + (isChecked ? '<i data-lucide="check" class="lucide-xs"></i>' : '') + '</div>' +
        '<div style="min-width:0; flex:1;"><div style="display:flex; justify-content:space-between; align-items:center; gap:4px;"><strong style="font-size:12.5px; font-weight:800; color:' + (isChecked ? '#064e3b' : '#0f172a') + '; font-family:monospace;">' + h.escHtml(codeLabel, escFn) + '</strong><span style="width:7px; height:7px; border-radius:50%; background:' + healthColor + '; flex-shrink:0;" title="Sức khỏe: ' + h.escHtml(health, escFn) + '"></span></div>' +
        '<div style="font-size:11.5px; font-weight:700; color:#334155; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; margin-top:1px;">' + h.escHtml(typeVariety, escFn) + '</div>' +
        '<div style="font-size:10.5px; font-weight:700; color:#0284c7; margin-top:2px;">' + h.escHtml(plotLabel, escFn) + h.escHtml(rowLabel, escFn) + '</div>' +
        (assignedOther ? '<div style="font-size:10px; color:#b45309; background:#fef3c7; padding:1px 5px; border-radius:4px; margin-top:3px; display:inline-block;">Đang giao: ' + h.escHtml(assignedOther, escFn) + '</div>' : '') +
        '</div></div>';
    }).join('');
    h.refreshIcons();
  }

  root.PBSettingsTeamPlantGrid = { renderTeamMemberPlantGrid: renderTeamMemberPlantGrid };
})(typeof window !== 'undefined' ? window : globalThis);
