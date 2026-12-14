const { isUserFinanceRedacted, sanitizeLogRowForUser } = require('../../routes/plants/helpers');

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

async function fetchPlantSupplyUsages(pool, plantId) {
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
    return usagesRes.rows;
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
      return fbRes.rows;
    } catch (_) {
      return [];
    }
  }
}

async function enrichPlantLogsWithSupplies(pool, plantId, rawLogs, reqUser) {
  const usagesRows = await fetchPlantSupplyUsages(pool, plantId);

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

module.exports = { enrichPlantLogsWithSupplies };
