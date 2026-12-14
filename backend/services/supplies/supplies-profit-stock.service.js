const pool = require('../../config/db');

async function fetchProfitStockSummary(reqUser, user_id, filterFarmId, filterYear) {
  let stockQuery = `
    SELECT s.id, s.name, s.category, s.unit, s.package_qty, s.package_price, s.unit_price, s.stock_quantity, s.created_at, s.farm_id, s.phi_days,
           COALESCE(SUM(su.total_cost), 0) as total_used_cost,
           COALESCE(SUM(su.quantity), 0) as total_used_qty
    FROM supplies s
    LEFT JOIN supply_usages su ON su.supply_id = s.id
    WHERE 1=1
  `;
  const stockParams = [];
  let sIdx = 1;

  if (reqUser.role === 'admin' && user_id && user_id !== 'all') {
    stockQuery += ` AND (s.user_id = $${sIdx} OR s.farm_id IN (SELECT id FROM farms WHERE user_id = $${sIdx}))`;
    stockParams.push(parseInt(user_id));
    sIdx++;
  } else if (reqUser.role !== 'admin') {
    stockQuery += ` AND (
      s.user_id = $${sIdx}
      OR s.user_id = COALESCE($${sIdx + 1}::int, 0)
      OR s.user_id IN (SELECT user_id FROM farms WHERE id = (SELECT farm_id FROM users WHERE id = $${sIdx}))
      OR s.user_id IN (SELECT id FROM users WHERE farm_id IN (SELECT id FROM farms WHERE user_id = $${sIdx}))
      OR s.farm_id IN (SELECT id FROM farms WHERE user_id = $${sIdx} OR user_id = COALESCE($${sIdx + 1}::int, 0) OR id = (SELECT farm_id FROM users WHERE id = $${sIdx}))
      OR s.id IN (SELECT supply_id FROM supply_usages WHERE farm_id IN (SELECT id FROM farms WHERE user_id = $${sIdx} OR id = (SELECT farm_id FROM users WHERE id = $${sIdx})))
    )`;
    stockParams.push(reqUser.id, reqUser.parent_user_id || null);
    sIdx += 2;
  }

  if (filterFarmId) {
    stockQuery += ` AND (s.farm_id = $${sIdx} OR s.user_id = (SELECT user_id FROM farms WHERE id = $${sIdx}) OR s.id IN (SELECT supply_id FROM supply_usages WHERE farm_id = $${sIdx}) OR s.farm_id IS NULL)`;
    stockParams.push(filterFarmId);
    sIdx++;
  }

  if (filterYear) {
    stockQuery += ` AND (EXTRACT(YEAR FROM s.created_at::timestamp) = $${sIdx} OR s.created_at::text LIKE $${sIdx + 1} || '%' OR s.created_at IS NULL OR EXISTS (SELECT 1 FROM supply_usages su2 WHERE su2.supply_id = s.id AND (EXTRACT(YEAR FROM su2.usage_date::timestamp) = $${sIdx} OR su2.usage_date::text LIKE $${sIdx + 1} || '%')))`;
    stockParams.push(filterYear, String(filterYear));
    sIdx += 2;
  }

  stockQuery += ` GROUP BY s.id`;
  const stockRes = await pool.query(stockQuery, stockParams);

  let totalStockInflowValuation = 0;
  let currentStockValuation = 0;
  const skuCount = stockRes.rows.length;
  let fertilizerSkuCount = 0;
  let pesticideSkuCount = 0;

  stockRes.rows.forEach(s => {
    if (s.category === 'Bón phân') fertilizerSkuCount++;
    else if (s.category === 'Phun thuốc') pesticideSkuCount++;

    const uPrice = parseFloat(s.unit_price) || 0;
    const curStock = parseFloat(s.stock_quantity) || 0;
    const usedCost = parseFloat(s.total_used_cost) || 0;
    const pkgQty = parseFloat(s.package_qty) || 1;
    const pkgPrice = parseFloat(s.package_price) || (uPrice * pkgQty);
    const curVal = curStock * uPrice;
    currentStockValuation += curVal;
    const calculatedInflow = Math.max(curVal + usedCost, pkgPrice);
    totalStockInflowValuation += calculatedInflow;
  });

  return {
    totalStockInflowValuation,
    currentStockValuation,
    skuCount,
    fertilizerSkuCount,
    pesticideSkuCount
  };
}

module.exports = { fetchProfitStockSummary };
