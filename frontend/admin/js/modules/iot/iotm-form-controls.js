(function (root) {
  function cfg() {
    return root.PBAdminIotConfig;
  }

  function updateLogoPreview() {
    const { el, isSafeDisplayUrl } = cfg();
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

    img.onerror = function () {
      img.style.display = 'none';
      fallback.style.display = 'inline-flex';
    };
    img.onload = function () {
      img.style.display = 'block';
      fallback.style.display = 'none';
    };
    img.src = url;
  }

  function updateRequestBodyVisibility(state) {
    const { el } = cfg();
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

  function updatePresetHint(state, applySuggestedMethod) {
    const { el, PRESET_META } = cfg();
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
      updateRequestBodyVisibility(state);
    }
  }

  function updateFarmMetaDisplay(state) {
    const { el, escapeHtml } = cfg();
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
    const customer = state.customers.find(function (c) { return Number(c.id) === custId; });
    const farm = customer && Array.isArray(customer.farms)
      ? customer.farms.find(function (f) { return Number(f.id) === farmId; })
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

  root.PBAdminIotFormControls = {
    updateLogoPreview,
    updateRequestBodyVisibility,
    updatePresetHint,
    updateFarmMetaDisplay
  };
})(typeof window !== 'undefined' ? window : globalThis);
