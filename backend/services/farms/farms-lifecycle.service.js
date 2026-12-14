const pool = require('../../config/db');
const { delCacheByPattern } = require('../../config/redis');
const { normalizeAreaToSquareMeters } = require('../unitConversionService');

async function selfInitFarm(req, res) {
  const client = await pool.connect();
  try {
    const { name, description, latitude, longitude, area, total_plants, plant_count } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Tên trang trại là bắt buộc.' });
    }

    const isNormalUser = req.user.role !== 'admin' && req.user.account_tier !== 'pro';
    if (isNormalUser) {
      const existingFarmsCount = await pool.query(
        'SELECT COUNT(*)::int as count FROM farms WHERE (user_id = $1 OR created_by = $1) AND is_deleted IS NOT TRUE',
        [req.user.id]
      );
      if (existingFarmsCount.rows[0].count >= 1) {
        return res.status(403).json({
          error: '🔒 Tài khoản Nông hộ NORMAL chỉ được tạo tối đa 1 Trang trại. Vui lòng nâng cấp tài khoản PRO 👑 để sở hữu nhiều trang trại!',
          require_pro: true
        });
      }
    }

    const lat = latitude ? parseFloat(latitude) : null;
    const lng = longitude ? parseFloat(longitude) : null;
    const rawAreaNum = parseFloat(area);
    const areaUnit = req.body.area_unit || (Number.isFinite(rawAreaNum) && rawAreaNum > 0 && rawAreaNum <= 50 ? 'ha' : 'm2');
    const farmArea = Number.isFinite(rawAreaNum) && rawAreaNum > 0
      ? Math.round(normalizeAreaToSquareMeters(rawAreaNum, areaUnit))
      : null;
    const countVal = parseInt(total_plants || plant_count) || 0;

    const polygonCoords = (lat && lng) ? [[lat, lng]] : [];

    await client.query('BEGIN');

    const farmRes = await client.query(`
      INSERT INTO farms (name, description, polygon_coordinates, area, total_plants, created_by, user_id)
      VALUES ($1, $2, $3, $4, $5, $6, $6)
      RETURNING *
    `, [name.trim(), description || '', JSON.stringify(polygonCoords), farmArea, countVal, req.user.id]);

    const newFarm = farmRes.rows[0];

    await client.query('UPDATE users SET farm_id = $1 WHERE id = $2', [newFarm.id, req.user.id]);

    await client.query('COMMIT');

    await delCacheByPattern('farms_');

    const broadcast = req.app.get('broadcast');
    if (broadcast) broadcast('farms_updated');

    res.status(201).json({
      success: true,
      message: 'Khởi tạo trang trại bằng tọa độ GPS thành công!',
      farm: newFarm
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error self-initializing farm:', err);
    res.status(500).json({ error: 'Lỗi server khi khởi tạo trang trại: ' + err.message });
  } finally {
    client.release();
  }
}

async function restoreFarm(req, res) {
  try {
    const farmId = parseInt(req.params.id);
    if (isNaN(farmId)) {
      return res.status(400).json({ error: 'Mã trang trại không hợp lệ.' });
    }

    const farmCheck = await pool.query('SELECT * FROM farms WHERE id = $1', [farmId]);
    if (farmCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Không tìm thấy trang trại.' });
    }
    const farm = farmCheck.rows[0];

    const isOwner = req.user.role === 'admin' || farm.user_id === req.user.id || farm.created_by === req.user.id;
    if (!isOwner) {
      return res.status(403).json({ error: 'Bạn không có quyền khôi phục trang trại này.' });
    }

    await pool.query(`
      UPDATE farms
      SET is_deleted = false, deleted_at = NULL, updated_at = NOW()
      WHERE id = $1
    `, [farmId]);

    await pool.query(`
      UPDATE plants
      SET deleted_at = NULL, updated_at = NOW()
      WHERE farm_id = $1
    `, [farmId]);

    if (farm.user_id) {
      await pool.query(`UPDATE users SET farm_id = $1 WHERE id = $2 AND farm_id IS NULL`, [farmId, farm.user_id]);
    }

    await delCacheByPattern('farms_');
    await delCacheByPattern('plants_');

    const broadcast = req.app.get('broadcast');
    if (broadcast) {
      broadcast('farms_updated');
      broadcast('plants_updated');
    }

    res.json({
      success: true,
      message: `Đã khôi phục thành công trang trại "${farm.name}" cùng toàn bộ cây trồng liên quan!`
    });
  } catch (err) {
    console.error('Error restoring farm:', err);
    res.status(500).json({ error: 'Lỗi server khi khôi phục trang trại: ' + err.message });
  }
}

module.exports = { selfInitFarm, restoreFarm };
