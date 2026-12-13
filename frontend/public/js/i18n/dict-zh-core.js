(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : globalThis;
  const parts = (root.__PB_I18N_PARTS = root.__PB_I18N_PARTS || {});
  parts.dicts = parts.dicts || {};
  parts.dicts.zh = {
    common: {
      portal_traceability: '进出口水果原产地溯源与质量安全监管平台 (VietGAP / GACC)',
      print_dossier: '打印溯源档案',
      share_link: '分享链接',
      farmer_login: '庄园管理端',
      refresh_data: '刷新数据',
      verified: '区块链与硬件加密已验证',
      safe_for_harvest: '符合采收安全标准 (已过农药安全间隔期 PHI)',
      phi_quarantine: '处于农药安全间隔期 (PHI 禁采期)',
      language_label: '语言切换',
      currency_label: '结算币种'
    },
    traceability: {
      badge_verified_origin: '出口水果单株数字孪生与海关溯源档案',
      section_tree_identity: '果树单株身份识别与卫星定位档案',
      section_farm_origin: '注册果园代码 (PUC / GACC) 与出口认证资质',
      section_vietgap_safety: '食品安全检测与农药安全间隔期 (PHI) 监控',
      section_carbon_passport: '碳足迹护照 (IPCC Tier-2) 与 ISO 27001 哈希链',
      section_care_diary: '不可篡改农事操作全记录 (SHA-256 区块链存证)',
      field_tree_code: '果树单株编号',
      field_nfc_uid: 'NFC 硬件防伪芯片 UID',
      field_global_did: '全球 W3C DID 数字身份',
      field_crop_type: '水果品类',
      field_crop_variety: '商业出口品种',
      field_plant_age: '果树树龄',
      field_health_status: '生长健康状态',
      field_puc_code: '出口注册果园代码 (PUC / 中国海关 GACC 备案号)',
      field_vietgap_cert: 'VietGAP / GlobalG.A.P. 认证编号',
      field_farm_name: '生产庄园 / 农业合作社',
      export_ready_banner: '符合中国海关总署 (GACC) 植物检疫议定书与 GlobalG.A.P. 出口标准'
    },
    bi: {
      panel_badge: '企业级商业智能 (BI) · 农业财务管控与机器学习产量预测',
      panel_title: '农业企业财务 BI 看板与下一产季产量/营收机器学习预测',
      panel_subtitle: '单株果树与每公顷成本/收益精算 (化肥NPK、植保农药、人工、水电) · 投资回报率 (ROI) 与生物量预测模型',
      kpi_total_investment: '果园总投入成本',
      kpi_cost_per_tree: '单株果树成本',
      kpi_cost_per_ha: '每公顷成本 (Ha)',
      kpi_projected_revenue: '产季预计总营收',
      kpi_roi: '投资回报率 (ROI)',
      kpi_predicted_yield: '下一产季预计产量',
      pillar_npk: '化肥与有机肥 (NPK)',
      pillar_pesticide: '植保农药与生物制剂',
      pillar_labor: '果园人工成本',
      pillar_water: '灌溉水电费用',
      chart_cost_structure_title: '四大核心农资与人工成本结构分析 (单株 & 每公顷)',
      chart_cashflow_roi_title: '月度资金投入、采收营收与投资回报率 (ROI) 曲线',
      ml_forecast_title: '机器学习 (ML) 下一产季单株与园区产量/营收预测引擎',
      ml_confidence_badge: '机器学习模型置信度',
      plot_matrix_title: '各种植分区 (Plot) 财务效益与 ROI 对比矩阵',
      col_plot: '种植分区 (Plot)',
      col_trees: '果树数量',
      col_cost_tree: '单株成本',
      col_cost_ha: '每公顷成本',
      col_yield_forecast: '预计采收产量',
      col_revenue_forecast: '预计采收营收',
      col_roi: '净投资回报率 (ROI)',
      col_grade: '效益评级',
      unit_tree: '棵',
      unit_ha: '公顷',
      unit_kg: '公斤',
      unit_ton_ha: '吨/公顷',
      btn_verify_api: '验证后端 BI 与机器学习 API',
      redacted_notice: 'RBAC 权限安全保护：企业财务 BI 数据仅对庄园主、合作社理事长及系统管理员开放。'
    }
  };
})();
