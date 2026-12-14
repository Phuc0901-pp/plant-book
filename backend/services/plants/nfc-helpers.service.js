const {
  pool, nfcSecurity, generatePublicPlantUrl
} = require('../../routes/plants/helpers');

async function authorizeFarmMember(db, user, rawFarmId, forbiddenMsg) {
  const farmId = parseInt(rawFarmId);
  if (isNaN(farmId)) {
    return { ok: false, status: 400, error: 'Mã trang trại không hợp lệ.' };
  }
  if (user.role !== 'admin' && Number(user.farm_id) !== farmId) {
    const farmCheck = await db.query('SELECT user_id FROM farms WHERE id = $1', [farmId]);
    if (farmCheck.rows.length === 0 || (Number(farmCheck.rows[0].user_id) !== Number(user.id) && Number(user.farm_id) !== farmId)) {
      return { ok: false, status: 403, error: forbiddenMsg };
    }
  }
  return { ok: true, farmId };
}

function normalizeLatLng(latitude, longitude) {
  let lat = latitude !== undefined && latitude !== '' && latitude !== null ? parseFloat(latitude) : null;
  let lng = longitude !== undefined && longitude !== '' && longitude !== null ? parseFloat(longitude) : null;
  if (lat !== null && lng !== null && Math.abs(lat) > 90 && Math.abs(lng) <= 90) {
    const tmp = lat;
    lat = lng;
    lng = tmp;
  }
  return { lat, lng };
}

async function fetchFarmInventory(db, farmId, orderByAssigned = true) {
  const orderSql = orderByAssigned
    ? "CASE WHEN n.status = 'assigned' THEN 0 ELSE 1 END, n.id DESC"
    : 'n.id DESC';
  const items = await db.query(
    `SELECT n.*, p.tree_code, p.plant_type, p.plant_variety, p.health_status, p.location, p.latitude, p.longitude, p.public_url, p.data as plant_data
     FROM nfc_tags_inventory n
     LEFT JOIN plants p ON (n.plant_id = p.id AND p.deleted_at IS NULL)
     WHERE n.farm_id = $1 OR p.farm_id = $1
     ORDER BY ${orderSql}`,
    [farmId]
  );
  return items.rows;
}

function buildInventoryStats(rows) {
  return {
    total: rows.length,
    assigned: rows.filter(r => r.status === 'assigned' || r.plant_id != null).length,
    unassigned: rows.filter(r => r.status !== 'assigned' && r.plant_id == null).length
  };
}

async function clearPlantsForTag(client, farmId, plantId, nfcUid) {
  const pRes = await client.query(
    'SELECT id FROM plants WHERE (id = $1 OR UPPER(nfc_uid) = UPPER($2)) AND farm_id = $3',
    [plantId || 0, nfcUid, farmId]
  );
  for (const p of pRes.rows) {
    const standardUrl = generatePublicPlantUrl(farmId, p.id, null);
    await client.query(
      'UPDATE plants SET nfc_uid = NULL, latitude = NULL, longitude = NULL, public_url = $1, updated_at = NOW() WHERE id = $2',
      [standardUrl, p.id]
    );
  }
}

function broadcastPlantsUpdated(req, payload) {
  const broadcast = req.app.get('broadcast');
  if (broadcast) broadcast('plants_updated', payload);
}

function getPool() {
  return pool;
}

function getNfcSecurity() {
  return nfcSecurity;
}

module.exports = {
  authorizeFarmMember,
  normalizeLatLng,
  fetchFarmInventory,
  buildInventoryStats,
  clearPlantsForTag,
  broadcastPlantsUpdated,
  getPool,
  getNfcSecurity
};
