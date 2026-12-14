const {
  pool, invalidateAndBroadcast, normalizeGpsPayload, authorizeFarmAccess
} = require('../../routes/plants/helpers');

async function getFarmPlots(req, res) {
  try {
    const farmId = parseInt(req.params.farmId, 10);
    if (isNaN(farmId)) return res.status(400).json({ error: 'Mã trang trại không hợp lệ.' });
    const access = await authorizeFarmAccess(pool, req.user, farmId, false);
    if (!access.ok) {
      return res.status(access.status).json({ error: access.error, code: access.code });
    }
    const result = await pool.query(
      'SELECT id, farm_id, plot_code, plot_name, description, created_at FROM farm_plots WHERE farm_id = $1 ORDER BY plot_code ASC',
      [farmId]
    );
    res.json({ success: true, plots: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Lỗi server khi tải danh sách lô: ' + err.message });
  }
}

async function updatePlantGps(req, res) {
  try {
    if (req.user && req.user.sub_role === 'auditor_readonly') {
      return res.status(403).json({
        error: 'Tài khoản kiểm toán viên chỉ có quyền xem dữ liệu.',
        code: 'AUDITOR_READONLY'
      });
    }
    const plantId = parseInt(req.params.id);
    const { location } = req.body;

    const plantRes = await pool.query(
      `SELECT p.id, p.farm_id, p.tree_code, p.created_by, p.assigned_to_user_id, f.user_id as farm_owner_id
       FROM plants p
       LEFT JOIN farms f ON f.id = p.farm_id
       WHERE p.id = $1`, [plantId]
    );
    if (plantRes.rows.length === 0) return res.status(404).json({ error: 'Không tìm thấy cây trồng.' });

    const plant = plantRes.rows[0];
    const isAssigned = (req.user.farm_id && plant.farm_id && req.user.farm_id === plant.farm_id)
      || (plant.assigned_to_user_id && plant.assigned_to_user_id === req.user.id)
      || (plant.created_by && plant.created_by === req.user.id);
    if (req.user.role !== 'admin' && plant.farm_owner_id !== req.user.id && !isAssigned) {
      return res.status(403).json({ error: 'Bạn không có quyền cập nhật tọa độ cây này.' });
    }

    const gpsNorm = normalizeGpsPayload(req.body);
    if (!gpsNorm.valid) {
      return res.status(400).json({ error: gpsNorm.error });
    }
    const {
      latitude: latVal,
      longitude: lngVal,
      gps_accuracy: accVal,
      gps_altitude: altVal,
      gps_captured_at: capturedAtVal,
      gps_srid: sridVal
    } = gpsNorm.data;

    let updateQuery;
    let updateParams;
    if (location !== undefined) {
      const locVal = (location !== null && location !== '') ? String(location).trim() : null;
      updateQuery = `UPDATE plants
                     SET latitude = $1, longitude = $2, gps_accuracy = COALESCE($3, gps_accuracy),
                         gps_altitude = COALESCE($4, gps_altitude), gps_captured_at = COALESCE($5::timestamptz, gps_captured_at),
                         gps_srid = $6, location = $7, updated_at = NOW()
                     WHERE id = $8
                     RETURNING id, tree_code, public_slug, nfc_uid, public_url, farm_id, latitude, longitude, gps_accuracy, gps_altitude, gps_captured_at, gps_srid, location`;
      updateParams = [latVal, lngVal, accVal, altVal, capturedAtVal, sridVal, locVal, plantId];
    } else {
      updateQuery = `UPDATE plants
                     SET latitude = $1, longitude = $2, gps_accuracy = COALESCE($3, gps_accuracy),
                         gps_altitude = COALESCE($4, gps_altitude), gps_captured_at = COALESCE($5::timestamptz, gps_captured_at),
                         gps_srid = $6, updated_at = NOW()
                     WHERE id = $7
                     RETURNING id, tree_code, public_slug, nfc_uid, public_url, farm_id, latitude, longitude, gps_accuracy, gps_altitude, gps_captured_at, gps_srid, location`;
      updateParams = [latVal, lngVal, accVal, altVal, capturedAtVal, sridVal, plantId];
    }

    const updated = await pool.query(updateQuery, updateParams);

    await invalidateAndBroadcast('plants_updated', {
      plant_id: plantId,
      farm_id: updated.rows[0].farm_id || plant.farm_id,
      action: 'gps_updated'
    }, ['farms_', 'plants_']);

    try {
      const { notifyFarmEvent } = require('../../services/notificationDispatcher');
      const gpsFarmId = updated.rows[0].farm_id || plant.farm_id;
      if (gpsFarmId) {
        notifyFarmEvent(gpsFarmId, {
          eventCode: 'PLANT_GPS_UPDATED',
          severity: 'info',
          title: `Cập nhật GPS cây #${plant.tree_code || plantId}`,
          message: `${req.user.full_name || req.user.email} vừa cập nhật tọa độ/vị trí cây #${plant.tree_code || plantId}.`,
          entityType: 'plant',
          entityId: plantId,
          actorUserId: req.user.id,
          sendEmail: false
        }).catch(() => {});
      }
    } catch (_) {}

    let msg = 'Đã cập nhật vị trí cho cây thành công.';
    if (latVal !== null && lngVal !== null) {
      msg = `Đã lưu tọa độ GPS (${latVal.toFixed(6)}, ${lngVal.toFixed(6)}) cho cây #${plant.tree_code || plantId}`;
    } else if (location !== undefined && location) {
      msg = `Đã lưu vị trí "${location}" cho cây #${plant.tree_code || plantId}`;
    } else if (latVal === null && lngVal === null) {
      msg = `Đã xóa tọa độ GPS của cây #${plant.tree_code || plantId}`;
    }

    res.json({ success: true, plant: updated.rows[0], message: msg });
  } catch (err) {
    console.error('GPS update error:', err);
    res.status(500).json({ error: 'Lỗi server khi cập nhật GPS: ' + err.message });
  }
}

module.exports = {
  getFarmPlots,
  updatePlantGps
};
