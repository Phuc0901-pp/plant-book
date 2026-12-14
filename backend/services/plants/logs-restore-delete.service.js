const { pool, logAuditAction } = require('../../routes/plants/helpers');

function isLogAuthorized(reqUser, row) {
  return reqUser.role === 'admin'
    || Number(row.farm_owner_id) === Number(reqUser.id)
    || (reqUser.parent_user_id && Number(row.farm_owner_id) === Number(reqUser.parent_user_id))
    || Number(row.created_by) === Number(reqUser.id)
    || (reqUser.farm_id && Number(reqUser.farm_id) === Number(row.farm_id));
}

async function restoreCareLog(req, res) {
  try {
    if (req.user.role !== 'admin' && ['auditor_readonly', 'care_worker'].includes(req.user.sub_role)) {
      return res.status(403).json({ error: 'Vai trò của bạn không có quyền khôi phục nhật ký đã xóa.' });
    }
    const logId = parseInt(req.params.logId);
    const logRes = await pool.query(
      `SELECT pl.*, p.farm_id, f.user_id as farm_owner_id
       FROM plant_logs pl
       LEFT JOIN plants p ON p.id = pl.plant_id
       LEFT JOIN farms f ON f.id = p.farm_id
       WHERE pl.id = $1`,
      [logId]
    );
    if (logRes.rows.length === 0) return res.status(404).json({ error: 'Không tìm thấy nhật ký.' });
    const row = logRes.rows[0];

    if (!isLogAuthorized(req.user, row)) return res.status(403).json({ error: 'Bạn không có quyền khôi phục nhật ký này.' });

    await pool.query('UPDATE plant_logs SET is_deleted = false, deleted_at = NULL WHERE id = $1', [logId]);

    logAuditAction(
      req.user.id,
      req.user.full_name || req.user.email,
      'UPDATE',
      'Nhật ký canh tác',
      logId,
      `Khôi phục nhật ký "${row.log_type}" của cây #${row.plant_id || row.tree_code || ''}`,
      { is_deleted: true },
      { is_deleted: false }
    );

    const broadcast = req.app.get('broadcast');
    if (broadcast) {
      broadcast('plants_updated', { message: `Care log #${logId} restored` });
    }

    res.json({ success: true, message: 'Đã khôi phục nhật ký thành công.' });
  } catch (err) {
    console.error('Restore log error:', err);
    res.status(500).json({ error: 'Lỗi server khi khôi phục nhật ký: ' + err.message });
  }
}

async function deleteCareLog(req, res) {
  try {
    if (req.user.role !== 'admin' && req.user.sub_role === 'auditor_readonly') {
      return res.status(403).json({ error: 'Tài khoản Chỉ đọc (Auditor) không được phép xóa nhật ký canh tác.' });
    }
    const logId = parseInt(req.params.logId);
    const plantId = req.params.plantId ? parseInt(req.params.plantId) : null;

    let queryStr = `
      SELECT pl.*, p.farm_id, f.user_id as farm_owner_id, p.tree_code
      FROM plant_logs pl
      LEFT JOIN plants p ON p.id = pl.plant_id
      LEFT JOIN farms f ON f.id = p.farm_id
      WHERE pl.id = $1
    `;
    const qParams = [logId];
    if (plantId) {
      queryStr += ` AND pl.plant_id = $2`;
      qParams.push(plantId);
    }

    const currentLog = await pool.query(queryStr, qParams);
    if (currentLog.rows.length === 0) {
      return res.status(404).json({ error: 'Không tìm thấy bản ghi nhật ký cần xóa.' });
    }
    const logRow = currentLog.rows[0];

    if (!isLogAuthorized(req.user, logRow)) {
      return res.status(403).json({ error: 'Bạn không có quyền xóa nhật ký này.' });
    }
    if (req.user.role !== 'admin' && req.user.sub_role === 'care_worker' && Number(logRow.created_by) !== Number(req.user.id)) {
      return res.status(403).json({ error: 'Nhân công chăm sóc chỉ được phép xóa nhật ký do chính mình tạo.' });
    }
    if ((logRow.is_locked === true || logRow.record_hash) && req.user.role !== 'admin') {
      return res.status(409).json({
        error: 'Nhật ký đã được niêm phong chuỗi băm SHA-256 (chuẩn ISO 22005), chỉ Quản trị viên mới có quyền thu hồi.',
        code: 'LOG_SEALED_IMMUTABLE'
      });
    }

    const isPermanent = req.query.permanent === 'true' && req.user.role === 'admin';

    if (isPermanent) {
      await pool.query('DELETE FROM plant_logs WHERE id = $1', [logId]);
    } else {
      await pool.query('UPDATE plant_logs SET is_deleted = true, deleted_at = NOW() WHERE id = $1', [logId]);
    }

    logAuditAction(
      req.user.id,
      req.user.full_name || req.user.email,
      isPermanent ? 'DELETE' : 'DELETE_SOFT',
      'Nhật ký canh tác',
      logId,
      `Xóa ${isPermanent ? 'vĩnh viễn' : 'mềm'} nhật ký "${logRow.log_type}" của cây #${logRow.tree_code || logRow.plant_id || ''}`,
      logRow,
      {}
    );

    const broadcast = req.app.get('broadcast');
    if (broadcast) {
      broadcast('plants_updated', { message: `Care log deleted on plant #${logRow.plant_id}` });
      broadcast('supplies_updated', { message: `Care log deleted on plant #${logRow.plant_id}` });
    }

    try {
      const { notifyFarmEvent } = require('../../services/notificationDispatcher');
      if (logRow.farm_id) {
        notifyFarmEvent(logRow.farm_id, {
          eventCode: 'DATA_DELETED',
          severity: 'danger',
          title: `${isPermanent ? 'Xóa vĩnh viễn' : 'Xóa mềm'} nhật ký canh tác`,
          message: `${req.user.full_name || req.user.email} vừa ${isPermanent ? 'xóa vĩnh viễn' : 'xóa mềm'} nhật ký [${logRow.log_type}] cây #${logRow.tree_code || logRow.plant_id}.`,
          entityType: 'plant_log',
          entityId: logId,
          actorUserId: req.user.id,
          includeAdmins: true,
          sendEmail: false
        }).catch(() => {});
      }
    } catch (_) {}

    res.json({ success: true, message: `Đã ${isPermanent ? 'xóa vĩnh viễn' : 'xóa mềm'} nhật ký.` });
  } catch (err) {
    console.error('Delete care log error:', err);
    res.status(500).json({ error: 'Lỗi server khi xóa nhật ký: ' + err.message });
  }
}

module.exports = {
  restoreCareLog,
  deleteCareLog
};
