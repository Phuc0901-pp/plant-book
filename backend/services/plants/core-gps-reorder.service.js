const { pool, generatePublicPlantUrl } = require('../../routes/plants/helpers');
const {
  sortPlantsByGpsGeometry,
  formatReorderNumber,
  buildReorderedList
} = require('./core-gps-reorder-algo.service');

async function reorderFarmPlantsByGps(req, res) {
  if (req.user && req.user.sub_role === 'auditor_readonly') {
    return res.status(403).json({
      error: 'Tài khoản kiểm toán viên chỉ có quyền xem dữ liệu.',
      code: 'AUDITOR_READONLY'
    });
  }
  const client = await pool.connect();
  try {
    const farmId = parseInt(req.params.farmId);
    if (isNaN(farmId)) {
      return res.status(400).json({ error: 'Mã trang trại không hợp lệ.' });
    }

    const farmRes = await client.query('SELECT id, name, user_id FROM farms WHERE id = $1', [farmId]);
    if (farmRes.rows.length === 0) {
      return res.status(404).json({ error: 'Không tìm thấy trang trại.' });
    }
    const farm = farmRes.rows[0];
    const isOwner = farm.user_id === req.user.id;
    const isAssigned = req.user.farm_id && Number(req.user.farm_id) === farmId;
    if (req.user.role !== 'admin' && !isOwner && !isAssigned) {
      return res.status(403).json({ error: 'Bạn không có quyền sắp xếp lại mã cây của trang trại này.' });
    }

    const {
      order_mode = 'north_to_south',
      prefix = '',
      start_number = 1,
      pad_digits = 0,
      dry_run = false
    } = req.body;

    const plantsRes = await client.query(
      `SELECT id, farm_id, tree_code, nfc_uid, public_slug, latitude, longitude, location, plant_type, created_by
       FROM plants
       WHERE farm_id = $1
       ORDER BY id ASC`,
      [farmId]
    );

    const allPlants = plantsRes.rows;
    if (allPlants.length === 0) {
      return res.status(400).json({ error: 'Trang trại này chưa có cây trồng nào.' });
    }

    const gpsPlants = allPlants.filter(p => p.latitude != null && p.longitude != null && !isNaN(parseFloat(p.latitude)) && !isNaN(parseFloat(p.longitude)));
    const noGpsPlants = allPlants.filter(p => p.latitude == null || p.longitude == null || isNaN(parseFloat(p.latitude)) || isNaN(parseFloat(p.longitude)));

    if (gpsPlants.length === 0) {
      return res.status(400).json({ error: 'Chưa có cây nào được định vị GPS để có thể sắp xếp theo không gian địa lý.' });
    }

    sortPlantsByGpsGeometry(gpsPlants, order_mode);
    const reorderedList = buildReorderedList(gpsPlants, prefix, start_number, pad_digits);

    if (dry_run) {
      return res.json({
        success: true,
        dry_run: true,
        farm_id: farmId,
        farm_name: farm.name,
        total_plants: allPlants.length,
        reordered_count: reorderedList.length,
        no_gps_count: noGpsPlants.length,
        reordered_list: reorderedList
      });
    }

    await client.query('BEGIN');
    for (const item of reorderedList) {
      const publicUrl = generatePublicPlantUrl(farmId, item.id, item.nfc_uid);
      await client.query(
        `UPDATE plants
         SET tree_code = $1, public_url = $2, updated_at = NOW()
         WHERE id = $3`,
        [item.new_tree_code, publicUrl, item.id]
      );
    }
    await client.query('COMMIT');

    const broadcast = req.app.get('broadcast');
    if (broadcast) {
      broadcast('plants_updated', { farm_id: farmId, action: 'reorder_gps', count: reorderedList.length });
    }

    res.json({
      success: true,
      farm_id: farmId,
      farm_name: farm.name,
      total_plants: allPlants.length,
      reordered_count: reorderedList.length,
      no_gps_count: noGpsPlants.length,
      message: `✨ Đã sắp xếp lại mã số cho ${reorderedList.length} cây theo tọa độ GPS (${prefix}${formatReorderNumber(start_number, pad_digits)} ➔ ${prefix}${formatReorderNumber(start_number + reorderedList.length - 1, pad_digits)}) thành công!`,
      reordered_list: reorderedList
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Reorder trees by GPS error:', err);
    res.status(500).json({ error: 'Lỗi server khi sắp xếp lại mã cây: ' + err.message });
  } finally {
    client.release();
  }
}

module.exports = { reorderFarmPlantsByGps };
