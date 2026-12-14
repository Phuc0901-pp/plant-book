const pool = require('../../config/db');
const { isSupplyFinanceRedacted } = require('./supplies-helpers.service');

async function listUsages(req, res) {
  try {
    const { farm_id, category, limit, user_id } = req.query;
    const targetUserId = (user_id && req.user.role === 'admin') ? parseInt(user_id) : req.user.id;
    let query = `
      SELECT su.*, s.name as supply_name, s.category, s.unit,
             f.name as farm_name, p.plant_type, p.tree_code, p.assigned_to_user_id
      FROM supply_usages su
      JOIN supplies s ON su.supply_id = s.id
      LEFT JOIN farms f ON su.farm_id = f.id
      LEFT JOIN plants p ON su.plant_id = p.id
      WHERE (
        su.user_id = $1
        OR su.user_id = COALESCE($2::int, 0)
        OR su.farm_id IN (SELECT id FROM farms WHERE user_id = $1 OR user_id = COALESCE($2::int, 0) OR id = (SELECT farm_id FROM users WHERE id = $1))
      )
    `;
    const params = [targetUserId, req.user.parent_user_id || null];
    let idx = 3;

    if (req.user.role !== 'admin' && req.user.view_plants_scope === 'assigned') {
      query += ` AND (f.user_id = $1 OR p.assigned_to_user_id = $1 OR (su.plant_id IS NULL AND su.user_id = $1))`;
    }

    if (farm_id) {
      query += ` AND su.farm_id = $${idx}`;
      params.push(parseInt(farm_id));
      idx++;
    }
    if (category) {
      query += ` AND s.category = $${idx}`;
      params.push(category);
      idx++;
    }

    query += ` ORDER BY su.usage_date DESC, su.created_at DESC`;

    if (limit) {
      query += ` LIMIT $${idx}`;
      params.push(parseInt(limit));
    }

    const result = await pool.query(query, params);
    const hideFinance = isSupplyFinanceRedacted(req.user, req.query.role);
    const rows = hideFinance
      ? result.rows.map(r => ({
          ...r,
          unit_price: 0,
          total_cost: 0,
          finance_redacted: true
        }))
      : result.rows;
    res.json(rows);
  } catch (err) {
    console.error('Error fetching supply usages:', err);
    res.status(500).json({ error: 'Lỗi server khi tải nhật ký tiêu hao.' });
  }
}

async function deleteUsage(req, res) {
  try {
    if (req.user.role !== 'admin' && ['care_worker', 'auditor_readonly'].includes(req.user.sub_role)) {
      return res.status(403).json({ error: 'Vai trò của bạn không có quyền xóa bản ghi tiêu hao vật tư.' });
    }
    const { id } = req.params;
    const check = await pool.query('SELECT * FROM supply_usages WHERE id = $1', [id]);
    if (check.rows.length === 0) {
      return res.status(404).json({ error: 'Không tìm thấy nhật ký tiêu hao.' });
    }
    const usage = check.rows[0];
    if (req.user.role !== 'admin' && usage.user_id !== req.user.id && usage.user_id !== req.user.parent_user_id) {
      return res.status(403).json({ error: 'Bạn không có quyền xóa bản ghi này.' });
    }

    await pool.query('DELETE FROM supply_usages WHERE id = $1', [id]);

    if (usage.supply_id && usage.quantity > 0) {
      const supRes = await pool.query('SELECT category FROM supplies WHERE id = $1', [usage.supply_id]);
      if (supRes.rows.length > 0 && supRes.rows[0].category !== 'Tiền nước' && supRes.rows[0].category !== 'Nhân công') {
        await pool.query('UPDATE supplies SET stock_quantity = stock_quantity + $1, updated_at = NOW() WHERE id = $2', [usage.quantity, usage.supply_id]);
      }
    }

    const broadcast = req.app.get('broadcast');
    if (broadcast) {
      broadcast('supplies_updated', { userId: req.user.id, deletedId: id });
    }

    res.json({ success: true, message: 'Đã xóa bản ghi tiêu hao vật tư và phục hồi tồn kho thành công.' });
  } catch (err) {
    console.error('Error deleting supply usage:', err);
    res.status(500).json({ error: 'Lỗi server khi xóa nhật ký tiêu hao.' });
  }
}

module.exports = { listUsages, deleteUsage };
