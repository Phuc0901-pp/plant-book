(function (root) {
  function formatSupplyOptionText(s) {
    const { esc, formatVnd } = root.PBPlantFormatters;
    const pkgQty = parseFloat(s.package_qty) || 1;
    const pkgPrice = parseFloat(s.package_price) || 0;
    let unitPrice = parseFloat(s.unit_price) || 0;

    if (pkgPrice > 0 && pkgQty > 1 && unitPrice >= pkgPrice) {
      unitPrice = pkgPrice / pkgQty;
    }

    const pkgUnit = s.package_unit || s.unit || '';
    const pkgText = s.package_size
      ? (s.package_size.toLowerCase().includes(pkgUnit.toLowerCase()) ? s.package_size : `${s.package_size} ${pkgUnit}`)
      : `${pkgQty} ${pkgUnit}`;

    const formattedPrice = formatVnd(unitPrice);
    const stock = parseFloat(s.stock_quantity) || 0;
    const isPermanent = s.category === 'Tiền nước' || s.category === 'Nhân công';
    const isOut = !isPermanent && stock <= 0;
    const stockBadge = isPermanent ? '' : (isOut ? ' [HẾT HÀNG]' : ` (Tồn kho: ${stock} ${s.unit})`);
    return `${esc(s.name)} (${pkgText}) — ${formattedPrice} / ${s.unit}${stockBadge}`;
  }

  function populateCareSuppliesDropdowns(supplies = []) {
    const esc = root.PBPlantFormatters.esc;
    const cfg = root.configData || {};
    root._publicFarmSupplies = supplies;

    const waterSelect = document.getElementById('water-supply-select');
    if (waterSelect) {
      const waterSupplies = supplies.filter(s => s.category === 'Tiền nước');
      if (waterSupplies.length > 0) {
        let html = waterSupplies.map(s => `<option value="${s.id}" data-price="${parseFloat(s.unit_price) || 0}" data-unit="${esc(s.unit || 'm³')}">${formatSupplyOptionText(s)}</option>`).join('');
        html += '<option value="" data-price="0">Không hạch toán tiền nước</option>';
        waterSelect.innerHTML = html;
      } else {
        waterSelect.innerHTML = '<option value="" data-price="0">Nước giếng khoan trang trại (Không tính phí)</option><option value="" data-price="0">Không hạch toán tiền nước</option>';
      }
      if (root.calculatePublicWaterCost) root.calculatePublicWaterCost();
    }

    const fertSelect = document.getElementById('fertilizer-supply-select');
    if (fertSelect) {
      const fertSupplies = supplies.filter(s => s.category === 'Bón phân');
      let html = '';
      if (fertSupplies.length > 0) {
        html += fertSupplies.map(s => {
          const isOut = (parseFloat(s.stock_quantity) || 0) <= 0;
          return `<option value="${s.id}" data-name="${esc(s.name)}" data-img="${esc(s.image_url || '')}" data-price="${parseFloat(s.unit_price) || 0}" data-unit="${esc(s.unit || 'kg')}" ${isOut ? 'disabled style="color:#dc2626;"' : ''}>${formatSupplyOptionText(s)}</option>`;
        }).join('');
      } else {
        (cfg.fertilizers || ['NPK 20-20-15', 'Phân hữu cơ vi sinh', 'DAP', 'Ure', 'Kali']).forEach(f => {
          html += `<option value="" data-name="${esc(f)}" data-price="0" data-unit="kg">${esc(f)}</option>`;
        });
      }
      html += '<option value="__custom__">+ Phân bón khác (Nhập thủ công)...</option>';
      fertSelect.innerHTML = html;
      onPublicFertilizerSelected(fertSelect);
    }

    const pestSelect = document.getElementById('pesticide-supply-select');
    if (pestSelect) {
      const pestSupplies = supplies.filter(s => s.category === 'Phun thuốc');
      let html = '';
      if (pestSupplies.length > 0) {
        html += pestSupplies.map(s => {
          const isOut = (parseFloat(s.stock_quantity) || 0) <= 0;
          return `<option value="${s.id}" data-name="${esc(s.name)}" data-img="${esc(s.image_url || '')}" data-ing="${esc(s.active_ingredient || '')}" data-phi="${s.phi_days || 14}" data-price="${parseFloat(s.unit_price) || 0}" data-unit="${esc(s.unit || 'ml')}" ${isOut ? 'disabled style="color:#dc2626;"' : ''}>${formatSupplyOptionText(s)}</option>`;
        }).join('');
      } else {
        (cfg.pesticides || ['Ridomil Gold 68WG', 'Anvil 5SC', 'Radiant 60SC', 'Confidor 200SL', 'Coc 85']).forEach(p => {
          html += `<option value="" data-name="${esc(p)}" data-ing="Hoạt chất phổ thông" data-phi="14" data-price="0" data-unit="ml">${esc(p)}</option>`;
        });
      }
      html += '<option value="__custom__">+ Thuốc BVTV khác (Nhập thủ công)...</option>';
      pestSelect.innerHTML = html;
      onPublicPesticideSelected(pestSelect);
    }
  }

  function updateSupplyPreviewImage(wrapId, imgId, imgUrl) {
    const imgWrap = document.getElementById(wrapId);
    const imgEl = document.getElementById(imgId);
    if (!imgWrap || !imgEl) return;
    if (imgUrl) {
      imgEl.src = imgUrl;
      imgWrap.style.display = 'flex';
    } else {
      imgWrap.style.display = 'none';
    }
  }

  function onPublicFertilizerSelected(selectEl) {
    if (!selectEl) return;
    const customInput = document.getElementById('fertilizer-custom');
    if (customInput) customInput.style.display = selectEl.value === '__custom__' ? 'inline-block' : 'none';
    const opt = selectEl.options[selectEl.selectedIndex];
    updateSupplyPreviewImage('fertilizer-supply-img-wrap', 'fertilizer-supply-img-preview', opt?.getAttribute('data-img'));
    if (root.calculatePublicFertilizerCost) root.calculatePublicFertilizerCost();
  }

  function onPublicPesticideSelected(selectEl) {
    if (!selectEl) return;
    const customInput = document.getElementById('pesticide-custom');
    if (customInput) customInput.style.display = selectEl.value === '__custom__' ? 'inline-block' : 'none';
    const opt = selectEl.options[selectEl.selectedIndex];
    const activeIng = opt?.getAttribute('data-ing') || 'Chưa khai báo';
    const ingTextEl = document.getElementById('pesticide-active-ingredient-text');
    if (ingTextEl) ingTextEl.textContent = activeIng;
    updateSupplyPreviewImage('pesticide-supply-img-wrap', 'pesticide-supply-img-preview', opt?.getAttribute('data-img'));
    if (root.calculatePublicPesticideCost) root.calculatePublicPesticideCost();
  }

  root.PBPlantDropdowns = {
    populateCareSuppliesDropdowns: populateCareSuppliesDropdowns,
    onPublicFertilizerSelected: onPublicFertilizerSelected,
    onPublicPesticideSelected: onPublicPesticideSelected
  };
})(typeof window !== 'undefined' ? window : globalThis);
