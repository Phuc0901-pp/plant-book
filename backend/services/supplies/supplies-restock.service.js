const pool = require('../../config/db');
const { logAuditAction } = require('../../routes/history');
const { isSupplyExpired, isSupplyLowStock, resolveSupplyActorName, canUserAccessSupply } = require('./supplies-helpers.service');

async function restockSupply(req, res) {
  try {
    if (req.user.role !== 'admin' && ['care_worker', 'auditor_readonly'].includes(req.user.sub_role)) {
      return res.status(403).json({ error: 'Vai trò của bạn không được cấp quyền nhập kho vật tư.' });
    }
    const { id } = req.params;
    const { added_qty, new_package_price, new_unit_price, note, batch_no, expiry_date, min_stock_alert } = req.body;

    const qty = parseFloat(added_qty);
    if (isNaN(qty) || qty <= 0) {
      return res.status(400).json({ error: 'Số lượng nhập thêm phải lớn hơn 0.' });
    }

    const check = await pool.query('SELECT * FROM supplies WHERE id = $1', [id]);
    if (check.rows.length === 0) {
      return res.status(404).json({ error: 'Không tìm thấy vật tư.' });
    }
    const supply = check.rows[0];

    if (!canUserAccessSupply(req.user, supply)) {
      return res.status(403).json({ error: 'Bạn không có quyền nhập kho cho vật tư này.' });
    }

    const actorName = resolveSupplyActorName(req.user);

    const oldStock = Math.max(0, parseFloat(supply.stock_quantity) || 0);
    const oldUnitPrice = parseFloat(supply.unit_price) || 0;
    let updatedPkgPrice = parseFloat(supply.package_price) || 0;
    let updatedUnitPrice = oldUnitPrice;
    let updatedUnitPriceSmall = parseFloat(supply.unit_price_small) || 0;

    const pkgQty = parseFloat(supply.package_qty) || 1;
    let addedBaseQty = qty * pkgQty;
    if (req.body.is_base_unit) {
      addedBaseQty = qty;
    }

    const incomingPkgPrice = parseFloat(new_package_price) || 0;
    const incomingUnitPriceRaw = parseFloat(new_unit_price) || 0;
    const incomingUnitPrice = incomingUnitPriceRaw > 0
      ? incomingUnitPriceRaw
      : (incomingPkgPrice > 0 ? (req.body.is_base_unit ? incomingPkgPrice : (incomingPkgPrice / pkgQty)) : oldUnitPrice);

    const newStock = oldStock + addedBaseQty;
    if (incomingUnitPrice > 0 && newStock > 0) {
      updatedUnitPrice = Number((((oldStock * oldUnitPrice) + (addedBaseQty * incomingUnitPrice)) / newStock).toFixed(2));
      updatedPkgPrice = req.body.is_base_unit
        ? Number(updatedUnitPrice.toFixed(2))
        : Number((updatedUnitPrice * pkgQty).toFixed(2));
      updatedUnitPriceSmall = pkgQty > 0 ? Number((updatedUnitPrice / pkgQty).toFixed(4)) : 0;
    }

    const cleanBatchNo = batch_no && String(batch_no).trim() ? String(batch_no).trim().slice(0, 120) : supply.batch_no;
    const cleanExpiryDate = expiry_date && /^\d{4}-\d{2}-\d{2}/.test(String(expiry_date).trim())
      ? String(expiry_date).trim().slice(0, 10)
      : supply.expiry_date;
    const cleanMinStockAlert = (min_stock_alert !== undefined && min_stock_alert !== null && !isNaN(parseFloat(min_stock_alert)))
      ? Math.max(0, parseFloat(min_stock_alert))
      : (parseFloat(supply.min_stock_alert) || 0);

    const restockNote = note ? `${supply.note ? supply.note + ' | ' : ''}Nhập kho +${qty} ${supply.package_unit || 'gói'} (+${addedBaseQty} ${supply.unit}) (${new Date().toLocaleDateString('vi-VN')}): ${note}${cleanBatchNo ? ' [Lô: ' + cleanBatchNo + ']' : ''}` : supply.note;

    const restockFarmId = req.body.farm_id ? parseInt(req.body.farm_id) : supply.farm_id;

    const updatedRes = await pool.query(
      `UPDATE supplies
       SET stock_quantity = $1, package_price = $2, unit_price = $3, unit_price_small = $4, note = $5, farm_id = $6,
           batch_no = COALESCE($7, batch_no), expiry_date = COALESCE($8::date, expiry_date), min_stock_alert = $9,
           updated_by = $10, updated_by_name = $11, updated_at = NOW()
       WHERE id = $12
       RETURNING *`,
      [newStock, updatedPkgPrice, updatedUnitPrice, updatedUnitPriceSmall, restockNote, restockFarmId, cleanBatchNo || null, cleanExpiryDate || null, cleanMinStockAlert, req.user.id, actorName, id]
    );

    const logIncomingPkgPrice = incomingPkgPrice > 0 ? incomingPkgPrice : (incomingUnitPrice * (req.body.is_base_unit ? 1 : pkgQty));
    await pool.query(
      `INSERT INTO supply_restock_logs (
        supply_id, farm_id, user_id, operator_name, added_qty, added_base_qty,
        package_price, unit_price, batch_no, expiry_date, note
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::date, $11)`,
      [
        id, restockFarmId || null, req.user.id, actorName, qty, addedBaseQty,
        logIncomingPkgPrice, incomingUnitPrice, cleanBatchNo || null, cleanExpiryDate || null, note || null
      ]
    ).catch(logErr => console.warn('supply_restock_logs insert warn:', logErr.message));

    const updatedSupply = {
      ...updatedRes.rows[0],
      is_expired: isSupplyExpired(updatedRes.rows[0]),
      is_low_stock: isSupplyLowStock(updatedRes.rows[0]),
      last_operator_name: actorName
    };

    logAuditAction(
      req.user.id,
      req.user.full_name || req.user.email,
      'RESTOCK',
      'Vật tư',
      id,
      `Nhập thêm +${qty} ${supply.package_unit || supply.unit} (+${addedBaseQty} ${supply.unit}) cho vật tư "${supply.name}" (Tồn mới: ${newStock})`,
      supply,
      updatedSupply
    );

    const broadcast = req.app.get('broadcast');
    if (broadcast) {
      broadcast('supplies_updated', { userId: req.user.id, supplyId: id, restock: { added_qty: qty, new_stock: newStock } });
    }

    res.json({
      success: true,
      message: `Đã nhập thêm +${qty} ${supply.package_unit || supply.unit} (+${addedBaseQty} ${supply.unit}) vào kho thành công!`,
      supply: updatedSupply
    });
  } catch (err) {
    console.error('Error restocking supply:', err);
    res.status(500).json({ error: 'Lỗi server khi nhập thêm hàng vào kho: ' + err.message });
  }
}

module.exports = { restockSupply };
