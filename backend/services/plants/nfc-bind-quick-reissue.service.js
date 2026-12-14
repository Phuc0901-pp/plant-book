const { pool, nfcSecurity } = require('../../routes/plants/helpers');
const { authorizeFarmMember, normalizeLatLng } = require('./nfc-helpers.service');
const {
  ensureQuickInventoryItem,
  findOrCreateQuickTargetPlant,
  resolveQuickReplaceConflict,
  notifyQuickBindEffects
} = require('./nfc-bind-quick-helpers.service');

async function bindTagQuick(req, res) {
  const client = await pool.connect();
  try {
    const authCheck = await authorizeFarmMember(pool, req.user, req.params.farmId, 'Bạn không có quyền thực hiện gắn thẻ cho nông trại này.');
    if (!authCheck.ok) {
      return res.status(authCheck.status).json({ error: authCheck.error });
    }
    const farmId = authCheck.farmId;
    const { nfc_uid, plant_id, tree_code, latitude, longitude, accuracy, allow_replace } = req.body;

    if (!nfc_uid || !String(nfc_uid).trim()) {
      return res.status(400).json({ error: 'Mã thẻ NFC (UID) là bắt buộc.' });
    }
    const rawUid = String(nfc_uid).trim();
    const cleanUid = (nfcSecurity.sanitizeUid ? nfcSecurity.sanitizeUid(rawUid) : (nfcSecurity.normalizeNfcUid ? nfcSecurity.normalizeNfcUid(rawUid) : rawUid)) || rawUid.toUpperCase();
    const cleanRawUid = cleanUid.replace(/[^A-Za-z0-9]/g, '').toUpperCase();

    if (!plant_id && !tree_code) {
      return res.status(400).json({ error: 'Vui lòng chọn hoặc nhập số thứ tự cây cần gắn thẻ.' });
    }

    const { lat, lng } = normalizeLatLng(latitude, longitude);
    const acc = accuracy !== undefined && accuracy !== '' && accuracy !== null ? parseFloat(accuracy) : null;

    await client.query('BEGIN');
    const invItem = await ensureQuickInventoryItem(client, farmId, cleanUid, cleanRawUid, req.user.id);

    if (invItem.farm_id && Number(invItem.farm_id) !== Number(farmId)) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        wrong_farm: true,
        error: `Thẻ NFC [${cleanUid}] thuộc kho của Trang trại #${invItem.farm_id}, không thể gắn cho cây thuộc Trang trại #${farmId}!`
      });
    }
    if (invItem.status === 'revoked') {
      await client.query('ROLLBACK');
      return res.status(410).json({
        is_revoked: true,
        error: `Thẻ NFC [${cleanUid}] đã bị thu hồi / khóa bảo mật và không thể tái sử dụng.`
      });
    }

    const targetPlant = await findOrCreateQuickTargetPlant(client, {
      farmId, plantId: plant_id, treeCode: tree_code, lat, lng, cleanUid, userId: req.user.id
    });
    if (!targetPlant) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: `Không thể tìm thấy hoặc tạo cây số "${tree_code || plant_id}" trong nông trại này.` });
    }

    const replaceCheck = await resolveQuickReplaceConflict(client, targetPlant, cleanUid, cleanRawUid, allow_replace, farmId, req.user.id);
    if (replaceCheck.conflictPayload) {
      await client.query('ROLLBACK');
      return res.status(409).json(replaceCheck.conflictPayload);
    }
    const replacedOldUid = replaceCheck.replacedOldUid;

    const uidConflict = await client.query(
      `SELECT id, tree_code, farm_id FROM plants
       WHERE (UPPER(nfc_uid) = UPPER($1) OR UPPER(regexp_replace(COALESCE(nfc_uid, ''), '[^A-Za-z0-9]', '', 'g')) = $2) AND id != $3 AND deleted_at IS NULL`,
      [cleanUid, cleanRawUid, targetPlant.id]
    );
    if (uidConflict.rows.length > 0) {
      await client.query('ROLLBACK');
      const confTree = uidConflict.rows[0];
      return res.status(409).json({
        error: `Mã thẻ NFC [${cleanUid}] đã được gắn cho cây #${confTree.tree_code || confTree.id}. Mỗi thẻ chỉ được gắn cho 1 cây duy nhất.`
      });
    }

    const host = req.get('host') || 'plant-book.onrender.com';
    const proto = req.get('x-forwarded-proto') || req.protocol || 'https';
    const publicUrl = `${proto}://${host}/${farmId}/public/${cleanUid}`;

    const updateRes = await client.query(
      `UPDATE plants
       SET nfc_uid = $1, latitude = COALESCE($2, latitude), longitude = COALESCE($3, longitude),
           gps_accuracy = COALESCE($4, gps_accuracy), nfc_tagged_at = NOW(), nfc_tagged_by = $5,
           public_url = $6, updated_at = NOW()
       WHERE id = $7 RETURNING *`,
      [cleanUid, lat, lng, acc, req.user.id, publicUrl, targetPlant.id]
    );
    const updatedPlant = updateRes.rows[0];

    await client.query(
      `UPDATE nfc_tags_inventory
       SET farm_id = $1, status = 'assigned', plant_id = $2,
           last_scanned_lat = COALESCE($3, last_scanned_lat), last_scanned_lng = COALESCE($4, last_scanned_lng), tagged_at = NOW()
       WHERE id = $5`,
      [farmId, targetPlant.id, lat, lng, invItem.id]
    );

    await client.query('COMMIT');
    await notifyQuickBindEffects(req, farmId, updatedPlant, cleanUid, replacedOldUid, lat, lng);

    res.json({
      success: true,
      message: replacedOldUid
        ? `Đã thay thế thẻ mới ${cleanUid} cho cây #${updatedPlant.tree_code || updatedPlant.id} và thu hồi thẻ cũ ${replacedOldUid}!`
        : `Đã gắn thẻ NFC ${cleanUid} và định vị GPS cho cây #${updatedPlant.tree_code || updatedPlant.id} thành công!`,
      plant: updatedPlant,
      public_url: publicUrl,
      replaced_old_uid: replacedOldUid
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error quick binding NFC tag and GPS:', err);
    res.status(500).json({ error: 'Lỗi server khi gắn thẻ và GPS: ' + err.message });
  } finally {
    client.release();
  }
}

module.exports = { bindTagQuick };
