(function (root) {
  function openCsvImportModalDom(activeFarmId, schemasCache, escFn) {
    if (!activeFarmId) {
      if (typeof root.toast === 'function') root.toast('Vui lòng chọn trang trại trước!', 'error');
      return;
    }
    var setVal = function (id, v) { var el = document.getElementById(id); if (el) el.value = v; };
    setVal('csv-file-input', '');
    setVal('csv-plant-type', '');
    setVal('csv-plant-variety', '');
    setVal('csv-plant-age', '');
    setVal('csv-health-status', 'Tốt');
    setVal('csv-is-public', 'true');
    var schemaSelect = document.getElementById('csv-schema-id');
    if (schemaSelect) {
      var list = Array.isArray(schemasCache) ? schemasCache : [];
      schemaSelect.innerHTML = '<option value="">— Không dùng schema —</option>' +
        list.map(function (s) { return '<option value="' + s.id + '">' + escFn(s.name) + '</option>'; }).join('');
    }
    var prevSec = document.getElementById('csv-preview-section');
    var tbody = document.getElementById('csv-preview-table-body');
    var btn = document.getElementById('csv-import-submit-btn');
    if (prevSec) prevSec.style.display = 'none';
    if (tbody) tbody.innerHTML = '';
    if (btn) btn.disabled = true;
    root._parsedCsvItems = [];
    var modal = document.getElementById('csv-import-modal');
    if (modal) modal.style.display = 'flex';
  }

  function closeCsvImportModalDom() {
    var modal = document.getElementById('csv-import-modal');
    if (modal) modal.style.display = 'none';
    root._parsedCsvItems = [];
  }

  function handleCsvFileChange(e, parseFn, escFn) {
    var file = e && e.target && e.target.files ? e.target.files[0] : null;
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function (evt) {
      var items = typeof parseFn === 'function' ? parseFn(evt.target.result) : [];
      var prevSec = document.getElementById('csv-preview-section');
      var btn = document.getElementById('csv-import-submit-btn');
      if (!items.length) {
        if (prevSec) prevSec.style.display = 'none';
        if (btn) btn.disabled = true;
        root._parsedCsvItems = [];
        return;
      }
      root._parsedCsvItems = items;
      var cnt = document.getElementById('csv-preview-count');
      if (cnt) cnt.textContent = items.length;
      var tbody = document.getElementById('csv-preview-table-body');
      if (tbody) {
        if (root.PBAdminPlantsTable) root.PBAdminPlantsTable.ensureTableChrome(tbody);
        tbody.innerHTML = items.map(function (item) {
          return '<tr><td class="tabular-nums" style="padding:4px 6px;">' + escFn(item.stt) + '</td>' +
            '<td class="tabular-nums" style="padding:4px 6px;">' + item.e.toFixed(6) + '</td>' +
            '<td class="tabular-nums" style="padding:4px 6px;">' + item.n.toFixed(6) + '</td></tr>';
        }).join('');
      }
      if (prevSec) prevSec.style.display = 'block';
      if (btn) btn.disabled = false;
    };
    reader.readAsText(file);
  }

  async function submitCsvImportFlow(opts) {
    var val = function (id) { var el = document.getElementById(id); return el ? el.value : ''; };
    var plantType = val('csv-plant-type').trim();
    if (!plantType) { if (typeof root.toast === 'function') root.toast('Vui lòng nhập loại cây!', 'error'); return; }
    if (!root._parsedCsvItems || !root._parsedCsvItems.length) {
      if (typeof root.toast === 'function') root.toast('Vui lòng chọn file CSV hợp lệ!', 'error');
      return;
    }
    var submitBtn = document.getElementById('csv-import-submit-btn');
    var oldText = submitBtn ? submitBtn.innerHTML : '';
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<i data-lucide="loader-2" class="lucide-spin lucide-sm"></i> Đang import...';
    }
    var body = {
      farm_id: opts.activeFarmId,
      plant_type: plantType,
      plant_variety: val('csv-plant-variety').trim(),
      plant_age: val('csv-plant-age').trim(),
      health_status: val('csv-health-status') || 'Tốt',
      schema_id: val('csv-schema-id') || null,
      is_public: val('csv-is-public') === 'true',
      items: root._parsedCsvItems
    };
    try {
      var res = await opts.api('/plants/batch', { method: 'POST', body: JSON.stringify(body) });
      if (typeof root.toast === 'function') root.toast('Đã import thành công ' + res.count + ' cây vào trang trại!');
      closeCsvImportModalDom();
      if (opts.activeFarmId && typeof opts.onImported === 'function') await opts.onImported(opts.activeFarmId);
    } catch (err) {
      if (typeof root.toast === 'function') root.toast('Lỗi import CSV: ' + err.message, 'error');
    } finally {
      if (submitBtn) { submitBtn.disabled = false; submitBtn.innerHTML = oldText; }
    }
  }

  root.PBAdminPlantsCsvImport = {
    openCsvImportModalDom: openCsvImportModalDom,
    closeCsvImportModalDom: closeCsvImportModalDom,
    handleCsvFileChange: handleCsvFileChange,
    submitCsvImportFlow: submitCsvImportFlow
  };
})(typeof window !== 'undefined' ? window : globalThis);
