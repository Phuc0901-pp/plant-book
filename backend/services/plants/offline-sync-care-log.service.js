const {
  sealPlantLogHashChain, authorizePlantAccess, normalizeCareLogType, enrichFruitAuditAndHarvestDetails
} = require('../../routes/plants/helpers');
const { resolveRealtimeOperatorName } = require('./batch-care-logs-prep.service');
const {
  resolveOfflineLogSupply,
  applyOfflineLogPhiAndHarvest
} = require('./offline-sync-supply.service');

async function syncSingleOfflineCareLog(db, req, item, baseClientUuid, pid, rowClientUuid, nowIso) {
  const access = await authorizePlantAccess(db, req.user, pid, true);
  if (!access.ok) {
    return {
      rejected: {
        client_uuid: baseClientUuid,
        plant_id: pid,
        code: access.code || 'PLANT_ACCESS_DENIED',
        error: access.error || 'Không có quyền thao tác trên cây này.'
      }
    };
  }

  if (rowClientUuid) {
    const dupRes = await db.query(
      `SELECT id FROM plant_logs WHERE client_uuid = $1 AND (is_deleted IS NOT TRUE) LIMIT 1`,
      [rowClientUuid]
    );
    if (dupRes.rows.length > 0) {
      return { duplicate: true };
    }
  }

  const plantRes = await db.query(
    `SELECT p.*, f.user_id as farm_owner_id, f.puc_code as farm_puc_code
     FROM plants p
     LEFT JOIN farms f ON f.id = p.farm_id
     WHERE p.id = $1
     LIMIT 1`,
    [pid]
  );
  const plantRow = plantRes.rows[0] || access.plant || { id: pid };

  const rawDetails = item.details && typeof item.details === 'object' ? { ...item.details } : {};
  const rawLogType = item.log_type || item.action || 'Chăm sóc';
  const effectiveLogType = normalizeCareLogType(rawLogType, rawDetails);
  const effectiveDate = String(item.log_date || nowIso).slice(0, 10);
  const rawNote = item.note || item.description || '';
  const noteText = String(rawNote).trim()
    ? (String(rawNote).includes('(Đồng bộ ngoại tuyến)') ? String(rawNote) : `${rawNote} (Đồng bộ ngoại tuyến)`)
    : '(Đồng bộ ngoại tuyến)';
  const mediaJson = JSON.stringify(Array.isArray(item.media_urls) ? item.media_urls : []);
  const resolvedOp = resolveRealtimeOperatorName(req.user, item.operator_name);

  const plantDetails = {
    ...rawDetails,
    performed_at: rawDetails.performed_at || item.created_at_offline || nowIso,
    performed_by_user_id: req.user.id,
    performed_by_name: resolvedOp,
    performed_by_sub_role: req.user.sub_role || 'farm_owner'
  };

  const supRes = await resolveOfflineLogSupply(db, req.user, plantRow, item, plantDetails, effectiveLogType, pid, baseClientUuid);
  if (supRes.rejected) return { rejected: supRes.rejected };
  const { resolvedSupply, resolvedUsageQty, resolvedUnitPrice, itemCost } = supRes;

  try {
    await enrichFruitAuditAndHarvestDetails(db, {
      plantId: pid,
      logDate: effectiveDate,
      logType: effectiveLogType,
      details: plantDetails
    });
  } catch (_) {}

  const phiRes = await applyOfflineLogPhiAndHarvest(db, req, plantRow, item, plantDetails, effectiveLogType, effectiveDate, rawNote, pid, baseClientUuid);
  if (phiRes.rejected) return { rejected: phiRes.rejected };
  const { farmPuc, treeCode, generatedBatchCode, isPhiViolation } = phiRes;

  const insRes = await db.query(
    `INSERT INTO plant_logs (plant_id, created_by, log_date, log_type, note, media_urls, details, operator_name, equipment_used)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING *`,
    [
      pid, req.user.id, effectiveDate, effectiveLogType, noteText, mediaJson,
      JSON.stringify(plantDetails), resolvedOp, item.equipment_used || plantDetails.equipment_used || null
    ]
  );

  const inserted = insRes.rows[0];
  if (inserted && inserted.id) {
    await db.query(
      `UPDATE plant_logs
       SET client_uuid = COALESCE($1, client_uuid),
           batch_code = COALESCE($2, batch_code),
           puc_code = COALESCE($3, puc_code),
           is_phi_violation = $4,
           cost = COALESCE($5, cost)
       WHERE id = $6`,
      [rowClientUuid, generatedBatchCode, farmPuc, isPhiViolation, itemCost > 0 ? itemCost : null, inserted.id]
    );
    inserted.client_uuid = rowClientUuid;
    inserted.batch_code = generatedBatchCode || inserted.batch_code;
    inserted.puc_code = farmPuc || inserted.puc_code;
    inserted.is_phi_violation = isPhiViolation;
    await sealPlantLogHashChain(db, inserted);
  }

  if (resolvedSupply && resolvedUsageQty > 0) {
    await db.query(
      `INSERT INTO supply_usages (user_id, supply_id, farm_id, plant_id, usage_date, quantity, unit_price, total_cost, note)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        req.user.id, resolvedSupply.id, plantRow.farm_id || null, pid, effectiveDate,
        resolvedUsageQty, resolvedUnitPrice, itemCost,
        `Đồng bộ ngoại tuyến [${effectiveLogType}] cho cây ${treeCode} bởi ${resolvedOp}`
      ]
    );
    if (resolvedSupply.category !== 'Tiền nước' && resolvedSupply.category !== 'Nhân công' && resolvedSupply.stock_quantity > 0) {
      await db.query(
        `UPDATE supplies SET stock_quantity = GREATEST(0, stock_quantity - $1), updated_at = NOW() WHERE id = $2`,
        [resolvedUsageQty, resolvedSupply.id]
      );
    }
  }

  if (effectiveLogType === 'Bệnh cây') {
    await db.query(`UPDATE plants SET health_status = 'Bệnh', updated_at = NOW() WHERE id = $1`, [pid]);
  } else {
    await db.query(`UPDATE plants SET updated_at = NOW() WHERE id = $1`, [pid]);
  }

  return { synced: true };
}

module.exports = { syncSingleOfflineCareLog };
