(function (root) {
  function el(id) { return document.getElementById(id); }

  function openCareModal(plantId, treeCode, plantType, logId, deps) {
    var d = deps || {};
    var esc = d.esc || function (v) { return String(v || ''); };
    var toastFn = d.toast || root.toast;
    var logs = typeof d.getLogsCache === 'function' ? d.getLogsCache() : [];
    var plants = root.PBCareHelpers ? root.PBCareHelpers.getPlants(d.getPlantsCache) : [];

    if (typeof d.clearSelectedFiles === 'function') d.clearSelectedFiles();

    var noteEl = el('c-note'), logTypeEl = el('c-log-type'), dateEl = el('c-log-date');
    var titleEl = el('care-modal-title'), saveTextEl = el('care-save-text');
    var displayEl = el('c-plant-display'), selectEl = el('c-plant-id-select'), idEl = el('c-plant-id');
    var multiEl = el('c-plant-multi-select'), checkboxListEl = el('c-plant-checkboxes-list');

    root.toggleSelectAllPlants = function (masterCb) {
      if (root.PBCareTreeSelector) root.PBCareTreeSelector.toggleSelectAllPlants(masterCb);
    };

    if (logId) {
      var log = (logs || []).find(function (l) { return l.id === logId; });
      if (!log) {
        if (typeof toastFn === 'function') toastFn('Không tìm thấy dữ liệu nhật ký này trong bộ nhớ.', 'error');
        return;
      }
      var opEl = el('c-operator-name');
      if (opEl) {
        var cu = root.currentUser || {};
        opEl.value = log.operator_name || cu.full_name || cu.name || cu.email || '';
      }
      root._activeEditLogId = logId;
      root._existingMediaUrls = log.media_urls || [];
      root._activePlantTreeCode = treeCode || log.tree_code || plantId;
      if (titleEl) titleEl.innerHTML = '<i data-lucide="edit" class="lucide-sm" style="color:var(--green)"></i> Chỉnh sửa nhật ký';
      if (saveTextEl) saveTextEl.innerHTML = '<i data-lucide="save" class="lucide-sm"></i> Cập nhật nhật ký';
      if (idEl) idEl.value = plantId || log.plant_id;
      if (displayEl) {
        var plant = plants.find(function (p) { return p.id == (plantId || log.plant_id); });
        displayEl.value = 'Cây ' + (treeCode || log.tree_code || plantId) + (plant && plant.farm_name ? ' - ' + plant.farm_name : '');
        displayEl.style.display = 'block';
      }
      if (selectEl) selectEl.style.display = 'none';
      if (multiEl) multiEl.style.display = 'none';
      var wrapEdit = el('c-selected-trees-count');
      if (wrapEdit) wrapEdit.style.display = 'none';
      if (dateEl) dateEl.value = log.log_date ? new Date(log.log_date).toISOString().slice(0, 10) : '';
      if (logTypeEl) { logTypeEl.value = log.log_type; logTypeEl.disabled = true; }
      if (noteEl) noteEl.value = (log.note || '').replace(/\n\(Chỉnh sửa lúc: .*\)/g, '').trim();
      Promise.resolve(typeof d.onCareLogTypeChange === 'function' ? d.onCareLogTypeChange() : null).then(function () {
        setTimeout(function () {
          if (root.PBCareFieldsBinder) root.PBCareFieldsBinder.populateDetailFields(log);
        }, 50);
      }).catch(function () {});
    } else {
      root._activeEditLogId = null;
      root._existingMediaUrls = [];
      if (titleEl) titleEl.innerHTML = '<i data-lucide="file-check" class="lucide-sm" style="color:var(--green)"></i> Ghi nhật ký chăm sóc';
      if (saveTextEl) saveTextEl.innerHTML = '<i data-lucide="save" class="lucide-sm"></i> Lưu nhật ký';
      if (noteEl) noteEl.value = '';
      var opElNew = el('c-operator-name');
      if (opElNew) {
        var cuNew = root.currentUser || {};
        opElNew.value = cuNew.full_name || cuNew.name || cuNew.email || '';
      }
      if (logTypeEl) { logTypeEl.value = 'Tưới nước'; logTypeEl.disabled = false; }
      if (dateEl) dateEl.value = new Date().toISOString().slice(0, 10);
      var switchWrap = el('c-plant-single-switch-wrap');
      root.enableMultiTreeSelect = function () {
        var curId = idEl ? idEl.value : null;
        if (idEl) idEl.value = '';
        if (displayEl) displayEl.style.display = 'none';
        if (switchWrap) switchWrap.style.display = 'none';
        root._activePlantTreeCode = '';
        if (root.PBCareTreeSelector) root.PBCareTreeSelector.renderMultiTreeSelector(checkboxListEl, multiEl, plants, curId, esc);
      };
      if (plantId) {
        root._activePlantTreeCode = treeCode;
        if (idEl) idEl.value = plantId;
        if (displayEl) {
          var singlePlant = plants.find(function (p) { return p.id == plantId; });
          displayEl.value = 'Cây ' + treeCode + (singlePlant && singlePlant.farm_name ? ' - ' + singlePlant.farm_name : '');
          displayEl.style.display = 'block';
        }
        if (switchWrap) switchWrap.style.display = 'flex';
        if (selectEl) selectEl.style.display = 'none';
        if (multiEl) multiEl.style.display = 'none';
        var wrapSingle = el('c-selected-trees-count');
        if (wrapSingle) wrapSingle.style.display = 'none';
      } else {
        root._activePlantTreeCode = '';
        if (idEl) idEl.value = '';
        if (displayEl) displayEl.style.display = 'none';
        if (switchWrap) switchWrap.style.display = 'none';
        if (selectEl) selectEl.style.display = 'none';
        if (root.PBCareTreeSelector) root.PBCareTreeSelector.renderMultiTreeSelector(checkboxListEl, multiEl, plants, null, esc);
      }
      if (typeof d.onCareLogTypeChange === 'function') d.onCareLogTypeChange();
    }

    var modal = el('care-modal');
    if (dateEl && !dateEl._fruitAuditHooked) {
      dateEl._fruitAuditHooked = true;
      dateEl.addEventListener('change', function () {
        if (typeof root.calculateFruitAuditPreview === 'function') root.calculateFruitAuditPreview();
        if (typeof root.calculateHarvestEconomicsPreview === 'function') root.calculateHarvestEconomicsPreview();
      });
    }
    if (modal) modal.style.display = 'flex';
    if (root.lucide && typeof root.lucide.createIcons === 'function') root.lucide.createIcons();
    if (typeof d.refreshCareSuppliesDropdowns === 'function') Promise.resolve(d.refreshCareSuppliesDropdowns(true)).catch(function () {});
  }

  function closeCareModal(stopVoiceFn) {
    try {
      if (root.PBCareVoice && root.PBCareVoice.isRecording() && typeof stopVoiceFn === 'function') {
        stopVoiceFn(true);
      }
    } catch (_) {}
    var modal = el('care-modal');
    if (modal) modal.style.display = 'none';
  }

  root.PBCareModalInit = {
    openCareModal: openCareModal,
    closeCareModal: closeCareModal
  };
})(typeof window !== 'undefined' ? window : globalThis);
