const {
  pool, authorizeFarmAccess, generatePublicPlantUrl, formatStandardNfcUid, syncPlantNfcToInventory
} = require('../../routes/plants/helpers');
const { normalizeLatLng, broadcastPlantsUpdated } = require('./nfc-helpers.service');

async function tagNfcGps(req, res) {
  const client = await pool.connect();
  try {
    const farmAccess = await authorizeFarmAccess(client, req.user, req.params.farmId, true);
    if (!farmAccess.ok) {
      return res.status(farmAccess.status).json({ error: farmAccess.error, code: farmAccess.code });
    }
    const farmId = farmAccess.farm.id;
    const { plant_id, tree_code, nfc_uid, latitude, longitude } = req.body;

    if (!nfc_uid || typeof nfc_uid !== 'string') {
      return res.status(400).json({ error: 'Mã thẻ NFC (UID) là bắt buộc.' });
    }
    const cleanUid = formatStandardNfcUid(nfc_uid);
    if (!cleanUid) {
      return res.status(400).json({ error: 'Mã thẻ NFC (UID) không hợp lệ.' });
    }

    const { lat, lng } = normalizeLatLng(latitude, longitude);
    await client.query('BEGIN');

    let targetPlant = null;
    if (plant_id) {
      const pRes = await client.query('SELECT * FROM plants WHERE id = $1 AND farm_id = $2', [plant_id, farmId]);
      if (pRes.rows.length > 0) targetPlant = pRes.rows[0];
    }
    if (!targetPlant && tree_code) {
      const pRes = await client.query('SELECT * FROM plants WHERE farm_id = $1 AND (tree_code = $2 OR tree_code ILIKE $3)', [farmId, tree_code, `%${tree_code}%`]);
      if (pRes.rows.length > 0) targetPlant = pRes.rows[0];
    }

    if (!targetPlant) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: `Không tìm thấy cây số ${tree_code || plant_id} trong trang trại này.` });
    }

    const uidConflict = await client.query(
      `SELECT id, tree_code FROM plants WHERE UPPER(REPLACE(nfc_uid, ':', '')) = UPPER(REPLACE($1, ':', '')) AND id != $2 AND deleted_at IS NULL`,
      [cleanUid, targetPlant.id]
    );
    if (uidConflict.rows.length > 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: `Mã thẻ ${cleanUid} đã được gắn cho cây #${uidConflict.rows[0].tree_code || uidConflict.rows[0].id}. Mỗi cây chỉ được gắn 1 thẻ duy nhất.` });
    }

    const publicUrl = generatePublicPlantUrl(farmId, targetPlant.id, cleanUid);
    const updateRes = await client.query(
      `UPDATE plants
       SET nfc_uid = $1,
           latitude = COALESCE($2, latitude),
           longitude = COALESCE($3, longitude),
           public_url = $4,
           updated_at = NOW()
       WHERE id = $5
       RETURNING *`,
      [cleanUid, lat, lng, publicUrl, targetPlant.id]
    );

    const updatedPlant = updateRes.rows[0];
    await syncPlantNfcToInventory(client, {
      nfcUid: cleanUid,
      farmId,
      plantId: targetPlant.id,
      oldUid: targetPlant.nfc_uid,
      userId: req.user.id,
      lat: updatedPlant.latitude,
      lng: updatedPlant.longitude
    });

    await client.query('COMMIT');
    broadcastPlantsUpdated(req, { plant_id: updatedPlant.id, farm_id: farmId, action: 'nfc_tagged' });

    res.json({
      success: true,
      message: `Đã gán thẻ ${cleanUid} và định vị GPS cho cây #${updatedPlant.tree_code || updatedPlant.id}!`,
      plant: updatedPlant,
      public_url: publicUrl
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error tagging plant with NFC & GPS:', err);
    res.status(500).json({ error: 'Lỗi server khi gán thẻ và GPS: ' + err.message });
  } finally {
    client.release();
  }
}

module.exports = { tagNfcGps };
