const { pool, generatePublicPlantUrl, formatStandardNfcUid } = require('../../routes/plants/helpers');
const { authorizeFarmMember, broadcastPlantsUpdated } = require('./nfc-helpers.service');

async function findPlantForImportItem(client, farmId, item) {
  if (item.plant_id && !isNaN(parseInt(item.plant_id))) {
    const pRes = await client.query(
      'SELECT id, tree_code, nfc_uid, latitude, longitude FROM plants WHERE id = $1 AND farm_id = $2',
      [parseInt(item.plant_id), farmId]
    );
    if (pRes.rows.length > 0) return pRes.rows[0];
  }
  if (item.tree_code) {
    const rawCode = String(item.tree_code).trim();
    const cleanCode = rawCode.replace(/^cây\s*#/i, '').replace(/^#/i, '').trim();
    const pRes = await client.query(
      `SELECT id, tree_code, nfc_uid, latitude, longitude FROM plants
       WHERE farm_id = $1 AND (UPPER(tree_code) = UPPER($2) OR UPPER(tree_code) = UPPER($3) OR id::text = $3)
       LIMIT 1`,
      [farmId, rawCode, cleanCode]
    );
    if (pRes.rows.length > 0) return pRes.rows[0];
  }
  return null;
}

function parseImportCoords(item, updateGps) {
  if (!updateGps || item.latitude == null || item.longitude == null) return { lat: null, lng: null };
  const parsedLat = parseFloat(item.latitude);
  const parsedLng = parseFloat(item.longitude);
  if (!isNaN(parsedLat) && !isNaN(parsedLng) && Math.abs(parsedLat) <= 90 && Math.abs(parsedLng) <= 180 && (parsedLat !== 0 || parsedLng !== 0)) {
    return { lat: parsedLat, lng: parsedLng };
  }
  return { lat: null, lng: null };
}

async function assignImportedTagToPlant(client, farmId, tagId, cleanUid, plant, updateGps, item) {
  const targetPlantId = plant.id;
  const publicUrl = generatePublicPlantUrl(farmId, targetPlantId, cleanUid);
  const { lat, lng } = parseImportCoords(item, updateGps);
  let gpsUpdated = false;

  if (lat !== null && lng !== null) {
    await client.query(
      `UPDATE plants SET nfc_uid = $1, latitude = $2, longitude = $3, public_url = $4, updated_at = NOW() WHERE id = $5`,
      [cleanUid, lat, lng, publicUrl, targetPlantId]
    );
    gpsUpdated = true;
  } else {
    await client.query(
      `UPDATE plants SET nfc_uid = $1, public_url = $2, updated_at = NOW() WHERE id = $3`,
      [cleanUid, publicUrl, targetPlantId]
    );
  }

  await client.query(
    `UPDATE nfc_tags_inventory
     SET farm_id = $1, status = 'assigned', plant_id = $2, assigned_at = COALESCE(assigned_at, NOW()), tagged_at = NOW(), updated_at = NOW()
     WHERE id = $3`,
    [farmId, targetPlantId, tagId]
  );

  return { gpsUpdated };
}

async function importInventory(req, res) {
  const client = await pool.connect();
  try {
    const authCheck = await authorizeFarmMember(client, req.user, req.params.farmId, 'Không có quyền import kho thẻ của trang trại này.');
    if (!authCheck.ok) {
      return res.status(authCheck.status).json({ error: authCheck.error });
    }
    const farmId = authCheck.farmId;

    const { items, auto_assign = true, update_gps = true } = req.body;
    const rawList = Array.isArray(items) ? items : [];
    if (rawList.length === 0) {
      return res.status(400).json({ error: 'Dữ liệu import rỗng hoặc không đúng định dạng.' });
    }

    await client.query('BEGIN');
    let addedCount = 0;
    let assignedCount = 0;
    let gpsUpdatedCount = 0;
    const duplicates = [];

    for (const item of rawList) {
      if (!item) continue;
      const rawUid = typeof item === 'string' ? item : item.uid;
      if (!rawUid || typeof rawUid !== 'string') continue;
      const cleanUid = formatStandardNfcUid(rawUid);
      if (!cleanUid) continue;

      const existingTag = await client.query(
        `SELECT id, farm_id, status, plant_id FROM nfc_tags_inventory WHERE UPPER(REPLACE(nfc_uid, ':', '')) = UPPER(REPLACE($1, ':', ''))`,
        [cleanUid]
      );

      let tagId = null;
      if (existingTag.rows.length > 0) {
        const existing = existingTag.rows[0];
        if (existing.farm_id !== farmId && existing.farm_id !== null) {
          duplicates.push({ uid: cleanUid, reason: `Thẻ đã thuộc trang trại khác (#${existing.farm_id})` });
          continue;
        }
        tagId = existing.id;
        duplicates.push({ uid: cleanUid, reason: 'Thẻ đã có sẵn trong kho trang trại này.' });
      } else {
        const insertRes = await client.query(
          `INSERT INTO nfc_tags_inventory (farm_id, nfc_uid, status, created_by, updated_at)
           VALUES ($1, $2, 'unassigned', $3, NOW()) RETURNING id`,
          [farmId, cleanUid, req.user.id]
        );
        tagId = insertRes.rows[0].id;
        addedCount++;
      }

      if (auto_assign && (item.tree_code || item.plant_id)) {
        const plant = await findPlantForImportItem(client, farmId, item);
        if (plant) {
          const { gpsUpdated } = await assignImportedTagToPlant(client, farmId, tagId, cleanUid, plant, update_gps, item);
          if (gpsUpdated) gpsUpdatedCount++;
          assignedCount++;
        }
      }
    }

    await client.query('COMMIT');
    broadcastPlantsUpdated(req, { farm_id: farmId, action: 'nfc_imported' });

    res.json({
      success: true,
      total_processed: rawList.length,
      added_count: addedCount,
      assigned_count: assignedCount,
      gps_updated_count: gpsUpdatedCount,
      duplicate_count: duplicates.length,
      duplicates,
      message: `Đã nhập thành công ${addedCount} thẻ mới vào kho.${assignedCount > 0 ? ` Đã tự động gán cho ${assignedCount} cây trồng.` : ''}${gpsUpdatedCount > 0 ? ` Cập nhật ${gpsUpdatedCount} tọa độ GPS.` : ''}${duplicates.length > 0 ? ` (${duplicates.length} thẻ trùng đã bỏ qua)` : ''}`
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error importing NFC inventory:', err);
    res.status(500).json({ error: 'Lỗi server khi import kho thẻ: ' + err.message });
  } finally {
    client.release();
  }
}

module.exports = { importInventory };
