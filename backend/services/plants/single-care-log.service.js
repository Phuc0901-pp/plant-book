const {
  pool, sealPlantLogHashChain, normalizeCareLogType, enrichFruitAuditAndHarvestDetails
} = require('../../routes/plants/helpers');
const { resolveRealtimeOperatorName, isResolvedSupplyExpired } = require('./batch-care-logs-prep.service');
const {
  loadTargetPlantContext,
  applySingleLogPhiAndHarvest
} = require('./single-care-log-prep.service');
const { resolveSingleLogSupply } = require('./single-care-log-supply.service');

async function createSingleCareLog(req, res) {
  try {
    if (req.user.role !== 'admin' && req.user.sub_role === 'auditor_readonly') {
      return res.status(403).json({
        error: 'Tài khoản Chỉ đọc (Auditor) không được phép ghi nhật ký canh tác.',
        code: 'READONLY_ROLE_FORBIDDEN'
      });
    }
    const { log_date, log_type, note, media_urls, details, operator_name, equipment_used, phi_days: customPhiDays } = req.body;

    const loaded = await loadTargetPlantContext(req);
    if (!loaded.ok) return res.status(loaded.status).json({ error: loaded.error });
    const ctx = loaded.ctx;

    const effectiveDate = log_date || new Date().toISOString().slice(0, 10);
    const parsedDetails = typeof details === 'string' ? JSON.parse(details || '{}') : (details || {});
    const effectiveLogType = normalizeCareLogType(log_type || 'Nhật ký chăm sóc', parsedDetails);

    await enrichFruitAuditAndHarvestDetails(pool, {
      plantId: ctx.targetPlantId,
      logDate: effectiveDate,
      logType: effectiveLogType,
      details: parsedDetails
    });

    const phiRes = await applySingleLogPhiAndHarvest(req, ctx, effectiveDate, effectiveLogType, note, customPhiDays, parsedDetails);
    if (!phiRes.ok) return res.status(phiRes.status).json(phiRes.body);

    const { resolvedSupply, resolvedUsageQty, resolvedUnitPrice, resolvedTotCost } = await resolveSingleLogSupply(
      req, ctx, effectiveLogType, parsedDetails
    );

    if (resolvedSupply && isResolvedSupplyExpired(resolvedSupply)) {
      return res.status(400).json({
        error: `Vật tư "${resolvedSupply.name}" đã hết hạn sử dụng (${resolvedSupply.expiry_date}). Không thể xuất dùng theo chuẩn VietGAP / GlobalG.A.P.`,
        code: 'SUPPLY_EXPIRED',
        supply_id: resolvedSupply.id,
        expiry_date: resolvedSupply.expiry_date
      });
    }

    const resolvedOperatorName = resolveRealtimeOperatorName(req.user, operator_name);
    const nowIso = new Date().toISOString();
    parsedDetails.performed_at = parsedDetails.performed_at || nowIso;
    parsedDetails.performed_by_user_id = req.user.id;
    parsedDetails.performed_by_name = resolvedOperatorName;
    parsedDetails.performed_by_sub_role = req.user.sub_role || 'farm_owner';

    const result = await pool.query(
      `INSERT INTO plant_logs (
        plant_id, log_date, log_type, note, media_urls, details, created_by,
        batch_code, puc_code, operator_name, equipment_used, is_phi_violation
       )
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
      [
        ctx.targetPlantId, effectiveDate, effectiveLogType, note,
        JSON.stringify(media_urls || []), JSON.stringify(parsedDetails), req.user.id,
        phiRes.generatedBatchCode, ctx.farmPuc, resolvedOperatorName,
        equipment_used || null, phiRes.isPhiViolation
      ]
    );
    await sealPlantLogHashChain(pool, result.rows[0]);

    if (resolvedSupply && resolvedUsageQty > 0) {
      try {
        const rawAmount = parseFloat(parsedDetails.quantity || parsedDetails.volume || parsedDetails.amount || 0);
        const rawUnit = (parsedDetails.unit || '').toLowerCase().trim();
        await pool.query(
          `INSERT INTO supply_usages (user_id, supply_id, farm_id, plant_id, usage_date, quantity, unit_price, total_cost, note)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [req.user.id, resolvedSupply.id, ctx.farmId || null, ctx.targetPlantId || null, effectiveDate, resolvedUsageQty, resolvedUnitPrice, resolvedTotCost, `Tự động từ nhật ký [${effectiveLogType}] (${rawAmount} ${rawUnit || resolvedSupply.unit}${ctx.targetPlantId ? ' cho cây ' + ctx.treeCode : ' toàn vườn'})`]
        );

        if (resolvedSupply.category !== 'Tiền nước' && resolvedSupply.category !== 'Nhân công' && resolvedSupply.stock_quantity > 0) {
          await pool.query('UPDATE supplies SET stock_quantity = GREATEST(0, stock_quantity - $1), updated_at = NOW() WHERE id = $2', [resolvedUsageQty, resolvedSupply.id]);
        }
      } catch (usageInsertErr) {
        console.warn('Lỗi ghi nhận supply_usages:', usageInsertErr.message);
      }
    }

    if (effectiveLogType === 'Bệnh cây' && ctx.targetPlantId) {
      await pool.query(`UPDATE plants SET health_status = 'Bệnh', updated_at = NOW() WHERE id = $1`, [ctx.targetPlantId]);
    }

    await pool.query(
      `INSERT INTO user_activities (user_id, activity_type, description)
       VALUES ($1, 'Ghi nhật ký', $2)`,
      [req.user.id, `Ghi nhận nhật ký [${log_type}] cho ${ctx.targetPlantId ? 'cây ' + ctx.treeCode : 'Toàn vườn'}${phiRes.generatedBatchCode ? ' (Lô: ' + phiRes.generatedBatchCode + ')' : ''}`]
    );

    const broadcast = req.app.get('broadcast');
    if (broadcast) {
      broadcast('new_care_log', { log: result.rows[0], plant_type: ctx.plantType, plant_variety: ctx.plantVariety, creator_name: req.user.name });
      broadcast('supplies_updated', { userId: req.user.id, log: result.rows[0] });
      broadcast('plants_updated');
    }

    try {
      const { notifyFarmEvent } = require('../../services/notificationDispatcher');
      const isDisease = effectiveLogType === 'Bệnh cây';
      const farmIdForNotif = ctx.existingPlant ? ctx.existingPlant.farm_id : (req.body.farm_id ? parseInt(req.body.farm_id, 10) : null);
      if (farmIdForNotif) {
        notifyFarmEvent(farmIdForNotif, {
          eventCode: isDisease ? 'PLANT_DISEASE_DETECTED' : 'CARE_LOG_CREATED',
          severity: isDisease ? 'danger' : 'info',
          title: isDisease ? `Cảnh báo bệnh cây #${ctx.treeCode || ctx.targetPlantId}` : `Cập nhật nhật ký [${effectiveLogType}]`,
          message: `${req.user.full_name || req.user.name || req.user.email} vừa ghi [${effectiveLogType}] cho ${ctx.targetPlantId ? 'cây #' + (ctx.treeCode || ctx.targetPlantId) : 'toàn vườn'}.`,
          farmId: farmIdForNotif,
          entityType: 'plant_log',
          entityId: result.rows[0]?.id || null,
          actorUserId: req.user.id,
          batchKey: isDisease ? null : `care_log:${farmIdForNotif}:${req.user.id}:${effectiveLogType}`,
          batchMessage: isDisease ? null : (cnt => `${req.user.full_name || req.user.name || req.user.email} vừa ghi ${cnt} nhật ký [${effectiveLogType}].`),
          metadata: { tree_code: ctx.treeCode, log_type: effectiveLogType },
          sendEmail: isDisease
        }).catch(() => {});
      }
    } catch (_) {}

    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('Error inserting log:', err);
    res.status(500).json({ error: 'Lỗi server: ' + err.message });
  }
}

module.exports = { createSingleCareLog };
