(function () {
  let _userAudioCtx = null;

  function getUserAudioContext() {
    if (!_userAudioCtx) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (AudioContextClass) _userAudioCtx = new AudioContextClass();
    }
    if (_userAudioCtx && _userAudioCtx.state === 'suspended') {
      _userAudioCtx.resume();
    }
    return _userAudioCtx;
  }

  function playUserSuccessDing() {
    const soundEnabled = document.getElementById('nfc-inv-sound-toggle')?.checked ?? true;
    if (!soundEnabled) return;
    try {
      const ctx = getUserAudioContext();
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

  function playUserDuplicateBeep() {
    const soundEnabled = document.getElementById('nfc-inv-sound-toggle')?.checked ?? true;
    if (navigator.vibrate) {
      try { navigator.vibrate([100, 50, 100]); } catch (_) {}
    }
    if (!soundEnabled) return;
    try {
      const ctx = getUserAudioContext();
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

  function buildNfcInventoryRowsHtml(tags, escFn) {
    const esc = typeof escFn === 'function' ? escFn : (s) => String(s ?? '');
    if (!tags || tags.length === 0) {
      return `
        <tr>
          <td colspan="5" style="text-align:center; padding:38px 20px; color:#94a3b8;">
            <i data-lucide="cpu" class="lucide-sm" style="font-size:32px; margin-bottom:10px; display:inline-block; color:#cbd5e1;"></i>
            <p style="margin:0 0 6px 0; font-weight:800; font-size:14px; color:#475569;">Trang trại này hiện chưa có thẻ NFC nào.</p>
            <small style="color:#94a3b8;">Ban Quản Trị / Kỹ Thuật Viên sẽ cấp và phân bổ thẻ NFC vào kho trang trại của bạn.</small>
          </td>
        </tr>`;
    }

    return tags.map((t, idx) => {
      const isAssigned = t.status === 'assigned';
      const statusPill = isAssigned
        ? `<span style="background:#e0f2fe; color:#0369a1; border:1px solid #bae6fd; font-size:11.5px; font-weight:800; padding:4px 10px; border-radius:12px; display:inline-flex; align-items:center; gap:5px;"><i data-lucide="link" class="lucide-sm"></i> Đã gán cây</span>`
        : `<span style="background:#dcfce7; color:#15803d; border:1px solid #86efac; font-size:11.5px; font-weight:800; padding:4px 10px; border-radius:12px; display:inline-flex; align-items:center; gap:5px;"><i data-lucide="check" class="lucide-sm"></i> Sẵn sàng gán</span>`;

      let plantInfo = `<span style="color:#94a3b8; font-style:italic; display:inline-flex; align-items:center; gap:5px;"><i data-lucide="clock" class="lucide-sm"></i> — Sẵn sàng gán —</span>`;
      if (isAssigned && (t.tree_code || t.plant_id)) {
        const treeCodeText = t.tree_code ? `Cây #${t.tree_code}` : `Cây #${t.plant_id}`;
        const plantTypeDesc = t.plant_variety ? `${t.plant_type || 'Cây'} (${t.plant_variety})` : (t.plant_type || 'Cây trồng');
        const hasGps = t.latitude != null && t.longitude != null && !isNaN(Number(t.latitude)) && !isNaN(Number(t.longitude)) && (Number(t.latitude) !== 0 || Number(t.longitude) !== 0);
        const gpsLat = hasGps ? Number(t.latitude).toFixed(6) : null;
        const gpsLng = hasGps ? Number(t.longitude).toFixed(6) : null;
        const locationText = t.location || (t.plant_data && (t.plant_data.tag_position || t.plant_data.location)) || '';

        plantInfo = `
          <div style="display:flex; flex-direction:column; gap:2px;">
            <div>
              <strong style="color:#0f172a; font-size:13px; display:inline-flex; align-items:center; gap:4px;"><i data-lucide="sprout" class="lucide-xs" style="color:#059669;"></i> ${esc(treeCodeText)}</strong>
              <span style="font-size:11.5px; color:#64748b; font-weight:600;">${esc(plantTypeDesc)}</span>
            </div>
            ${hasGps ? `
              <div style="display:inline-flex; align-items:center; gap:4px; font-size:11px; color:#047857; font-weight:700;">
                <i data-lucide="map-pin" class="lucide-sm" style="color:#059669;"></i> ${gpsLat}, ${gpsLng}
                <a href="https://www.google.com/maps?q=${gpsLat},${gpsLng}" target="_blank" rel="noopener noreferrer" title="Mở bản đồ Google Maps" style="color:#2563eb; text-decoration:none; margin-left:3px;">
                  <i data-lucide="external-link" class="lucide-sm"></i> Bản đồ
                </a>
              </div>
            ` : `
              <span style="color:#d97706; font-size:11px;"><i data-lucide="alert-circle" class="lucide-sm"></i> Chưa lấy tọa độ GPS</span>
            `}
            ${locationText ? `
              <div style="color:#64748b; font-size:11px;">
                <i data-lucide="tag" class="lucide-sm"></i> ${esc(locationText)}
              </div>
            ` : ''}
          </div>
        `;
      }

      const timeStr = t.scanned_at ? new Date(t.scanned_at).toLocaleString('vi-VN') : '—';
      return `
        <tr style="border-bottom:1px solid #f1f5f9;">
          <td style="padding:12px 14px; text-align:center; font-weight:800; color:#64748b;">${idx + 1}</td>
          <td style="padding:12px 14px;">
            <div style="display:flex; align-items:center; gap:8px;">
              <code style="font-size:13px; font-weight:800; color:#065f46; background:#ecfdf5; border:1px solid #a7f3d0; padding:4px 10px; border-radius:6px; font-family:monospace;">${esc(t.nfc_uid)}</code>
              <button type="button" onclick="navigator.clipboard.writeText('${esc(t.nfc_uid)}'); if(window.toast) window.toast('Đã copy mã UID: ${esc(t.nfc_uid)}');" title="Sao chép UID" style="border:none; background:transparent; color:#64748b; cursor:pointer; font-size:13px; padding:2px 4px;">
                <i data-lucide="copy" class="lucide-sm"></i>
              </button>
            </div>
          </td>
          <td style="padding:12px 14px; text-align:center;">${statusPill}</td>
          <td style="padding:12px 14px;">${plantInfo}</td>
          <td style="padding:12px 14px; font-size:12.5px; color:#64748b; font-weight:600;">${timeStr}</td>
        </tr>
      `;
    }).join('');
  }

  window.PBPlantsProfile = {
    getUserAudioContext,
    playUserSuccessDing,
    playUserDuplicateBeep,
    buildNfcInventoryRowsHtml,
  };
})();
