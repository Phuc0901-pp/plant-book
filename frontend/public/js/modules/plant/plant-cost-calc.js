(function (root) {
  function getUnitMultiplier(supplyUnit, unit) {
    const sUnit = String(supplyUnit || '').toLowerCase();
    const u = String(unit || '').toLowerCase();
    if (sUnit === 'kg' || sUnit === 'kilogram') {
      if (u === 'g' || u === 'gam') return 0.001;
      return 1;
    }
    if (sUnit === 'g' || sUnit === 'gam') {
      if (u === 'kg') return 1000;
      return 1;
    }
    if (sUnit === 'lít' || sUnit === 'lit' || sUnit === 'l') {
      if (u === 'ml') return 0.001;
      return 1;
    }
    if (sUnit === 'ml') {
      if (u === 'lít' || u === 'lit' || u === 'l') return 1000;
      return 1;
    }
    return 1;
  }

  function calculatePublicWaterCost() {
    const formatVnd = root.PBPlantFormatters.formatVnd;
    const amountInput = document.getElementById('water-amount');
    const unitSelect = document.getElementById('water-unit');
    const supplySelect = document.getElementById('water-supply-select');
    const volEl = document.getElementById('public-water-calc-vol');
    const costEl = document.getElementById('public-water-calc-cost');
    if (!volEl || !costEl) return;

    const rawAmount = parseFloat(amountInput?.value) || 0;
    const unit = unitSelect?.value || 'Lít';
    let amountLiters = rawAmount;
    if (unit === 'ml') amountLiters = rawAmount / 1000;
    else if (unit === 'm³') amountLiters = rawAmount * 1000;

    const volumeM3 = amountLiters / 1000;
    volEl.textContent = `${rawAmount} ${unit} = ${volumeM3 < 0.01 ? volumeM3.toFixed(3) : volumeM3.toFixed(2)} m³`;

    const opt = supplySelect?.options[supplySelect?.selectedIndex];
    const unitPriceM3 = opt ? (parseFloat(opt.getAttribute('data-price')) || 0) : 0;
    const totalCost = volumeM3 * unitPriceM3;
    costEl.textContent = totalCost > 0 ? formatVnd(totalCost) : '0 VNĐ (Không tính phí)';
  }

  function calculateSupplyCost(amountId, unitId, selectId, descId, costId, defaultSupplyUnit, defaultInputUnit) {
    const formatVnd = root.PBPlantFormatters.formatVnd;
    const amount = parseFloat(document.getElementById(amountId)?.value) || 0;
    const unit = document.getElementById(unitId)?.value || defaultInputUnit;
    const selectEl = document.getElementById(selectId);
    const descEl = document.getElementById(descId);
    const costEl = document.getElementById(costId);

    if (descEl) descEl.textContent = `Liều lượng: ${amount} ${unit}`;
    if (!costEl) return;

    const opt = selectEl?.options[selectEl?.selectedIndex];
    if (!opt || selectEl?.value === '__custom__') {
      costEl.textContent = '0 VNĐ (Tự nhập)';
      return;
    }

    const unitPrice = parseFloat(opt.getAttribute('data-price')) || 0;
    const supplyUnit = opt.getAttribute('data-unit') || defaultSupplyUnit;
    const cost = amount * getUnitMultiplier(supplyUnit, unit) * unitPrice;
    costEl.textContent = cost > 0 ? formatVnd(cost) : '0 VNĐ';
  }

  function calculatePublicFertilizerCost() {
    calculateSupplyCost('fertilizer-amount', 'fertilizer-unit', 'fertilizer-supply-select', 'public-fertilizer-calc-desc', 'public-fertilizer-calc-cost', 'kg', 'g');
  }

  function calculatePublicPesticideCost() {
    calculateSupplyCost('pesticide-amount', 'pesticide-unit', 'pesticide-supply-select', 'public-pesticide-calc-desc', 'public-pesticide-calc-cost', 'ml', 'ml');
  }

  root.PBPlantCostCalc = {
    calculatePublicWaterCost: calculatePublicWaterCost,
    calculatePublicFertilizerCost: calculatePublicFertilizerCost,
    calculatePublicPesticideCost: calculatePublicPesticideCost
  };
})(typeof window !== 'undefined' ? window : globalThis);
