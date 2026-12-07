(function() {
  const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

  const PRESET_META = {
    axistech: {
      label: 'Axistech / AxisStream',
      suggestedMethod: 'GET',
      placeholder: 'https://api.axistech.com.au/...',
      hint: 'Hỗ trợ Axistech Cloud (recentData / soilprobe / waterflow / waterlevel).'
    },
    xiaoma: {
      label: 'Xiaoma Cloud HTTP v6',
      suggestedMethod: 'POST',
      placeholder: 'https://.../end_data/one',
      hint: 'Hỗ trợ Xiaoma HTTP v6 (end_data/one, interval_one, special_device).'
    },
    tbsgagtech: {
      label: 'TBSG AgTech Module',
      suggestedMethod: 'GET',
      placeholder: 'https://axistech.tbsgagtech.synology.me/tbsgagtech/v1/modules/devices/...',
      hint: 'Hỗ trợ trang API Page nhúng (Page trong Page) hoặc JSON dự phòng /api/tbsgagtech/...'
    },
    custom: {
      label: 'Tùy chỉnh (Custom JSON / HTML)',
      suggestedMethod: 'GET',
      placeholder: 'https://...',
      hint: 'Hỗ trợ API HTTP/HTTPS trả về HTML (nhúng Iframe) hoặc JSON chuẩn hóa.'
    }
  };

  const DEVICE_TYPE_LABELS = {
    weather_station: 'Trạm thời tiết',
    weather_forecast: 'Dự báo thời tiết theo điểm',
    soil_sensor: 'Cảm biến đất đa tầng',
    water_monitor: 'Giám sát nước & tưới',
    gateway: 'Bộ điều khiển / Gateway',
    multi_sensor: 'Tổ hợp đa cảm biến'
  };

  const state = {
    customers: [],
    modules: [],
    editingModuleId: null,
    editingHasRequestBody: false,
    clearSavedRequestBody: false,
    headerRows: [],
    chartRules: [],
    isoFields: [],
    uidBindings: [],
    uidStats: null,
    activeStudioTab: 0,
    isSubmitting: false,
    isTesting: false,
    pendingDeleteId: null,
    eventsBound: false
  };

  const ISO_GROUP_LABELS = {
    soil_multidepth: 'Đất đa tầng (ISO 19156)',
    atmosphere: 'Khí tượng / Không khí',
    water: 'Nước & Tưới tiêu',
    device_health: 'Trạng thái thiết bị / Pin',
    identity_time: 'Định danh & Thời gian (ISO 8601)',
    other: 'Chỉ số khác'
  };

  const CHART_METRIC_OPTIONS = [
    { key: 'soil_all', label: 'Tất cả cảm biến đất đa tầng (N tầng)' },
    { key: 'soil_moisture', label: 'Độ ẩm đất (%)' },
    { key: 'soil_temperature', label: 'Nhiệt độ đất (°C)' },
    { key: 'soil_ph', label: 'Độ pH đất' },
    { key: 'soil_ec', label: 'Độ dẫn điện đất (EC)' },
    { key: 'soil_salinity', label: 'Độ mặn đất (ppm)' },
    { key: 'soil_n', label: 'Đạm đất (N)' },
    { key: 'soil_p', label: 'Lân đất (P)' },
    { key: 'soil_k', label: 'Kali đất (K)' },
    { key: 'temperature', label: 'Nhiệt độ không khí (°C)' },
    { key: 'humidity', label: 'Độ ẩm không khí (%)' },
    { key: 'atmos_pressure', label: 'Áp suất khí quyển (hPa)' },
    { key: 'wind_speed', label: 'Tốc độ gió (km/h)' },
    { key: 'wind_direction', label: 'Hướng gió (Radar)' },
    { key: 'rainfall_last_24hrs', label: 'Lượng mưa (mm)' },
    { key: 'all_fields', label: 'Tỷ trọng trường dữ liệu (Pie)' }
  ];

  const CHART_TYPE_OPTIONS = [
    { value: 'auto', label: 'Tự động (ISO)' },
    { value: 'linearea', label: 'Line-Area (Đường + Vùng đa tầng)' },
    { value: 'line', label: 'Line (Đường)' },
    { value: 'column', label: 'Column (Cột)' },
    { value: 'columnline', label: 'Column-Line (Cột + Đường)' },
    { value: 'pie', label: 'Pie (Tròn)' },
    { value: 'radar', label: 'Radar (Hướng gió)' },
    { value: 'none', label: 'Không vẽ đồ thị' }
  ];

  function el(id) {
    return document.getElementById(id);
  }

  function escapeHtml(v) {
    if (v === null || v === undefined) return '';
    return String(v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function isSafeDisplayUrl(rawUrl) {
    const trimmed = String(rawUrl || '').trim();
    if (!trimmed) return false;
    if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) return false;
    if (trimmed.startsWith('/')) return true;
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch (_) {
      return false;
    }
  }

  function formatDateTime(d) {
    if (!d) return 'Chưa pull';
    try {
      const dt = new Date(d);
      if (Number.isNaN(dt.getTime())) return String(d);
      return dt.toLocaleString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch (_) {
      return String(d);
    }
  }

  function notify(msg, type) {
    if (typeof window.toast === 'function') {
      window.toast(msg, type || 'success');
    }
  }

  function refreshLucideIcons() {
    if (typeof window.refreshIcons === 'function') {
      window.refreshIcons();
    }
  }

  function readCsrfCookieFallback() {
    if (typeof window.getAdminCsrfToken === 'function') {
      return window.getAdminCsrfToken() || '';
    }
    if (typeof document === 'undefined' || !document.cookie) return '';
    const prefix = 'pb_csrf=';
    const parts = document.cookie.split(';');
    for (let i = 0; i < parts.length; i++) {
      const item = parts[i].trim();
      if (item.startsWith(prefix)) {
        try {
          return decodeURIComponent(item.slice(prefix.length));
        } catch (_) {
          return item.slice(prefix.length);
        }
      }
    }
    return '';
  }

  function getAuthHeaders(extraHeaders) {
    const currentToken = typeof window.token === 'string' ? window.token : '';
    const headers = Object.assign({ 'Content-Type': 'application/json' }, extraHeaders || {});
    if (currentToken) {
      headers['Authorization'] = 'Bearer ' + currentToken;
    }
    const csrf = readCsrfCookieFallback();
    if (csrf && !headers['X-CSRF-Token'] && !headers['x-csrf-token']) {
      headers['X-CSRF-Token'] = csrf;
    }
    return headers;
  }

  async function callTestEndpoint(endpointPath, payload, retried) {
    const base = typeof window.API === 'string' && window.API ? window.API : '/api';
    const currentToken = typeof window.token === 'string' ? window.token : '';
    const csrfToken = readCsrfCookieFallback();
    const opts = {
      method: 'POST',
      body: JSON.stringify(payload || {})
    };
    const fetchOpts = typeof window.buildAdminFetchOptions === 'function'
      ? window.buildAdminFetchOptions(opts, currentToken)
      : {
          method: 'POST',
          credentials: 'include',
          headers: getAuthHeaders(),
          body: opts.body
        };

    const res = await fetch(base + endpointPath, fetchOpts);
    const hasCsrf = Boolean(csrfToken);
    if (res.status === 401 && !retried && (currentToken || hasCsrf) && typeof window.tryAdminRefreshJwtToken === 'function') {
      const refreshed = await window.tryAdminRefreshJwtToken();
      if (refreshed) {
        return callTestEndpoint(endpointPath, payload, true);
      }
    }

    if (res.status === 401) {
      if (typeof window.logout === 'function') window.logout();
      throw new Error('Phiên đăng nhập quản trị đã hết hạn.');
    }

    let data = {};
    const ct = res.headers.get('content-type') || '';
    if (ct.includes('application/json')) {
      data = await res.json().catch(function() { return {}; });
    } else {
      const txt = await res.text().catch(function() { return ''; });
      try {
        data = JSON.parse(txt);
      } catch (_) {
        data = {
          success: false,
          ok: false,
          http_status: res.status,
          response_kind: 'ERROR',
          render_mode: 'NONE',
          iframe_allowed: false,
          iframe_blocked: false,
          diagnostic_message: txt || ('Lỗi HTTP ' + res.status)
        };
      }
    }

    if (data && typeof data === 'object' && data.http_status === undefined && !res.ok) {
      data.http_status = res.status;
    }

    return { ok: res.ok, status: res.status, data: data };
  }

  function updateLogoPreview() {
    const input = el('iotm-vendor-logo-url');
    const img = el('iotm-logo-preview-img');
    const fallback = el('iotm-logo-preview-fallback');
    if (!input || !img || !fallback) return;

    const url = String(input.value || '').trim();
    if (!url || !isSafeDisplayUrl(url)) {
      img.style.display = 'none';
      img.removeAttribute('src');
      fallback.style.display = 'inline-flex';
      return;
    }

    img.onerror = function() {
      img.style.display = 'none';
      fallback.style.display = 'inline-flex';
    };
    img.onload = function() {
      img.style.display = 'block';
      fallback.style.display = 'none';
    };
    img.src = url;
  }

  function updatePresetHint(applySuggestedMethod) {
    const presetSel = el('iotm-protocol-preset');
    const hintEl = el('iotm-preset-hint');
    const urlInput = el('iotm-api-page-url');
    const methodSel = el('iotm-http-method');
    if (!presetSel) return;

    const meta = Object.prototype.hasOwnProperty.call(PRESET_META, presetSel.value)
      ? PRESET_META[presetSel.value]
      : PRESET_META.custom;
    if (hintEl) hintEl.textContent = meta.hint;
    if (urlInput) urlInput.placeholder = meta.placeholder;
    if (applySuggestedMethod && methodSel && !state.editingModuleId && urlInput && !String(urlInput.value || '').trim()) {
      methodSel.value = meta.suggestedMethod;
      updateRequestBodyVisibility();
    }
  }

  function updateRequestBodyVisibility() {
    const methodSel = el('iotm-http-method');
    const groupEl = el('iotm-request-body-group');
    const statusEl = el('iotm-request-body-status');
    const statusTextEl = el('iotm-request-body-status-text');
    const clearBtn = el('iotm-btn-clear-body');
    if (!groupEl) return;

    const method = methodSel ? methodSel.value : 'GET';
    const hasSavedBody = Boolean(state.editingModuleId && state.editingHasRequestBody);
    groupEl.style.display = (method === 'POST' || hasSavedBody) ? 'block' : 'none';

    if (statusEl) {
      statusEl.style.display = hasSavedBody ? 'flex' : 'none';
      if (state.clearSavedRequestBody) {
        statusEl.classList.add('is-clearing');
        if (statusTextEl) statusTextEl.textContent = 'Sẽ xóa Request Body đã lưu khi cập nhật (trừ khi nhập nội dung mới).';
        if (clearBtn) clearBtn.textContent = 'Giữ lại body đã lưu';
      } else {
        statusEl.classList.remove('is-clearing');
        if (statusTextEl) statusTextEl.textContent = 'Đã lưu Request Body được mã hóa. Để trống để giữ nguyên hoặc nhập mới để ghi đè.';
        if (clearBtn) clearBtn.textContent = 'Xóa body đã lưu';
      }
    }
  }

  function populateCustomerDropdowns() {
    const formSel = el('iotm-customer-id');
    const farmSel = el('iotm-farm-id');
    const filterSel = el('iotm-filter-customer');
    const prevFormVal = formSel ? formSel.value : '';
    const prevFarmVal = farmSel ? farmSel.value : '';
    const prevFilterVal = filterSel ? filterSel.value : 'all';

    if (formSel) {
      let opts = '<option value="">— Chọn khách hàng —</option>';
      for (let i = 0; i < state.customers.length; i++) {
        const c = state.customers[i];
        const name = escapeHtml(c.full_name || c.email || ('Khách hàng #' + c.id));
        const contact = escapeHtml(c.phone || c.email || ('ID ' + c.id));
        const farmCount = Array.isArray(c.farms) ? c.farms.length : 0;
        opts += '<option value="' + escapeHtml(c.id) + '">' + name + ' (' + contact + ') — ' + farmCount + ' trang trại</option>';
      }
      formSel.innerHTML = opts;
      if (prevFormVal) {
        formSel.value = prevFormVal;
        if (formSel.value === prevFormVal) {
          onCustomerChange(prevFormVal, prevFarmVal || null, null);
        } else {
          onCustomerChange('', null, null);
        }
      }
    }

    if (filterSel) {
      let fOpts = '<option value="all">Tất cả khách hàng</option>';
      for (let i = 0; i < state.customers.length; i++) {
        const c = state.customers[i];
        const name = escapeHtml(c.full_name || c.email || ('Khách hàng #' + c.id));
        fOpts += '<option value="' + escapeHtml(c.id) + '">' + name + '</option>';
      }
      filterSel.innerHTML = fOpts;
      const targetFilter = prevFilterVal || 'all';
      filterSel.value = targetFilter;
      if (filterSel.value !== targetFilter) {
        filterSel.value = 'all';
        if (state.modules.length > 0) {
          renderModulesTable();
        }
      }
    }
  }

  function updateFarmMetaDisplay() {
    const custSel = el('iotm-customer-id');
    const farmSel = el('iotm-farm-id');
    const farmMetaEl = el('iotm-farm-meta');
    if (!farmSel || !farmMetaEl) return;

    const farmId = Number(farmSel.value);
    if (!farmId) {
      farmMetaEl.style.display = 'none';
      farmMetaEl.innerHTML = '';
      return;
    }

    const custId = custSel ? Number(custSel.value) : 0;
    const customer = state.customers.find(function(c) { return Number(c.id) === custId; });
    const farm = customer && Array.isArray(customer.farms)
      ? customer.farms.find(function(f) { return Number(f.id) === farmId; })
      : null;

    if (!farm) {
      farmMetaEl.style.display = 'flex';
      farmMetaEl.innerHTML = '<span><strong>Mã trang trại:</strong> #' + escapeHtml(farmId) + '</span>';
      return;
    }

    const parts = ['<span><strong>Trang trại:</strong> ' + escapeHtml(farm.name) + ' (#' + escapeHtml(farm.id) + ')</span>'];
    if (farm.area !== null && farm.area !== undefined && farm.area !== '') {
      parts.push('<span><strong>Diện tích:</strong> ' + escapeHtml(farm.area) + ' m²</span>');
    }
    if (farm.latitude !== null && farm.latitude !== undefined && farm.longitude !== null && farm.longitude !== undefined) {
      parts.push('<span><strong>GPS:</strong> ' + escapeHtml(farm.latitude) + ', ' + escapeHtml(farm.longitude) + '</span>');
    }
    farmMetaEl.innerHTML = parts.join('');
    farmMetaEl.style.display = 'flex';
  }

  function onCustomerChange(customerId, selectedFarmId, fallbackFarmName) {
    const farmSel = el('iotm-farm-id');
    const custMetaEl = el('iotm-customer-meta');
    const warnEl = el('iotm-farm-warning');
    if (!farmSel) return;

    if (warnEl) {
      warnEl.style.display = 'none';
      warnEl.innerHTML = '';
    }

    const cid = Number(customerId);
    const customer = cid ? state.customers.find(function(c) { return Number(c.id) === cid; }) : null;

    if (!customer) {
      if (custMetaEl) {
        custMetaEl.style.display = 'none';
        custMetaEl.innerHTML = '';
      }
      if (selectedFarmId) {
        farmSel.disabled = false;
        farmSel.innerHTML = '<option value="' + escapeHtml(selectedFarmId) + '">' + escapeHtml(fallbackFarmName || ('Trang trại #' + selectedFarmId)) + ' (#' + escapeHtml(selectedFarmId) + ')</option>';
        farmSel.value = String(selectedFarmId);
        if (warnEl) {
          warnEl.innerHTML = '<i data-lucide="alert-triangle" class="lucide-xs"></i><span>Không tìm thấy chủ sở hữu cũ trong danh sách khách hàng. Bạn có thể giữ nguyên trang trại này hoặc gán lại khách hàng.</span>';
          warnEl.style.display = 'flex';
          refreshLucideIcons();
        }
      } else {
        farmSel.disabled = true;
        farmSel.innerHTML = '<option value="">— Vui lòng chọn khách hàng trước —</option>';
      }
      updateFarmMetaDisplay();
      return;
    }

    const farms = Array.isArray(customer.farms) ? customer.farms : [];
    if (custMetaEl) {
      const contactParts = [];
      contactParts.push('<span><strong>Khách hàng:</strong> ' + escapeHtml(customer.full_name || ('#' + customer.id)) + '</span>');
      if (customer.email) contactParts.push('<span><strong>Email:</strong> ' + escapeHtml(customer.email) + '</span>');
      if (customer.phone) contactParts.push('<span><strong>SĐT:</strong> ' + escapeHtml(customer.phone) + '</span>');
      contactParts.push('<span><strong>Số trang trại:</strong> ' + escapeHtml(farms.length) + '</span>');
      custMetaEl.innerHTML = contactParts.join('');
      custMetaEl.style.display = 'flex';
    }

    if (farms.length === 0) {
      if (selectedFarmId) {
        farmSel.disabled = false;
        farmSel.innerHTML = '<option value="' + escapeHtml(selectedFarmId) + '">' + escapeHtml(fallbackFarmName || ('Trang trại #' + selectedFarmId)) + ' (#' + escapeHtml(selectedFarmId) + ')</option>';
        farmSel.value = String(selectedFarmId);
      } else {
        farmSel.disabled = true;
        farmSel.innerHTML = '<option value="">Khách hàng này chưa có trang trại</option>';
      }
      if (warnEl) {
        warnEl.innerHTML = '<i data-lucide="alert-circle" class="lucide-xs"></i><span>Khách hàng chưa sở hữu trang trại nào. Cần tạo trang trại trước khi gắn Module IoT.</span>';
        warnEl.style.display = 'flex';
        refreshLucideIcons();
      }
      updateFarmMetaDisplay();
      return;
    }

    let html = '<option value="">— Chọn trang trại —</option>';
    for (let i = 0; i < farms.length; i++) {
      const f = farms[i];
      const areaLabel = (f.area !== null && f.area !== undefined && f.area !== '') ? (' · ' + escapeHtml(f.area) + ' m²') : '';
      html += '<option value="' + escapeHtml(f.id) + '">' + escapeHtml(f.name) + ' (#' + escapeHtml(f.id) + ')' + areaLabel + '</option>';
    }

    const hasSelected = selectedFarmId && farms.some(function(f) { return Number(f.id) === Number(selectedFarmId); });
    if (selectedFarmId && !hasSelected) {
      html += '<option value="' + escapeHtml(selectedFarmId) + '">' + escapeHtml(fallbackFarmName || ('Trang trại #' + selectedFarmId)) + ' (#' + escapeHtml(selectedFarmId) + ')</option>';
    }

    farmSel.disabled = false;
    farmSel.innerHTML = html;

    if (selectedFarmId) {
      farmSel.value = String(selectedFarmId);
    } else if (farms.length === 1) {
      farmSel.value = String(farms[0].id);
    } else {
      farmSel.value = '';
    }
    updateFarmMetaDisplay();
  }

  function renderHeaderRows() {
    const listEl = el('iotm-headers-list');
    const emptyEl = el('iotm-headers-empty');
    if (!listEl) return;

    if (!state.headerRows.length) {
      listEl.innerHTML = '';
      if (emptyEl) emptyEl.style.display = 'block';
      return;
    }
    if (emptyEl) emptyEl.style.display = 'none';

    let html = '';
    for (let i = 0; i < state.headerRows.length; i++) {
      const row = state.headerRows[i];
      const isKeeping = Boolean(row.keep_existing);
      const canRestore = Boolean(row.has_value && !isKeeping && row.key.trim().toLowerCase() === String(row.origKey || '').trim().toLowerCase());
      const inputType = row.reveal ? 'text' : 'password';
      const valPlaceholder = isKeeping
        ? ('Đã mã hóa (' + escapeHtml(row.value_masked || '••••') + ') — nhập mới để đổi')
        : 'Giá trị Header (VD: Bearer ...)';

      html += '<div class="iotm-header-row" data-hdr-row="' + i + '">';
      html += '<div><input type="text" data-hdr-field="key" data-idx="' + i + '" value="' + escapeHtml(row.key) + '" placeholder="Header Key (VD: Authorization, X-API-Key)"></div>';
      html += '<div class="iotm-hdr-val-wrap">';
      html += '<input type="' + inputType + '" data-hdr-field="value" data-idx="' + i + '" value="' + escapeHtml(row.value) + '" placeholder="' + valPlaceholder + '">';
      if (isKeeping) {
        html += '<span class="iotm-keep-pill" data-keep-pill="' + i + '">Giữ bí mật cũ</span>';
      } else if (canRestore) {
        html += '<button type="button" class="btn btn-secondary btn-sm" data-action="restore-header" data-idx="' + i + '" title="Khôi phục giá trị đã mã hóa">Giữ cũ</button>';
      }
      html += '</div>';
      html += '<div class="iotm-hdr-actions">';
      html += '<button type="button" class="iotm-icon-btn" data-action="toggle-reveal-header" data-idx="' + i + '" title="' + (row.reveal ? 'Ẩn giá trị' : 'Hiện giá trị vừa nhập') + '"><i data-lucide="' + (row.reveal ? 'eye-off' : 'eye') + '" class="lucide-xs"></i></button>';
      html += '<button type="button" class="iotm-icon-btn is-danger" data-action="remove-header" data-idx="' + i + '" title="Xóa Header"><i data-lucide="trash-2" class="lucide-xs"></i></button>';
      html += '</div>';
      html += '</div>';
    }

    listEl.innerHTML = html;
    refreshLucideIcons();
  }

  function addHeaderRow() {
    state.headerRows.push({
      key: '',
      origKey: '',
      value: '',
      value_masked: '',
      has_value: false,
      keep_existing: false,
      reveal: false
    });
    renderHeaderRows();
  }

  function buildHeadersPayload() {
    const out = [];
    for (let i = 0; i < state.headerRows.length; i++) {
      const row = state.headerRows[i];
      const cleanKey = String(row.key || '').replace(/[\r\n\0]+/g, '').trim();
      if (!cleanKey || DANGEROUS_KEYS.has(cleanKey.toLowerCase())) continue;
      if (row.keep_existing === true) {
        out.push({ key: cleanKey, keep_existing: true });
      } else {
        out.push({ key: cleanKey, value: String(row.value || '').replace(/[\r\n\0]+/g, '') });
      }
    }
    return out;
  }

  function buildModulePayload(forTest) {
    const custVal = el('iotm-customer-id') ? el('iotm-customer-id').value : '';
    const farmVal = el('iotm-farm-id') ? el('iotm-farm-id').value : '';
    const deviceName = el('iotm-device-name') ? String(el('iotm-device-name').value || '').trim() : '';
    const deviceType = el('iotm-device-type') ? el('iotm-device-type').value : 'weather_station';
    const vendorName = el('iotm-vendor-name') ? String(el('iotm-vendor-name').value || '').trim() : '';
    const vendorLogoUrl = el('iotm-vendor-logo-url') ? String(el('iotm-vendor-logo-url').value || '').trim() : '';
    const protocolPreset = el('iotm-protocol-preset') ? el('iotm-protocol-preset').value : 'custom';
    const pollInterval = el('iotm-poll-interval') ? parseInt(el('iotm-poll-interval').value, 10) : 300;
    const isActive = el('iotm-is-active') ? Boolean(el('iotm-is-active').checked) : true;
    const httpMethod = el('iotm-http-method') ? el('iotm-http-method').value : 'GET';
    const apiPageUrl = el('iotm-api-page-url') ? String(el('iotm-api-page-url').value || '').trim() : '';
    const telemetryApiUrl = el('iotm-telemetry-api-url') ? String(el('iotm-telemetry-api-url').value || '').trim() : '';
    const rawBody = el('iotm-request-body') ? el('iotm-request-body').value : '';

    const payload = {
      customer_id: custVal ? Number(custVal) : null,
      farm_id: farmVal ? Number(farmVal) : null,
      device_name: deviceName,
      device_type: deviceType,
      vendor_name: vendorName,
      vendor_logo_url: vendorLogoUrl,
      protocol_preset: protocolPreset,
      http_method: httpMethod,
      api_page_url: apiPageUrl,
      telemetry_api_url: telemetryApiUrl,
      headers: buildHeadersPayload(),
      chart_config: buildChartRulesPayload(),
      uid_bindings: buildUidBindingsPayload(),
      poll_interval_sec: Number.isFinite(pollInterval) ? pollInterval : 300,
      is_active: isActive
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

  function buildChartRulesPayload() {
    const merged = new Map();
    (Array.isArray(state.isoFields) ? state.isoFields : []).forEach(function(f) {
      if (!f || !String(f.metric_key || '').trim()) return;
      const key = String(f.metric_key).trim();
      const entry = {
        metric_key: key,
        chart_type: String(f.chart_type || 'auto').trim(),
        iso_group: String(f.iso_group || 'other').trim(),
        show_in_kpi: f.show_in_kpi !== false,
        show_in_table: f.show_in_table !== false
      };
      if (String(f.label_vi || '').trim()) {
        entry.label_vi = String(f.label_vi).trim();
      }
      merged.set(key, entry);
    });
    (Array.isArray(state.chartRules) ? state.chartRules : []).forEach(function(r) {
      if (!r || !String(r.metric_key || '').trim()) return;
      const key = String(r.metric_key).trim();
      const prev = merged.get(key) || { metric_key: key };
      merged.set(key, {
        ...prev,
        metric_key: key,
        chart_type: String(r.chart_type || 'linearea').trim()
      });
    });
    return Array.from(merged.values());
  }

  function buildUidBindingsPayload() {
    return (Array.isArray(state.uidBindings) ? state.uidBindings : [])
      .filter(function(u) { return u && String(u.uid || '').trim().length >= 2; })
      .map(function(u) {
        return {
          uid: String(u.uid).trim(),
          label: String(u.label || '').trim(),
          active: u.active !== false
        };
      });
  }

  function mergeIsoFieldsFromDiag(diag) {
    const schema = diag && diag.iso_schema && Array.isArray(diag.iso_schema.fields)
      ? diag.iso_schema.fields
      : [];
    if (schema.length === 0) return;
    const savedMap = new Map();
    buildChartRulesPayload().forEach(function(c) {
      savedMap.set(c.metric_key, c);
    });
    state.isoFields = schema.map(function(f) {
      const saved = savedMap.get(f.metric_key);
      return {
        metric_key: f.metric_key,
        iso_group: (saved && saved.iso_group) || f.iso_group || 'other',
        unit: f.unit || '',
        sample_value: f.sample_value,
        depths: Array.isArray(f.depths) ? f.depths : [],
        chart_type: (saved && saved.chart_type) || f.suggested_chart_type || 'auto',
        show_in_kpi: saved && typeof saved.show_in_kpi === 'boolean' ? saved.show_in_kpi : f.suggested_show_in_kpi !== false,
        show_in_table: saved && typeof saved.show_in_table === 'boolean' ? saved.show_in_table : f.suggested_show_in_table !== false,
        label_vi: (saved && saved.label_vi) || ''
      };
    });
    renderIsoFields();
  }

  function renderIsoFields() {
    const listEl = el('iotm-iso-fields-list');
    const emptyEl = el('iotm-iso-fields-empty');
    if (!listEl) return;
    listEl.innerHTML = '';
    const fields = Array.isArray(state.isoFields) ? state.isoFields : [];
    if (emptyEl) emptyEl.style.display = fields.length === 0 ? 'block' : 'none';
    if (fields.length === 0) return;

    const groups = new Map();
    fields.forEach(function(f, idx) {
      const g = f.iso_group || 'other';
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g).push({ field: f, idx });
    });

    groups.forEach(function(items, groupKey) {
      const card = document.createElement('div');
      card.className = 'iotm-iso-group-card';

      const head = document.createElement('div');
      head.className = 'iotm-iso-group-head';
      head.innerHTML = '<span>' + escapeHtml(ISO_GROUP_LABELS[groupKey] || groupKey) + '</span>' +
        '<span class="badge badge-gray">' + items.length + ' trường</span>';
      card.appendChild(head);

      items.forEach(function(item) {
        const f = item.field;
        const idx = item.idx;
        const row = document.createElement('div');
        row.className = 'iotm-iso-row';

        const meta = document.createElement('div');
        meta.className = 'iotm-iso-field-meta';
        const depthBadge = f.depths && f.depths.length > 1 ? (' · ' + f.depths.length + ' tầng') : '';
        const sampleStr = f.sample_value !== null && f.sample_value !== undefined
          ? (String(f.sample_value) + (f.unit ? ' ' + f.unit : '') + depthBadge)
          : (f.unit || '—');
        meta.innerHTML = '<div class="iotm-iso-field-key">' + escapeHtml(f.metric_key) + '</div>' +
          '<div class="iotm-iso-field-sample">' + escapeHtml(sampleStr) + '</div>';

        const labelIn = document.createElement('input');
        labelIn.type = 'text';
        labelIn.placeholder = 'Nhãn tiếng Việt (tùy chọn)';
        labelIn.value = f.label_vi || '';
        labelIn.setAttribute('aria-label', 'Nhãn tiếng Việt cho ' + f.metric_key);
        labelIn.addEventListener('input', function() {
          state.isoFields[idx].label_vi = labelIn.value;
        });

        const selType = document.createElement('select');
        selType.setAttribute('aria-label', 'Loại đồ thị cho ' + f.metric_key);
        CHART_TYPE_OPTIONS.forEach(function(opt) {
          const o = document.createElement('option');
          o.value = opt.value;
          o.textContent = opt.label;
          if (opt.value === f.chart_type) o.selected = true;
          selType.appendChild(o);
        });
        selType.addEventListener('change', function() {
          state.isoFields[idx].chart_type = selType.value;
        });

        const kpiWrap = document.createElement('label');
        kpiWrap.className = 'iotm-sw-wrap';
        const kpiIn = document.createElement('input');
        kpiIn.type = 'checkbox';
        kpiIn.className = 'iotm-sw-in';
        kpiIn.checked = f.show_in_kpi !== false;
        kpiIn.setAttribute('role', 'switch');
        kpiIn.setAttribute('aria-label', 'Hiện KPI ' + f.metric_key);
        kpiIn.addEventListener('change', function() {
          state.isoFields[idx].show_in_kpi = kpiIn.checked;
        });
        const kpiSw = document.createElement('span');
        kpiSw.className = 'iotm-sw';
        kpiSw.setAttribute('aria-hidden', 'true');
        const kpiTxt = document.createElement('span');
        kpiTxt.textContent = 'KPI';
        kpiWrap.appendChild(kpiIn);
        kpiWrap.appendChild(kpiSw);
        kpiWrap.appendChild(kpiTxt);

        const tblWrap = document.createElement('label');
        tblWrap.className = 'iotm-sw-wrap';
        const tblIn = document.createElement('input');
        tblIn.type = 'checkbox';
        tblIn.className = 'iotm-sw-in';
        tblIn.checked = f.show_in_table !== false;
        tblIn.setAttribute('role', 'switch');
        tblIn.setAttribute('aria-label', 'Hiện trong Bảng ' + f.metric_key);
        tblIn.addEventListener('change', function() {
          state.isoFields[idx].show_in_table = tblIn.checked;
        });
        const tblSw = document.createElement('span');
        tblSw.className = 'iotm-sw';
        tblSw.setAttribute('aria-hidden', 'true');
        const tblTxt = document.createElement('span');
        tblTxt.textContent = 'Bảng';
        tblWrap.appendChild(tblIn);
        tblWrap.appendChild(tblSw);
        tblWrap.appendChild(tblTxt);

        row.appendChild(meta);
        row.appendChild(labelIn);
        row.appendChild(selType);
        row.appendChild(kpiWrap);
        row.appendChild(tblWrap);
        card.appendChild(row);
      });

      listEl.appendChild(card);
    });
  }

  function parseAndAddUids(rawText) {
    const lines = String(rawText || '').split(/\r?\n/);
    const existingSet = new Set(state.uidBindings.map(function(u) { return String(u.uid || '').toLowerCase(); }));
    let added = 0;
    let duplicates = 0;
    let invalid = 0;
    lines.forEach(function(line) {
      const trimmed = String(line || '').trim();
      if (!trimmed) return;
      const parts = trimmed.split(/[,\t;]/);
      const uid = String(parts[0] || '').trim();
      const label = parts.slice(1).join(' ').trim().slice(0, 120);
      if (!uid || uid.length < 2 || uid.length > 80 || !/^[A-Za-z0-9_.:-]+$/.test(uid) || DANGEROUS_KEYS.has(uid.toLowerCase())) {
        invalid += 1;
        return;
      }
      const key = uid.toLowerCase();
      if (existingSet.has(key)) {
        duplicates += 1;
        return;
      }
      existingSet.add(key);
      state.uidBindings.push({ uid, label, active: true });
      added += 1;
    });
    state.uidStats = { added, duplicates, invalid, total: state.uidBindings.length };
    renderUidBindings();
    return state.uidStats;
  }

  function renderUidBindings() {
    const listEl = el('iotm-uid-preview-list');
    const emptyEl = el('iotm-uid-empty');
    const statsEl = el('iotm-uid-stats');
    if (statsEl) {
      const s = state.uidStats;
      statsEl.innerHTML = '<span class="badge badge-green">Tổng UID: ' + state.uidBindings.length + '</span>' +
        (s ? ('<span class="badge badge-gray">Mới nạp: ' + s.added + '</span>' +
          '<span class="badge badge-amber">Trùng: ' + s.duplicates + '</span>' +
          (s.invalid > 0 ? '<span class="badge badge-red">Sai định dạng: ' + s.invalid + '</span>' : '')) : '');
    }
    if (!listEl) return;
    listEl.innerHTML = '';
    if (emptyEl) emptyEl.style.display = state.uidBindings.length === 0 ? 'block' : 'none';
    listEl.style.display = state.uidBindings.length === 0 ? 'none' : 'block';

    state.uidBindings.forEach(function(item, idx) {
      const row = document.createElement('div');
      row.className = 'iotm-uid-item';
      const info = document.createElement('div');
      info.innerHTML = '<strong class="iotm-mono">' + escapeHtml(item.uid) + '</strong>' +
        (item.label ? (' <span style="color:#64748b;">· ' + escapeHtml(item.label) + '</span>') : '');
      const btnDel = document.createElement('button');
      btnDel.type = 'button';
      btnDel.className = 'btn btn-secondary btn-sm';
      btnDel.textContent = 'Xóa';
      btnDel.addEventListener('click', function() {
        state.uidBindings.splice(idx, 1);
        renderUidBindings();
      });
      row.appendChild(info);
      row.appendChild(btnDel);
      listEl.appendChild(row);
    });
  }

  function initStudioTabs() {
    const tabList = document.querySelector('.iotm-studio-tabs');
    if (!tabList) return;
    const thumb = tabList.querySelector('.iotm-studio-thumb');
    const tabs = Array.prototype.slice.call(tabList.querySelectorAll('.iotm-studio-tab'));
    const panels = tabs.map(function(t) { return el(t.getAttribute('aria-controls')); }).filter(Boolean);
    if (tabs.length === 0) return;

    function updateThumb(idx, dir) {
      if (!thumb) return;
      const t = tabs[idx];
      const w = tabList.clientWidth || 1;
      thumb.style.setProperty('--tl', dir > 0 ? '0.42s' : '0.26s');
      thumb.style.setProperty('--tr', dir > 0 ? '0.26s' : '0.42s');
      thumb.style.setProperty('--l', t.offsetLeft + 'px');
      thumb.style.setProperty('--r', Math.max(4, w - t.offsetLeft - t.offsetWidth) + 'px');
    }

    function selectTab(idx, focus) {
      const prev = state.activeStudioTab;
      if (idx < 0 || idx >= tabs.length) return;
      const dir = idx >= prev ? 1 : -1;
      state.activeStudioTab = idx;
      tabs.forEach(function(t, k) {
        t.setAttribute('aria-selected', String(k === idx));
        t.tabIndex = k === idx ? 0 : -1;
      });
      panels.forEach(function(p, k) {
        p.classList.toggle('is-on', k === idx);
      });
      updateThumb(idx, dir);
      if (focus) tabs[idx].focus({ preventScroll: true });
    }

    tabs.forEach(function(t, i) {
      t.addEventListener('click', function() { selectTab(i, false); });
    });
    tabList.addEventListener('keydown', function(e) {
      const n = tabs.length;
      const cur = state.activeStudioTab;
      const next = e.key === 'ArrowRight' ? (cur + 1) % n
        : e.key === 'ArrowLeft' ? (cur - 1 + n) % n
        : e.key === 'Home' ? 0
        : e.key === 'End' ? n - 1
        : null;
      if (next === null) return;
      e.preventDefault();
      selectTab(next, true);
    });
    let studioResizeRaf = 0;
    window.addEventListener('resize', function() {
      if (studioResizeRaf) return;
      studioResizeRaf = requestAnimationFrame(function() {
        studioResizeRaf = 0;
        updateThumb(state.activeStudioTab, 1);
      });
    });
    updateThumb(0, 1);
  }

  function syncProductCardSelection(deviceType, shouldFocus) {
    const grp = el('iotm-product-cards');
    if (!grp) return;
    const frame = grp.querySelector('.iotm-prod-frame');
    const opts = Array.prototype.slice.call(grp.querySelectorAll('.iotm-prod-opt'));
    if (opts.length === 0) return;
    const matched = opts.find(function(o) { return o.dataset.deviceType === deviceType; }) || opts[0];
    opts.forEach(function(o) {
      const on = o === matched;
      o.setAttribute('aria-checked', String(on));
      o.tabIndex = on ? 0 : -1;
    });
    if (frame && matched) {
      frame.style.top = matched.offsetTop + 'px';
      frame.style.height = matched.offsetHeight + 'px';
    }
    if (shouldFocus && matched) matched.focus();
  }

  function initProductCards() {
    const grp = el('iotm-product-cards');
    if (!grp) return;
    const frame = grp.querySelector('.iotm-prod-frame');
    const opts = Array.prototype.slice.call(grp.querySelectorAll('.iotm-prod-opt'));
    if (opts.length === 0) return;

    function selectCard(opt, focus) {
      const devType = opt.dataset.deviceType || 'weather_station';
      const preset = opt.dataset.preset || 'tbsgagtech';
      const vendor = opt.dataset.vendor || '';
      if (el('iotm-device-type')) el('iotm-device-type').value = devType;
      if (el('iotm-protocol-preset')) {
        el('iotm-protocol-preset').value = preset;
        updatePresetHint(false);
      }
      if (el('iotm-vendor-name') && !String(el('iotm-vendor-name').value || '').trim() && vendor) {
        el('iotm-vendor-name').value = vendor;
      }
      syncProductCardSelection(devType, focus);
    }

    opts.forEach(function(opt, idx) {
      opt.addEventListener('click', function() { selectCard(opt, false); });
      opt.addEventListener('keydown', function(e) {
        const d = (e.key === 'ArrowDown' || e.key === 'ArrowRight') ? 1
          : (e.key === 'ArrowUp' || e.key === 'ArrowLeft') ? -1
          : 0;
        if (!d) return;
        e.preventDefault();
        selectCard(opts[(idx + d + opts.length) % opts.length], true);
      });
    });

    const devSelect = el('iotm-device-type');
    if (devSelect) {
      devSelect.addEventListener('change', function() {
        syncProductCardSelection(devSelect.value, false);
      });
    }

    let cardsResizeRaf = 0;
    window.addEventListener('resize', function() {
      if (cardsResizeRaf) return;
      cardsResizeRaf = requestAnimationFrame(function() {
        cardsResizeRaf = 0;
        const curType = el('iotm-device-type') ? el('iotm-device-type').value : 'weather_station';
        syncProductCardSelection(curType, false);
      });
    });

    if (frame) frame.style.transition = 'none';
    syncProductCardSelection(el('iotm-device-type') ? el('iotm-device-type').value : 'weather_station', false);
    requestAnimationFrame(function() {
      requestAnimationFrame(function() {
        if (frame) frame.style.transition = '';
      });
    });
  }

  function renderChartRules() {
    const listEl = el('iotm-chart-rules-list');
    const emptyEl = el('iotm-chart-rules-empty');
    if (!listEl) return;
    listEl.innerHTML = '';
    const rows = Array.isArray(state.chartRules) ? state.chartRules : [];
    if (emptyEl) emptyEl.style.display = rows.length === 0 ? 'block' : 'none';

    rows.forEach(function(rule, idx) {
      const row = document.createElement('div');
      row.className = 'iotm-header-row';
      row.dataset.index = String(idx);

      const selMetric = document.createElement('select');
      selMetric.setAttribute('aria-label', 'Chọn trường dữ liệu');
      CHART_METRIC_OPTIONS.forEach(function(opt) {
        const o = document.createElement('option');
        o.value = opt.key;
        o.textContent = opt.label;
        if (opt.key === rule.metric_key) o.selected = true;
        selMetric.appendChild(o);
      });
      selMetric.addEventListener('change', function() {
        state.chartRules[idx].metric_key = selMetric.value;
      });

      const selType = document.createElement('select');
      selType.setAttribute('aria-label', 'Chọn loại đồ thị');
      CHART_TYPE_OPTIONS.forEach(function(opt) {
        const o = document.createElement('option');
        o.value = opt.value;
        o.textContent = opt.label;
        if (opt.value === rule.chart_type) o.selected = true;
        selType.appendChild(o);
      });
      selType.addEventListener('change', function() {
        state.chartRules[idx].chart_type = selType.value;
      });

      const btnDel = document.createElement('button');
      btnDel.type = 'button';
      btnDel.className = 'btn btn-secondary btn-sm';
      btnDel.textContent = 'Xóa';
      btnDel.addEventListener('click', function() {
        state.chartRules.splice(idx, 1);
        renderChartRules();
      });

      row.appendChild(selMetric);
      row.appendChild(selType);
      row.appendChild(btnDel);
      listEl.appendChild(row);
    });
  }

  function resetModuleForm(keepDiagnostics) {
    state.editingModuleId = null;
    state.editingHasRequestBody = false;
    state.clearSavedRequestBody = false;
    state.headerRows = [];
    state.chartRules = [];
    state.isoFields = [];
    state.uidBindings = [];
    state.uidStats = null;

    if (el('iotm-module-id')) el('iotm-module-id').value = '';
    if (el('iotm-edit-banner')) el('iotm-edit-banner').style.display = 'none';
    if (el('iotm-btn-save')) el('iotm-btn-save').innerHTML = '<i data-lucide="save" class="lucide-sm"></i> Lưu cấu hình Module';

    if (el('iotm-customer-id')) el('iotm-customer-id').value = '';
    onCustomerChange('', null, null);

    if (el('iotm-device-name')) el('iotm-device-name').value = '';
    if (el('iotm-device-type')) el('iotm-device-type').value = 'weather_station';
    if (el('iotm-vendor-name')) el('iotm-vendor-name').value = '';
    if (el('iotm-protocol-preset')) el('iotm-protocol-preset').value = 'axistech';
    if (el('iotm-vendor-logo-url')) el('iotm-vendor-logo-url').value = '';
    if (el('iotm-poll-interval')) el('iotm-poll-interval').value = '300';
    if (el('iotm-is-active')) el('iotm-is-active').checked = true;
    if (el('iotm-http-method')) el('iotm-http-method').value = 'GET';
    if (el('iotm-api-page-url')) el('iotm-api-page-url').value = '';
    if (el('iotm-telemetry-api-url')) el('iotm-telemetry-api-url').value = '';
    if (el('iotm-request-body')) el('iotm-request-body').value = '';
    if (el('iotm-uid-import-text')) el('iotm-uid-import-text').value = '';

    updateLogoPreview();
    updatePresetHint(false);
    updateRequestBodyVisibility();
    renderHeaderRows();
    renderChartRules();
    renderIsoFields();
    renderUidBindings();
    syncProductCardSelection('weather_station', false);

    if (!keepDiagnostics) {
      if (el('iotm-diag-empty')) el('iotm-diag-empty').style.display = 'block';
      if (el('iotm-diag-result')) el('iotm-diag-result').style.display = 'none';
      if (el('iotm-diag-latency')) {
        el('iotm-diag-latency').className = 'badge badge-gray';
        el('iotm-diag-latency').textContent = 'Chưa kiểm tra';
      }
    }
    refreshLucideIcons();
  }

  async function populateFormForEdit(moduleId) {
    const mod = state.modules.find(function(m) { return Number(m.id) === Number(moduleId); });
    if (!mod) return;

    if (state.customers.length === 0) {
      await loadCustomers();
    }

    state.editingModuleId = Number(mod.id);
    state.editingHasRequestBody = Boolean(mod.has_request_body);
    state.clearSavedRequestBody = false;

    if (el('iotm-module-id')) el('iotm-module-id').value = String(mod.id);
    if (el('iotm-edit-banner')) el('iotm-edit-banner').style.display = 'flex';
    if (el('iotm-edit-banner-label')) {
      el('iotm-edit-banner-label').textContent = 'Đang chỉnh sửa Module #' + mod.id + ' — ' + (mod.device_name || '');
    }
    if (el('iotm-btn-save')) {
      el('iotm-btn-save').innerHTML = '<i data-lucide="save" class="lucide-sm"></i> Cập nhật Module #' + escapeHtml(mod.id);
    }

    let resolvedCustId = mod.customer_id ? Number(mod.customer_id) : null;
    if (!resolvedCustId || !state.customers.some(function(c) { return Number(c.id) === resolvedCustId; })) {
      const owner = state.customers.find(function(c) {
        return Array.isArray(c.farms) && c.farms.some(function(f) { return Number(f.id) === Number(mod.farm_id); });
      });
      resolvedCustId = owner ? Number(owner.id) : null;
    }

    if (el('iotm-customer-id')) {
      el('iotm-customer-id').value = resolvedCustId ? String(resolvedCustId) : '';
    }
    onCustomerChange(resolvedCustId, mod.farm_id, mod.farm_name);

    if (el('iotm-device-name')) el('iotm-device-name').value = mod.device_name || '';
    if (el('iotm-device-type')) el('iotm-device-type').value = mod.device_type || 'weather_station';
    if (el('iotm-vendor-name')) el('iotm-vendor-name').value = mod.vendor_name || '';
    if (el('iotm-protocol-preset')) el('iotm-protocol-preset').value = mod.protocol_preset || 'custom';
    if (el('iotm-vendor-logo-url')) el('iotm-vendor-logo-url').value = mod.vendor_logo_url || '';
    if (el('iotm-poll-interval')) el('iotm-poll-interval').value = String(mod.poll_interval_sec || 300);
    if (el('iotm-is-active')) el('iotm-is-active').checked = mod.is_active !== false;
    if (el('iotm-http-method')) el('iotm-http-method').value = mod.http_method || 'GET';
    if (el('iotm-api-page-url')) el('iotm-api-page-url').value = mod.api_page_url || '';
    if (el('iotm-telemetry-api-url')) el('iotm-telemetry-api-url').value = mod.telemetry_api_url || '';
    if (el('iotm-request-body')) el('iotm-request-body').value = '';

    state.headerRows = (Array.isArray(mod.headers_masked) ? mod.headers_masked : []).map(function(h) {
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

    const allCfg = Array.isArray(mod.chart_config) ? mod.chart_config : [];
    state.isoFields = allCfg
      .filter(function(c) { return c && (typeof c.show_in_kpi === 'boolean' || typeof c.show_in_table === 'boolean' || c.iso_group); })
      .map(function(c) {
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
      .filter(function(c) { return c && typeof c.show_in_kpi !== 'boolean' && typeof c.show_in_table !== 'boolean' && !c.iso_group; })
      .map(function(c) {
        return {
          metric_key: String(c.metric_key || 'soil_all'),
          chart_type: String(c.chart_type || 'linearea')
        };
      });

    state.uidBindings = (Array.isArray(mod.uid_bindings) ? mod.uid_bindings : []).map(function(u) {
      return {
        uid: String(u.uid || ''),
        label: String(u.label || ''),
        active: u.active !== false
      };
    });
    state.uidStats = null;

    updateLogoPreview();
    updatePresetHint(false);
    updateRequestBodyVisibility();
    renderHeaderRows();
    renderChartRules();
    renderIsoFields();
    renderUidBindings();
    syncProductCardSelection(mod.device_type || 'weather_station', false);
    refreshLucideIcons();

    const formEl = el('iotm-config-form');
    if (formEl && typeof formEl.scrollIntoView === 'function') {
      formEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function renderDiagnostics(diag) {
    const emptyEl = el('iotm-diag-empty');
    const resultEl = el('iotm-diag-result');
    const latencyBadge = el('iotm-diag-latency');
    const bannerEl = el('iotm-diag-banner');
    const bannerTitle = el('iotm-diag-banner-title');
    const bannerMsg = el('iotm-diag-banner-msg');
    if (!resultEl) return;

    if (emptyEl) emptyEl.style.display = 'none';
    resultEl.style.display = 'block';

    const ok = Boolean(diag && (diag.ok || diag.success));
    const latencyVal = diag && diag.latency_ms !== undefined && diag.latency_ms !== null ? Number(diag.latency_ms) : 0;

    if (latencyBadge) {
      latencyBadge.className = ok ? 'badge badge-green' : 'badge badge-red';
      latencyBadge.textContent = (ok ? 'OK · ' : 'FAIL · ') + latencyVal + ' ms';
    }

    if (bannerEl) {
      bannerEl.className = 'iotm-diag-banner ' + (ok ? 'is-ok' : 'is-fail');
    }
    if (bannerTitle) {
      bannerTitle.innerHTML = ok
        ? '<i data-lucide="check-circle-2" class="lucide-sm"></i> Kết nối API thành công'
        : '<i data-lucide="x-circle" class="lucide-sm"></i> Kết nối API thất bại';
    }
    if (bannerMsg) {
      bannerMsg.textContent = (diag && (diag.diagnostic_message || diag.error)) || (ok ? 'Đã nhận phản hồi hợp lệ.' : 'Không thể kết nối tới API.');
    }

    const httpStatusVal = (diag && diag.http_status !== undefined && diag.http_status !== null) ? String(diag.http_status) : '—';
    if (el('iotm-diag-http-status')) el('iotm-diag-http-status').textContent = httpStatusVal;
    if (el('iotm-diag-latency-val')) el('iotm-diag-latency-val').textContent = latencyVal + ' ms';
    if (el('iotm-diag-response-kind')) el('iotm-diag-response-kind').textContent = (diag && diag.response_kind) ? String(diag.response_kind) : '—';
    if (el('iotm-diag-render-mode')) el('iotm-diag-render-mode').textContent = (diag && diag.render_mode) ? String(diag.render_mode) : 'NONE';
    if (el('iotm-diag-content-type')) el('iotm-diag-content-type').textContent = (diag && diag.content_type) ? String(diag.content_type) : '—';
    if (el('iotm-diag-vendor')) el('iotm-diag-vendor').textContent = (diag && diag.detected_vendor) ? String(diag.detected_vendor) : '—';
    if (el('iotm-diag-metrics-count')) {
      const cnt = diag && diag.preview_metrics_count !== undefined && diag.preview_metrics_count !== null ? Number(diag.preview_metrics_count) : 0;
      el('iotm-diag-metrics-count').textContent = String(cnt);
    }

    const iframeEl = el('iotm-diag-iframe-status');
    if (iframeEl) {
      if (diag && diag.iframe_allowed) {
        iframeEl.innerHTML = '<span class="badge badge-green">Cho phép nhúng Iframe (Page trong Page)</span>';
      } else if (diag && diag.iframe_blocked) {
        const reason = diag.block_reason ? (' (' + escapeHtml(diag.block_reason) + ')') : '';
        iframeEl.innerHTML = '<span class="badge badge-amber">Bị chặn nhúng Iframe' + reason + '</span>';
      } else if (diag && diag.block_reason) {
        iframeEl.innerHTML = '<span class="badge badge-red">' + escapeHtml(diag.block_reason) + '</span>';
      } else {
        iframeEl.innerHTML = '<span class="badge badge-gray">Hiển thị Telemetry chuẩn hóa</span>';
      }
    }

    const readingsWrap = el('iotm-diag-readings-wrap');
    const readingsBody = el('iotm-diag-readings-body');
    const readings = diag && Array.isArray(diag.preview_readings) ? diag.preview_readings : [];
    if (readingsWrap && readingsBody) {
      if (readings.length === 0) {
        readingsWrap.style.display = 'none';
        readingsBody.innerHTML = '';
      } else {
        let rowsHtml = '';
        const limit = Math.min(readings.length, 25);
        for (let i = 0; i < limit; i++) {
          const r = readings[i] || {};
          const label = escapeHtml(r.label || r.metric_key || '—');
          const val = escapeHtml(r.value !== undefined && r.value !== null ? r.value : '—');
          const unit = escapeHtml(r.unit || '');
          const depthText = (r.depth_cm !== undefined && r.depth_cm !== null) ? (escapeHtml(r.depth_cm) + ' cm') : (r.depth_level ? escapeHtml(r.depth_level) : '');
          const tsText = r.recorded_at_utc ? escapeHtml(formatDateTime(r.recorded_at_utc)) : '';
          const metaText = [depthText, tsText].filter(Boolean).join(' · ') || '—';
          rowsHtml += '<tr><td>' + label + '</td><td><strong>' + val + '</strong></td><td>' + unit + '</td><td>' + metaText + '</td></tr>';
        }
        readingsBody.innerHTML = rowsHtml;
        readingsWrap.style.display = 'block';
      }
    }

    refreshLucideIcons();
  }

  async function testCurrentModuleConnection() {
    if (state.isTesting) return;
    const telemetryInput = el('iotm-telemetry-api-url');
    const urlInput = el('iotm-api-page-url');
    const telemetryUrl = telemetryInput ? String(telemetryInput.value || '').trim() : '';
    const apiUrl = urlInput ? String(urlInput.value || '').trim() : '';
    if (!telemetryUrl && !apiUrl) {
      notify('Vui lòng nhập URL REST API (JSON) hoặc URL API Page trước khi kiểm tra.', 'error');
      if (telemetryInput) telemetryInput.focus();
      else if (urlInput) urlInput.focus();
      return;
    }

    const btn = el('iotm-btn-test-connection');
    const origHtml = btn ? btn.innerHTML : '';
    state.isTesting = true;
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<i data-lucide="loader-2" class="lucide-spin lucide-sm"></i> Đang đọc & kiểm tra...';
      refreshLucideIcons();
    }

    try {
      const payload = buildModulePayload(true);
      const res = await callTestEndpoint('/admin/iot-modules/test-connection', payload, false);
      renderDiagnostics(res.data);
      mergeIsoFieldsFromDiag(res.data);
      if (res.data && (res.data.ok || res.data.success)) {
        notify('Đọc REST API & phân tích trường ISO thành công!');
      } else {
        notify((res.data && (res.data.diagnostic_message || res.data.error)) || 'Kết nối API thất bại.', 'error');
      }
    } catch (err) {
      renderDiagnostics({
        ok: false,
        http_status: 0,
        response_kind: 'ERROR',
        render_mode: 'NONE',
        iframe_allowed: false,
        iframe_blocked: false,
        diagnostic_message: err && err.message ? err.message : 'Lỗi kiểm tra kết nối.'
      });
      notify('Lỗi kiểm tra kết nối: ' + (err && err.message ? err.message : ''), 'error');
    } finally {
      state.isTesting = false;
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = origHtml;
        refreshLucideIcons();
      }
    }
  }

  async function testSavedModule(moduleId) {
    if (state.isTesting) return;
    state.isTesting = true;
    notify('Đang kiểm tra kết nối Module #' + moduleId + '...', 'info');
    try {
      const res = await callTestEndpoint('/admin/iot-modules/' + Number(moduleId) + '/test', {}, false);
      renderDiagnostics(res.data);
      const panel = el('iotm-diagnostic-panel');
      if (panel && typeof panel.scrollIntoView === 'function') {
        panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
      if (res.data && (res.data.ok || res.data.success)) {
        notify('Module #' + moduleId + ' kết nối ổn định.');
      } else {
        notify((res.data && (res.data.diagnostic_message || res.data.error)) || ('Module #' + moduleId + ' kiểm tra thất bại.'), 'error');
      }
    } catch (err) {
      notify('Lỗi kiểm tra Module #' + moduleId + ': ' + (err && err.message ? err.message : ''), 'error');
    } finally {
      state.isTesting = false;
    }
  }

  async function submitModuleForm() {
    if (state.isSubmitting) return;
    const payload = buildModulePayload(false);
    if (!payload.customer_id) {
      notify('Vui lòng chọn Khách hàng ở bước (1).', 'error');
      return;
    }
    if (!payload.farm_id) {
      notify('Vui lòng chọn Trang trại khách hàng sở hữu ở bước (2).', 'error');
      return;
    }
    if (!payload.device_name) {
      notify('Vui lòng nhập Tên thiết bị ở bước (3).', 'error');
      return;
    }
    if (!payload.telemetry_api_url && !payload.api_page_url) {
      notify('Vui lòng nhập URL REST API (JSON) hoặc URL API Page ở bước (4).', 'error');
      return;
    }

    const btn = el('iotm-btn-save');
    const origHtml = btn ? btn.innerHTML : '';
    let savedAndReset = false;
    state.isSubmitting = true;
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<i data-lucide="loader-2" class="lucide-spin lucide-sm"></i> Đang lưu...';
      refreshLucideIcons();
    }

    try {
      if (state.editingModuleId) {
        await window.api('/admin/iot-modules/' + state.editingModuleId, {
          method: 'PUT',
          body: JSON.stringify(payload)
        });
        notify('Đã cập nhật cấu hình Module IoT #' + state.editingModuleId + '!');
      } else {
        await window.api('/admin/iot-modules', {
          method: 'POST',
          body: JSON.stringify(payload)
        });
        notify('Đã tích hợp Module IoT mới thành công!');
      }
      resetModuleForm(true);
      savedAndReset = true;
      await loadModules();
    } catch (err) {
      notify('Lỗi lưu cấu hình: ' + (err && err.message ? err.message : ''), 'error');
    } finally {
      state.isSubmitting = false;
      if (btn) {
        btn.disabled = false;
        if (!savedAndReset) {
          btn.innerHTML = origHtml;
        }
        refreshLucideIcons();
      }
    }
  }

  async function toggleModuleActive(moduleId, nextActive) {
    try {
      await window.api('/admin/iot-modules/' + Number(moduleId), {
        method: 'PUT',
        body: JSON.stringify({ is_active: Boolean(nextActive) })
      });
      notify(nextActive ? 'Đã bật Module #' + moduleId + ' — Hiển thị trên giao diện User' : 'Đã vô hiệu hóa Module #' + moduleId + ' — Đã ẩn khỏi giao diện User');
      await loadModules();
    } catch (err) {
      notify('Lỗi cập nhật trạng thái: ' + (err && err.message ? err.message : ''), 'error');
      renderModulesTable();
    }
  }

  function openDeleteModal(moduleId) {
    const mod = state.modules.find(function(m) { return Number(m.id) === Number(moduleId); });
    state.pendingDeleteId = Number(moduleId);
    const msgEl = el('iotm-delete-msg');
    if (msgEl) {
      const name = mod && mod.device_name ? mod.device_name : ('Module #' + moduleId);
      msgEl.textContent = 'Bạn có chắc chắn muốn xóa cấu hình "' + name + '" (#' + moduleId + ') khỏi trang trại không? Toàn bộ dữ liệu header đã mã hóa sẽ bị xóa.';
    }
    const modal = el('iotm-delete-modal');
    if (modal) modal.style.display = 'flex';
  }

  function closeDeleteModal() {
    state.pendingDeleteId = null;
    const modal = el('iotm-delete-modal');
    if (modal) modal.style.display = 'none';
  }

  async function confirmDeleteModule() {
    if (!state.pendingDeleteId) return;
    const targetId = state.pendingDeleteId;
    const btn = el('iotm-btn-confirm-delete');
    if (btn) btn.disabled = true;
    try {
      await window.api('/admin/iot-modules/' + targetId, { method: 'DELETE' });
      closeDeleteModal();
      if (state.editingModuleId === targetId) {
        resetModuleForm(false);
      }
      notify('Đã xóa cấu hình Module IoT #' + targetId + '.');
      await loadModules();
    } catch (err) {
      notify('Lỗi xóa Module: ' + (err && err.message ? err.message : ''), 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function updateKpis() {
    const total = state.modules.length;
    const active = state.modules.filter(function(m) { return m.is_active !== false; }).length;
    const iframeCount = state.modules.filter(function(m) { return m.render_mode === 'IFRAME'; }).length;
    const fallbackOrErr = state.modules.filter(function(m) {
      return m.render_mode === 'TELEMETRY_FALLBACK' || m.render_mode === 'TELEMETRY_JSON' || Boolean(m.last_error);
    }).length;

    if (el('iotm-kpi-total')) el('iotm-kpi-total').textContent = String(total);
    if (el('iotm-kpi-active')) el('iotm-kpi-active').textContent = String(active);
    if (el('iotm-kpi-iframe')) el('iotm-kpi-iframe').textContent = String(iframeCount);
    if (el('iotm-kpi-fallback')) el('iotm-kpi-fallback').textContent = String(fallbackOrErr);
  }

  function renderRenderModeBadge(mode, blocked) {
    if (mode === 'IFRAME') return '<span class="badge badge-green">IFRAME (Page trong Page)</span>';
    if (mode === 'TELEMETRY_FALLBACK') return '<span class="badge badge-amber">TELEMETRY_FALLBACK</span>';
    if (mode === 'TELEMETRY_JSON') return '<span class="badge badge-blue">TELEMETRY_JSON</span>';
    if (blocked) return '<span class="badge badge-red">IFRAME BLOCKED</span>';
    return '<span class="badge badge-gray">' + escapeHtml(mode || 'AUTO') + '</span>';
  }

  function renderModulesTable() {
    const tbody = el('iotm-modules-tbody');
    const countBadge = el('iotm-list-count');
    if (!tbody) return;

    const searchVal = el('iotm-filter-search') ? String(el('iotm-filter-search').value || '').trim().toLowerCase() : '';
    const custFilter = el('iotm-filter-customer') ? el('iotm-filter-customer').value : 'all';
    const presetFilter = el('iotm-filter-preset') ? el('iotm-filter-preset').value : 'all';
    const statusFilter = el('iotm-filter-status') ? el('iotm-filter-status').value : 'all';

    const filtered = state.modules.filter(function(m) {
      if (custFilter !== 'all' && String(m.customer_id || '') !== String(custFilter)) return false;
      if (presetFilter !== 'all' && String(m.protocol_preset || 'custom') !== presetFilter) return false;
      if (statusFilter === 'active' && m.is_active === false) return false;
      if (statusFilter === 'inactive' && m.is_active !== false) return false;
      if (searchVal) {
        const hay = [
          m.device_name,
          m.vendor_name,
          m.customer_name,
          m.farm_name,
          m.api_page_url,
          m.protocol_preset
        ].map(function(x) { return String(x || '').toLowerCase(); }).join(' ');
        if (!hay.includes(searchVal)) return false;
      }
      return true;
    });

    if (countBadge) {
      countBadge.textContent = filtered.length + ' / ' + state.modules.length + ' module';
    }

    if (filtered.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" class="empty-state">Chưa có cấu hình Module IoT nào khớp bộ lọc.</td></tr>';
      return;
    }

    let rowsHtml = '';
    for (let i = 0; i < filtered.length; i++) {
      const m = filtered[i];
      const logoOk = isSafeDisplayUrl(m.vendor_logo_url);
      const logoCell = logoOk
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

  async function loadCustomers() {
    try {
      const data = await window.api('/admin/iot-modules/customers');
      state.customers = Array.isArray(data.customers) ? data.customers : [];
      populateCustomerDropdowns();
    } catch (err) {
      notify('Lỗi tải danh sách khách hàng: ' + (err && err.message ? err.message : ''), 'error');
    }
  }

  async function loadModules() {
    try {
      const data = await window.api('/admin/iot-modules');
      state.modules = Array.isArray(data.modules) ? data.modules : [];
      updateKpis();
      renderModulesTable();
    } catch (err) {
      const tbody = el('iotm-modules-tbody');
      if (tbody) {
        tbody.innerHTML = '<tr><td colspan="6" class="empty-state" style="color:#dc2626;">Lỗi tải danh sách Module: ' + escapeHtml(err && err.message ? err.message : '') + '</td></tr>';
      }
      notify('Lỗi tải danh sách Module IoT: ' + (err && err.message ? err.message : ''), 'error');
    }
  }

  function bindEvents() {
    if (state.eventsBound) return;
    state.eventsBound = true;

    const btnNew = el('iotm-btn-new-module');
    if (btnNew) {
      btnNew.addEventListener('click', function() {
        resetModuleForm(false);
        const custSel = el('iotm-customer-id');
        if (custSel) custSel.focus();
      });
    }

    const btnRefresh = el('iotm-btn-refresh');
    if (btnRefresh) {
      btnRefresh.addEventListener('click', function() {
        initIotModulesPage();
      });
    }

    const btnCancelEdit = el('iotm-btn-cancel-edit');
    if (btnCancelEdit) {
      btnCancelEdit.addEventListener('click', function() {
        resetModuleForm(false);
      });
    }

    const btnReset = el('iotm-btn-reset');
    if (btnReset) {
      btnReset.addEventListener('click', function() {
        resetModuleForm(false);
      });
    }

    const custSel = el('iotm-customer-id');
    if (custSel) {
      custSel.addEventListener('change', function() {
        onCustomerChange(custSel.value, null, null);
      });
    }

    const farmSel = el('iotm-farm-id');
    if (farmSel) {
      farmSel.addEventListener('change', updateFarmMetaDisplay);
    }

    const presetSel = el('iotm-protocol-preset');
    if (presetSel) {
      presetSel.addEventListener('change', function() {
        updatePresetHint(true);
      });
    }

    const logoInput = el('iotm-vendor-logo-url');
    if (logoInput) {
      logoInput.addEventListener('input', updateLogoPreview);
    }

    const methodSel = el('iotm-http-method');
    if (methodSel) {
      methodSel.addEventListener('change', updateRequestBodyVisibility);
    }

    const clearBodyBtn = el('iotm-btn-clear-body');
    if (clearBodyBtn) {
      clearBodyBtn.addEventListener('click', function() {
        state.clearSavedRequestBody = !state.clearSavedRequestBody;
        updateRequestBodyVisibility();
      });
    }

    const addHeaderBtn = el('iotm-btn-add-header');
    if (addHeaderBtn) {
      addHeaderBtn.addEventListener('click', addHeaderRow);
    }

    const headersList = el('iotm-headers-list');
    if (headersList) {
      headersList.addEventListener('input', function(e) {
        const target = e.target;
        if (!target || !target.dataset) return;
        const idx = Number(target.dataset.idx);
        const field = target.dataset.hdrField;
        const row = state.headerRows[idx];
        if (!row || !field) return;

        if (field === 'key') {
          row.key = target.value;
          if (row.has_value && target.value.trim().toLowerCase() !== String(row.origKey || '').trim().toLowerCase()) {
            row.keep_existing = false;
            row.has_value = false;
            row.value_masked = '';
            const rowEl = headersList.querySelector('[data-hdr-row="' + idx + '"]');
            if (rowEl) {
              const pill = rowEl.querySelector('[data-keep-pill="' + idx + '"]');
              if (pill) pill.remove();
              const savedPill = rowEl.querySelector('.iotm-hdr-saved-pill');
              if (savedPill) savedPill.remove();
              const restoreBtn = rowEl.querySelector('[data-action="restore-header"]');
              if (restoreBtn) restoreBtn.remove();
              const valInput = rowEl.querySelector('[data-hdr-field="value"]');
              if (valInput) valInput.placeholder = 'Nhập giá trị cho Header mới';
            }
          }
        } else if (field === 'value') {
          row.value = target.value;
          const rowEl = headersList.querySelector('[data-hdr-row="' + idx + '"]');
          const valWrap = rowEl ? rowEl.querySelector('.iotm-hdr-val-wrap') : null;
          if (row.keep_existing && target.value.length > 0) {
            row.keep_existing = false;
            if (rowEl) {
              const pill = rowEl.querySelector('[data-keep-pill="' + idx + '"]');
              if (pill) pill.remove();
              const valInput = rowEl.querySelector('[data-hdr-field="value"]');
              if (valInput) valInput.placeholder = 'Giá trị Header mới';
            }
          } else if (row.has_value && !row.keep_existing && target.value.length === 0) {
            const canRestore = row.key.trim().toLowerCase() === String(row.origKey || '').trim().toLowerCase();
            if (canRestore && valWrap && !valWrap.querySelector('[data-action="restore-header"]')) {
              const restoreBtn = document.createElement('button');
              restoreBtn.type = 'button';
              restoreBtn.className = 'btn btn-secondary btn-sm';
              restoreBtn.dataset.action = 'restore-header';
              restoreBtn.dataset.idx = String(idx);
              restoreBtn.title = 'Khôi phục giá trị đã mã hóa';
              restoreBtn.textContent = 'Giữ cũ';
              valWrap.appendChild(restoreBtn);
            }
          }
          if (target.value.length > 0 && valWrap) {
            const existingRestore = valWrap.querySelector('[data-action="restore-header"]');
            if (existingRestore) existingRestore.remove();
          }
        }
      });

      headersList.addEventListener('click', function(e) {
        const btn = e.target && e.target.closest ? e.target.closest('[data-action]') : null;
        if (!btn) return;
        const idx = Number(btn.dataset.idx);
        const action = btn.dataset.action;
        const row = state.headerRows[idx];
        if (!row) return;

        if (action === 'remove-header') {
          state.headerRows.splice(idx, 1);
          renderHeaderRows();
        } else if (action === 'toggle-reveal-header') {
          row.reveal = !row.reveal;
          renderHeaderRows();
        } else if (action === 'restore-header') {
          if (!row.has_value || String(row.key || '').trim().toLowerCase() !== String(row.origKey || '').trim().toLowerCase()) return;
          row.keep_existing = true;
          row.value = '';
          renderHeaderRows();
        }
      });
    }

    const btnTest = el('iotm-btn-test-connection');
    if (btnTest) {
      btnTest.addEventListener('click', testCurrentModuleConnection);
    }

    const btnInspectIso = el('iotm-btn-inspect-iso');
    if (btnInspectIso) {
      btnInspectIso.addEventListener('click', testCurrentModuleConnection);
    }

    const btnParseUids = el('iotm-btn-parse-uids');
    if (btnParseUids) {
      btnParseUids.addEventListener('click', function() {
        const ta = el('iotm-uid-import-text');
        const stats = parseAndAddUids(ta ? ta.value : '');
        if (stats.added > 0) {
          notify('Đã nạp ' + stats.added + ' UID hợp lệ vào danh sách.');
        } else {
          notify('Không có UID mới nào được nạp (trùng: ' + stats.duplicates + ', lỗi: ' + stats.invalid + ').', 'info');
        }
      });
    }

    const btnClearUids = el('iotm-btn-clear-uids');
    if (btnClearUids) {
      btnClearUids.addEventListener('click', function() {
        state.uidBindings = [];
        state.uidStats = null;
        if (el('iotm-uid-import-text')) el('iotm-uid-import-text').value = '';
        renderUidBindings();
      });
    }

    const uidFile = el('iotm-uid-file-input');
    if (uidFile) {
      uidFile.addEventListener('change', function() {
        const file = uidFile.files && uidFile.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = function() {
          const text = String(reader.result || '');
          if (el('iotm-uid-import-text')) el('iotm-uid-import-text').value = text;
          const stats = parseAndAddUids(text);
          notify('Đã đọc tệp CSV: +' + stats.added + ' UID hợp lệ.');
        };
        reader.readAsText(file);
      });
    }

    const btnAddChartRule = el('iotm-btn-add-chart-rule');
    if (btnAddChartRule) {
      btnAddChartRule.addEventListener('click', function() {
        state.chartRules.push({ metric_key: 'soil_all', chart_type: 'linearea' });
        renderChartRules();
      });
    }

    const formEl = el('iotm-config-form');
    if (formEl) {
      formEl.addEventListener('submit', function(e) {
        e.preventDefault();
        submitModuleForm();
      });
    }

    ['iotm-filter-search', 'iotm-filter-customer', 'iotm-filter-preset', 'iotm-filter-status'].forEach(function(id) {
      const node = el(id);
      if (!node) return;
      const evt = id === 'iotm-filter-search' ? 'input' : 'change';
      node.addEventListener(evt, renderModulesTable);
    });

    const tbody = el('iotm-modules-tbody');
    if (tbody) {
      tbody.addEventListener('click', function(e) {
        const btn = e.target && e.target.closest ? e.target.closest('[data-action]') : null;
        if (!btn) return;
        const action = btn.dataset.action;
        const id = Number(btn.dataset.id);
        if (!id) return;
        if (action === 'test-row') {
          testSavedModule(id);
        } else if (action === 'edit-row') {
          populateFormForEdit(id);
        } else if (action === 'delete-row') {
          openDeleteModal(id);
        } else if (action === 'toggle-active') {
          const nextActive = btn.dataset.next === 'true';
          toggleModuleActive(id, nextActive);
        }
      });
    }

    const delModal = el('iotm-delete-modal');
    if (delModal) {
      delModal.addEventListener('click', function(e) {
        if (e.target === delModal) {
          closeDeleteModal();
          return;
        }
        const btn = e.target && e.target.closest ? e.target.closest('[data-action="close-delete-modal"]') : null;
        if (btn) closeDeleteModal();
      });
    }

    const confirmDelBtn = el('iotm-btn-confirm-delete');
    if (confirmDelBtn) {
      confirmDelBtn.addEventListener('click', confirmDeleteModule);
    }
  }

  async function initIotModulesPage() {
    bindEvents();
    initProductCards();
    initStudioTabs();
    updatePresetHint(false);
    updateRequestBodyVisibility();
    renderHeaderRows();
    renderChartRules();
    renderIsoFields();
    renderUidBindings();
    syncProductCardSelection('weather_station', false);
    await Promise.all([loadCustomers(), loadModules()]);
    refreshLucideIcons();
  }

  window.initIotModulesPage = initIotModulesPage;
  window.loadIotModules = loadModules;
})();
