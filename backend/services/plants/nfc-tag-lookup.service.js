const {
  pool, authorizeFarmAccess, reconcileFarmNfcInventory
} = require('../../routes/plants/helpers');
const { authorizeFarmMember, fetchFarmInventory } = require('./nfc-helpers.service');

async function getFarmTags(req, res) {
  try {
    const farmAccess = await authorizeFarmAccess(pool, req.user, req.params.farmId, false);
    if (!farmAccess.ok) {
      return res.status(farmAccess.status).json({ error: farmAccess.error, code: farmAccess.code });
    }
    const farmId = farmAccess.farm.id;
    await reconcileFarmNfcInventory(pool, farmId);
    const rows = await fetchFarmInventory(pool, farmId, false);
    res.json({ success: true, tags: rows, items: rows });
  } catch (err) {
    res.status(500).json({ error: 'Lỗi server khi tải danh sách thẻ NFC: ' + err.message });
  }
}

async function lookupNfcUid(req, res) {
  try {
    const uid = req.params.uid.trim();
    const result = await pool.query(
      `SELECT p.id as plant_id, p.tree_code, p.plant_type, p.plant_variety, p.public_slug, p.health_status, p.nfc_uid, p.location,
              f.id as farm_id, f.name as farm_name, f.user_id,
              u.full_name as farm_owner_name, u.email as farm_owner_email
       FROM plants p
       LEFT JOIN farms f ON f.id = p.farm_id
       LEFT JOIN users u ON u.id = f.user_id
       WHERE UPPER(REPLACE(p.nfc_uid, ':', '')) = UPPER(REPLACE($1, ':', '')) OR p.public_slug = $1 OR p.id::text = $1`,
      [uid]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Không tìm thấy thông tin cây trồng liên kết với mã thẻ NFC này.' });
    }

    const plant = result.rows[0];
    const slug = plant.public_slug || plant.plant_id;
    const protocol = req.headers['x-forwarded-proto'] || req.protocol || 'https';
    const host = req.get('host') || 'plant-book.onrender.com';
    const baseUrl = `${protocol}://${host}`;

    res.json({
      success: true,
      plant_id: plant.plant_id,
      tree_code: plant.tree_code,
      plant_type: plant.plant_type,
      plant_variety: plant.plant_variety,
      health_status: plant.health_status,
      nfc_uid: plant.nfc_uid,
      farm_id: plant.farm_id,
      farm_name: plant.farm_name,
      user_id: plant.user_id,
      farm_owner_name: plant.farm_owner_name,
      public_slug: slug,
      public_url: `${baseUrl}/plant/${slug}`,
      nfc_url: plant.nfc_uid ? `${baseUrl}/nfc/${plant.nfc_uid}` : `${baseUrl}/plant/${slug}`
    });
  } catch (err) {
    console.error('NFC lookup error:', err);
    res.status(500).json({ error: 'Lỗi server khi tra cứu thẻ NFC.' });
  }
}

async function listUnassignedTrees(req, res) {
  try {
    const authCheck = await authorizeFarmMember(pool, req.user, req.params.farmId, 'Bạn không có quyền truy cập nông trại này.');
    if (!authCheck.ok) {
      return res.status(authCheck.status).json({ error: authCheck.error });
    }
    const farmId = authCheck.farmId;
    const { search } = req.query;
    let query = `
      SELECT p.id, p.tree_code, p.plant_type, p.plant_variety, p.health_status, p.location, p.latitude, p.longitude,
             ps.name as schema_name
      FROM plants p
      LEFT JOIN plant_schemas ps ON ps.id = p.schema_id
      WHERE p.farm_id = $1
        AND (p.nfc_uid IS NULL OR TRIM(p.nfc_uid) = '')
        AND (p.deleted_at IS NULL)
    `;
    const params = [farmId];

    if (search && search.trim()) {
      query += ` AND (p.tree_code ILIKE $2 OR p.plant_type ILIKE $2 OR p.location ILIKE $2)`;
      params.push(`%${search.trim()}%`);
    }

    query += ` ORDER BY CAST(NULLIF(regexp_replace(p.tree_code, '\\D', '', 'g'), '') AS INTEGER) ASC NULLS LAST, p.tree_code ASC, p.id ASC`;

    const treesRes = await pool.query(query, params);
    res.json({
      success: true,
      farm_id: farmId,
      total_unassigned: treesRes.rows.length,
      trees: treesRes.rows
    });
  } catch (err) {
    console.error('Error fetching unassigned trees:', err);
    res.status(500).json({ error: 'Lỗi server khi lấy danh sách cây chưa gắn thẻ: ' + err.message });
  }
}

module.exports = { getFarmTags, lookupNfcUid, listUnassignedTrees };
