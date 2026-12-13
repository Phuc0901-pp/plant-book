(function (root) {
  var RATE_LIMIT_MS = 333;
  var SAME_TAG_WAIT_MS = 3000;

  function createScanEngine(opts) {
    var cfg = opts || {};
    return {
      lastUid: null,
      lastScanTime: 0,
      lastReqTime: 0,
      isProcessing: false,
      knownUids: new Set(),
      resetState: function () {
        this.lastUid = null;
        this.lastScanTime = 0;
        this.lastReqTime = 0;
        this.isProcessing = false;
      },
      syncKnownUids: function (tags) {
        this.knownUids.clear();
        if (Array.isArray(tags)) {
          tags.forEach(function (t) {
            if (t && t.nfc_uid) this.knownUids.add(String(t.nfc_uid).trim().toUpperCase());
          }, this);
        }
      },
      processScan: async function (rawUid, source) {
        if (!rawUid || typeof rawUid !== 'string') return;
        var cleanUid = rawUid.trim().toUpperCase();
        if (!cleanUid) return;
        var farmId = typeof cfg.getFarmId === 'function' ? cfg.getFarmId() : null;
        if (!farmId) {
          if (typeof root.toast === 'function') root.toast('Vui lòng chọn trang trại quản lý kho thẻ trước!', 'error');
          return;
        }
        var now = Date.now();
        if (this.lastUid === cleanUid) {
          if (now - this.lastScanTime < SAME_TAG_WAIT_MS) return;
          this.lastScanTime = now;
          if (typeof cfg.onDuplicate === 'function') cfg.onDuplicate();
          if (typeof root.toast === 'function') root.toast('⚠️ Thẻ ' + cleanUid + ' đã tồn tại trong kho trang trại!', 'error');
          return;
        }
        if (now - this.lastReqTime < RATE_LIMIT_MS || this.isProcessing) return;
        this.isProcessing = true;
        this.lastReqTime = now;
        if (this.knownUids.has(cleanUid)) {
          this.lastUid = cleanUid;
          this.lastScanTime = now;
          this.isProcessing = false;
          if (typeof cfg.onDuplicate === 'function') cfg.onDuplicate();
          if (typeof root.toast === 'function') root.toast('⚠️ Trùng lặp: Thẻ ' + cleanUid + ' đã có trong kho!', 'error');
          return;
        }
        try {
          var res = await cfg.persistUid(farmId, cleanUid);
          this.lastUid = cleanUid;
          this.lastScanTime = Date.now();
          this.knownUids.add(cleanUid);
          if (res && res.added && res.added.length > 0) {
            if (typeof cfg.onSuccess === 'function') cfg.onSuccess();
            if (typeof root.toast === 'function') root.toast('✨ Đã quẹt thành công và lưu kho thẻ: ' + cleanUid, 'success');
            if (typeof cfg.onReload === 'function') await cfg.onReload(farmId, source || 'page');
          } else {
            if (typeof cfg.onDuplicate === 'function') cfg.onDuplicate();
            if (typeof root.toast === 'function') root.toast('⚠️ Trùng lặp: Thẻ ' + cleanUid + ' đã có trong kho!', 'error');
          }
        } catch (err) {
          this.lastUid = cleanUid;
          this.lastScanTime = Date.now();
          this.knownUids.add(cleanUid);
          if (typeof cfg.onDuplicate === 'function') cfg.onDuplicate();
          if (typeof root.toast === 'function') root.toast('⚠️ ' + (err.message || ('Thẻ ' + cleanUid + ' đã có trong kho!')), 'error');
        } finally {
          this.isProcessing = false;
        }
      }
    };
  }

  function applyScanUi(target, active) {
    var btnId = target === 'page' ? 'btn-toggle-continuous-nfc-page' : 'btn-toggle-continuous-nfc';
    var pillId = target === 'page' ? 'db-nfc-scan-status-pill' : 'nfc-scan-status-pill';
    var textId = target === 'page' ? 'db-nfc-scan-status-text' : 'nfc-scan-status-text';
    var btn = document.getElementById(btnId);
    var pill = document.getElementById(pillId);
    var text = document.getElementById(textId);
    if (active) {
      if (btn) { btn.style.background = '#dc2626'; btn.innerHTML = '<i data-lucide="square" class="lucide-sm"></i> Dừng Quét Liên Tục'; }
      if (pill) { pill.style.background = '#fef2f2'; pill.style.color = '#991b1b'; pill.style.borderColor = '#fca5a5'; }
      if (text) text.innerHTML = '<i data-lucide="radio" class="lucide-spin lucide-sm"></i> ĐANG QUÉT LIÊN TỤC — CHẠM THẺ VÀO LƯNG MÁY';
    } else {
      if (btn) { btn.style.background = 'linear-gradient(135deg,#10b981,#047857)'; btn.innerHTML = '<i data-lucide="play" class="lucide-sm"></i> Bật Quét Thẻ Liên Tục (Web NFC)'; }
      if (pill) { pill.style.background = '#dcfce7'; pill.style.color = '#15803d'; pill.style.borderColor = '#86efac'; }
      if (text) text.textContent = target === 'page' ? 'Sẵn sàng nhập kho' : 'Chế độ sẵn sàng';
    }
    if (root.lucide) root.lucide.createIcons();
  }

  async function startContinuousScan(target, engine, onStop) {
    var focusId = target === 'page' ? 'db-nfc-quick-input' : 'nfc-inv-quick-input';
    if (!('NDEFReader' in root)) {
      root.alert('Trình duyệt hoặc thiết bị này không hỗ trợ Web NFC API trực tiếp (chỉ hỗ trợ Chrome trên Android qua HTTPS).\n\n💡 Bạn có thể dùng đầu đọc thẻ USB, máy quét barcode hoặc nhập trực tiếp mã UID vào ô bên dưới!');
      var inp = document.getElementById(focusId);
      if (inp) inp.focus();
      return null;
    }
    try {
      var reader = new root.NDEFReader();
      await reader.scan();
      if (engine) engine.resetState();
      applyScanUi(target, true);
      reader.addEventListener('reading', async function (ev) {
        if (!ev || !ev.serialNumber || !engine) return;
        await engine.processScan(ev.serialNumber, target);
      });
      if (typeof root.toast === 'function') root.toast('🚀 Đã kích hoạt Chế độ Quét liên tục. Hãy chạm lần lượt từng thẻ vào mặt sau điện thoại!');
      return reader;
    } catch (err) {
      if (typeof onStop === 'function') onStop();
      root.alert('Không thể kích hoạt NFC: ' + err.message);
      return null;
    }
  }

  root.PBAdminPlantsNfcScanner = {
    createScanEngine: createScanEngine,
    applyScanUi: applyScanUi,
    startContinuousScan: startContinuousScan
  };
})(typeof window !== 'undefined' ? window : globalThis);
