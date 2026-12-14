const pool = require('../../config/db');
const { normalizeSupplyCategory, normalizeSupplyUnit, resolveSupplyActorName } = require('./supplies-helpers.service');
const { mergeExistingSupply, insertNewSupply } = require('./supplies-create-db.service');

async function createSupply(req, res) {
  try {
    if (req.user.role !== 'admin' && ['care_worker', 'auditor_readonly'].includes(req.user.sub_role)) {
      return res.status(403).json({ error: 'Vai trò của bạn không được cấp quyền khai báo hoặc nhập kho vật tư mới.' });
    }
    const {
      category, name, unit, package_size, package_qty, package_unit,
      package_price, unit_price, unit_price_small, stock_quantity, note,
      image_url, fertilizer_type, fertilizer_composition, user_id,
      phi_days, active_ingredient, target_pests, safety_interval_note,
      batch_no, expiry_date, min_stock_alert
    } = req.body;

    const cleanBatchNo = batch_no && String(batch_no).trim() ? String(batch_no).trim().slice(0, 120) : null;
    const cleanExpiryDate = expiry_date && /^\d{4}-\d{2}-\d{2}/.test(String(expiry_date).trim()) ? String(expiry_date).trim().slice(0, 10) : null;
    const cleanMinStockAlert = (min_stock_alert !== undefined && min_stock_alert !== null && !isNaN(parseFloat(min_stock_alert)))
      ? Math.max(0, parseFloat(min_stock_alert))
      : 0;

    const validCategories = ['Bón phân', 'Tiền nước', 'Phun thuốc', 'Nhân công'];
    const safeCategory = validCategories.includes(category) ? category : normalizeSupplyCategory(category, name);
    const safeUnit = unit || package_unit || (safeCategory === 'Phun thuốc' ? 'chai' : 'kg');
    const safePkgUnit = normalizeSupplyUnit(package_unit || safeUnit);

    if (!safeCategory || !name || !safeUnit) {
      return res.status(400).json({ error: 'Vui lòng điền đầy đủ Hạng mục, Tên vật tư và Đơn vị tính.' });
    }

    const price = parseFloat(unit_price) || 0;
    const pkgQty = parseFloat(package_qty) || 1;
    const pkgPrice = parseFloat(package_price) || price;
    const unitPriceSmall = parseFloat(unit_price_small) || (pkgQty > 0 ? price / pkgQty : 0);
    let stock = parseFloat(stock_quantity);
    if (isNaN(stock) || stock <= 0) {
      stock = (category === 'Tiền nước' || category === 'Nhân công') ? 999999 : pkgQty;
    }
    const targetUserId = (user_id && req.user.role === 'admin') ? parseInt(user_id) : (req.user.parent_user_id || req.user.id);
    const actorName = resolveSupplyActorName(req.user);
    const phiDaysInt = parseInt(phi_days) || 0;

    let targetFarmId = req.body.farm_id ? parseInt(req.body.farm_id) : null;
    if (targetFarmId && req.user.role !== 'admin') {
      const fCheck = await pool.query('SELECT id, user_id FROM farms WHERE id = $1 AND (is_deleted IS NOT TRUE)', [targetFarmId]);
      if (fCheck.rows.length === 0) {
        return res.status(404).json({ error: 'Trang trại không tồn tại.' });
      }
      const fRow = fCheck.rows[0];
      const allowedFarm = Number(fRow.user_id) === Number(req.user.id)
        || (req.user.parent_user_id && Number(fRow.user_id) === Number(req.user.parent_user_id))
        || (req.user.farm_id && Number(req.user.farm_id) === Number(fRow.id));
      if (!allowedFarm) {
        return res.status(403).json({ error: 'Bạn không có quyền thêm vật tư vào trang trại của tài khoản khác.' });
      }
    }
    if (!targetFarmId) {
      const uRes = await pool.query('SELECT farm_id FROM users WHERE id = $1', [req.user.id]);
      if (uRes.rows.length > 0 && uRes.rows[0].farm_id) {
        targetFarmId = uRes.rows[0].farm_id;
      } else {
        const fRes = await pool.query('SELECT id FROM farms WHERE user_id = $1 ORDER BY id ASC LIMIT 1', [targetUserId]);
        if (fRes.rows.length > 0) {
          targetFarmId = fRes.rows[0].id;
        }
      }
    }

    const existingCheck = await pool.query(
      `SELECT * FROM supplies
       WHERE (
         ($1::int IS NOT NULL AND (farm_id = $1 OR user_id = $2))
         OR ($1::int IS NULL AND user_id = $2)
       )
        AND category = $3 AND LOWER(name) = LOWER($4)`,
      [targetFarmId, targetUserId, safeCategory, name.trim()]
    );

    const supplyData = {
      targetUserId, targetFarmId, safeCategory, name, safeUnit, package_size, pkgQty,
      safePkgUnit, pkgPrice, price, unitPriceSmall, stock, note, image_url,
      fertilizer_type, fertilizer_composition, phiDaysInt, active_ingredient,
      target_pests, safety_interval_note, cleanBatchNo, cleanExpiryDate,
      cleanMinStockAlert, min_stock_alert, userId: req.user.id, actorName
    };

    if (existingCheck.rows.length > 0) {
      const merged = await mergeExistingSupply(existingCheck.rows[0], supplyData);
      return res.status(200).json(merged);
    }

    const created = await insertNewSupply(supplyData);
    res.status(201).json(created);
  } catch (err) {
    console.error('Error creating supply:', err);
    res.status(500).json({ error: 'Lỗi server khi thêm vật tư.' });
  }
}

module.exports = { createSupply };
