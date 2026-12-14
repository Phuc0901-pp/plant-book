const {
  pool, invalidateAndBroadcast, logAudit, syncPlantNfcToInventory
} = require('../../routes/plants/helpers');

async function softDeletePlant(req, res) {
  try {
    const plantId = parseInt(req.params.id, 10);
    const existing = await pool.query('SELECT * FROM plants WHERE id=$1', [plantId]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ error: 'Không tìm thấy cây trồng.' });
    }
    const oldPlant = existing.rows[0];

    const result = await pool.query(
      `UPDATE plants SET deleted_at = NOW(), updated_at = NOW() WHERE id = $1 RETURNING *`,
      [plantId]
    );

    if (oldPlant.farm_id) {
      await pool.query(
        `UPDATE farms SET total_plants = (SELECT COUNT(*)::int FROM plants WHERE farm_id = $1 AND deleted_at IS NULL) WHERE id = $1`,
        [oldPlant.farm_id]
      ).catch(() => {});
    }

    await pool.query(
      `UPDATE nfc_tags_inventory SET status = 'unassigned', plant_id = NULL, tagged_at = NULL, updated_at = NOW() WHERE plant_id = $1`,
      [plantId]
    ).catch(() => {});

    await logAudit({
      actionType: 'DELETE_PLANT',
      tableName: 'plants',
      recordId: plantId,
      userId: req.user.id,
      oldData: oldPlant,
      newData: { deleted_at: new Date().toISOString() },
      ipAddress: req.ip,
      notes: `Xóa mềm cây #${oldPlant.tree_code || plantId}`
    });

    await invalidateAndBroadcast('plants_updated', {
      plant_id: plantId,
      farm_id: oldPlant.farm_id,
      action: 'soft_delete'
    }, ['farms_', 'plants_']);

    try {
      const { notifyFarmEvent } = require('../../services/notificationDispatcher');
      if (oldPlant.farm_id) {
        notifyFarmEvent(oldPlant.farm_id, {
          eventCode: 'DATA_DELETED',
          severity: 'danger',
          title: `Xóa mềm cây #${oldPlant.tree_code || plantId}`,
          message: `${req.user.full_name || req.user.email} vừa chuyển cây #${oldPlant.tree_code || plantId} vào thùng rác.`,
          entityType: 'plant',
          entityId: plantId,
          actorUserId: req.user.id,
          includeAdmins: true,
          sendEmail: false
        }).catch(() => {});
      }
    } catch (_) {}

    res.json({
      success: true,
      message: `Đã đưa cây #${oldPlant.tree_code || plantId} vào thùng rác an toàn (có thể khôi phục).`,
      plant: result.rows[0]
    });
  } catch (err) {
    console.error('Delete plant error:', err);
    res.status(500).json({ error: 'Lỗi server khi xóa cây: ' + err.message });
  }
}

async function restorePlant(req, res) {
  try {
    const plantId = parseInt(req.params.id, 10);
    const existing = await pool.query('SELECT * FROM plants WHERE id=$1', [plantId]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ error: 'Không tìm thấy cây trồng.' });
    }
    const oldPlant = existing.rows[0];

    const result = await pool.query(
      `UPDATE plants SET deleted_at = NULL, updated_at = NOW() WHERE id = $1 RETURNING *`,
      [plantId]
    );

    if (oldPlant.farm_id) {
      await pool.query(
        `UPDATE farms SET total_plants = (SELECT COUNT(*)::int FROM plants WHERE farm_id = $1 AND deleted_at IS NULL) WHERE id = $1`,
        [oldPlant.farm_id]
      ).catch(() => {});
    }

    if (oldPlant.nfc_uid) {
      await syncPlantNfcToInventory(pool, {
        nfcUid: oldPlant.nfc_uid,
        farmId: oldPlant.farm_id,
        plantId,
        userId: req.user.id,
        lat: oldPlant.latitude,
        lng: oldPlant.longitude
      }).catch(() => {});
    }

    await logAudit({
      actionType: 'RESTORE_PLANT',
      tableName: 'plants',
      recordId: plantId,
      userId: req.user.id,
      oldData: oldPlant,
      newData: { deleted_at: null },
      ipAddress: req.ip,
      notes: `Khôi phục cây #${oldPlant.tree_code || plantId}`
    });

    await invalidateAndBroadcast('plants_updated', {
      plant_id: plantId,
      farm_id: oldPlant.farm_id,
      action: 'restore'
    }, ['farms_', 'plants_']);

    res.json({
      success: true,
      message: `Đã khôi phục thành công cây #${oldPlant.tree_code || plantId}!`,
      plant: result.rows[0]
    });
  } catch (err) {
    console.error('Restore plant error:', err);
    res.status(500).json({ error: 'Lỗi server khi khôi phục cây: ' + err.message });
  }
}

module.exports = {
  softDeletePlant,
  restorePlant
};
