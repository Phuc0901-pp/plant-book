const express = require('express');
const router = express.Router();
const {
  pool, auth, admin, logAuditAction, jwt, nfcSecurity,
  singleflight, invalidateAndBroadcast, logAudit, calculateSmartReminders,
  checkTier, crypto, normalizeGpsPayload, storageService,
  uploadFile, deleteFile, uuidv4, path, upload, queueService,
  withFarmHashChainLock, sealPlantLogHashChain, isUserFinanceRedacted,
  sanitizeLogRowForUser, verifyPlantAccess, authorizeFarmAccess, authorizePlantAccess, convertLogAmountToBaseSupplyQty,
  generateSlug, generatePublicPlantUrl, formatStandardNfcUid,
  syncPlantNfcToInventory, ensureNfcInventoryColumns, reconcileFarmNfcInventory,
  buildLogFilterQuery, isFullNfcUid
} = require('./helpers');
const { queryIsoCareReport, fetchFarmCareLogs } = require('../../services/reportQueryService');
const { encodeCursor, decodeCursor } = require('../../utils/cursorCodec');
const { checkConditionalEtag } = require('../../utils/etagHelper');
const { PAGINATION_LIMITS } = require('../../constants/database.constants');

router.get('/', auth, async (req, res) => {
  try {
    const { search, health_status, plant_type, user_id, farm_id, range_min, range_max, chunk_group, cursor, pagination, limit } = req.query;
    const useCursor = Boolean(cursor || pagination === 'cursor');
    let decodedCursor = null;
    if (cursor) {
      decodedCursor = decodeCursor(String(cursor));
      if (!decodedCursor || decodedCursor.id === undefined || decodedCursor.ts === undefined) {
        return res.status(400).json({ error: 'Cursor phân trang không hợp lệ.', code: 'INVALID_CURSOR' });
      }
    }
    const pageLimit = useCursor
      ? Math.min(PAGINATION_LIMITS.MAX_CURSOR_LIMIT, Math.max(1, parseInt(limit, 10) || PAGINATION_LIMITS.DEFAULT_CURSOR_LIMIT))
      : null;

    const sfKey = `plants:user_${req.user.id}:${farm_id || 'all'}:${range_min || ''}_${range_max || ''}:${chunk_group || ''}:${health_status || ''}:${plant_type || ''}:${search || ''}:${cursor || ''}:${pagination || ''}:${pageLimit || ''}`;

    const rows = await singleflight.do(sfKey, async () => {
      let query = `
        SELECT p.*, ps.name as schema_name, u.full_name as creator_name,
               f.name as farm_name, f.puc_code as farm_puc_code, f.vietgap_cert_number,
               COALESCE(fu.full_name, fu_assigned.full_name) as farm_owner_name,
               COALESCE(fu.id, fu_assigned.id) as farm_owner_id,
               (SELECT COUNT(*) FROM plant_media pm WHERE pm.plant_id = p.id) as media_count,
               (SELECT COUNT(*) FROM plant_logs pl WHERE pl.plant_id = p.id AND (pl.is_deleted IS NOT TRUE)) as log_count,
               TO_CHAR((SELECT MAX(log_date) FROM plant_logs WHERE plant_id = p.id AND log_type = 'Tưới nước' AND (is_deleted IS NOT TRUE)), 'YYYY-MM-DD') as last_watered,
               TO_CHAR((SELECT MAX(log_date) FROM plant_logs WHERE plant_id = p.id AND log_type = 'Bón phân' AND (is_deleted IS NOT TRUE)), 'YYYY-MM-DD') as last_fertilized,
               lc.last_care_date,
               lc.last_care_type,
               lc.last_care_operator,
               lc.last_care_at,
               lc.last_care_material,
               CASE
                 WHEN p.phi_until_date IS NOT NULL AND p.phi_until_date >= CURRENT_DATE
                 THEN (p.phi_until_date - CURRENT_DATE)
                 ELSE 0
                END as phi_remaining_days,
               CASE
                 WHEN p.phi_until_date IS NOT NULL AND p.phi_until_date >= CURRENT_DATE
                 THEN 'quarantine'
                 ELSE 'safe'
               END as current_phi_status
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
      const params = [];
      let idx = 1;

      if (req.user.role !== 'admin') {
        if (req.user.view_plants_scope === 'assigned') {
          query += ` AND (p.assigned_to_user_id = $${idx} OR p.created_by = $${idx} OR f.user_id = $${idx})`;
          params.push(req.user.id);
          idx++;
        } else {
          query += ` AND (
            f.user_id = $${idx}
            OR p.created_by = $${idx}
            OR p.assigned_to_user_id = $${idx}
            OR p.farm_id IN (SELECT id FROM farms WHERE user_id = $${idx} AND is_deleted IS NOT TRUE)
            OR p.farm_id = (SELECT farm_id FROM users WHERE id = $${idx})
          )`;
          params.push(req.user.id);
          idx++;
        }
      }

      if (search) {
        query += ` AND (p.plant_type ILIKE $${idx} OR p.plant_variety ILIKE $${idx} OR p.location ILIKE $${idx} OR p.tree_code ILIKE $${idx})`;
        params.push(`%${search}%`);
        idx++;
      }
      if (health_status) {
        query += ` AND p.health_status = $${idx}`;
        params.push(health_status);
        idx++;
      }
      if (plant_type) {
        query += ` AND p.plant_type ILIKE $${idx}`;
        params.push(`%${plant_type}%`);
        idx++;
      }
      if (user_id) {
        query += ` AND f.user_id = $${idx}`;
        params.push(parseInt(user_id));
        idx++;
      }
      if (farm_id) {
        query += ` AND p.farm_id = $${idx}`;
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
        query += ` AND (
          (p.tree_code ~ '^[0-9]+$' AND p.tree_code::int >= $${idx} AND p.tree_code::int <= $${idx + 1})
          OR (p.id >= $${idx} AND p.id <= $${idx + 1})
        )`;
        params.push(rMin, rMax);
        idx += 2;
      } else if (rMin !== null) {
        query += ` AND (
          (p.tree_code ~ '^[0-9]+$' AND p.tree_code::int >= $${idx})
          OR (p.id >= $${idx})
        )`;
        params.push(rMin);
        idx++;
      } else if (rMax !== null) {
        query += ` AND (
          (p.tree_code ~ '^[0-9]+$' AND p.tree_code::int <= $${idx})
          OR (p.id <= $${idx})
        )`;
        params.push(rMax);
        idx++;
      }

      if (decodedCursor) {
        query += ` AND (p.created_at, p.id) < ($${idx}::timestamptz, $${idx + 1}::int)`;
        params.push(decodedCursor.ts, parseInt(decodedCursor.id, 10));
        idx += 2;
      }

      query += ' ORDER BY p.created_at DESC, p.id DESC';
      if (useCursor && pageLimit) {
        query += ` LIMIT $${idx}`;
        params.push(pageLimit + 1);
      }

      const result = await pool.query(query, params);
      return result.rows;
    });

    let responsePayload = rows;
    if (useCursor && pageLimit) {
      const hasMore = rows.length > pageLimit;
      const items = hasMore ? rows.slice(0, pageLimit) : rows;
      const tail = items[items.length - 1];
      const nextCursor = hasMore && tail ? encodeCursor({ ts: tail.created_at, id: tail.id }) : null;
      responsePayload = { items, next_cursor: nextCursor, has_more: hasMore };
    }

    const { matched } = checkConditionalEtag(req, res, responsePayload);
    if (matched) {
      return res.status(304).end();
    }
    res.json(responsePayload);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Lỗi server.' });
  }
});

router.get('/nearby-gps', auth, async (req, res) => {
  try {
    const { lat, lng, radius = 500, farm_id } = req.query;
    const userLat = parseFloat(lat);
    const userLng = parseFloat(lng);
    const radiusMeters = parseFloat(radius) || 500;

    if (isNaN(userLat) || isNaN(userLng)) {
      return res.status(400).json({ error: 'Tọa độ GPS (lat, lng) không hợp lệ.' });
    }

    if (farm_id && req.user.role !== 'admin') {
      const farmCheck = await authorizeFarmAccess(pool, req.user, farm_id, false);
      if (!farmCheck.ok) {
        return res.status(farmCheck.status).json({ error: farmCheck.error, code: farmCheck.code });
      }
    }

    const userScope = req.user.role === 'admin' ? 'admin' : `u${req.user.id}_f${req.user.farm_id || 0}`;
    const sfKey = `plants:nearby:${userScope}:${userLat.toFixed(5)}_${userLng.toFixed(5)}:${radiusMeters}:${farm_id || 'all'}`;

    const rows = await singleflight.do(sfKey, async () => {
      let query = `
        SELECT p.*, f.name as farm_name,
               (
                 6371000 * 2 * ASIN(SQRT(
                   POWER(SIN(RADIANS(p.latitude - $1) / 2), 2) +
                   COS(RADIANS($1)) * COS(RADIANS(p.latitude)) *
                   POWER(SIN(RADIANS(p.longitude - $2) / 2), 2)
                 ))
               ) AS distance_meters
        FROM plants p
        LEFT JOIN farms f ON f.id = p.farm_id
        WHERE p.latitude IS NOT NULL
          AND p.longitude IS NOT NULL
          AND p.deleted_at IS NULL
      `;
      const params = [userLat, userLng];
      let idx = 3;

      if (farm_id) {
        query += ` AND p.farm_id = $${idx}`;
        params.push(parseInt(farm_id, 10));
        idx++;
      }

      if (req.user.role !== 'admin') {
        query += ` AND (f.user_id = $${idx} OR f.user_id = $${idx + 1} OR p.farm_id = (SELECT farm_id FROM users WHERE id = $${idx}) OR p.created_by = $${idx})`;
        params.push(req.user.id, req.user.parent_user_id || 0);
        idx += 2;
      }

      query += ` AND (
        6371000 * 2 * ASIN(SQRT(
          POWER(SIN(RADIANS(p.latitude - $1) / 2), 2) +
          COS(RADIANS($1)) * COS(RADIANS(p.latitude)) *
          POWER(SIN(RADIANS(p.longitude - $2) / 2), 2)
        ))
      ) <= $${idx}`;
      params.push(radiusMeters);

      query += ` ORDER BY distance_meters ASC LIMIT 100`;

      const result = await pool.query(query, params);
      return result.rows.map(r => ({
        ...r,
        distance_meters: Math.round(parseFloat(r.distance_meters) * 10) / 10
      }));
    });

    res.json(rows);
  } catch (err) {
    console.error('Nearby GPS error:', err);
    res.status(500).json({ error: 'Lỗi server khi tìm kiếm cây theo GPS: ' + err.message });
  }
});

router.get('/smart-reminders', auth, async (req, res) => {
  try {
    const { farm_id } = req.query;
    if (farm_id && req.user.role !== 'admin') {
      const farmCheck = await authorizeFarmAccess(pool, req.user, farm_id, false);
      if (!farmCheck.ok) {
        return res.status(farmCheck.status).json({ error: farmCheck.error, code: farmCheck.code });
      }
    }
    let plantsQuery = 'SELECT * FROM plants WHERE (deleted_at IS NULL)';
    const params = [];
    if (farm_id) {
      plantsQuery += ' AND farm_id = $1';
      params.push(parseInt(farm_id, 10));
    } else if (req.user.role !== 'admin') {
      plantsQuery += ' AND (created_by = $1 OR farm_id = (SELECT farm_id FROM users WHERE id = $1) OR farm_id IN (SELECT id FROM farms WHERE user_id = $1 OR user_id = $2))';
      params.push(req.user.id, req.user.parent_user_id || 0);
    }

    const plantsRes = await pool.query(plantsQuery, params);
    const plantIds = plantsRes.rows.map(p => p.id);
    if (plantIds.length === 0) {
      return res.json([]);
    }
    const logsRes = await pool.query(
      'SELECT * FROM plant_logs WHERE is_deleted IS NOT TRUE AND plant_id = ANY($1::int[]) ORDER BY log_date DESC LIMIT 500',
      [plantIds]
    );

    const reminders = calculateSmartReminders(plantsRes.rows, logsRes.rows);
    res.json(reminders);
  } catch (err) {
    console.error('Smart reminders error:', err);
    res.status(500).json({ error: 'Lỗi server khi tính toán nhắc việc: ' + err.message });
  }
});

router.get('/logs/recent', auth, async (req, res) => {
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
});

router.get('/media/all', auth, async (req, res) => {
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
});

router.get('/reports/query', auth, async (req, res) => {
  try {
    const report = await queryIsoCareReport(pool, req.user, req.query);
    res.json({ success: true, ...report });
  } catch (err) {
    console.error('Error in GET /plants/reports/query:', err);
    res.status(500).json({ error: 'Lỗi truy vấn báo cáo ISO: ' + err.message });
  }
});

router.get('/logs/farm/:farmId(\\d+)', auth, async (req, res) => {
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
});

function toYmd(val) {
  if (!val) return '';
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  const s = String(val).trim();
  return s.length >= 10 ? s.slice(0, 10) : s;
}

function doesLogMatchUsageCategory(logType, usageRow) {
  const lt = String(logType || '').trim().toLowerCase();
  const note = String((usageRow && usageRow.note) || '').toLowerCase();
  if (lt && note.includes(lt)) return true;
  const hay = `${(usageRow && usageRow.supply_category) || ''} ${(usageRow && usageRow.supply_name) || ''}`.toLowerCase();
  if (lt.includes('tưới') && hay.includes('nước')) return true;
  if (lt.includes('phân') && hay.includes('phân')) return true;
  if (lt.includes('thuốc') && hay.includes('thuốc')) return true;
  if (lt.includes('nhân công') && hay.includes('nhân công')) return true;
  return false;
}

async function enrichPlantLogsWithSupplies(pool, plantId, rawLogs, reqUser) {
  let usagesRows = [];
  try {
    const usagesRes = await pool.query(
      `SELECT su.*, TO_CHAR(su.usage_date, 'YYYY-MM-DD') as usage_date_ymd,
              su.usage_date as used_date, su.usage_date as log_date,
              s.name as supply_name, s.category as supply_category, s.unit as supply_unit, s.image_url as supply_image_url,
              COALESCE(NULLIF(TRIM(pl.operator_name), ''), NULLIF(TRIM(usr.full_name), ''), 'Chủ trang trại') as operator_name,
              pl.equipment_used
       FROM supply_usages su
       LEFT JOIN supplies s ON su.supply_id = s.id
       LEFT JOIN users usr ON usr.id = su.user_id
       LEFT JOIN LATERAL (
         SELECT pl_inner.operator_name, pl_inner.equipment_used
         FROM plant_logs pl_inner
         WHERE pl_inner.plant_id = su.plant_id
           AND (pl_inner.log_date = su.usage_date OR pl_inner.created_at::date = su.usage_date)
         ORDER BY pl_inner.id DESC
         LIMIT 1
       ) pl ON true
       WHERE su.plant_id = $1
       ORDER BY su.usage_date DESC, su.id DESC`,
      [plantId]
    );
    usagesRows = usagesRes.rows;
  } catch (err) {
    console.warn('Lỗi query supply_usages LATERAL (sẽ thử fallback):', err.message);
    try {
      const fbRes = await pool.query(
        `SELECT su.*, TO_CHAR(su.usage_date, 'YYYY-MM-DD') as usage_date_ymd,
                su.usage_date as used_date, su.usage_date as log_date,
                s.name as supply_name, s.category as supply_category, s.unit as supply_unit, s.image_url as supply_image_url
         FROM supply_usages su
         LEFT JOIN supplies s ON su.supply_id = s.id
         WHERE su.plant_id = $1
         ORDER BY su.usage_date DESC, su.id DESC`,
        [plantId]
      );
      usagesRows = fbRes.rows;
    } catch (_) {
      usagesRows = [];
    }
  }

  const parsedDetailsList = (rawLogs || []).map((log) => {
    let d = (log && log.details) || {};
    if (typeof d === 'string') {
      try { d = JSON.parse(d); } catch (_) { d = {}; }
    }
    if (!d || typeof d !== 'object' || Array.isArray(d)) d = {};
    return { ...d };
  });

  const supplyIds = Array.from(new Set(
    parsedDetailsList
      .map((d) => Number(d.supply_id))
      .filter((n) => Number.isInteger(n) && n > 0)
  ));
  const supplyById = new Map();
  if (supplyIds.length > 0) {
    try {
      const supRes = await pool.query(
        'SELECT id, name, unit, category, image_url FROM supplies WHERE id = ANY($1::int[])',
        [supplyIds]
      );
      for (const s of (supRes.rows || [])) {
        supplyById.set(Number(s.id), s);
      }
    } catch (_) {}
  }

  const redactFinance = isUserFinanceRedacted(reqUser);

  return (rawLogs || []).map((log, i) => {
    const d = parsedDetailsList[i];
    const logYmd = toYmd(log.log_date || log.created_at);
    const sid = Number(d.supply_id);
    const matchedSupply = Number.isInteger(sid) && sid > 0 ? supplyById.get(sid) : null;
    const matchedUsage = usagesRows.find((u) => {
      const uYmd = u.usage_date_ymd || toYmd(u.usage_date);
      if (Number.isInteger(sid) && sid > 0 && Number(u.supply_id) === sid && (!logYmd || !uYmd || uYmd === logYmd)) {
        return true;
      }
      return logYmd && uYmd === logYmd && doesLogMatchUsageCategory(log.log_type, u);
    });

    if (matchedUsage) {
      if (!d.total_cost || parseFloat(d.total_cost) === 0) {
        d.total_cost = parseFloat(matchedUsage.total_cost) || 0;
      }
      if (!d.unit_price || parseFloat(d.unit_price) === 0) {
        d.unit_price = parseFloat(matchedUsage.unit_price) || 0;
      }
      if (d.usage_quantity === undefined && matchedUsage.quantity !== undefined && matchedUsage.quantity !== null) {
        d.usage_quantity = parseFloat(matchedUsage.quantity) || matchedUsage.quantity;
      }
      d.material_name = d.material_name || matchedUsage.supply_name || null;
      d.supply_name = d.supply_name || matchedUsage.supply_name || null;
    }

    const costVal = redactFinance
      ? 0
      : (parseFloat(d.total_cost || log.cost || (matchedUsage && matchedUsage.total_cost) || 0) || 0);
    const revenueVal = redactFinance
      ? 0
      : (parseFloat(d.total_revenue || d.revenue || d.price_per_tree || 0) || 0);
    const matName = d.material_name || d.supply_name || d.fertilizer_name || d.pesticide_name ||
      (matchedSupply && matchedSupply.name) || (matchedUsage && matchedUsage.supply_name) || null;
    const supplyImageUrl = (matchedSupply && matchedSupply.image_url) ||
      (matchedUsage && matchedUsage.supply_image_url) || d.supply_image_url || null;
    const supplyUnit = (matchedSupply && matchedSupply.unit) ||
      (matchedUsage && matchedUsage.supply_unit) || d.unit || null;
    const usageQty = d.usage_quantity !== undefined && d.usage_quantity !== null
      ? d.usage_quantity
      : (matchedUsage && matchedUsage.quantity !== undefined ? matchedUsage.quantity : (d.quantity !== undefined ? d.quantity : null));

    const enriched = {
      ...log,
      details: d,
      cost: costVal,
      revenue: revenueVal,
      material_name: matName,
      supply_image_url: supplyImageUrl,
      supply_unit: supplyUnit,
      usage_quantity: usageQty
    };
    return redactFinance ? sanitizeLogRowForUser(enriched, reqUser) : enriched;
  });
}

router.get('/:id(\\d+)', auth, async (req, res) => {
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
    const isOwner = Number(row.farm_owner_id) === Number(req.user.id);
    const isDirectlyAssigned = Number(row.assigned_to_user_id) === Number(req.user.id);
    const isSameFarmOrCreator = (req.user.farm_id && row.farm_id && Number(req.user.farm_id) === Number(row.farm_id))
      || (row.created_by && Number(row.created_by) === Number(req.user.id));

    if (req.user.role !== 'admin' && !isOwner) {
      if (req.user.view_plants_scope === 'assigned') {
        if (!isDirectlyAssigned) {
          return res.status(403).json({ error: 'Cây này không nằm trong danh sách cây bạn được giao phụ trách.' });
        }
      } else if (!isDirectlyAssigned && !isSameFarmOrCreator) {
        return res.status(403).json({ error: 'Bạn không có quyền truy cập thông tin cây này.' });
      }
    }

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
});

router.get('/:id(\\d+)/logs', auth, async (req, res) => {
  try {
    const plant = await pool.query(
      `SELECT p.id, p.created_by, p.assigned_to_user_id, f.user_id as farm_owner_id, p.farm_id
       FROM plants p
       LEFT JOIN farms f ON f.id = p.farm_id
       WHERE p.id=$1`, [req.params.id]
    );
    if (plant.rows.length === 0) return res.status(404).json({ error: 'Không tìm thấy.' });

    const row = plant.rows[0];
    const isOwner = Number(row.farm_owner_id) === Number(req.user.id);
    const isDirectlyAssigned = Number(row.assigned_to_user_id) === Number(req.user.id);
    const isSameFarmOrCreator = (req.user.farm_id && row.farm_id && Number(req.user.farm_id) === Number(row.farm_id))
      || (row.created_by && Number(row.created_by) === Number(req.user.id));

    if (req.user.role !== 'admin' && !isOwner) {
      if (req.user.view_plants_scope === 'assigned') {
        if (!isDirectlyAssigned) {
          return res.status(403).json({ error: 'Cây này không nằm trong danh sách cây bạn được giao phụ trách.' });
        }
      } else if (!isDirectlyAssigned && !isSameFarmOrCreator) {
        return res.status(403).json({ error: 'Bạn không có quyền truy cập thông tin cây này.' });
      }
    }

    let logsQuery = 'SELECT pl.*, u.full_name as creator_name, u.phone as creator_phone, u.email as creator_email FROM plant_logs pl LEFT JOIN users u ON u.id = pl.created_by WHERE pl.plant_id = $1 AND (pl.is_deleted IS NOT TRUE)';
    const logsParams = [req.params.id];
    let idx = 2;

    if (req.user.role !== 'admin' && !isOwner) {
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
});

router.post('/batch', auth, admin, async (req, res) => {
  const client = await pool.connect();
  try {
    const { farm_id, plant_type, plant_variety, plant_age, health_status, schema_id, is_public, items } = req.body;
    if (!plant_type) {
      return res.status(400).json({ error: 'Loại cây là bắt buộc.' });
    }
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Danh sách cây import trống.' });
    }

    await client.query('BEGIN');
    const inserted = [];

    for (const item of items) {
      const stt = item.stt || '';
      const slug = stt ? `${req.user.id}_${farm_id || 0}_${stt}` : generateSlug(plant_type);
      const lat = parseFloat(item.n || item.latitude);
      const lng = parseFloat(item.e || item.longitude);
      const location = farm_id ? `Lô nhập CSV - STT ${stt}` : `Nhập CSV - STT ${stt}`;

      const resDb = await client.query(
        `INSERT INTO plants (public_slug, schema_id, plant_type, plant_variety, plant_age, health_status, location, data, is_public, farm_id, latitude, longitude, created_by, tree_code)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
         ON CONFLICT (public_slug) DO UPDATE
         SET schema_id = EXCLUDED.schema_id,
             plant_type = EXCLUDED.plant_type,
             plant_variety = EXCLUDED.plant_variety,
             plant_age = EXCLUDED.plant_age,
             health_status = EXCLUDED.health_status,
             location = EXCLUDED.location,
             is_public = EXCLUDED.is_public,
             farm_id = EXCLUDED.farm_id,
             latitude = EXCLUDED.latitude,
             longitude = EXCLUDED.longitude,
             created_by = EXCLUDED.created_by,
             tree_code = EXCLUDED.tree_code,
             updated_at = NOW()
         RETURNING id`,
        [slug, schema_id || null, plant_type, plant_variety || '', plant_age || '', health_status || 'Tốt',
         location, JSON.stringify({}), is_public !== false, farm_id || null, lat, lng, req.user.id, stt]
      );
      inserted.push(resDb.rows[0].id);
    }

    await client.query('COMMIT');
    res.status(201).json({ success: true, count: inserted.length, ids: inserted });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Batch import error:', err);
    res.status(500).json({ error: 'Lỗi server khi import lô cây: ' + err.message });
  } finally {
    client.release();
  }
});

router.post('/batch-range', auth, async (req, res) => {
  if (req.user && req.user.sub_role === 'auditor_readonly') {
    return res.status(403).json({
      error: 'Tài khoản kiểm toán viên chỉ có quyền xem dữ liệu.',
      code: 'AUDITOR_READONLY'
    });
  }
  const client = await pool.connect();
  try {
    const {
      items,
      tree_codes,
      start_num,
      end_num,
      prefix,
      pad_zeros,
      plant_type,
      plant_variety,
      planting_date,
      plant_age,
      health_status,
      location,
      data,
      is_public,
      farm_id,
      latitude,
      longitude,
      schema_id
    } = req.body;

    if (req.user.role !== 'admin') {
      if (!farm_id) {
        return res.status(400).json({ error: 'Vui lòng chọn trang trại để tạo cây trồng.' });
      }
      const farmCheck = await client.query('SELECT id, user_id FROM farms WHERE id = $1', [farm_id]);
      if (farmCheck.rows.length === 0) {
        return res.status(404).json({ error: 'Trang trại không tồn tại.' });
      }
      const f = farmCheck.rows[0];
      const isOwner = Number(f.user_id) === Number(req.user.id);
      const isMember = req.user.farm_id && Number(req.user.farm_id) === Number(farm_id);
      if (!isOwner && !isMember) {
        return res.status(403).json({ error: 'Bạn không có quyền thêm cây vào trang trại này.' });
      }
    }

    if (!plant_type || !plant_type.trim()) {
      return res.status(400).json({ error: 'Loại cây là bắt buộc.' });
    }

    let treesToInsert = [];

    if (Array.isArray(items) && items.length > 0) {
      treesToInsert = items.map((it, idx) => {
        const code = String(it.tree_code || it.code || `Tree-${idx + 1}`).trim();
        const pLat = it.latitude !== undefined && it.latitude !== '' && !isNaN(parseFloat(it.latitude)) ? parseFloat(it.latitude) : (latitude !== undefined && latitude !== '' ? parseFloat(latitude) : null);
        const pLng = it.longitude !== undefined && it.longitude !== '' && !isNaN(parseFloat(it.longitude)) ? parseFloat(it.longitude) : (longitude !== undefined && longitude !== '' ? parseFloat(longitude) : null);
        const pLoc = (it.location !== undefined ? it.location : location || '').trim();
        const pPlot = (it.plot_code !== undefined ? it.plot_code : '').trim();
        const pRow = it.row_number !== undefined && it.row_number !== null && !isNaN(parseInt(it.row_number, 10)) ? parseInt(it.row_number, 10) : null;
        const pDate = it.planting_date || planting_date || null;
        const pAge = (it.plant_age !== undefined ? it.plant_age : plant_age || '').trim();
        const pHealth = it.health_status || health_status || 'Tốt';
        const pType = (it.plant_type || plant_type).trim();
        const pVariety = (it.plant_variety !== undefined ? it.plant_variety : plant_variety || '').trim();
        const pYield = it.initial_yield !== undefined ? it.initial_yield : (req.body.initial_yield || (data && data.initial_yield) || '');
        const pDiseases = it.past_diseases !== undefined ? it.past_diseases : (req.body.past_diseases || (data && data.past_diseases) || []);
        return {
          code,
          location: pLoc,
          plot_code: pPlot,
          row_number: pRow,
          latitude: pLat,
          longitude: pLng,
          planting_date: pDate,
          plant_age: pAge,
          health_status: pHealth,
          plant_type: pType,
          plant_variety: pVariety,
          initial_yield: pYield,
          past_diseases: pDiseases
        };
      }).filter(t => t.code);
    } else if (Array.isArray(tree_codes) && tree_codes.length > 0) {
      const bYield = req.body.initial_yield || (data && data.initial_yield) || '';
      const bDiseases = req.body.past_diseases || (data && data.past_diseases) || [];
      treesToInsert = tree_codes.map(c => String(c).trim()).filter(Boolean).map(code => ({
        code,
        location: (location || '').trim(),
        latitude: latitude !== undefined && latitude !== '' ? parseFloat(latitude) : null,
        longitude: longitude !== undefined && longitude !== '' ? parseFloat(longitude) : null,
        planting_date: planting_date || null,
        plant_age: (plant_age || '').trim(),
        health_status: health_status || 'Tốt',
        plant_type: plant_type.trim(),
        plant_variety: (plant_variety || '').trim(),
        initial_yield: bYield,
        past_diseases: bDiseases
      }));
    } else if (start_num !== undefined && end_num !== undefined) {
      const s = parseInt(start_num, 10);
      const e = parseInt(end_num, 10);
      if (isNaN(s) || isNaN(e) || s > e) {
        return res.status(400).json({ error: 'Dải số thứ tự không hợp lệ (số bắt đầu phải nhỏ hơn hoặc bằng số kết thúc).' });
      }
      if (e - s + 1 > 500) {
        return res.status(400).json({ error: 'Mỗi lần tạo hàng loạt tối đa 500 cây.' });
      }
      const pre = prefix || '';
      const padLen = pad_zeros ? Math.max(String(start_num).length, String(end_num).length) : 0;
      const bYield = req.body.initial_yield || (data && data.initial_yield) || '';
      const bDiseases = req.body.past_diseases || (data && data.past_diseases) || [];
      for (let i = s; i <= e; i++) {
        const numStr = padLen > 1 ? String(i).padStart(padLen, '0') : String(i);
        treesToInsert.push({
          code: `${pre}${numStr}`,
          location: (location || '').trim(),
          latitude: latitude !== undefined && latitude !== '' ? parseFloat(latitude) : null,
          longitude: longitude !== undefined && longitude !== '' ? parseFloat(longitude) : null,
          planting_date: planting_date || null,
          plant_age: (plant_age || '').trim(),
          health_status: health_status || 'Tốt',
          plant_type: plant_type.trim(),
          plant_variety: (plant_variety || '').trim(),
          initial_yield: bYield,
          past_diseases: bDiseases
        });
      }
    }

    if (treesToInsert.length === 0) {
      return res.status(400).json({ error: 'Danh sách mã cây cần tạo trống.' });
    }

    if (treesToInsert.length > 500) {
      return res.status(400).json({ error: 'Mỗi lần tạo hàng loạt tối đa 500 cây.' });
    }

    await client.query('BEGIN');
    const insertedIds = [];
    const resolvedPlots = new Set();

    for (const tree of treesToInsert) {
      const slug = `${farm_id || 0}_${tree.code}`;

      let plotCode = tree.plot_code || null;
      let rowNum = tree.row_number !== undefined && tree.row_number !== null ? parseInt(tree.row_number, 10) : null;
      if (!plotCode && tree.location) {
        const parts = tree.location.split(',');
        if (parts[0]) {
          plotCode = parts[0].trim();
          if (!/^lô\s+/i.test(plotCode) && /^[a-zA-Z0-9\-_]+$/.test(plotCode)) {
            plotCode = 'Lô ' + plotCode;
          }
        }
        if (parts[1] && /hàng\s*(\d+)/i.test(parts[1])) {
          const match = parts[1].match(/hàng\s*(\d+)/i);
          if (match) rowNum = parseInt(match[1], 10);
        }
      }

      if (farm_id && plotCode) {
        const plotKey = `${farm_id}:${plotCode.toUpperCase()}`;
        if (!resolvedPlots.has(plotKey)) {
          resolvedPlots.add(plotKey);
          try {
            const existingPlot = await client.query(
              'SELECT id FROM farm_plots WHERE farm_id = $1 AND UPPER(plot_code) = UPPER($2) LIMIT 1',
              [farm_id, plotCode]
            );
            if (existingPlot.rows.length === 0) {
              await client.query(
                'INSERT INTO farm_plots (farm_id, plot_code, plot_name) VALUES ($1, $2, $3)',
                [farm_id, plotCode, `Lô ${plotCode}`]
              );
            }
          } catch (_) {}
        }
      }

      const itemData = {
        ...(data || {}),
        ...(tree.initial_yield ? { initial_yield: tree.initial_yield } : {}),
        ...(tree.past_diseases && tree.past_diseases.length ? { past_diseases: tree.past_diseases } : {})
      };

      const resDb = await client.query(
        `INSERT INTO plants (public_slug, schema_id, plant_type, plant_variety, planting_date, plant_age, health_status, location, plot_code, row_number, data, is_public, farm_id, latitude, longitude, created_by, tree_code)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
         ON CONFLICT (public_slug) DO UPDATE
         SET schema_id = EXCLUDED.schema_id,
             plant_type = EXCLUDED.plant_type,
             plant_variety = EXCLUDED.plant_variety,
             planting_date = EXCLUDED.planting_date,
             plant_age = EXCLUDED.plant_age,
             health_status = EXCLUDED.health_status,
             location = EXCLUDED.location,
             plot_code = EXCLUDED.plot_code,
             row_number = EXCLUDED.row_number,
             data = EXCLUDED.data,
             is_public = EXCLUDED.is_public,
             farm_id = EXCLUDED.farm_id,
             latitude = EXCLUDED.latitude,
             longitude = EXCLUDED.longitude,
             created_by = EXCLUDED.created_by,
             tree_code = EXCLUDED.tree_code,
             updated_at = NOW()
         RETURNING id`,
        [slug, schema_id || null, tree.plant_type, tree.plant_variety, tree.planting_date || null, tree.plant_age, tree.health_status,
         tree.location, plotCode, rowNum, JSON.stringify(itemData), is_public !== false, farm_id || null, tree.latitude, tree.longitude, req.user.id, tree.code]
      );

      const newId = resDb.rows[0].id;
      insertedIds.push(newId);

      const pubUrl = generatePublicPlantUrl(farm_id || null, newId, null);
      await client.query('UPDATE plants SET public_url = $1 WHERE id = $2', [pubUrl, newId]);
    }

    await client.query('COMMIT');

    const broadcast = req.app.get('broadcast');
    if (broadcast) broadcast('plants_updated');

    res.status(201).json({
      success: true,
      count: insertedIds.length,
      inserted_ids: insertedIds,
      items: treesToInsert.map((t, idx) => ({ id: insertedIds[idx], code: t.code })),
      first_code: treesToInsert[0].code,
      last_code: treesToInsert[treesToInsert.length - 1].code,
      message: `Đã tạo thành công ${insertedIds.length} cây từ ${treesToInsert[0].code} đến ${treesToInsert[treesToInsert.length - 1].code}!`
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Batch range creation error:', err);
    res.status(500).json({ error: 'Lỗi server khi tạo dải cây hàng loạt: ' + err.message });
  } finally {
    client.release();
  }
});

router.get('/farms/:farmId/plots', auth, async (req, res) => {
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
});

router.post('/', auth, async (req, res) => {
  try {
    const { schema_id, plant_type, plant_variety, planting_date, plant_age, health_status, location, plot_code, row_number, data, is_public, farm_id, latitude, longitude, tree_code, nfc_uid, initial_yield, past_diseases } = req.body;

    if (req.user.role !== 'admin') {
      if (!farm_id) {
        return res.status(400).json({ error: 'Vui lòng chọn trang trại để tạo cây trồng.' });
      }
      const farmCheck = await pool.query('SELECT id, user_id FROM farms WHERE id = $1', [farm_id]);
      if (farmCheck.rows.length === 0) {
        return res.status(404).json({ error: 'Trang trại không tồn tại.' });
      }
      const f = farmCheck.rows[0];
      const isOwner = Number(f.user_id) === Number(req.user.id);
      const isMember = req.user.farm_id && Number(req.user.farm_id) === Number(farm_id);
      if (!isOwner && !isMember) {
        return res.status(403).json({ error: 'Bạn không có quyền thêm cây vào trang trại này.' });
      }
    }

    let finalTreeCode = tree_code && tree_code.trim() ? tree_code.trim() : null;
    if (!finalTreeCode) {
      const year = new Date().getFullYear();
      const farmCode = farm_id ? `TT${String(farm_id).padStart(2, '0')}` : 'TT00';
      const countRes = await pool.query('SELECT COUNT(*)::int as count FROM plants WHERE farm_id IS NOT DISTINCT FROM $1', [farm_id || null]);
      const stt = String((countRes.rows[0].count || 0) + 1).padStart(3, '0');
      finalTreeCode = `${farmCode}-${year}-${stt}`;
    }

    const slug = finalTreeCode ? `${farm_id || 0}_${finalTreeCode}` : generateSlug(plant_type);
    const cleanNfcUid = formatStandardNfcUid(nfc_uid);

    let finalPlotCode = plot_code || null;
    let finalRowNum = row_number !== undefined && row_number !== null ? parseInt(row_number, 10) : null;
    if (!finalPlotCode && location) {
      const parts = location.split(',');
      if (parts[0]) {
        finalPlotCode = parts[0].trim();
        if (!/^lô\s+/i.test(finalPlotCode) && /^[a-zA-Z0-9\-_]+$/.test(finalPlotCode)) {
          finalPlotCode = 'Lô ' + finalPlotCode;
        }
      }
      if (parts[1] && /hàng\s*(\d+)/i.test(parts[1])) {
        const match = parts[1].match(/hàng\s*(\d+)/i);
        if (match) finalRowNum = parseInt(match[1], 10);
      }
    }

    if (farm_id && finalPlotCode) {
      try {
        await pool.query(
          `INSERT INTO farm_plots (farm_id, plot_code, plot_name)
           VALUES ($1, $2, $2)
           ON CONFLICT (farm_id, plot_code) DO NOTHING`,
          [farm_id, finalPlotCode]
        );
      } catch (_) {}
    }

    const plantData = {
      ...(data || {}),
      ...(initial_yield ? { initial_yield } : {}),
      ...(past_diseases && (Array.isArray(past_diseases) ? past_diseases.length : past_diseases) ? { past_diseases } : {})
    };

    const result = await pool.query(
      `INSERT INTO plants (public_slug, schema_id, plant_type, plant_variety, planting_date, plant_age, health_status, location, plot_code, row_number, data, is_public, farm_id, latitude, longitude, created_by, tree_code, nfc_uid)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
       ON CONFLICT (public_slug) DO UPDATE
       SET schema_id = EXCLUDED.schema_id,
           plant_type = EXCLUDED.plant_type,
           plant_variety = EXCLUDED.plant_variety,
           planting_date = EXCLUDED.planting_date,
           plant_age = EXCLUDED.plant_age,
           health_status = EXCLUDED.health_status,
           location = EXCLUDED.location,
           plot_code = EXCLUDED.plot_code,
           row_number = EXCLUDED.row_number,
           data = EXCLUDED.data,
           is_public = EXCLUDED.is_public,
           farm_id = EXCLUDED.farm_id,
           latitude = EXCLUDED.latitude,
           longitude = EXCLUDED.longitude,
           created_by = EXCLUDED.created_by,
           tree_code = EXCLUDED.tree_code,
           nfc_uid = COALESCE(EXCLUDED.nfc_uid, plants.nfc_uid),
           updated_at = NOW()
       RETURNING *`,
      [slug, schema_id || null, plant_type, plant_variety || '', planting_date || null, plant_age || '', health_status || 'Tốt',
       location, finalPlotCode, finalRowNum, JSON.stringify(plantData), is_public !== false, farm_id || null,
       latitude !== undefined && latitude !== null && latitude !== '' && Number.isFinite(Number(latitude)) ? parseFloat(latitude) : null,
       longitude !== undefined && longitude !== null && longitude !== '' && Number.isFinite(Number(longitude)) ? parseFloat(longitude) : null,
       req.user.id, finalTreeCode, cleanNfcUid]
    );

    const insertedPlant = result.rows[0];
    const publicUrl = generatePublicPlantUrl(insertedPlant.farm_id, insertedPlant.id, insertedPlant.nfc_uid);
    await pool.query('UPDATE plants SET public_url = $1 WHERE id = $2', [publicUrl, insertedPlant.id]);
    insertedPlant.public_url = publicUrl;

    if (insertedPlant.nfc_uid) {
      await syncPlantNfcToInventory(pool, {
        nfcUid: insertedPlant.nfc_uid,
        farmId: insertedPlant.farm_id,
        plantId: insertedPlant.id,
        userId: req.user.id,
        lat: insertedPlant.latitude,
        lng: insertedPlant.longitude
      });
    }

    await logAudit({
      actionType: 'CREATE_PLANT',
      tableName: 'plants',
      recordId: insertedPlant.id,
      userId: req.user.id,
      newData: insertedPlant,
      ipAddress: req.ip,
      notes: `Tạo mới cây #${insertedPlant.tree_code || insertedPlant.id}`
    });

    await invalidateAndBroadcast('plants_updated', {
      plant_id: insertedPlant.id,
      farm_id: insertedPlant.farm_id,
      action: 'create'
    }, ['farms_', 'plants_']);

    res.status(201).json(insertedPlant);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Lỗi server.' });
  }
});

router.put('/:id', auth, admin, async (req, res) => {
  try {
    const plantId = parseInt(req.params.id, 10);
    const existingRes = await pool.query('SELECT * FROM plants WHERE id=$1', [plantId]);
    if (existingRes.rows.length === 0) return res.status(404).json({ error: 'Không tìm thấy.' });
    const oldPlant = existingRes.rows[0];

    const { plant_type, plant_variety, planting_date, plant_age, health_status, location, data, is_public, schema_id, farm_id, latitude, longitude, tree_code, nfc_uid } = req.body;

    const finalSlug = oldPlant.public_slug || (tree_code ? `${req.user.id}_${farm_id || 0}_${tree_code}` : generateSlug(plant_type));
    const parsedFarmId = farm_id !== undefined && farm_id !== null && farm_id !== '' ? parseInt(farm_id, 10) : null;
    const parsedSchemaId = schema_id !== undefined && schema_id !== null && schema_id !== '' ? parseInt(schema_id, 10) : null;
    const parsedLat = (latitude !== undefined && latitude !== null && latitude !== '') ? parseFloat(latitude) : null;
    const parsedLng = (longitude !== undefined && longitude !== null && longitude !== '') ? parseFloat(longitude) : null;
    const finalNfcUid = nfc_uid !== undefined ? formatStandardNfcUid(nfc_uid) : oldPlant.nfc_uid;

    const result = await pool.query(
      `UPDATE plants
       SET plant_type=$1, plant_variety=$2, planting_date=$3, plant_age=$4, health_status=$5, location=$6,
           data=$7, is_public=$8, schema_id=$9, farm_id=$10, latitude=$11, longitude=$12, tree_code=$13,
           public_slug=$14, nfc_uid=$15, updated_at=NOW()
       WHERE id=$16 RETURNING *`,
      [plant_type, plant_variety, planting_date || null, plant_age, health_status, location,
       JSON.stringify(data || {}), is_public !== false, parsedSchemaId, parsedFarmId,
       (parsedLat !== null && !isNaN(parsedLat)) ? parsedLat : null,
       (parsedLng !== null && !isNaN(parsedLng)) ? parsedLng : null,
       tree_code || null,
       finalSlug,
       finalNfcUid,
       plantId]
    );

    const updatedPlant = result.rows[0];
    const publicUrl = generatePublicPlantUrl(updatedPlant.farm_id, updatedPlant.id, updatedPlant.nfc_uid);
    await pool.query('UPDATE plants SET public_url = $1 WHERE id = $2', [publicUrl, updatedPlant.id]);
    updatedPlant.public_url = publicUrl;

    if (updatedPlant.nfc_uid) {
      await syncPlantNfcToInventory(pool, {
        nfcUid: updatedPlant.nfc_uid,
        farmId: updatedPlant.farm_id,
        plantId: updatedPlant.id,
        userId: req.user.id,
        lat: updatedPlant.latitude,
        lng: updatedPlant.longitude
      });
    }

    try {
      await logAudit({
        actionType: 'UPDATE_PLANT',
        tableName: 'plants',
        recordId: plantId,
        userId: req.user.id,
        oldData: oldPlant,
        newData: updatedPlant,
        ipAddress: req.ip,
        notes: `Cập nhật thông tin cây #${updatedPlant.tree_code || plantId}`
      });
    } catch(auditErr) {
      console.warn('Audit log warning:', auditErr.message);
    }

    try {
      await invalidateAndBroadcast('plants_updated', {
        plant_id: updatedPlant.id,
        farm_id: updatedPlant.farm_id,
        action: 'update'
      }, ['farms_', 'plants_']);
      const { notifyFarmEvent } = require('../../services/notificationDispatcher');
      if (updatedPlant.farm_id) {
        notifyFarmEvent(updatedPlant.farm_id, {
          eventCode: 'PLANT_UPDATED',
          severity: 'warning',
          title: `Chỉnh sửa hồ sơ cây #${updatedPlant.tree_code || updatedPlant.id}`,
          message: `${req.user.full_name || req.user.email} vừa cập nhật thông tin cây trồng #${updatedPlant.tree_code || updatedPlant.id}.`,
          entityType: 'plant',
          entityId: updatedPlant.id,
          actorUserId: req.user.id,
          sendEmail: false
        }).catch(() => {});
      }
    } catch(wsErr) {
      console.warn('Broadcast warning:', wsErr.message);
    }

    res.json(updatedPlant);
  } catch (err) {
    console.error('Error updating plant:', err);
    res.status(500).json({ error: 'Lỗi server: ' + err.message });
  }
});

router.put('/:id/gps', auth, async (req, res) => {
  try {
    if (req.user && req.user.sub_role === 'auditor_readonly') {
      return res.status(403).json({
        error: 'Tài khoản kiểm toán viên chỉ có quyền xem dữ liệu.',
        code: 'AUDITOR_READONLY'
      });
    }
    const plantId = parseInt(req.params.id);
    const { latitude, longitude, location } = req.body;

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

    res.json({
      success: true,
      plant: updated.rows[0],
      message: msg
    });
  } catch (err) {
    console.error('GPS update error:', err);
    res.status(500).json({ error: 'Lỗi server khi cập nhật GPS: ' + err.message });
  }
});

router.post('/farms/:farmId/reorder-by-gps', auth, async (req, res) => {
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

    const N = gpsPlants.length;
    let meanLat = 0, meanLng = 0;
    gpsPlants.forEach(p => {
      meanLat += parseFloat(p.latitude);
      meanLng += parseFloat(p.longitude);
    });
    meanLat /= N;
    meanLng /= N;

    let cxx = 0, cyy = 0, cxy = 0;
    gpsPlants.forEach(p => {
      const dy = parseFloat(p.latitude) - meanLat;
      const dx = (parseFloat(p.longitude) - meanLng) * Math.cos(meanLat * Math.PI / 180);
      cxx += dx * dx;
      cyy += dy * dy;
      cxy += dx * dy;
    });

    let theta = 0.5 * Math.atan2(2 * cxy, cyy - cxx);

    gpsPlants.forEach(p => {
      const dy = parseFloat(p.latitude) - meanLat;
      const dx = (parseFloat(p.longitude) - meanLng) * Math.cos(meanLat * Math.PI / 180);

      const u = dy * Math.cos(theta) + dx * Math.sin(theta);
      const v = -dy * Math.sin(theta) + dx * Math.cos(theta);

      p._rawLat = parseFloat(p.latitude);
      p._rawLng = parseFloat(p.longitude);
      p._u = u;
      p._v = v;
    });

    let latCorr = 0;
    gpsPlants.forEach(p => {
      latCorr += p._u * (p._rawLat - meanLat);
    });
    if (latCorr < 0) {
      gpsPlants.forEach(p => { p._u = -p._u; });
    }

    let lngCorr = 0;
    gpsPlants.forEach(p => {
      lngCorr += p._v * (p._rawLng - meanLng);
    });
    if (lngCorr < 0) {
      gpsPlants.forEach(p => { p._v = -p._v; });
    }

    if (order_mode === 'by_columns') {
      const vVals = gpsPlants.map(p => p._v).sort((a,b) => a - b);
      const minV = vVals[0];
      const maxV = vVals[vVals.length - 1];
      const vRange = maxV - minV;

      gpsPlants.sort((a, b) => {
        const colA = a._v;
        const colB = b._v;
        if (Math.abs(colA - colB) > (vRange > 0 ? vRange * 0.25 : 0.00005)) {
          return colA - colB;
        }
        return b._u - a._u;
      });
    } else if (order_mode === 'snake') {
      const uVals = gpsPlants.map(p => p._u).sort((a,b) => b - a);
      const uRange = uVals[0] - uVals[uVals.length - 1];
      const rowStep = uRange > 0 ? (uRange / (N > 10 ? Math.min(Math.floor(N / 2), 40) : N)) : 0.0001;

      const rows = [];
      const sortedByU = [...gpsPlants].sort((a, b) => b._u - a._u);
      sortedByU.forEach(p => {
        let placed = false;
        for (const r of rows) {
          if (Math.abs(r.meanU - p._u) <= rowStep * 0.8) {
            r.plants.push(p);
            r.meanU = r.plants.reduce((sum, item) => sum + item._u, 0) / r.plants.length;
            placed = true;
            break;
          }
        }
        if (!placed) {
          rows.push({ meanU: p._u, plants: [p] });
        }
      });

      rows.sort((a, b) => b.meanU - a.meanU);

      const snakeSorted = [];
      rows.forEach((r, idx) => {
        if (idx % 2 === 0) {
          r.plants.sort((a, b) => a._v - b._v);
        } else {
          r.plants.sort((a, b) => b._v - a._v);
        }
        snakeSorted.push(...r.plants);
      });
      gpsPlants.length = 0;
      gpsPlants.push(...snakeSorted);
    } else {
      const uVals = gpsPlants.map(p => p._u).sort((a,b) => b - a);
      const uRange = (uVals[0] || 0) - (uVals[uVals.length - 1] || 0);
      const rowBand = uRange > 0 ? (uRange / (N > 4 ? Math.max(Math.floor(N / 2.2), 1) : N)) * 0.7 : 0.00003;

      gpsPlants.sort((a, b) => {
        if (Math.abs(a._u - b._u) < rowBand) {
          return a._v - b._v;
        }
        return b._u - a._u;
      });
    }

    const formatNumber = (num) => {
      const s = String(num);
      if (pad_digits > 0) {
        return s.padStart(pad_digits, '0');
      }
      return s;
    };

    const reorderedList = [];
    let currentNum = parseInt(start_number) || 1;

    for (const plant of gpsPlants) {
      const newCode = `${prefix}${formatNumber(currentNum)}`;
      reorderedList.push({
        id: plant.id,
        old_tree_code: plant.tree_code || String(plant.id),
        new_tree_code: newCode,
        nfc_uid: plant.nfc_uid,
        latitude: plant.latitude,
        longitude: plant.longitude,
        location: plant.location
      });
      currentNum++;
    }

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
      message: `✨ Đã sắp xếp lại mã số cho ${reorderedList.length} cây theo tọa độ GPS (${prefix}${formatNumber(start_number)} ➔ ${prefix}${formatNumber(start_number + reorderedList.length - 1)}) thành công!`,
      reordered_list: reorderedList
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Reorder trees by GPS error:', err);
    res.status(500).json({ error: 'Lỗi server khi sắp xếp lại mã cây: ' + err.message });
  } finally {
    client.release();
  }
});

router.get('/reports', auth, async (req, res) => {
  try {
    const isAdmin = req.user.role === 'admin';
    const query = isAdmin
      ? `SELECT sr.id, sr.user_id, sr.farm_id, sr.plant_id, sr.title, sr.standard_code, sr.standard_label, sr.categories, sr.from_date, sr.to_date, sr.total_logs, sr.report_meta, sr.created_at, sr.updated_at, f.name as farm_name, u.full_name as creator_name
         FROM saved_reports sr
         LEFT JOIN farms f ON f.id = sr.farm_id
         LEFT JOIN users u ON u.id = sr.user_id
         ORDER BY sr.updated_at DESC, sr.id DESC
         LIMIT 200`
      : `SELECT sr.id, sr.user_id, sr.farm_id, sr.plant_id, sr.title, sr.standard_code, sr.standard_label, sr.categories, sr.from_date, sr.to_date, sr.total_logs, sr.report_meta, sr.created_at, sr.updated_at, f.name as farm_name, u.full_name as creator_name
         FROM saved_reports sr
         LEFT JOIN farms f ON f.id = sr.farm_id
         LEFT JOIN users u ON u.id = sr.user_id
         WHERE sr.user_id = $1 OR f.user_id = $1
         ORDER BY sr.updated_at DESC, sr.id DESC
         LIMIT 200`;
    const params = isAdmin ? [] : [req.user.id];
    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: 'Lỗi server khi tải thư viện báo cáo: ' + err.message });
  }
});

router.get('/reports/:id(\\d+)', auth, async (req, res) => {
  try {
    const reportId = parseInt(req.params.id, 10);
    const result = await pool.query(
      `SELECT sr.*, f.user_id as farm_owner_id, f.name as farm_name
       FROM saved_reports sr
       LEFT JOIN farms f ON f.id = sr.farm_id
       WHERE sr.id = $1`,
      [reportId]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Không tìm thấy báo cáo trong thư viện.' });
    }
    const row = result.rows[0];
    if (req.user.role !== 'admin' && row.user_id !== req.user.id && row.farm_owner_id !== req.user.id) {
      return res.status(403).json({ error: 'Bạn không có quyền truy cập báo cáo này.' });
    }
    res.json(row);
  } catch (err) {
    res.status(500).json({ error: 'Lỗi server khi tải chi tiết báo cáo: ' + err.message });
  }
});

router.post('/reports', auth, async (req, res) => {
  try {
    if (req.user.role !== 'admin' && req.user.sub_role === 'auditor_readonly') {
      return res.status(403).json({ error: 'Tài khoản Chỉ đọc (Auditor) không được phép lưu báo cáo mới.' });
    }
    const {
      title,
      farm_id,
      plant_id,
      standard_code,
      standard_label,
      categories,
      from_date,
      to_date,
      total_logs,
      report_html,
      report_meta
    } = req.body || {};

    const cleanTitle = String(title || '').trim();
    if (!cleanTitle) {
      return res.status(400).json({ error: 'Vui lòng nhập tiêu đề báo cáo.' });
    }
    if (!report_html || typeof report_html !== 'string') {
      return res.status(400).json({ error: 'Nội dung báo cáo không hợp lệ.' });
    }

    const parsedFarmId = (farm_id && farm_id !== 'all' && !isNaN(parseInt(farm_id, 10))) ? parseInt(farm_id, 10) : null;
    const parsedPlantId = (plant_id && plant_id !== 'all' && !isNaN(parseInt(plant_id, 10))) ? parseInt(plant_id, 10) : null;
    if (parsedFarmId && req.user.role !== 'admin') {
      const farmCheck = await authorizeFarmAccess(pool, req.user, parsedFarmId, false);
      if (!farmCheck.ok) {
        return res.status(farmCheck.status).json({ error: farmCheck.error, code: farmCheck.code });
      }
    }
    if (parsedPlantId && req.user.role !== 'admin') {
      const plantCheck = await authorizePlantAccess(pool, req.user, parsedPlantId, false);
      if (!plantCheck.ok) {
        return res.status(plantCheck.status).json({ error: plantCheck.error, code: plantCheck.code });
      }
    }

    const safeReportHtml = report_html
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/javascript\s*:/gi, '');
    const catsJson = JSON.stringify(Array.isArray(categories) ? categories : []);
    const metaJson = JSON.stringify(report_meta && typeof report_meta === 'object' ? report_meta : {});

    const insertRes = await pool.query(
      `INSERT INTO saved_reports (
        user_id, farm_id, plant_id, title, standard_code, standard_label,
        categories, from_date, to_date, total_logs, report_html, report_meta
      ) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10, $11, $12::jsonb)
      RETURNING id, user_id, farm_id, plant_id, title, standard_code, standard_label, categories, from_date, to_date, total_logs, report_meta, created_at, updated_at`,
      [
        req.user.id,
        parsedFarmId,
        parsedPlantId,
        cleanTitle.slice(0, 255),
        String(standard_code || 'vietgap_globalgap_iso').slice(0, 80),
        String(standard_label || ''),
        catsJson,
        from_date ? String(from_date).slice(0, 20) : null,
        to_date ? String(to_date).slice(0, 20) : null,
        parseInt(total_logs, 10) || 0,
        safeReportHtml,
        metaJson
      ]
    );
    res.status(201).json(insertRes.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Lỗi server khi lưu báo cáo vào thư viện: ' + err.message });
  }
});

router.patch('/reports/:id(\\d+)', auth, async (req, res) => {
  try {
    const reportId = parseInt(req.params.id, 10);
    const cleanTitle = String(req.body?.title || '').trim();
    if (!cleanTitle) {
      return res.status(400).json({ error: 'Tiêu đề báo cáo không được để trống.' });
    }
    const existing = await pool.query(
      `SELECT sr.id, sr.user_id, f.user_id as farm_owner_id FROM saved_reports sr LEFT JOIN farms f ON f.id = sr.farm_id WHERE sr.id = $1`,
      [reportId]
    );
    if (existing.rows.length === 0) {
      return res.status(404).json({ error: 'Không tìm thấy báo cáo.' });
    }
    const row = existing.rows[0];
    if (req.user.role !== 'admin' && row.user_id !== req.user.id && row.farm_owner_id !== req.user.id) {
      return res.status(403).json({ error: 'Bạn không có quyền đổi tên báo cáo này.' });
    }
    const updated = await pool.query(
      `UPDATE saved_reports SET title = $1, updated_at = NOW() WHERE id = $2
       RETURNING id, user_id, farm_id, plant_id, title, standard_code, standard_label, categories, from_date, to_date, total_logs, report_meta, created_at, updated_at`,
      [cleanTitle.slice(0, 255), reportId]
    );
    res.json(updated.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Lỗi server khi đổi tên báo cáo: ' + err.message });
  }
});

router.delete('/reports/:id(\\d+)', auth, async (req, res) => {
  try {
    const reportId = parseInt(req.params.id, 10);
    const existing = await pool.query(
      `SELECT sr.id, sr.user_id, f.user_id as farm_owner_id FROM saved_reports sr LEFT JOIN farms f ON f.id = sr.farm_id WHERE sr.id = $1`,
      [reportId]
    );
    if (existing.rows.length === 0) {
      return res.status(404).json({ error: 'Không tìm thấy báo cáo.' });
    }
    const row = existing.rows[0];
    if (req.user.role !== 'admin' && row.user_id !== req.user.id && row.farm_owner_id !== req.user.id) {
      return res.status(403).json({ error: 'Bạn không có quyền xóa báo cáo này.' });
    }
    await pool.query(`DELETE FROM saved_reports WHERE id = $1`, [reportId]);
    res.json({ success: true, id: reportId });
  } catch (err) {
    res.status(500).json({ error: 'Lỗi server khi xóa báo cáo: ' + err.message });
  }
});

module.exports = router;
