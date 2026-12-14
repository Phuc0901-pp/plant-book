const pool = require('../../config/db');
const { ensureFarmApiColumns } = require('./farms-api-control.service');
const { authenticateDatasetRequest, fetchDatasetQueries } = require('./farms-dataset-auth.service');
const { enrichNfcTags, verifyLogHashChain, groupMediaByPlant } = require('./farms-dataset-chain.service');
const { buildNormalizedLogsAndIncidents } = require('./farms-dataset-logs.service');
const { summarizeSupplies } = require('./farms-dataset-supplies.service');
const { formatPlantsAndBiomass, buildFarmMediaGallery } = require('./farms-dataset-plants.service');
const { assembleFullDatasetPayload } = require('./farms-dataset-payload.service');

async function exportFullDataset(req, res) {
  try {
    await ensureFarmApiColumns();
    const farmId = parseInt(req.params.id, 10);
    if (isNaN(farmId)) {
      return res.status(400).json({ error: 'Mã trang trại (farm_id) không hợp lệ.' });
    }

    const farmRes = await pool.query(`
      SELECT f.*,
             COALESCE(f.api_enabled, true) as is_api_enabled,
             COALESCE(f.api_key_version, 1) as current_api_key_version,
             COALESCE(u.id, u_assigned.id) as owner_id,
             COALESCE(u.full_name, u_assigned.full_name) as owner_name,
             COALESCE(u.email, u_assigned.email) as owner_email,
             COALESCE(u.phone, u_assigned.phone) as owner_phone,
             COALESCE(u.account_tier, u_assigned.account_tier, 'normal') as owner_account_tier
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
    `, [farmId]);

    if (farmRes.rows.length === 0) {
      return res.status(404).json({ error: 'Không tìm thấy trang trại.' });
    }
    const farm = farmRes.rows[0];

    if (farm.is_api_enabled === false) {
      return res.status(403).json({
        error: 'Đường dẫn API dữ liệu của trang trại này đã bị Quản trị viên (Admin) ngắt kết nối hoặc tạm khóa.',
        code: 'API_ACCESS_DISABLED',
        farm_id: farmId
      });
    }

    const providedApiKey = req.query.api_key || req.headers['x-api-key'];
    const authResult = await authenticateDatasetRequest(req, farm, farmId, providedApiKey);
    if (!authResult.ok) {
      return res.status(authResult.status).json(authResult.body);
    }
    const { effectiveSubRole, isRestrictedCareWorker } = authResult;

    const updatedAfterRaw = req.query.updated_after ? new Date(String(req.query.updated_after)) : null;
    const hasValidUpdatedAfter = updatedAfterRaw && !isNaN(updatedAfterRaw.getTime());

    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');

    const [plotsRes, plantsRes, logsRes, mediaRes, suppliesRes, supplyUsagesRes, nfcRes, devicesRes, iotRes] = await fetchDatasetQueries(farmId, farm.owner_id);

    const allPlantsRaw = plantsRes.rows;
    const allLogsRaw = logsRes.rows;
    const allMedia = mediaRes.rows;
    const supplies = suppliesRes.rows;
    const allSupplyUsages = supplyUsagesRes.rows;

    const { nfcByPlant, enrichedNfcTags } = enrichNfcTags(nfcRes.rows);
    const { hashVerifiedLogs, genesisHash, runningPrevHash, chainIntact, tamperedLogIds } = verifyLogHashChain(allLogsRaw);

    const allLogs = (hasValidUpdatedAfter
      ? hashVerifiedLogs.filter(l => new Date(l.updated_at || l.created_at || l.log_date) > updatedAfterRaw)
      : hashVerifiedLogs
    ).slice().reverse();

    const plants = hasValidUpdatedAfter
      ? allPlantsRaw.filter(p => new Date(p.updated_at || p.created_at) > updatedAfterRaw || allLogs.some(l => l.plant_id === p.id))
      : allPlantsRaw;

    const supplyUsages = hasValidUpdatedAfter
      ? allSupplyUsages.filter(su => new Date(su.created_at || su.usage_date) > updatedAfterRaw)
      : allSupplyUsages;

    const mediaByPlant = groupMediaByPlant(allMedia);
    const logSummary = buildNormalizedLogsAndIncidents(allLogs, isRestrictedCareWorker);
    const supplySummary = summarizeSupplies(supplies, supplyUsages, isRestrictedCareWorker);
    const plantSummary = formatPlantsAndBiomass(plants, farmId, logSummary.logsByPlant, mediaByPlant, nfcByPlant);
    const farmMediaGallery = buildFarmMediaGallery(plantSummary.formattedPlants);

    const payload = assembleFullDatasetPayload(req, {
      farm, farmId, providedApiKey, effectiveSubRole, hasValidUpdatedAfter, updatedAfterRaw,
      isRestrictedCareWorker, plotsRows: plotsRes.rows, ...supplySummary, supplyUsages, ...plantSummary,
      ...logSummary, iotRows: iotRes.rows, devicesRows: devicesRes.rows, enrichedNfcTags,
      farmMediaGallery, chainIntact, hashVerifiedLogs, tamperedLogIds, genesisHash, runningPrevHash
    });

    res.json(payload);
  } catch (err) {
    console.error('Error exporting full farm dataset:', err);
    res.status(500).json({ error: 'Lỗi server khi xuất toàn bộ dữ liệu trang trại: ' + err.message });
  }
}

module.exports = { exportFullDataset };
