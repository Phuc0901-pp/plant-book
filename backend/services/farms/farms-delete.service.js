const pool = require('../../config/db');
const { delCacheByPattern } = require('../../config/redis');
const { performHardDelete } = require('./farms-hard-delete.service');

async function deleteFarm(req, res) {
  const client = await pool.connect();
  try {
    const farmId = parseInt(req.params.id);
    if (isNaN(farmId)) {
      return res.status(400).json({ error: 'Mã trang trại không hợp lệ.' });
    }

    const farmCheck = await client.query('SELECT * FROM farms WHERE id = $1', [farmId]);
    if (farmCheck.rows.length === 0) {
      if (req.user.role === 'admin') {
        try { await client.query('DELETE FROM data_audit_logs WHERE target_type = $1 AND record_id = $2', ['Trang trại', farmId]); } catch (_) {}
        await delCacheByPattern('farms_');
        return res.json({ success: true, message: 'Trang trại đã được xóa sạch hoàn toàn khỏi hệ thống.' });
      }
      return res.status(404).json({ error: 'Không tìm thấy trang trại.' });
    }

    const farm = farmCheck.rows[0];
    const userName = req.user.full_name || req.user.email || `User #${req.user.id}`;

    const isRestrictedDeleteRole = req.user.role !== 'admin' && ['care_worker', 'auditor_readonly'].includes(req.user.sub_role);
    const isOwner = req.user.role === 'admin' || farm.user_id === req.user.id || farm.created_by === req.user.id || (!isRestrictedDeleteRole && req.user.farm_id && req.user.farm_id === farm.id && req.user.sub_role === 'manager');
    if (!isOwner) {
      return res.status(403).json({ error: 'Bạn không có quyền xóa trang trại này.' });
    }

    const isHardDelete = (req.query.permanent === 'true' || req.query.hard === 'true') && req.user.role === 'admin';

    await client.query('BEGIN');

    if (isHardDelete) {
      const hardPayload = await performHardDelete(client, req, farm, farmId, userName);
      return res.json(hardPayload);
    }

    await client.query(`
      UPDATE farms
      SET is_deleted = true, deleted_at = NOW(), updated_at = NOW()
      WHERE id = $1
    `, [farmId]);

    await client.query(`
      UPDATE plants
      SET deleted_at = NOW(), updated_at = NOW()
      WHERE farm_id = $1 AND deleted_at IS NULL
    `, [farmId]);

    await client.query(`
      UPDATE users
      SET farm_id = NULL
      WHERE farm_id = $1
    `, [farmId]);

    try {
      await client.query(`
        INSERT INTO data_audit_logs (user_id, user_name, action_type, target_type, record_id, title, old_data, note)
        VALUES ($1, $2, 'DELETE', 'Trang trại', $3, $4, $5, 'Xóa mềm trang trại (Chuyển vào thùng rác / Lịch sử biến động). Có thể khôi phục lại bất cứ lúc nào.')
      `, [req.user.id, userName, farmId, `Xóa trang trại ${farm.name}`, JSON.stringify(farm)]);
    } catch (_) {}

    await client.query('COMMIT');

    await delCacheByPattern('farms_');
    await delCacheByPattern('plants_');
    await delCacheByPattern('farm_iot_');

    const broadcast = req.app.get('broadcast');
    if (broadcast) {
      broadcast('farms_updated');
      broadcast('plants_updated');
    }

    try {
      const { notifyAdmins, notifyUser } = require('../notificationDispatcher');
      notifyAdmins({
        eventCode: 'FARM_SOFT_DELETED',
        severity: 'danger',
        title: 'Xóa mềm nông trại',
        message: `${userName} đã chuyển nông trại "${farm.name}" vào thùng rác.`,
        actorUserId: req.user.id,
        entityType: 'farm',
        entityId: farmId,
        sendEmail: false
      }).catch(() => {});
      if (farm.user_id && Number(farm.user_id) !== Number(req.user.id)) {
        notifyUser(farm.user_id, {
          eventCode: 'FARM_SOFT_DELETED',
          severity: 'danger',
          title: 'Nông trại vừa bị tạm xóa',
          message: `${userName} đã chuyển nông trại "${farm.name}" vào thùng rác.`,
          actorUserId: req.user.id,
          entityType: 'farm',
          entityId: farmId,
          sendEmail: false
        }).catch(() => {});
      }
    } catch (_) {}

    return res.json({
      success: true,
      soft_deleted: true,
      message: `Đã chuyển trang trại "${farm.name}" vào Lịch sử biến động (Thùng rác). Bạn có thể khôi phục lại bất kỳ lúc nào!`
    });
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch (_) {}
    console.error('Error deleting farm:', err);
    res.status(500).json({ error: 'Lỗi server khi xóa trang trại: ' + err.message });
  } finally {
    client.release();
  }
}

module.exports = { deleteFarm };
