const { delCacheByPattern } = require('../../config/redis');

async function performHardDelete(client, req, farm, farmId, userName) {
  await client.query('DELETE FROM user_notifications WHERE farm_id = $1', [farmId]);
  await client.query('DELETE FROM user_alert_rules WHERE farm_id = $1', [farmId]);
  await client.query('DELETE FROM farm_iot_sensors WHERE farm_id = $1', [farmId]);
  await client.query('DELETE FROM devices WHERE farm_id = $1', [farmId]);
  await client.query('DELETE FROM fixed_assets WHERE farm_id = $1', [farmId]);
  await client.query(`
    DELETE FROM nfc_tags_inventory
    WHERE farm_id = $1
       OR plant_id IN (SELECT id FROM plants WHERE farm_id = $1)
  `, [farmId]);
  await client.query(`
    DELETE FROM supply_usages
    WHERE farm_id = $1
       OR plant_id IN (SELECT id FROM plants WHERE farm_id = $1)
       OR supply_id IN (SELECT id FROM supplies WHERE farm_id = $1)
  `, [farmId]);
  await client.query('DELETE FROM supplies WHERE farm_id = $1', [farmId]);
  await client.query(`
    DELETE FROM plant_logs
    WHERE plant_id IN (SELECT id FROM plants WHERE farm_id = $1)
  `, [farmId]);
  await client.query(`
    DELETE FROM plant_media
    WHERE plant_id IN (SELECT id FROM plants WHERE farm_id = $1)
  `, [farmId]);
  await client.query('UPDATE plants SET assigned_to_user_id = NULL WHERE farm_id = $1', [farmId]);
  await client.query('DELETE FROM plants WHERE farm_id = $1', [farmId]);
  await client.query('UPDATE users SET farm_id = NULL WHERE farm_id = $1', [farmId]);
  await client.query('DELETE FROM farms WHERE id = $1', [farmId]);
  await client.query(
    `INSERT INTO data_audit_logs (user_id, user_name, action_type, target_type, record_id, title, note)
     VALUES ($1, $2, 'HARD_DELETE', 'Trang trại', $3, $4, 'Xóa vĩnh viễn trang trại (giữ nguyên nhật ký kiểm toán Append-Only)')`,
    [req.user.id, req.user.full_name || req.user.email || 'Admin', farmId, `Xóa vĩnh viễn trang trại #${farmId}`]
  );

  await client.query('COMMIT');

  await delCacheByPattern('farms_');
  await delCacheByPattern('plants_');
  await delCacheByPattern('supplies_');
  await delCacheByPattern('farm_iot_');

  const broadcast = req.app.get('broadcast');
  if (broadcast) {
    broadcast('farms_updated');
    broadcast('plants_updated');
    broadcast('supplies_updated');
  }

  try {
    const { notifyAdmins } = require('../notificationDispatcher');
    notifyAdmins({
      eventCode: 'FARM_DELETED',
      severity: 'danger',
      title: 'Cảnh báo: Xóa vĩnh viễn nông trại',
      message: `${userName} vừa xóa vĩnh viễn nông trại "${farm.name}" (#${farmId}).`,
      actorUserId: req.user.id,
      entityType: 'farm',
      entityId: farmId,
      sendEmail: false
    }).catch(() => {});
  } catch (_) {}

  return {
    success: true,
    permanent: true,
    message: 'Đã xóa vĩnh viễn trang trại cùng toàn bộ dữ liệu liên quan khỏi CSDL!'
  };
}

module.exports = { performHardDelete };
