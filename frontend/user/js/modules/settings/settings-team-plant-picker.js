(function (root) {
  var _selectedPlantIdsForMember = new Set();

  function resetSelectedPlantIds() { _selectedPlantIdsForMember = new Set(); }
  function addSelectedPlantId(id) { if (id) _selectedPlantIdsForMember.add(Number(id)); }
  function getSelectedPlantIds() { return _selectedPlantIdsForMember; }

  function renderTeamMemberPlantGrid(deps) {
    if (root.PBSettingsTeamPlantGrid) {
      root.PBSettingsTeamPlantGrid.renderTeamMemberPlantGrid(_selectedPlantIdsForMember, deps);
    }
  }

  async function onTeamMemberFarmOrScopeChange(deps) {
    var teamMod = root.PBSettingsTeamList;
    var scopeSel = document.getElementById('team-member-plant-scope');
    var farmSel = document.getElementById('team-member-farm-id');
    var pickerBox = document.getElementById('team-member-plant-picker-box');
    var btnAll = document.getElementById('btn-scope-all');
    var btnAssigned = document.getElementById('btn-scope-assigned');
    var scope = scopeSel ? scopeSel.value : 'all';
    var farmId = farmSel ? farmSel.value : '';
    if (btnAll && btnAssigned) {
      if (scope === 'assigned') {
        btnAssigned.style.background = '#059669'; btnAssigned.style.color = '#ffffff'; btnAssigned.style.boxShadow = '0 2px 8px rgba(5,150,105,0.28)';
        btnAll.style.background = 'transparent'; btnAll.style.color = '#475569'; btnAll.style.boxShadow = 'none';
      } else {
        btnAll.style.background = '#ffffff'; btnAll.style.color = '#065f46'; btnAll.style.boxShadow = '0 1px 3px rgba(0,0,0,0.08)';
        btnAssigned.style.background = 'transparent'; btnAssigned.style.color = '#475569'; btnAssigned.style.boxShadow = 'none';
      }
    }
    if (!pickerBox) return;
    if (scope !== 'assigned') { pickerBox.style.display = 'none'; return; }
    pickerBox.style.display = 'block';
    var cached = teamMod.getTeamData();
    var farmPlants = teamMod.getPlantsForSelectedFarm(farmId);
    if (farmPlants.length === 0 && farmId && deps && deps.api) {
      try {
        var fetched = await deps.api('/plants?farm_id=' + encodeURIComponent(farmId));
        if (Array.isArray(fetched) && fetched.length > 0) {
          var existingIds = new Set((cached.plants || []).map(function (p) { return Number(p.id); }));
          fetched.forEach(function (p) {
            if (!existingIds.has(Number(p.id))) {
              if (!Array.isArray(cached.plants)) cached.plants = [];
              cached.plants.push(p);
            }
          });
        }
      } catch (_) {}
    }
    renderTeamMemberPlantGrid(deps);
  }

  function toggleSinglePlantForMember(plantId, deps) {
    var pid = Number(plantId);
    if (_selectedPlantIdsForMember.has(pid)) _selectedPlantIdsForMember.delete(pid);
    else _selectedPlantIdsForMember.add(pid);
    renderTeamMemberPlantGrid(deps);
  }

  function togglePlotPlantsForMember(plotName, deps) {
    var teamMod = root.PBSettingsTeamList;
    var farmSel = document.getElementById('team-member-farm-id');
    var farmPlants = teamMod.getPlantsForSelectedFarm(farmSel ? farmSel.value : '');
    var plotPlants = farmPlants.filter(function (p) { return teamMod.extractPlotLabel(p) === plotName; });
    if (plotPlants.length === 0) return;
    var allSelected = plotPlants.every(function (p) { return _selectedPlantIdsForMember.has(Number(p.id)); });
    plotPlants.forEach(function (p) {
      var pid = Number(p.id);
      if (allSelected) _selectedPlantIdsForMember.delete(pid);
      else _selectedPlantIdsForMember.add(pid);
    });
    renderTeamMemberPlantGrid(deps);
  }

  function selectAllFarmPlantsForMember(selectAll, deps) {
    var teamMod = root.PBSettingsTeamList;
    var farmSel = document.getElementById('team-member-farm-id');
    var farmPlants = teamMod.getPlantsForSelectedFarm(farmSel ? farmSel.value : '');
    farmPlants.forEach(function (p) {
      var pid = Number(p.id);
      if (selectAll !== false) _selectedPlantIdsForMember.add(pid);
      else _selectedPlantIdsForMember.delete(pid);
    });
    renderTeamMemberPlantGrid(deps);
  }

  function selectFarmPlantRangeForMember(deps) {
    var h = root.PBSettingsHelpers;
    var teamMod = root.PBSettingsTeamList;
    var fromVal = parseInt(h.getVal('team-member-range-from'), 10);
    var toVal = parseInt(h.getVal('team-member-range-to'), 10);
    if (isNaN(fromVal) || isNaN(toVal) || fromVal > toVal) {
      h.notify(deps, 'Vui lòng nhập dải STT hợp lệ (VD: Từ 1 đến 20).', 'error');
      return;
    }
    var farmSel = document.getElementById('team-member-farm-id');
    var farmPlants = teamMod.getPlantsForSelectedFarm(farmSel ? farmSel.value : '');
    var matched = 0;
    farmPlants.forEach(function (p, index) {
      var stt = index + 1;
      var codeNum = p.tree_code && /^\d+$/.test(String(p.tree_code).trim()) ? parseInt(String(p.tree_code).trim(), 10) : null;
      if ((stt >= fromVal && stt <= toVal) || (codeNum !== null && codeNum >= fromVal && codeNum <= toVal)) {
        _selectedPlantIdsForMember.add(Number(p.id));
        matched++;
      }
    });
    renderTeamMemberPlantGrid(deps);
    h.notify(deps, 'Đã tích chọn ' + matched + ' cây trong dải [' + fromVal + ' - ' + toVal + '].', 'success');
  }

  root.PBSettingsTeamPlantPicker = {
    resetSelectedPlantIds: resetSelectedPlantIds,
    addSelectedPlantId: addSelectedPlantId,
    getSelectedPlantIds: getSelectedPlantIds,
    onTeamMemberFarmOrScopeChange: onTeamMemberFarmOrScopeChange,
    renderTeamMemberPlantGrid: renderTeamMemberPlantGrid,
    toggleSinglePlantForMember: toggleSinglePlantForMember,
    togglePlotPlantsForMember: togglePlotPlantsForMember,
    selectAllFarmPlantsForMember: selectAllFarmPlantsForMember,
    selectFarmPlantRangeForMember: selectFarmPlantRangeForMember
  };
})(typeof window !== 'undefined' ? window : globalThis);
