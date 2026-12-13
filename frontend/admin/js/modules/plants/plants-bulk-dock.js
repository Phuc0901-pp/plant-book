(function (root) {
  var selectedIds = new Set();
  var plantsMap = new Map();

  function setPlants(plants) {
    plantsMap.clear();
    (Array.isArray(plants) ? plants : []).forEach(function (p) {
      if (p && p.id != null) plantsMap.set(String(p.id), p);
    });
  }

  function isSelected(id) { return selectedIds.has(String(id)); }
  function getSelectedIds() { return Array.from(selectedIds); }

  function syncMasterCheckboxes(scope) {
    if (!scope || !scope.querySelectorAll) return;
    scope.querySelectorAll('.pb-admin-folder-select-all').forEach(function (master) {
      var fid = master.getAttribute('data-folder-id');
      var boxes = scope.querySelectorAll('.pb-admin-plant-cb[data-folder-id="' + fid + '"]');
      if (!boxes.length) { master.checked = false; master.indeterminate = false; return; }
      var count = 0;
      boxes.forEach(function (cb) { if (cb.checked) count++; });
      master.checked = count === boxes.length;
      master.indeterminate = count > 0 && count < boxes.length;
    });
  }

  function syncCheckboxes(scope) {
    var host = scope || document;
    if (!host.querySelectorAll) return;
    host.querySelectorAll('.pb-admin-plant-cb').forEach(function (cb) {
      var id = cb.getAttribute('data-plant-id');
      cb.checked = !!(id && selectedIds.has(String(id)));
    });
    syncMasterCheckboxes(host);
  }

  function csvCell(val) {
    var s = String(val == null ? '' : val);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }

  function exportSelectedCsv(ids) {
    var items = ids.map(function (id) { return plantsMap.get(String(id)); }).filter(Boolean);
    if (!items.length) return;
    var headers = ['ID', 'Mã cây', 'Loại cây', 'Giống', 'Sức khỏe', 'Tuổi cây', 'NFC UID', 'Vĩ độ', 'Kinh độ', 'Trang trại'];
    var rows = [headers.map(csvCell).join(',')].concat(items.map(function (p) {
      return [
        p.id, p.tree_code || p.id, p.plant_type || '', p.plant_variety || '',
        p.health_status || '', p.plant_age || '', p.nfc_uid || '',
        p.latitude != null ? p.latitude : '', p.longitude != null ? p.longitude : '', p.farm_name || ''
      ].map(csvCell).join(',');
    }));
    var blob = new Blob(['\uFEFF' + rows.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'Admin_Danh_Sach_Cay_' + items.length + '.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    if (typeof root.toast === 'function') root.toast('Đã xuất ' + items.length + ' cây ra file CSV!', 'success');
  }

  function copySelectedLinks(ids, buildUrlsFn) {
    var urls = ids.map(function (id) {
      var p = plantsMap.get(String(id));
      if (!p) return '';
      if (typeof buildUrlsFn === 'function') {
        var u = buildUrlsFn(p);
        return u.gs1CopyUrl || u.nfcUrl || u.publicUrl;
      }
      return p.public_slug ? (root.location.origin + '/plant/' + p.public_slug) : '';
    }).filter(Boolean);
    if (!urls.length) {
      if (typeof root.toast === 'function') root.toast('Các cây đã chọn chưa có đường dẫn công khai.', 'warning');
      return;
    }
    var payload = urls.join('\n');
    if (root.LucianCopy008 && typeof root.LucianCopy008.copy === 'function') root.LucianCopy008.copy(payload, null);
    else if (root.navigator && root.navigator.clipboard && root.navigator.clipboard.writeText) root.navigator.clipboard.writeText(payload).catch(function () {});
    if (typeof root.toast === 'function') root.toast('Đã sao chép ' + urls.length + ' liên kết GS1 / NFC!', 'success');
  }

  function clearSelection(scope) {
    selectedIds.clear();
    syncCheckboxes(scope);
    if (root.LucianBulk178 && typeof root.LucianBulk178.clear === 'function') root.LucianBulk178.clear();
  }

  function syncDock(scope, ctx) {
    syncCheckboxes(scope);
    var ids = getSelectedIds();
    var count = ids.length;
    if (!root.LucianBulk178) return;
    if (count <= 0) {
      if (typeof root.LucianBulk178.clear === 'function') root.LucianBulk178.clear();
      return;
    }
    var cfg = ctx || {};
    var actions = [
      { label: 'Copy Link / GS1', variant: 'primary', onClick: function () { copySelectedLinks(ids, cfg.buildPlantUrls); } },
      { label: 'Xuất CSV (' + count + ')', onClick: function () { exportSelectedCsv(ids); } },
      {
        label: 'Gán NFC thực địa',
        onClick: function () {
          var first = plantsMap.get(String(ids[0]));
          if (typeof root.openFieldTaggingModal === 'function') root.openFieldTaggingModal(first ? first.farm_id : null);
        }
      }
    ];
    if (typeof cfg.onBatchDelete === 'function') {
      actions.push({ label: 'Xóa (' + count + ')', variant: 'danger', onClick: function () { cfg.onBatchDelete(ids); } });
    }
    root.LucianBulk178.update({ count: count, label: count + ' cây đã chọn', actions: actions, onClear: function () { clearSelection(scope); } });
  }

  function bindSelectionEvents(container, ctx) {
    if (!container) return;
    container.__pbBulkCtx = ctx;
    if (container.dataset && container.dataset.pbAdminBulkBound === '1') return;
    if (container.dataset) container.dataset.pbAdminBulkBound = '1';
    container.addEventListener('change', function (e) {
      var curCtx = container.__pbBulkCtx || ctx;
      var cb = e.target && e.target.closest ? e.target.closest('.pb-admin-plant-cb') : null;
      if (cb) {
        var pid = cb.getAttribute('data-plant-id');
        if (pid) {
          if (cb.checked) selectedIds.add(String(pid));
          else selectedIds.delete(String(pid));
          syncDock(container, curCtx);
        }
        return;
      }
      var master = e.target && e.target.closest ? e.target.closest('.pb-admin-folder-select-all') : null;
      if (master) {
        var fid = master.getAttribute('data-folder-id');
        container.querySelectorAll('.pb-admin-plant-cb[data-folder-id="' + fid + '"]').forEach(function (rowCb) {
          var id = rowCb.getAttribute('data-plant-id');
          if (!id) return;
          if (master.checked) selectedIds.add(String(id));
          else selectedIds.delete(String(id));
        });
        syncDock(container, curCtx);
      }
    });
  }

  root.PBAdminPlantsBulk = {
    setPlants: setPlants,
    isSelected: isSelected,
    getSelectedIds: getSelectedIds,
    clearSelection: clearSelection,
    syncCheckboxes: syncCheckboxes,
    syncDock: syncDock,
    bindSelectionEvents: bindSelectionEvents
  };
})(typeof window !== 'undefined' ? window : globalThis);
