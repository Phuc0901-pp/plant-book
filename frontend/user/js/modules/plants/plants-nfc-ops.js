(function (root) {
  function defaultEsc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function syncNfcInventoryStatsDom(res, tags) {
    var list = Array.isArray(tags) ? tags : [];
    var total = (res && res.stats && res.stats.total != null) ? res.stats.total : list.length;
    var assigned = (res && res.stats && res.stats.assigned != null) ? res.stats.assigned : list.filter(function (t) { return t.status === 'assigned'; }).length;
    var unassigned = (res && res.stats && res.stats.unassigned != null) ? res.stats.unassigned : list.filter(function (t) { return t.status !== 'assigned'; }).length;
    var setText = function (id, v) { var el = document.getElementById(id); if (el) el.textContent = v; };
    setText('nfc-inv-total-count', total);
    setText('nfc-inv-assigned-count', assigned);
    setText('nfc-inv-unassigned-count', unassigned);
    setText('farmer-nfc-total', total);
    setText('farmer-nfc-assigned', assigned);
    setText('farmer-nfc-unassigned', unassigned);
  }

  function requestFieldGps(onUpdate) {
    var latEl = document.getElementById('field-tag-lat');
    var lngEl = document.getElementById('field-tag-lng');
    var accEl = document.getElementById('field-tag-acc');
    if (latEl) latEl.textContent = 'Đang định vị GPS...';
    if (lngEl) lngEl.textContent = 'Đang định vị GPS...';
    if (accEl) accEl.textContent = 'Đang tính...';
    if (!root.navigator || !root.navigator.geolocation) {
      if (latEl) latEl.textContent = 'Chưa có GPS';
      if (lngEl) lngEl.textContent = 'Chưa có GPS';
      if (accEl) accEl.textContent = 'Không hỗ trợ GPS';
      if (typeof onUpdate === 'function') onUpdate({ lat: null, lng: null, accuracy: null });
      if (root.toast) root.toast('Thiết bị không hỗ trợ GPS thực tế.', 'warning');
      return;
    }
    root.navigator.geolocation.getCurrentPosition(
      function (pos) {
        var lat = pos.coords.latitude, lng = pos.coords.longitude, acc = pos.coords.accuracy;
        if (typeof onUpdate === 'function') onUpdate({ lat: lat, lng: lng, accuracy: acc });
        if (latEl) latEl.textContent = lat.toFixed(6);
        if (lngEl) lngEl.textContent = lng.toFixed(6);
        if (accEl) accEl.textContent = '±' + Math.round(acc) + ' m';
      },
      function (err) {
        if (root.console && root.console.warn) root.console.warn('Field GPS error:', err);
        if (latEl) latEl.textContent = 'Chưa có GPS';
        if (lngEl) lngEl.textContent = 'Chưa có GPS';
        if (accEl) accEl.textContent = 'Chưa chốt được vệ tinh';
        if (typeof onUpdate === 'function') onUpdate({ lat: null, lng: null, accuracy: null });
        if (root.toast) root.toast('Không lấy được GPS thực tế. Hãy kiểm tra quyền định vị.', 'warning');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }

  function populateReorderModalFarms(farms, activeFarm, farmId, escFn) {
    var esc = typeof escFn === 'function' ? escFn : defaultEsc;
    var farmSelect = document.getElementById('reorder-gps-farm-select');
    if (!farmSelect) return true;
    var list = Array.isArray(farms) ? farms : [];
    if (!list.length) {
      if (root.toast) root.toast('Bạn chưa có trang trại nào.', 'warning');
      return false;
    }
    var targetFarmId = farmId || (activeFarm ? activeFarm.id : list[0].id);
    farmSelect.innerHTML = list.map(function (f) {
      return '<option value="' + f.id + '" ' + (Number(f.id) === Number(targetFarmId) ? 'selected' : '') + '> ' + esc(f.name) + ' (' + (f.plant_count || 0) + ' cây)</option>';
    }).join('');
    return true;
  }

  function readReorderParams() {
    var sel = document.getElementById('reorder-gps-farm-select');
    var modeEl = document.querySelector('input[name="reorder_mode"]:checked');
    var prefixEl = document.getElementById('reorder-gps-prefix');
    var startEl = document.getElementById('reorder-gps-start-num');
    var padEl = document.getElementById('reorder-gps-pad-digits');
    return {
      farmId: sel ? sel.value : null,
      order_mode: modeEl ? modeEl.value : 'north_to_south',
      prefix: prefixEl ? prefixEl.value : '',
      start_number: parseInt(startEl ? startEl.value : '1', 10) || 1,
      pad_digits: parseInt(padEl ? padEl.value : '0', 10) || 0
    };
  }

  function readPhotoFile(file, onDone) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function (e) { if (typeof onDone === 'function') onDone(e.target.result); };
    reader.readAsDataURL(file);
  }

  function applyNearbyButtonState(btn, loading, originalHtml) {
    if (!btn) return '';
    if (loading) {
      var orig = btn.innerHTML;
      btn.innerHTML = '<i data-lucide="loader-2" class="lucide-spin lucide-sm" style="color:#16a34a;"></i> <span>Đang dò GPS...</span>';
      btn.disabled = true;
      return orig;
    }
    btn.innerHTML = originalHtml || '';
    btn.disabled = false;
    return originalHtml;
  }

  function syncRangePillsUi(range, btn) {
    document.querySelectorAll('.range-pill').forEach(function (el) {
      el.classList.remove('active');
      el.style.background = '#f8fafc';
      el.style.color = '#475569';
      el.style.borderColor = '#cbd5e1';
    });
    if (btn) {
      btn.classList.add('active');
      btn.style.background = '#10b981';
      btn.style.color = '#ffffff';
      btn.style.borderColor = '#10b981';
    }
    var statusEl = document.getElementById('range-filter-status');
    if (statusEl) {
      statusEl.style.display = range !== 'all' ? 'inline' : 'none';
      if (range !== 'all') statusEl.textContent = '⚡ Lô: ' + range;
    }
  }

  root.PBPlantsNfcOps = {
    syncNfcInventoryStatsDom: syncNfcInventoryStatsDom,
    requestFieldGps: requestFieldGps,
    populateReorderModalFarms: populateReorderModalFarms,
    readReorderParams: readReorderParams,
    readPhotoFile: readPhotoFile,
    applyNearbyButtonState: applyNearbyButtonState,
    syncRangePillsUi: syncRangePillsUi
  };
})(typeof window !== 'undefined' ? window : globalThis);
