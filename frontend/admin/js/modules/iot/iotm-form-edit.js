(function (root) {
  function cfg() {
    return root.PBAdminIotConfig;
  }

  function mapModuleHeaderRows(mod) {
    return (Array.isArray(mod.headers_masked) ? mod.headers_masked : []).map(function (h) {
      const k = String(h.key || '');
      const hasVal = Boolean(h.has_value);
      return {
        key: k,
        origKey: k,
        value: '',
        value_masked: String(h.value_masked || ''),
        has_value: hasVal,
        keep_existing: hasVal,
        reveal: false
      };
    });
  }

  function mapModuleChartConfigs(mod, state) {
    const allCfg = Array.isArray(mod.chart_config) ? mod.chart_config : [];
    state.isoFields = allCfg
      .filter(function (c) { return c && (typeof c.show_in_kpi === 'boolean' || typeof c.show_in_table === 'boolean' || c.iso_group); })
      .map(function (c) {
        return {
          metric_key: String(c.metric_key || ''),
          iso_group: String(c.iso_group || 'other'),
          unit: '',
          sample_value: null,
          depths: [],
          chart_type: String(c.chart_type || 'auto'),
          show_in_kpi: c.show_in_kpi !== false,
          show_in_table: c.show_in_table !== false,
          label_vi: String(c.label_vi || '')
        };
      });

    state.chartRules = allCfg
      .filter(function (c) { return c && typeof c.show_in_kpi !== 'boolean' && typeof c.show_in_table !== 'boolean' && !c.iso_group; })
      .map(function (c) {
        return {
          metric_key: String(c.metric_key || 'soil_all'),
          chart_type: String(c.chart_type || 'linearea')
        };
      });
  }

  async function populateFormForEdit(state, moduleId, ensureCustomersFn) {
    const { el, escapeHtml } = cfg();
    const { setVal, refreshAllFormViews } = root.PBAdminIotFormState;
    const mod = state.modules.find(function (m) { return Number(m.id) === Number(moduleId); });
    if (!mod) return;

    if (state.customers.length === 0 && typeof ensureCustomersFn === 'function') {
      await ensureCustomersFn();
    }

    state.editingModuleId = Number(mod.id);
    state.editingHasRequestBody = Boolean(mod.has_request_body);
    state.clearSavedRequestBody = false;

    setVal('iotm-module-id', String(mod.id));
    if (el('iotm-edit-banner')) el('iotm-edit-banner').style.display = 'flex';
    if (el('iotm-edit-banner-label')) {
      el('iotm-edit-banner-label').textContent = 'Đang chỉnh sửa Module #' + mod.id + ' — ' + (mod.device_name || '');
    }
    if (el('iotm-btn-save')) {
      el('iotm-btn-save').innerHTML = '<i data-lucide="save" class="lucide-sm"></i> Cập nhật Module #' + escapeHtml(mod.id);
    }

    let resolvedCustId = mod.customer_id ? Number(mod.customer_id) : null;
    if (!resolvedCustId || !state.customers.some(function (c) { return Number(c.id) === resolvedCustId; })) {
      const owner = state.customers.find(function (c) {
        return Array.isArray(c.farms) && c.farms.some(function (f) { return Number(f.id) === Number(mod.farm_id); });
      });
      resolvedCustId = owner ? Number(owner.id) : null;
    }

    setVal('iotm-customer-id', resolvedCustId ? String(resolvedCustId) : '');
    root.PBAdminIotCustomerFarm.onCustomerChange(state, resolvedCustId, mod.farm_id, mod.farm_name);

    setVal('iotm-device-name', mod.device_name || '');
    setVal('iotm-device-type', mod.device_type || 'weather_station');
    setVal('iotm-vendor-name', mod.vendor_name || '');
    setVal('iotm-protocol-preset', mod.protocol_preset || 'custom');
    setVal('iotm-vendor-logo-url', mod.vendor_logo_url || '');
    setVal('iotm-poll-interval', String(mod.poll_interval_sec || 300));
    if (el('iotm-is-active')) el('iotm-is-active').checked = mod.is_active !== false;
    setVal('iotm-http-method', mod.http_method || 'GET');
    setVal('iotm-api-page-url', mod.api_page_url || '');
    setVal('iotm-telemetry-api-url', mod.telemetry_api_url || '');
    setVal('iotm-request-body', '');

    state.headerRows = mapModuleHeaderRows(mod);
    mapModuleChartConfigs(mod, state);
    state.uidBindings = (Array.isArray(mod.uid_bindings) ? mod.uid_bindings : []).map(function (u) {
      return {
        uid: String(u.uid || ''),
        label: String(u.label || ''),
        active: u.active !== false
      };
    });
    state.uidStats = null;

    refreshAllFormViews(state, mod.device_type || 'weather_station');

    const formEl = el('iotm-config-form');
    if (formEl && typeof formEl.scrollIntoView === 'function') {
      formEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  root.PBAdminIotFormEdit = {
    populateFormForEdit
  };
})(typeof window !== 'undefined' ? window : globalThis);
