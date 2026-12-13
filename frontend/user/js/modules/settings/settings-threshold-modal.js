(function (root) {
  function closeThresholdRuleModal() {
    var modal = document.getElementById('threshold-rule-modal');
    if (modal) modal.style.display = 'none';
  }

  function _bindEscKey() {
    if (typeof document !== 'undefined' && !root._thresholdModalEscBound) {
      root._thresholdModalEscBound = true;
      document.addEventListener('keydown', function (ev) {
        if (ev.key === 'Escape') {
          var modal = document.getElementById('threshold-rule-modal');
          if (modal && modal.style.display !== 'none') closeThresholdRuleModal();
        }
      });
    }
  }
  _bindEscKey();

  function _bindLivePreviewInputs() {
    var formMod = root.PBSettingsThresholdForm;
    ['rule-title', 'rule-recommendation'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el && (!el.dataset || el.dataset.pbPreviewBound !== '1')) {
        if (el.dataset) el.dataset.pbPreviewBound = '1';
        el.addEventListener('input', function () {
          if (formMod) formMod.updateRuleLivePreview();
        });
      }
    });
  }

  async function openAddThresholdRuleModal(deps) {
    var h = root.PBSettingsHelpers;
    var rb = root.PBSettingsThresholdRowBuilder;
    var condMod = root.PBSettingsThresholdConditions;
    var formMod = root.PBSettingsThresholdForm;
    var modal = document.getElementById('threshold-rule-modal');
    if (!modal) { console.error('[ThresholdRule] Modal #threshold-rule-modal không tìm thấy trong DOM.'); return; }
    modal.style.display = 'flex';
    modal.style.zIndex = '99999';
    try {
      var form = document.getElementById('threshold-rule-form');
      var titleEl = document.getElementById('threshold-modal-title');
      if (form) form.reset();
      h.setVal('rule-id', '');
      h.setVal('rule-title', 'Cảnh báo Độ ẩm Đất Tầng 10cm & Dự báo Mưa rào');
      h.setVal('rule-recommendation', 'Độ ẩm đất tầng 10cm < 50% & Sáng mai dự báo mưa rào. Khuyến nghị tưới bổ sung đến khi độ ẩm đất >= 50%!');
      if (form) {
        var radDanger = form.querySelector('input[name="rule_category"][value="danger"]');
        if (radDanger) radDanger.checked = true;
        var radAnd = form.querySelector('input[name="rule_match_type"][value="AND"]');
        if (radAnd) radAnd.checked = true;
      }
      h.setVal('rule-notify-time-type', 'instant');
      h.setVal('rule-custom-time', '07:00');
      h.setVal('rule-frequency', 'always');
      formMod.onNotifyTimeTypeChange();
      if (titleEl) titleEl.textContent = 'Cấu hình Quy tắc Thông báo Tự động';
      await deps.getAlertRuleSources();
      rb.populateRuleFarmSelect(null, deps);
      var cc = document.getElementById('rule-conditions-container');
      if (cc) {
        cc.innerHTML = '';
        rb.addConditionRow({ metric_key: 'soil_moisture_10cm', operator: '<', threshold_value: 50, unit: '%' }, deps);
      }
      try { formMod.onRuleCategoryChange('danger', deps); } catch (_) {}
      try { condMod.updateRuleConditionsSummary(deps); } catch (_) {}
      h.refreshIcons();
      _bindLivePreviewInputs();
    } catch (err) {
      console.warn('[ThresholdRule] openAddThresholdRuleModal helper error (modal already open):', err);
    }
  }

  async function editThresholdRule(id, deps) {
    var h = root.PBSettingsHelpers;
    var listMod = root.PBSettingsThresholdList;
    var rb = root.PBSettingsThresholdRowBuilder;
    var condMod = root.PBSettingsThresholdConditions;
    var formMod = root.PBSettingsThresholdForm;
    var numId = Number(id);
    if (listMod.getRules().length === 0) await listMod.loadThresholdRules(deps);
    var rule = listMod.getRules().find(function (r) { return Number(r.id) === numId; });
    if (!rule) { h.notify(deps, 'Không tìm thấy quy tắc cần chỉnh sửa.', 'error'); return; }
    var modal = document.getElementById('threshold-rule-modal');
    if (!modal) { console.error('[ThresholdRule] Modal #threshold-rule-modal không tìm thấy trong DOM.'); return; }
    modal.style.display = 'flex';
    modal.style.zIndex = '99999';
    try {
      var form = document.getElementById('threshold-rule-form');
      var titleEl = document.getElementById('threshold-modal-title');
      h.setVal('rule-id', rule.id);
      h.setVal('rule-title', rule.title || rule.metric_name || '');
      h.setVal('rule-recommendation', rule.action_recommendation || '');
      await deps.getAlertRuleSources();
      rb.populateRuleFarmSelect(rule.farm_id, deps);
      var cat = rule.category_type || rule.alert_level || 'warning';
      if (form) {
        var rad = form.querySelector('input[name="rule_category"][value="' + cat + '"]');
        if (rad) rad.checked = true;
        var radMatch = form.querySelector('input[name="rule_match_type"][value="' + (rule.match_type || 'AND') + '"]');
        if (radMatch) radMatch.checked = true;
      }
      var actionTypeEl = document.getElementById('rule-action-type');
      if (actionTypeEl && rule.action_type) actionTypeEl.value = rule.action_type;
      h.setVal('rule-notify-time-type', rule.notify_time_type || 'instant');
      h.setVal('rule-custom-time', rule.custom_time || '07:00');
      h.setVal('rule-frequency', rule.frequency || 'always');
      formMod.onNotifyTimeTypeChange();
      var offIot = document.getElementById('rule-check-offline-iot');
      if (offIot) offIot.checked = Boolean(rule.check_offline_iot);
      var disHist = document.getElementById('rule-check-disease-history');
      if (disHist) disHist.checked = Boolean(rule.check_disease_history);
      if (rule.reconfirm_event_type) h.setVal('rule-reconfirm-event', rule.reconfirm_event_type);
      var cc = document.getElementById('rule-conditions-container');
      if (cc) {
        cc.innerHTML = '';
        var conds = [];
        if (rule.conditions_json) {
          try { conds = typeof rule.conditions_json === 'string' ? JSON.parse(rule.conditions_json) : rule.conditions_json; } catch (_) { conds = []; }
        }
        if (!Array.isArray(conds) || conds.length === 0) {
          conds = [{ metric_key: rule.metric_key || 'soil_moisture_10cm', operator: rule.operator || '<', threshold_value: rule.threshold_value !== undefined ? rule.threshold_value : 50, unit: rule.unit || '%' }];
        }
        conds.forEach(function (c) {
          var tv = c.threshold_value != null ? c.threshold_value : (c.threshold != null ? c.threshold : c.value);
          rb.addConditionRow(Object.assign({}, c, { metric_key: c.metric_key || c.metric, threshold_value: tv }), deps);
        });
      }
      if (titleEl) titleEl.textContent = 'Chỉnh sửa Quy tắc Cài đặt Ngưỡng';
      try { formMod.onRuleCategoryChange(cat, deps); } catch (_) {}
      try { condMod.updateRuleConditionsSummary(deps); } catch (_) {}
      h.refreshIcons();
      _bindLivePreviewInputs();
    } catch (err) {
      console.warn('[ThresholdRule] editThresholdRule helper error (modal already open):', err);
    }
  }

  root.PBSettingsThresholdModal = {
    openAddThresholdRuleModal: openAddThresholdRuleModal,
    editThresholdRule: editThresholdRule,
    closeThresholdRuleModal: closeThresholdRuleModal
  };
})(typeof window !== 'undefined' ? window : globalThis);
