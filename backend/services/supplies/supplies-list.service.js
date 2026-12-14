const pool = require('../../config/db');
const { isSupplyFinanceRedacted, isSupplyExpired, isSupplyLowStock } = require('./supplies-helpers.service');
const { autoReconcileSuppliesData } = require('./supplies-reconcile.service');

async function listSupplies(req, res) {
  try {
    const { category, search, user_id, farm_id } = req.query;

    if (req.user.role !== 'admin' && req.user.allow_view_supplies === false) {
      return res.status(403).json({ error: 'Tài khoản của bạn không được cấp quyền truy cập Kho Vật tư.' });
    }

    await autoReconcileSuppliesData(req.user.parent_user_id || req.user.id);

    let query = `
      SELECT s.*,
             u.full_name as creator_name,
             COALESCE(NULLIF(s.updated_by_name, ''), u_upd.full_name, u.full_name, u.email) as last_operator_name,
             COALESCE(SUM(su.total_cost), 0) as total_spent,
             COALESCE(SUM(su.quantity), 0) as total_used_qty
      FROM supplies s
      LEFT JOIN supply_usages su ON su.supply_id = s.id
      LEFT JOIN users u ON u.id = s.user_id
      LEFT JOIN users u_upd ON u_upd.id = s.updated_by
      WHERE 1=1
    `;
    const params = [];
    let idx = 1;

    if (req.user.role === 'admin') {
      if (farm_id) {
        query += ` AND (s.farm_id = $${idx} OR s.user_id = (SELECT user_id FROM farms WHERE id = $${idx}) OR s.id IN (SELECT supply_id FROM supply_usages WHERE farm_id = $${idx}))`;
        params.push(parseInt(farm_id));
        idx++;
      } else if (user_id) {
        query += ` AND s.user_id = $${idx}`;
        params.push(parseInt(user_id));
        idx++;
      }
    } else {
      query += ` AND (
        s.user_id = $${idx}
        OR s.user_id = COALESCE($${idx + 1}::int, 0)
        OR s.user_id IN (SELECT user_id FROM farms WHERE id = (SELECT farm_id FROM users WHERE id = $${idx}))
        OR s.user_id IN (SELECT id FROM users WHERE farm_id IN (SELECT id FROM farms WHERE user_id = $${idx}))
        OR s.farm_id IN (SELECT id FROM farms WHERE user_id = $${idx} OR user_id = COALESCE($${idx + 1}::int, 0) OR id = (SELECT farm_id FROM users WHERE id = $${idx}))
      )`;
      params.push(req.user.id, req.user.parent_user_id || null);
      idx += 2;
    }

    if (category) {
      query += ` AND s.category = $${idx}`;
      params.push(category);
      idx++;
    }

    if (search) {
      query += ` AND (s.name ILIKE $${idx} OR s.note ILIKE $${idx})`;
      params.push(`%${search}%`);
      idx++;
    }

    query += ` GROUP BY s.id, u.id, u_upd.id ORDER BY s.category ASC, s.name ASC`;
    const result = await pool.query(query, params);

    const hideFinance = isSupplyFinanceRedacted(req.user, req.query.role);

    const enrichedRows = result.rows.map(r => ({
      ...r,
      batch_no: r.batch_no || null,
      expiry_date: r.expiry_date || null,
      min_stock_alert: Number(r.min_stock_alert) || 0,
      is_expired: isSupplyExpired(r),
      is_low_stock: isSupplyLowStock(r)
    }));

    const rows = hideFinance
      ? enrichedRows.map(r => ({
          ...r,
          package_price: 0,
          unit_price: 0,
          unit_price_small: 0,
          total_spent: 0,
          finance_redacted: true
        }))
      : enrichedRows;

    res.json(rows);
  } catch (err) {
    console.error('Error fetching supplies:', err);
    res.status(500).json({ error: 'Lỗi server khi tải danh sách vật tư.' });
  }
}

module.exports = { listSupplies };
