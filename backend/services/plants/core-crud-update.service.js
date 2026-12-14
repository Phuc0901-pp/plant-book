const {
  pool, invalidateAndBroadcast, logAudit,
  generateSlug, generatePublicPlantUrl, formatStandardNfcUid,
  syncPlantNfcToInventory
} = require('../../routes/plants/helpers');

async function updatePlant(req, res) {
  try {
    const plantId = parseInt(req.params.id, 10);
    const existingRes = await pool.query('SELECT * FROM plants WHERE id=$1', [plantId]);
    if (existingRes.rows.length === 0) return res.status(404).json({ error: 'Không tìm thấy.' });
    const oldPlant = existingRes.rows[0];

    const { plant_type, plant_variety, planting_date, plant_age, health_status, location, data, is_public, schema_id, farm_id, latitude, longitude, tree_code, nfc_uid } = req.body;

    const finalSlug = oldPlant.public_slug || (tree_code ? `${req.user.id}_${farm_id || 0}_${tree_code}` : generateSlug(plant_type));
    const parsedFarmId = farm_id !== undefined && farm_id !== null && farm_id !== '' ? parseInt(farm_id, 10) : null;
    const parsedSchemaId = schema_id !== undefined && schema_id !== null && schema_id !== '' ? parseInt(schema_id, 10) : null;
    const parsedLat = (latitude !== undefined && latitude !== null && latitude !== '') ? parseFloat(latitude) : null;
    const parsedLng = (longitude !== undefined && longitude !== null && longitude !== '') ? parseFloat(longitude) : null;
    const finalNfcUid = nfc_uid !== undefined ? formatStandardNfcUid(nfc_uid) : oldPlant.nfc_uid;

    const result = await pool.query(
      `UPDATE plants
       SET plant_type=$1, plant_variety=$2, planting_date=$3, plant_age=$4, health_status=$5, location=$6,
           data=$7, is_public=$8, schema_id=$9, farm_id=$10, latitude=$11, longitude=$12, tree_code=$13,
           public_slug=$14, nfc_uid=$15, updated_at=NOW()
       WHERE id=$16 RETURNING *`,
      [plant_type, plant_variety, planting_date || null, plant_age, health_status, location,
       JSON.stringify(data || {}), is_public !== false, parsedSchemaId, parsedFarmId,
       (parsedLat !== null && !isNaN(parsedLat)) ? parsedLat : null,
       (parsedLng !== null && !isNaN(parsedLng)) ? parsedLng : null,
       tree_code || null, finalSlug, finalNfcUid, plantId]
    );

    const updatedPlant = result.rows[0];
    const publicUrl = generatePublicPlantUrl(updatedPlant.farm_id, updatedPlant.id, updatedPlant.nfc_uid);
    await pool.query('UPDATE plants SET public_url = $1 WHERE id = $2', [publicUrl, updatedPlant.id]);
    updatedPlant.public_url = publicUrl;

    if (updatedPlant.nfc_uid) {
      await syncPlantNfcToInventory(pool, {
        nfcUid: updatedPlant.nfc_uid,
        farmId: updatedPlant.farm_id,
        plantId: updatedPlant.id,
        userId: req.user.id,
        lat: updatedPlant.latitude,
        lng: updatedPlant.longitude
      });
    }

    try {
      await logAudit({
        actionType: 'UPDATE_PLANT',
        tableName: 'plants',
        recordId: plantId,
        userId: req.user.id,
        oldData: oldPlant,
        newData: updatedPlant,
        ipAddress: req.ip,
        notes: `Cập nhật thông tin cây #${updatedPlant.tree_code || plantId}`
      });
    } catch (auditErr) {
      console.warn('Audit log warning:', auditErr.message);
    }

    try {
      await invalidateAndBroadcast('plants_updated', {
        plant_id: updatedPlant.id,
        farm_id: updatedPlant.farm_id,
        action: 'update'
      }, ['farms_', 'plants_']);
      const { notifyFarmEvent } = require('../../services/notificationDispatcher');
      if (updatedPlant.farm_id) {
        notifyFarmEvent(updatedPlant.farm_id, {
          eventCode: 'PLANT_UPDATED',
          severity: 'warning',
          title: `Chỉnh sửa hồ sơ cây #${updatedPlant.tree_code || updatedPlant.id}`,
          message: `${req.user.full_name || req.user.email} vừa cập nhật thông tin cây trồng #${updatedPlant.tree_code || updatedPlant.id}.`,
          entityType: 'plant',
          entityId: updatedPlant.id,
          actorUserId: req.user.id,
          sendEmail: false
        }).catch(() => {});
      }
    } catch (wsErr) {
      console.warn('Broadcast warning:', wsErr.message);
    }

    res.json(updatedPlant);
  } catch (err) {
    console.error('Error updating plant:', err);
    res.status(500).json({ error: 'Lỗi server: ' + err.message });
  }
}

module.exports = { updatePlant };
