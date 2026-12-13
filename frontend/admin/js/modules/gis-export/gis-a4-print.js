(function (root) {
  function bindExportButtons(modal, ctx, maps, cleanupTools) {
    var utils = root.PBAdminGisExportUtils || {};
    var canvasMod = root.PBAdminGisExportA4Canvas || {};
    var closeA4Modal = function () {
      if (typeof cleanupTools === 'function') cleanupTools();
      try { if (maps && maps.a4Map) maps.a4Map.remove(); } catch (_) {}
      try { if (maps && maps.a4CutoutMap) maps.a4CutoutMap.remove(); } catch (_) {}
      modal.remove();
    };
    var btnClose = document.getElementById('btn-close-a4-modal');
    if (btnClose) btnClose.addEventListener('click', closeA4Modal);
    modal.addEventListener('click', function (e) { if (e.target === modal) closeA4Modal(); });

    var btnPrint = document.getElementById('btn-do-print-a4');
    if (btnPrint) {
      btnPrint.addEventListener('click', function () {
        if (canvasMod.preparePrintMode) canvasMod.preparePrintMode(maps, ctx.uniquePts, utils);
        var paperHtml = document.getElementById('a4-drawing-paper').outerHTML;
        if (canvasMod.cleanupPrintMode) canvasMod.cleanupPrintMode();
        var printWin = root.open('', '_blank');
        if (!printWin) return;
        printWin.document.write(
          '<!DOCTYPE html><html><head><title>Ban_ve_trang_trai</title><style>' +
          '@page{size:A4 landscape;margin:0;}body{margin:0;padding:0;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact;}' +
          '#a4-drawing-paper{width:297mm!important;height:210mm!important;box-shadow:none!important;border-radius:0!important;box-sizing:border-box;}' +
          '.a4-edit-field{border:none!important;background:transparent!important;padding:0!important;box-shadow:none!important;}' +
          '#a4-print-static-map-img,#a4-print-cutout-static-img{display:block!important;}' +
          '.a4-custom-point-node .pt-del-btn,#a4-cutout-frame-handle,#btn-close-cutout-x,#btn-a4-main-zoom-in,#btn-a4-main-zoom-out,#btn-a4-main-zoom-reset{display:none!important;}' +
          '</style></head><body>' + paperHtml + '<script>setTimeout(function(){window.print();window.close();},600);<\/script></body></html>'
        );
        printWin.document.close();
      });
    }

    var btnPdf = document.getElementById('btn-download-pdf-a4');
    if (btnPdf) {
      btnPdf.addEventListener('click', async function () {
        btnPdf.innerHTML = '<i data-lucide="loader-2" class="lucide-spin lucide-sm"></i> Đang tạo PDF...';
        btnPdf.disabled = true;
        if (canvasMod.preparePrintMode) canvasMod.preparePrintMode(maps, ctx.uniquePts, utils);
        var html2pdfLib = await utils.loadHtml2Pdf();
        var element = document.getElementById('a4-drawing-paper');
        var alertHost = document.getElementById('a4-export-alert-host');
        var resetBtn = function () {
          if (canvasMod.cleanupPrintMode) canvasMod.cleanupPrintMode();
          btnPdf.innerHTML = '<i data-lucide="file-text" class="lucide-sm"></i> Tải PDF (A4 Nằm Ngang)';
          btnPdf.disabled = false;
          if (typeof utils.refreshIcons === 'function') utils.refreshIcons();
        };
        if (html2pdfLib && element) {
          var farmNameVal = (document.getElementById('a4-input-farm-name') || {}).value || ctx.farmName;
          var opt = {
            margin: 0,
            filename: 'Ban_ve_trang_trai_' + farmNameVal.replace(/\s+/g, '_') + '.pdf',
            image: { type: 'jpeg', quality: 0.98 },
            html2canvas: { scale: 2, useCORS: true },
            jsPDF: { unit: 'mm', format: 'a4', orientation: 'landscape' }
          };
          html2pdfLib().set(opt).from(element).save().then(function () {
            resetBtn();
            utils.pushAlert(alertHost, { id: 'a4-pdf-ok', type: 'mint', title: 'Đã xuất file PDF A4 thành công', message: opt.filename });
          }).catch(function (err) {
            console.error('Lỗi xuất PDF:', err);
            resetBtn();
            utils.pushAlert(alertHost, { id: 'a4-pdf-fallback', type: 'warn', title: 'Chuyển sang chế độ In trình duyệt', details: String(err && err.message || err) });
            if (btnPrint) btnPrint.click();
          });
        } else {
          resetBtn();
          utils.pushAlert(alertHost, { id: 'a4-pdf-lib-miss', type: 'warn', title: 'Không nạp được html2pdf, mở hộp thoại In' });
          if (btnPrint) btnPrint.click();
        }
      });
    }
  }

  root.PBAdminGisExportA4Print = {
    bindExportButtons: bindExportButtons
  };
})(typeof window !== 'undefined' ? window : globalThis);
