const {
  pool, invalidateAndBroadcast, sealPlantLogHashChain,
  normalizeCareLogType, enrichFruitAuditAndHarvestDetails
} = require('../../routes/plants/helpers');
const {
  resolveRealtimeOperatorName,
  isResolvedSupplyExpired,
  fetchAuthorizedBatchPlants,
  resolveBatchSupply
} = require('./batch-care-logs-prep.service');
const { handleBatchPlantRules } = require('./batch-care-logs-rules.service');

async function createBatchCareLogs(req, res) {
  if (req.user.role !== 'admin' && req.user.sub_role === 'auditor_readonly') {
    return res.status(403).json({
      error: 'Tài khoản Chỉ đọc (Auditor) không được phép ghi nhật ký canh tác.',
      code: 'READONLY_ROLE_FORBIDDEN'
    });
  }

  const rawIds = Array.isArray(req.body?.plant_ids) ? req.body.plant_ids : [];
  const plantIds = [...new Set(rawIds.map(id => parseInt(id, 10)).filter(n => !isNaN(n) && n > 0))];
  if (plantIds.length === 0) {
    return res.status(400).json({ error: 'Danh sách cây trồng không hợp lệ.', code: 'INVALID_PLANT_IDS' });
  }

  const { log_date, log_type, note, media_urls, details, operator_name, equipment_used, phi_days: customPhiDays } = req.body || {};
  let client = null;
  let db = pool;
  let usingTxn = false;

  try {
    if (typeof pool.connect === 'function') {
      client = await pool.connect();
      if (client && typeof client.query === 'function') {
        db = client;
        await client.query('BEGIN');
        usingTxn = true;
      }
    }

    const plantsRes = await fetchAuthorizedBatchPlants(db, req.user, plantIds);
    if (!plantsRes.ok) {
      if (usingTxn) await client.query('ROLLBACK');
      return res.status(plantsRes.status).json({ error: plantsRes.error, code: plantsRes.code });
    }

    const orderedPlants = plantsRes.orderedPlants;
    const primaryPlant = orderedPlants[0];
    const effectiveDate = log_date || new Date().toISOString().slice(0, 10);
    const baseDetails = typeof details === 'string' ? JSON.parse(details || '{}') : { ...(details || {}) };
    const effectiveLogType = normalizeCareLogType(log_type || 'Nhật ký chăm sóc', baseDetails);
    const resolvedOperatorName = resolveRealtimeOperatorName(req.user, operator_name);
    const nowIso = new Date().toISOString();

    const { resolvedSupply, resolvedUsageQty, resolvedUnitPrice, perTreeCost } = await resolveBatchSupply(
      db, req.user, primaryPlant, effectiveLogType, baseDetails
    );

    if (resolvedSupply && isResolvedSupplyExpired(resolvedSupply)) {
      if (usingTxn && client) await client.query('ROLLBACK').catch(() => {});
      return res.status(400).json({
        error: `Vật tư "${resolvedSupply.name}" đã hết hạn sử dụng (${resolvedSupply.expiry_date}). Không thể xuất dùng theo chuẩn VietGAP / GlobalG.A.P.`,
        code: 'SUPPLY_EXPIRED',
        supply_id: resolvedSupply.id,
        expiry_date: resolvedSupply.expiry_date
      });
    }

    const insertedLogs = [];
    const totalCount = orderedPlants.length;

    for (let i = 0; i < totalCount; i++) {
      const p = orderedPlants[i];
      const farmPuc = p.farm_puc_code || 'VN-TB';
      const treeCode = p.tree_code || `#${p.id}`;
      const plantDetails = {
        ...baseDetails,
        performed_at: baseDetails.performed_at || nowIso,
        performed_by_user_id: req.user.id,
        performed_by_name: resolvedOperatorName,
        performed_by_sub_role: req.user.sub_role || 'farm_owner'
      };

      if (effectiveLogType === 'Nhân công' && totalCount > 1 && Number(plantDetails.batch_total_cost) > 0) {
        const baseTreeCost = Math.floor(Number(plantDetails.batch_total_cost) / totalCount);
        plantDetails.total_cost = (i === totalCount - 1)
          ? (Number(plantDetails.batch_total_cost) - baseTreeCost * (totalCount - 1))
          : baseTreeCost;
      }

      await enrichFruitAuditAndHarvestDetails(db, { plantId: p.id, logDate: effectiveDate, logType: effectiveLogType, details: plantDetails });

      const ruleRes = await handleBatchPlantRules(db, req, p, treeCode, farmPuc, effectiveDate, effectiveLogType, note, customPhiDays, plantDetails);
      if (ruleRes.blocked) {
        if (usingTxn && client) await client.query('ROLLBACK').catch(() => {});
        return res.status(409).json(ruleRes.blocked);
      }

      const insRes = await db.query(
        `INSERT INTO plant_logs (plant_id, log_date, log_type, note, media_urls, details, created_by, batch_code, puc_code, operator_name, equipment_used, is_phi_violation)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
        [p.id, effectiveDate, effectiveLogType, note || '', JSON.stringify(media_urls || []), JSON.stringify(plantDetails), req.user.id, ruleRes.generatedBatchCode, farmPuc, resolvedOperatorName, equipment_used || null, ruleRes.isPhiViolation]
      );
      const inserted = insRes.rows[0];
      await sealPlantLogHashChain(db, inserted);
      insertedLogs.push(inserted);

      if (resolvedSupply && resolvedUsageQty > 0) {
        const usageCost = parseFloat(plantDetails.total_cost) || perTreeCost || 0;
        await db.query(
          `INSERT INTO supply_usages (user_id, supply_id, farm_id, plant_id, usage_date, quantity, unit_price, total_cost, note) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [req.user.id, resolvedSupply.id, p.farm_id || null, p.id, effectiveDate, resolvedUsageQty, resolvedUnitPrice, usageCost, `Nhật ký [${effectiveLogType}] cho cây ${treeCode} bởi ${resolvedOperatorName}`]
        );
      }
    }

    if (resolvedSupply && resolvedUsageQty > 0 && resolvedSupply.category !== 'Tiền nước' && resolvedSupply.category !== 'Nhân công' && resolvedSupply.stock_quantity > 0) {
      await db.query('UPDATE supplies SET stock_quantity = GREATEST(0, stock_quantity - $1), updated_at = NOW() WHERE id = $2', [resolvedUsageQty * totalCount, resolvedSupply.id]);
    }

    if (effectiveLogType === 'Bệnh cây') {
      await db.query(`UPDATE plants SET health_status = 'Bệnh', updated_at = NOW() WHERE id = ANY($1::int[])`, [plantIds]);
    } else {
      await db.query(`UPDATE plants SET updated_at = NOW() WHERE id = ANY($1::int[])`, [plantIds]);
    }

    if (usingTxn) await client.query('COMMIT');

    await invalidateAndBroadcast('plants_updated', {
      plant_ids: plantIds,
      farm_id: primaryPlant.farm_id,
      operator_name: resolvedOperatorName,
      performed_at: nowIso,
      action: 'batch_care_log'
    }, ['plants_', 'supplies_']);

    res.status(201).json({ success: true, count: insertedLogs.length, operator_name: resolvedOperatorName, performed_at: nowIso, logs: insertedLogs });
  } catch (err) {
    if (usingTxn && client) await client.query('ROLLBACK').catch(() => {});
    console.error('Error in POST /batch-care-logs:', err);
    res.status(500).json({ error: 'Lỗi server khi ghi nhật ký hàng loạt.' });
  } finally {
    if (client && typeof client.release === 'function') client.release();
  }
}

module.exports = { createBatchCareLogs };
