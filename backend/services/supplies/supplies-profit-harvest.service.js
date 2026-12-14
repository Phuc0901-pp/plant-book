const pool = require('../../config/db');

async function fetchProfitHarvestSummary(reqUser, isAssignedScope, user_id, filterFarmId, filterYear, hideFinance) {
  let harvestQuery = `
    SELECT pl.id, pl.cost, pl.details, pl.log_date, pl.log_type, pl.plant_id, pl.batch_code,
           p.tree_code, p.plant_type, p.assigned_to_user_id, COALESCE(p.farm_id, (SELECT farm_id FROM users WHERE id = pl.created_by)) as farm_id
    FROM plant_logs pl
    LEFT JOIN plants p ON pl.plant_id = p.id
    WHERE (
      pl.log_type ILIKE '%thu%'
      OR pl.log_type ILIKE '%harvest%'
      OR pl.details::text ILIKE '%fruit_count%'
      OR pl.details::text ILIKE '%price_per_tree%'
      OR pl.details::text ILIKE '%total_revenue%'
    )
      AND pl.log_type != 'Kiểm toán quả'
      AND (pl.details->>'audit_stage') IS NULL
      AND (pl.details->>'fruit_stage') IS NULL
      AND (pl.is_deleted IS NOT TRUE)
  `;
  const harvestParams = [];
  let hIdx = 1;

  if (reqUser.role === 'admin' && user_id && user_id !== 'all') {
    harvestQuery += ` AND (pl.created_by = $${hIdx} OR p.created_by = $${hIdx} OR p.farm_id IN (SELECT id FROM farms WHERE user_id = $${hIdx}))`;
    harvestParams.push(parseInt(user_id));
    hIdx++;
  } else if (reqUser.role !== 'admin') {
    if (isAssignedScope) {
      harvestQuery += ` AND (p.assigned_to_user_id = $${hIdx} OR p.farm_id IN (SELECT id FROM farms WHERE user_id = $${hIdx}))`;
      harvestParams.push(reqUser.id);
      hIdx++;
    } else {
      harvestQuery += ` AND (
        pl.created_by = $${hIdx}
        OR p.created_by = $${hIdx}
        OR p.farm_id IN (SELECT id FROM farms WHERE user_id = $${hIdx} OR id = (SELECT farm_id FROM users WHERE id = $${hIdx}))
        OR pl.created_by IN (SELECT id FROM users WHERE farm_id IN (SELECT id FROM farms WHERE user_id = $${hIdx}))
        OR pl.created_by IN (SELECT user_id FROM farms WHERE id = (SELECT farm_id FROM users WHERE id = $${hIdx}))
      )`;
      harvestParams.push(reqUser.id);
      hIdx++;
    }
  }

  if (filterFarmId) {
    harvestQuery += ` AND (p.farm_id = $${hIdx} OR pl.plant_id IN (SELECT id FROM plants WHERE farm_id = $${hIdx}) OR pl.created_by IN (SELECT user_id FROM farms WHERE id = $${hIdx}) OR pl.created_by IN (SELECT id FROM users WHERE farm_id = $${hIdx}))`;
    harvestParams.push(filterFarmId);
    hIdx++;
  }

  if (filterYear) {
    harvestQuery += ` AND (EXTRACT(YEAR FROM pl.log_date::timestamp) = $${hIdx} OR pl.log_date::text LIKE $${hIdx + 1} || '%')`;
    harvestParams.push(filterYear, String(filterYear));
    hIdx += 2;
  }

  const harvestRes = await pool.query(harvestQuery, harvestParams);

  let totalHarvestRevenue = 0;
  let totalFruitCount = 0;
  let totalHarvestWeight = 0;
  const harvestLogsCount = harvestRes.rows.length;
  const treeBreakdownMap = {};

  harvestRes.rows.forEach(row => {
    let d = row.details;
    if (typeof d === 'string') {
      try { d = JSON.parse(d); } catch (_) { d = {}; }
    }
    d = d || {};
    const rev = parseFloat(d.total_revenue) || parseFloat(d.price_per_tree) || parseFloat(d.revenue) || parseFloat(row.cost) || 0;
    const fruits = parseFloat(d.fruit_count) || 0;
    const amt = parseFloat(d.amount) || parseFloat(d.yield_kg) || parseFloat(d.quantity) || 0;

    totalHarvestRevenue += rev;
    totalFruitCount += fruits;
    totalHarvestWeight += amt;

    const pId = row.plant_id || 0;
    const tCode = row.tree_code || (pId ? `#${pId}` : 'Toàn vườn');
    const pType = row.plant_type || 'Cây trồng';

    if (!treeBreakdownMap[pId]) {
      treeBreakdownMap[pId] = {
        plant_id: pId,
        tree_code: tCode,
        plant_type: pType,
        revenue: 0,
        fruits: 0,
        weight: 0,
        harvest_times: 0,
        finance_redacted: hideFinance
      };
    }
    treeBreakdownMap[pId].revenue += hideFinance ? 0 : rev;
    treeBreakdownMap[pId].fruits += fruits;
    treeBreakdownMap[pId].weight += amt;
    treeBreakdownMap[pId].harvest_times += 1;
  });

  const treeBreakdown = Object.values(treeBreakdownMap).sort((a, b) =>
    hideFinance ? (b.weight - a.weight || b.fruits - a.fruits) : (b.revenue - a.revenue)
  );

  return { totalHarvestRevenue, totalFruitCount, totalHarvestWeight, harvestLogsCount, treeBreakdown };
}

module.exports = { fetchProfitHarvestSummary };
