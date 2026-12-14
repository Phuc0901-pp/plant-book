const {
  pool, singleflight, calculateSmartReminders, authorizeFarmAccess
} = require('../../routes/plants/helpers');
const { encodeCursor, decodeCursor } = require('../../utils/cursorCodec');
const { checkConditionalEtag } = require('../../utils/etagHelper');
const { PAGINATION_LIMITS } = require('../../constants/database.constants');
const { fetchPlantsListRows } = require('./core-list-query.service');

async function listPlants(req, res) {
  try {
    const { cursor, pagination, limit } = req.query;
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

    const rows = await fetchPlantsListRows(req.user, req.query, decodedCursor, useCursor, pageLimit);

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
}

async function getNearbyGpsPlants(req, res) {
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
}

async function getSmartReminders(req, res) {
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
}

module.exports = {
  listPlants,
  getNearbyGpsPlants,
  getSmartReminders
};
