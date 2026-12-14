async function handleBatchPlantRules(db, req, p, treeCode, farmPuc, effectiveDate, effectiveLogType, note, customPhiDays, plantDetails) {
  let generatedBatchCode = null;
  let isPhiViolation = false;

  if (effectiveLogType === 'Phun thuốc') {
    const phiDays = parseInt(customPhiDays || plantDetails.phi_days, 10) || 0;
    const pesticideName = plantDetails.name || plantDetails.pesticide_name || note || 'Thuốc BVTV';
    if (phiDays > 0) {
      plantDetails.phi_days = phiDays;
      const sprayDateObj = new Date(effectiveDate);
      sprayDateObj.setDate(sprayDateObj.getDate() + phiDays);
      const phiUntilDateStr = sprayDateObj.toISOString().slice(0, 10);
      plantDetails.phi_until_date = phiUntilDateStr;
      await db.query(
        `UPDATE plants
         SET phi_until_date = $1, phi_status = 'quarantine', last_pesticide_date = $2, last_pesticide_name = $3, updated_at = NOW()
         WHERE id = $4`,
        [phiUntilDateStr, effectiveDate, pesticideName, p.id]
      );
    }
  }

  if (effectiveLogType === 'Thu hoạch') {
    const dateClean = effectiveDate.replace(/-/g, '');
    const codeClean = String(treeCode || 'TB').replace(/[^a-zA-Z0-9]/g, '');
    generatedBatchCode = `${farmPuc}-${dateClean}-${codeClean}`;
    plantDetails.batch_code = generatedBatchCode;
    plantDetails.puc_code = farmPuc;

    if (p.phi_until_date) {
      const harvestTime = new Date(effectiveDate).getTime();
      const phiUntilTime = new Date(p.phi_until_date).getTime();
      if (harvestTime <= phiUntilTime) {
        const adminOverride = req.user.role === 'admin' && (
          req.body.force_phi_override === true ||
          plantDetails.force_phi_override === true
        );
        if (!adminOverride) {
          return {
            blocked: {
              error: `CHẶN THU HOẠCH (VIETGAP / GLOBALG.A.P. PHI GATE): Cây ${treeCode} đang trong thời gian cách ly thuốc BVTV đến hết ngày ${p.phi_until_date}.`,
              code: 'PHI_VIOLATION_BLOCKED',
              plant_id: p.id,
              tree_code: treeCode,
              phi_until_date: p.phi_until_date
            }
          };
        }
        isPhiViolation = true;
        plantDetails.is_phi_violation = true;
        plantDetails.phi_override_by_admin = req.user.id;
        plantDetails.phi_violation_warning = `CẢNH BÁO VI PHẠM VIETGAP: Thu hoạch sớm trong thời gian cách ly thuốc BVTV (Hết hạn cách ly: ${p.phi_until_date})`;
      }
    }
  }

  return { generatedBatchCode, isPhiViolation };
}

module.exports = { handleBatchPlantRules };
