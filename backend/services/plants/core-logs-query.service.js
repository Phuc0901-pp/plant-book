const {
  pool, isUserFinanceRedacted, sanitizeLogRowForUser
} = require('../../routes/plants/helpers');
const { fetchFarmCareLogs } = require('../../services/reportQueryService');

async function getRecentLogs(req, res) {
  try {
    const rawDays = req.query.days;
    let daysLimit = 30;
    let isAll = false;

    if (rawDays === '3') {
      daysLimit = 7;
    } else if (rawDays === 'all') {
      isAll = true;
    } else if (rawDays && !isNaN(parseInt(rawDays, 10))) {
      daysLimit = parseInt(rawDays, 10);
    }

    let query = `
      SELECT pl.*,
             COALESCE(p.plant_type, 'Toàn vườn') as plant_type,
             COALESCE(p.plant_variety, '') as plant_variety,
             COALESCE(p.tree_code, 'Toàn vườn') as tree_code,
             p.assigned_to_user_id,
             COALESCE(p.farm_id, (SELECT id FROM farms WHERE user_id = pl.created_by LIMIT 1)) as farm_id,
             COALESCE(f.name, (SELECT name FROM farms WHERE user_id = pl.created_by LIMIT 1), 'Trang trại Nông hộ') as farm_name,
             COALESCE(p.location, 'Toàn vườn') as plant_location,
             u.full_name as creator_name
      FROM plant_logs pl
      LEFT JOIN plants p ON pl.plant_id = p.id
      LEFT JOIN farms f ON f.id = p.farm_id
      LEFT JOIN users u ON pl.created_by = u.id
      WHERE (pl.is_deleted IS NOT TRUE)
    `;
    const params = [];
    let idx = 1;

    if (!isAll) {
      query += ` AND pl.log_date >= CURRENT_DATE - $${idx}::integer `;
      params.push(daysLimit);
      idx++;
    }

    if (req.user.role !== 'admin') {
      if (req.user.view_plants_scope === 'assigned') {
        query += ` AND (f.user_id = $${idx} OR p.assigned_to_user_id = $${idx}) `;
        params.push(req.user.id);
        idx++;
      } else {
        query += ` AND (pl.created_by = $${idx} OR f.user_id = $${idx} OR f.id = (SELECT farm_id FROM users WHERE id = $${idx}) OR p.assigned_to_user_id = $${idx}) `;
        params.push(req.user.id);
        idx++;
      }

      if (req.user.allow_shared_history === false) {
        query += ` AND (f.user_id = $${idx} OR pl.created_by = $${idx}) `;
        params.push(req.user.id);
        idx++;
      }

      if (req.user.view_history_from_date) {
        query += ` AND (f.user_id = $${idx} OR pl.log_date >= $${idx + 1}) `;
        params.push(req.user.id, req.user.view_history_from_date);
        idx += 2;
      }
    }
    query += ` ORDER BY pl.log_date DESC, pl.id DESC `;
    query += isAll ? ` LIMIT 5000 ` : ` LIMIT 300 `;
    const result = await pool.query(query, params);
    const rows = isUserFinanceRedacted(req.user)
      ? result.rows.map(r => sanitizeLogRowForUser(r, req.user))
      : result.rows;
    res.json(rows);
  } catch (err) {
    console.error('Error fetching recent logs:', err);
    res.status(500).json({ error: 'Lỗi server khi tải nhật ký canh tác.' });
  }
}

async function getAllMedia(req, res) {
  try {
    let query = `
      SELECT pm.*, p.plant_type, p.tree_code, p.farm_id, p.assigned_to_user_id, f.name as farm_name, f.user_id as farm_owner_id, u.full_name as owner_name
      FROM plant_media pm
      JOIN plants p ON pm.plant_id = p.id
      LEFT JOIN farms f ON f.id = p.farm_id
      LEFT JOIN users u ON u.id = f.user_id
      WHERE 1=1
    `;
    const params = [];
    let paramIndex = 1;

    if (req.user.role !== 'admin') {
      if (req.user.view_plants_scope === 'assigned') {
        query += ` AND (f.user_id = $${paramIndex} OR p.assigned_to_user_id = $${paramIndex}) `;
      } else {
        query += ` AND (f.user_id = $${paramIndex} OR p.farm_id = (SELECT farm_id FROM users WHERE id = $${paramIndex}) OR p.farm_id IN (SELECT id FROM farms WHERE user_id = $${paramIndex}) OR p.assigned_to_user_id = $${paramIndex} OR p.created_by = $${paramIndex}) `;
      }
      params.push(req.user.id);
      paramIndex++;
      query += ` AND pm.delete_pending = false `;
    } else {
      if (req.query.user_id) {
        query += ` AND f.user_id = $${paramIndex} `;
        params.push(parseInt(req.query.user_id));
        paramIndex++;
      }
      if (req.query.pending_only === 'true') {
        query += ` AND pm.delete_pending = true `;
      }
    }

    if (req.query.farm_id) {
      query += ` AND p.farm_id = $${paramIndex} `;
      params.push(parseInt(req.query.farm_id));
      paramIndex++;
    }

    if (req.query.plant_id) {
      query += ` AND pm.plant_id = $${paramIndex} `;
      params.push(parseInt(req.query.plant_id));
      paramIndex++;
    }

    query += ` ORDER BY pm.uploaded_at DESC `;
    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (err) {
    console.error('Error fetching global media:', err);
    res.status(500).json({ error: 'Lỗi server khi tải thư viện media.' });
  }
}

async function getFarmLogs(req, res) {
  try {
    const result = await fetchFarmCareLogs(pool, req.user, req.params.farmId, req.query);
    if (!result.ok) {
      return res.status(result.status || 403).json({ error: result.error, code: result.code });
    }
    res.json({ success: true, logs: result.logs, total_count: result.total_count, summary: result.summary });
  } catch (err) {
    console.error('Error in GET /plants/logs/farm/:farmId:', err);
    res.status(500).json({ error: 'Lỗi tải nhật ký trang trại: ' + err.message });
  }
}

module.exports = {
  getRecentLogs,
  getAllMedia,
  getFarmLogs
};
