const SUPPORTED_LANGS = ['vi', 'en', 'zh'];

const DICT = Object.freeze({
  vi: {
    htmlLang: 'vi',
    pageSuffix: 'Truy xuất nguồn gốc GS1 · Sổ Nông VietGAP',
    vietgapBadge: 'Đạt chuẩn VietGAP',
    verifiedLocal: 'Đã niêm phong SHA-256',
    verifiedChain: 'Đã xác thực NDAChain',
    farmLabel: 'Nông trại / Vùng trồng',
    varietyLabel: 'Giống / Phân loại',
    healthLabel: 'Tình trạng sinh trưởng',
    timelineTitle: 'Hành trình canh tác & Truy xuất 4W',
    timelineEmpty: 'Chưa có sự kiện chăm sóc nào được ghi nhận.',
    showAllLogs: 'Xem thêm nhật ký cũ hơn',
    techTitle: 'Bằng chứng kỹ thuật & Chuẩn xuất khẩu GS1',
    copyBtn: 'Sao chép',
    copiedText: 'Đã chép',
    viewJson: 'Xem dữ liệu máy đọc (JSON)',
    notFoundTitle: '404 · Không tìm thấy mã định danh GS1',
    notFoundDesc: 'Mã QR/NFC này chưa được ánh xạ trong hệ thống GS1 hoặc không tồn tại.',
    goneTitle: '410 · Hồ sơ đã thu hồi hoặc ngừng lưu hành',
    goneDesc: 'Lô hàng hoặc cá thể mang mã GS1 này đã được thu hồi khỏi chuỗi cung ứng.',
    logTypes: {
      'Tưới nước': 'Tưới nước',
      'Bón phân': 'Bón phân',
      'Phun thuốc': 'Phun thuốc BVTV',
      'Nhân công': 'Chăm sóc & Nhân công',
      'Kiểm toán quả': 'Kiểm toán chất lượng quả',
      'Thu hoạch': 'Thu hoạch & Đóng lô',
      'Bệnh cây': 'Theo dõi sâu bệnh',
    },
  },
  en: {
    htmlLang: 'en',
    pageSuffix: 'GS1 Traceability · VietGAP Digital Passport',
    vietgapBadge: 'VietGAP Certified',
    verifiedLocal: 'SHA-256 Sealed Ledger',
    verifiedChain: 'NDAChain Verified',
    farmLabel: 'Farm / Production Zone',
    varietyLabel: 'Variety / Classification',
    healthLabel: 'Health Status',
    timelineTitle: '4W Cultivation & Traceability Timeline',
    timelineEmpty: 'No traceability events recorded yet.',
    showAllLogs: 'Show earlier events',
    techTitle: 'Technical & Export Proof (GS1 / VNUID)',
    copyBtn: 'Copy',
    copiedText: 'Copied',
    viewJson: 'Machine-readable GS1 JSON',
    notFoundTitle: '404 · GS1 Identifier Not Found',
    notFoundDesc: 'This GS1 Digital Link has not been mapped or does not exist.',
    goneTitle: '410 · Record Recalled or Decommissioned',
    goneDesc: 'This product lot or serialized item has been removed from active distribution.',
    logTypes: {
      'Tưới nước': 'Irrigation',
      'Bón phân': 'Fertilization',
      'Phun thuốc': 'Crop Protection',
      'Nhân công': 'Field Labor & Pruning',
      'Kiểm toán quả': 'Fruit Quality Audit',
      'Thu hoạch': 'Harvest & Lot Packing',
      'Bệnh cây': 'Pest & Disease Inspection',
    },
  },
  zh: {
    htmlLang: 'zh-CN',
    pageSuffix: 'GS1 全球可追溯数字护照 · VietGAP',
    vietgapBadge: 'VietGAP 认证',
    verifiedLocal: 'SHA-256 防篡改存证',
    verifiedChain: 'NDAChain 区块链验证',
    farmLabel: '农场 / 种植区',
    varietyLabel: '品种 / 分类',
    healthLabel: '生长健康状况',
    timelineTitle: '4W 种植与溯源时间轴',
    timelineEmpty: '暂无可追溯记录。',
    showAllLogs: '查看更多历史记录',
    techTitle: '技术凭证与 GS1 出口标准信息',
    copyBtn: '复制',
    copiedText: '已复制',
    viewJson: '查看机器可读 JSON',
    notFoundTitle: '404 · 未找到 GS1 标识',
    notFoundDesc: '该 GS1 数字链接尚未映射或不存在。',
    goneTitle: '410 · 记录已召回或停用',
    goneDesc: '该批次产品或单品已从流通链中移除或注销。',
    logTypes: {
      'Tưới nước': '灌溉浇水',
      'Bón phân': '施肥管理',
      'Phun thuốc': '植保喷药',
      'Nhân công': '田间人工护理',
      'Kiểm toán quả': '果实质量审计',
      'Thu hoạch': '采收与分批包装',
      'Bệnh cây': '病虫害监测',
    },
  },
});

function resolveLang(req) {
  const qLang = String(req?.query?.lang || '').trim().toLowerCase().slice(0, 2);
  if (SUPPORTED_LANGS.includes(qLang)) return qLang;

  const accept = String(req?.headers?.['accept-language'] || '').toLowerCase();
  const parts = accept.split(',').map((s) => s.trim().slice(0, 2));
  for (const p of parts) {
    if (SUPPORTED_LANGS.includes(p)) return p;
  }
  return 'vi';
}

function getTranslations(lang) {
  return DICT[SUPPORTED_LANGS.includes(lang) ? lang : 'vi'];
}

function translateLogType(rawType, lang) {
  const t = getTranslations(lang);
  return t.logTypes[rawType] || rawType || '—';
}

module.exports = {
  SUPPORTED_LANGS,
  resolveLang,
  getTranslations,
  translateLogType,
};
