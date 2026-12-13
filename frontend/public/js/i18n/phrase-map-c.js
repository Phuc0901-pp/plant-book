(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : globalThis;
  const parts = (root.__PB_I18N_PARTS = root.__PB_I18N_PARTS || {});
  parts.phrases = Object.assign(parts.phrases || {}, {
    'VỀ ỨNG DỤNG CHÍNH': { en: 'MAIN APPLICATION PORTAL', zh: '进入主管理系统' },
    'WEBSITE DOANH NGHIỆP': { en: 'CORPORATE WEBSITE', zh: '企业官方网站' },
    'HỆ THỐNG QUẢN TRỊ': { en: 'MANAGEMENT ERP', zh: '企业管理后台' },
    'CỔNG THÔNG TIN DOANH NGHIỆP': { en: 'ENTERPRISE PORTAL', zh: '企业信息门户' },
    'Truy cập hệ thống quản trị và sổ nông số hóa': { en: 'Access ERP governance & digital farm book', zh: '访问企业管理后台与数字化农事台账' },
    'Truy cập cổng thông tin doanh nghiệp TBSG Agtech': { en: 'Visit TBSG AgTech official corporate portal', zh: '访问新宝西贡农业科技官方网站' },
    'Truy cập hệ thống': { en: 'Open System', zh: '进入系统' },
    'Xem website công ty': { en: 'Visit Website', zh: '访问企业网站' },
    'CÔNG TY TNHH CÔNG NGHỆ NÔNG NGHIỆP TÂN BẢO SÀI GÒN – TBSG AGTECH': {
      en: 'TAN BAO SAI GON AGRITECH CO., LTD – TBSG AGTECH',
      zh: '新宝西贡农业科技有限公司 – TBSG AGTECH'
    },
    'Sổ Nông Tân Bảo Agtech — Báo cáo lịch trình canh tác': {
      en: 'Tan Bao AgTech Farm Book — Cultivation Schedule Report',
      zh: '新宝农业科技数字农事本 — 农事栽培历程报告'
    },
    'Báo cáo lịch trình canh tác': { en: 'Cultivation Traceability Report', zh: '农事种植追溯报告' },
    'Sao chép liên kết': { en: 'Copy Link', zh: '复制链接' },
    'Xuất CSV (Excel)': { en: 'Export CSV (Excel)', zh: '导出 CSV (Excel)' },
    'In báo cáo / Tải PDF': { en: 'Print / Export PDF', zh: '打印报告 / 导出 PDF' },
    'Thông tin cây trồng': { en: 'Tree Identification Summary', zh: '果树档案基本信息' },
    'Mã số cây': { en: 'Tree Code', zh: '果树编号' },
    'Loại cây': { en: 'Crop Species', zh: '作物品类' },
    'Tuổi cây': { en: 'Tree Age', zh: '果树树龄' },
    'Vị trí / Lô': { en: 'Location / Plot', zh: '种植分区 / 位置' },
    'Tọa độ GPS': { en: 'GPS Coordinates', zh: 'GPS 卫星坐标' },
    'Bản đồ vị trí & Ranh giới trang trại': { en: 'Tree Location & Farm Boundary Map', zh: '果树坐标与庄园边界地图' },
    'Nhật ký hoạt động canh tác': { en: 'Cultivation Activity Ledger', zh: '农事作业操作明细' },
    'Báo cáo được tạo tự động bởi hệ sinh thái số Tanbao AgTech': {
      en: 'Generated automatically by Tanbao AgTech Digital Agricultural Ecosystem',
      zh: '由新宝农业科技 (Tanbao AgTech) 数字化农业生态系统自动生成'
    },
    'Hồ Sơ Truy Xuất Nguồn Gốc Quốc Tế & Kiểm Định Canh Tác': {
      en: 'International Traceability & Cultivation Audit Dossier',
      zh: '国际农产品溯源与农事审计规范档案'
    },
    'Chọn hạng mục xuất': { en: 'Select Export Categories', zh: '选择导出农事类别' },
    'Xuất báo cáo VietGAP': { en: 'Export VietGAP Report', zh: '导出 VietGAP 报告' },
    'Xuất Báo Cáo VietGAP': { en: 'Export VietGAP Report', zh: '导出 VietGAP 报告' },
    'Cấu Hình Hạng Mục Xuất Báo Cáo': { en: 'Configure Report Export Categories', zh: '配置报告导出农事类别' },
    'Chọn Hạng Mục Canh Tác Trước Khi Xuất CSV (Excel)': {
      en: 'Select Cultivation Categories Before CSV (Excel) Export',
      zh: '导出 CSV (Excel) 前选择农事操作类别'
    },
    'Chọn Hạng Mục Canh Tác Trước Khi In / Tải PDF': {
      en: 'Select Cultivation Categories Before Print / PDF Export',
      zh: '打印 / 导出 PDF 前选择农事操作类别'
    },
    'Chọn các hạng mục canh tác (Kiểm toán quả, Phun thuốc, Bón phân...) & tiêu chuẩn trước khi xuất': {
      en: 'Select cultivation categories (Fruit Audit, Spraying, Fertilization...) and international standards before exporting',
      zh: '导出前请选择农事作业类别（结果审计、施药、施肥等）与国际认证标准'
    },
    'Tiêu chuẩn xuất hồ sơ quốc tế': { en: 'International Export Standard', zh: '国际认证导出标准' },
    'Tiêu chuẩn xuất hồ sơ quốc tế:': { en: 'International Export Standard:', zh: '国际认证导出标准：' },
    'Tiêu chuẩn hồ sơ xuất': { en: 'Export Document Standard', zh: '导出报告合规标准' },
    'Khoảng thời gian trích xuất': { en: 'Extraction Date Range', zh: '报告时间范围' },
    'Toàn bộ lịch sử': { en: 'Full History', zh: '全部历史' },
    '30 ngày gần nhất': { en: 'Last 30 Days', zh: '近 30 天' },
    '90 ngày': { en: '90 Days', zh: '近 90 天' },
    'Năm nay': { en: 'This Year', zh: '本年度' },
    'Chọn hạng mục canh tác cần xuất': { en: 'Select Cultivation Categories to Export', zh: '选择要导出的农事类别' },
    'Hạng mục canh tác cần xuất:': { en: 'Cultivation Categories to Export:', zh: '要导出的农事类别：' },
    'Chọn tất cả': { en: 'Select All', zh: '全选' },
    'Kiểm toán quả & Thu hoạch': { en: 'Fruit Audit & Harvest', zh: '结果审计与采收' },
    'Phun thuốc & Bón phân': { en: 'Spraying & Fertilization', zh: '植保施药与施肥' },
    'Cập nhật xem trước': { en: 'Update Preview', zh: '更新预览' },
    'Xác nhận Tải CSV (Excel)': { en: 'Confirm CSV (Excel) Export', zh: '确认导出 CSV (Excel)' },
    'Xác nhận In / Xuất PDF': { en: 'Confirm Print / PDF Export', zh: '确认打印 / 导出 PDF' },
    'I. Thông tin định danh cây trồng & Chứng nhận vùng trồng': {
      en: 'I. Tree Identification & Farm Certification Profile',
      zh: '一、果树单株标识与产区认证信息'
    },
    'II. Tổng hợp hạng mục canh tác & Kiểm toán quả': {
      en: 'II. Cultivation Category Summary & Fruit Audit Progression',
      zh: '二、农事作业汇总与结果审计追踪'
    },
    'III. Bản đồ vị trí vệ tinh & Ranh giới trang trại (GIS WGS84)': {
      en: 'III. Satellite Tree Location & Farm Boundary Map (GIS WGS84)',
      zh: '三、果树卫星定位与庄园边界地图 (GIS WGS84)'
    },
    'IV. Nhật ký hoạt động canh tác chi tiết (VietGAP & GlobalG.A.P.)': {
      en: 'IV. Detailed Cultivation Activity Ledger (VietGAP & GlobalG.A.P.)',
      zh: '四、详细农事作业记录台账 (VietGAP & GlobalG.A.P.)'
    },
    'V. Xác nhận kiểm định hồ sơ (VietGAP / GlobalG.A.P. Audit Sign-Off)': {
      en: 'V. Audit & Verification Sign-Off (VietGAP / GlobalG.A.P.)',
      zh: '五、审核签章确认 (VietGAP / GlobalG.A.P. 规范)'
    },
    'Mã vùng trồng (PUC)': { en: 'Production Unit Code (PUC)', zh: '出口种植园代码 (PUC)' },
    'Chứng nhận VietGAP': { en: 'VietGAP / GlobalG.A.P. Cert', zh: 'VietGAP / GlobalG.A.P. 认证' },
    'Tọa độ GPS (WGS84)': { en: 'WGS84 GPS Coordinates', zh: 'WGS84 卫星坐标' },
    'Tổng bản ghi xuất': { en: 'Total Exported Logs', zh: '导出记录总数' },
    'Ngày / Giờ': { en: 'Date / Time', zh: '日期 / 时间' },
    'Hạng mục': { en: 'Category', zh: '作业类别' },
    'Chi tiết kỹ thuật / Vật tư / Kiểm toán': {
      en: 'Technical Details / Supplies / Fruit Audit',
      zh: '技术明细 / 农资 / 结果审计'
    },
    'Thiết bị & Tuân thủ': { en: 'Equipment & Compliance', zh: '设备与合规状态' },
    'Ghi chú & Minh chứng': { en: 'Notes & Field Evidence', zh: '备注与现场影像' },
    'Đạt Chuẩn': { en: 'Compliant', zh: '合规达标' },
    '1. Kỹ thuật viên / Người ghi sổ': { en: '1. Agronomist / Recorder', zh: '1. 技术员 / 记录人' },
    '2. Kiểm soát nội bộ (ICS / GlobalG.A.P.)': { en: '2. Internal Control (ICS / GlobalG.A.P.)', zh: '2. 内部质量控制 (ICS / GlobalG.A.P.)' },
    '3. Chủ trang trại / Đại diện VietGAP': { en: '3. Farm Owner / VietGAP Representative', zh: '3. 庄园主 / VietGAP 代表' },
    'Báo cáo truy xuất nguồn gốc chuẩn ISO 22005 · VietGAP · GlobalG.A.P. — Tanbao AgTech': {
      en: 'ISO 22005 · VietGAP · GlobalG.A.P. Certified Traceability Report — Tanbao AgTech',
      zh: 'ISO 22005 · VietGAP · GlobalG.A.P. 标准溯源报告 — Tanbao AgTech'
    }
  });
})();
