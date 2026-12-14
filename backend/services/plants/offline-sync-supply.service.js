const { convertLogAmountToBaseSupplyQty } = require('../../routes/plants/helpers');
const { isResolvedSupplyExpired } = require('./batch-care-logs-prep.service');

async function resolveOfflineLogSupply(db, reqUser, plantRow, item, plantDetails, effectiveLogType, pid, baseClientUuid) {
  const farmOwnerId = plantRow.farm_owner_id || reqUser.parent_user_id || reqUser.id;
  let resolvedSupply = null;
  let resolvedSupplyId = parseInt(item.supply_id || plantDetails.supply_id, 10) || null;
  let resolvedUsageQty = 0;
  let resolvedUnitPrice = 0;
  let itemCost = parseFloat(item.estimated_cost ?? plantDetails.total_cost ?? plantDetails.cost ?? 0) || 0;
  const rawAmount = parseFloat(item.used_amount ?? plantDetails.amount ?? plantDetails.usage_quantity ?? 0) || 0;
  const rawUnit = plantDetails.unit || item.unit || '';
  const supplyName = plantDetails.supply_name || plantDetails.material_name || plantDetails.fertilizer_name || plantDetails.pesticide_name || plantDetails.name || '';

  if (resolvedSupplyId) {
    const foundSup = await db.query(
      `SELECT id, name, unit, unit_price, category, stock_quantity, farm_id, user_id, expiry_date, phi_days, active_ingredient
       FROM supplies
       WHERE id = $1
         AND ($2 = 'admin' OR user_id = $3 OR user_id = $4 OR ($5::int IS NOT NULL AND farm_id = $5))
       LIMIT 1`,
      [resolvedSupplyId, reqUser.role, reqUser.id, farmOwnerId, plantRow.farm_id || null]
    );
    if (foundSup.rows.length > 0) resolvedSupply = foundSup.rows[0];
  } else if (supplyName) {
    const foundSup = await db.query(
      `SELECT id, name, unit, unit_price, category, stock_quantity, farm_id, user_id, expiry_date, phi_days, active_ingredient
       FROM supplies
       WHERE (user_id = $1 OR user_id = $2 OR ($3::int IS NOT NULL AND farm_id = $3))
         AND LOWER(name) = LOWER(TRIM($4))
       LIMIT 1`,
      [reqUser.id, farmOwnerId, plantRow.farm_id || null, supplyName]
    );
    if (foundSup.rows.length > 0) {
      resolvedSupply = foundSup.rows[0];
      resolvedSupplyId = resolvedSupply.id;
    }
  }

  if (resolvedSupply) {
    if (!plantDetails.active_ingredient && resolvedSupply.active_ingredient) {
      plantDetails.active_ingredient = resolvedSupply.active_ingredient;
    }
    if (effectiveLogType === 'Phun thuốc' && !plantDetails.phi_days && Number(resolvedSupply.phi_days) > 0) {
      plantDetails.phi_days = Number(resolvedSupply.phi_days);
    }
  }

  if (resolvedSupply && isResolvedSupplyExpired(resolvedSupply)) {
    return {
      rejected: {
        client_uuid: baseClientUuid,
        plant_id: pid,
        code: 'SUPPLY_EXPIRED',
        error: `Vật tư "${resolvedSupply.name}" đã hết hạn sử dụng (${resolvedSupply.expiry_date}). Không thể xuất dùng theo chuẩn VietGAP / GlobalG.A.P.`
      }
    };
  }

  if (resolvedSupply && (rawAmount > 0 || (effectiveLogType === 'Nhân công' && itemCost > 0))) {
    if (effectiveLogType === 'Nhân công') {
      resolvedUsageQty = parseFloat(plantDetails.quantity || plantDetails.worker_count || rawAmount || 1) || 1;
      resolvedUnitPrice = parseFloat(plantDetails.cost_per_worker || plantDetails.unit_price || resolvedSupply.unit_price) || 0;
      itemCost = itemCost > 0 ? itemCost : (resolvedUsageQty * resolvedUnitPrice);
    } else {
      const supUnit = (resolvedSupply.unit || 'kg').toLowerCase().trim();
      resolvedUsageQty = convertLogAmountToBaseSupplyQty(rawAmount, rawUnit, supUnit, effectiveLogType);
      resolvedUnitPrice = parseFloat(resolvedSupply.unit_price) || 0;
      itemCost = itemCost > 0 ? itemCost : (resolvedUsageQty * resolvedUnitPrice);
    }
    plantDetails.supply_id = resolvedSupply.id;
    plantDetails.supply_name = plantDetails.supply_name || resolvedSupply.name;
    plantDetails.material_name = plantDetails.material_name || resolvedSupply.name;
    plantDetails.unit_price = resolvedUnitPrice;
    plantDetails.total_cost = itemCost;
    plantDetails.usage_quantity = resolvedUsageQty;
  }

  return { resolvedSupply, resolvedUsageQty, resolvedUnitPrice, itemCost };
}

async function applyOfflineLogPhiAndHarvest(db, req, plantRow, item, plantDetails, effectiveLogType, effectiveDate, rawNote, pid, baseClientUuid) {
  const farmPuc = plantRow.farm_puc_code || plantRow.puc_code || 'VN-TB';
  const treeCode = plantRow.tree_code || `#${pid}`;
  let generatedBatchCode = null;
  let isPhiViolation = false;

  if (effectiveLogType === 'Phun thuốc') {
    const phiDays = parseInt(item.phi_days || plantDetails.phi_days, 10) || 0;
    const pesticideName = plantDetails.name || plantDetails.pesticide_name || rawNote || 'Thuốc BVTV';
    if (phiDays > 0) {
      plantDetails.phi_days = phiDays;
      const sprayDateObj = new Date(effectiveDate);
      if (!isNaN(sprayDateObj.getTime())) {
        sprayDateObj.setDate(sprayDateObj.getDate() + phiDays);
        const phiUntilDateStr = sprayDateObj.toISOString().slice(0, 10);
        plantDetails.phi_until_date = phiUntilDateStr;
        await db.query(
          `UPDATE plants
           SET phi_until_date = $1, phi_status = 'quarantine', last_pesticide_date = $2, last_pesticide_name = $3, updated_at = NOW()
           WHERE id = $4`,
          [phiUntilDateStr, effectiveDate, pesticideName, pid]
        );
      }
    }
  }

  if (effectiveLogType === 'Thu hoạch') {
    const dateClean = effectiveDate.replace(/-/g, '');
    const codeClean = String(treeCode || 'TB').replace(/[^a-zA-Z0-9]/g, '');
    generatedBatchCode = `${farmPuc}-${dateClean}-${codeClean}`;
    plantDetails.batch_code = generatedBatchCode;
    plantDetails.puc_code = farmPuc;

    if (plantRow.phi_until_date) {
      const harvestTime = new Date(effectiveDate).getTime();
      const phiUntilTime = new Date(plantRow.phi_until_date).getTime();
      if (!isNaN(harvestTime) && !isNaN(phiUntilTime) && harvestTime <= phiUntilTime) {
        const adminOverride = req.user.role === 'admin' && (
          req.body.force_phi_override === true ||
          item.force_phi_override === true ||
          plantDetails.force_phi_override === true
        );
        if (!adminOverride) {
          return {
            rejected: {
              client_uuid: baseClientUuid,
              plant_id: pid,
              code: 'PHI_VIOLATION_BLOCKED',
              error: `CHẶN THU HOẠCH (VIETGAP / GLOBALG.A.P. PHI GATE): Cây ${treeCode} đang trong thời gian cách ly thuốc BVTV đến hết ngày ${plantRow.phi_until_date}.`
            }
          };
        }
        isPhiViolation = true;
        plantDetails.is_phi_violation = true;
        plantDetails.phi_override_by_admin = req.user.id;
      }
    }
  }

  return { farmPuc, treeCode, generatedBatchCode, isPhiViolation };
}

module.exports = {
  resolveOfflineLogSupply,
  applyOfflineLogPhiAndHarvest
};
