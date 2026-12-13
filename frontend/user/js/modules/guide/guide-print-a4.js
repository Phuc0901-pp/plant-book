(function (root) {
  function esc(val) {
    if (root.PBUserGuideData && typeof root.PBUserGuideData.esc === 'function') {
      return root.PBUserGuideData.esc(val);
    }
    return String(val == null ? '' : val).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function getStepsForPrint(rbac) {
    if (root.PBUserGuideProgress && typeof root.PBUserGuideProgress.getVisibleSteps === 'function') {
      return root.PBUserGuideProgress.getVisibleSteps(rbac);
    }
    var raw = (root.PBUserGuideData && Array.isArray(root.PBUserGuideData.SOP_STEPS))
      ? root.PBUserGuideData.SOP_STEPS
      : [];
    return raw.filter(function (s) { return !s.ownerOnly; });
  }

  function getFaqForPrint() {
    return (root.PBUserGuideData && Array.isArray(root.PBUserGuideData.FAQ_ITEMS))
      ? root.PBUserGuideData.FAQ_ITEMS
      : [];
  }

  function buildPrintableHtml(rbac) {
    var steps = getStepsForPrint(rbac);
    var faqs = getFaqForPrint();
    var now = new Date();
    var printedAt = now.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
    var rowsHtml = steps.map(function (st, idx) {
      return '<tr>' +
        '<td class="c-idx">' + esc(idx + 1) + '</td>' +
        '<td><strong>' + esc(st.title) + '</strong><div class="ref">' + esc(st.standardRef || st.badge || '') + '</div></td>' +
        '<td>' + esc(st.action || st.description || '') + '</td>' +
        '<td>' + esc(st.result || '') + '</td>' +
        '<td class="c-chk">&#9744;</td>' +
        '</tr>';
    }).join('');
    var faqHtml = faqs.map(function (item) {
      return '<div class="faq-item">' +
        '<div class="faq-q">' + esc(item.question) + '</div>' +
        '<div class="faq-a">' + esc(item.answer) + '</div>' +
        '</div>';
    }).join('');
    var css = '@page{size:A4 portrait;margin:14mm;}' +
      '*{box-sizing:border-box;}' +
      'body{font-family:"Be Vietnam Pro","Segoe UI",Arial,sans-serif;color:#0f172a;background:#fff;margin:0;padding:18px;font-size:12px;line-height:1.45;}' +
      '.no-print{display:flex;justify-content:space-between;align-items:center;gap:12px;background:#0f172a;color:#fff;padding:10px 14px;border-radius:10px;margin-bottom:14px;}' +
      '.print-btn{background:#10b981;color:#fff;border:none;border-radius:8px;padding:8px 14px;font-weight:700;cursor:pointer;font-size:12.5px;}' +
      '.hdr{border-bottom:2px solid #059669;padding-bottom:10px;margin-bottom:12px;display:flex;justify-content:space-between;align-items:flex-end;gap:10px;}' +
      '.hdr h1{margin:0;font-size:17px;color:#064e3b;text-transform:uppercase;}' +
      '.hdr .sub{font-size:11px;color:#475569;margin-top:3px;}' +
      '.phi-box{background:#fffbeb;border:1.5px solid #f59e0b;border-radius:10px;padding:10px 12px;margin-bottom:14px;}' +
      '.phi-box strong{color:#b45309;display:block;margin-bottom:2px;}' +
      'table{width:100%;border-collapse:collapse;margin-bottom:14px;}' +
      'th,td{border:1px solid #cbd5e1;padding:7px 8px;vertical-align:top;text-align:left;}' +
      'th{background:#f1f5f9;font-size:11.5px;color:#0f172a;}' +
      '.c-idx,.c-chk{text-align:center;width:36px;font-weight:700;}' +
      '.ref{font-size:10.5px;color:#047857;margin-top:2px;}' +
      'h2{font-size:13.5px;color:#064e3b;margin:12px 0 8px;border-left:3px solid #059669;padding-left:8px;}' +
      '.faq-item{border:1px solid #e2e8f0;border-radius:8px;padding:8px 10px;margin-bottom:7px;page-break-inside:avoid;}' +
      '.faq-q{font-weight:700;color:#0f172a;margin-bottom:2px;}' +
      '.faq-a{color:#334155;font-size:11.5px;}' +
      '@media print{.no-print{display:none!important;}body{padding:0;}}';
    var printScript = '(function(){var b=document.getElementById("pb-a4-print-btn");if(b){b.addEventListener("click",function(){window.print();});}})();';

    return '<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8">' +
      '<title>Sổ Tay Vận Hành 6 Bước SOP — Sổ Nông Tân Bảo</title>' +
      '<style>' + css + '</style></head><body>' +
      '<div class="no-print"><span>Bản in A4 Sổ tay SOP (' + esc(steps.length) + ' bước)</span>' +
      '<button type="button" id="pb-a4-print-btn" class="print-btn">In / Lưu PDF</button></div>' +
      '<div class="hdr"><div><h1>Sổ Tay Hướng Dẫn Vận Hành Nông Hộ (SOP)</h1>' +
      '<div class="sub">Tham chiếu quy trình ISO 26514 · TCVN 11892-1 VietGAP · TCVN 12850 · Chuẩn GS1 Digital Link · Nghị định 13/2023/NĐ-CP</div></div>' +
      '<div class="sub">Ngày in: <strong>' + esc(printedAt) + '</strong></div></div>' +
      '<div class="phi-box"><strong>Lưu ý An toàn Sinh học &amp; Cách ly PHI (10-15 ngày vi sinh)</strong>' +
      '<span>Giữ khoảng cách tối thiểu 10-15 ngày giữa đợt phun thuốc BVTV hóa học và chế phẩm vi sinh (Trichoderma, EM), đồng thời tuân thủ đủ thời gian cách ly PHI trước thu hoạch.</span></div>' +
      '<table><thead><tr><th>#</th><th>Bước quy trình &amp; Tham chiếu</th><th>Thao tác thực hiện</th><th>Kết quả đạt được</th><th>Xong</th></tr></thead>' +
      '<tbody>' + rowsHtml + '</tbody></table>' +
      '<h2>Xử lý sự cố thường gặp ngoài thực địa</h2>' + faqHtml +
      '<script>' + printScript + '</' + 'script></body></html>';
  }

  function openPrintableA4Guide(rbac) {
    if (typeof root.open !== 'function') return false;
    var win = root.open('', '_blank', 'width=960,height=780');
    if (!win || !win.document) {
      var notify = root.toast || root.showToast || root.__lucianToast;
      if (typeof notify === 'function') {
        notify('Trình duyệt đang chặn cửa sổ bật lên. Vui lòng cho phép popup để in Sổ tay A4.', 'warning');
      }
      return false;
    }
    var html = buildPrintableHtml(rbac);
    win.document.open();
    win.document.write(html);
    win.document.close();
    if (typeof win.focus === 'function') win.focus();
    return true;
  }

  root.PBUserGuidePrint = {
    buildPrintableHtml: buildPrintableHtml,
    openPrintableA4Guide: openPrintableA4Guide
  };
})(typeof window !== 'undefined' ? window : globalThis);
