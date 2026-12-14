const pool = require('../../config/db');
const { convertSupplyQtyToBaseUnit, isSupplyFinanceRedacted, isSupplyExpired, canUserAccessSupply } = require('./supplies-helpers.service');

async function createUsage(req, res) {
  const client = await pool.connect();
  let inTx = false;
  try {
    if (req.user.role !== 'admin' && req.user.sub_role === 'auditor_readonly') {
      return res.status(403).json({ error: 'Tài khoản Kiểm định viên (Chỉ đọc) không được phép ghi nhận tiêu hao vật tư.' });
    }
    const { supply_id, farm_id, plant_id, usage_date, quantity, unit, note } = req.body;
    if (!supply_id || !quantity) {
      return res.status(400).json({ error: 'Vui lòng chọn vật tư và nhập số lượng tiêu hao.' });
    }

    await client.query('BEGIN');
    inTx = true;

    const supplyRes = await client.query('SELECT * FROM supplies WHERE id = $1 FOR UPDATE', [supply_id]);
    if (supplyRes.rows.length === 0) {
      await client.query('ROLLBACK');
      inTx = false;
      return res.status(404).json({ error: 'Vật tư không tồn tại.' });
    }
    const supply = supplyRes.rows[0];
    if (!canUserAccessSupply(req.user, supply)) {
      await client.query('ROLLBACK');
      inTx = false;
      return res.status(403).json({ error: 'Bạn không có quyền sử dụng vật tư thuộc trang trại khác.' });
    }
    if (isSupplyExpired(supply)) {
      await client.query('ROLLBACK');
      inTx = false;
      return res.status(400).json({
        error: `Vật tư "${supply.name}" đã hết hạn sử dụng (${supply.expiry_date}). Không thể xuất kho theo chuẩn VietGAP / GlobalG.A.P.`,
        code: 'SUPPLY_EXPIRED',
        supply_id: supply.id,
        expiry_date: supply.expiry_date
      });
    }

    const rawQty = parseFloat(quantity);
    if (isNaN(rawQty) || rawQty <= 0) {
      await client.query('ROLLBACK');
      inTx = false;
      return res.status(400).json({ error: 'Số lượng tiêu hao phải lớn hơn 0.' });
    }

    const qty = convertSupplyQtyToBaseUnit(rawQty, unit, supply.unit);
    const unit_price = parseFloat(supply.unit_price) || 0;
    const total_cost = qty * unit_price;

    const uDate = usage_date ? new Date(usage_date) : new Date();

    let resolvedFarmId = farm_id ? parseInt(farm_id, 10) : null;
    if (!resolvedFarmId && plant_id) {
      const plantRes = await client.query('SELECT farm_id FROM plants WHERE id = $1 AND (deleted_at IS NULL)', [plant_id]);
      if (plantRes.rows.length === 0) {
        await client.query('ROLLBACK');
        inTx = false;
        return res.status(404).json({ error: 'Không tìm thấy cây trồng.' });
      }
      resolvedFarmId = plantRes.rows[0].farm_id;
    }
    if (resolvedFarmId && req.user.role !== 'admin') {
      const fCheck = await client.query('SELECT id, user_id FROM farms WHERE id = $1 AND (is_deleted IS NOT TRUE)', [resolvedFarmId]);
      if (fCheck.rows.length === 0) {
        await client.query('ROLLBACK');
        inTx = false;
        return res.status(404).json({ error: 'Trang trại không tồn tại.' });
      }
      const fRow = fCheck.rows[0];
      const allowedFarm = Number(fRow.user_id) === Number(req.user.id)
        || (req.user.parent_user_id && Number(fRow.user_id) === Number(req.user.parent_user_id))
        || (req.user.farm_id && Number(req.user.farm_id) === Number(fRow.id));
      if (!allowedFarm) {
        await client.query('ROLLBACK');
        inTx = false;
        return res.status(403).json({ error: 'Bạn không có quyền ghi nhận tiêu hao vật tư cho trang trại khác.' });
      }
    }

    const result = await client.query(
      `INSERT INTO supply_usages (user_id, supply_id, farm_id, plant_id, usage_date, quantity, unit_price, total_cost, note)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [req.user.id, supply.id, resolvedFarmId || null, plant_id || null, uDate, qty, unit_price, total_cost, note || null]
    );

    if (supply.category !== 'Tiền nước' && supply.category !== 'Nhân công' && supply.stock_quantity > 0) {
      await client.query('UPDATE supplies SET stock_quantity = GREATEST(0, stock_quantity - $1), updated_at = NOW() WHERE id = $2', [qty, supply.id]);
    }

    await client.query('COMMIT');
    inTx = false;

    const broadcast = req.app.get('broadcast');
    if (broadcast) {
      broadcast('supplies_updated', { userId: req.user.id, usage: result.rows[0] });
    }

    const rowOut = isSupplyFinanceRedacted(req.user)
      ? { ...result.rows[0], unit_price: 0, total_cost: 0, finance_redacted: true }
      : result.rows[0];
    res.status(201).json(rowOut);
  } catch (err) {
    if (inTx) {
      await client.query('ROLLBACK').catch(() => {});
    }
    console.error('Error recording supply usage:', err);
    res.status(500).json({ error: 'Lỗi server khi ghi nhận tiêu hao vật tư.' });
  } finally {
    if (client && typeof client.release === 'function') client.release();
  }
}

module.exports = { createUsage };
