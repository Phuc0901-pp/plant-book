const { convertLogAmountToBaseSupplyQty } = require('../../routes/plants/helpers');

function resolveRealtimeOperatorName(reqUser, bodyOperatorName) {
  const accountName = String((reqUser && (reqUser.full_name || reqUser.name || reqUser.email)) || '').trim();
  const provided = String(bodyOperatorName || '').trim();
  const isSubAccount = Boolean(reqUser && (reqUser.parent_user_id || ['manager', 'care_worker'].includes(reqUser.sub_role)));
  if (isSubAccount && accountName) {
    return accountName;
  }
  return provided || accountName || 'Kỹ thuật viên';
}

function isResolvedSupplyExpired(sup) {
  if (!sup || !sup.expiry_date) return false;
  const expStr = sup.expiry_date instanceof Date
    ? sup.expiry_date.toISOString().slice(0, 10)
    : String(sup.expiry_date).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(expStr)) return false;
  return expStr < new Date().toISOString().slice(0, 10);
}

async function fetchAuthorizedBatchPlants(db, reqUser, plantIds) {
  const plantsRes = await db.query(
    `SELECT p.*, f.user_id as farm_owner_id, f.puc_code as farm_puc_code
     FROM plants p
     LEFT JOIN farms f ON f.id = p.farm_id
     WHERE p.id = ANY($1::int[]) AND (p.deleted_at IS NULL)`,
    [plantIds]
  );

  if (plantsRes.rows.length !== plantIds.length) {
    return { ok: false, status: 404, error: 'Một hoặc nhiều cây trồng không tồn tại.', code: 'PLANT_NOT_FOUND' };
  }

  const plantById = new Map();
  for (const p of plantsRes.rows) {
    const isOwner = Number(p.farm_owner_id) === Number(reqUser.id);
    const isSameFarm = reqUser.farm_id && p.farm_id && Number(reqUser.farm_id) === Number(p.farm_id);
    const isParentFarm = reqUser.parent_user_id && Number(p.farm_owner_id) === Number(reqUser.parent_user_id);
    const isDirectlyAssigned = p.assigned_to_user_id && Number(p.assigned_to_user_id) === Number(reqUser.id);
    if (reqUser.role !== 'admin' && !isOwner && !isSameFarm && !isParentFarm && !isDirectlyAssigned) {
      return {
        ok: false,
        status: 403,
        error: 'Bạn không có quyền ghi nhật ký cho một số cây thuộc trang trại khác.',
        code: 'FARM_ACCESS_DENIED'
      };
    }
    plantById.set(Number(p.id), p);
  }

  return { ok: true, orderedPlants: plantIds.map(id => plantById.get(id)).filter(Boolean) };
}

async function resolveBatchSupply(db, reqUser, primaryPlant, effectiveLogType, baseDetails) {
  let resolvedSupply = null;
  let resolvedUsageQty = 0;
  let resolvedUnitPrice = 0;
  let perTreeCost = parseFloat(baseDetails.total_cost) || 0;

  if (effectiveLogType === 'Thu hoạch' || effectiveLogType === 'Kiểm toán quả') {
    return { resolvedSupply, resolvedUsageQty, resolvedUnitPrice, perTreeCost };
  }

  try {
    let resolvedSupplyId = baseDetails.supply_id || null;
    const rawAmount = parseFloat(baseDetails.quantity || baseDetails.volume || baseDetails.amount || 0);
    const rawUnit = (baseDetails.unit || '').toLowerCase().trim();
    const supplyName = baseDetails.supply_name || baseDetails.material_name || baseDetails.fertilizer_name || baseDetails.pesticide_name || null;
    const farmOwnerId = primaryPlant.farm_owner_id || reqUser.parent_user_id || reqUser.id;

    if (!resolvedSupplyId && supplyName) {
      const foundSup = await db.query(
        `SELECT id, name, unit, unit_price, category, stock_quantity, farm_id, user_id, expiry_date, phi_days, active_ingredient
         FROM supplies
         WHERE (user_id = $1 OR user_id = $2 OR ($3::int IS NOT NULL AND farm_id = $3))
           AND (name ILIKE $4 OR $4 ILIKE '%' || name || '%')
         LIMIT 1`,
        [reqUser.id, farmOwnerId, primaryPlant.farm_id || null, supplyName]
      );
      if (foundSup.rows.length > 0) {
        resolvedSupply = foundSup.rows[0];
        resolvedSupplyId = resolvedSupply.id;
      }
    } else if (resolvedSupplyId) {
      const foundSup = await db.query(
        `SELECT id, name, unit, unit_price, category, stock_quantity, farm_id, user_id, expiry_date, phi_days, active_ingredient
         FROM supplies
         WHERE id = $1
           AND ($2 = 'admin' OR user_id = $3 OR user_id = $4 OR ($5::int IS NOT NULL AND farm_id = $5))
         LIMIT 1`,
        [resolvedSupplyId, reqUser.role, reqUser.id, farmOwnerId, primaryPlant.farm_id || null]
      );
      if (foundSup.rows.length > 0) {
        resolvedSupply = foundSup.rows[0];
      }
    }

    if (resolvedSupply) {
      if (!baseDetails.active_ingredient && resolvedSupply.active_ingredient) {
        baseDetails.active_ingredient = resolvedSupply.active_ingredient;
      }
      if (effectiveLogType === 'Phun thuốc' && !baseDetails.phi_days && Number(resolvedSupply.phi_days) > 0) {
        baseDetails.phi_days = Number(resolvedSupply.phi_days);
      }
    }

    if (resolvedSupply && (rawAmount > 0 || (effectiveLogType === 'Nhân công' && perTreeCost > 0))) {
      if (effectiveLogType === 'Nhân công') {
        resolvedUsageQty = parseFloat(baseDetails.quantity || baseDetails.worker_count || rawAmount || 1) || 1;
        resolvedUnitPrice = parseFloat(baseDetails.cost_per_worker || baseDetails.unit_price || resolvedSupply.unit_price) || 0;
        perTreeCost = perTreeCost > 0 ? perTreeCost : (resolvedUsageQty * resolvedUnitPrice);
      } else {
        const supUnit = (resolvedSupply.unit || 'kg').toLowerCase().trim();
        resolvedUsageQty = convertLogAmountToBaseSupplyQty(rawAmount, rawUnit, supUnit, effectiveLogType);
        resolvedUnitPrice = parseFloat(resolvedSupply.unit_price) || 0;
        perTreeCost = perTreeCost > 0 ? perTreeCost : (resolvedUsageQty * resolvedUnitPrice);
      }
      baseDetails.supply_id = resolvedSupply.id;
      baseDetails.supply_name = baseDetails.supply_name || resolvedSupply.name;
      baseDetails.material_name = baseDetails.material_name || resolvedSupply.name;
      baseDetails.unit_price = resolvedUnitPrice;
      baseDetails.total_cost = perTreeCost;
      baseDetails.usage_quantity = resolvedUsageQty;
    }
  } catch (supErr) {
    console.warn('Batch supply resolution warning:', supErr.message);
  }

  return { resolvedSupply, resolvedUsageQty, resolvedUnitPrice, perTreeCost };
}

module.exports = {
  resolveRealtimeOperatorName,
  isResolvedSupplyExpired,
  fetchAuthorizedBatchPlants,
  resolveBatchSupply
};
