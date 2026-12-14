const {
  pool, logAuditAction, sealPlantLogHashChain,
  normalizeCareLogType, enrichFruitAuditAndHarvestDetails
} = require('../../routes/plants/helpers');
const { resolveRealtimeOperatorName } = require('./batch-care-logs-prep.service');

async function updateCareLog(req, res) {
  try {
    if (req.user.role !== 'admin' && req.user.sub_role === 'auditor_readonly') {
      return res.status(403).json({
        error: 'Tài khoản Chỉ đọc (Auditor) không được phép chỉnh sửa nhật ký canh tác.',
        code: 'READONLY_ROLE_FORBIDDEN'
      });
    }
    const { plantId, logId } = req.params;
    const { log_date, log_type, note, details, media_urls, operator_name } = req.body;

    const plant = await pool.query(
      `SELECT p.id, p.farm_id, p.assigned_to_user_id, f.user_id
       FROM plants p
       LEFT JOIN farms f ON f.id = p.farm_id
       WHERE p.id = $1`, [plantId]
    );
    if (plant.rows.length === 0) {
      return res.status(404).json({ error: 'Cây trồng không tồn tại.' });
    }

    const pRow = plant.rows[0];
    const isOwner = Number(pRow.user_id) === Number(req.user.id);
    const isSubMember = (req.user.farm_id && pRow.farm_id && Number(req.user.farm_id) === Number(pRow.farm_id))
      || (req.user.parent_user_id && Number(pRow.user_id) === Number(req.user.parent_user_id))
      || (pRow.assigned_to_user_id && Number(pRow.assigned_to_user_id) === Number(req.user.id));
    if (req.user.role !== 'admin' && !isOwner && !isSubMember) {
      return res.status(403).json({ error: 'Bạn không có quyền chỉnh sửa nhật ký của cây trồng này.' });
    }

    const logRes = await pool.query('SELECT * FROM plant_logs WHERE id=$1 AND plant_id=$2', [logId, plantId]);
    if (logRes.rows.length === 0) {
      return res.status(404).json({ error: 'Nhật ký không tồn tại.' });
    }

    const currentLog = logRes.rows[0];
    if ((currentLog.is_locked === true || currentLog.record_hash) && req.user.role !== 'admin') {
      const createdAtMs = new Date(currentLog.created_at || currentLog.log_date).getTime();
      if (!isNaN(createdAtMs) && (Date.now() - createdAtMs) > (15 * 60 * 1000)) {
        return res.status(409).json({
          error: 'Nhật ký đã được niêm phong chuỗi băm SHA-256 quá 15 phút (chuẩn ISO 22005 / GlobalG.A.P.), không thể chỉnh sửa.',
          code: 'LOG_SEALED_IMMUTABLE'
        });
      }
    }
    const resolvedOperatorName = resolveRealtimeOperatorName(req.user, operator_name || currentLog.operator_name);
    const nowIso = new Date().toISOString();

    const historyItem = {
      edited_at: nowIso,
      edited_by: req.user.id,
      edited_by_name: resolvedOperatorName,
      previous_version: {
        log_date: currentLog.log_date,
        log_type: currentLog.log_type,
        note: currentLog.note,
        details: currentLog.details,
        media_urls: currentLog.media_urls
      }
    };

    const editHistory = [...(currentLog.edit_history || []), historyItem];

    const parsedPutDetails = details ? { ...(typeof details === 'string' ? JSON.parse(details || '{}') : details) } : { ...(currentLog.details || {}) };
    parsedPutDetails.performed_at = nowIso;
    parsedPutDetails.last_updated_at = nowIso;
    parsedPutDetails.last_updated_by_id = req.user.id;
    parsedPutDetails.last_updated_by_name = resolvedOperatorName;
    const targetLogType = normalizeCareLogType(log_type || currentLog.log_type, parsedPutDetails);
    await enrichFruitAuditAndHarvestDetails(pool, {
      plantId: parseInt(plantId, 10),
      logDate: log_date || currentLog.log_date,
      logType: targetLogType,
      details: parsedPutDetails,
      excludeLogId: logId
    });

    const updated = await pool.query(
      `UPDATE plant_logs
       SET log_date = $1, log_type = $2, note = $3, details = $4, media_urls = $5, edit_history = $6, operator_name = $7, updated_at = NOW()
       WHERE id = $8 AND plant_id = $9 RETURNING *`,
      [
        log_date || currentLog.log_date,
        targetLogType,
        note !== undefined ? note : currentLog.note,
        JSON.stringify(parsedPutDetails),
        JSON.stringify(media_urls || currentLog.media_urls || []),
        JSON.stringify(editHistory),
        resolvedOperatorName,
        logId,
        plantId
      ]
    );

    if (updated.rows[0]) {
      await sealPlantLogHashChain(pool, updated.rows[0]);
    }

    await pool.query(
      `INSERT INTO user_activities (user_id, activity_type, description)
       VALUES ($1, 'Sửa nhật ký', $2)`,
      [req.user.id, `Chỉnh sửa nhật ký [${targetLogType}] cho cây #${plantId} (ID nhật ký: ${logId})`]
    );

    logAuditAction(
      req.user.id,
      req.user.full_name || req.user.email,
      'UPDATE',
      'Nhật ký canh tác',
      logId,
      `Chỉnh sửa nhật ký "${log_type || currentLog.log_type}" cho cây #${plantId}`,
      currentLog,
      updated.rows[0]
    );

    const broadcast = req.app.get('broadcast');
    if (broadcast) {
      broadcast('plants_updated', { message: `Care log edited on plant #${plantId}` });
      broadcast('supplies_updated', { message: `Care log edited on plant #${plantId}` });
    }

    try {
      const { notifyFarmEvent } = require('../../services/notificationDispatcher');
      if (pRow.farm_id) {
        notifyFarmEvent(pRow.farm_id, {
          eventCode: 'CARE_LOG_UPDATED',
          severity: 'warning',
          title: `Chỉnh sửa nhật ký canh tác #${logId}`,
          message: `${resolvedOperatorName} vừa sửa nhật ký [${targetLogType}] của cây #${plantId}.`,
          entityType: 'plant_log',
          entityId: parseInt(logId, 10),
          actorUserId: req.user.id,
          sendEmail: false
        }).catch(() => {});
      }
    } catch (_) {}

    res.json(updated.rows[0]);
  } catch (err) {
    console.error('Error updating log:', err);
    res.status(500).json({ error: 'Lỗi server: ' + err.message });
  }
}

module.exports = { updateCareLog };
