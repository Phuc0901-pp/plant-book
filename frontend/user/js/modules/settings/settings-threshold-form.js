(function (root) {
  function updateRuleLivePreview() {
    var titleInput = document.getElementById('rule-title');
    var recInput = document.getElementById('rule-recommendation');
    var pTitle = document.getElementById('preview-title');
    var pMsg = document.getElementById('preview-message');
    if (pTitle && titleInput) pTitle.textContent = titleInput.value.trim() || 'Tên quy tắc thông báo';
    if (pMsg && recInput) pMsg.textContent = recInput.value.trim() || 'Nội dung thông báo tự động hiển thị cho nông hộ...';
  }

  function onNotifyTimeTypeChange() {
    var typeSel = document.getElementById('rule-notify-time-type');
    var customWrapper = document.getElementById('rule-custom-time-wrapper');
    if (!typeSel || !customWrapper) return;
    customWrapper.style.display = typeSel.value === 'custom' ? 'block' : 'none';
  }

  function onRuleCategoryChange(category, deps) {
    var iotPane = document.getElementById('rule-pane-metric');
    var infoPane = document.getElementById('rule-pane-info');
    var dangerBox = document.getElementById('rule-box-danger-options');
    var warningBox = document.getElementById('rule-box-warning-options');
    var matchBox = document.getElementById('rule-match-type-box');
    var previewBox = document.getElementById('rule-live-preview-box');
    var previewIcon = document.getElementById('preview-icon');
    var st = root.PBSettingsHelpers.CATEGORY_STYLES[category];

    if (category === 'info') {
      if (iotPane) iotPane.style.display = 'none';
      if (infoPane) infoPane.style.display = 'flex';
      if (dangerBox) dangerBox.style.display = 'none';
      if (warningBox) warningBox.style.display = 'none';
      if (matchBox) matchBox.style.display = 'none';
    } else {
      if (iotPane) iotPane.style.display = 'flex';
      if (infoPane) infoPane.style.display = 'none';
      if (matchBox) matchBox.style.display = 'flex';
      if (dangerBox) dangerBox.style.display = category === 'danger' ? 'flex' : 'none';
      if (warningBox) warningBox.style.display = category === 'warning' ? 'flex' : 'none';
    }
    if (st && previewBox) {
      previewBox.style.background = st.bg;
      previewBox.style.borderColor = st.border;
    }
    if (st && previewIcon) {
      previewIcon.setAttribute('data-lucide', st.icon);
      previewIcon.style.color = st.badgeText;
      if (root.lucide) root.lucide.createIcons({ targets: [previewIcon.parentElement || previewIcon] });
    }
    if (root.PBSettingsThresholdConditions) root.PBSettingsThresholdConditions.updateRuleConditionsSummary(deps);
  }

  async function saveThresholdRule(e, deps) {
    if (e && e.preventDefault) e.preventDefault();
    var h = root.PBSettingsHelpers;
    var condMod = root.PBSettingsThresholdConditions;
    var form = document.getElementById('threshold-rule-form');
    var id = h.getVal('rule-id');
    var catRad = form ? form.querySelector('input[name="rule_category"]:checked') : null;
    var category = catRad ? catRad.value : 'warning';
    var matchRad = form ? form.querySelector('input[name="rule_match_type"]:checked') : null;
    var matchType = matchRad ? matchRad.value : 'AND';
    var titleVal = h.getVal('rule-title');
    var recVal = h.getVal('rule-recommendation');
    if (!titleVal || !recVal) { h.notify(deps, 'Vui lòng điền đầy đủ Tên quy tắc và Nội dung khuyến nghị.', 'error'); return; }
    var conditions = condMod.getConditionsFromUI(deps);
    if (conditions.some(function (c) { return !Number.isFinite(c.threshold_value); })) {
      h.notify(deps, 'Vui lòng nhập giá trị ngưỡng là số hợp lệ.', 'error');
      return;
    }
    var primaryCond = conditions[0] || { metric_key: 'soil_moisture_10cm', operator: '<', threshold_value: 50, unit: '%' };
    var rawFarmId = h.getVal('rule-farm-id');
    var offEl = document.getElementById('rule-check-offline-iot');
    var disEl = document.getElementById('rule-check-disease-history');
    var recEvEl = document.getElementById('rule-reconfirm-event');
    var payload = {
      farm_id: rawFarmId ? Number(rawFarmId) : null,
      title: titleVal,
      category_type: category,
      alert_level: category,
      match_type: matchType,
      metric_key: primaryCond.metric_key,
      operator: primaryCond.operator,
      threshold_value: primaryCond.threshold_value,
      action_type: h.getVal('rule-action-type') || 'Canh tác',
      action_recommendation: recVal,
      conditions_json: conditions,
      notify_time_type: h.getVal('rule-notify-time-type') || 'instant',
      custom_time: h.getVal('rule-custom-time') || '07:00',
      frequency: h.getVal('rule-frequency') || 'always',
      check_offline_iot: offEl ? offEl.checked : false,
      check_disease_history: disEl ? disEl.checked : false,
      reconfirm_event_type: recEvEl ? recEvEl.value : null
    };
    try {
      var res = id
        ? await deps.api('/notifications/rules/' + id, { method: 'PUT', body: JSON.stringify(payload) })
        : await deps.api('/notifications/rules', { method: 'POST', body: JSON.stringify(payload) });
      if (res && res.success) {
        h.notify(deps, res.message || 'Đã lưu quy tắc thành công!', 'success');
        if (root.PBSettingsThresholdModal) root.PBSettingsThresholdModal.closeThresholdRuleModal();
        root.PBSettingsThresholdList.loadThresholdRules(deps);
      }
    } catch (err) {
      h.notify(deps, 'Lỗi lưu quy tắc: ' + err.message, 'error');
    }
  }

  root.PBSettingsThresholdForm = {
    updateRuleLivePreview: updateRuleLivePreview,
    onNotifyTimeTypeChange: onNotifyTimeTypeChange,
    onRuleCategoryChange: onRuleCategoryChange,
    saveThresholdRule: saveThresholdRule
  };
})(typeof window !== 'undefined' ? window : globalThis);
