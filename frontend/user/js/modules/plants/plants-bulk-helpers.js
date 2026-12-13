(function (root) {
  var selectedIds = new Set();

  function getSelectedIds() {
    return Array.from(selectedIds);
  }

  function isSelected(plantId) {
    return selectedIds.has(String(plantId));
  }

  function syncMasterCheckbox(pageIds) {
    var master = document.getElementById('pb-plants-select-page-cb');
    if (!master) return;
    var ids = Array.isArray(pageIds) ? pageIds.map(String) : [];
    if (!ids.length) {
      master.checked = false;
      master.indeterminate = false;
      return;
    }
    var checkedCount = ids.filter(function (id) { return selectedIds.has(id); }).length;
    master.checked = checkedCount === ids.length;
    master.indeterminate = checkedCount > 0 && checkedCount < ids.length;
  }

  function syncRowCheckboxes() {
    var tbody = document.getElementById('user-plants-table');
    if (!tbody) return;
    var boxes = tbody.querySelectorAll('.pb-plant-bulk-cb');
    var pageIds = [];
    boxes.forEach(function (cb) {
      var id = cb.getAttribute('data-plant-id');
      if (id) {
        pageIds.push(id);
        cb.checked = selectedIds.has(String(id));
      }
    });
    syncMasterCheckbox(pageIds);
  }

  function openBatchCareForSelection() {
    var ids = getSelectedIds();
    if (!ids.length || typeof root.openCareModal !== 'function') return;
    Promise.resolve(root.openCareModal(null, '', '')).then(function () {
      var applySelection = function () {
        var idSet = new Set(ids.map(String));
        var boxes = document.querySelectorAll('.c-plant-checkbox');
        if (!boxes.length) return false;
        boxes.forEach(function (cb) {
          cb.checked = idSet.has(String(cb.value));
          if (typeof root.syncChipStyle === 'function') root.syncChipStyle(cb);
        });
        document.querySelectorAll('.farm-select-all-cb').forEach(function (fcb) { fcb.checked = false; });
        if (typeof root.updateSelectedCount === 'function') root.updateSelectedCount();
        return true;
      };
      if (!applySelection()) setTimeout(applySelection, 120);
    });
  }

  function copySelectedLinks(plantsCache, activeFarmId) {
    var ids = new Set(getSelectedIds());
    var items = (Array.isArray(plantsCache) ? plantsCache : []).filter(function (p) { return ids.has(String(p.id)); });
    var urls = items.map(function (p) {
      if (root.PBPlantsTable && typeof root.PBPlantsTable.resolvePlantUrls === 'function') {
        return root.PBPlantsTable.resolvePlantUrls(p, activeFarmId).copyUrl;
      }
      return p.public_url || '';
    }).filter(Boolean);
    if (!urls.length) {
      if (typeof root.toast === 'function') root.toast('Các cây đã chọn chưa có URL công khai.', 'warning');
      return;
    }
    var payload = urls.join('\n');
    if (root.LucianCopy008 && typeof root.LucianCopy008.copy === 'function') {
      root.LucianCopy008.copy(payload, null);
    } else if (root.navigator && root.navigator.clipboard && root.navigator.clipboard.writeText) {
      root.navigator.clipboard.writeText(payload);
    }
    if (typeof root.toast === 'function') root.toast('Đã sao chép ' + urls.length + ' liên kết cây trồng!', 'success');
  }

  function syncDock(plantsCache, activeFarmId) {
    syncRowCheckboxes();
    var count = selectedIds.size;
    if (!root.LucianBulk178) return;
    if (count <= 0) {
      if (typeof root.LucianBulk178.clear === 'function') root.LucianBulk178.clear();
      return;
    }
    root.LucianBulk178.update({
      count: count,
      label: count + ' cây đã chọn',
      actions: [
        {
          label: 'Ghi nhật ký (' + count + ')',
          variant: 'primary',
          onClick: openBatchCareForSelection
        },
        {
          label: 'Copy Link / GS1',
          onClick: function () { copySelectedLinks(plantsCache, activeFarmId); }
        },
        {
          label: 'Gán NFC thực địa',
          onClick: function () {
            if (typeof root.openFieldTaggingModal === 'function') root.openFieldTaggingModal(activeFarmId || null);
          }
        }
      ],
      onClear: function () { clearSelection(); }
    });
  }

  function toggle(plantId, checked, plantsCache, activeFarmId) {
    if (plantId == null || plantId === '') return;
    var key = String(plantId);
    if (checked) selectedIds.add(key);
    else selectedIds.delete(key);
    syncDock(plantsCache, activeFarmId);
  }

  function selectPage(pageIds, checked, plantsCache, activeFarmId) {
    (Array.isArray(pageIds) ? pageIds : []).forEach(function (id) {
      var key = String(id);
      if (checked) selectedIds.add(key);
      else selectedIds.delete(key);
    });
    syncDock(plantsCache, activeFarmId);
  }

  function clearSelection() {
    selectedIds.clear();
    syncRowCheckboxes();
    if (root.LucianBulk178 && typeof root.LucianBulk178.clear === 'function') {
      root.LucianBulk178.clear();
    }
  }

  function bindTableCheckboxes(tbody, getContext) {
    if (!tbody || (tbody.dataset && tbody.dataset.pbBulkBound === '1')) return;
    if (tbody.dataset) tbody.dataset.pbBulkBound = '1';
    tbody.addEventListener('change', function (e) {
      var cb = e.target && e.target.closest ? e.target.closest('.pb-plant-bulk-cb') : null;
      if (!cb) return;
      var id = cb.getAttribute('data-plant-id');
      var ctx = typeof getContext === 'function' ? getContext() : {};
      toggle(id, cb.checked, ctx.plantsCache, ctx.activeFarmId);
    });
  }

  root.PBPlantsBulk = {
    getSelectedIds: getSelectedIds,
    isSelected: isSelected,
    toggle: toggle,
    selectPage: selectPage,
    clearSelection: clearSelection,
    syncDock: syncDock,
    syncMasterCheckbox: syncMasterCheckbox,
    bindTableCheckboxes: bindTableCheckboxes
  };
})(typeof window !== 'undefined' ? window : globalThis);
