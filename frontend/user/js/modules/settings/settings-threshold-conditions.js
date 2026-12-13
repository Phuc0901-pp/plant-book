(function (root) {
  function onConditionDeviceChange(rowId, deps) {
    var h = root.PBSettingsHelpers;
    var rb = root.PBSettingsThresholdRowBuilder;
    var row = document.getElementById(rowId);
    if (!row) return;
    var farmId = rb.selectedRuleFarmId(deps);
    var devices = deps.getDevicesForFarm(farmId);
    var devSel = row.querySelector('.cond-device');
    var metricSel = row.querySelector('.cond-metric');
    var customFields = row.querySelector('.cond-custom-fields');
    var unitSpan = row.querySelector('.cond-unit');
    var badgeEl = row.querySelector('.cond-device-badge');
    if (!devSel) return;
    var devId = devSel.value;
    var devObj = devices.find(function (d) { return String(d.id) === String(devId); });
    if (badgeEl) badgeEl.textContent = (devObj && devObj.badge) || 'Cảm biến';
    if (devId === 'custom') {
      if (metricSel) metricSel.style.display = 'none';
      if (customFields) customFields.style.display = 'flex';
      var customUnitInput = row.querySelector('.cond-custom-unit');
      if (unitSpan && customUnitInput) unitSpan.textContent = customUnitInput.value || '';
    } else {
      var metrics = deps.getMetricsForDevice(farmId, devId);
      if (metricSel) {
        var prevMetric = metricSel.value;
        metricSel.style.display = 'block';
        metricSel.innerHTML = metrics.map(function (m) {
          return '<option value="' + h.escHtml(m.metric_key, deps.esc) + '">' + h.escHtml(m.name, deps.esc) + ' (' + h.escHtml(m.unit || m.uom || '', deps.esc) + ')</option>';
        }).join('');
        if (metrics.some(function (m) { return m.metric_key === prevMetric; })) metricSel.value = prevMetric;
        var selectedMeta = metrics.find(function (m) { return m.metric_key === metricSel.value; }) || metrics[0];
        if (unitSpan) unitSpan.textContent = (selectedMeta && selectedMeta.unit) || '%';
      }
      if (customFields) customFields.style.display = 'none';
    }
    updateRuleConditionsSummary(deps);
  }

  function onRuleFarmChange(deps) {
    var h = root.PBSettingsHelpers;
    var rb = root.PBSettingsThresholdRowBuilder;
    var fid = rb.selectedRuleFarmId(deps);
    rb.updateRuleFarmStatus(fid, deps);
    var devs = deps.getDevicesForFarm(fid);
    document.querySelectorAll('#rule-conditions-container .rule-condition-row').forEach(function (row) {
      var devSel = row.querySelector('.cond-device');
      var prevDev = devSel ? devSel.value : '';
      if (devSel) {
        devSel.innerHTML = devs.map(function (d) { return '<option value="' + h.escHtml(d.id, deps.esc) + '">' + h.escHtml(d.name, deps.esc) + '</option>'; }).join('');
        devSel.value = devs.some(function (d) { return String(d.id) === String(prevDev); }) ? prevDev : ((devs[0] && devs[0].id) || 'custom');
        onConditionDeviceChange(row.id, deps);
      }
    });
    updateRuleConditionsSummary(deps);
  }

  function onCustomUnitInput(rowId, deps) {
    var row = document.getElementById(rowId);
    if (!row) return;
    var customUnitInput = row.querySelector('.cond-custom-unit');
    var unitSpan = row.querySelector('.cond-unit');
    if (customUnitInput && unitSpan) unitSpan.textContent = customUnitInput.value.trim() || '';
    updateRuleConditionsSummary(deps);
  }

  function removeConditionRow(rowId, deps) {
    var h = root.PBSettingsHelpers;
    var rb = root.PBSettingsThresholdRowBuilder;
    var row = document.getElementById(rowId);
    if (!row) return;
    var container = document.getElementById('rule-conditions-container');
    if (container && container.querySelectorAll('.rule-condition-row').length <= 1) {
      h.notify(deps, 'Cần duy trì ít nhất 1 điều kiện cảm biến.', 'info');
      return;
    }
    row.remove();
    rb.renumberConditionRows();
    updateRuleConditionsSummary(deps);
  }

  function onConditionMetricChange(rowId, deps) {
    var rb = root.PBSettingsThresholdRowBuilder;
    var row = document.getElementById(rowId);
    if (!row) return;
    var farmId = rb.selectedRuleFarmId(deps);
    var devSel = row.querySelector('.cond-device');
    var metricSel = row.querySelector('.cond-metric');
    var unitSpan = row.querySelector('.cond-unit');
    if (devSel && metricSel && unitSpan) {
      var metrics = deps.getMetricsForDevice(farmId, devSel.value);
      var meta = metrics.find(function (m) { return m.metric_key === metricSel.value; });
      unitSpan.textContent = (meta && meta.unit) || '%';
    }
    updateRuleConditionsSummary(deps);
  }

  function getConditionsFromUI(deps) {
    var rb = root.PBSettingsThresholdRowBuilder;
    var container = document.getElementById('rule-conditions-container');
    if (!container) return [];
    var farmId = rb.selectedRuleFarmId(deps);
    var conditions = [];
    container.querySelectorAll('.rule-condition-row').forEach(function (r) {
      var devEl = r.querySelector('.cond-device');
      var devId = (devEl && devEl.value) || 'custom';
      var opEl = r.querySelector('.cond-operator');
      var operator = (opEl && opEl.value) || '<';
      var valEl = r.querySelector('.cond-value');
      var parsedVal = parseFloat(valEl ? valEl.value : '');
      var thresholdVal = Number.isFinite(parsedVal) ? parsedVal : NaN;
      if (devId === 'custom') {
        var nameEl = r.querySelector('.cond-custom-name');
        var unitEl = r.querySelector('.cond-custom-unit');
        conditions.push({
          device_source: 'custom', is_custom: true, metric_key: 'custom_' + Date.now(),
          metric_name: (nameEl && nameEl.value.trim()) || 'Chỉ số tự nhập',
          operator: operator, threshold_value: thresholdVal, unit: (unitEl && unitEl.value.trim()) || '', uom: 'C62'
        });
        return;
      }
      var metrics = deps.getMetricsForDevice(farmId, devId);
      var mEl = r.querySelector('.cond-metric');
      var metricKey = (mEl && mEl.value) || (metrics[0] && metrics[0].metric_key) || 'soil_moisture_10cm';
      var meta = metrics.find(function (m) { return m.metric_key === metricKey; }) || { name: metricKey, unit: '%', uom: 'C62' };
      conditions.push({
        device_source: devId, is_custom: false, metric_key: metricKey,
        metric_name: meta.name, operator: operator, threshold_value: thresholdVal,
        unit: meta.unit || '', uom: meta.uom || 'C62'
      });
    });
    return conditions;
  }

  function updateRuleConditionsSummary(deps) {
    var summaryEl = document.getElementById('rule-conditions-summary');
    if (!summaryEl) return;
    var catEl = document.querySelector('#threshold-rule-form input[name="rule_category"]:checked');
    var category = (catEl && catEl.value) || 'danger';
    var formMod = root.PBSettingsThresholdForm;
    if (category === 'info') {
      var evSel = document.getElementById('rule-reconfirm-event');
      var opt = evSel && evSel.selectedOptions && evSel.selectedOptions[0];
      summaryEl.textContent = (opt && opt.textContent) || 'Xác nhận hệ thống';
      if (formMod) formMod.updateRuleLivePreview();
      return;
    }
    var matchEl = document.querySelector('input[name="rule_match_type"]:checked');
    var matchWord = ((matchEl && matchEl.value) || 'AND') === 'OR' ? ' HOẶC ' : ' VÀ ';
    var parts = getConditionsFromUI(deps).map(function (c) { return '[' + c.metric_name + ' ' + c.operator + ' ' + c.threshold_value + c.unit + ']'; });
    var offEl = document.getElementById('rule-check-offline-iot');
    var wEl = document.getElementById('rule-check-weather-tomorrow');
    var dEl = document.getElementById('rule-check-disease-history');
    if (category === 'danger') {
      if (offEl && offEl.checked) parts.push('[Quét IoT mất kết nối/0]');
      if (wEl && wEl.checked) parts.push('[Kết hợp Dự báo Khí tượng]');
    } else if (category === 'warning') {
      if (dEl && dEl.checked) parts.push('[Tra lịch sử bệnh cây]');
    }
    summaryEl.textContent = parts.length === 0 ? 'Chưa thiết lập điều kiện nào.' : parts.join(matchWord);
    if (formMod) formMod.updateRuleLivePreview();
  }

  root.PBSettingsThresholdConditions = {
    onRuleFarmChange: onRuleFarmChange,
    addConditionRow: function (data, deps) { return root.PBSettingsThresholdRowBuilder.addConditionRow(data, deps); },
    onConditionDeviceChange: onConditionDeviceChange,
    onCustomUnitInput: onCustomUnitInput,
    removeConditionRow: removeConditionRow,
    onConditionMetricChange: onConditionMetricChange,
    getConditionsFromUI: getConditionsFromUI,
    updateRuleConditionsSummary: updateRuleConditionsSummary
  };
})(typeof window !== 'undefined' ? window : globalThis);
