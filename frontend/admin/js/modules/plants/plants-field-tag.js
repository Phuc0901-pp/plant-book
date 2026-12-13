(function (root) {
  function renderFieldTreeDom(opts) {
    var plants = opts.plants || [];
    var idx = opts.index || 0;
    var esc = opts.esc || (root.PBAdminPlantsTable ? root.PBAdminPlantsTable.defaultEsc : function (v) { return String(v == null ? '' : v); });
    if (!plants.length) {
      var treeDisplay = document.getElementById('field-tag-current-tree-display');
      if (treeDisplay) treeDisplay.innerHTML = '<span style="color:#ef4444;font-size:14px;font-weight:700;">Trang trại chưa có cây nào. Hãy tạo cây trước!</span>';
      return;
    }
    var p = plants[idx];
    if (!p) return;
    var total = plants.length;
    var assignedCount = plants.filter(function (item) { return item.nfc_uid; }).length;
    var progressBadgeEl = document.getElementById('field-tag-progress-badge');
    if (progressBadgeEl) {
      progressBadgeEl.classList.add('tabular-nums');
      progressBadgeEl.innerHTML = 'Cây ' + (idx + 1) + '/' + total + ' &nbsp;·&nbsp; Đã gán: <strong>' + assignedCount + '/' + total + '</strong>';
    }
    var prevBtn = document.getElementById('btn-field-prev-tree');
    var nextBtn = document.getElementById('btn-field-next-tree');
    if (prevBtn) { prevBtn.disabled = idx === 0; prevBtn.style.opacity = idx === 0 ? '0.4' : '1'; prevBtn.style.cursor = idx === 0 ? 'not-allowed' : 'pointer'; }
    if (nextBtn) { nextBtn.disabled = idx >= total - 1; nextBtn.style.opacity = idx >= total - 1 ? '0.4' : '1'; nextBtn.style.cursor = idx >= total - 1 ? 'not-allowed' : 'pointer'; }

    var treeCodeEl = document.getElementById('field-tag-tree-code');
    if (treeCodeEl) { treeCodeEl.classList.add('tabular-nums'); treeCodeEl.textContent = p.tree_code || p.id; }
    var plantTypeEl = document.getElementById('field-tag-plant-type');
    if (plantTypeEl) {
      var typeStr = p.plant_type || 'Cây ăn trái';
      var varietyStr = p.plant_variety ? (' — Giống: ' + p.plant_variety.replace(/\(durian\)|\(mango\)|\(avocado\)/gi, '').trim()) : '';
      plantTypeEl.textContent = typeStr + varietyStr;
    }

    var tableUi = root.PBAdminPlantsTable;
    var currentUidEl = document.getElementById('field-tag-current-uid');
    if (currentUidEl) {
      currentUidEl.innerHTML = p.nfc_uid
        ? (tableUi ? tableUi.renderNfcUidChip(p.nfc_uid, esc) : '<span style="color:#059669;font-weight:800;font-family:ui-monospace,monospace;">' + esc(p.nfc_uid) + '</span>')
        : '<span style="color:#94a3b8;font-style:italic;font-weight:600;">Chưa liên kết thẻ NFC</span>';
      if (tableUi) tableUi.bindCopyControls(currentUidEl);
    }

    var statusPillEl = document.getElementById('field-tag-status-pill');
    if (statusPillEl) {
      if (p.nfc_uid) {
        statusPillEl.innerHTML = '<i data-lucide="check-circle-2" class="lucide-sm"></i> ĐÃ GÁN THẺ';
        statusPillEl.style.background = '#ecfdf5'; statusPillEl.style.color = '#047857'; statusPillEl.style.border = '1px solid #a7f3d0';
      } else {
        statusPillEl.innerHTML = '<i data-lucide="circle-dashed" class="lucide-sm"></i> CHƯA GÁN';
        statusPillEl.style.background = '#f1f5f9'; statusPillEl.style.color = '#64748b'; statusPillEl.style.border = '1px solid #e2e8f0';
      }
      statusPillEl.style.display = 'inline-flex';
      statusPillEl.style.alignItems = 'center';
      statusPillEl.style.gap = '4px';
    }

    var urlPreviewEl = document.getElementById('field-tag-public-url-preview');
    if (urlPreviewEl) {
      if (p.nfc_uid) {
        var urls = typeof opts.buildPlantUrls === 'function' ? opts.buildPlantUrls(p) : { publicUrl: p.public_url || '', gs1CopyUrl: p.public_url || '' };
        var copyTarget = urls.gs1CopyUrl || urls.publicUrl;
        urlPreviewEl.innerHTML = '<div class="u008" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">' +
          '<a href="' + esc(urls.publicUrl) + '" target="_blank" rel="noopener noreferrer" style="color:#4f46e5;text-decoration:none;font-weight:700;font-size:11.5px;display:inline-flex;align-items:center;gap:4px;background:#eef2ff;padding:3px 8px;border-radius:6px;border:1px solid #c7d2fe;"><i data-lucide="external-link" class="lucide-sm"></i> Xem Web Public</a>' +
          (urls.nfcUrl ? '<a href="' + esc(urls.nfcUrl) + '" target="_blank" rel="noopener noreferrer" style="color:#047857;text-decoration:none;font-weight:700;font-size:11.5px;display:inline-flex;align-items:center;gap:4px;background:#ecfdf5;padding:3px 8px;border-radius:6px;border:1px solid #a7f3d0;">GS1</a>' : '') +
          '<button type="button" class="pb-copy-chip-btn" data-copy-text="' + esc(copyTarget) + '" title="Sao chép liên kết công khai / GS1" style="background:#f8fafc;border:1px solid #cbd5e1;color:#475569;padding:3px 8px;border-radius:6px;font-size:11px;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:4px;"><i data-lucide="copy" class="lucide-sm"></i></button>' +
          '</div>';
        if (tableUi) tableUi.bindCopyControls(urlPreviewEl);
      } else {
        urlPreviewEl.innerHTML = '<span style="color:#94a3b8;font-size:11px;">Sẵn sàng gán URL NDEF</span>';
      }
    }

    var nextPlant = plants[idx + 1];
    var nextCodeEl = document.getElementById('field-tag-next-code');
    if (nextCodeEl) nextCodeEl.textContent = nextPlant ? (nextPlant.tree_code || nextPlant.id) : 'Hết vườn';
    if (root.lucide) root.lucide.createIcons();
  }

  function refreshFieldGpsDom(onGpsResult) {
    var latEl = document.getElementById('field-tag-lat');
    var lngEl = document.getElementById('field-tag-lng');
    var accEl = document.getElementById('field-tag-acc');
    if (latEl) { latEl.classList.add('tabular-nums'); latEl.textContent = 'Đang định vị GPS...'; }
    if (lngEl) { lngEl.classList.add('tabular-nums'); lngEl.textContent = 'Đang định vị GPS...'; }
    if (accEl) { accEl.classList.add('tabular-nums'); accEl.textContent = 'Đang tính...'; }

    if (!root.navigator || !root.navigator.geolocation) {
      if (latEl) latEl.textContent = 'Chưa có GPS';
      if (lngEl) lngEl.textContent = 'Chưa có GPS';
      if (accEl) accEl.textContent = 'Không hỗ trợ GPS';
      if (typeof onGpsResult === 'function') onGpsResult({ lat: null, lng: null, accuracy: null });
      if (typeof root.toast === 'function') root.toast('Thiết bị không hỗ trợ GPS thực tế.', 'warning');
      return;
    }

    root.navigator.geolocation.getCurrentPosition(
      function (pos) {
        var lat = pos.coords.latitude;
        var lng = pos.coords.longitude;
        var acc = pos.coords.accuracy;
        if (latEl) latEl.textContent = lat.toFixed(6);
        if (lngEl) lngEl.textContent = lng.toFixed(6);
        if (accEl) accEl.textContent = '±' + Math.round(acc) + ' m';
        if (typeof onGpsResult === 'function') onGpsResult({ lat: lat, lng: lng, accuracy: acc });
      },
      function () {
        if (latEl) latEl.textContent = 'Chưa có GPS';
        if (lngEl) lngEl.textContent = 'Chưa có GPS';
        if (accEl) accEl.textContent = 'Chưa chốt được vệ tinh';
        if (typeof onGpsResult === 'function') onGpsResult({ lat: null, lng: null, accuracy: null });
        if (typeof root.toast === 'function') root.toast('Không lấy được GPS thực tế. Hãy kiểm tra quyền định vị.', 'warning');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }

  root.PBAdminPlantsFieldTag = {
    renderFieldTreeDom: renderFieldTreeDom,
    refreshFieldGpsDom: refreshFieldGpsDom
  };
})(typeof window !== 'undefined' ? window : globalThis);
