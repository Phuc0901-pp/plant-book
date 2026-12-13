(function (root) {
  function buildDetailFields(logType, configs, supplies, plants, escFn) {
    var helpers = root.PBCareHelpers;
    var esc = typeof escFn === 'function' ? escFn : (helpers ? helpers.escFallback : function (v) { return String(v || ''); });
    var inp = root.PBCareFieldsInputs;
    var act = root.PBCareFieldsActivities;
    if (logType === 'Tưới nước') return inp ? inp.buildWaterFields(configs, supplies || [], esc) : '';
    if (logType === 'Bón phân') return inp ? inp.buildFertilizerFields(configs, supplies || [], esc) : '';
    if (logType === 'Phun thuốc') return inp ? inp.buildPesticideFields(configs, supplies || [], esc) : '';
    if (logType === 'Nhân công') return act ? act.buildLaborFields() : '';
    if (logType === 'Kiểm toán quả') return act ? act.buildFruitAuditFields() : '';
    if (logType === 'Cắt lá' || logType === 'Tỉa hoa') return act ? act.buildPruneFields(configs, logType, esc) : '';
    if (logType === 'Thu hoạch') return act ? act.buildHarvestFields(plants || []) : '';
    if (logType === 'Bệnh cây') return act ? act.buildDiseaseFields() : '';
    return '';
  }

  function handleDetailClick(e) {
    var target = e.target && e.target.closest ? e.target.closest('[data-care-action]') : null;
    if (!target) return;
    var act = target.getAttribute('data-care-action');
    if (act === 'trigger-file') {
      var inputEl = document.getElementById(target.getAttribute('data-target') || '');
      if (inputEl) inputEl.click();
    } else if (act === 'goto-supplies') {
      e.preventDefault();
      if (typeof root.closeCareModal === 'function') root.closeCareModal();
      if (typeof root.showPage === 'function') root.showPage('supplies');
      if (typeof root.openSupplyModal === 'function') root.openSupplyModal();
    } else if (act === 'labor-work') {
      if (typeof root.selectLaborWorkContent === 'function') root.selectLaborWorkContent(target.getAttribute('data-val') || '', target);
    } else if (act === 'fruit-stage') {
      if (typeof root.selectFruitAuditStage === 'function') root.selectFruitAuditStage(target.getAttribute('data-val') || '', target);
    } else if (act === 'fruit-reason') {
      if (typeof root.selectFruitAuditReason === 'function') root.selectFruitAuditReason(target.getAttribute('data-val') || '', target);
    }
  }

  function handleDetailChange(e) {
    var t = e.target;
    if (!t) return;
    var mediaSrc = t.getAttribute ? t.getAttribute('data-media-source') : null;
    if (mediaSrc && typeof root.onCareMediaSelected === 'function') {
      root.onCareMediaSelected(mediaSrc);
      return;
    }
    var chg = t.getAttribute ? t.getAttribute('data-care-change') : null;
    if (chg === 'water-cost' && typeof root.calculateWaterCostPreview === 'function') {
      root.calculateWaterCostPreview();
    } else if (chg === 'fertilizer-select') {
      if (typeof root.onCareSupplySelected === 'function') root.onCareSupplySelected(t, 'c-detail-fertilizer');
      if (typeof root.calculateCareSupplyCostPreview === 'function') root.calculateCareSupplyCostPreview();
    } else if (chg === 'pesticide-select') {
      if (typeof root.onCareSupplySelected === 'function') root.onCareSupplySelected(t, 'c-detail-pesticide');
      if (typeof root.updatePesticideNotice === 'function') root.updatePesticideNotice(t);
      if (typeof root.calculateCareSupplyCostPreview === 'function') root.calculateCareSupplyCostPreview();
    } else if (chg === 'supply-cost' && typeof root.calculateCareSupplyCostPreview === 'function') {
      root.calculateCareSupplyCostPreview();
    } else if (chg === 'labor-cost' && typeof root.calculateLaborCostPreview === 'function') {
      root.calculateLaborCostPreview();
    } else if (chg === 'harvest-econ' && typeof root.calculateHarvestEconomicsPreview === 'function') {
      root.calculateHarvestEconomicsPreview();
    }
  }

  function handleDetailInput(e) {
    var t = e.target;
    if (!t || !t.getAttribute) return;
    var inp = t.getAttribute('data-care-input');
    if (inp === 'water-cost' && typeof root.calculateWaterCostPreview === 'function') {
      root.calculateWaterCostPreview();
    } else if (inp === 'supply-cost' && typeof root.calculateCareSupplyCostPreview === 'function') {
      root.calculateCareSupplyCostPreview();
    } else if (inp === 'labor-cost' && typeof root.calculateLaborCostPreview === 'function') {
      root.calculateLaborCostPreview();
    } else if (inp === 'fruit-audit' && typeof root.calculateFruitAuditPreview === 'function') {
      root.calculateFruitAuditPreview();
    } else if (inp === 'harvest-econ' && typeof root.calculateHarvestEconomicsPreview === 'function') {
      root.calculateHarvestEconomicsPreview();
    }
  }

  function bindDetailFieldsEvents(container) {
    if (!container || (container.dataset && container.dataset.pbCareDetailBound === '1')) return;
    if (container.dataset) container.dataset.pbCareDetailBound = '1';
    container.addEventListener('click', handleDetailClick);
    container.addEventListener('change', handleDetailChange);
    container.addEventListener('input', handleDetailInput);
  }

  function populateDetailFields(log) {
    var helpers = root.PBCareHelpers;
    var setVal = helpers ? helpers.setVal : function () {};
    var t = log.log_type;
    var d = log.details || {};
    if (t === 'Tưới nước') {
      setVal('c-detail-method', d.method);
      setVal('c-detail-amount', d.amount);
    } else if (t === 'Bón phân') {
      setVal('c-detail-fertilizer', d.fertilizer_name);
      setVal('c-detail-amount', d.amount);
      setVal('c-detail-unit', d.unit);
    } else if (t === 'Phun thuốc') {
      setVal('c-detail-pesticide', d.pesticide_name);
      setVal('c-detail-amount', d.amount);
      setVal('c-detail-unit', d.unit);
    } else if (t === 'Nhân công') {
      setVal('c-detail-labor-content', d.work_content || d.reason || '');
      setVal('c-detail-labor-workers', d.worker_count !== undefined ? d.worker_count : (d.amount || ''));
      setVal('c-detail-labor-cost-mode', d.cost_mode || 'total');
      setVal('c-detail-labor-cost', d.raw_cost_input !== undefined ? d.raw_cost_input : (d.batch_total_cost || d.total_cost || ''));
      setVal('c-detail-labor-start-time', d.start_time || '');
      setVal('c-detail-labor-end-time', d.end_time || '');
      if (typeof root.renderMediaPreviews === 'function') root.renderMediaPreviews();
      if (typeof root.calculateLaborCostPreview === 'function') root.calculateLaborCostPreview();
    } else if (t === 'Kiểm toán quả') {
      var stageVal = d.audit_stage || 'Đậu quả';
      setVal('c-detail-audit-stage', stageVal);
      document.querySelectorAll('.fruit-stage-pill').forEach(function (btn) {
        if ((btn.textContent || '').indexOf(stageVal) >= 0 && typeof root.selectFruitAuditStage === 'function') {
          root.selectFruitAuditStage(stageVal, btn);
        }
      });
      setVal('c-detail-audit-fruit-count', d.fruit_count !== undefined ? d.fruit_count : d.amount);
      setVal('c-detail-audit-time', d.audit_time || d.time || '');
      setVal('c-detail-audit-reason', d.reason || d.drop_reason || '');
      if (typeof root.renderMediaPreviews === 'function') root.renderMediaPreviews();
      if (typeof root.calculateFruitAuditPreview === 'function') root.calculateFruitAuditPreview();
    } else if (t === 'Cắt lá' || t === 'Tỉa hoa') {
      setVal('c-detail-reason', d.reason);
      setVal('c-detail-amount', d.amount);
    } else if (t === 'Thu hoạch') {
      setVal('c-detail-harvest-fruit-count', d.fruit_count);
      setVal('c-detail-harvest-amount', d.amount);
      setVal('c-detail-harvest-unit', d.unit);
      setVal('c-detail-harvest-tree-revenue', d.price_per_tree || d.total_revenue);
      setVal('c-detail-harvest-quality', d.quality);
      if (typeof root.calculateHarvestEconomicsPreview === 'function') root.calculateHarvestEconomicsPreview();
    } else if (t === 'Bệnh cây') {
      setVal('c-detail-disease-name', d.disease_name);
      setVal('c-detail-severity', d.severity);
      setVal('c-detail-description', d.description);
      if (typeof root.renderMediaPreviews === 'function') root.renderMediaPreviews();
    }
  }

  root.PBCareFieldsBinder = {
    buildDetailFields: buildDetailFields,
    bindDetailFieldsEvents: bindDetailFieldsEvents,
    populateDetailFields: populateDetailFields
  };
})(typeof window !== 'undefined' ? window : globalThis);
