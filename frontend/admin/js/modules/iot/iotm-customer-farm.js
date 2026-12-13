(function (root) {
  function cfg() {
    return root.PBAdminIotConfig;
  }

  function setSingleFallbackFarm(farmSel, farmId, fallbackFarmName) {
    const { escapeHtml } = cfg();
    farmSel.disabled = false;
    farmSel.innerHTML = '<option value="' + escapeHtml(farmId) + '">' + escapeHtml(fallbackFarmName || ('Trang trại #' + farmId)) + ' (#' + escapeHtml(farmId) + ')</option>';
    farmSel.value = String(farmId);
  }

  function updateFarmMetaDisplay(state) {
    return root.PBAdminIotFormControls.updateFarmMetaDisplay(state);
  }

  function onCustomerChange(state, customerId, selectedFarmId, fallbackFarmName) {
    const { el, escapeHtml, refreshLucideIcons } = cfg();
    const farmSel = el('iotm-farm-id');
    const custMetaEl = el('iotm-customer-meta');
    const warnEl = el('iotm-farm-warning');
    if (!farmSel) return;

    if (warnEl) {
      warnEl.style.display = 'none';
      warnEl.innerHTML = '';
    }

    const cid = Number(customerId);
    const customer = cid ? state.customers.find(function (c) { return Number(c.id) === cid; }) : null;

    if (!customer) {
      if (custMetaEl) {
        custMetaEl.style.display = 'none';
        custMetaEl.innerHTML = '';
      }
      if (selectedFarmId) {
        setSingleFallbackFarm(farmSel, selectedFarmId, fallbackFarmName);
        if (warnEl) {
          warnEl.innerHTML = '<i data-lucide="alert-triangle" class="lucide-xs"></i><span>Không tìm thấy chủ sở hữu cũ trong danh sách khách hàng. Bạn có thể giữ nguyên trang trại này hoặc gán lại khách hàng.</span>';
          warnEl.style.display = 'flex';
          refreshLucideIcons();
        }
      } else {
        farmSel.disabled = true;
        farmSel.innerHTML = '<option value="">— Vui lòng chọn khách hàng trước —</option>';
      }
      updateFarmMetaDisplay(state);
      return;
    }

    const farms = Array.isArray(customer.farms) ? customer.farms : [];
    if (custMetaEl) {
      const contactParts = ['<span><strong>Khách hàng:</strong> ' + escapeHtml(customer.full_name || ('#' + customer.id)) + '</span>'];
      if (customer.email) contactParts.push('<span><strong>Email:</strong> ' + escapeHtml(customer.email) + '</span>');
      if (customer.phone) contactParts.push('<span><strong>SĐT:</strong> ' + escapeHtml(customer.phone) + '</span>');
      contactParts.push('<span><strong>Số trang trại:</strong> ' + escapeHtml(farms.length) + '</span>');
      custMetaEl.innerHTML = contactParts.join('');
      custMetaEl.style.display = 'flex';
    }

    if (farms.length === 0) {
      if (selectedFarmId) {
        setSingleFallbackFarm(farmSel, selectedFarmId, fallbackFarmName);
      } else {
        farmSel.disabled = true;
        farmSel.innerHTML = '<option value="">Khách hàng này chưa có trang trại</option>';
      }
      if (warnEl) {
        warnEl.innerHTML = '<i data-lucide="alert-circle" class="lucide-xs"></i><span>Khách hàng chưa sở hữu trang trại nào. Cần tạo trang trại trước khi gắn Module IoT.</span>';
        warnEl.style.display = 'flex';
        refreshLucideIcons();
      }
      updateFarmMetaDisplay(state);
      return;
    }

    let html = '<option value="">— Chọn trang trại —</option>';
    for (let i = 0; i < farms.length; i++) {
      const f = farms[i];
      const areaLabel = (f.area !== null && f.area !== undefined && f.area !== '') ? (' · ' + escapeHtml(f.area) + ' m²') : '';
      html += '<option value="' + escapeHtml(f.id) + '">' + escapeHtml(f.name) + ' (#' + escapeHtml(f.id) + ')' + areaLabel + '</option>';
    }

    const hasSelected = selectedFarmId && farms.some(function (f) { return Number(f.id) === Number(selectedFarmId); });
    if (selectedFarmId && !hasSelected) {
      html += '<option value="' + escapeHtml(selectedFarmId) + '">' + escapeHtml(fallbackFarmName || ('Trang trại #' + selectedFarmId)) + ' (#' + escapeHtml(selectedFarmId) + ')</option>';
    }

    farmSel.disabled = false;
    farmSel.innerHTML = html;
    farmSel.value = selectedFarmId ? String(selectedFarmId) : (farms.length === 1 ? String(farms[0].id) : '');
    updateFarmMetaDisplay(state);
  }

  function populateCustomerDropdowns(state, onRenderTable) {
    const { el, escapeHtml } = cfg();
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
          onCustomerChange(state, prevFormVal, prevFarmVal || null, null);
        } else {
          onCustomerChange(state, '', null, null);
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
        if (state.modules.length > 0 && typeof onRenderTable === 'function') {
          onRenderTable();
        }
      }
    }
  }

  root.PBAdminIotCustomerFarm = {
    updateFarmMetaDisplay,
    onCustomerChange,
    populateCustomerDropdowns
  };
})(typeof window !== 'undefined' ? window : globalThis);
