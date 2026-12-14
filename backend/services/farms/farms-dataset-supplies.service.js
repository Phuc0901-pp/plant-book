function summarizeSupplies(supplies, supplyUsages, isRestrictedCareWorker) {
  let totalInventoryInflowVnd = 0;
  let currentStockValueVnd = 0;
  let totalCumulativeConsumptionVnd = 0;
  let totalFertilizerKgUsed = 0;
  const consumptionByCategory = {
    'Bón phân': 0,
    'Phun thuốc': 0,
    'Tiền nước': 0,
    'Nhân công': 0,
    'Khác': 0
  };

  const formattedSupplies = supplies.map(s => {
    const unitPrice = parseFloat(s.unit_price) || 0;
    const stockQty = parseFloat(s.stock_quantity) || 0;
    const pkgQty = parseFloat(s.package_qty) || 1;
    const pkgPrice = parseFloat(s.package_price) || (unitPrice * pkgQty);
    const consumedQty = parseFloat(s.total_consumed_qty) || 0;
    const consumedCost = parseFloat(s.total_consumed_cost) || 0;
    const stockVal = stockQty * unitPrice;
    const inflowVal = Math.max(stockVal + consumedCost, pkgPrice);

    currentStockValueVnd += stockVal;
    totalInventoryInflowVnd += inflowVal;

    if (s.category === 'Bón phân') {
      totalFertilizerKgUsed += consumedQty;
    }

    return {
      supply_id: s.id,
      sku_code: `SUP-${String(s.id).padStart(4, '0')}`,
      name: s.name,
      category: s.category,
      base_unit: s.unit,
      package_specification: isRestrictedCareWorker ? null : {
        package_quantity: pkgQty,
        package_price_vnd: pkgPrice,
        unit_price_vnd: unitPrice
      },
      inventory_status: {
        current_stock_quantity: stockQty,
        current_stock_valuation_vnd: isRestrictedCareWorker ? null : Math.round(stockVal),
        cumulative_consumed_quantity: consumedQty,
        cumulative_consumed_valuation_vnd: isRestrictedCareWorker ? null : Math.round(consumedCost)
      },
      manufacturer: s.manufacturer || null,
      active_ingredient: s.active_ingredient || null,
      image_url: s.image_url || null,
      note: s.note || null,
      updated_at: s.updated_at || s.created_at
    };
  });

  supplyUsages.forEach(su => {
    const cost = parseFloat(su.total_cost) || 0;
    totalCumulativeConsumptionVnd += cost;
    const cat = su.supply_category && consumptionByCategory[su.supply_category] !== undefined
      ? su.supply_category
      : 'Khác';
    consumptionByCategory[cat] += cost;
  });

  return {
    formattedSupplies,
    totalInventoryInflowVnd,
    currentStockValueVnd,
    totalCumulativeConsumptionVnd,
    consumptionByCategory,
    totalFertilizerKgUsed
  };
}

module.exports = { summarizeSupplies };
