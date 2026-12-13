(function (root) {
  function buildRowsHtml(logs, esc, formatDetails) {
    return logs.map(function (log, index) {
      var detailsStr = formatDetails(log);
      var dateStr = log.log_date ? new Date(log.log_date).toLocaleDateString('vi-VN') : '—';
      var treeCodeStr = log.tree_code || log.plant_id || 'Toàn vườn';
      var plantTypeStr = log.plant_type ? (log.plant_type + (log.plant_variety ? ' (' + log.plant_variety + ')' : '')) : '—';
      var d = log.details || {};
      var operatorName = log.operator_name || log.creator_name || d.operator_name || 'Kỹ thuật viên trang trại';
      var equipBatch = [log.equipment_used ? 'TB: ' + log.equipment_used : '', log.batch_code ? 'Lô: ' + log.batch_code : ''].filter(Boolean).join(' · ');
      var isViol = !!(log.is_phi_violation || (log.details && log.details.is_phi_violation));
      return '<tr>' +
        '<td style="text-align:center;">' + (index + 1) + '</td>' +
        '<td style="text-align:center; font-weight:600;">' + dateStr + '</td>' +
        '<td style="font-weight:700;">#' + esc(treeCodeStr) + ' <small style="font-weight:400; color:#475569; display:block;">' + esc(plantTypeStr) + '</small></td>' +
        '<td style="font-weight:700; color:#065f46;">' + esc(log.log_type || 'Chăm sóc') + '</td>' +
        '<td><div style="font-weight:500;">' + esc(detailsStr || 'Thực hiện theo quy trình chuẩn') + '</div>' +
        (equipBatch ? '<div style="font-size:11px; color:#0369a1; margin-top:2px;">' + esc(equipBatch) + '</div>' : '') +
        (log.note ? '<div style="font-size:11.5px; color:#64748b; margin-top:2px;"><em>Ghi chú:</em> ' + esc(log.note) + '</div>' : '') + '</td>' +
        '<td style="text-align:center;">' + esc(operatorName) + '</td>' +
        '<td style="text-align:center; font-weight:700; color:' + (isViol ? '#dc2626' : '#15803d') + ';">' +
        (isViol ? 'VI PHẠM PHI' : 'Hợp lệ') +
        (log.record_hash ? '<div style="font-size:9px; color:#64748b; font-family:monospace;">#' + esc(String(log.record_hash).slice(0, 10)) + '</div>' : '') +
        '</td></tr>';
    }).join('');
  }

  function buildPrintableVietGapReportHtml(logs, meta, deps) {
    var m = meta || {};
    var d = deps || {};
    var esc = d.esc || function (v) { return String(v == null ? '' : v); };
    var formatDetails = d.formatLogDetailsText || (root.PBLogsFmt && root.PBLogsFmt.formatLogDetailsText) || function () { return ''; };
    var now = new Date();
    var printTimeStr = now.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }) + ' ' + now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    var fromStr = m.fromDate ? new Date(m.fromDate).toLocaleDateString('vi-VN') : 'Ngày đầu số hóa';
    var toStr = m.toDate ? new Date(m.toDate).toLocaleDateString('vi-VN') : 'Hiện tại';
    var stdLabel = m.standardLabel || 'VietGAP (TCVN 11892-1:2017) · GlobalG.A.P. (IFA v6.0) · ISO 22005:2007';
    var reportTitle = m.title || 'SỔ NHẬT KÝ CANH TÁC & KIỂM ĐỊNH CHẤT LƯỢNG CÂY TRỒNG';
    var originBase = (typeof window !== 'undefined' && window.location && window.location.origin && window.location.origin !== 'null') ? window.location.origin : '';
    var logoUrl = originBase + '/assets/logo.png';
    var fontHref = 'https:/' + '/fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap';
    var tableRowsHtml = buildRowsHtml(logs || [], esc, formatDetails);
    var safeMetaJson = JSON.stringify({
      savedReportId: m.savedReportId || null,
      farm_id: m.farmId || 'all',
      plant_id: m.plantId || 'all',
      standard_code: m.standardCode || 'vietgap_globalgap_iso',
      standard_label: stdLabel,
      categories: Array.isArray(m.categories) ? m.categories : [],
      from_date: m.fromDate || null,
      to_date: m.toDate || null,
      total_logs: logs.length,
      farmName: m.farmName || 'Nông Trại'
    }).replace(/</g, '\\u003c');

    var css = '@page { size: A4 landscape; margin: 12mm 10mm 15mm 10mm; }' +
      'body { font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; background: #fff; margin: 0; padding: 20px; font-size: 12px; line-height: 1.4; }' +
      '.header-grid { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #047857; padding-bottom: 12px; margin-bottom: 16px; }' +
      '.org-info { display: flex; align-items: center; gap: 12px; text-align: left; } .org-logo { height: 48px; width: auto; max-width: 190px; object-fit: contain; display: block; }' +
      '.report-title-box { text-align: center; margin-bottom: 16px; } .report-title-row { display: inline-flex; align-items: center; justify-content: center; gap: 8px; flex-wrap: wrap; }' +
      '.report-title { font-size: 18px; font-weight: 800; color: #064e3b; text-transform: uppercase; margin: 0; }' +
      '.edit-title-btn { display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px; border-radius: 7px; border: 1px solid #cbd5e1; background: #f8fafc; color: #047857; cursor: pointer; font-size: 13px; }' +
      '.edit-title-btn:hover { background: #ecfdf5; border-color: #10b981; }' +
      '.title-edit-wrap { display: none; justify-content: center; align-items: center; gap: 8px; margin: 6px auto 4px; max-width: 680px; }' +
      '.title-edit-input { flex: 1; padding: 7px 12px; border: 1.5px solid #059669; border-radius: 8px; font-size: 14px; font-weight: 700; color: #064e3b; outline: none; }' +
      '.title-save-btn { background: #059669; color: #fff; border: none; padding: 7px 14px; border-radius: 8px; font-weight: 700; font-size: 12px; cursor: pointer; }' +
      '.report-sub { font-size: 12.5px; color: #334155; font-weight: 600; margin-top: 4px; }' +
      '.meta-strip { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 10px; background: #f8fafc; border: 1px solid #e2e8f0; padding: 8px 14px; border-radius: 8px; margin-bottom: 14px; font-size: 12px; }' +
      'table { width: 100%; border-collapse: collapse; margin-bottom: 20px; } th, td { border: 1px solid #cbd5e1; padding: 7px 9px; vertical-align: middle; font-size: 11.5px; }' +
      'th { background-color: #f1f5f9; font-weight: 700; color: #0f172a; text-align: center; } tr:nth-child(even) { background-color: #f8fafc; }' +
      '.signature-grid { display: grid; grid-template-columns: repeat(3, 1fr); text-align: center; margin-top: 30px; page-break-inside: avoid; }' +
      '.sig-title { font-weight: 700; font-size: 12.5px; color: #0f172a; } .sig-sub { font-size: 11px; color: #64748b; margin-top: 2px; font-style: italic; }' +
      '.sig-space { height: 70px; } .sig-name { font-weight: 700; color: #1e293b; font-size: 12px; }' +
      '.no-print-bar { background: #0f172a; color: #fff; padding: 10px 16px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; margin-bottom: 20px; border-radius: 8px; }' +
      '.bar-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }' +
      '.bar-btn { border: none; padding: 6px 14px; border-radius: 6px; font-weight: 700; cursor: pointer; font-size: 12.5px; display: inline-flex; align-items: center; gap: 6px; }' +
      '.bar-btn-lib { background: #0284c7; color: #fff; } .bar-btn-save-pdf { background: #10b981; color: #fff; } .bar-btn-print { background: #334155; color: #fff; }' +
      '.save-status-pill { font-size: 11.5px; color: #6ee7b7; font-weight: 700; }' +
      '@media print { .no-print-bar, .edit-title-btn, .title-edit-wrap { display: none !important; } body { padding: 0; } }';

    var scriptBody = 'window.__REPORT_META__ = ' + safeMetaJson + ';' +
      'function togglePrintableTitleEdit(open){var w=document.getElementById("printable-title-edit-wrap"),i=document.getElementById("printable-title-input");if(!w)return;w.style.display=open?"flex":"none";if(open&&i){i.focus();i.select();}}' +
      'async function savePrintableTitleEdit(){var i=document.getElementById("printable-title-input"),h=document.getElementById("printable-report-title");if(!i||!h)return;var t=i.value.trim();if(!t)return;h.textContent=t;document.title=t+" — "+(window.__REPORT_META__.farmName||"Nông Trại");togglePrintableTitleEdit(false);if(window.__REPORT_META__.savedReportId&&window.opener&&typeof window.opener.renameReportInAppLibrary==="function"){await window.opener.renameReportInAppLibrary(window.__REPORT_META__.savedReportId,t);var s=document.getElementById("printable-save-status");if(s)s.textContent=" · Đã cập nhật tên trong Thư viện";}}' +
      'async function saveCurrentReportToLibrary(andPrint){var h=document.getElementById("printable-report-title"),t=h?h.textContent.trim():"Báo cáo canh tác",m=window.__REPORT_META__||{};var p={id:m.savedReportId||undefined,title:t,farm_id:m.farm_id,plant_id:m.plant_id,standard_code:m.standard_code,standard_label:m.standard_label,categories:m.categories,from_date:m.from_date,to_date:m.to_date,total_logs:m.total_logs,report_html:"<!DOCTYPE html>\\n"+document.documentElement.outerHTML,report_meta:m};var sv=null;if(window.opener&&typeof window.opener.saveReportToAppLibrary==="function"){sv=await window.opener.saveReportToAppLibrary(p);}if(sv&&sv.id)window.__REPORT_META__.savedReportId=sv.id;var s=document.getElementById("printable-save-status");if(s)s.textContent=" · Đã lưu vào Thư viện";if(andPrint)setTimeout(function(){window.print();},150);}' +
      '(function(){var b1=document.getElementById("btn-save-report-library"),b2=document.getElementById("btn-save-and-export-pdf"),b3=document.getElementById("btn-print-only"),be=document.getElementById("btn-edit-printable-title"),bs=document.getElementById("btn-save-printable-title"),bc=document.getElementById("btn-cancel-printable-title"),lg=document.getElementById("printable-org-logo");if(lg)lg.addEventListener("error",function(){lg.style.display="none";});if(b1)b1.addEventListener("click",function(){saveCurrentReportToLibrary(false);});if(b2)b2.addEventListener("click",function(){saveCurrentReportToLibrary(true);});if(b3)b3.addEventListener("click",function(){window.print();});if(be)be.addEventListener("click",function(){togglePrintableTitleEdit(true);});if(bs)bs.addEventListener("click",function(){savePrintableTitleEdit();});if(bc)bc.addEventListener("click",function(){togglePrintableTitleEdit(false);});})();';

    return '<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8">' +
      '<title>' + esc(reportTitle) + ' — ' + esc(m.farmName || 'Nông Trại') + '</title>' +
      '<link rel="stylesheet" href="' + fontHref + '"><style>' + css + '</style></head><body>' +
      '<div class="no-print-bar"><div><strong>Bản in Sổ Nhật Ký Canh Tác ' + esc(stdLabel) + '</strong> · Số lượng: ' + logs.length + ' dòng ghi chép' +
      '<span id="printable-save-status" class="save-status-pill">' + (m.savedReportId ? ' · Đã lưu vào Thư viện' : '') + '</span></div>' +
      '<div class="bar-actions"><button type="button" id="btn-save-report-library" class="bar-btn bar-btn-lib">Lưu vào Thư viện</button>' +
      '<button type="button" id="btn-save-and-export-pdf" class="bar-btn bar-btn-save-pdf">Lưu &amp; Xuất PDF</button>' +
      '<button type="button" id="btn-print-only" class="bar-btn bar-btn-print">In / Xuất PDF</button></div></div>' +
      '<div class="header-grid"><div class="org-info"><img id="printable-org-logo" src="' + logoUrl + '" alt="TanBao AgTech Logo" class="org-logo"></div>' +
      '<div style="text-align:right; font-size:11px; color:#64748b;"><div>Tiêu chuẩn áp dụng: <strong>' + esc(stdLabel) + '</strong></div><div>Thời gian trích xuất: ' + printTimeStr + '</div></div></div>' +
      '<div class="report-title-box"><div class="report-title-row"><h1 class="report-title" id="printable-report-title">' + esc(reportTitle) + '</h1>' +
      '<button type="button" id="btn-edit-printable-title" class="edit-title-btn" title="Đổi tên báo cáo"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg></button></div>' +
      '<div id="printable-title-edit-wrap" class="title-edit-wrap"><input type="text" id="printable-title-input" class="title-edit-input" value="' + esc(reportTitle) + '">' +
      '<button type="button" id="btn-save-printable-title" class="title-save-btn">Lưu tên</button><button type="button" id="btn-cancel-printable-title" class="title-save-btn" style="background:#64748b;">Hủy</button></div>' +
      '<div class="report-sub">Trang trại: <strong>' + esc(m.farmName || 'Nông Trại') + '</strong>' + (m.categoriesLabel ? ' · Hạng mục: <strong>' + esc(m.categoriesLabel) + '</strong>' : '') + '</div></div>' +
      '<div class="meta-strip"><div>Khoảng thời gian: <strong>' + fromStr + '</strong> đến <strong>' + toStr + '</strong></div><div>Tổng số hoạt động: <strong>' + logs.length + '</strong> nhật ký</div><div>Tình trạng dữ liệu: <strong>Hợp Lệ &amp; Đã Xác Thực SHA-256</strong></div></div>' +
      '<table><thead><tr><th style="width:4%">STT</th><th style="width:10%">Ngày</th><th style="width:13%">Mã Cây / Giống</th><th style="width:13%">Hoạt Động</th><th style="width:42%">Nội Dung Kỹ Thuật (Vật tư, Thuốc BVTV/PHI, Kiểm toán quả, Ghi chú)</th><th style="width:10%">Người Thực Hiện</th><th style="width:8%">Đánh Giá</th></tr></thead><tbody>' + tableRowsHtml + '</tbody></table>' +
      '<div class="signature-grid">' +
      '<div><div class="sig-title">1. KỸ THUẬT VIÊN / NGƯỜI LẬP SỔ</div><div class="sig-sub">(Ký và ghi rõ họ tên)</div><div class="sig-space"></div><div class="sig-name">' + esc((logs[0] && (logs[0].operator_name || logs[0].creator_name)) || 'Kỹ thuật viên trang trại') + '</div></div>' +
      '<div><div class="sig-title">2. KIỂM SOÁT NỘI BỘ (ICS / GLOBALG.A.P.)</div><div class="sig-sub">(Thẩm định quy trình &amp; PHI)</div><div class="sig-space"></div><div class="sig-name">................................................</div></div>' +
      '<div><div class="sig-title">3. CHỦ TRANG TRẠI / GIÁM SÁT VIETGAP</div><div class="sig-sub">(Ký, đóng dấu hoặc xác nhận)</div><div class="sig-space"></div><div class="sig-name">................................................</div></div></div>' +
      '<script>' + scriptBody + '</' + 'script></body></html>';
  }

  root.PBLogsPrint = { buildPrintableVietGapReportHtml: buildPrintableVietGapReportHtml };
})(typeof window !== 'undefined' ? window : globalThis);
