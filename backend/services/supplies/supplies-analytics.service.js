const pool = require('../../config/db');
const { isSupplyFinanceRedacted } = require('./supplies-helpers.service');
const { buildAnalyticsTimeFilter } = require('./supplies-analytics-filter.service');

async function getSuppliesAnalytics(req, res) {
  try {
    const { period = 'month', farm_id, user_id } = req.query;

    const targetUserId = (user_id && req.user.role === 'admin') ? parseInt(user_id) : req.user.id;
    const hideFinance = isSupplyFinanceRedacted(req.user, req.query.role);

    let baseWhere = `WHERE (su.user_id = $1 OR su.user_id = COALESCE($2::int, 0) OR su.farm_id IN (SELECT id FROM farms WHERE user_id = $1 OR user_id = COALESCE($2::int, 0) OR id = (SELECT farm_id FROM users WHERE id = $1)))`;
    const params = [targetUserId, req.user.parent_user_id || null];
    let idx = 3;

    if (req.user.role !== 'admin' && req.user.view_plants_scope === 'assigned') {
      baseWhere += ` AND (su.plant_id IN (SELECT id FROM plants WHERE assigned_to_user_id = $1) OR (su.plant_id IS NULL AND su.user_id = $1))`;
    }

    if (farm_id && farm_id !== 'all') {
      baseWhere += ` AND su.farm_id = $${idx}`;
      params.push(parseInt(farm_id));
      idx++;
    }

    const { filterTimeClause, timeGroupSelect, timeGroupOrderBy } = buildAnalyticsTimeFilter(period, req.query, params, idx);

    const catTotalsQuery = `
      SELECT s.category, COALESCE(SUM(su.total_cost), 0) as total_cost, COUNT(su.id) as transaction_count
      FROM supply_usages su
      JOIN supplies s ON su.supply_id = s.id
      ${baseWhere} ${filterTimeClause}
      GROUP BY s.category
    `;
    const catTotalsRes = await pool.query(catTotalsQuery, params);

    const categorySummary = {
      'Bón phân': 0,
      'Tiền nước': 0,
      'Phun thuốc': 0,
      'Nhân công': 0
    };
    const categoryCounts = {
      'Bón phân': 0,
      'Tiền nước': 0,
      'Phun thuốc': 0,
      'Nhân công': 0
    };
    let totalExpenditure = 0;

    catTotalsRes.rows.forEach(r => {
      if (categoryCounts.hasOwnProperty(r.category)) {
        categoryCounts[r.category] = parseInt(r.transaction_count) || 0;
      }
      if (!hideFinance) {
        if (categorySummary.hasOwnProperty(r.category)) {
          categorySummary[r.category] = parseFloat(r.total_cost) || 0;
        }
        totalExpenditure += parseFloat(r.total_cost) || 0;
      }
    });

    const breakdownQuery = `
      SELECT ${timeGroupSelect},
             s.category,
             COALESCE(SUM(su.total_cost), 0) as total_cost,
             COALESCE(SUM(su.quantity), 0) as total_quantity
      FROM supply_usages su
      JOIN supplies s ON su.supply_id = s.id
      ${baseWhere} ${filterTimeClause}
      GROUP BY period_key, period_label, sort_order, s.category
      ${timeGroupOrderBy}
    `;

    const breakdownRes = await pool.query(breakdownQuery, params);
    const timeBreakdown = hideFinance
      ? breakdownRes.rows.map(r => ({ ...r, total_cost: 0, finance_redacted: true }))
      : breakdownRes.rows;

    res.json({
      period,
      finance_redacted: hideFinance,
      summary: {
        total_expenditure: hideFinance ? 0 : totalExpenditure,
        categories: categorySummary,
        category_counts: categoryCounts
      },
      time_breakdown: timeBreakdown
    });
  } catch (err) {
    console.error('Error fetching supplies analytics:', err);
    res.status(500).json({ error: 'Lỗi server khi thống kê chi phí vật tư.' });
  }
}

module.exports = { getSuppliesAnalytics };
