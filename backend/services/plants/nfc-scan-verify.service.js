const { pool, nfcSecurity, notificationDispatcher } = require('../../routes/plants/helpers');
const emailService = require('../emailService');

async function dispatchScanSecurityAlert(client, plant, verification) {
  try {
    const ownerRes = await client.query(`
      SELECT u.phone, u.full_name, u.email
      FROM farms f
      JOIN users u ON u.id = f.user_id
      WHERE f.id = $1
    `, [plant.farm_id]);

    const ownerEmail = ownerRes.rows[0]?.email;
    emailService.sendSecurityAlertEmail({
      email: ownerEmail,
      farmName: plant.farm_name,
      treeCode: plant.tree_code || plant.id,
      distance: verification.distanceMeters,
      reason: verification.message,
      severity: verification.severity
    }).catch(e => console.warn('Email alert non-blocking error:', e.message));

    notificationDispatcher.notifyFarmEvent(plant.farm_id, {
      eventCode: 'NFC_SECURITY_ALERT',
      severity: 'danger',
      title: `Cảnh báo an ninh NFC #${plant.tree_code || plant.id}`,
      message: `${verification.message} (Nông trại: ${plant.farm_name || plant.farm_id}).`,
      entityType: 'plant',
      entityId: plant.id,
      includeAdmins: true,
      sendEmail: false
    }).catch(() => {});
  } catch (alertErr) {
    console.warn('Failed to query farm owner for email security alert:', alertErr.message);
  }
}

async function verifyScan(req, res) {
  const client = await pool.connect();
  try {
    const { nfc_uid, plant_id, counter, token, latitude, longitude, user_id } = req.body;
    const cleanUid = nfcSecurity.normalizeNfcUid(nfc_uid);

    if (!cleanUid && !plant_id) {
      return res.status(400).json({
        isValid: false,
        error: 'Vui lòng cung cấp mã thẻ NFC hoặc ID cây trồng để xác thực.'
      });
    }

    const plantQuery = cleanUid
      ? `SELECT p.*, f.name as farm_name, COALESCE(p.geofence_radius_meters, f.geofence_radius_meters, 8.0) as allowed_radius
         FROM plants p LEFT JOIN farms f ON f.id = p.farm_id WHERE UPPER(p.nfc_uid) = UPPER($1)`
      : `SELECT p.*, f.name as farm_name, COALESCE(p.geofence_radius_meters, f.geofence_radius_meters, 8.0) as allowed_radius
         FROM plants p LEFT JOIN farms f ON f.id = p.farm_id WHERE p.id = $1`;
    const plantParams = cleanUid ? [cleanUid] : [parseInt(plant_id)];

    const plantRes = await client.query(plantQuery, plantParams);
    if (plantRes.rows.length === 0) {
      const invTag = cleanUid ? await client.query('SELECT * FROM nfc_tags_inventory WHERE UPPER(nfc_uid) = UPPER($1)', [cleanUid]) : { rows: [] };
      if (invTag.rows.length > 0) {
        return res.status(404).json({
          isValid: false,
          status: 'UNASSIGNED_TAG',
          severity: 'WARNING',
          message: `Thẻ NFC [${cleanUid}] đã nhập kho nhưng chưa được gán cho cây nào.`,
          tag: invTag.rows[0]
        });
      }
      return res.status(404).json({
        isValid: false,
        status: 'TAG_NOT_FOUND',
        severity: 'CRITICAL',
        message: 'Không tìm thấy thông tin cây trồng hoặc thẻ NFC chưa được khai báo.'
      });
    }

    const plant = plantRes.rows[0];
    const tagRes = await client.query(
      'SELECT * FROM nfc_tags_inventory WHERE UPPER(nfc_uid) = UPPER($1)',
      [cleanUid || plant.nfc_uid]
    );
    const tagInfo = tagRes.rows[0] || {};

    const verification = nfcSecurity.verifyNtag213Scan({
      uid: cleanUid || plant.nfc_uid,
      plantId: plant.id,
      counter,
      lastCounter: tagInfo.last_counter || 0,
      token,
      currentLat: latitude,
      currentLng: longitude,
      plantLat: plant.latitude,
      plantLng: plant.longitude,
      geofenceRadius: plant.allowed_radius || 8.0
    });

    const scannedLat = latitude !== undefined && latitude !== null ? parseFloat(latitude) : null;
    const scannedLng = longitude !== undefined && longitude !== null ? parseFloat(longitude) : null;
    const plantLat = plant.latitude !== null ? parseFloat(plant.latitude) : null;
    const plantLng = plant.longitude !== null ? parseFloat(plant.longitude) : null;

    await client.query(`
      INSERT INTO nfc_security_audit_logs (
        farm_id, plant_id, nfc_uid, scanned_counter, last_counter,
        scanned_lat, scanned_lng, plant_lat, plant_lng, distance_meters,
        status, severity, notes, scanned_by
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
    `, [
      plant.farm_id, plant.id, cleanUid || plant.nfc_uid || '',
      counter ? parseInt(counter, 10) : null, tagInfo.last_counter || 0,
      scannedLat, scannedLng, plantLat, plantLng,
      verification.distanceMeters, verification.status, verification.severity,
      verification.message, user_id ? parseInt(user_id, 10) : null
    ]);

    if (verification.isValid && cleanUid) {
      const nextCounter = counter !== undefined && counter !== null
        ? parseInt(counter, 10)
        : (tagInfo.last_counter || 0) + 1;
      await client.query(`
        UPDATE nfc_tags_inventory
        SET last_counter = $1, last_scanned_lat = $2, last_scanned_lng = $3, last_scanned_at = NOW()
        WHERE UPPER(nfc_uid) = UPPER($4)
      `, [nextCounter, scannedLat, scannedLng, cleanUid]);
    } else if (!verification.isValid) {
      await dispatchScanSecurityAlert(client, plant, verification);
    }

    return res.json({
      ...verification,
      plant: {
        id: plant.id,
        farm_id: plant.farm_id,
        farm_name: plant.farm_name,
        tree_code: plant.tree_code,
        public_slug: plant.public_slug,
        latitude: plant.latitude,
        longitude: plant.longitude,
        geofence_radius_meters: plant.allowed_radius || 8.0
      }
    });
  } catch (err) {
    console.error('NFC verify scan error:', err);
    res.status(500).json({ isValid: false, error: 'Lỗi server khi xác thực thẻ: ' + err.message });
  } finally {
    client.release();
  }
}

module.exports = { verifyScan };
