const pool = require('../../config/db');
const { isSupplyExpired, isSupplyLowStock } = require('./supplies-helpers.service');

async function mergeExistingSupply(existing, data) {
  const {
    price, pkgQty, pkgPrice, unitPriceSmall, stock, safePkgUnit, package_size,
    image_url, note, fertilizer_type, phiDaysInt, active_ingredient, target_pests,
    safety_interval_note, targetFarmId, fertilizer_composition, cleanBatchNo,
    cleanExpiryDate, cleanMinStockAlert, min_stock_alert, userId, actorName
  } = data;

  const oldStock = Math.max(0, parseFloat(existing.stock_quantity) || 0);
  const oldUnitPrice = parseFloat(existing.unit_price) || 0;
  const updatedStock = oldStock + stock;
  let mergedUnitPrice = price || existing.unit_price;
  let mergedPkgPrice = pkgPrice || existing.package_price;
  let mergedUnitPriceSmall = unitPriceSmall || existing.unit_price_small;

  if (price > 0 && stock > 0 && updatedStock > 0 && oldUnitPrice > 0) {
    mergedUnitPrice = Number((((oldStock * oldUnitPrice) + (stock * price)) / updatedStock).toFixed(2));
    const usedPkgQty = pkgQty || existing.package_qty || 1;
    mergedPkgPrice = Number((mergedUnitPrice * usedPkgQty).toFixed(2));
    mergedUnitPriceSmall = usedPkgQty > 0 ? Number((mergedUnitPrice / usedPkgQty).toFixed(4)) : mergedUnitPriceSmall;
  }
  const mergedMinAlert = (min_stock_alert !== undefined && min_stock_alert !== null) ? cleanMinStockAlert : (parseFloat(existing.min_stock_alert) || 0);

  const updatedRes = await pool.query(
    `UPDATE supplies
     SET stock_quantity = $1, package_price = $2, unit_price = $3, unit_price_small = $4,
         package_qty = $5, package_unit = $6, package_size = $7,
         image_url = COALESCE($8, image_url), note = COALESCE($9, note), fertilizer_type = COALESCE($10, fertilizer_type),
         phi_days = COALESCE($11, phi_days), active_ingredient = COALESCE($12, active_ingredient),
         target_pests = COALESCE($13, target_pests), safety_interval_note = COALESCE($14, safety_interval_note),
         farm_id = COALESCE(farm_id, $15),
         fertilizer_composition = COALESCE($16, fertilizer_composition),
         batch_no = COALESCE($17, batch_no),
         expiry_date = COALESCE($18::date, expiry_date),
         min_stock_alert = $19,
         updated_by = $20,
         updated_by_name = $21,
         updated_at = NOW()
     WHERE id = $22
     RETURNING *`,
    [
      updatedStock, mergedPkgPrice, mergedUnitPrice, mergedUnitPriceSmall,
      pkgQty || existing.package_qty, safePkgUnit || existing.package_unit,
      package_size ? package_size.trim() : existing.package_size,
      image_url || null, note || null, fertilizer_type || null,
      phiDaysInt || existing.phi_days, active_ingredient || null,
      target_pests || null, safety_interval_note || null, targetFarmId,
      fertilizer_composition ? fertilizer_composition.trim() : null,
      cleanBatchNo, cleanExpiryDate, mergedMinAlert, userId, actorName, existing.id
    ]
  );

  const mergedRow = updatedRes.rows[0];
  return {
    ...mergedRow,
    is_expired: isSupplyExpired(mergedRow),
    is_low_stock: isSupplyLowStock(mergedRow),
    last_operator_name: actorName
  };
}

async function insertNewSupply(data) {
  const {
    targetUserId, targetFarmId, safeCategory, name, safeUnit, package_size, pkgQty,
    safePkgUnit, pkgPrice, price, unitPriceSmall, stock, note, image_url,
    fertilizer_type, fertilizer_composition, phiDaysInt, active_ingredient,
    target_pests, safety_interval_note, cleanBatchNo, cleanExpiryDate,
    cleanMinStockAlert, userId, actorName
  } = data;

  const result = await pool.query(
    `INSERT INTO supplies (
      user_id, farm_id, category, name, unit, package_size, package_qty, package_unit,
      package_price, unit_price, unit_price_small, stock_quantity, note,
      image_url, fertilizer_type, fertilizer_composition, phi_days, active_ingredient, target_pests, safety_interval_note,
      batch_no, expiry_date, min_stock_alert,
      updated_by, updated_by_name
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22::date, $23, $24, $25)
     RETURNING *`,
    [
      targetUserId, targetFarmId, safeCategory, name.trim(), safeUnit,
      package_size ? package_size.trim() : `${pkgQty} ${safePkgUnit}`,
      pkgQty, safePkgUnit, pkgPrice, price, unitPriceSmall, stock,
      note || null, image_url || null,
      fertilizer_type ? fertilizer_type.trim() : null,
      fertilizer_composition ? fertilizer_composition.trim() : null,
      phiDaysInt,
      active_ingredient ? active_ingredient.trim() : null,
      target_pests ? target_pests.trim() : null,
      safety_interval_note ? safety_interval_note.trim() : null,
      cleanBatchNo, cleanExpiryDate, cleanMinStockAlert, userId, actorName
    ]
  );

  const createdRow = result.rows[0];
  return {
    ...createdRow,
    is_expired: isSupplyExpired(createdRow),
    is_low_stock: isSupplyLowStock(createdRow),
    last_operator_name: actorName
  };
}

module.exports = { mergeExistingSupply, insertNewSupply };
