const pool = require('../../config/db');
const { delCacheByPattern } = require('../../config/redis');

async function clearFarmGps(req, res) {
  try {
    const farmId = req.params.id;
    const farmCheck = await pool.query('SELECT * FROM farms WHERE id = $1', [farmId]);
    if (farmCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Không tìm thấy trang trại.' });
    }
    const farm = farmCheck.rows[0];
    const isRestrictedRole = req.user.role !== 'admin' && ['care_worker', 'auditor_readonly'].includes(req.user.sub_role);
    const isOwner = farm.user_id === req.user.id || (!isRestrictedRole && req.user.farm_id && req.user.farm_id === farm.id && req.user.sub_role === 'manager');
    if (req.user.role !== 'admin' && !isOwner) {
      return res.status(403).json({ error: 'Bạn không có quyền thực hiện thao tác này.' });
    }

    const resetRes = await pool.query(`
      UPDATE plants
      SET latitude = NULL, longitude = NULL, updated_at = NOW()
      WHERE farm_id = $1 AND (latitude IS NOT NULL OR longitude IS NOT NULL)
      RETURNING id, tree_code
    `, [farmId]);

    await delCacheByPattern('farms_');

    const broadcast = req.app.get('broadcast');
    if (broadcast) broadcast('plants_updated', { farm_id: farmId, action: 'gps_cleared_all' });

    res.json({
      success: true,
      message: `Đã xóa thành công tọa độ định vị GPS của ${resetRes.rows.length} cây trong trang trại!`,
      cleared_count: resetRes.rows.length
    });
  } catch (err) {
    console.error('Error clearing plants GPS in farm:', err);
    res.status(500).json({ error: 'Lỗi server khi xóa tọa độ GPS: ' + err.message });
  }
}

module.exports = { clearFarmGps };
