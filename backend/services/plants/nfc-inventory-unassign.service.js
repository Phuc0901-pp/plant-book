const {
  pool, authorizeFarmAccess, notificationDispatcher, generatePublicPlantUrl
} = require('../../routes/plants/helpers');
const { authorizeFarmMember, clearPlantsForTag, broadcastPlantsUpdated } = require('./nfc-helpers.service');

async function unassignAllInventory(req, res) {
  const client = await pool.connect();
  try {
    const authCheck = await authorizeFarmMember(client, req.user, req.params.farmId, 'Không có quyền thay đổi kho thẻ của trang trại này.');
    if (!authCheck.ok) {
      return res.status(authCheck.status).json({ error: authCheck.error });
    }
    const farmId = authCheck.farmId;

    await client.query('BEGIN');
    const assignedPlants = await client.query(
      'SELECT id, tree_code, nfc_uid FROM plants WHERE farm_id = $1 AND nfc_uid IS NOT NULL',
      [farmId]
    );
    for (const p of assignedPlants.rows) {
      const standardUrl = generatePublicPlantUrl(farmId, p.id, null);
      await client.query(
        'UPDATE plants SET nfc_uid = NULL, latitude = NULL, longitude = NULL, public_url = $1, updated_at = NOW() WHERE id = $2',
        [standardUrl, p.id]
      );
    }

    const resetRes = await client.query(
      `UPDATE nfc_tags_inventory
       SET status = 'unassigned', plant_id = NULL, tagged_at = NULL
       WHERE farm_id = $1 AND (status = 'assigned' OR plant_id IS NOT NULL)
       RETURNING *`,
      [farmId]
    );

    await client.query('COMMIT');
    broadcastPlantsUpdated(req, { farm_id: farmId, action: 'nfc_unassigned_all' });

    res.json({
      success: true,
      unassigned_plants_count: assignedPlants.rows.length,
      unassigned_tags_count: resetRes.rows.length,
      message: `Đã gỡ thành công thẻ NFC khỏi ${assignedPlants.rows.length} cây trong trang trại. Toàn bộ thẻ trong kho đã chuyển về trạng thái sẵn sàng gán.`
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error unassigning all NFC tags:', err);
    res.status(500).json({ error: 'Lỗi server khi gỡ toàn bộ thẻ: ' + err.message });
  } finally {
    client.release();
  }
}

async function unassignSingleInventory(req, res) {
  const client = await pool.connect();
  try {
    const id = parseInt(req.params.id);
    const farmId = parseInt(req.params.farmId);
    if (isNaN(id) || isNaN(farmId)) return res.status(400).json({ error: 'Tham số không hợp lệ.' });

    const authCheck = await authorizeFarmMember(client, req.user, farmId, 'Không có quyền thay đổi kho thẻ của trang trại này.');
    if (!authCheck.ok) {
      return res.status(authCheck.status).json({ error: authCheck.error });
    }

    await client.query('BEGIN');
    const tagRes = await client.query('SELECT * FROM nfc_tags_inventory WHERE id = $1 AND farm_id = $2', [id, farmId]);
    if (tagRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Không tìm thấy thẻ trong kho.' });
    }

    const tag = tagRes.rows[0];
    if (tag.plant_id || tag.nfc_uid) {
      await clearPlantsForTag(client, farmId, tag.plant_id, tag.nfc_uid);
    }

    await client.query(
      `UPDATE nfc_tags_inventory SET status = 'unassigned', plant_id = NULL, tagged_at = NULL WHERE id = $1`,
      [id]
    );

    await client.query('COMMIT');
    broadcastPlantsUpdated(req, { farm_id: farmId, tag_id: id, action: 'nfc_unassigned' });

    notificationDispatcher.notifyFarmEvent(farmId, {
      eventCode: 'NFC_TAG_UNASSIGNED',
      severity: 'warning',
      title: `Gỡ thẻ NFC ${tag.nfc_uid}`,
      message: `${req.user.full_name || req.user.email} vừa gỡ thẻ ${tag.nfc_uid} khỏi cây tại trang trại #${farmId}.`,
      entityType: 'nfc_tag',
      entityId: id,
      actorUserId: req.user.id,
      sendEmail: false
    }).catch(() => {});

    res.json({ success: true, message: `Đã gỡ thẻ ${tag.nfc_uid} khỏi cây trồng thành công.` });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error unassigning single NFC tag:', err);
    res.status(500).json({ error: 'Lỗi server khi gỡ thẻ: ' + err.message });
  } finally {
    client.release();
  }
}

async function deleteInventoryTag(req, res) {
  const client = await pool.connect();
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ error: 'Tham số không hợp lệ.' });
    const farmAccess = await authorizeFarmAccess(client, req.user, req.params.farmId, true);
    if (!farmAccess.ok) {
      return res.status(farmAccess.status).json({ error: farmAccess.error, code: farmAccess.code });
    }
    const farmId = farmAccess.farm.id;

    await client.query('BEGIN');
    const result = await client.query(
      'DELETE FROM nfc_tags_inventory WHERE id = $1 AND farm_id = $2 RETURNING *',
      [id, farmId]
    );
    if (result.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Không tìm thấy thẻ trong kho.' });
    }

    const deletedTag = result.rows[0];
    if (deletedTag.plant_id || deletedTag.nfc_uid) {
      await clearPlantsForTag(client, farmId, deletedTag.plant_id, deletedTag.nfc_uid);
    }

    await client.query('COMMIT');
    broadcastPlantsUpdated(req, { farm_id: farmId, action: 'nfc_deleted' });
    res.json({ success: true, message: 'Đã xóa thẻ khỏi kho.' });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error deleting NFC tag from inventory:', err);
    res.status(500).json({ error: 'Lỗi server khi xóa thẻ.' });
  } finally {
    client.release();
  }
}

module.exports = { unassignAllInventory, unassignSingleInventory, deleteInventoryTag };
