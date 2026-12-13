(function (root) {
  function cfg() {
    return root.PBAdminIotConfig;
  }

  function updateKpis(state) {
    const { el } = cfg();
    const total = state.modules.length;
    const active = state.modules.filter(function (m) { return m.is_active !== false; }).length;
    const iframeCount = state.modules.filter(function (m) { return m.render_mode === 'IFRAME'; }).length;
    const fallbackOrErr = state.modules.filter(function (m) {
      return m.render_mode === 'TELEMETRY_FALLBACK' || m.render_mode === 'TELEMETRY_JSON' || Boolean(m.last_error);
    }).length;

    if (el('iotm-kpi-total')) el('iotm-kpi-total').textContent = String(total);
    if (el('iotm-kpi-active')) el('iotm-kpi-active').textContent = String(active);
    if (el('iotm-kpi-iframe')) el('iotm-kpi-iframe').textContent = String(iframeCount);
    if (el('iotm-kpi-fallback')) el('iotm-kpi-fallback').textContent = String(fallbackOrErr);
  }

  function renderRenderModeBadge(mode, blocked) {
    const { escapeHtml } = cfg();
    if (mode === 'IFRAME') return '<span class="badge badge-green">IFRAME (Page trong Page)</span>';
    if (mode === 'TELEMETRY_FALLBACK') return '<span class="badge badge-amber">TELEMETRY_FALLBACK</span>';
    if (mode === 'TELEMETRY_JSON') return '<span class="badge badge-blue">TELEMETRY_JSON</span>';
    if (blocked) return '<span class="badge badge-red">IFRAME BLOCKED</span>';
    return '<span class="badge badge-gray">' + escapeHtml(mode || 'AUTO') + '</span>';
  }

  function renderModulesTable(state) {
    const { el, escapeHtml, isSafeDisplayUrl, formatDateTime, refreshLucideIcons, DEVICE_TYPE_LABELS } = cfg();
    const tbody = el('iotm-modules-tbody');
    const countBadge = el('iotm-list-count');
    if (!tbody) return;

    const searchVal = el('iotm-filter-search') ? String(el('iotm-filter-search').value || '').trim().toLowerCase() : '';
    const custFilter = el('iotm-filter-customer') ? el('iotm-filter-customer').value : 'all';
    const presetFilter = el('iotm-filter-preset') ? el('iotm-filter-preset').value : 'all';
    const statusFilter = el('iotm-filter-status') ? el('iotm-filter-status').value : 'all';

    const filtered = state.modules.filter(function (m) {
      if (custFilter !== 'all' && String(m.customer_id || '') !== String(custFilter)) return false;
      if (presetFilter !== 'all' && String(m.protocol_preset || 'custom') !== presetFilter) return false;
      if (statusFilter === 'active' && m.is_active === false) return false;
      if (statusFilter === 'inactive' && m.is_active !== false) return false;
      if (searchVal) {
        const hay = [m.device_name, m.vendor_name, m.customer_name, m.farm_name, m.api_page_url, m.protocol_preset]
          .map(function (x) { return String(x || '').toLowerCase(); })
          .join(' ');
        if (!hay.includes(searchVal)) return false;
      }
      return true;
    });

    if (countBadge) countBadge.textContent = filtered.length + ' / ' + state.modules.length + ' module';

    if (filtered.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" class="empty-state">Chưa có cấu hình Module IoT nào khớp bộ lọc.</td></tr>';
      return;
    }

    let rowsHtml = '';
    for (let i = 0; i < filtered.length; i++) {
      const m = filtered[i];
      const logoCell = isSafeDisplayUrl(m.vendor_logo_url)
        ? '<img src="' + escapeHtml(m.vendor_logo_url) + '" alt="' + escapeHtml(m.vendor_name || m.device_name) + '">'
        : '<i data-lucide="cpu" class="lucide-sm"></i>';
      const typeLabel = Object.prototype.hasOwnProperty.call(DEVICE_TYPE_LABELS, m.device_type)
        ? DEVICE_TYPE_LABELS[m.device_type]
        : (m.device_type || 'Thiết bị IoT');
      const hdrCount = Array.isArray(m.headers_masked) ? m.headers_masked.length : 0;
      const isEnabled = m.is_active !== false;
      const statusClass = isEnabled ? 'is-on' : 'is-off';
      const statusText = isEnabled ? 'Đang bật' : 'Đã tắt';
      const statusSub = isEnabled ? 'User thấy' : 'Ẩn User';
      const methodBadge = m.http_method === 'POST' ? 'badge-amber' : 'badge-blue';
      const lastStatusText = (m.last_http_status !== null && m.last_http_status !== undefined) ? ('HTTP ' + escapeHtml(m.last_http_status)) : 'Chưa test';

      rowsHtml += '<tr class="' + (isEnabled ? '' : 'iotm-row-disabled') + '">';
      rowsHtml += '<td data-label="Thiết bị & Hãng"><div class="iotm-device-cell"><div class="iotm-table-logo">' + logoCell + '</div><div><div style="font-weight:700; color:#0f172a;">' + escapeHtml(m.device_name) + '</div><div style="font-size:11.5px; color:#64748b;">' + escapeHtml(typeLabel) + (m.vendor_name ? ' · ' + escapeHtml(m.vendor_name) : '') + '</div><span class="badge badge-gray" style="margin-top:4px;">' + escapeHtml(m.protocol_preset || 'custom') + '</span></div></div></td>';
      rowsHtml += '<td data-label="Khách hàng & Trang trại"><div style="font-weight:600; color:#0f172a;">' + escapeHtml(m.customer_name || ('Khách hàng #' + (m.customer_id || '—'))) + '</div><div style="font-size:12px; color:#059669; font-weight:600;">' + escapeHtml(m.farm_name || ('Trang trại #' + m.farm_id)) + ' (#' + escapeHtml(m.farm_id) + ')</div></td>';
      rowsHtml += '<td data-label="API Page & Bảo mật"><div><span class="badge ' + methodBadge + '">' + escapeHtml(m.http_method || 'GET') + '</span> <span class="iotm-url-snippet" title="' + escapeHtml(m.api_page_url) + '">' + escapeHtml(m.api_page_url) + '</span></div><div style="margin-top:5px; font-size:11.5px; color:#64748b;">' + hdrCount + ' Header mã hóa' + (m.has_request_body ? ' · Có Request Body' : '') + ' · ' + escapeHtml(m.poll_interval_sec || 300) + 's</div></td>';
      rowsHtml += '<td data-label="Hiển thị & Pull gần nhất"><div>' + renderRenderModeBadge(m.render_mode, m.iframe_blocked) + '</div><div style="margin-top:4px; font-size:11.5px; color:#475569;">' + lastStatusText + ' · ' + escapeHtml(formatDateTime(m.last_pulled_at)) + '</div>' + (m.last_error ? '<div style="margin-top:3px; font-size:11px; color:#dc2626;" title="' + escapeHtml(m.last_error) + '">' + escapeHtml(String(m.last_error).slice(0, 70)) + '</div>' : '') + '</td>';
      rowsHtml += '<td data-label="Trạng thái"><button type="button" role="switch" aria-checked="' + (isEnabled ? 'true' : 'false') + '" aria-label="' + (isEnabled ? 'Vô hiệu hóa module ' : 'Kích hoạt module ') + escapeHtml(m.device_name) + '" class="iotm-table-switch ' + statusClass + '" data-action="toggle-active" data-id="' + escapeHtml(m.id) + '" data-next="' + (isEnabled ? 'false' : 'true') + '"><span class="iotm-sw-track" aria-hidden="true"></span><span class="iotm-sw-meta"><strong>' + statusText + '</strong><small>' + statusSub + '</small></span></button></td>';
      rowsHtml += '<td data-label="Thao tác"><div class="iotm-row-actions"><button type="button" class="btn btn-secondary btn-sm" data-action="test-row" data-id="' + escapeHtml(m.id) + '" title="Kiểm tra kết nối API">Kiểm tra</button><button type="button" class="btn btn-secondary btn-sm" data-action="edit-row" data-id="' + escapeHtml(m.id) + '" title="Chỉnh sửa">Sửa</button><button type="button" class="btn btn-danger btn-sm" data-action="delete-row" data-id="' + escapeHtml(m.id) + '" title="Xóa">Xóa</button></div></td>';
      rowsHtml += '</tr>';
    }

    tbody.innerHTML = rowsHtml;
    refreshLucideIcons();
  }

  async function loadCustomers(state, customersEndpoint) {
    try {
      const data = await root.api(customersEndpoint || '/admin/iot-modules/customers');
      state.customers = Array.isArray(data.customers) ? data.customers : [];
      root.PBAdminIotCustomerFarm.populateCustomerDropdowns(state, function () {
        renderModulesTable(state);
      });
    } catch (err) {
      cfg().notify('Lỗi tải danh sách khách hàng: ' + (err && err.message ? err.message : ''), 'error');
    }
  }

  async function loadModules(state, modulesEndpoint) {
    const { el, escapeHtml, notify } = cfg();
    try {
      const data = await root.api(modulesEndpoint || '/admin/iot-modules');
      state.modules = Array.isArray(data.modules) ? data.modules : [];
      updateKpis(state);
      renderModulesTable(state);
    } catch (err) {
      const tbody = el('iotm-modules-tbody');
      if (tbody) {
        tbody.innerHTML = '<tr><td colspan="6" class="empty-state" style="color:#dc2626;">Lỗi tải danh sách Module: ' + escapeHtml(err && err.message ? err.message : '') + '</td></tr>';
      }
      notify('Lỗi tải danh sách Module IoT: ' + (err && err.message ? err.message : ''), 'error');
    }
  }

  root.PBAdminIotTable = {
    updateKpis,
    renderRenderModeBadge,
    renderModulesTable,
    loadCustomers,
    loadModules
  };
})(typeof window !== 'undefined' ? window : globalThis);
