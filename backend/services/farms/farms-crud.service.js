const pool = require('../../config/db');
const { getCache, setCache, delCacheByPattern } = require('../../config/redis');
const { singleflight } = require('../singleflight');
const { validateGeoJsonPolygon } = require('../../utils/geoIsoValidator');

async function listFarms(req, res) {
  try {
    const cacheKey = `farms_user_${req.user.id}_${req.user.role}`;
    const farms = await singleflight.do(cacheKey, async () => {
      const cached = await getCache(cacheKey);
      if (cached) return cached;
      const readDb = pool.readPool || pool;
      let query = `
        SELECT f.*, CASE WHEN COALESCE(plant_cnt.cnt, 0) > 0 THEN plant_cnt.cnt ELSE COALESCE(f.total_plants, 0) END as plant_count,
               COALESCE(u.full_name, u_assigned.full_name) as user_name,
               COALESCE(u.email, u_assigned.email) as user_email,
               COALESCE(u.phone, u_assigned.phone) as user_phone,
               COALESCE(u.account_tier, u_assigned.account_tier, 'normal') as user_account_tier,
               COALESCE(u.role, u_assigned.role, 'user') as user_role,
               COALESCE(f.user_id, u_assigned.id) as user_id
        FROM farms f
        LEFT JOIN LATERAL (
          SELECT COUNT(*)::int AS cnt
          FROM plants p
          WHERE p.farm_id = f.id AND p.deleted_at IS NULL
        ) plant_cnt ON true
        LEFT JOIN users u ON u.id = f.user_id
        LEFT JOIN LATERAL (
          SELECT id, full_name, email, phone, account_tier, role
          FROM users
          WHERE farm_id = f.id AND role != 'admin'
          ORDER BY (parent_user_id IS NOT NULL) ASC, id ASC
          LIMIT 1
        ) u_assigned ON true
      `;
      const params = [];
      if (req.user.role !== 'admin') {
        query += ` WHERE (f.is_deleted IS NOT TRUE) AND (f.user_id = $1 OR f.id = (SELECT farm_id FROM users WHERE id = $1)) `;
        params.push(req.user.id);
      } else {
        query += ` WHERE (f.is_deleted IS NOT TRUE) `;
      }
      query += ` ORDER BY f.created_at DESC `;
      const result = await readDb.query(query, params);
      await setCache(cacheKey, result.rows, 120);
      return result.rows;
    });
    res.json(farms);
  } catch (err) {
    console.error('Error getting farms:', err);
    res.status(500).json({ error: 'Lỗi server khi tải danh sách trang trại.' });
  }
}

async function getFarmById(req, res) {
  try {
    const farmResult = await pool.query(`
      SELECT f.*,
             COALESCE(u.full_name, u_assigned.full_name) as user_name,
             COALESCE(u.email, u_assigned.email) as user_email,
             COALESCE(u.phone, u_assigned.phone) as user_phone,
             COALESCE(u.account_tier, u_assigned.account_tier, 'normal') as user_account_tier,
             COALESCE(u.role, u_assigned.role, 'user') as user_role,
             COALESCE(f.user_id, u_assigned.id) as user_id
      FROM farms f
      LEFT JOIN users u ON u.id = f.user_id
      LEFT JOIN LATERAL (
        SELECT id, full_name, email, phone, account_tier, role
        FROM users
        WHERE farm_id = f.id AND role != 'admin'
        ORDER BY (parent_user_id IS NOT NULL) ASC, id ASC
        LIMIT 1
      ) u_assigned ON true
      WHERE f.id = $1
      LIMIT 1
    `, [req.params.id]);
    if (farmResult.rows.length === 0) {
      return res.status(404).json({ error: 'Không tìm thấy trang trại.' });
    }
    const farm = farmResult.rows[0];

    const isAssigned = req.user.farm_id && farm.id === req.user.farm_id;
    if (req.user.role !== 'admin' && farm.user_id !== req.user.id && !isAssigned) {
      return res.status(403).json({ error: 'Bạn không có quyền truy cập trang trại này.' });
    }

    const plantsResult = await pool.query('SELECT * FROM plants WHERE farm_id = $1 AND deleted_at IS NULL ORDER BY id ASC', [farm.id]);
    res.json({ ...farm, plants: plantsResult.rows, plant_count: plantsResult.rows.length });
  } catch (err) {
    console.error('Error getting farm details:', err);
    res.status(500).json({ error: 'Lỗi server khi tải chi tiết trang trại.' });
  }
}

async function createFarm(req, res) {
  try {
    const { name, description, polygon_coordinates, area, user_id, puc_code, vietgap_cert_number, vietgap_cert_date, vietgap_cert_org } = req.body;
    if (!name) {
      return res.status(400).json({ error: 'Tên trang trại là bắt buộc.' });
    }

    const polyCheck = validateGeoJsonPolygon(polygon_coordinates);
    if (!polyCheck.valid) {
      return res.status(400).json({ error: polyCheck.error });
    }

    const result = await pool.query(`
      INSERT INTO farms (name, description, polygon_coordinates, area, created_by, user_id, puc_code, vietgap_cert_number, vietgap_cert_date, vietgap_cert_org)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      RETURNING *
    `, [
      name,
      description || '',
      JSON.stringify(polygon_coordinates || []),
      area || null,
      req.user.id,
      user_id || null,
      puc_code ? puc_code.trim() : null,
      vietgap_cert_number ? vietgap_cert_number.trim() : null,
      vietgap_cert_date || null,
      vietgap_cert_org ? vietgap_cert_org.trim() : null
    ]);

    await delCacheByPattern('farms_');

    const broadcast = req.app.get('broadcast');
    if (broadcast) broadcast('farms_updated');

    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('Error creating farm:', err);
    res.status(500).json({ error: 'Lỗi server khi tạo trang trại.' });
  }
}

module.exports = { listFarms, getFarmById, createFarm };
