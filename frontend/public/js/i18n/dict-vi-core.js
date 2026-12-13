(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : globalThis;
  const parts = (root.__PB_I18N_PARTS = root.__PB_I18N_PARTS || {});
  parts.dicts = parts.dicts || {};
  parts.dicts.vi = {
    common: {
      portal_traceability: 'Cổng Thông Tin Truy Xuất Nguồn Gốc Cây Trồng Chuẩn VietGAP / Xuất Khẩu',
      print_dossier: 'In hồ sơ',
      share_link: 'Chia sẻ',
      farmer_login: 'Nông hộ',
      refresh_data: 'Làm mới dữ liệu',
      verified: 'Đã xác thực',
      safe_for_harvest: 'An toàn thu hoạch (Đạt chuẩn PHI)',
      phi_quarantine: 'Đang trong thời gian cách ly thuốc (PHI)',
      language_label: 'Ngôn ngữ',
      currency_label: 'Tiền tệ'
    },
    traceability: {
      badge_verified_origin: 'HỒ SƠ ĐỊNH DANH SỐ CÂY TRỒNG XUẤT KHẨU',
      section_tree_identity: 'Lý Lịch Cá Thể Cây & Định Danh Vệ Tinh',
      section_farm_origin: 'Nguồn Gốc Vùng Trồng & Chứng Nhận Xuất Khẩu',
      section_vietgap_safety: 'An Toàn Thực Phẩm & Thời Gian Cách Ly (PHI)',
      section_carbon_passport: 'Hộ Chiếu Carbon (IPCC Tier-2) & Chuỗi Băm ISO 27001',
      section_care_diary: 'Nhật Ký Canh Tác Bất Biến (SHA-256 Hash-Chain)',
      field_tree_code: 'Mã số cá thể cây',
      field_nfc_uid: 'Mã chip phần cứng NFC',
      field_global_did: 'Định danh toàn cầu W3C DID',
      field_crop_type: 'Chủng loại cây trồng',
      field_crop_variety: 'Giống thương phẩm',
      field_plant_age: 'Tuổi sinh trưởng',
      field_health_status: 'Tình trạng sinh lý',
      field_puc_code: 'Mã số vùng trồng xuất khẩu (PUC / GACC)',
      field_vietgap_cert: 'Mã chứng nhận VietGAP / GlobalG.A.P.',
      field_farm_name: 'Đơn vị canh tác / Hợp tác xã',
      export_ready_banner: 'Đạt tiêu chuẩn xuất khẩu chính ngạch (Nghị định thư GACC Hải Quan Trung Quốc & GlobalG.A.P.)'
    },
    bi: {
      panel_badge: 'EXECUTIVE BI ANALYTICS · QUẢN TRỊ TÀI CHÍNH & DỰ BÁO MÙA VỤ',
      panel_title: 'Bảng Điều Khiển Tài Chính Doanh Nghiệp (BI) & Dự Báo Sản Lượng Học Máy',
      panel_subtitle: 'Phân tích chi phí/doanh thu theo từng cá thể cây và từng hecta (NPK, BVTV, Nhân công, Tiền nước) · Mô hình dự báo ROI & sản lượng thu hoạch vụ tới',
      kpi_total_investment: 'Tổng Chi Phí Đầu Tư',
      kpi_cost_per_tree: 'Chi Phí / Cá Thể Cây',
      kpi_cost_per_ha: 'Chi Phí / Hecta (Ha)',
      kpi_projected_revenue: 'Doanh Thu Dự Báo Mùa Vụ',
      kpi_roi: 'Tỷ Suất Sinh Lời (ROI)',
      kpi_predicted_yield: 'Dự Báo Sản Lượng Vụ Tới',
      pillar_npk: 'Phân bón (NPK & Hữu cơ)',
      pillar_pesticide: 'Thuốc BVTV & Sinh học',
      pillar_labor: 'Nhân công canh tác',
      pillar_water: 'Tiền nước & Điện tưới',
      chart_cost_structure_title: 'Cơ Cấu 4 Nhóm Chi Phí Canh Tác Trọng Yếu (/Cây & /Ha)',
      chart_cashflow_roi_title: 'Biểu Đồ Dòng Tiền Đầu Tư, Doanh Thu & Đường Cong Sinh Lời (ROI)',
      ml_forecast_title: 'Mô Hình Học Máy Dự Báo Sản Lượng & Doanh Thu Vụ Kế Tiếp',
      ml_confidence_badge: 'Độ tin cậy mô hình ML',
      plot_matrix_title: 'Ma Trận Hiệu Quả Tài Chính & ROI Theo Từng Lô Canh Tác',
      col_plot: 'Mã Lô / Khu Vực',
      col_trees: 'Số Cây',
      col_cost_tree: 'Chi Phí / Cây',
      col_cost_ha: 'Chi Phí / Ha',
      col_yield_forecast: 'Dự Báo Sản Lượng',
      col_revenue_forecast: 'Doanh Thu Dự Kiến',
      col_roi: 'Tỷ Suất ROI',
      col_grade: 'Hạng Hiệu Quả',
      unit_tree: 'cây',
      unit_ha: 'ha',
      unit_kg: 'kg',
      unit_ton_ha: 'tấn/ha',
      btn_verify_api: 'Kiểm tra Live API BI & ML',
      redacted_notice: 'Chế độ bảo mật RBAC: Dữ liệu tài chính BI chỉ dành cho Chủ trang trại, Giám đốc HTX và Quản trị viên.'
    }
  };
})();
