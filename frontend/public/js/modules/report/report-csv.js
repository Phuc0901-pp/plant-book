(function (root) {
  var CSV_HEADERS = [
    'STT',
    'Tiêu Chuẩn Áp Dụng',
    'Mã Số Cây',
    'Loại Cây',
    'Giống Cây',
    'Mã Vùng Trồng (PUC)',
    'Chứng Nhận VietGAP',
    'Trang Trại',
    'Địa Chỉ Trang Trại',
    'Ngày Thực Hiện',
    'Giờ Thực Hiện',
    'Hạng Mục Canh Tác',
    'Chi Tiết Kỹ Thuật / Vật Tư / Kiểm Toán Quả',
    'Thiết Bị Sử Dụng',
    'Mã Lô Canh Tác',
    'Người Thực Hiện',
    'Ghi Chú',
    'Minh Chứng Thực Địa'
  ];

  function defaultSafeCell(val) {
    if (val === null || val === undefined) return '""';
    var raw = String(val);
    if (/^[=+\-@\t\r]/.test(raw)) raw = "'" + raw;
    return '"' + raw.replace(/"/g, '""') + '"';
  }

  function buildReportCsvString(filteredLogs, config, plantData, csvSafeCell) {
    var h = root.PBReportHelpers || {};
    var ac = root.PBReportAuditChain || {};
    var safeCell = typeof csvSafeCell === 'function' ? csvSafeCell : defaultSafeCell;
    var cfg = config || {};
    var stdText = h.getReportStandardLabel ? h.getReportStandardLabel(cfg.standard) : '';
    var trTerm = h.trReportTerm || function (t) { return t; };
    var headers = CSV_HEADERS.map(trTerm);
    var rows = [headers.map(safeCell).join(',')];
    var p = plantData || {};

    (filteredLogs || []).forEach(function (log, index) {
      var detailsRaw = ac.getLogDetailsText ? ac.getLogDetailsText(log) : '';
      var detailsText = trTerm(String(detailsRaw).replace(/<[^>]*>/g, ''));
      var mediaUrls = (log.media_urls && Array.isArray(log.media_urls))
        ? log.media_urls.map(function (m) { return m.url || m; }).join('; ')
        : '';
      var timeStr = (h.formatReportLogTime && h.formatReportLogTime(log)) || '—';
      var row = [
        index + 1,
        stdText,
        p.tree_code || p.id || '',
        trTerm(p.plant_type || ''),
        p.plant_variety || '',
        p.puc_code || '',
        p.vietgap_cert_number || '',
        p.farm_name || '',
        p.farm_address || '',
        h.formatDate ? h.formatDate(log.log_date || log.created_at) : '',
        timeStr,
        trTerm(log.log_type || ''),
        detailsText,
        log.equipment_used || '',
        log.batch_code || '',
        h.getReportOperatorName ? h.getReportOperatorName(log) : '',
        log.note || '',
        mediaUrls
      ];
      rows.push(row.map(safeCell).join(','));
    });

    return '\uFEFF' + rows.join('\r\n');
  }

  function exportReportCsv(plantData, activeConfig, overrideLogs, overrideConfig, csvSafeCell) {
    if (!plantData) {
      alert('Dữ liệu báo cáo chưa sẵn sàng.');
      return null;
    }
    var h = root.PBReportHelpers || {};
    var ac = root.PBReportAuditChain || {};
    var cfg = overrideConfig || activeConfig;
    var logs = ac.enrichReportLogsWithFruitAuditChain ? ac.enrichReportLogsWithFruitAuditChain(plantData.logs || []) : (plantData.logs || []);
    var filteredLogs = Array.isArray(overrideLogs)
      ? overrideLogs
      : (h.filterReportLogsByConfig ? h.filterReportLogsByConfig(logs, cfg) : logs);

    if (filteredLogs.length === 0) {
      alert('Không có nhật ký canh tác nào phù hợp với hạng mục và khoảng thời gian đã chọn.');
      return null;
    }

    var csvContent = buildReportCsvString(filteredLogs, cfg, plantData, csvSafeCell);
    var blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    var cleanPlantType = (plantData.plant_type || 'Cay').replace(/[^a-zA-Z0-9_\u00C0-\u024F\u1E00-\u1EFF]/g, '_');
    var cleanTreeCode = (plantData.tree_code || plantData.id || 'Tree').toString().replace(/[^a-zA-Z0-9_]/g, '_');
    var dateSuffix = new Date().toISOString().slice(0, 10);
    link.setAttribute('href', url);
    link.setAttribute('download', 'BaoCaoVietGAP_GlobalGAP_' + cleanPlantType + '_' + cleanTreeCode + '_' + dateSuffix + '.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    return csvContent;
  }

  root.PBReportCsv = {
    buildReportCsvString: buildReportCsvString,
    exportReportCsv: exportReportCsv
  };
})(typeof window !== 'undefined' ? window : globalThis);
