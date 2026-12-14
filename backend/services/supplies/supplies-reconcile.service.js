const pool = require('../../config/db');

const lastReconcileByUserMap = new Map();

async function autoReconcileSuppliesData(userId, force = false) {
  try {
    const uidKey = userId || 0;
    const now = Date.now();
    if (!force && lastReconcileByUserMap.has(uidKey)) {
      const lastRun = lastReconcileByUserMap.get(uidKey);
      if (now - lastRun < 5 * 60 * 1000) {
        return;
      }
    }
    lastReconcileByUserMap.set(uidKey, now);

    const corruptedUsages = await pool.query(`
      SELECT su.id, su.supply_id, su.quantity, su.unit_price, su.note, s.unit, s.package_qty, s.package_price
      FROM supply_usages su
      JOIN supplies s ON su.supply_id = s.id
      WHERE (su.user_id = $1 OR s.user_id = $1)
        AND s.unit IN ('kg', 'lít', 'm3', 'm³')
        AND su.quantity >= 10
        AND (
          su.note ILIKE '%gam%' OR su.note ILIKE '% g %' OR su.note ILIKE '% g)' OR su.note ILIKE '%ml%' OR su.note ILIKE '%gram%'
          OR su.total_cost > (s.package_price * 1.5)
        )
    `, [uidKey]);

    for (const row of corruptedUsages.rows) {
      const realQty = row.quantity / 1000;
      const realCost = realQty * (parseFloat(row.unit_price) || 0);
      await pool.query(
        `UPDATE supply_usages
         SET quantity = $1, total_cost = $2, note = $3
         WHERE id = $4`,
        [realQty, realCost, (row.note || '') + ' [Đã chuẩn hóa đơn vị kg]', row.id]
      );
    }

    const suppliesToFix = await pool.query(`
      SELECT s.id, s.package_qty, s.stock_quantity, s.category,
             COALESCE(SUM(su.quantity), 0) as total_used
      FROM supplies s
      LEFT JOIN supply_usages su ON su.supply_id = s.id
      WHERE s.category NOT IN ('Tiền nước', 'Nhân công')
        AND (s.user_id = $1 OR $1 = 0)
      GROUP BY s.id
    `, [uidKey]);

    for (const sup of suppliesToFix.rows) {
      const pkgQty = parseFloat(sup.package_qty) || 50;
      const totalUsed = parseFloat(sup.total_used) || 0;
      const currentStock = parseFloat(sup.stock_quantity) || 0;

      if (currentStock === 0 && totalUsed < pkgQty) {
        const expectedStock = Math.max(0, pkgQty - totalUsed);
        await pool.query(
          `UPDATE supplies SET stock_quantity = $1, updated_at = NOW() WHERE id = $2`,
          [expectedStock, sup.id]
        );
      }
    }
  } catch (reconcileErr) {
    console.warn('Cảnh báo tự động cân đối dữ liệu kho vật tư:', reconcileErr.message);
  }
}

async function recalculateStock(req, res) {
  try {
    await autoReconcileSuppliesData(req.user.parent_user_id || req.user.id, true);
    const broadcast = req.app.get('broadcast');
    if (broadcast) {
      broadcast('supplies_updated', { userId: req.user.id });
    }
    res.json({ success: true, message: 'Đã hiệu chỉnh & cân đối lại tồn kho, vốn lưu kho và chi phí tiêu hao thành công!' });
  } catch (err) {
    console.error('Error recalculating stock:', err);
    res.status(500).json({ error: 'Lỗi server khi tính lại tồn kho: ' + err.message });
  }
}

module.exports = { autoReconcileSuppliesData, recalculateStock };
