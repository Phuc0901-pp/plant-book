(function () {
  const ENDPOINTS = {
    modules: '/admin/iot-modules',
    customers: '/admin/iot-modules/customers',
    testConnection: '/admin/iot-modules/test-connection'
  };

  const cfg = window.PBAdminIotConfig;
  const apiMod = window.PBAdminIotApi;
  const controls = window.PBAdminIotFormControls;
  const custFarm = window.PBAdminIotCustomerFarm;
  const headersMod = window.PBAdminIotHeaders;
  const isoMod = window.PBAdminIotIsoFields;
  const chartUid = window.PBAdminIotChartUid;
  const motion = window.PBAdminIotMotion;
  const formState = window.PBAdminIotFormState;
  const formEdit = window.PBAdminIotFormEdit;
  const diagMod = window.PBAdminIotDiagnostics;
  const tableMod = window.PBAdminIotTable;
  const crudMod = window.PBAdminIotCrud;
  const state = cfg.createState();

  function loadCustomers() {
    return tableMod.loadCustomers(state, ENDPOINTS.customers);
  }

  function loadModules() {
    return tableMod.loadModules(state, ENDPOINTS.modules);
  }

  function bindResizeHandlers() {
    if (state.resizeBound) return;
    state.resizeBound = true;
    let studioResizeRaf = 0;
    let cardsResizeRaf = 0;
    window.addEventListener('resize', function () {
      if (!studioResizeRaf) {
        studioResizeRaf = requestAnimationFrame(function () {
          studioResizeRaf = 0;
          motion.updateActiveStudioThumb(state);
        });
      }
      if (!cardsResizeRaf) {
        cardsResizeRaf = requestAnimationFrame(function () {
          cardsResizeRaf = 0;
          const curType = cfg.el('iotm-device-type') ? cfg.el('iotm-device-type').value : 'weather_station';
          motion.syncProductCardSelection(curType, false);
        });
      }
    });
  }

  function onEl(id, evt, fn) {
    const node = cfg.el(id);
    if (node) node.addEventListener(evt, fn);
  }

  function bindEvents() {
    if (state.eventsBound) return;
    state.eventsBound = true;
    const { el, notify, escapeHtml } = cfg;
    const ensureAuthHeaders = apiMod.getAuthHeaders;

    [
      ['iotm-btn-new-module', 'click', function () {
        formState.resetModuleForm(state, false);
        const custSel = el('iotm-customer-id');
        if (custSel) custSel.focus();
      }],
      ['iotm-btn-refresh', 'click', initIotModulesPage],
      ['iotm-btn-cancel-edit', 'click', function () { formState.resetModuleForm(state, false); }],
      ['iotm-btn-reset', 'click', function () { formState.resetModuleForm(state, false); }],
      ['iotm-customer-id', 'change', function () { custFarm.onCustomerChange(state, el('iotm-customer-id')?.value || '', null, null); }],
      ['iotm-farm-id', 'change', function () { custFarm.updateFarmMetaDisplay(state); }],
      ['iotm-protocol-preset', 'change', function () { controls.updatePresetHint(state, true); }],
      ['iotm-http-method', 'change', function () { controls.updateRequestBodyVisibility(state); }],
      ['iotm-vendor-logo-url', 'input', controls.updateLogoPreview],
      ['iotm-btn-clear-body', 'click', function () { state.clearSavedRequestBody = !state.clearSavedRequestBody; controls.updateRequestBodyVisibility(state); }],
      ['iotm-btn-add-header', 'click', function () { if (typeof ensureAuthHeaders === 'function') headersMod.addHeaderRow(state); }],
      ['iotm-btn-test-connection', 'click', function () { diagMod.testCurrentModuleConnection(state, ENDPOINTS.testConnection); }],
      ['iotm-btn-inspect-iso', 'click', function () { diagMod.testCurrentModuleConnection(state, ENDPOINTS.testConnection); }],
      ['iotm-btn-parse-uids', 'click', function () {
        const stats = chartUid.parseAndAddUids(state, el('iotm-uid-import-text')?.value || '');
        notify(stats.added > 0 ? ('Đã nạp ' + stats.added + ' UID hợp lệ vào danh sách.') : ('Không có UID mới nào được nạp (trùng: ' + stats.duplicates + ', lỗi: ' + stats.invalid + ').'), stats.added > 0 ? 'success' : 'info');
      }],
      ['iotm-btn-clear-uids', 'click', function () {
        state.uidBindings.splice(0, state.uidBindings.length);
        state.uidStats = null;
        if (el('iotm-uid-import-text')) el('iotm-uid-import-text').value = '';
        chartUid.renderUidBindings(state);
      }],
      ['iotm-uid-file-input', 'change', function () {
        const file = el('iotm-uid-file-input')?.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = function () {
          const text = String(reader.result || '');
          if (el('iotm-uid-import-text')) el('iotm-uid-import-text').value = text;
          notify('Đã đọc tệp CSV: +' + chartUid.parseAndAddUids(state, text).added + ' UID hợp lệ.');
        };
        reader.readAsText(file);
      }],
      ['iotm-btn-add-chart-rule', 'click', function () { state.chartRules.push({ metric_key: 'soil_all', chart_type: 'linearea' }); chartUid.renderChartRules(state); }],
      ['iotm-config-form', 'submit', function (e) { e.preventDefault(); crudMod.submitModuleForm(state, ENDPOINTS.modules, loadModules); }],
      ['iotm-btn-confirm-delete', 'click', function () { if (typeof escapeHtml === 'function') crudMod.confirmDeleteModule(state, ENDPOINTS.modules, loadModules); }]
    ].forEach(function (item) { onEl(item[0], item[1], item[2]); });

    headersMod.bindHeaderEvents(state);
    ['iotm-filter-search', 'iotm-filter-customer', 'iotm-filter-preset', 'iotm-filter-status'].forEach(function (id) {
      onEl(id, id === 'iotm-filter-search' ? 'input' : 'change', function () { tableMod.renderModulesTable(state); });
    });

    onEl('iotm-modules-tbody', 'click', function (e) {
      const btn = e.target && e.target.closest ? e.target.closest('[data-action]') : null;
      const id = btn ? Number(btn.dataset.id) : 0;
      if (!btn || !id) return;
      const act = btn.dataset.action;
      if (act === 'test-row') diagMod.testSavedModule(state, ENDPOINTS.modules, id);
      else if (act === 'edit-row') formEdit.populateFormForEdit(state, id, loadCustomers);
      else if (act === 'delete-row') crudMod.openDeleteModal(state, id);
      else if (act === 'toggle-active') crudMod.toggleModuleActive(state, ENDPOINTS.modules, id, btn.dataset.next === 'true', loadModules);
    });

    onEl('iotm-delete-modal', 'click', function (e) {
      const delModal = el('iotm-delete-modal');
      if (e.target === delModal || (e.target && e.target.closest && e.target.closest('[data-action="close-delete-modal"]'))) {
        crudMod.closeDeleteModal(state);
      }
    });
  }

  async function initIotModulesPage() {
    bindEvents();
    bindResizeHandlers();
    motion.initProductCards(state);
    motion.initStudioTabs(state);
    controls.updatePresetHint(state, false);
    controls.updateRequestBodyVisibility(state);
    headersMod.renderHeaderRows(state);
    chartUid.renderChartRules(state);
    isoMod.renderIsoFields(state);
    chartUid.renderUidBindings(state);
    motion.syncProductCardSelection('weather_station', false);
    await Promise.all([loadCustomers(), loadModules()]);
    cfg.refreshLucideIcons();
  }

  window.initIotModulesPage = initIotModulesPage;
  window.loadIotModules = loadModules;
})();
