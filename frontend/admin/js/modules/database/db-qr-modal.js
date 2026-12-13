(function (root) {
  function openQrModal(plantId, opts) {
    var plantsCache = (opts && opts.plantsCache) || [];
    var farmsCache = (opts && opts.farmsCache) || [];
    var apiFn = opts && opts.api;
    var toastFn = opts && opts.toast;
    var plant = plantsCache.find(function (p) { return p.id == plantId; });
    var resolvePlant = (!plant || !plant.tree_code) && typeof apiFn === 'function'
      ? apiFn('/plants/' + plantId).catch(function () { return plant; })
      : Promise.resolve(plant);
    return resolvePlant.then(function (resolved) {
      var p = resolved || plant;
      if (!p) {
        if (typeof toastFn === 'function') toastFn('Không tìm thấy dữ liệu cây trồng!', 'error');
        return;
      }
      var farm = farmsCache.find(function (f) { return f.id == p.farm_id; });
      var slug = p.public_slug || p.id;
      var url = ((root.location && root.location.origin) || '') + '/plant/' + slug;
      var qrImgUrl = 'https://api.qrserver.com/v1/create-qr-code/?size=300x300&margin=10&data=' + encodeURIComponent(url);
      var elFarm = document.getElementById('qr-modal-farm-name');
      var elTitle = document.getElementById('qr-modal-tree-title');
      var elImg = document.getElementById('qr-modal-image');
      var elVar = document.getElementById('qr-modal-variety-info');
      var elGps = document.getElementById('qr-modal-gps-info');
      var elInput = document.getElementById('qr-modal-url-input');
      var elLink = document.getElementById('qr-modal-public-link');
      var modal = document.getElementById('qr-modal');
      if (elFarm) elFarm.textContent = (farm ? farm.name : 'TÂN BẢO AGTECH').toUpperCase();
      if (elTitle) elTitle.textContent = 'CÂY #' + (p.tree_code || p.id);
      if (elImg) elImg.src = qrImgUrl;
      if (elVar) elVar.textContent = (p.plant_type || '') + (p.plant_variety ? ' (' + p.plant_variety + ')' : '') + ' · Tuổi: ' + (p.plant_age || '—');
      if (elGps) {
        elGps.textContent = (p.latitude && p.longitude)
          ? '📍 GPS: ' + parseFloat(p.latitude).toFixed(6) + ', ' + parseFloat(p.longitude).toFixed(6)
          : '📍 Vị trí: ' + (p.location || 'Chưa định vị');
      }
      if (elInput) elInput.value = url;
      if (elLink) elLink.href = url;
      if (modal) {
        var cpBtn = modal.querySelector('#qr-modal-url-input + button');
        if (cpBtn) cpBtn.setAttribute('data-copy-text', url);
        modal.style.display = 'flex';
      }
    });
  }

  function closeQrModal() {
    var modal = document.getElementById('qr-modal');
    if (modal) modal.style.display = 'none';
  }

  function copyQrUrl(toastFn) {
    var input = document.getElementById('qr-modal-url-input');
    if (!input) return;
    if (root.LucianCopy008 && typeof root.LucianCopy008.copy === 'function') {
      root.LucianCopy008.copy(input.value, null);
      if (typeof toastFn === 'function') toastFn('Đã sao chép liên kết công khai!');
      return;
    }
    input.select();
    input.setSelectionRange(0, 99999);
    if (root.navigator && root.navigator.clipboard) {
      root.navigator.clipboard.writeText(input.value).then(function () {
        if (typeof toastFn === 'function') toastFn('Đã sao chép liên kết công khai!');
      }).catch(function () {
        document.execCommand('copy');
        if (typeof toastFn === 'function') toastFn('Đã sao chép liên kết công khai!');
      });
    }
  }

  function printQrModalCode() {
    var printArea = document.getElementById('qr-printable-area');
    if (!printArea) return;
    var win = root.open('', '', 'width=600,height=700');
    if (!win) return;
    win.document.write('<!DOCTYPE html><html><head><title>In Mã QR - Cây Trồng</title><style>' +
      "body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; text-align: center; padding: 40px; margin: 0; }" +
      '.card { border: 2px solid #059669; border-radius: 16px; padding: 24px; max-width: 320px; margin: 0 auto; box-shadow: 0 4px 12px rgba(0,0,0,0.1); }' +
      '.farm { font-size: 13px; font-weight: 800; color: #059669; text-transform: uppercase; margin-bottom: 6px; }' +
      '.title { font-size: 22px; font-weight: 900; color: #0f172a; margin-bottom: 16px; }' +
      'img { width: 220px; height: 220px; border-radius: 8px; }' +
      '.meta { font-size: 13px; font-weight: 700; color: #334155; margin-top: 14px; }' +
      '.gps { font-size: 11px; color: #64748b; margin-top: 4px; }' +
      '@media print { body { padding: 0; } .card { border: 2px solid #000; box-shadow: none; } }' +
      '</style></head><body><div class="card">' + printArea.innerHTML + '</div><script>window.onload=function(){window.print();window.close();}<' + '/script></body></html>');
    win.document.close();
  }

  root.PBAdminDbQr = {
    openQrModal: openQrModal,
    closeQrModal: closeQrModal,
    copyQrUrl: copyQrUrl,
    printQrModalCode: printQrModalCode
  };
})(typeof window !== 'undefined' ? window : globalThis);
