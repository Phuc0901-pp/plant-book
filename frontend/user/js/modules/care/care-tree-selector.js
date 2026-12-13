(function (root) {
  function syncChipStyle(cb) {
    var label = cb && cb.closest ? cb.closest('.plant-chip-item') : null;
    if (!label) return;
    if (cb.checked) {
      label.style.borderColor = '#22c55e';
      label.style.backgroundColor = '#f0fdf4';
      label.style.boxShadow = '0 2px 6px rgba(34, 197, 94, 0.15)';
    } else {
      label.style.borderColor = '#cbd5e1';
      label.style.backgroundColor = '#ffffff';
      label.style.boxShadow = 'none';
    }
  }

  function updateSelectedCount() {
    var checkboxes = document.querySelectorAll('.c-plant-checkbox:checked');
    var count = checkboxes.length;
    var countEl = document.getElementById('c-selected-count-number');
    var wrapEl = document.getElementById('c-selected-trees-count');
    if (countEl && wrapEl) {
      countEl.textContent = count;
      wrapEl.style.display = count > 0 ? 'flex' : 'none';
    }
    if (typeof root.calculateWaterCostPreview === 'function') root.calculateWaterCostPreview();
    if (typeof root.calculateCareSupplyCostPreview === 'function') root.calculateCareSupplyCostPreview();
    if (typeof root.calculateLaborCostPreview === 'function') root.calculateLaborCostPreview();
    if (typeof root.calculateFruitAuditPreview === 'function') root.calculateFruitAuditPreview();
    if (typeof root.calculateHarvestEconomicsPreview === 'function') root.calculateHarvestEconomicsPreview();
  }

  function toggleSelectAllPlants(masterCb) {
    document.querySelectorAll('.c-plant-checkbox').forEach(function (cb) {
      cb.checked = masterCb.checked;
    });
  }

  function toggleFarmSelectAll(masterCb, farmId) {
    document.querySelectorAll('.c-plant-checkbox-farm-' + farmId).forEach(function (cb) {
      cb.checked = masterCb.checked;
      syncChipStyle(cb);
    });
    updateSelectedCount();
  }

  function toggleSelectAllGlobal(status) {
    document.querySelectorAll('.c-plant-checkbox').forEach(function (cb) {
      cb.checked = status;
      syncChipStyle(cb);
    });
    document.querySelectorAll('.farm-select-all-cb').forEach(function (fcb) {
      fcb.checked = status;
    });
    updateSelectedCount();
  }

  function bindSelectorEvents(container) {
    if (!container || (container.dataset && container.dataset.pbCareTreesBound === '1')) return;
    if (container.dataset) container.dataset.pbCareTreesBound = '1';
    container.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('[data-care-action="select-all-global"]') : null;
      if (!btn) return;
      toggleSelectAllGlobal(btn.getAttribute('data-status') === 'true');
    });
    container.addEventListener('change', function (e) {
      var t = e.target;
      if (!t || !t.classList) return;
      if (t.classList.contains('farm-select-all-cb')) {
        toggleFarmSelectAll(t, t.getAttribute('data-farm-id'));
      } else if (t.classList.contains('c-plant-checkbox')) {
        updateSelectedCount();
        syncChipStyle(t);
      }
    });
  }

  function renderMultiTreeSelector(checkboxListEl, multiEl, plants, preselectedPlantId, escFn) {
    if (!multiEl || !checkboxListEl) return;
    var helpers = root.PBCareHelpers;
    var esc = typeof escFn === 'function' ? escFn : (helpers ? helpers.escFallback : function (v) { return String(v || ''); });
    var plantsByFarm = {};
    (plants || []).forEach(function (p) {
      var farmId = p.farm_id || 0;
      var farmName = p.farm_name || 'Khác';
      if (!plantsByFarm[farmId]) plantsByFarm[farmId] = { name: farmName, list: [] };
      plantsByFarm[farmId].list.push(p);
    });

    root.toggleFarmSelectAll = toggleFarmSelectAll;
    root.toggleSelectAllGlobal = toggleSelectAllGlobal;
    root.syncChipStyle = syncChipStyle;
    root.updateSelectedCount = updateSelectedCount;

    var totalPlantsCount = (plants || []).length;
    var html = '';
    if (totalPlantsCount === 0) {
      var farm = typeof root.getActiveFarm === 'function'
        ? (root.getActiveFarm() || {})
        : (root._allFarmsCache && root._allFarmsCache.length ? root._allFarmsCache[0] : {});
      var farmName = farm.name || 'Trang trại Nông hộ';
      var count = farm.plant_count || farm.total_plants || 0;
      html = '<div style="background:#ecfdf5; border:1.5px solid #a7f3d0; border-radius:12px; padding:16px; text-align:center; box-shadow:0 4px 12px rgba(5,150,105,0.08);">' +
        '<div style="font-size:15px; font-weight:800; color:#047857; margin-bottom:6px; display:flex; align-items:center; justify-content:center; gap:8px;">' +
        '<i data-lucide="home" class="lucide-sm"></i> PHẠM VI: TOÀN VƯỜN — ' + esc(farmName) + '</div>' +
        '<div style="font-size:13px; color:#065f46; font-weight:600;">Áp dụng nhật ký chăm sóc cho tổng số <strong style="color:#047857; font-size:15px; text-decoration:underline;">' + count + ' cây trồng</strong> trong trang trại.</div></div>';
    } else {
      html = '<div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:12px; padding-bottom:8px; border-bottom:1px solid #e2e8f0;">' +
        '<span style="font-size:12px; font-weight:700; color:#475569; text-transform:uppercase; letter-spacing:0.5px;">Danh sách Cây trồng (' + totalPlantsCount + ')</span>' +
        '<div style="display:flex; gap:6px;">' +
        '<button type="button" data-care-action="select-all-global" data-status="true" style="padding:4px 10px; font-size:11px; font-weight:700; color:#166534; background:#dcfce7; border:1px solid #86efac; border-radius:6px; cursor:pointer;"><i data-lucide="check-check" class="lucide-sm"></i> Chọn tất cả</button>' +
        '<button type="button" data-care-action="select-all-global" data-status="false" style="padding:4px 10px; font-size:11px; font-weight:700; color:#475569; background:#f1f5f9; border:1px solid #cbd5e1; border-radius:6px; cursor:pointer;"><i data-lucide="x" class="lucide-sm"></i> Bỏ chọn</button>' +
        '</div></div>';
    }

    Object.keys(plantsByFarm).forEach(function (farmId) {
      var group = plantsByFarm[farmId];
      html += '<div style="margin-bottom: 12px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px; box-shadow: 0 1px 3px rgba(0,0,0,0.03);">' +
        '<div style="font-weight: 700; font-size: 13px; color: #15803d; display: flex; align-items: center; justify-content: space-between; padding-bottom: 8px; border-bottom: 1px solid #f1f5f9; margin-bottom: 8px;">' +
        '<span style="display:flex; align-items:center; gap:6px;"><i data-lucide="trees" class="lucide-sm" style="color:#22c55e;"></i> Vườn: ' + esc(group.name) + ' (' + group.list.length + ' cây)</span>' +
        '<label style="display: flex; align-items: center; gap: 6px; cursor: pointer; font-size: 11px; font-weight: 600; color: #475569; margin: 0; background: #f8fafc; padding: 3px 8px; border-radius: 6px; border: 1px solid #cbd5e1;">' +
        '<input type="checkbox" class="farm-select-all-cb" data-farm-id="' + esc(farmId) + '" style="accent-color: #22c55e; cursor: pointer;"' + (!preselectedPlantId ? ' checked' : '') + '> Chọn cả vườn</label></div>' +
        '<div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); gap: 8px;">' +
        group.list.map(function (p) {
          var isChecked = (!preselectedPlantId) || (p.id == preselectedPlantId);
          return '<label for="chk-plant-' + p.id + '" class="plant-chip-item" style="display: flex; align-items: center; gap: 8px; padding: 7px 10px; background: ' + (isChecked ? '#f0fdf4' : '#ffffff') + '; border: 1.5px solid ' + (isChecked ? '#22c55e' : '#cbd5e1') + '; border-radius: 8px; cursor: pointer; transition: all 0.15s ease; user-select: none;">' +
            '<input type="checkbox" class="c-plant-checkbox c-plant-checkbox-farm-' + esc(farmId) + '" value="' + p.id + '" data-code="' + esc(p.tree_code || p.id) + '" id="chk-plant-' + p.id + '"' + (isChecked ? ' checked' : '') + ' style="accent-color: #22c55e; width: 15px; height: 15px; cursor: pointer; flex-shrink:0;">' +
            '<div style="display: flex; flex-direction: column; min-width: 0;">' +
            '<span style="font-size: 12px; font-weight: 700; color: #1e293b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">Cây ' + esc(p.tree_code || p.id) + '</span>' +
            '<span style="font-size: 10px; color: #64748b; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">' + esc(p.plant_type) + '</span></div></label>';
        }).join('') + '</div></div>';
    });

    checkboxListEl.innerHTML = html || '<div style="font-size:13px; color:var(--text-muted);">Không có cây trồng nào.</div>';
    bindSelectorEvents(checkboxListEl);
    multiEl.style.display = 'block';
    updateSelectedCount();
    if (root.lucide && typeof root.lucide.createIcons === 'function') root.lucide.createIcons();
  }

  function collectSelectedPlants(allPlantsCount) {
    var multiEl = document.getElementById('c-plant-multi-select');
    var isMulti = multiEl && multiEl.style.display === 'block';
    var selected = [];
    if (isMulti) {
      document.querySelectorAll('.c-plant-checkbox:checked').forEach(function (cb) {
        selected.push({ id: parseInt(cb.value, 10), treeCode: cb.getAttribute('data-code') || cb.value });
      });
    } else {
      var singleId = (document.getElementById('c-plant-id') || {}).value;
      if (singleId) selected.push({ id: parseInt(singleId, 10), treeCode: root._activePlantTreeCode || singleId });
    }
    if (allPlantsCount === 0 && selected.length === 0) {
      var activeFarm = typeof root.getActiveFarm === 'function' ? root.getActiveFarm() : null;
      var farmName = activeFarm ? activeFarm.name : 'Toàn vườn';
      selected.push({ id: 0, treeCode: 'Toàn vườn (' + farmName + ')' });
    }
    return selected;
  }

  root.PBCareTreeSelector = {
    syncChipStyle: syncChipStyle,
    updateSelectedCount: updateSelectedCount,
    toggleSelectAllPlants: toggleSelectAllPlants,
    toggleFarmSelectAll: toggleFarmSelectAll,
    toggleSelectAllGlobal: toggleSelectAllGlobal,
    renderMultiTreeSelector: renderMultiTreeSelector,
    collectSelectedPlants: collectSelectedPlants
  };
})(typeof window !== 'undefined' ? window : globalThis);
