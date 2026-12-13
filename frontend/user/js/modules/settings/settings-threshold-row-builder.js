(function (root) {
  function selectedRuleFarmId(deps) {
    var el = document.getElementById('rule-farm-id');
    var farms = deps.getOwnedFarms();
    return el && el.value ? Number(el.value) : ((farms[0] && farms[0].id) || 0);
  }

  function updateRuleFarmStatus(farmId, deps) {
    var statusEl = document.getElementById('rule-farm-iot-status');
    if (!statusEl) return;
    var farm = deps.getOwnedFarms().find(function (f) { return Number(f.id) === Number(farmId); });
    var realCount = (farm && farm.devices ? farm.devices : []).length;
    var glnPart = farm && farm.gln ? ' · GLN (414) ' + farm.gln : '';
    statusEl.textContent = realCount > 0 ? realCount + ' thiết bị IoT thật' + glnPart : 'Chưa gắn IoT · Dùng SSOT' + glnPart;
    statusEl.style.background = realCount > 0 ? '#ecfdf5' : '#fff7ed';
    statusEl.style.color = realCount > 0 ? '#047857' : '#b45309';
    statusEl.style.borderColor = realCount > 0 ? '#a7f3d0' : '#fed7aa';
  }

  function populateRuleFarmSelect(preferredFarmId, deps) {
    var h = root.PBSettingsHelpers;
    var sel = document.getElementById('rule-farm-id');
    var statusEl = document.getElementById('rule-farm-iot-status');
    if (!sel) return 0;
    var farms = deps.getOwnedFarms();
    if (farms.length === 0) {
      sel.innerHTML = '<option value="">Chưa có trang trại sở hữu (Dùng chuẩn SSOT mặc định)</option>';
      if (statusEl) statusEl.textContent = '0 trang trại sở hữu';
      return 0;
    }
    var activeId = farms.some(function (f) { return Number(f.id) === Number(preferredFarmId); }) ? Number(preferredFarmId) : Number(farms[0].id);
    sel.innerHTML = farms.map(function (f) {
      var devCount = (f.devices || []).length;
      var glnTxt = f.gln ? ' · GLN ' + f.gln : '';
      return '<option value="' + Number(f.id) + '" ' + (Number(f.id) === activeId ? 'selected' : '') + '>' + h.escHtml(f.name, deps.esc) + ' (' + devCount + ' thiết bị IoT' + h.escHtml(glnTxt, deps.esc) + ')</option>';
    }).join('');
    updateRuleFarmStatus(activeId, deps);
    return activeId;
  }

  function renumberConditionRows() {
    var container = document.getElementById('rule-conditions-container');
    if (!container) return;
    container.querySelectorAll('.rule-condition-row').forEach(function (r, idx) {
      var numEl = r.querySelector('.cond-num');
      if (numEl) numEl.textContent = '#' + (idx + 1);
    });
  }

  function _bindContainerEvents(container, deps) {
    if (!container || (container.dataset && container.dataset.pbCondBound === '1')) return;
    if (container.dataset) container.dataset.pbCondBound = '1';
    var condMod = root.PBSettingsThresholdConditions;
    container.addEventListener('click', function (e) {
      var rmBtn = e.target && e.target.closest ? e.target.closest('[data-cond-remove]') : null;
      if (rmBtn && condMod) condMod.removeConditionRow(rmBtn.getAttribute('data-cond-remove'), deps);
    });
    container.addEventListener('change', function (e) {
      var row = e.target && e.target.closest ? e.target.closest('.rule-condition-row') : null;
      if (!row || !condMod) return;
      if (e.target.classList.contains('cond-device')) condMod.onConditionDeviceChange(row.id, deps);
      else if (e.target.classList.contains('cond-metric')) condMod.onConditionMetricChange(row.id, deps);
      else if (e.target.classList.contains('cond-operator')) condMod.updateRuleConditionsSummary(deps);
    });
    container.addEventListener('input', function (e) {
      var row = e.target && e.target.closest ? e.target.closest('.rule-condition-row') : null;
      if (!row || !condMod) return;
      if (e.target.classList.contains('cond-custom-unit')) condMod.onCustomUnitInput(row.id, deps);
      else if (e.target.classList.contains('cond-custom-name') || e.target.classList.contains('cond-value')) condMod.updateRuleConditionsSummary(deps);
    });
  }

  function addConditionRow(data, deps) {
    var h = root.PBSettingsHelpers;
    var container = document.getElementById('rule-conditions-container');
    if (!container) return;
    _bindContainerEvents(container, deps);

    var farmId = selectedRuleFarmId(deps);
    var devices = deps.getDevicesForFarm(farmId);
    var rowId = 'cond-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6);
    var devId = (data && data.is_custom) ? 'custom' : deps.findDeviceIdForMetric(farmId, data && data.metric_key, data && data.device_source);
    var devObj = devices.find(function (d) { return String(d.id) === String(devId); }) || devices[0];
    devId = (devObj && devObj.id) || 'custom';
    var isCustom = devId === 'custom';
    var customName = (data && data.custom_name) || (isCustom ? ((data && data.metric_name) || '') : '');
    var customUnit = (data && data.custom_unit) || (isCustom ? ((data && data.unit) || '') : '');
    var metrics = isCustom ? [] : deps.getMetricsForDevice(farmId, devId);
    var metricObj = metrics.find(function (m) { return m.metric_key === (data && data.metric_key); }) || metrics[0] || { metric_key: 'soil_moisture_10cm', name: 'Độ ẩm đất tầng 10cm', unit: '%', uom: 'P1' };
    var metricKey = isCustom ? '' : metricObj.metric_key;
    var operator = (data && data.operator) || '<';
    var thresholdVal = (data && data.threshold_value !== undefined) ? data.threshold_value : ((data && data.value !== undefined) ? data.value : 50);
    var unit = isCustom ? customUnit : (metricObj.unit || '%');

    var row = document.createElement('div');
    row.id = rowId;
    row.className = 'rule-condition-row';
    row.style.cssText = 'background:#ffffff; border:1.5px solid #cbd5e1; border-radius:14px; padding:12px 14px; display:flex; flex-direction:column; gap:10px; box-shadow:0 2px 8px rgba(0,0,0,0.03); transition:all 0.2s ease;';
    row.innerHTML =
      '<div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px dashed #e2e8f0; padding-bottom:8px;">' +
      '<div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">' +
      '<span class="condition-index-badge" style="font-size:11.5px; font-weight:800; color:#047857; background:#dcfce7; padding:3px 8px; border-radius:6px; display:inline-flex; align-items:center; gap:4px;"><i data-lucide="git-commit" class="lucide-sm" aria-hidden="true"></i> Điều kiện <span class="cond-num"></span></span>' +
      '<span class="cond-device-badge" style="font-size:11px; font-weight:700; color:#334155; background:#f1f5f9; padding:3px 8px; border-radius:6px;">' + h.escHtml((devObj && devObj.badge) || 'Cảm biến', deps.esc) + '</span>' +
      '</div>' +
      '<button type="button" data-cond-remove="' + rowId + '" aria-label="Xóa điều kiện này" data-ux-tooltip="Xóa điều kiện này" style="background:#fee2e2; border:none; color:#dc2626; min-width:36px; min-height:36px; border-radius:8px; font-size:12px; cursor:pointer; display:inline-flex; align-items:center; justify-content:center;"><i data-lucide="trash-2" class="lucide-sm" aria-hidden="true"></i></button></div>' +
      '<div><span style="font-size:11.5px; font-weight:700; color:#475569; display:block; margin-bottom:4px;">1. Thiết bị IoT của trang trại / Nguồn dữ liệu:</span>' +
      '<select class="cond-device" style="width:100%; box-sizing:border-box; min-height:44px; padding:8px 10px; border:1.5px solid #cbd5e1; border-radius:8px; font-size:12.5px; font-weight:700; color:#0f172a; outline:none; background:#f8fafc;">' +
      devices.map(function (d) { return '<option value="' + h.escHtml(d.id, deps.esc) + '" ' + (String(d.id) === String(devId) ? 'selected' : '') + '>' + h.escHtml(d.name, deps.esc) + '</option>'; }).join('') +
      '</select></div>' +
      '<div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(150px, 1fr)); gap:8px; align-items:center;">' +
      '<div class="cond-metric-wrapper">' +
      '<select class="cond-metric" style="width:100%; box-sizing:border-box; min-height:44px; padding:9px 10px; border:1.5px solid #cbd5e1; border-radius:8px; font-size:12.5px; font-weight:600; outline:none; display:' + (isCustom ? 'none' : 'block') + ';">' +
      (!isCustom ? metrics.map(function (m) { return '<option value="' + h.escHtml(m.metric_key, deps.esc) + '" ' + (m.metric_key === metricKey ? 'selected' : '') + '>' + h.escHtml(m.name, deps.esc) + ' (' + h.escHtml(m.unit || m.uom || '', deps.esc) + ')</option>'; }).join('') : '') +
      '</select>' +
      '<div class="cond-custom-fields" style="display:' + (isCustom ? 'flex' : 'none') + '; gap:6px;">' +
      '<input type="text" class="cond-custom-name" value="' + h.escHtml(customName, deps.esc) + '" placeholder="Tên chỉ số (VD: CO2)" style="flex:1; min-width:0; min-height:44px; padding:8px 10px; border:1.5px solid #cbd5e1; border-radius:8px; font-size:12px; font-weight:600; outline:none;" />' +
      '<input type="text" class="cond-custom-unit" value="' + h.escHtml(customUnit, deps.esc) + '" placeholder="Đơn vị" style="width:72px; min-height:44px; padding:8px 8px; border:1.5px solid #cbd5e1; border-radius:8px; font-size:12px; font-weight:700; outline:none; text-align:center;" />' +
      '</div></div>' +
      '<div><select class="cond-operator" style="width:100%; box-sizing:border-box; min-height:44px; padding:9px 10px; border:1.5px solid #cbd5e1; border-radius:8px; font-size:12.5px; font-weight:600; outline:none;">' +
      '<option value="<" ' + (operator === '<' ? 'selected' : '') + '>Nhỏ hơn (&lt;)</option><option value="<=" ' + (operator === '<=' ? 'selected' : '') + '>Nhỏ hơn hoặc bằng (&le;)</option>' +
      '<option value=">" ' + (operator === '>' ? 'selected' : '') + '>Lớn hơn (&gt;)</option><option value=">=" ' + (operator === '>=' ? 'selected' : '') + '>Lớn hơn hoặc bằng (&ge;)</option>' +
      '<option value="=" ' + (operator === '=' ? 'selected' : '') + '>Bằng (=)</option></select></div>' +
      '<div style="display:flex; align-items:center; gap:4px;">' +
      '<input type="number" step="any" class="cond-value" value="' + h.escHtml(String(thresholdVal), deps.esc) + '" placeholder="50" style="width:100%; min-width:60px; box-sizing:border-box; min-height:44px; padding:9px 10px; border:1.5px solid #cbd5e1; border-radius:8px; font-size:12.5px; font-weight:700; outline:none;" />' +
      '<span class="cond-unit" style="background:#f1f5f9; border:1px solid #cbd5e1; min-height:44px; display:inline-flex; align-items:center; justify-content:center; padding:0 10px; border-radius:8px; font-size:12px; font-weight:800; color:#334155; min-width:38px;">' + h.escHtml(unit || '%', deps.esc) + '</span>' +
      '</div></div>';

    container.appendChild(row);
    h.refreshIcons(row);
    h.initTooltips(row);
    renumberConditionRows();
    if (root.PBSettingsThresholdConditions) root.PBSettingsThresholdConditions.updateRuleConditionsSummary(deps);
  }

  root.PBSettingsThresholdRowBuilder = {
    selectedRuleFarmId: selectedRuleFarmId,
    updateRuleFarmStatus: updateRuleFarmStatus,
    populateRuleFarmSelect: populateRuleFarmSelect,
    renumberConditionRows: renumberConditionRows,
    addConditionRow: addConditionRow
  };
})(typeof window !== 'undefined' ? window : globalThis);
