const {
  pool, nfcSecurity, authorizeFarmAccess, authorizePlantAccess,
  generatePublicPlantUrl, formatStandardNfcUid, syncPlantNfcToInventory
} = require('../../routes/plants/helpers');
const { broadcastPlantsUpdated } = require('./nfc-helpers.service');

async function provisionNtag213(req, res) {
  try {
    const plantAccess = await authorizePlantAccess(pool, req.user, req.params.id, true);
    if (!plantAccess.ok) {
      return res.status(plantAccess.status).json({ error: plantAccess.error, code: plantAccess.code });
    }
    const plantId = plantAccess.plant.id;
    const plantRes = await pool.query('SELECT id, farm_id, tree_code, nfc_uid, latitude, longitude FROM plants WHERE id = $1', [plantId]);
    if (plantRes.rows.length === 0) {
      return res.status(404).json({ error: 'Không tìm thấy cây trồng.' });
    }
    const plant = plantRes.rows[0];

    const targetUid = req.body.nfc_uid ? req.body.nfc_uid.trim() : plant.nfc_uid;
    if (!targetUid) {
      return res.status(400).json({ error: 'Vui lòng cung cấp mã thẻ NFC (nfc_uid) để tạo cấu hình NTAG213.' });
    }

    const mirrorConfig = nfcSecurity.buildNtag213MirrorConfig({
      farmId: plant.farm_id,
      plantId: plant.id,
      uid: targetUid
    });

    res.json({
      success: true,
      plant: {
        id: plant.id,
        tree_code: plant.tree_code,
        farm_id: plant.farm_id,
        latitude: plant.latitude,
        longitude: plant.longitude
      },
      provisioning: mirrorConfig
    });
  } catch (err) {
    console.error('Provision NTAG213 error:', err);
    res.status(500).json({ error: 'Lỗi server: ' + err.message });
  }
}

async function getSecurityLogs(req, res) {
  try {
    const farmAccess = await authorizeFarmAccess(pool, req.user, req.params.farmId, false);
    if (!farmAccess.ok) {
      return res.status(farmAccess.status).json({ error: farmAccess.error, code: farmAccess.code });
    }
    const farmId = farmAccess.farm.id;
    const limit = Math.min(parseInt(req.query.limit) || 50, 100);
    const logs = await pool.query(`
      SELECT l.*, p.tree_code, u.full_name as scanned_by_name, u.email as scanned_by_email
      FROM nfc_security_audit_logs l
      LEFT JOIN plants p ON p.id = l.plant_id
      LEFT JOIN users u ON u.id = l.scanned_by
      WHERE l.farm_id = $1
      ORDER BY l.created_at DESC
      LIMIT $2
    `, [farmId, limit]);

    res.json({ success: true, count: logs.rows.length, logs: logs.rows });
  } catch (err) {
    console.error('Fetch security logs error:', err);
    res.status(500).json({ error: 'Lỗi server khi tải nhật ký an ninh: ' + err.message });
  }
}

async function verifyWrite(req, res) {
  const client = await pool.connect();
  try {
    const { plant_id, nfc_uid, written_url } = req.body;
    if (!plant_id) {
      return res.status(400).json({ error: 'Mã cây trồng là bắt buộc.' });
    }

    const plantAccess = await authorizePlantAccess(client, req.user, plant_id, true);
    if (!plantAccess.ok) {
      return res.status(plantAccess.status).json({ error: plantAccess.error, code: plantAccess.code });
    }
    const cleanPlantId = plantAccess.plant.id;
    const cleanUid = nfc_uid && String(nfc_uid).trim() ? formatStandardNfcUid(nfc_uid) : null;

    await client.query('BEGIN');

    let updatedPlant = null;
    if (cleanUid) {
      const plantRes = await client.query(
        `SELECT id, farm_id, tree_code, nfc_uid, latitude, longitude FROM plants WHERE id = $1`,
        [cleanPlantId]
      );

      if (plantRes.rows.length > 0) {
        const p = plantRes.rows[0];
        const newPublicUrl = written_url || generatePublicPlantUrl(p.farm_id, p.id, cleanUid);

        const upRes = await client.query(
          `UPDATE plants SET nfc_uid = $1, public_url = $2, updated_at = NOW()
           WHERE id = $3 RETURNING id, farm_id, tree_code, nfc_uid, public_url, latitude, longitude`,
          [cleanUid, newPublicUrl, cleanPlantId]
        );
        updatedPlant = upRes.rows[0];

        await syncPlantNfcToInventory(client, {
          nfcUid: cleanUid,
          farmId: p.farm_id,
          plantId: cleanPlantId,
          oldUid: p.nfc_uid,
          userId: req.user.id,
          lat: p.latitude,
          lng: p.longitude
        });
      }
    }

    await client.query(`
      INSERT INTO user_activities (user_id, activity_type, description)
      VALUES ($1, 'Ghi Thẻ NFC Thành Công', $2)
    `, [req.user.id, `Đã ghi thành công URL [${written_url || 'N/A'}] vào thẻ NFC [${cleanUid || 'N/A'}] cho Cây #${cleanPlantId}`]);

    await client.query('COMMIT');

    try {
      broadcastPlantsUpdated(req, { plant_id: cleanPlantId, farm_id: updatedPlant?.farm_id, nfc_uid: cleanUid, action: 'nfc_verified' });
    } catch (_) {}

    res.json({
      success: true,
      message: cleanUid
        ? `Đã cập nhật mã thẻ NFC ${cleanUid} vào Cây #${cleanPlantId} thành công!`
        : 'Đã xác nhận ghi thẻ NFC thành công!',
      plant: updatedPlant,
      nfc_uid: cleanUid,
      verified_at: new Date()
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Error verifying NFC write:', err);
    res.status(500).json({ error: 'Lỗi server khi xác thực ghi thẻ: ' + err.message });
  } finally {
    client.release();
  }
}

module.exports = { provisionNtag213, getSecurityLogs, verifyWrite };
