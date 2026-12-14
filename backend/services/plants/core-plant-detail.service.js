const { pool } = require('../../routes/plants/helpers');
const { enrichPlantLogsWithSupplies } = require('./core-logs-enrich.service');

function checkPlantReadPermission(row, reqUser) {
  const isOwner = Number(row.farm_owner_id) === Number(reqUser.id);
  const isDirectlyAssigned = Number(row.assigned_to_user_id) === Number(reqUser.id);
  const isSameFarmOrCreator = (reqUser.farm_id && row.farm_id && Number(reqUser.farm_id) === Number(row.farm_id))
    || (row.created_by && Number(row.created_by) === Number(reqUser.id));

  if (reqUser.role !== 'admin' && !isOwner) {
    if (reqUser.view_plants_scope === 'assigned') {
      if (!isDirectlyAssigned) {
        return { ok: false, status: 403, error: 'Cây này không nằm trong danh sách cây bạn được giao phụ trách.' };
      }
    } else if (!isDirectlyAssigned && !isSameFarmOrCreator) {
      return { ok: false, status: 403, error: 'Bạn không có quyền truy cập thông tin cây này.' };
    }
  }
  return { ok: true, isOwner };
}

async function getPlantById(req, res) {
  try {
    const plant = await pool.query(
      `SELECT p.*, ps.name as schema_name, ps.fields as schema_fields,
              f.name as farm_name, f.user_id as farm_owner_id,
              u.full_name as owner_name, u.phone as owner_phone,
              lc.last_care_type, lc.last_care_date, lc.last_care_operator, lc.last_care_at, lc.last_care_material
       FROM plants p
       LEFT JOIN plant_schemas ps ON ps.id = p.schema_id
       LEFT JOIN farms f ON f.id = p.farm_id
       LEFT JOIN users u ON u.id = f.user_id
       LEFT JOIN LATERAL (
         SELECT pl.log_type as last_care_type,
                TO_CHAR(pl.log_date, 'YYYY-MM-DD') as last_care_date,
                COALESCE(NULLIF(pl.operator_name, ''), u_op.full_name, u_op.email, 'Kỹ thuật viên') as last_care_operator,
                COALESCE(pl.details->>'performed_at', TO_CHAR(COALESCE(pl.updated_at, pl.created_at), 'YYYY-MM-DD"T"HH24:MI:SS"Z"')) as last_care_at,
                COALESCE(
                  NULLIF(pl.details->>'material_name', ''),
                  NULLIF(pl.details->>'supply_name', ''),
                  NULLIF(pl.details->>'fertilizer_name', ''),
                  NULLIF(pl.details->>'pesticide_name', ''),
                  NULLIF(pl.details->>'work_content', ''),
                  NULLIF(pl.note, '')
                ) as last_care_material
         FROM plant_logs pl
         LEFT JOIN users u_op ON u_op.id = pl.created_by
         WHERE pl.plant_id = p.id AND (pl.is_deleted IS NOT TRUE)
         ORDER BY pl.log_date DESC, pl.id DESC
         LIMIT 1
       ) lc ON true
       WHERE p.id=$1`, [req.params.id]
    );
    if (plant.rows.length === 0) return res.status(404).json({ error: 'Không tìm thấy.' });

    const row = plant.rows[0];
    const perm = checkPlantReadPermission(row, req.user);
    if (!perm.ok) return res.status(perm.status).json({ error: perm.error });

    const media = await pool.query('SELECT * FROM plant_media WHERE plant_id=$1 ORDER BY uploaded_at DESC', [req.params.id]);
    const logs = await pool.query(
      `SELECT pl.*, u.full_name as creator_name, u.phone as creator_phone, u.email as creator_email
       FROM plant_logs pl
       LEFT JOIN users u ON u.id = pl.created_by
       WHERE pl.plant_id=$1 AND (pl.is_deleted IS NOT TRUE)
       ORDER BY pl.log_date DESC, pl.created_at DESC`, [req.params.id]
    );

    const safeLogs = await enrichPlantLogsWithSupplies(pool, req.params.id, logs.rows, req.user);
    res.json({ ...row, media: media.rows, logs: safeLogs });
  } catch (err) {
    console.error('Get plant details error:', err);
    res.status(500).json({ error: 'Lỗi server: ' + err.message });
  }
}

async function getPlantLogs(req, res) {
  try {
    const plant = await pool.query(
      `SELECT p.id, p.created_by, p.assigned_to_user_id, f.user_id as farm_owner_id, p.farm_id
       FROM plants p
       LEFT JOIN farms f ON f.id = p.farm_id
       WHERE p.id=$1`, [req.params.id]
    );
    if (plant.rows.length === 0) return res.status(404).json({ error: 'Không tìm thấy.' });

    const row = plant.rows[0];
    const perm = checkPlantReadPermission(row, req.user);
    if (!perm.ok) return res.status(perm.status).json({ error: perm.error });

    let logsQuery = 'SELECT pl.*, u.full_name as creator_name, u.phone as creator_phone, u.email as creator_email FROM plant_logs pl LEFT JOIN users u ON u.id = pl.created_by WHERE pl.plant_id = $1 AND (pl.is_deleted IS NOT TRUE)';
    const logsParams = [req.params.id];
    let idx = 2;

    if (req.user.role !== 'admin' && !perm.isOwner) {
      const farmRes = await pool.query('SELECT allow_shared_history FROM farms WHERE id=$1', [row.farm_id]);
      const farmAllowShared = farmRes.rows.length > 0 && farmRes.rows[0].allow_shared_history !== false;
      const userAllowShared = req.user.allow_shared_history !== false;

      if (!farmAllowShared || !userAllowShared) {
        logsQuery += ` AND pl.created_by = $${idx}`;
        logsParams.push(req.user.id);
        idx++;
      }

      if (req.user.view_history_from_date) {
        logsQuery += ` AND pl.log_date >= $${idx}`;
        logsParams.push(req.user.view_history_from_date);
        idx++;
      }
    }

    logsQuery += ' ORDER BY pl.log_date DESC, pl.id DESC';
    const logsRes = await pool.query(logsQuery, logsParams);
    const enrichedLogs = await enrichPlantLogsWithSupplies(pool, req.params.id, logsRes.rows, req.user);

    res.json(enrichedLogs);
  } catch (err) {
    console.error('Error fetching logs:', err);
    res.status(500).json({ error: 'Lỗi server: ' + err.message });
  }
}

module.exports = {
  getPlantById,
  getPlantLogs
};
