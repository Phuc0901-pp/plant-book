const {
  pool, nfcSecurity, notificationDispatcher,
  generatePublicPlantUrl, formatStandardNfcUid, syncPlantNfcToInventory
} = require('../../routes/plants/helpers');
const { broadcastPlantsUpdated } = require('./nfc-helpers.service');

async function unassignPreviousTag(client, nfcUid, plantId) {
  await client.query(
    `UPDATE nfc_tags_inventory
     SET status = 'unassigned', plant_id = NULL, tagged_at = NULL
     WHERE (UPPER(TRIM(nfc_uid)) = UPPER($1) OR plant_id = $2)`,
    [nfcUid.trim(), plantId]
  );
}

async function handleAssignUid(client, req, res, plant, plantId, cleanUid) {
  const cleanRawUid = cleanUid.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  const plantConflict = await client.query(
    `SELECT id, tree_code FROM plants
     WHERE (UPPER(TRIM(nfc_uid)) = UPPER($1) OR UPPER(regexp_replace(COALESCE(nfc_uid, ''), '[^A-Za-z0-9]', '', 'g')) = $2)
       AND id != $3 AND deleted_at IS NULL`,
    [cleanUid, cleanRawUid, plantId]
  );
  if (plantConflict.rows.length > 0) {
    await client.query('ROLLBACK');
    return res.status(409).json({
      error: `Mã thẻ ${cleanUid} đã được gắn cho cây #${plantConflict.rows[0].tree_code || plantConflict.rows[0].id}. Mỗi thẻ chỉ gắn cho 1 cây duy nhất.`
    });
  }

  if (plant.nfc_uid && formatStandardNfcUid(plant.nfc_uid) !== cleanUid) {
    await unassignPreviousTag(client, plant.nfc_uid, plantId);
  }

  const { latitude, longitude } = req.body;
  const publicUrl = generatePublicPlantUrl(plant.farm_id, plantId, cleanUid);
  const latVal = (latitude !== undefined && latitude !== null && latitude !== '') ? parseFloat(latitude) : null;
  const lngVal = (longitude !== undefined && longitude !== null && longitude !== '') ? parseFloat(longitude) : null;
  const hasCoords = latVal !== null && !isNaN(latVal) && lngVal !== null && !isNaN(lngVal);

  const updated = hasCoords
    ? await client.query(
        `UPDATE plants SET nfc_uid = $1, public_url = $2, latitude = $3, longitude = $4, updated_at = NOW()
         WHERE id = $5 RETURNING id, tree_code, public_slug, nfc_uid, public_url, farm_id, latitude, longitude`,
        [cleanUid, publicUrl, latVal, lngVal, plantId]
      )
    : await client.query(
        `UPDATE plants SET nfc_uid = $1, public_url = $2, updated_at = NOW()
         WHERE id = $3 RETURNING id, tree_code, public_slug, nfc_uid, public_url, farm_id, latitude, longitude`,
        [cleanUid, publicUrl, plantId]
      );

  const hmacSig = nfcSecurity.generateHmacSignature(cleanUid, plantId);
  await syncPlantNfcToInventory(client, {
    nfcUid: cleanUid,
    farmId: plant.farm_id,
    plantId,
    userId: req.user.id,
    lat: hasCoords ? latVal : updated.rows[0]?.latitude,
    lng: hasCoords ? lngVal : updated.rows[0]?.longitude,
    hmacSig
  });

  await client.query('COMMIT');
  broadcastPlantsUpdated(req, { plant_id: plantId, farm_id: plant.farm_id, nfc_uid: cleanUid, action: 'nfc_assigned' });

  notificationDispatcher.notifyFarmEvent(plant.farm_id, {
    eventCode: 'NFC_TAG_ASSIGNED',
    severity: 'info',
    title: `Gắn thẻ NFC cho cây #${plant.tree_code || plantId}`,
    message: `${req.user.full_name || req.user.email} vừa gắn thẻ ${cleanUid} vào cây #${plant.tree_code || plantId}.`,
    entityType: 'plant',
    entityId: plantId,
    actorUserId: req.user.id,
    batchKey: `nfc_assign:${plant.farm_id}:${req.user.id}`,
    batchMessage: c => `${req.user.full_name || req.user.email} vừa gắn ${c} thẻ NFC vào cây trồng.`,
    metadata: { nfc_uid: cleanUid, tree_code: plant.tree_code },
    sendEmail: false
  }).catch(() => {});

  return res.json({
    success: true,
    plant: updated.rows[0],
    public_url: publicUrl,
    hmac_signature: hmacSig,
    message: `Đã gắn thẻ định danh ${cleanUid} cho cây ${plant.tree_code || plantId}`
  });
}

async function handleClearUid(client, req, res, plant, plantId) {
  if (plant.nfc_uid) {
    await unassignPreviousTag(client, plant.nfc_uid, plantId);
  }
  const publicUrl = generatePublicPlantUrl(plant.farm_id, plantId, null);
  const updated = await client.query(
    `UPDATE plants SET nfc_uid = NULL, latitude = NULL, longitude = NULL, public_url = $1, updated_at = NOW()
     WHERE id = $2 RETURNING id, tree_code, public_slug, nfc_uid, public_url, farm_id, latitude, longitude`,
    [publicUrl, plantId]
  );

  await client.query('COMMIT');
  broadcastPlantsUpdated(req, { plant_id: plantId, farm_id: plant.farm_id, action: 'nfc_unassigned' });

  notificationDispatcher.notifyFarmEvent(plant.farm_id, {
    eventCode: 'NFC_TAG_UNASSIGNED',
    severity: 'warning',
    title: `Gỡ thẻ NFC khỏi cây #${plant.tree_code || plantId}`,
    message: `${req.user.full_name || req.user.email} vừa hủy liên kết thẻ NFC của cây #${plant.tree_code || plantId}.`,
    entityType: 'plant',
    entityId: plantId,
    actorUserId: req.user.id,
    sendEmail: false
  }).catch(() => {});

  return res.json({
    success: true,
    plant: updated.rows[0],
    public_url: publicUrl,
    message: `Đã hủy kích hoạt thẻ của cây ${plant.tree_code || plantId}`
  });
}

async function assignPlantNfc(req, res) {
  const client = await pool.connect();
  try {
    const plantId = parseInt(req.params.id);
    const plantRes = await client.query(
      `SELECT p.id, p.nfc_uid, p.public_slug, p.tree_code, p.created_by, p.assigned_to_user_id, p.farm_id, f.user_id as farm_owner_id
       FROM plants p LEFT JOIN farms f ON f.id = p.farm_id WHERE p.id = $1`,
      [plantId]
    );
    if (plantRes.rows.length === 0) return res.status(404).json({ error: 'Không tìm thấy cây trồng.' });

    const plant = plantRes.rows[0];
    const isAssigned = (req.user.farm_id && plant.farm_id && req.user.farm_id === plant.farm_id)
      || (plant.assigned_to_user_id && plant.assigned_to_user_id === req.user.id)
      || (plant.created_by && plant.created_by === req.user.id);
    if (req.user.role !== 'admin' && plant.farm_owner_id !== req.user.id && !isAssigned) {
      return res.status(403).json({ error: 'Bạn không có quyền thay đổi định danh thẻ của cây này.' });
    }

    const cleanUid = formatStandardNfcUid(req.body.nfc_uid);
    await client.query('BEGIN');
    if (cleanUid) {
      return await handleAssignUid(client, req, res, plant, plantId, cleanUid);
    }
    return await handleClearUid(client, req, res, plant, plantId);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('NFC assign error:', err);
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Mã thẻ này đã được sử dụng bởi một cây trồng khác.' });
    }
    res.status(500).json({ error: 'Lỗi server khi cập nhật định danh thẻ: ' + err.message });
  } finally {
    client.release();
  }
}

module.exports = { assignPlantNfc };
