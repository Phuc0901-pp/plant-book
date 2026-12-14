function buildCarbonMetricsPayload({ formattedPlants, annualAgeStratifiedCo2Tco2e, ageStrataBreakdown, totalAboveGroundBiomassKg, totalFertilizerKgUsed }) {
  const belowGroundBiomassKg = parseFloat((totalAboveGroundBiomassKg * 0.24).toFixed(2));
  const totalBiomassKg = parseFloat((totalAboveGroundBiomassKg + belowGroundBiomassKg).toFixed(2));
  const grossCarbonStockKgC = parseFloat((totalBiomassKg * 0.47).toFixed(2));
  const grossCo2SequesteredTco2e = parseFloat(((grossCarbonStockKgC * (44 / 12)) / 1000).toFixed(4));
  const estimatedFertilizerEmissionsTco2e = parseFloat(((totalFertilizerKgUsed * 0.15 * 0.01 * (44 / 28) * 273) / 1000).toFixed(4));
  const netCarbonCreditTco2e = parseFloat(Math.max(0, grossCo2SequesteredTco2e - estimatedFertilizerEmissionsTco2e).toFixed(4));
  const carbonCreditPriceUsd = 15.0;
  const estimatedCarbonValueUsd = parseFloat((netCarbonCreditTco2e * carbonCreditPriceUsd).toFixed(2));
  const estimatedCarbonValueVnd = Math.round(estimatedCarbonValueUsd * 25400);

  return {
    methodology: 'IPCC 2006 AFOLU Tier-2 / Chave et al. (2014) Age-Stratified Allometric Biomass Equation',
    active_woody_plants_count: formattedPlants.filter(p => p.entity_class === 'plant').length,
    annual_age_stratified_co2_tco2e: parseFloat(annualAgeStratifiedCo2Tco2e.toFixed(4)),
    age_strata_breakdown: ageStrataBreakdown,
    above_ground_biomass_kg: parseFloat(totalAboveGroundBiomassKg.toFixed(2)),
    below_ground_biomass_kg: belowGroundBiomassKg,
    total_biomass_kg: totalBiomassKg,
    gross_carbon_stock_kg_c: grossCarbonStockKgC,
    gross_co2_sequestered_tco2e: grossCo2SequesteredTco2e,
    fertilizer_n2o_emissions_tco2e: estimatedFertilizerEmissionsTco2e,
    net_carbon_credit_tco2e: netCarbonCreditTco2e,
    reference_vcm_price_usd_per_tco2e: carbonCreditPriceUsd,
    estimated_carbon_credit_valuation_usd: estimatedCarbonValueUsd,
    estimated_carbon_credit_valuation_vnd: estimatedCarbonValueVnd
  };
}

function buildFarmProfileSection(farm, plotsRows) {
  let rawCoords = [];
  try {
    rawCoords = typeof farm.polygon_coordinates === 'string'
      ? JSON.parse(farm.polygon_coordinates)
      : (farm.polygon_coordinates || []);
  } catch (_) {}

  return {
    farm_id: farm.id,
    global_did: farm.global_did || `did:agtech:vn:farm:${farm.id}`,
    farm_name: farm.name,
    description: farm.description || '',
    certifications: {
      puc_code: farm.puc_code || null,
      vietgap_cert_number: farm.vietgap_cert_number || null,
      vietgap_cert_date: farm.vietgap_cert_date || null,
      vietgap_cert_org: farm.vietgap_cert_org || null
    },
    owner: {
      user_id: farm.owner_id,
      full_name: farm.owner_name,
      email: farm.owner_email,
      phone: farm.owner_phone,
      account_tier: farm.owner_account_tier
    },
    spatial_geometry: {
      area_m2: parseFloat(farm.area) || 0,
      area_hectares: parseFloat(((parseFloat(farm.area) || 0) / 10000).toFixed(4)),
      geojson_polygon: {
        type: 'Polygon',
        coordinates: [rawCoords]
      },
      plots: plotsRows
    },
    created_at: farm.created_at,
    updated_at: farm.updated_at
  };
}

function buildFinancialSummarySection({ isRestrictedCareWorker, harvestRecords, totalHarvestWeightKg, totalHarvestFruits, totalInventoryInflowVnd, currentStockValueVnd, totalCumulativeConsumptionVnd, consumptionByCategory, totalRevenue }) {
  if (isRestrictedCareWorker) {
    return {
      redacted: true,
      reason: 'Ẩn dữ liệu nhạy cảm (Giá thành & Doanh thu) theo phân quyền Role-based Field Privilege (care_worker / auditor_readonly).',
      harvest_metrics: {
        total_harvest_batches: harvestRecords.length,
        total_yield_weight_kg: totalHarvestWeightKg,
        total_fruit_count: totalHarvestFruits
      }
    };
  }
  const netProfitVnd = totalRevenue - totalCumulativeConsumptionVnd;
  const roiPercent = totalCumulativeConsumptionVnd > 0
    ? Math.round(((netProfitVnd / totalCumulativeConsumptionVnd) * 100) * 100) / 100
    : (totalRevenue > 0 ? 100 : 0);

  return {
    total_inventory_inflow_valuation_vnd: Math.round(totalInventoryInflowVnd),
    current_inventory_stock_valuation_vnd: Math.round(currentStockValueVnd),
    cumulative_supply_consumption_cost_vnd: Math.round(totalCumulativeConsumptionVnd),
    consumption_breakdown_by_category_vnd: consumptionByCategory,
    total_harvest_revenue_vnd: Math.round(totalRevenue),
    net_profit_vnd: Math.round(netProfitVnd),
    roi_percentage: roiPercent,
    harvest_metrics: {
      total_harvest_batches: harvestRecords.length,
      total_yield_weight_kg: totalHarvestWeightKg,
      total_fruit_count: totalHarvestFruits
    }
  };
}

module.exports = { buildCarbonMetricsPayload, buildFarmProfileSection, buildFinancialSummarySection };
