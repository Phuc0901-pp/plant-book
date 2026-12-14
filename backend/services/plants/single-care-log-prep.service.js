const { pool } = require('../../routes/plants/helpers');

async function loadTargetPlantContext(req) {
  const plantIdRaw = req.params.id;
  const ctx = {
    targetPlantId: null,
    plantType: 'Toàn vườn',
    plantVariety: '',
    farmId: null,
    farmPuc: 'VN-TB',
    treeCode: '',
    existingPlant: null
  };

  if (plantIdRaw && plantIdRaw !== '0') {
    const plant = await pool.query(
      `SELECT p.*, f.user_id as farm_owner_id, f.puc_code as farm_puc_code
       FROM plants p
       LEFT JOIN farms f ON f.id = p.farm_id
       WHERE p.id=$1`, [plantIdRaw]
    );
    if (plant.rows.length === 0) return { ok: false, status: 404, error: 'Không tìm thấy cây.' };

    const row = plant.rows[0];
    const isAssignedFarmer = req.user.farm_id && row.farm_id && Number(req.user.farm_id) === Number(row.farm_id);
    const isParentFarm = req.user.parent_user_id && Number(row.farm_owner_id) === Number(req.user.parent_user_id);
    const isDirectlyAssigned = row.assigned_to_user_id && Number(row.assigned_to_user_id) === Number(req.user.id);
    if (req.user.role !== 'admin' && Number(row.farm_owner_id) !== Number(req.user.id) && !isAssignedFarmer && !isParentFarm && !isDirectlyAssigned) {
      return { ok: false, status: 403, error: 'Bạn không có quyền ghi nhật ký cho cây này.' };
    }
    ctx.existingPlant = row;
    ctx.targetPlantId = row.id;
    ctx.plantType = row.plant_type;
    ctx.plantVariety = row.plant_variety;
    ctx.farmId = row.farm_id;
    ctx.farmPuc = row.farm_puc_code || 'VN-TB';
    ctx.treeCode = row.tree_code || `#${row.id}`;
  }
  return { ok: true, ctx };
}

async function applySingleLogPhiAndHarvest(req, ctx, effectiveDate, effectiveLogType, note, customPhiDays, parsedDetails) {
  let generatedBatchCode = null;
  let isPhiViolation = false;

  if (effectiveLogType === 'Phun thuốc' && ctx.targetPlantId) {
    let phiDays = parseInt(customPhiDays || parsedDetails.phi_days) || 0;
    const pesticideName = parsedDetails.name || parsedDetails.pesticide_name || note || 'Thuốc BVTV';

    if (phiDays <= 0 && pesticideName) {
      const supplyLookup = await pool.query(
        `SELECT phi_days, active_ingredient FROM supplies WHERE category = 'Phun thuốc' AND (name ILIKE $1 OR $2 ILIKE '%' || name || '%') AND (phi_days > 0 OR active_ingredient IS NOT NULL) LIMIT 1`,
        [pesticideName.trim(), pesticideName.trim()]
      );
      if (supplyLookup.rows.length > 0) {
        if (!phiDays && supplyLookup.rows[0].phi_days > 0) phiDays = supplyLookup.rows[0].phi_days;
        if (!parsedDetails.active_ingredient && supplyLookup.rows[0].active_ingredient) parsedDetails.active_ingredient = supplyLookup.rows[0].active_ingredient;
      }
    }

    if (phiDays > 0) {
      parsedDetails.phi_days = phiDays;
      const sprayDateObj = new Date(effectiveDate);
      sprayDateObj.setDate(sprayDateObj.getDate() + phiDays);
      const phiUntilDateStr = sprayDateObj.toISOString().slice(0, 10);
      parsedDetails.phi_until_date = phiUntilDateStr;

      await pool.query(
        `UPDATE plants
         SET phi_until_date = $1, phi_status = 'quarantine', last_pesticide_date = $2, last_pesticide_name = $3, updated_at = NOW()
         WHERE id = $4`,
        [phiUntilDateStr, effectiveDate, pesticideName, ctx.targetPlantId]
      );
    }
  }

  if (effectiveLogType === 'Thu hoạch') {
    const dateClean = effectiveDate.replace(/-/g, '');
    const codeClean = (ctx.treeCode || 'TB').replace(/[^a-zA-Z0-9]/g, '');
    generatedBatchCode = `${ctx.farmPuc}-${dateClean}-${codeClean}`;
    parsedDetails.batch_code = generatedBatchCode;
    parsedDetails.puc_code = ctx.farmPuc;

    if (ctx.existingPlant && ctx.existingPlant.phi_until_date) {
      const harvestTime = new Date(effectiveDate).getTime();
      const phiUntilTime = new Date(ctx.existingPlant.phi_until_date).getTime();
      if (harvestTime <= phiUntilTime) {
        const adminOverride = req.user.role === 'admin' && (req.body.force_phi_override === true || parsedDetails.force_phi_override === true);
        if (!adminOverride) {
          try {
            const { notifyFarmEvent } = require('../../services/notificationDispatcher');
            if (ctx.existingPlant.farm_id) {
              notifyFarmEvent(ctx.existingPlant.farm_id, {
                eventCode: 'PHI_HARVEST_BLOCKED',
                severity: 'danger',
                title: `Cảnh báo vi phạm cách ly PHI cây #${ctx.treeCode || ctx.targetPlantId}`,
                message: `${req.user.full_name || req.user.email} cố thu hoạch cây #${ctx.treeCode || ctx.targetPlantId} khi đang cách ly đến ${ctx.existingPlant.phi_until_date}.`,
                entityType: 'plant',
                entityId: ctx.targetPlantId,
                actorUserId: req.user.id,
                sendEmail: false
              }).catch(() => {});
            }
          } catch (_) {}
          return {
            ok: false,
            status: 409,
            body: {
              error: `CHẶN THU HOẠCH (VIETGAP / GLOBALG.A.P. PHI GATE): Cây đang trong thời gian cách ly thuốc BVTV đến hết ngày ${ctx.existingPlant.phi_until_date}.`,
              code: 'PHI_VIOLATION_BLOCKED',
              plant_id: ctx.targetPlantId,
              phi_until_date: ctx.existingPlant.phi_until_date
            }
          };
        }
        isPhiViolation = true;
        parsedDetails.is_phi_violation = true;
        parsedDetails.phi_override_by_admin = req.user.id;
        parsedDetails.phi_violation_warning = `CẢNH BÁO VI PHẠM VIETGAP: Thu hoạch sớm trong thời gian cách ly thuốc BVTV (Hết hạn cách ly: ${ctx.existingPlant.phi_until_date})`;
      }
    }
  }

  return { ok: true, generatedBatchCode, isPhiViolation };
}

module.exports = {
  loadTargetPlantContext,
  applySingleLogPhiAndHarvest
};
