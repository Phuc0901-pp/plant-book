(function (root) {
  function loadHtml2Pdf() {
    return new Promise((resolve) => {
      if (root.html2pdf) return resolve(root.html2pdf);
      const s = document.createElement('script');
      s.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js';
      s.onload = () => resolve(root.html2pdf);
      s.onerror = () => resolve(null);
      document.head.appendChild(s);
    });
  }

  function preparePrintMode() {
    const paper = document.getElementById('a4-drawing-paper');
    if (!paper) return;
    paper.classList.add('a4-print-mode');
    paper.querySelectorAll('.a4-edit-field').forEach(input => {
      input.setAttribute('value', input.value);
    });
  }

  function cleanupPrintMode() {
    const paper = document.getElementById('a4-drawing-paper');
    if (paper) paper.classList.remove('a4-print-mode');
  }

  function openPrintWindow(paperHtml) {
    const printWin = root.open('', '_blank');
    if (!printWin) return;
    printWin.document.write(
      '<!DOCTYPE html><html><head><title>Ban_ve_trang_trai</title><style>' +
      '@page { size: A4 landscape; margin: 0; } body { margin: 0; padding: 0; background: #fff; } ' +
      '#a4-drawing-paper { width: 297mm !important; height: 210mm !important; box-shadow: none !important; border-radius: 0 !important; } ' +
      '.a4-edit-field { border: none !important; background: transparent !important; padding: 0 !important; box-shadow: none !important; }' +
      '</style></head><body>' + paperHtml +
      '<script>setTimeout(function(){ window.print(); window.close(); }, 600);<\/script></body></html>'
    );
    printWin.document.close();
  }

  function bindA4ModalEvents(modalContainer, farmName) {
    const logoImg = document.getElementById('a4-paper-logo');
    if (logoImg) {
      logoImg.addEventListener('error', () => { logoImg.style.display = 'none'; });
    }

    const closeBtn = document.getElementById('btn-close-a4-modal');
    if (closeBtn) closeBtn.addEventListener('click', () => modalContainer.remove());

    modalContainer.addEventListener('click', (e) => {
      if (e.target === modalContainer) modalContainer.remove();
    });

    const printBtn = document.getElementById('btn-do-print-a4');
    if (printBtn) {
      printBtn.addEventListener('click', () => {
        preparePrintMode();
        const paper = document.getElementById('a4-drawing-paper');
        const paperHtml = paper ? paper.outerHTML : '';
        cleanupPrintMode();
        openPrintWindow(paperHtml);
      });
    }

    const pdfBtn = document.getElementById('btn-download-pdf-a4');
    if (pdfBtn) {
      pdfBtn.addEventListener('click', async () => {
        pdfBtn.innerHTML = '<i data-lucide="loader-2" class="lucide-spin lucide-sm"></i> Đang tạo PDF...';
        pdfBtn.disabled = true;

        preparePrintMode();
        const html2pdfLib = await loadHtml2Pdf();
        const element = document.getElementById('a4-drawing-paper');
        const resetBtn = () => {
          cleanupPrintMode();
          pdfBtn.innerHTML = '<i data-lucide="file-text" class="lucide-sm"></i> Tải PDF (A4 Nằm Ngang)';
          pdfBtn.disabled = false;
        };

        if (html2pdfLib && element) {
          const farmNameVal = (document.getElementById('a4-input-farm-name') || {}).value || farmName;
          const opt = {
            margin: 0,
            filename: `Ban_ve_trang_trai_${farmNameVal.replace(/\s+/g, '_')}.pdf`,
            image: { type: 'jpeg', quality: 0.98 },
            html2canvas: { scale: 2, useCORS: true },
            jsPDF: { unit: 'mm', format: 'a4', orientation: 'landscape' }
          };
          html2pdfLib().set(opt).from(element).save().then(resetBtn).catch((err) => {
            console.error('Lỗi xuất PDF:', err);
            resetBtn();
            if (printBtn) printBtn.click();
          });
        } else {
          resetBtn();
          if (printBtn) printBtn.click();
        }
      });
    }
  }

  function openPublicFarmA4ExportModal(map) {
    if (!map) return;
    const geom = root.PBCertsA4Geometry;
    const tpl = root.PBCertsA4Template;

    const ctx = geom.resolveFarmContext(map);
    const mapImageDataUrl = geom.captureUprightMapImage(map, ctx.farmCoords);
    const metrics = geom.computeBoundaryMetrics(ctx.farmCoords, ctx.areaSqM);
    const scaleMeta = geom.computeScaleAndElevation(map);

    const existing = document.getElementById('farm-a4-export-modal');
    if (existing) existing.remove();

    const modalContainer = document.createElement('div');
    modalContainer.id = 'farm-a4-export-modal';
    modalContainer.style.cssText = 'position: fixed; top: 0; left: 0; width: 100vw; height: 100vh; background: rgba(15, 23, 42, 0.85); backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); z-index: 99999; display: flex; flex-direction: column; align-items: center; justify-content: flex-start; padding: 20px; box-sizing: border-box; overflow-y: auto;';
    modalContainer.innerHTML = tpl.buildA4ModalHtml({
      docCodeDefault: `TB-CAD-PUB-${Date.now().toString().slice(-6)}`,
      mapImageDataUrl: mapImageDataUrl,
      farmName: ctx.farmName,
      ownerName: ctx.ownerName,
      performerName: ctx.performerName,
      plantCount: ctx.plantCount,
      areaSqM: metrics.areaSqM,
      perimeter: metrics.perimeter,
      edgeRowsHtml: metrics.edgeRowsHtml,
      exportDate: scaleMeta.exportDate,
      contourInterval: scaleMeta.contourInterval,
      minEle: scaleMeta.minEle,
      maxEle: scaleMeta.maxEle
    });

    document.body.appendChild(modalContainer);
    bindA4ModalEvents(modalContainer, ctx.farmName);
    if (root.lucide) root.lucide.createIcons();
  }

  root.PBCertsA4Export = {
    openPublicFarmA4ExportModal: openPublicFarmA4ExportModal
  };
})(typeof window !== 'undefined' ? window : globalThis);
