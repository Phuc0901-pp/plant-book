(function (root) {
  function defaultEsc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function dedupeById(items) {
    if (!Array.isArray(items)) return [];
    var seen = new Map();
    items.forEach(function (item, idx) {
      if (!item || typeof item !== 'object') return;
      var key = item.id != null ? String(item.id) : 'idx_' + idx;
      if (!seen.has(key)) seen.set(key, item);
    });
    return Array.from(seen.values());
  }

  function populateFarmFilter(selectEl, farms, escFn) {
    if (!selectEl) return;
    var esc = typeof escFn === 'function' ? escFn : defaultEsc;
    var list = dedupeById(farms);
    selectEl.innerHTML = '<option value="">Tất cả trang trại</option>' +
      list.map(function (f) { return '<option value="' + esc(f.id) + '">' + esc(f.name) + '</option>'; }).join('');
  }

  function readDeviceGps(latId, lngId, toastFn) {
    var latEl = document.getElementById(latId);
    var lngEl = document.getElementById(lngId);
    if (latEl) latEl.value = 'Đang lấy GPS...';
    if (lngEl) lngEl.value = 'Đang lấy GPS...';
    if (!root.navigator || !root.navigator.geolocation) {
      if (latEl) latEl.value = '';
      if (lngEl) lngEl.value = '';
      if (typeof toastFn === 'function') toastFn('Trình duyệt không hỗ trợ GPS. Vui lòng nhập tọa độ thực tế.', 'warning');
      return;
    }
    root.navigator.geolocation.getCurrentPosition(
      function (pos) {
        var lat = pos.coords.latitude.toFixed(6);
        var lng = pos.coords.longitude.toFixed(6);
        if (latEl) latEl.value = lat;
        if (lngEl) lngEl.value = lng;
      },
      function (err) {
        if (root.console && root.console.warn) root.console.warn('Geolocation error:', err);
        if (latEl) latEl.value = '';
        if (lngEl) lngEl.value = '';
        if (typeof toastFn === 'function') toastFn('Không lấy được GPS thực tế. Vui lòng bật định vị hoặc nhập thủ công.', 'warning');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }

  function syncFarmDetailBadges(farm, animateFn) {
    if (!farm) return;
    var nameEl = document.getElementById('active-farm-name');
    var countEl = document.getElementById('active-farm-plant-count');
    var areaEl = document.getElementById('active-farm-area');
    if (nameEl) nameEl.textContent = farm.name || '';
    if (countEl && typeof animateFn === 'function') animateFn(countEl, 0, farm.plant_count || farm.total_plants || 0, 1000);
    if (areaEl && typeof animateFn === 'function') animateFn(areaEl, 0, farm.area ? parseFloat(farm.area) : 0, 1000, 1);

    var vietgapBadge = document.getElementById('active-farm-vietgap-badge');
    var vietgapNum = document.getElementById('active-farm-vietgap-number');
    if (vietgapBadge && vietgapNum) {
      if (farm.vietgap_cert_number) {
        vietgapNum.textContent = farm.vietgap_cert_number;
        vietgapBadge.style.display = 'inline-flex';
        vietgapBadge.title = farm.vietgap_cert_org ? ('Tổ chức cấp: ' + farm.vietgap_cert_org) : ('Chứng nhận: ' + farm.vietgap_cert_number);
      } else {
        vietgapBadge.style.display = 'none';
      }
    }

    var pucBadge = document.getElementById('active-farm-puc-badge');
    var pucNum = document.getElementById('active-farm-puc-number');
    if (pucBadge && pucNum) {
      if (farm.puc_code) {
        pucNum.textContent = farm.puc_code;
        pucBadge.style.display = 'inline-flex';
      } else {
        pucBadge.style.display = 'none';
      }
    }
  }

  function populateEditFarmForm(farm, sanitizeCoordsFn) {
    if (!farm) return;
    var setVal = function (id, val) {
      var el = document.getElementById(id);
      if (el) el.value = val;
    };
    setVal('edit-farm-id', farm.id);
    setVal('edit-farm-name', farm.name || '');
    setVal('edit-farm-area', farm.area || '');
    setVal('edit-farm-total-plants', farm.plant_count || farm.total_plants || 0);
    setVal('edit-farm-vietgap-cert', farm.vietgap_cert_number || '');
    setVal('edit-farm-vietgap-org', farm.vietgap_cert_org || '');
    setVal('edit-farm-puc', farm.puc_code || '');
    setVal('edit-farm-desc', farm.description || '');
    var lat = '', lng = '';
    var validCoords = typeof sanitizeCoordsFn === 'function' ? sanitizeCoordsFn(farm.polygon_coordinates) : null;
    if (validCoords && validCoords.length > 0) {
      lng = validCoords[0][0];
      lat = validCoords[0][1];
    }
    setVal('edit-farm-lat', lat);
    setVal('edit-farm-lng', lng);
  }

  function collectEditFarmPayload() {
    var val = function (id) { return document.getElementById(id) ? document.getElementById(id).value : ''; };
    var trimOrNull = function (id) { var v = String(val(id) || '').trim(); return v || null; };
    return {
      farmId: val('edit-farm-id'),
      name: String(val('edit-farm-name') || '').trim(),
      area: val('edit-farm-area'),
      total_plants: val('edit-farm-total-plants'),
      latitude: val('edit-farm-lat'),
      longitude: val('edit-farm-lng'),
      description: val('edit-farm-desc'),
      vietgap_cert_number: trimOrNull('edit-farm-vietgap-cert'),
      vietgap_cert_org: trimOrNull('edit-farm-vietgap-org'),
      puc_code: trimOrNull('edit-farm-puc')
    };
  }

  function applyFarmSubtabUi(tab) {
    var ids = {
      map: { btn: 'farm-subtab-btn-map', pane: 'farm-subtab-pane-map', color: '#059669' },
      iot: { btn: 'farm-subtab-btn-iot', pane: 'farm-subtab-pane-iot', color: '#0284c7' },
      weather: { btn: 'farm-subtab-btn-weather', pane: 'farm-subtab-pane-weather', color: '#0ea5e9' }
    };
    Object.keys(ids).forEach(function (k) {
      var btn = document.getElementById(ids[k].btn);
      var pane = document.getElementById(ids[k].pane);
      if (btn) {
        btn.style.color = '#64748b';
        btn.style.borderBottomColor = 'transparent';
        btn.style.fontWeight = '700';
        btn.classList.remove('active');
      }
      if (pane) pane.style.display = 'none';
    });
    var active = ids[tab] || ids.iot;
    var activeBtn = document.getElementById(active.btn);
    var activePane = document.getElementById(active.pane);
    if (activeBtn) {
      activeBtn.style.color = active.color;
      activeBtn.style.borderBottomColor = active.color;
      activeBtn.style.fontWeight = '800';
      activeBtn.classList.add('active');
    }
    if (activePane) activePane.style.display = 'block';
  }

  root.PBPlantsFarm = {
    dedupeById: dedupeById,
    populateFarmFilter: populateFarmFilter,
    readDeviceGps: readDeviceGps,
    syncFarmDetailBadges: syncFarmDetailBadges,
    populateEditFarmForm: populateEditFarmForm,
    collectEditFarmPayload: collectEditFarmPayload,
    applyFarmSubtabUi: applyFarmSubtabUi
  };
})(typeof window !== 'undefined' ? window : globalThis);
