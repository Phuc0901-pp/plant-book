const {
  normalizeGpsPayload, authorizePlantAccess, formatStandardNfcUid, syncPlantNfcToInventory
} = require('../../routes/plants/helpers');

async function syncSingleFieldMutation(db, req, mut, mutUuid, pid) {
  const access = await authorizePlantAccess(db, req.user, pid, true);
  if (!access.ok) {
    return {
      rejected: {
        client_uuid: mutUuid,
        plant_id: pid,
        code: access.code || 'PLANT_ACCESS_DENIED',
        error: access.error || 'Không có quyền cập nhật cây này.'
      }
    };
  }

  const mType = mut.mutation_type
    || (mut.nfc_uid ? 'nfc_assign' : null)
    || (mut.health_status !== undefined && mut.health_status !== null ? 'health_update' : null)
    || ((mut.latitude !== undefined && mut.latitude !== null) || (mut.longitude !== undefined && mut.longitude !== null) ? 'gps_update' : null)
    || (mut.location !== undefined ? 'location_update' : null);

  const gpsNorm = normalizeGpsPayload(mut);
  if (!gpsNorm.valid) {
    return {
      rejected: {
        client_uuid: mutUuid,
        plant_id: pid,
        code: 'INVALID_GPS_ISO19115',
        error: gpsNorm.error
      }
    };
  }

  if (mType === 'gps_update') {
    if (!gpsNorm.hasCoordinates) {
      return {
        rejected: {
          client_uuid: mutUuid,
          plant_id: pid,
          code: 'INVALID_GPS_ISO19115',
          error: 'Thiếu cặp tọa độ GPS WGS 84 hợp lệ.'
        }
      };
    }
    await db.query(
      `UPDATE plants
       SET latitude = $1, longitude = $2,
           gps_accuracy = COALESCE($3, gps_accuracy),
           gps_altitude = COALESCE($4, gps_altitude),
           gps_captured_at = COALESCE($5::timestamptz, gps_captured_at),
           gps_srid = COALESCE($6, gps_srid),
           updated_at = NOW()
       WHERE id = $7`,
      [
        gpsNorm.data.latitude, gpsNorm.data.longitude, gpsNorm.data.gps_accuracy,
        gpsNorm.data.gps_altitude, gpsNorm.data.gps_captured_at, gpsNorm.data.gps_srid, pid
      ]
    );
    return { synced: true };
  }

  if (mType === 'location_update') {
    await db.query(
      `UPDATE plants
       SET location = COALESCE($1, location),
           latitude = COALESCE($2, latitude),
           longitude = COALESCE($3, longitude),
           updated_at = NOW()
       WHERE id = $4`,
      [
        mut.location || null,
        gpsNorm.hasCoordinates ? gpsNorm.data.latitude : null,
        gpsNorm.hasCoordinates ? gpsNorm.data.longitude : null,
        pid
      ]
    );
    return { synced: true };
  }

  if (mType === 'nfc_assign') {
    const cleanUid = mut.nfc_uid ? formatStandardNfcUid(mut.nfc_uid) : null;
    if (!cleanUid) {
      return {
        rejected: {
          client_uuid: mutUuid,
          plant_id: pid,
          code: 'INVALID_NFC_UID',
          error: 'Mã NFC UID không hợp lệ.'
        }
      };
    }
    const upPlantRes = await db.query(
      `UPDATE plants
       SET nfc_uid = $1,
           latitude = COALESCE($2, latitude),
           longitude = COALESCE($3, longitude),
           updated_at = NOW()
       WHERE id = $4
       RETURNING id, farm_id, latitude, longitude`,
      [
        cleanUid,
        gpsNorm.hasCoordinates ? gpsNorm.data.latitude : null,
        gpsNorm.hasCoordinates ? gpsNorm.data.longitude : null,
        pid
      ]
    );
    if (upPlantRes.rows[0]) {
      await syncPlantNfcToInventory(db, {
        nfcUid: cleanUid,
        farmId: upPlantRes.rows[0].farm_id,
        plantId: pid,
        userId: req.user.id,
        lat: upPlantRes.rows[0].latitude,
        lng: upPlantRes.rows[0].longitude
      }).catch(() => {});
    }
    return { synced: true };
  }

  if (mType === 'health_update') {
    await db.query(`UPDATE plants SET health_status = $1, updated_at = NOW() WHERE id = $2`, [String(mut.health_status).trim(), pid]);
    return { synced: true };
  }

  return {
    rejected: {
      client_uuid: mutUuid,
      plant_id: pid,
      code: 'INVALID_MUTATION_TYPE',
      error: 'Loại thao tác thực địa không được hỗ trợ.'
    }
  };
}

module.exports = { syncSingleFieldMutation };
