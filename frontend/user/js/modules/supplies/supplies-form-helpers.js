(function (root) {
  var UNIT_META = {
    'kg': { large: 'kg', small: 'g', divSmall: 1000 },
    'g': { large: 'kg', small: 'g', mulLarge: 1000 },
    'chai': { large: 'chai', small: 'ml', divSmall: 1 },
    'gói': { large: 'gói', small: 'g', divSmall: 1 },
    'can': { large: 'can', small: 'lít', divSmall: 5 },
    'lít': { large: 'lít', small: 'ml', divSmall: 1000 },
    'ml': { large: 'lít', small: 'ml', mulLarge: 1000 },
    'm3': { large: 'm³', small: 'lít', divSmall: 1000 },
    'ngày công': { large: 'ngày công', small: 'giờ công', divSmall: 8 }
  };

  function byId(id) {
    return document.getElementById(id);
  }

  function setDisplay(id, val) {
    var el = byId(id);
    if (el) el.style.display = val;
  }

  function setVal(id, val) {
    var el = byId(id);
    if (el) el.value = val;
  }

  function autoCalculateSupplyUnits(formatVND) {
    var fmt = root.PBSuppliesFmt;
    var catEl = byId('sp-category');
    var rawCategory = catEl ? catEl.value : 'Bón phân';
    var validCats = ['Bón phân', 'Tiền nước', 'Phun thuốc', 'Nhân công'];
    var category = validCats.indexOf(rawCategory) >= 0 ? rawCategory : fmt.normalizeSupplyCategory(rawCategory);
    if (catEl && catEl.value !== category) catEl.value = category;

    var isWaterOrLabor = category === 'Tiền nước' || category === 'Nhân công';
    var fieldFertBox = byId('field-fertilizer-box');
    var fieldFertType = byId('field-fertilizer-type');
    if (fieldFertBox) fieldFertBox.style.display = category === 'Bón phân' ? 'block' : 'none';
    else if (fieldFertType) fieldFertType.style.display = category === 'Bón phân' ? 'block' : 'none';
    setDisplay('field-vietgap-box', category === 'Phun thuốc' ? 'block' : 'none');

    var labelPrice = byId('label-package-price');
    var rowPrice = byId('row-package-qty-price');
    var hiddenFields = ['field-package-unit', 'field-name', 'field-package-qty', 'field-stock-count', 'card-breakdown', 'field-image-upload'];
    hiddenFields.forEach(function (fid) { setDisplay(fid, isWaterOrLabor ? 'none' : ''); });
    if (rowPrice) rowPrice.style.gridTemplateColumns = isWaterOrLabor ? '1fr' : '1fr 1fr 1fr';

    if (isWaterOrLabor) {
      if (labelPrice) {
        labelPrice.innerHTML = category === 'Tiền nước'
          ? '<i data-lucide="dollar-sign" class="lucide-sm"></i> Đơn giá nước (VNĐ / m³) <span class="req-star">*</span>'
          : '<i data-lucide="dollar-sign" class="lucide-sm"></i> Đơn giá nhân công (VNĐ / ngày công) <span class="req-star">*</span>';
      }
      var pkgPriceWL = parseFloat(byId('sp-package-price') && byId('sp-package-price').value) || 0;
      var pkgUnitWL = category === 'Tiền nước' ? 'm3' : 'ngày công';
      var unitLargeWL = category === 'Tiền nước' ? 'm³' : 'ngày công';
      setVal('sp-name', category);
      setVal('sp-package-qty', 1);
      setVal('sp-package-unit', pkgUnitWL);
      setVal('sp-unit', unitLargeWL);
      setVal('sp-unit-price', pkgPriceWL);
      setVal('sp-package-size', '1 ' + pkgUnitWL);
      setVal('sp-unit-price-small', category === 'Tiền nước' ? pkgPriceWL / 1000 : 0);
      return;
    }

    if (labelPrice) {
      labelPrice.innerHTML = '<i data-lucide="dollar-sign" class="lucide-sm"></i> Tổng giá mua (VNĐ) <span class="req-star">*</span>';
    }
    var pkgQty = parseFloat(byId('sp-package-qty') && byId('sp-package-qty').value) || 1;
    var pkgUnitEl = byId('sp-package-unit');
    var rawPkgUnit = (pkgUnitEl && pkgUnitEl.value) || (category === 'Phun thuốc' ? 'chai' : 'kg');
    var pkgUnit = fmt.normalizePackageUnit(rawPkgUnit);
    if (pkgUnitEl && pkgUnitEl.value !== pkgUnit) pkgUnitEl.value = pkgUnit;
    var pkgPrice = parseFloat(byId('sp-package-price') && byId('sp-package-price').value) || 0;

    var meta = UNIT_META[pkgUnit] || { large: pkgUnit, small: pkgUnit, divSmall: 1 };
    var priceLarge = 0;
    var priceSmall = 0;
    if (meta.mulLarge) {
      priceSmall = pkgPrice / pkgQty;
      priceLarge = priceSmall * meta.mulLarge;
    } else {
      priceLarge = pkgPrice / pkgQty;
      priceSmall = priceLarge / (meta.divSmall || 1);
    }

    setVal('sp-unit', meta.large);
    setVal('sp-unit-price', priceLarge);
    setVal('sp-package-size', pkgQty + ' ' + pkgUnit);
    setVal('sp-unit-price-small', priceSmall);

    var largeLabel = byId('calc-unit-large-name');
    var smallLabel = byId('calc-unit-small-name');
    var largeVal = byId('calc-price-large');
    var smallVal = byId('calc-price-small');
    if (largeLabel) largeLabel.textContent = meta.large;
    if (smallLabel) smallLabel.textContent = meta.small;
    if (largeVal) largeVal.textContent = formatVND(priceLarge) + ' / ' + meta.large;
    if (smallVal) {
      smallVal.textContent = (priceSmall > 0 && priceSmall < 1)
        ? (priceSmall.toFixed(2) + ' VNĐ / ' + meta.small)
        : (formatVND(priceSmall) + ' / ' + meta.small);
    }
  }

  function setSupplyImagePreview(url) {
    var preview = byId('sp-image-preview');
    var placeholder = byId('sp-image-placeholder-icon');
    var inputUrl = byId('sp-image-url');
    var removeBtn = byId('sp-remove-img-btn');
    if (url) {
      if (preview) { preview.src = url; preview.style.display = 'block'; }
      if (placeholder) placeholder.style.display = 'none';
      if (inputUrl) inputUrl.value = url;
      if (removeBtn) removeBtn.style.display = 'inline-flex';
    } else {
      if (preview) { preview.src = ''; preview.style.display = 'none'; }
      if (placeholder) placeholder.style.display = 'block';
      if (inputUrl) inputUrl.value = '';
      if (removeBtn) removeBtn.style.display = 'none';
    }
  }

  function calculateRestockPreview(cachedSupplies, formatVND) {
    var id = byId('restock-supply-id') && byId('restock-supply-id').value;
    var sp = (cachedSupplies || []).find(function (item) { return item.id == id; });
    if (!sp) return;
    var currentStock = parseFloat(sp.stock_quantity) || 0;
    var addedQty = parseFloat(byId('restock-added-qty') && byId('restock-added-qty').value) || 0;
    var pkgPrice = parseFloat(byId('restock-package-price') && byId('restock-package-price').value) || parseFloat(sp.package_price) || 0;
    var pkgQty = parseFloat(sp.package_qty) || 1;
    var newStock = currentStock + (addedQty * pkgQty);
    var totalCost = addedQty * pkgPrice;
    var newStockEl = byId('restock-new-stock-preview');
    var totalAmountEl = byId('restock-total-amount-preview');
    if (newStockEl) newStockEl.textContent = Number(newStock.toFixed(2)) + ' ' + sp.unit + ' (+' + addedQty + ' ' + (sp.package_unit || 'gói') + ')';
    if (totalAmountEl) totalAmountEl.textContent = formatVND(totalCost);
  }

  function calculateUsageCostPreview(isFinanceRedacted, formatVND) {
    var select = byId('su-supply-id');
    var qtyInput = byId('su-quantity');
    var pricePreview = byId('su-price-preview');
    var totalPreview = byId('su-total-preview');
    if (!select || !qtyInput) return;
    var previewContainer = pricePreview && pricePreview.closest ? pricePreview.closest('div[style*="background"]') : null;
    if (isFinanceRedacted) {
      if (previewContainer) previewContainer.style.display = 'none';
      if (pricePreview) pricePreview.textContent = '—';
      if (totalPreview) totalPreview.textContent = '—';
      return;
    }
    if (previewContainer) previewContainer.style.display = '';
    var opt = select.options && select.options[select.selectedIndex];
    if (!opt) return;
    var price = parseFloat(opt.dataset && opt.dataset.price) || 0;
    var qty = parseFloat(qtyInput.value) || 0;
    if (pricePreview) pricePreview.textContent = formatVND(price);
    if (totalPreview) totalPreview.textContent = formatVND(price * qty);
  }

  root.PBSuppliesForm = {
    autoCalculateSupplyUnits: autoCalculateSupplyUnits,
    setSupplyImagePreview: setSupplyImagePreview,
    calculateRestockPreview: calculateRestockPreview,
    calculateUsageCostPreview: calculateUsageCostPreview
  };
})(typeof window !== 'undefined' ? window : globalThis);
