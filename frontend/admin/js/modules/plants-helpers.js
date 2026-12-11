(function () {
  let _adminAudioCtx = null;

  function getAdminAudioContext() {
    if (!_adminAudioCtx) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (AudioContextClass) _adminAudioCtx = new AudioContextClass();
    }
    if (_adminAudioCtx && _adminAudioCtx.state === 'suspended') {
      _adminAudioCtx.resume();
    }
    return _adminAudioCtx;
  }

  function playAdminSuccessDing() {
    const soundEnabled = (document.getElementById('db-nfc-sound-toggle')?.checked || document.getElementById('nfc-inv-sound-toggle')?.checked) ?? true;
    if (!soundEnabled) return;
    try {
      const ctx = getAdminAudioContext();
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(1760, ctx.currentTime + 0.15);
      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.35);
    } catch (_) {}
  }

  function playAdminDuplicateBeep() {
    const soundEnabled = (document.getElementById('db-nfc-sound-toggle')?.checked || document.getElementById('nfc-inv-sound-toggle')?.checked) ?? true;
    if (navigator.vibrate) {
      try { navigator.vibrate([100, 50, 100]); } catch (_) {}
    }
    if (!soundEnabled) return;
    try {
      const ctx = getAdminAudioContext();
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(300, ctx.currentTime);
      gain.gain.setValueAtTime(0.4, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.25);
    } catch (_) {}
  }

  function buildAdminRangePreview(opts) {
    const { rawStart, rawEnd, prefix, padZeros, esc } = opts || {};
    const safeEsc = typeof esc === 'function' ? esc : (s) => String(s ?? '');
    const start = parseInt(rawStart, 10);
    const end = parseInt(rawEnd, 10);

    if (isNaN(start) || isNaN(end)) {
      return {
        html: '<i data-lucide="hash" class="lucide-sm"></i> Nhập số bắt đầu và số kết thúc để xem trước danh sách cây.',
        saveHtml: '<i data-lucide="layers" class="lucide-sm"></i> Tạo cây hàng loạt',
      };
    }
    if (start > end) {
      return {
        html: '<span style="color:#dc2626; font-weight:800;"><i data-lucide="alert-triangle" class="lucide-sm"></i> Số bắt đầu phải nhỏ hơn hoặc bằng số kết thúc!</span>',
        saveHtml: '<i data-lucide="layers" class="lucide-sm"></i> Tạo cây hàng loạt',
      };
    }
    const count = end - start + 1;
    if (count > 500) {
      return {
        html: `<span style="color:#dc2626; font-weight:800;"><i data-lucide="alert-triangle" class="lucide-sm"></i> Số lượng ${count} cây vượt quá giới hạn 500 cây mỗi lần!</span>`,
        saveHtml: null,
      };
    }
    const padLen = padZeros ? Math.max(String(rawStart).length, String(rawEnd).length) : 0;
    const fmt = (n) => (padLen > 1 ? String(n).padStart(padLen, '0') : String(n));
    const firstCode = `${prefix || ''}${fmt(start)}`;
    const lastCode = `${prefix || ''}${fmt(end)}`;
    const secondCode = count > 2 ? `${prefix || ''}${fmt(start + 1)}` : '';

    let html = `<i data-lucide="sparkles" class="lucide-sm" style="color:#059669;"></i> Sẽ tạo <strong>${count} cây</strong>: <code>${safeEsc(firstCode)}</code>`;
    if (secondCode) html += `, <code>${safeEsc(secondCode)}</code>`;
    if (count > 3) html += `, ...`;
    if (count > 1) html += `, <code>${safeEsc(lastCode)}</code>`;
    return {
      html,
      saveHtml: `<i data-lucide="layers" class="lucide-sm"></i> Tạo ${count} cây hàng loạt`,
    };
  }

  function updateRangePreviewDom(mode, esc) {
    if (mode !== 'range') return;
    const prefix = (document.getElementById('f-range-prefix')?.value || '').trim();
    const rawStart = document.getElementById('f-range-start')?.value;
    const rawEnd = document.getElementById('f-range-end')?.value;
    const padZeros = document.getElementById('f-range-pad-zeros')?.checked;
    const previewEl = document.getElementById('range-preview-text');
    const saveText = document.getElementById('plant-save-text');
    const res = buildAdminRangePreview({ rawStart, rawEnd, prefix, padZeros, esc });
    if (previewEl) previewEl.innerHTML = res.html;
    if (saveText && res.saveHtml) saveText.innerHTML = res.saveHtml;
    if (window.lucide) window.lucide.createIcons();
  }

  function parseCsvContent(text) {
    const lines = String(text || '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    if (lines.length < 2) return [];

    const headers = lines[0].split(',').map((h) => h.trim().toLowerCase().replace(/['"]/g, ''));
    const sttIdx = headers.findIndex((h) => h === 'stt' || h === 'id' || h === 'no');
    const eIdx = headers.findIndex((h) => h === 'e' || h === 'easting' || h === 'lng' || h === 'longitude' || h === 'kinh độ');
    const nIdx = headers.findIndex((h) => h === 'n' || h === 'northing' || h === 'lat' || h === 'latitude' || h === 'vĩ độ');

    if (eIdx === -1 || nIdx === -1) {
      if (typeof window.toast === 'function') {
        window.toast('File CSV phải chứa tiêu đề "E" (hoặc Lng) và "N" (hoặc Lat) để định vị!', 'error');
      }
      return [];
    }

    const items = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(',').map((c) => c.trim().replace(/['"]/g, ''));
      if (cols.length < Math.max(eIdx, nIdx) + 1) continue;
      const stt = sttIdx !== -1 ? cols[sttIdx] : String(i);
      const eVal = parseFloat(cols[eIdx]);
      const nVal = parseFloat(cols[nIdx]);
      if (isNaN(eVal) || isNaN(nVal)) continue;
      items.push({ stt, e: eVal, n: nVal });
    }
    return items;
  }

  window.PBAdminPlantsHelpers = {
    getAdminAudioContext,
    playAdminSuccessDing,
    playAdminDuplicateBeep,
    buildAdminRangePreview,
    updateRangePreviewDom,
    parseCsvContent,
  };
})();
