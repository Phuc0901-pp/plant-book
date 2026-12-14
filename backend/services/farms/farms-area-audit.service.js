const pool = require('../../config/db');
const { delCacheByPattern } = require('../../config/redis');
const { auditAndNormalizeFarmArea } = require('../unitConversionService');

async function auditNormalizeAreas(req, res) {
  try {
    const dryRun = !(req.body && req.body.dry_run === false);
    const farmsRes = await pool.query(`
      SELECT f.id, f.name, f.area, f.polygon_coordinates,
             COUNT(DISTINCT p.id)::int as plant_count
      FROM farms f
      LEFT JOIN plants p ON p.farm_id = f.id AND p.deleted_at IS NULL
      WHERE COALESCE(f.is_deleted, false) = false
      GROUP BY f.id
      ORDER BY f.id ASC
    `);

    const items = [];
    let anomaliesFound = 0;
    let repairedCount = 0;

    for (const farm of farmsRes.rows || []) {
      const audit = auditAndNormalizeFarmArea(farm, farm.plant_count);
      if (audit.anomaly) {
        anomaliesFound += 1;
        if (!dryRun && audit.normalizedM2 > 0) {
          await pool.query(
            `UPDATE farms SET area = $1, updated_at = NOW() WHERE id = $2`,
            [audit.normalizedM2, farm.id]
          );
          repairedCount += 1;
        }
      }
      items.push({
        farm_id: farm.id,
        name: farm.name,
        plant_count: farm.plant_count,
        ...audit
      });
    }

    if (!dryRun && repairedCount > 0) {
      await delCacheByPattern('farms_');
    }

    res.json({
      success: true,
      dry_run: dryRun,
      total_farms: items.length,
      anomalies_found: anomaliesFound,
      repaired_count: repairedCount,
      items
    });
  } catch (err) {
    console.error('Error auditing farm areas:', err);
    res.status(500).json({ error: 'Lỗi kiểm tra chuẩn hóa diện tích trang trại: ' + err.message });
  }
}

module.exports = { auditNormalizeAreas };
