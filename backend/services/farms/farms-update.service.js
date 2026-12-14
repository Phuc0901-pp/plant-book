const pool = require('../../config/db');
const { delCacheByPattern } = require('../../config/redis');
const { normalizeGpsPayload, validateGeoJsonPolygon } = require('../../utils/geoIsoValidator');

async function updateFarm(req, res) {
  try {
    const farmId = req.params.id;
    const farmCheck = await pool.query('SELECT * FROM farms WHERE id = $1', [farmId]);
    if (farmCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Không tìm thấy trang trại.' });
    }
    const farm = farmCheck.rows[0];

    const isRestrictedFarmRole = req.user.role !== 'admin' && ['care_worker', 'auditor_readonly'].includes(req.user.sub_role);
    const isOwner = farm.user_id === req.user.id || (!isRestrictedFarmRole && req.user.farm_id && req.user.farm_id === farm.id && req.user.sub_role === 'manager');
    if (req.user.role !== 'admin' && !isOwner) {
      return res.status(403).json({ error: 'Bạn không có quyền chỉnh sửa trang trại này.' });
    }

    const {
      name, description, polygon_coordinates, area, total_plants, user_id, latitude, longitude,
      puc_code, vietgap_cert_number, vietgap_cert_date, vietgap_cert_org
    } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Tên trang trại là bắt buộc.' });
    }

    let finalCoords = polygon_coordinates;
    if (polygon_coordinates !== undefined) {
      const polyCheck = validateGeoJsonPolygon(polygon_coordinates);
      if (!polyCheck.valid) {
        return res.status(400).json({ error: polyCheck.error });
      }
      finalCoords = polyCheck.value;
    }
    if ((latitude && longitude) || (!polygon_coordinates && latitude && longitude)) {
      const gpsNorm = normalizeGpsPayload({ latitude, longitude });
      if (!gpsNorm.valid) {
        return res.status(400).json({ error: gpsNorm.error });
      }
      if (gpsNorm.hasCoordinates) {
        finalCoords = [[gpsNorm.data.longitude, gpsNorm.data.latitude]];
      }
    }

    const assignedUserId = (req.user.role === 'admin' && user_id !== undefined) ? user_id : farm.user_id;
    const parsedArea = area !== undefined && area !== null && area !== '' ? parseFloat(area) : farm.area;
    const parsedTotalPlants = total_plants !== undefined && total_plants !== null && total_plants !== '' ? parseInt(total_plants) : farm.total_plants;
    const coordsJson = finalCoords ? JSON.stringify(finalCoords) : JSON.stringify(farm.polygon_coordinates);

    const result = await pool.query(`
      UPDATE farms
      SET name = $1, description = $2, polygon_coordinates = $3, area = $4, total_plants = $5, user_id = $6,
          puc_code = $7, vietgap_cert_number = $8, vietgap_cert_date = $9, vietgap_cert_org = $10, updated_at = NOW()
      WHERE id = $11
      RETURNING *
    `, [
      name.trim(),
      description || '',
      coordsJson,
      parsedArea,
      parsedTotalPlants,
      assignedUserId,
      puc_code !== undefined ? (puc_code ? puc_code.trim() : null) : farm.puc_code,
      vietgap_cert_number !== undefined ? (vietgap_cert_number ? vietgap_cert_number.trim() : null) : farm.vietgap_cert_number,
      vietgap_cert_date !== undefined ? (vietgap_cert_date || null) : farm.vietgap_cert_date,
      vietgap_cert_org !== undefined ? (vietgap_cert_org ? vietgap_cert_org.trim() : null) : farm.vietgap_cert_org,
      farmId
    ]);

    if (assignedUserId) {
      try {
        await pool.query('UPDATE users SET farm_id = $1 WHERE id = $2', [farmId, assignedUserId]);
      } catch (_) {}
    }

    await delCacheByPattern('farms_');
    await delCacheByPattern('plants_');

    const broadcast = req.app.get('broadcast');
    if (broadcast) broadcast('farms_updated');

    res.json({
      success: true,
      message: 'Cập nhật thông tin trang trại thành công!',
      farm: result.rows[0]
    });
  } catch (err) {
    console.error('Error updating farm:', err);
    res.status(500).json({ error: 'Lỗi server khi cập nhật trang trại: ' + err.message });
  }
}

module.exports = { updateFarm };
