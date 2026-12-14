const { buildCarbonMetricsPayload, buildFarmProfileSection, buildFinancialSummarySection } = require('./farms-dataset-metrics.service');

function assembleFullDatasetPayload(req, ctx) {
  const {
    farm, farmId, providedApiKey, effectiveSubRole, hasValidUpdatedAfter, updatedAfterRaw,
    isRestrictedCareWorker, plotsRows, formattedSupplies, supplyUsages, formattedPlants,
    diseaseRecords, harvestRecords, iotRows, devicesRows, enrichedNfcTags, farmMediaGallery,
    chainIntact, hashVerifiedLogs, tamperedLogIds, genesisHash, runningPrevHash,
    annualAgeStratifiedCo2Tco2e, ageStrataBreakdown, totalAboveGroundBiomassKg, totalFertilizerKgUsed,
    totalHarvestWeightKg, totalHarvestFruits, totalInventoryInflowVnd, currentStockValueVnd,
    totalCumulativeConsumptionVnd, consumptionByCategory, totalRevenue
  } = ctx;

  const nowIso = new Date().toISOString();
  const protocol = req.headers['x-forwarded-proto'] || req.protocol || 'https';
  const host = req.get('host');
  const apiKeyParam = providedApiKey ? `api_key=${encodeURIComponent(providedApiKey)}&` : '';
  const nextDeltaSyncUrl = `${protocol}://${host}/api/farms/${farmId}/full-dataset?${apiKeyParam}updated_after=${encodeURIComponent(nowIso)}`;

  const fullDatasetPayload = {
    schema_standard: 'AGTECH-ERP-GALLAGHER830-ISO25010-ISO27001-GLOBALGAP-CARBON-V2.0',
    exported_at: nowIso,
    currency: 'VND',
    coordinate_reference_system: 'EPSG:4326 (WGS84)',
    access_privilege_scope: effectiveSubRole,
    delta_sync_mode: hasValidUpdatedAfter ? {
      Incremental_Sync: true,
      updated_after_filter: updatedAfterRaw.toISOString()
    } : {
      Incremental_Sync: false,
      mode: 'FULL_SNAPSHOT'
    },
    updates: {
      href: nextDeltaSyncUrl,
      poll_interval_recommended_seconds: 30
    },
    farm_profile: buildFarmProfileSection(farm, plotsRows),
    financial_and_yield_summary: buildFinancialSummarySection({
      isRestrictedCareWorker,
      harvestRecords,
      totalHarvestWeightKg,
      totalHarvestFruits,
      totalInventoryInflowVnd,
      currentStockValueVnd,
      totalCumulativeConsumptionVnd,
      consumptionByCategory,
      totalRevenue
    }),
    supplies_and_inventory: {
      total_sku_count: formattedSupplies.length,
      total_usage_transactions: supplyUsages.length,
      inventory_catalog: formattedSupplies,
      cumulative_usage_ledger: supplyUsages.map(su => ({
        usage_id: su.id,
        supply_id: su.supply_id,
        supply_name: su.supply_name,
        category: su.supply_category,
        plant_id: su.plant_id,
        tree_code: su.tree_code || null,
        usage_date: su.usage_date,
        quantity_consumed: parseFloat(su.quantity) || 0,
        unit: su.supply_unit,
        unit_price_vnd: isRestrictedCareWorker ? null : (parseFloat(su.unit_price) || 0),
        total_cost_vnd: isRestrictedCareWorker ? null : (parseFloat(su.total_cost) || 0),
        note: su.note || null
      }))
    },
    plants_and_cultivation: {
      total_plants: formattedPlants.length,
      plants_with_gps_count: formattedPlants.filter(p => p.spatial_location.latitude !== null && p.spatial_location.longitude !== null).length,
      health_distribution: {
        good: formattedPlants.filter(p => p.health_and_phytosanitary.current_health_status === 'Tốt').length,
        watch: formattedPlants.filter(p => p.health_and_phytosanitary.current_health_status === 'Cần chú ý' || p.health_and_phytosanitary.current_health_status === 'Bình thường').length,
        diseased: formattedPlants.filter(p => p.health_and_phytosanitary.current_health_status === 'Bệnh').length
      },
      plants: formattedPlants
    },
    phytosanitary_and_harvest_logs: {
      disease_and_pest_incidents: diseaseRecords,
      harvest_and_revenue_records: harvestRecords
    },
    iot_nfc_and_media: {
      iot_telemetry: iotRows[0] || null,
      iot_devices: devicesRows,
      nfc_tags: enrichedNfcTags,
      media_gallery: {
        total_files: farmMediaGallery.length,
        items: farmMediaGallery
      }
    },
    iso27001_governance_and_carbon_mrv: {
      iso27001_audit_integrity: {
        standard: 'ISO/IEC 27001:2022 Annex A.8.15 (Cryptographic Immutable Audit Log)',
        hash_algorithm: 'SHA-256',
        chain_status: chainIntact ? 'VERIFIED_IMMUTABLE' : 'TAMPER_DETECTED',
        verified_logs_count: hashVerifiedLogs.length,
        tampered_log_ids: tamperedLogIds,
        genesis_hash: genesisHash,
        latest_chain_head_hash: runningPrevHash
      },
      carbon_footprint_and_credits_mrv: buildCarbonMetricsPayload({
        formattedPlants,
        annualAgeStratifiedCo2Tco2e,
        ageStrataBreakdown,
        totalAboveGroundBiomassKg,
        totalFertilizerKgUsed
      })
    }
  };

  if (req.query.fields && String(req.query.fields).trim()) {
    const requestedFields = String(req.query.fields).split(',').map(f => f.trim()).filter(Boolean);
    const alwaysKeep = ['schema_standard', 'exported_at', 'currency', 'coordinate_reference_system', 'access_privilege_scope', 'delta_sync_mode', 'updates'];
    const filteredPayload = {};
    alwaysKeep.forEach(k => { filteredPayload[k] = fullDatasetPayload[k]; });
    requestedFields.forEach(k => {
      if (fullDatasetPayload[k] !== undefined) {
        filteredPayload[k] = fullDatasetPayload[k];
      }
    });
    return filteredPayload;
  }

  return fullDatasetPayload;
}

module.exports = { assembleFullDatasetPayload };
