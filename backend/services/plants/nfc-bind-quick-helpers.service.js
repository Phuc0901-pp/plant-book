const {
  logAuditAction, notificationDispatcher, generatePublicPlantUrl
} = require('../../routes/plants/helpers');

async function ensureQuickInventoryItem(client, farmId, cleanUid, cleanRawUid, userId) {
  const invCheck = await client.query(
    `SELECT id, farm_id, status, plant_id, nfc_uid FROM nfc_tags_inventory
     WHERE (UPPER(nfc_uid) = UPPER($1) OR UPPER(regexp_replace(COALESCE(nfc_uid, ''), '[^A-Za-z0-9]', '', 'g')) = $2)`,
    [cleanUid, cleanRawUid]
  );
  if (invCheck.rows.length === 0) {
    const autoInv = await client.query(
      `INSERT INTO nfc_tags_inventory (farm_id, nfc_uid, status, created_by)
       VALUES ($1, $2, 'available', $3) RETURNING id, farm_id, status, plant_id, nfc_uid`,
      [farmId, cleanUid, userId]
    );
    return autoInv.rows[0];
  }
  return invCheck.rows[0];
}

async function findOrCreateQuickTargetPlant(client, { farmId, plantId, treeCode, lat, lng, cleanUid, userId }) {
  let targetPlant = null;
  if (plantId) {
    const pRes = await client.query('SELECT * FROM plants WHERE id = $1 AND farm_id = $2 AND deleted_at IS NULL LIMIT 1 FOR UPDATE', [parseInt(plantId), farmId]);
    if (pRes.rows.length > 0) targetPlant = pRes.rows[0];
  }
  if (!targetPlant && treeCode) {
    const cleanCode = String(treeCode).trim();
    const codeWithoutHash = cleanCode.replace(/^#/, '');
    const rawCode = cleanCode.replace(/[^A-Za-z0-9]/g, '');
    const intDigits = /^\d+$/.test(codeWithoutHash) ? parseInt(codeWithoutHash, 10) : null;
    const pRes = await client.query(
      `SELECT * FROM plants
       WHERE farm_id = $1
         AND (
           id::text = $2
           OR UPPER(tree_code) = UPPER($2)
           OR UPPER(tree_code) = UPPER($3)
           OR UPPER(regexp_replace(COALESCE(tree_code, ''), '[^A-Za-z0-9]', '', 'g')) = UPPER($4)
           OR ($5::int IS NOT NULL AND (id = $5::int OR CAST(NULLIF(regexp_replace(tree_code, '\\D', '', 'g'), '') AS INTEGER) = $5::int))
         )
         AND deleted_at IS NULL
       ORDER BY (CASE WHEN UPPER(tree_code) = UPPER($2) THEN 1 WHEN UPPER(tree_code) = UPPER($3) THEN 2 ELSE 3 END) ASC, id ASC
       LIMIT 1 FOR UPDATE`,
      [farmId, cleanCode, codeWithoutHash, rawCode, intDigits]
    );
    if (pRes.rows.length > 0) targetPlant = pRes.rows[0];
  }
  if (!targetPlant && treeCode) {
    const cleanCode = String(treeCode).trim();
    const newSlug = `${farmId}_${cleanCode.replace(/[^A-Za-z0-9_-]/g, '') || Date.now()}`;
    const pubUrl = generatePublicPlantUrl(farmId, null, cleanUid);
    const insertPlant = await client.query(
      `INSERT INTO plants (farm_id, tree_code, plant_type, plant_variety, health_status, is_public, latitude, longitude, nfc_uid, public_url, created_by, public_slug)
       VALUES ($1, $2, 'Sầu riêng (durian)', 'Dona', 'Tốt', true, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [farmId, cleanCode, lat, lng, cleanUid, pubUrl, userId, newSlug]
    );
    targetPlant = insertPlant.rows[0];
  }
  return targetPlant;
}

async function resolveQuickReplaceConflict(client, targetPlant, cleanUid, cleanRawUid, allowReplace, farmId, userId) {
  let replacedOldUid = null;
  if (targetPlant.nfc_uid && String(targetPlant.nfc_uid).trim().length > 0) {
    const existingTag = targetPlant.nfc_uid.trim().toUpperCase();
    const existingRawTag = existingTag.replace(/[^A-Za-z0-9]/g, '');
    if (existingTag !== cleanUid && existingRawTag !== cleanRawUid) {
      if (!allowReplace) {
        return {
          conflictPayload: {
            can_replace: true,
            conflict: true,
            tree_code: targetPlant.tree_code || targetPlant.id,
            plant_id: targetPlant.id,
            plant_type: targetPlant.plant_type,
            current_uid: targetPlant.nfc_uid,
            new_uid: cleanUid,
            error: `Cây #${targetPlant.tree_code || targetPlant.id} hiện đang gắn thẻ [${targetPlant.nfc_uid}]. Bạn có muốn THAY THẾ bằng thẻ mới này không?`
          }
        };
      }
      replacedOldUid = existingTag;
      await client.query(
        `INSERT INTO nfc_tags_inventory (farm_id, nfc_uid, status, plant_id, tagged_at, created_by)
         VALUES ($1, $2, 'revoked', NULL, NULL, $3)
         ON CONFLICT (nfc_uid)
         DO UPDATE SET status = 'revoked', plant_id = NULL, tagged_at = NULL`,
        [farmId, existingTag, userId]
      );
    }
  }
  return { replacedOldUid };
}

async function notifyQuickBindEffects(req, farmId, updatedPlant, cleanUid, replacedOldUid, lat, lng) {
  try {
    await logAuditAction(
      req.user.id,
      req.user.full_name || req.user.email,
      replacedOldUid ? 'NFC_REPLACE' : 'NFC_BIND',
      'Cây trồng',
      updatedPlant.id,
      `Gắn thẻ NFC [${cleanUid}] cho Cây #${updatedPlant.tree_code || updatedPlant.id}`,
      { old_uid: replacedOldUid },
      { nfc_uid: cleanUid, tree_code: updatedPlant.tree_code, lat, lng },
      `Gắn thẻ NFC thực địa tại trang trại #${farmId}`
    );
  } catch (_) {}

  const broadcast = req.app.get('broadcast');
  if (broadcast) broadcast('plants_updated', { plant_id: updatedPlant.id, farm_id: farmId, action: 'nfc_tagged_quick' });

  notificationDispatcher.notifyFarmEvent(farmId, {
    eventCode: replacedOldUid ? 'NFC_TAG_REPLACED' : 'NFC_TAG_ASSIGNED',
    severity: replacedOldUid ? 'warning' : 'info',
    title: replacedOldUid
      ? `Thay thế thẻ NFC cây #${updatedPlant.tree_code || updatedPlant.id}`
      : `Gắn thẻ NFC cho cây #${updatedPlant.tree_code || updatedPlant.id}`,
    message: replacedOldUid
      ? `${req.user.full_name || req.user.email} vừa thay thẻ cũ ${replacedOldUid} bằng ${cleanUid} cho cây #${updatedPlant.tree_code || updatedPlant.id}.`
      : `${req.user.full_name || req.user.email} vừa gắn thẻ NFC ${cleanUid} vào cây #${updatedPlant.tree_code || updatedPlant.id}.`,
    entityType: 'plant',
    entityId: updatedPlant.id,
    actorUserId: req.user.id,
    batchKey: replacedOldUid ? null : `nfc_assign:${farmId}:${req.user.id}`,
    batchMessage: replacedOldUid ? null : (c => `${req.user.full_name || req.user.email} vừa gắn ${c} thẻ NFC tại trang trại #${farmId}.`),
    metadata: { nfc_uid: cleanUid, old_uid: replacedOldUid || null, tree_code: updatedPlant.tree_code },
    sendEmail: false
  }).catch(() => {});
}

module.exports = {
  ensureQuickInventoryItem,
  findOrCreateQuickTargetPlant,
  resolveQuickReplaceConflict,
  notifyQuickBindEffects
};
