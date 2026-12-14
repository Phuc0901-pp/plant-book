const {
  pool, authorizeFarmAccess, formatStandardNfcUid,
  syncPlantNfcToInventory, ensureNfcInventoryColumns, reconcileFarmNfcInventory
} = require('../../routes/plants/helpers');
const {
  authorizeFarmMember, fetchFarmInventory, buildInventoryStats, broadcastPlantsUpdated
} = require('./nfc-helpers.service');

async function getInventory(req, res) {
  try {
    const authCheck = await authorizeFarmMember(pool, req.user, req.params.farmId, 'Không có quyền truy cập kho thẻ của trang trại này.');
    if (!authCheck.ok) {
      return res.status(authCheck.status).json({ error: authCheck.error });
    }
    const farmId = authCheck.farmId;

    await ensureNfcInventoryColumns(pool);
    try {
      await reconcileFarmNfcInventory(pool, farmId);
    } catch (reconcileErr) {
      console.warn('reconcileFarmNfcInventory non-fatal warning:', reconcileErr.message);
    }

    const rows = await fetchFarmInventory(pool, farmId, true);
    const stats = buildInventoryStats(rows);
    res.json({ success: true, stats, items: rows, tags: rows });
  } catch (err) {
    console.error('Error fetching NFC inventory:', err);
    res.status(500).json({ error: 'Lỗi server khi tải danh sách kho thẻ: ' + (err.message || 'Lỗi không xác định') });
  }
}

async function syncInventory(req, res) {
  try {
    const authCheck = await authorizeFarmMember(pool, req.user, req.params.farmId, 'Không có quyền đồng bộ kho thẻ của trang trại này.');
    if (!authCheck.ok) {
      return res.status(authCheck.status).json({ error: authCheck.error });
    }
    const farmId = authCheck.farmId;

    await ensureNfcInventoryColumns(pool);
    await reconcileFarmNfcInventory(pool, farmId);

    const rows = await fetchFarmInventory(pool, farmId, true);
    const stats = buildInventoryStats(rows);
    broadcastPlantsUpdated(req, { farm_id: farmId, action: 'nfc_inventory_synced' });

    res.json({
      success: true,
      stats,
      items: rows,
      tags: rows,
      message: `Đã đồng bộ kho thẻ NFC với dữ liệu cây trồng của trang trại (${stats.total} thẻ, ${stats.assigned} đã gắn cây).`
    });
  } catch (err) {
    console.error('Error syncing NFC inventory:', err);
    res.status(500).json({ error: 'Lỗi server khi đồng bộ kho thẻ NFC: ' + (err.message || 'Lỗi không xác định') });
  }
}

async function batchAddInventory(req, res) {
  const client = await pool.connect();
  try {
    const farmAccess = await authorizeFarmAccess(client, req.user, req.params.farmId, true);
    if (!farmAccess.ok) {
      return res.status(farmAccess.status).json({ error: farmAccess.error, code: farmAccess.code });
    }
    const farmId = farmAccess.farm.id;
    const { uids, uid } = req.body;
    const rawList = Array.isArray(uids) ? uids : (uid ? [uid] : []);
    if (rawList.length === 0) {
      return res.status(400).json({ error: 'Vui lòng cung cấp ít nhất 1 mã thẻ NFC.' });
    }

    await client.query('BEGIN');
    const added = [];
    const duplicates = [];

    for (const rawUid of rawList) {
      if (!rawUid || typeof rawUid !== 'string') continue;
      const cleanUid = formatStandardNfcUid(rawUid);
      if (!cleanUid) continue;

      const existing = await client.query(
        `SELECT id, farm_id, status, plant_id FROM nfc_tags_inventory WHERE UPPER(REPLACE(nfc_uid, ':', '')) = UPPER(REPLACE($1, ':', ''))`,
        [cleanUid]
      );
      if (existing.rows.length > 0) {
        duplicates.push({ uid: cleanUid, reason: 'Mã thẻ đã tồn tại trong kho thẻ.' });
        continue;
      }

      const existingPlant = await client.query(
        `SELECT id, tree_code, farm_id, latitude, longitude FROM plants WHERE UPPER(REPLACE(nfc_uid, ':', '')) = UPPER(REPLACE($1, ':', '')) AND deleted_at IS NULL`,
        [cleanUid]
      );
      if (existingPlant.rows.length > 0) {
        const ep = existingPlant.rows[0];
        const syncedRow = await syncPlantNfcToInventory(client, {
          nfcUid: cleanUid,
          farmId: ep.farm_id || farmId,
          plantId: ep.id,
          userId: req.user.id,
          lat: ep.latitude,
          lng: ep.longitude
        });
        if (syncedRow) added.push(syncedRow);
        duplicates.push({ uid: cleanUid, reason: `Thẻ đã được gán cho cây #${ep.tree_code || ep.id} (Đã tự động đồng bộ vào kho thẻ)` });
        continue;
      }

      const insertRes = await client.query(
        `INSERT INTO nfc_tags_inventory (farm_id, nfc_uid, status, created_by, updated_at)
         VALUES ($1, $2, 'unassigned', $3, NOW()) RETURNING *`,
        [farmId, cleanUid, req.user.id]
      );
      added.push(insertRes.rows[0]);
    }

    await client.query('COMMIT');
    if (rawList.length === 1 && duplicates.length > 0 && added.length === 0) {
      return res.status(409).json({
        error: `Thẻ ${duplicates[0].uid} bị trùng: ${duplicates[0].reason}`,
        duplicate: duplicates[0]
      });
    }

    res.status(201).json({
      success: true,
      added_count: added.length,
      duplicate_count: duplicates.length,
      added,
      duplicates,
      message: `Đã thêm thành công ${added.length} thẻ NFC vào kho của trang trại.${duplicates.length > 0 ? ` (${duplicates.length} thẻ bị trùng)` : ''}`
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error batch adding NFC inventory:', err);
    res.status(500).json({ error: 'Lỗi server khi nhập kho thẻ NFC: ' + err.message });
  } finally {
    client.release();
  }
}

module.exports = { getInventory, syncInventory, batchAddInventory };
