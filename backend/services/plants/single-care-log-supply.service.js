const { pool, convertLogAmountToBaseSupplyQty } = require('../../routes/plants/helpers');

async function resolveSingleLogSupply(req, ctx, effectiveLogType, parsedDetails) {
  let resolvedSupply = null;
  let resolvedUsageQty = 0;
  let resolvedUnitPrice = 0;
  let resolvedTotCost = parseFloat(parsedDetails.total_cost) || 0;

  if (effectiveLogType === 'Thu hoạch' || effectiveLogType === 'Kiểm toán quả') {
    return { resolvedSupply, resolvedUsageQty, resolvedUnitPrice, resolvedTotCost };
  }

  try {
    let resolvedSupplyId = parsedDetails.supply_id || null;
    const rawAmount = parseFloat(parsedDetails.quantity || parsedDetails.volume || parsedDetails.amount || 0);
    const rawUnit = (parsedDetails.unit || '').toLowerCase().trim();
    const supplyName = parsedDetails.supply_name || parsedDetails.material_name || parsedDetails.fertilizer_name || parsedDetails.pesticide_name || null;
    const supplyFarmOwnerId = (ctx.existingPlant && ctx.existingPlant.farm_owner_id) || req.user.parent_user_id || req.user.id;

    if (!resolvedSupplyId && supplyName) {
      const foundSup = await pool.query(
        `SELECT id, name, unit, unit_price, category, stock_quantity, expiry_date FROM supplies WHERE (user_id = $1 OR user_id = $2 OR ($3::int IS NOT NULL AND farm_id = $3)) AND (name ILIKE $4 OR $4 ILIKE '%' || name || '%') LIMIT 1`,
        [req.user.id, supplyFarmOwnerId, ctx.farmId || null, supplyName]
      );
      if (foundSup.rows.length > 0) {
        resolvedSupplyId = foundSup.rows[0].id;
        resolvedSupply = foundSup.rows[0];
      }
    } else if (resolvedSupplyId) {
      const foundSup = await pool.query(
        `SELECT id, name, unit, unit_price, category, stock_quantity, expiry_date FROM supplies WHERE id = $1 AND ($2 = 'admin' OR user_id = $3 OR user_id = $4 OR ($5::int IS NOT NULL AND farm_id = $5)) LIMIT 1`,
        [resolvedSupplyId, req.user.role, req.user.id, supplyFarmOwnerId, ctx.farmId || null]
      );
      if (foundSup.rows.length > 0) resolvedSupply = foundSup.rows[0];
    }

    if (effectiveLogType === 'Nhân công' && !resolvedSupply) {
      const laborSup = await pool.query(
        `SELECT id, name, unit, unit_price, category, stock_quantity, expiry_date FROM supplies WHERE (user_id = $1 OR ($2::int IS NOT NULL AND farm_id = $2)) AND category = 'Nhân công' ORDER BY id ASC LIMIT 1`,
        [req.user.id, ctx.farmId || null]
      );
      if (laborSup.rows.length > 0) {
        resolvedSupply = laborSup.rows[0];
        resolvedSupplyId = resolvedSupply.id;
      } else if (resolvedTotCost > 0) {
        const defaultWorkerPrice = parseFloat(parsedDetails.cost_per_worker || parsedDetails.unit_price || resolvedTotCost) || 300000;
        const createdLaborSup = await pool.query(
          `INSERT INTO supplies (user_id, farm_id, category, name, unit, package_size, package_qty, package_unit, package_price, unit_price, unit_price_small, stock_quantity, note)
           VALUES ($1, $2, 'Nhân công', 'Nhân công canh tác', 'ngày công', '1 ngày công', 1, 'ngày công', $3, $3, $3, 999999, 'Tự động tạo từ Nhật ký thuê nhân công')
           RETURNING id, name, unit, unit_price, category, stock_quantity, expiry_date`,
          [req.user.id, ctx.farmId || null, defaultWorkerPrice]
        );
        if (createdLaborSup.rows.length > 0) {
          resolvedSupply = createdLaborSup.rows[0];
          resolvedSupplyId = resolvedSupply.id;
        }
      }
    }

    if (resolvedSupply && (rawAmount > 0 || (effectiveLogType === 'Nhân công' && resolvedTotCost > 0))) {
      if (effectiveLogType === 'Nhân công') {
        resolvedUsageQty = parseFloat(parsedDetails.quantity || parsedDetails.worker_count || rawAmount || 1) || 1;
        resolvedUnitPrice = parseFloat(parsedDetails.cost_per_worker || parsedDetails.unit_price || resolvedSupply.unit_price) || 0;
        resolvedTotCost = resolvedTotCost > 0 ? resolvedTotCost : (resolvedUsageQty * resolvedUnitPrice);
        parsedDetails.supply_id = resolvedSupply.id;
        parsedDetails.supply_name = parsedDetails.work_content ? `Nhân công: ${parsedDetails.work_content}` : resolvedSupply.name;
        parsedDetails.material_name = parsedDetails.supply_name;
      } else {
        const supUnit = (resolvedSupply.unit || 'kg').toLowerCase().trim();
        resolvedUsageQty = convertLogAmountToBaseSupplyQty(rawAmount, rawUnit, supUnit, effectiveLogType);
        resolvedUnitPrice = parseFloat(resolvedSupply.unit_price) || 0;
        resolvedTotCost = resolvedTotCost > 0 ? resolvedTotCost : (resolvedUsageQty * resolvedUnitPrice);
        parsedDetails.supply_id = resolvedSupply.id;
        parsedDetails.supply_name = resolvedSupply.name;
        parsedDetails.material_name = resolvedSupply.name;
      }
      parsedDetails.unit_price = resolvedUnitPrice;
      parsedDetails.total_cost = resolvedTotCost;
      parsedDetails.usage_quantity = resolvedUsageQty;
    }
  } catch (supErr) {
    console.warn('Cảnh báo tính toán chi phí vật tư trước khi lưu:', supErr.message);
  }

  return { resolvedSupply, resolvedUsageQty, resolvedUnitPrice, resolvedTotCost };
}

module.exports = { resolveSingleLogSupply };
