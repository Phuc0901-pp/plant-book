(function (root) {
  function cfg() {
    return root.PBAdminIotConfig;
  }

  function setVal(id, val) {
    const node = cfg().el(id);
    if (node) node.value = val;
  }

  function refreshAllFormViews(state, deviceType) {
    root.PBAdminIotFormControls.updateLogoPreview();
    root.PBAdminIotFormControls.updatePresetHint(state, false);
    root.PBAdminIotFormControls.updateRequestBodyVisibility(state);
    root.PBAdminIotHeaders.renderHeaderRows(state);
    root.PBAdminIotChartUid.renderChartRules(state);
    root.PBAdminIotIsoFields.renderIsoFields(state);
    root.PBAdminIotChartUid.renderUidBindings(state);
    root.PBAdminIotMotion.syncProductCardSelection(deviceType || 'weather_station', false);
    cfg().refreshLucideIcons();
  }

  function buildModulePayload(state, forTest) {
    const { el } = cfg();
    const custVal = el('iotm-customer-id') ? el('iotm-customer-id').value : '';
    const farmVal = el('iotm-farm-id') ? el('iotm-farm-id').value : '';
    const pollInterval = el('iotm-poll-interval') ? parseInt(el('iotm-poll-interval').value, 10) : 300;
    const rawBody = el('iotm-request-body') ? el('iotm-request-body').value : '';

    const payload = {
      customer_id: custVal ? Number(custVal) : null,
      farm_id: farmVal ? Number(farmVal) : null,
      device_name: el('iotm-device-name') ? String(el('iotm-device-name').value || '').trim() : '',
      device_type: el('iotm-device-type') ? el('iotm-device-type').value : 'weather_station',
      vendor_name: el('iotm-vendor-name') ? String(el('iotm-vendor-name').value || '').trim() : '',
      vendor_logo_url: el('iotm-vendor-logo-url') ? String(el('iotm-vendor-logo-url').value || '').trim() : '',
      protocol_preset: el('iotm-protocol-preset') ? el('iotm-protocol-preset').value : 'custom',
      http_method: el('iotm-http-method') ? el('iotm-http-method').value : 'GET',
      api_page_url: el('iotm-api-page-url') ? String(el('iotm-api-page-url').value || '').trim() : '',
      telemetry_api_url: el('iotm-telemetry-api-url') ? String(el('iotm-telemetry-api-url').value || '').trim() : '',
      headers: root.PBAdminIotHeaders.buildHeadersPayload(state),
      chart_config: root.PBAdminIotIsoFields.buildChartRulesPayload(state),
      uid_bindings: root.PBAdminIotChartUid.buildUidBindingsPayload(state),
      poll_interval_sec: Number.isFinite(pollInterval) ? pollInterval : 300,
      is_active: el('iotm-is-active') ? Boolean(el('iotm-is-active').checked) : true
    };

    if (forTest && state.editingModuleId) {
      payload.module_id = state.editingModuleId;
    }
    if (String(rawBody || '').trim().length > 0) {
      payload.request_body = rawBody;
    } else if (state.editingModuleId && state.editingHasRequestBody && state.clearSavedRequestBody) {
      payload.request_body = '';
    }
    return payload;
  }

  function resetModuleForm(state, keepDiagnostics) {
    const { el } = cfg();
    state.editingModuleId = null;
    state.editingHasRequestBody = false;
    state.clearSavedRequestBody = false;
    state.headerRows = [];
    state.chartRules = [];
    state.isoFields = [];
    state.uidBindings = [];
    state.uidStats = null;

    setVal('iotm-module-id', '');
    if (el('iotm-edit-banner')) el('iotm-edit-banner').style.display = 'none';
    if (el('iotm-btn-save')) el('iotm-btn-save').innerHTML = '<i data-lucide="save" class="lucide-sm"></i> Lưu cấu hình Module';

    setVal('iotm-customer-id', '');
    root.PBAdminIotCustomerFarm.onCustomerChange(state, '', null, null);

    setVal('iotm-device-name', '');
    setVal('iotm-device-type', 'weather_station');
    setVal('iotm-vendor-name', '');
    setVal('iotm-protocol-preset', 'axistech');
    setVal('iotm-vendor-logo-url', '');
    setVal('iotm-poll-interval', '300');
    if (el('iotm-is-active')) el('iotm-is-active').checked = true;
    setVal('iotm-http-method', 'GET');
    setVal('iotm-api-page-url', '');
    setVal('iotm-telemetry-api-url', '');
    setVal('iotm-request-body', '');
    setVal('iotm-uid-import-text', '');

    refreshAllFormViews(state, 'weather_station');

    if (!keepDiagnostics) {
      if (el('iotm-diag-empty')) el('iotm-diag-empty').style.display = 'block';
      if (el('iotm-diag-result')) el('iotm-diag-result').style.display = 'none';
      if (el('iotm-diag-latency')) {
        el('iotm-diag-latency').className = 'badge badge-gray';
        el('iotm-diag-latency').textContent = 'Chưa kiểm tra';
      }
    }
  }

  root.PBAdminIotFormState = {
    setVal,
    refreshAllFormViews,
    buildModulePayload,
    resetModuleForm
  };
})(typeof window !== 'undefined' ? window : globalThis);
