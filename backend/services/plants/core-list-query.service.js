const { pool, singleflight } = require('../../routes/plants/helpers');

function buildPlantsListFilters(reqUser, queryParams, decodedCursor) {
  const { search, health_status, plant_type, user_id, farm_id, range_min, range_max, chunk_group } = queryParams;
  let filterSql = '';
  const params = [];
  let idx = 1;

  if (reqUser.role !== 'admin') {
    if (reqUser.view_plants_scope === 'assigned') {
      filterSql += ` AND (p.assigned_to_user_id = $${idx} OR p.created_by = $${idx} OR f.user_id = $${idx})`;
      params.push(reqUser.id);
      idx++;
    } else {
      filterSql += ` AND (
        f.user_id = $${idx}
        OR p.created_by = $${idx}
        OR p.assigned_to_user_id = $${idx}
        OR p.farm_id IN (SELECT id FROM farms WHERE user_id = $${idx} AND is_deleted IS NOT TRUE)
        OR p.farm_id = (SELECT farm_id FROM users WHERE id = $${idx})
      )`;
      params.push(reqUser.id);
      idx++;
    }
  }

  if (search) {
    filterSql += ` AND (p.plant_type ILIKE $${idx} OR p.plant_variety ILIKE $${idx} OR p.location ILIKE $${idx} OR p.tree_code ILIKE $${idx})`;
    params.push(`%${search}%`);
    idx++;
  }
  if (health_status) {
    filterSql += ` AND p.health_status = $${idx}`;
    params.push(health_status);
    idx++;
  }
  if (plant_type) {
    filterSql += ` AND p.plant_type ILIKE $${idx}`;
    params.push(`%${plant_type}%`);
    idx++;
  }
  if (user_id) {
    filterSql += ` AND f.user_id = $${idx}`;
    params.push(parseInt(user_id));
    idx++;
  }
  if (farm_id) {
    filterSql += ` AND p.farm_id = $${idx}`;
    params.push(parseInt(farm_id));
    idx++;
  }

  let rMin = null;
  let rMax = null;
  if (chunk_group) {
    const cg = parseInt(chunk_group, 10);
    if (cg === 1) { rMin = 1; rMax = 20; }
    else if (cg === 2) { rMin = 21; rMax = 40; }
    else if (cg === 3) { rMin = 41; rMax = 60; }
    else if (cg === 4) { rMin = 61; rMax = 80; }
  } else if (range_min !== undefined || range_max !== undefined) {
    if (range_min !== undefined && !isNaN(parseInt(range_min, 10))) rMin = parseInt(range_min, 10);
    if (range_max !== undefined && !isNaN(parseInt(range_max, 10))) rMax = parseInt(range_max, 10);
  }

  if (rMin !== null && rMax !== null) {
    filterSql += ` AND (
      (p.tree_code ~ '^[0-9]+$' AND p.tree_code::int >= $${idx} AND p.tree_code::int <= $${idx + 1})
      OR (p.id >= $${idx} AND p.id <= $${idx + 1})
    )`;
    params.push(rMin, rMax);
    idx += 2;
  } else if (rMin !== null) {
    filterSql += ` AND (
      (p.tree_code ~ '^[0-9]+$' AND p.tree_code::int >= $${idx})
      OR (p.id >= $${idx})
    )`;
    params.push(rMin);
    idx++;
  } else if (rMax !== null) {
    filterSql += ` AND (
      (p.tree_code ~ '^[0-9]+$' AND p.tree_code::int <= $${idx})
      OR (p.id <= $${idx})
    )`;
    params.push(rMax);
    idx++;
  }

  if (decodedCursor) {
    filterSql += ` AND (p.created_at, p.id) < ($${idx}::timestamptz, $${idx + 1}::int)`;
    params.push(decodedCursor.ts, parseInt(decodedCursor.id, 10));
    idx += 2;
  }

  return { filterSql, params, nextIdx: idx };
}

async function fetchPlantsListRows(reqUser, queryParams, decodedCursor, useCursor, pageLimit) {
  const { search, health_status, plant_type, farm_id, range_min, range_max, chunk_group, cursor, pagination, fields } = queryParams;
  const isSummary = fields === 'summary';
  const sfKey = `plants:user_${reqUser.id}:${farm_id || 'all'}:${range_min || ''}_${range_max || ''}:${chunk_group || ''}:${health_status || ''}:${plant_type || ''}:${search || ''}:${cursor || ''}:${pagination || ''}:${pageLimit || ''}:${fields || ''}`;
  const plantCols = isSummary
    ? `p.id, p.public_slug, p.schema_id, p.plant_type, p.plant_variety, p.plant_age, p.health_status, p.location, p.created_by, p.is_public, p.created_at, p.updated_at, p.farm_id, p.latitude, p.longitude, p.tree_code, p.nfc_uid, p.assigned_to_user_id, p.phi_until_date, p.phi_status, p.plot_code, p.row_number, p.global_did, p.entity_class, (CASE WHEN p.cover_image LIKE 'data:%' THEN NULL ELSE p.cover_image END) as cover_image`
    : 'p.*';

  return singleflight.do(sfKey, async () => {
    let query = `
      SELECT ${plantCols}, ps.name as schema_name, u.full_name as creator_name,
             f.name as farm_name, f.puc_code as farm_puc_code, f.vietgap_cert_number,
             COALESCE(fu.full_name, fu_assigned.full_name) as farm_owner_name,
             COALESCE(fu.id, fu_assigned.id) as farm_owner_id,
             (SELECT COUNT(*) FROM plant_media pm WHERE pm.plant_id = p.id) as media_count,
             (SELECT COUNT(*) FROM plant_logs pl WHERE pl.plant_id = p.id AND (pl.is_deleted IS NOT TRUE)) as log_count,
             TO_CHAR((SELECT MAX(log_date) FROM plant_logs WHERE plant_id = p.id AND log_type = 'Tưới nước' AND (is_deleted IS NOT TRUE)), 'YYYY-MM-DD') as last_watered,
             TO_CHAR((SELECT MAX(log_date) FROM plant_logs WHERE plant_id = p.id AND log_type = 'Bón phân' AND (is_deleted IS NOT TRUE)), 'YYYY-MM-DD') as last_fertilized,
             lc.last_care_date, lc.last_care_type, lc.last_care_operator, lc.last_care_at, lc.last_care_material,
             CASE WHEN p.phi_until_date IS NOT NULL AND p.phi_until_date >= CURRENT_DATE THEN (p.phi_until_date - CURRENT_DATE) ELSE 0 END as phi_remaining_days,
             CASE WHEN p.phi_until_date IS NOT NULL AND p.phi_until_date >= CURRENT_DATE THEN 'quarantine' ELSE 'safe' END as current_phi_status
      FROM plants p
      LEFT JOIN plant_schemas ps ON ps.id = p.schema_id
      LEFT JOIN users u ON u.id = p.created_by
      LEFT JOIN farms f ON f.id = p.farm_id
      LEFT JOIN users fu ON fu.id = f.user_id
      LEFT JOIN LATERAL (
        SELECT id, full_name
        FROM users
        WHERE farm_id = f.id AND role != 'admin'
        ORDER BY (parent_user_id IS NOT NULL) ASC, id ASC
        LIMIT 1
      ) fu_assigned ON true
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
      WHERE (p.deleted_at IS NULL)
    `;
    const { filterSql, params, nextIdx } = buildPlantsListFilters(reqUser, queryParams, decodedCursor);
    query += filterSql;
    query += ' ORDER BY p.created_at DESC, p.id DESC';
    if (useCursor && pageLimit) {
      query += ` LIMIT $${nextIdx}`;
      params.push(pageLimit + 1);
    }

    const result = await pool.query(query, params);
    return result.rows;
  });
}

module.exports = { fetchPlantsListRows };
