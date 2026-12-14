const { isSupplyFinanceRedacted } = require('./supplies-helpers.service');
const { fetchProfitStockSummary } = require('./supplies-profit-stock.service');
const { fetchProfitUsageSummary } = require('./supplies-profit-usage.service');
const { fetchProfitHarvestSummary } = require('./supplies-profit-harvest.service');

async function getProfitOverview(req, res) {
  try {
    const { farm_id, year, user_id } = req.query;
    const filterYear = (year && year !== 'all') ? parseInt(year) : null;
    const filterFarmId = (farm_id && farm_id !== 'all') ? parseInt(farm_id) : null;
    const hideFinance = isSupplyFinanceRedacted(req.user, req.query.role);
    const isAssignedScope = req.user.role !== 'admin' && req.user.view_plants_scope === 'assigned';

    const stock = await fetchProfitStockSummary(req.user, user_id, filterFarmId, filterYear);
    const usage = await fetchProfitUsageSummary(req.user, isAssignedScope, user_id, filterFarmId, filterYear);
    const harvest = await fetchProfitHarvestSummary(req.user, isAssignedScope, user_id, filterFarmId, filterYear, hideFinance);

    const netProfit = hideFinance ? 0 : (harvest.totalHarvestRevenue - usage.totalSpent);
    const roiPercentage = hideFinance
      ? 0
      : (usage.totalSpent > 0 ? Math.round(((netProfit / usage.totalSpent) * 100) * 10) / 10 : (harvest.totalHarvestRevenue > 0 ? 100 : 0));

    res.json({
      finance_redacted: hideFinance,
      view_plants_scope: isAssignedScope ? 'assigned' : 'all',

      total_stock_inflow: hideFinance ? 0 : (stock.totalStockInflowValuation > 0 ? stock.totalStockInflowValuation : stock.currentStockValuation),
      current_stock_valuation: hideFinance ? 0 : stock.currentStockValuation,
      sku_count: stock.skuCount,
      fertilizer_sku_count: stock.fertilizerSkuCount,
      pesticide_sku_count: stock.pesticideSkuCount,

      total_spent: hideFinance ? 0 : usage.totalSpent,
      usage_count: usage.usageCount,
      category_spent: hideFinance
        ? { 'Bón phân': 0, 'Phun thuốc': 0, 'Tiền nước': 0, 'Nhân công': 0 }
        : usage.categorySpent,
      category_usage_count: usage.categoryUsageCount,

      total_revenue: hideFinance ? 0 : harvest.totalHarvestRevenue,
      fruit_count: harvest.totalFruitCount,
      harvest_weight: harvest.totalHarvestWeight,
      harvest_count: harvest.harvestLogsCount,
      tree_breakdown: harvest.treeBreakdown,

      net_profit: netProfit,
      roi_percentage: roiPercentage,

      filtered_farm_id: filterFarmId,
      filtered_year: filterYear
    });
  } catch (err) {
    console.error('Error fetching profit overview:', err);
    res.status(500).json({ error: 'Lỗi server khi thống kê lợi nhuận: ' + err.message });
  }
}

module.exports = { getProfitOverview };
