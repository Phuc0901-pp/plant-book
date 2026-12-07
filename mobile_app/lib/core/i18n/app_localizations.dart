class AppLocalizations {
  static const List<String> supportedLocales = <String>['vi', 'en', 'zh'];

  static const Map<String, double> currencyRates = <String, double>{
    'VND': 1.0,
    'USD': 25450.0,
    'CNY': 3520.0,
  };

  static const Map<String, Map<String, String>> _dictionaries = <String, Map<String, String>>{
    'vi': <String, String>{
      'app_title': 'Sổ Nông Điện Tử - TBSG AgTech',
      'bi_panel_title': 'Bảng Điều Khiển Tài Chính Doanh Nghiệp (BI) & Dự Báo Mùa Vụ',
      'kpi_total_investment': 'Tổng Chi Phí Đầu Tư',
      'kpi_cost_per_tree': 'Chi Phí / Cá Thể Cây',
      'kpi_cost_per_ha': 'Chi Phí / Hecta (Ha)',
      'kpi_roi': 'Tỷ Suất Sinh Lời (ROI)',
      'kpi_predicted_yield': 'Dự Báo Sản Lượng Vụ Tới',
      'pillar_npk': 'Phân bón (NPK & Hữu cơ)',
      'pillar_pesticide': 'Thuốc BVTV & Sinh học',
      'pillar_labor': 'Nhân công canh tác',
      'pillar_water': 'Tiền nước & Điện tưới',
      'crop_durian_ri6': 'Sầu riêng Ri6 xuất khẩu',
      'crop_dragon_fruit': 'Thanh long xuất khẩu',
      'trace_puc_code': 'Mã số vùng trồng xuất khẩu (PUC / GACC)',
      'trace_phi_safe': 'An toàn thu hoạch (Đạt chuẩn PHI)',
      'iot_empty_title': 'Cần lắp đặt thiết bị mới có thể sử dụng',
      'iot_empty_subtitle': 'Trang trại này chưa được gắn thiết bị cảm biến IoT hoặc API Page. Vui lòng liên hệ đội ngũ kỹ thuật để khảo sát và lắp đặt.',
      'iot_contact_tech_btn': 'Liên hệ kỹ thuật lắp đặt',
      'iot_hotline_label': 'Hotline kỹ thuật: (028) 3620 9393',
      'iot_hotline_number': '(028) 3620 9393',
      'iot_api_page_title': 'Trang Thiết Bị IoT (Page trong Page)',
      'iot_view_page_mode': 'Trang thiết bị',
      'iot_view_telemetry_mode': 'Thông số Telemetry',
      'iot_refresh_btn': 'Làm mới dữ liệu',
      'iot_fallback_notice': 'Trang nhúng không khả dụng hoặc bị chặn hiển thị. Đang tự động hiển thị thông số Telemetry.',
      'iot_retry_load_page': 'Thử tải lại trang',
      'iot_no_readings': 'Thiết bị đã kết nối nhưng chưa có dữ liệu đo mới.',
      'iot_device_info': 'Thông tin Thiết bị IoT',
      'iot_air_env': 'Môi trường Không khí',
      'iot_soil_env': 'Cảm biến Đất Đa tầng',
      'iot_water_env': 'Môi trường Nước tưới',
      'iot_other_metrics': 'Bảng Chỉ Số Chuẩn Hóa',
      'iot_sync_error': 'Không thể đồng bộ dữ liệu thiết bị IoT.',
      'iot_call_fallback': 'Vui lòng gọi hotline kỹ thuật: (028) 3620 9393',
    },
    'en': <String, String>{
      'app_title': 'Digital Farm Book - TBSG AgTech',
      'bi_panel_title': 'Enterprise Financial BI & ML Harvest Forecast',
      'kpi_total_investment': 'Total Farm Investment',
      'kpi_cost_per_tree': 'Unit Cost / Tree',
      'kpi_cost_per_ha': 'Cost / Hectare (Ha)',
      'kpi_roi': 'Return on Investment (ROI)',
      'kpi_predicted_yield': 'Next-Season Yield Forecast',
      'pillar_npk': 'Fertilizers (NPK & Organic)',
      'pillar_pesticide': 'Crop Protection (Pesticides)',
      'pillar_labor': 'Cultivation Labor',
      'pillar_water': 'Irrigation Water & Energy',
      'crop_durian_ri6': 'Ri6 Premium Export Durian',
      'crop_dragon_fruit': 'Export Dragon Fruit (Pitaya)',
      'trace_puc_code': 'Export Production Unit Code (PUC / GACC)',
      'trace_phi_safe': 'Safe for Harvest (PHI Compliant)',
      'iot_empty_title': 'Device installation required to use this feature',
      'iot_empty_subtitle': 'This farm does not have an attached IoT sensor device or API Page yet. Please contact our technical team for site survey and installation.',
      'iot_contact_tech_btn': 'Contact Installation Technician',
      'iot_hotline_label': 'Technical Hotline: (028) 3620 9393',
      'iot_hotline_number': '(028) 3620 9393',
      'iot_api_page_title': 'IoT Device Page (Embedded)',
      'iot_view_page_mode': 'Device Page',
      'iot_view_telemetry_mode': 'Telemetry Data',
      'iot_refresh_btn': 'Refresh Data',
      'iot_fallback_notice': 'Embedded device page is unavailable or blocked. Automatically switched to pulled telemetry view.',
      'iot_retry_load_page': 'Retry Page',
      'iot_no_readings': 'Device is connected but no new telemetry readings are available yet.',
      'iot_device_info': 'IoT Device Information',
      'iot_air_env': 'Air Environment',
      'iot_soil_env': 'Multi-depth Soil Sensors',
      'iot_water_env': 'Irrigation Water',
      'iot_other_metrics': 'Normalized Telemetry Readings',
      'iot_sync_error': 'Unable to synchronize IoT device data.',
      'iot_call_fallback': 'Please call technical hotline: (028) 3620 9393',
    },
    'zh': <String, String>{
      'app_title': '数字化果园溯源档案 - 新宝西贡农业科技',
      'bi_panel_title': '农业企业财务 BI 看板与下一产季产量预测',
      'kpi_total_investment': '果园总投入成本',
      'kpi_cost_per_tree': '单株果树成本',
      'kpi_cost_per_ha': '每公顷成本 (Ha)',
      'kpi_roi': '投资回报率 (ROI)',
      'kpi_predicted_yield': '下一产季预计产量',
      'pillar_npk': '化肥与有机肥 (NPK)',
      'pillar_pesticide': '植保农药与生物制剂',
      'pillar_labor': '果园人工成本',
      'pillar_water': '灌溉水电费用',
      'crop_durian_ri6': '越南干尧榴莲 (Ri6 出口特级)',
      'crop_dragon_fruit': '越南出口火龙果 (Dragon Fruit)',
      'trace_puc_code': '出口注册果园代码 (PUC / 中国海关 GACC 备案号)',
      'trace_phi_safe': '符合采收安全标准 (已过农药安全间隔期 PHI)',
      'iot_empty_title': '需要安装物联网设备才能使用',
      'iot_empty_subtitle': '该农场尚未绑定物联网传感器设备或 API Page。请联系技术团队进行勘察与安装。',
      'iot_contact_tech_btn': '联系技术安装支持',
      'iot_hotline_label': '技术热线: (028) 3620 9393',
      'iot_hotline_number': '(028) 3620 9393',
      'iot_api_page_title': '物联网设备页面 (内嵌视图)',
      'iot_view_page_mode': '设备页面',
      'iot_view_telemetry_mode': '遥测数据',
      'iot_refresh_btn': '刷新数据',
      'iot_fallback_notice': '内嵌设备页面不可用或被阻止显示，已自动切换为遥测数据视图。',
      'iot_retry_load_page': '重试加载页面',
      'iot_no_readings': '设备已连接，但暂无最新测量数据。',
      'iot_device_info': '物联网设备信息',
      'iot_air_env': '空气环境',
      'iot_soil_env': '多层土壤传感器',
      'iot_water_env': '灌溉水环境',
      'iot_other_metrics': '标准化遥测指标表',
      'iot_sync_error': '无法同步物联网设备数据。',
      'iot_call_fallback': '请拨打技术支持热线: (028) 3620 9393',
    },
  };

  static String translate(String key, {String lang = 'vi'}) {
    final String normalized = supportedLocales.contains(lang) ? lang : 'vi';
    return _dictionaries[normalized]?[key] ?? _dictionaries['vi']?[key] ?? key;
  }

  static String formatCurrency(double amountVnd, {String currency = 'VND'}) {
    final String curr = currency.toUpperCase();
    if (curr == 'USD') {
      final double usd = amountVnd / (currencyRates['USD'] ?? 25450.0);
      return '\$${usd.toStringAsFixed(2)}';
    }
    if (curr == 'CNY') {
      final double cny = amountVnd / (currencyRates['CNY'] ?? 3520.0);
      return '¥${cny.toStringAsFixed(2)}';
    }
    return '${amountVnd.round()} ₫';
  }

  static Map<String, double> computeExecutiveBiMetrics({
    required double npkCostVnd,
    required double pesticideCostVnd,
    required double laborCostVnd,
    required double waterCostVnd,
    required int totalTrees,
    required double totalAreaHa,
    required double projectedRevenueVnd,
  }) {
    final double totalInvestment = npkCostVnd + pesticideCostVnd + laborCostVnd + waterCostVnd;
    final int safeTrees = totalTrees > 0 ? totalTrees : 1;
    final double safeHa = totalAreaHa > 0.05 ? totalAreaHa : 0.1;
    final double costPerTree = totalInvestment / safeTrees;
    final double costPerHa = totalInvestment / safeHa;
    final double netProfit = projectedRevenueVnd - totalInvestment;
    final double roiPercent = totalInvestment > 0 ? ((netProfit / totalInvestment) * 100.0) : 0.0;

    return <String, double>{
      'total_investment_vnd': totalInvestment,
      'cost_per_tree_vnd': costPerTree,
      'cost_per_hectare_vnd': costPerHa,
      'net_profit_vnd': netProfit,
      'roi_percent': double.parse(roiPercent.toStringAsFixed(1)),
    };
  }
}
