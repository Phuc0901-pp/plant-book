const pool = require('../../config/db');
const { isSupplyFinanceRedacted, canUserAccessSupply } = require('./supplies-helpers.service');

async function getRestockHistory(req, res) {
  try {
    if (req.user.role !== 'admin' && req.user.allow_view_supplies === false) {
      return res.status(403).json({ error: 'Tài khoản của bạn không có quyền xem lịch sử nhập kho vật tư.' });
    }
    const { id } = req.params;
    const check = await pool.query('SELECT * FROM supplies WHERE id = $1', [id]);
    if (check.rows.length === 0) {
      return res.status(404).json({ error: 'Không tìm thấy vật tư.' });
    }
    if (!canUserAccessSupply(req.user, check.rows[0])) {
      return res.status(403).json({ error: 'Bạn không có quyền xem lịch sử nhập kho vật tư thuộc trang trại khác.' });
    }
    const histRes = await pool.query(
      `SELECT id, supply_id, farm_id, user_id, operator_name, added_qty, added_base_qty,
              package_price, unit_price, batch_no, expiry_date, note, created_at
       FROM supply_restock_logs
       WHERE supply_id = $1
       ORDER BY created_at DESC, id DESC
       LIMIT 100`,
      [id]
    );
    const hideFinance = isSupplyFinanceRedacted(req.user, req.query.role);
    const restocks = hideFinance
      ? histRes.rows.map(r => ({ ...r, package_price: 0, unit_price: 0, finance_redacted: true }))
      : histRes.rows;
    res.json({ success: true, supply_id: Number(id), count: restocks.length, restocks });
  } catch (err) {
    console.error('Error fetching supply restock history:', err);
    res.status(500).json({ error: 'Lỗi server khi tải lịch sử nhập kho vật tư.' });
  }
}

module.exports = { getRestockHistory };
