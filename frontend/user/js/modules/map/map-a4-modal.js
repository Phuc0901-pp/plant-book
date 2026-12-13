(function (root) {
  function preparePrintMode() {
    var paper = document.getElementById('a4-drawing-paper');
    if (!paper) return;
    paper.classList.add('a4-print-mode');
    paper.querySelectorAll('.a4-edit-field').forEach(function (input) {
      input.setAttribute('value', input.value);
    });
  }

  function cleanupPrintMode() {
    var paper = document.getElementById('a4-drawing-paper');
    if (paper) paper.classList.remove('a4-print-mode');
  }

  function bindModalEvents(modalContainer, farmName) {
    var utils = root.PBUserMapUtils || {};
    modalContainer.querySelectorAll('img[data-hide-on-error="1"]').forEach(function (img) {
      img.addEventListener('error', function () { img.style.display = 'none'; }, { once: true });
    });

    var btnClose = document.getElementById('btn-close-a4-modal');
    if (btnClose) btnClose.onclick = function () { modalContainer.remove(); };
    modalContainer.onclick = function (e) {
      if (e.target === modalContainer) modalContainer.remove();
    };

    var btnPrint = document.getElementById('btn-do-print-a4');
    if (btnPrint) {
      btnPrint.onclick = function () {
        preparePrintMode();
        var paperHtml = document.getElementById('a4-drawing-paper').outerHTML;
        cleanupPrintMode();
        var printWin = root.open('', '_blank');
        if (!printWin) return;
        printWin.document.write(
          '<!DOCTYPE html><html><head><title>Ban_ve_trang_trai</title><style>' +
          '@page{size:A4 landscape;margin:0;}body{margin:0;padding:0;background:#fff;}' +
          '#a4-drawing-paper{width:297mm!important;height:210mm!important;box-shadow:none!important;border-radius:0!important;}' +
          '.a4-edit-field{border:none!important;background:transparent!important;padding:0!important;box-shadow:none!important;}' +
          '</style></head><body>' + paperHtml +
          '<script>setTimeout(function(){window.print();window.close();},600);<\/script></body></html>'
        );
        printWin.document.close();
      };
    }

    var btnPdf = document.getElementById('btn-download-pdf-a4');
    if (btnPdf) {
      btnPdf.onclick = async function () {
        btnPdf.innerHTML = '<i data-lucide="loader-2" class="lucide-spin lucide-sm"></i> Đang tạo PDF...';
        btnPdf.disabled = true;
        preparePrintMode();
        var html2pdfLib = utils.loadHtml2Pdf ? await utils.loadHtml2Pdf() : null;
        var element = document.getElementById('a4-drawing-paper');
        var resetAndFallback = function () {
          cleanupPrintMode();
          btnPdf.innerHTML = '📥 Tải PDF (A4 Nằm Ngang)';
          btnPdf.disabled = false;
          if (btnPrint) btnPrint.click();
        };
        if (html2pdfLib && element) {
          var opt = {
            margin: 0,
            filename: 'Ban_ve_trang_trai_' + farmName.replace(/\s+/g, '_') + '.pdf',
            image: { type: 'jpeg', quality: 0.98 },
            html2canvas: { scale: 2, useCORS: true },
            jsPDF: { unit: 'mm', format: 'a4', orientation: 'landscape' }
          };
          html2pdfLib().set(opt).from(element).save().then(function () {
            cleanupPrintMode();
            btnPdf.innerHTML = '📥 Tải PDF (A4 Nằm Ngang)';
            btnPdf.disabled = false;
          }).catch(function (err) {
            console.error('Lỗi xuất PDF:', err);
            resetAndFallback();
          });
        } else {
          resetAndFallback();
        }
      };
    }
  }

  function openFarmA4ExportModal(map, fallbackMarkers) {
    if (!map) return;
    var ctxMod = root.PBUserMapA4Context;
    var canvasMod = root.PBUserMapA4Canvas;
    var tplMod = root.PBUserMapA4Template;
    if (!ctxMod || !canvasMod || !tplMod) return;

    var ctx = ctxMod.resolveFarmContext(map, fallbackMarkers);
    var mapImageDataUrl = canvasMod.captureAnnotatedMapImage(map, ctx.uniquePts, ctx.farmCoords);
    var existing = document.getElementById('farm-a4-export-modal');
    if (existing) existing.remove();

    var modalContainer = document.createElement('div');
    modalContainer.id = 'farm-a4-export-modal';
    modalContainer.style.cssText = 'position:fixed;top:0;left:0;width:100vw;height:100vh;background:rgba(15,23,42,0.85);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);z-index:99999;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;padding:20px;box-sizing:border-box;overflow-y:auto;';
    var docCodeDefault = 'TB-CAD-USER-' + Date.now().toString().slice(-6);
    modalContainer.innerHTML = tplMod.buildModalHtml(ctx, mapImageDataUrl, docCodeDefault);
    document.body.appendChild(modalContainer);
    bindModalEvents(modalContainer, ctx.farmName);
    if (root.LucianTooltip076 && typeof root.LucianTooltip076.init === 'function') {
      root.LucianTooltip076.init(modalContainer);
    }
    if (root.lucide && typeof root.lucide.createIcons === 'function') {
      try { root.lucide.createIcons(); } catch (_) {}
    }
  }

  root.PBUserMapA4Modal = {
    openFarmA4ExportModal: openFarmA4ExportModal
  };
})(typeof window !== 'undefined' ? window : globalThis);
