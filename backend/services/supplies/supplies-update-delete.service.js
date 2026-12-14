const pool = require('../../config/db');
const { logAuditAction } = require('../../routes/history');
const { isSupplyExpired, isSupplyLowStock, resolveSupplyActorName, canUserAccessSupply } = require('./supplies-helpers.service');

async function updateSupply(req, res) {
  try {
    if (req.user.role !== 'admin' && ['care_worker', 'auditor_readonly'].includes(req.user.sub_role)) {
      return res.status(403).json({ error: 'Vai trò của bạn không được cấp quyền sửa vật tư.' });
    }
    const { id } = req.params;
    const {
      category, name, unit, package_size, package_qty, package_unit,
      package_price, unit_price, unit_price_small, stock_quantity, note,
      image_url, fertilizer_type, fertilizer_composition, phi_days, active_ingredient, target_pests, safety_interval_note,
      batch_no, expiry_date, min_stock_alert
    } = req.body;

    const check = await pool.query('SELECT * FROM supplies WHERE id = $1', [id]);
    if (check.rows.length === 0) {
      return res.status(404).json({ error: 'Không tìm thấy vật tư.' });
    }
    if (!canUserAccessSupply(req.user, check.rows[0])) {
      return res.status(403).json({ error: 'Bạn không có quyền sửa vật tư này.' });
    }

    const actorName = resolveSupplyActorName(req.user);
    const price = parseFloat(unit_price) || 0;
    const pkgQty = parseFloat(package_qty) || check.rows[0].package_qty || 1;
    const pkgPrice = parseFloat(package_price) || check.rows[0].package_price || price;
    const unitPriceSmall = parseFloat(unit_price_small) || (pkgQty > 0 ? price / pkgQty : 0);

    let stock = parseFloat(stock_quantity);
    if (isNaN(stock) || stock <= 0) {
      stock = (check.rows[0].stock_quantity > 0) ? check.rows[0].stock_quantity : pkgQty;
    }

    const phiDaysInt = phi_days !== undefined ? (parseInt(phi_days) || 0) : check.rows[0].phi_days;
    const farmIdVal = req.body.farm_id !== undefined ? (req.body.farm_id ? parseInt(req.body.farm_id) : null) : check.rows[0].farm_id;
    const cleanBatchNo = batch_no !== undefined ? (batch_no && String(batch_no).trim() ? String(batch_no).trim().slice(0, 120) : null) : check.rows[0].batch_no;
    const cleanExpiryDate = expiry_date !== undefined
      ? (expiry_date && /^\d{4}-\d{2}-\d{2}/.test(String(expiry_date).trim()) ? String(expiry_date).trim().slice(0, 10) : null)
      : check.rows[0].expiry_date;
    const cleanMinStockAlert = (min_stock_alert !== undefined && min_stock_alert !== null && !isNaN(parseFloat(min_stock_alert)))
      ? Math.max(0, parseFloat(min_stock_alert))
      : (parseFloat(check.rows[0].min_stock_alert) || 0);

    const result = await pool.query(
      `UPDATE supplies
       SET category = $1, name = $2, unit = $3, package_size = $4, package_qty = $5, package_unit = $6,
           package_price = $7, unit_price = $8, unit_price_small = $9, stock_quantity = $10, note = $11,
           image_url = $12, fertilizer_type = $13, fertilizer_composition = $14, phi_days = $15, active_ingredient = $16, target_pests = $17,
           safety_interval_note = $18, farm_id = $19, batch_no = $20, expiry_date = $21::date, min_stock_alert = $22,
           updated_by = $23, updated_by_name = $24, updated_at = NOW()
       WHERE id = $25
       RETURNING *`,
      [
        category || check.rows[0].category,
        name || check.rows[0].name,
        unit || check.rows[0].unit,
        package_size !== undefined ? package_size : check.rows[0].package_size,
        pkgQty,
        package_unit || check.rows[0].package_unit,
        pkgPrice,
        price,
        unitPriceSmall,
        stock,
        note !== undefined ? note : check.rows[0].note,
        image_url !== undefined ? image_url : check.rows[0].image_url,
        fertilizer_type !== undefined ? fertilizer_type : check.rows[0].fertilizer_type,
        fertilizer_composition !== undefined ? (fertilizer_composition ? fertilizer_composition.trim() : null) : check.rows[0].fertilizer_composition,
        phiDaysInt,
        active_ingredient !== undefined ? active_ingredient : check.rows[0].active_ingredient,
        target_pests !== undefined ? target_pests : check.rows[0].target_pests,
        safety_interval_note !== undefined ? safety_interval_note : check.rows[0].safety_interval_note,
        farmIdVal,
        cleanBatchNo,
        cleanExpiryDate,
        cleanMinStockAlert,
        req.user.id,
        actorName,
        id
      ]
    );

    const updatedRow = result.rows[0];
    logAuditAction(req.user.id, actorName, 'UPDATE', 'Vật tư', id, `Chỉnh sửa thông tin vật tư "${updatedRow.name}"`, check.rows[0], updatedRow);
    res.json({
      ...updatedRow,
      is_expired: isSupplyExpired(updatedRow),
      is_low_stock: isSupplyLowStock(updatedRow),
      last_operator_name: actorName
    });
  } catch (err) {
    console.error('Error updating supply:', err);
    res.status(500).json({ error: 'Lỗi server khi cập nhật vật tư.' });
  }
}

async function deleteSupply(req, res) {
  try {
    const { id } = req.params;
    const check = await pool.query('SELECT * FROM supplies WHERE id = $1', [id]);
    if (check.rows.length === 0) {
      return res.status(404).json({ error: 'Không tìm thấy vật tư.' });
    }
    if (req.user.role !== 'admin' && check.rows[0].user_id !== req.user.id) {
      return res.status(403).json({ error: 'Bạn không có quyền xóa vật tư này.' });
    }

    await pool.query('DELETE FROM supplies WHERE id = $1', [id]);
    logAuditAction(req.user.id, req.user.full_name || req.user.email, 'DELETE', 'Vật tư', id, `Xóa vật tư "${check.rows[0].name}"`, check.rows[0], {});
    res.json({ success: true, message: 'Đã xóa vật tư thành công.' });
  } catch (err) {
    if (err.code === '23503') {
      return res.status(409).json({
        error: 'Không thể xóa vật tư này vì đã có lịch sử xuất kho / sử dụng (bảo vệ toàn vẹn dữ liệu tài chính).'
      });
    }
    console.error('Error deleting supply:', err);
    res.status(500).json({ error: 'Lỗi server khi xóa vật tư.' });
  }
}

module.exports = { updateSupply, deleteSupply };
