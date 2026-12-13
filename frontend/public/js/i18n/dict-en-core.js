(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : globalThis;
  const parts = (root.__PB_I18N_PARTS = root.__PB_I18N_PARTS || {});
  parts.dicts = parts.dicts || {};
  parts.dicts.en = {
    common: {
      portal_traceability: 'GlobalG.A.P. & Export Agricultural Origin Traceability Portal',
      print_dossier: 'Print Dossier',
      share_link: 'Share',
      farmer_login: 'Farmer Portal',
      refresh_data: 'Refresh Data',
      verified: 'Cryptographically Verified',
      safe_for_harvest: 'Safe for Harvest (PHI Compliant)',
      phi_quarantine: 'Active Pre-Harvest Interval (PHI) Quarantine',
      language_label: 'Language',
      currency_label: 'Currency'
    },
    traceability: {
      badge_verified_origin: 'EXPORT DIGITAL TWIN & ORIGIN DOSSIER',
      section_tree_identity: 'Single-Tree Biometric Identity & Satellite Telemetry',
      section_farm_origin: 'Production Unit Code (PUC) & Export Certifications',
      section_vietgap_safety: 'Food Safety & Pre-Harvest Interval (PHI) Status',
      section_carbon_passport: 'Carbon Credit Passport (IPCC Tier-2) & ISO 27001 Hash-Chain',
      section_care_diary: 'Immutable Cultivation Ledger (SHA-256 Hash-Chain)',
      field_tree_code: 'Individual Tree Code',
      field_nfc_uid: 'Hardware NFC Tag UID',
      field_global_did: 'Global W3C DID Identifier',
      field_crop_type: 'Crop Species',
      field_crop_variety: 'Commercial Cultivar',
      field_plant_age: 'Tree Maturity Age',
      field_health_status: 'Physiological Health',
      field_puc_code: 'Export Production Unit Code (PUC / GACC)',
      field_vietgap_cert: 'VietGAP / GlobalG.A.P. Certificate',
      field_farm_name: 'Certified Farm / Cooperative',
      export_ready_banner: 'Certified for International Official Export (GACC Protocol & GlobalG.A.P. Compliant)'
    },
    bi: {
      panel_badge: 'EXECUTIVE BI ANALYTICS · FINANCIAL GOVERNANCE & ML YIELD FORECAST',
      panel_title: 'Enterprise Financial BI Dashboard & Machine Learning Harvest Forecast',
      panel_subtitle: 'Granular Cost/Revenue analytics per tree & per hectare (NPK, Crop Protection, Labor, Water) · Next-season ROI & Allometric Yield Projection',
      kpi_total_investment: 'Total Farm Investment',
      kpi_cost_per_tree: 'Unit Cost / Tree',
      kpi_cost_per_ha: 'Cost / Hectare (Ha)',
      kpi_projected_revenue: 'Projected Season Revenue',
      kpi_roi: 'Return on Investment (ROI)',
      kpi_predicted_yield: 'Next-Season Yield Forecast',
      pillar_npk: 'Fertilizers (NPK & Organic)',
      pillar_pesticide: 'Crop Protection (Pesticides)',
      pillar_labor: 'Cultivation Labor',
      pillar_water: 'Irrigation Water & Energy',
      chart_cost_structure_title: '4-Pillar Agricultural Cost Breakdown (/Tree & /Hectare)',
      chart_cashflow_roi_title: 'Monthly Investment Cashflow, Harvest Revenue & ROI Trajectory',
      ml_forecast_title: 'Machine Learning Next-Season Yield & Revenue Forecast Engine',
      ml_confidence_badge: 'ML Model Confidence',
      plot_matrix_title: 'Plot-by-Plot Financial Efficiency & ROI Matrix',
      col_plot: 'Plot / Zone',
      col_trees: 'Trees',
      col_cost_tree: 'Cost / Tree',
      col_cost_ha: 'Cost / Ha',
      col_yield_forecast: 'Projected Yield',
      col_revenue_forecast: 'Projected Revenue',
      col_roi: 'Net ROI',
      col_grade: 'Efficiency Rating',
      unit_tree: 'trees',
      unit_ha: 'ha',
      unit_kg: 'kg',
      unit_ton_ha: 'tons/ha',
      btn_verify_api: 'Verify Live BI & ML APIs',
      redacted_notice: 'RBAC Security Policy: Executive BI financial data is restricted to Farm Owners, Cooperative Directors, and Administrators.'
    }
  };
})();
