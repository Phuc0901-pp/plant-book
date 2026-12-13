(function (root) {
  function defaultEsc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function applyCreateModeUi(mode, updatePreviewFn) {
    var setDisp = function (id, v) { var el = document.getElementById(id); if (el) el.style.display = v; };
    var styleLbl = function (id, active) {
      var el = document.getElementById(id);
      if (!el) return;
      el.style.background = active ? '#ecfdf5' : '#ffffff';
      el.style.borderColor = active ? '#34d399' : '#cbd5e1';
      el.style.color = active ? '#065f46' : '#334155';
    };
    var isRange = mode === 'range';
    setDisp('user-wrap-single-code', isRange ? 'none' : 'grid');
    setDisp('user-wrap-range-code', isRange ? 'block' : 'none');
    setDisp('user-single-agronomy-card', isRange ? 'none' : 'block');
    setDisp('user-single-gps-card', isRange ? 'none' : 'block');
    setDisp('user-plant-matrix-card', isRange ? 'block' : 'none');
    styleLbl('user-label-mode-single', !isRange);
    styleLbl('user-label-mode-range', isRange);
    if (isRange && typeof updatePreviewFn === 'function') updatePreviewFn();
    else {
      var btnText = document.getElementById('user-plant-save-btn-text');
      if (btnText) btnText.textContent = 'Lưu Cây Trồng';
    }
    if (root.lucide) { try { root.lucide.createIcons(); } catch (_) {} }
  }

  function readMatrixDefaults(getBatchDiseases, getSingleDiseases) {
    var val = function (id) { return document.getElementById(id) ? document.getElementById(id).value : ''; };
    var defaultLat = val('user-plant-lat'), defaultLng = val('user-plant-lng');
    var batchD = typeof getBatchDiseases === 'function' ? getBatchDiseases() : [];
    var defaultD = (batchD && batchD.length) ? batchD : (typeof getSingleDiseases === 'function' ? getSingleDiseases() : []);
    return {
      latitude: defaultLat && !isNaN(parseFloat(defaultLat)) ? parseFloat(defaultLat) : null,
      longitude: defaultLng && !isNaN(parseFloat(defaultLng)) ? parseFloat(defaultLng) : null,
      plantingDate: val('user-batch-planting-date') || val('user-plant-planting-date') || '',
      plantAge: String(val('user-batch-plant-age') || val('user-plant-age') || '').trim(),
      healthStatus: val('user-batch-health') || val('user-plant-health') || 'Tốt',
      initialYield: String(val('user-batch-initial-yield') || val('user-plant-initial-yield') || '').trim(),
      pastDiseases: Array.isArray(defaultD) ? defaultD : [],
      growthStage: val('user-matrix-bulk-growth-stage') || 'Xuống giống / Cây con'
    };
  }

  function resetCreateModalDom(farms, activeFarmId, activeFarm, escFn) {
    var esc = typeof escFn === 'function' ? escFn : defaultEsc;
    var farmSelect = document.getElementById('user-plant-farm-id');
    if (farmSelect) {
      if (!farms.length) {
        alert('Bạn cần khởi tạo ít nhất 1 Trang trại trước khi thêm cây trồng!');
        return false;
      }
      farmSelect.innerHTML = farms.map(function (f) { return '<option value="' + f.id + '">' + esc(f.name) + '</option>'; }).join('');
      if (activeFarmId) farmSelect.value = activeFarmId;
    }
    ['user-plant-tree-code', 'user-plant-nfc-uid', 'user-plant-type', 'user-plant-variety', 'user-plant-planting-date', 'user-plant-age', 'user-plant-plot', 'user-plant-row', 'user-plant-location', 'user-plant-lat', 'user-plant-lng', 'user-plant-range-prefix', 'user-plant-range-start', 'user-plant-range-end', 'user-matrix-bulk-plot', 'user-plant-initial-yield', 'user-plant-custom-past-disease', 'user-batch-planting-date', 'user-batch-plant-age', 'user-batch-initial-yield', 'user-batch-custom-past-disease'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.value = (id === 'user-plant-row') ? '1' : '';
    });
    var setVal = function (id, v) { var el = document.getElementById(id); if (el) el.value = v; };
    setVal('user-plant-health', 'Tốt');
    setVal('user-batch-health', 'Tốt');
    setVal('user-plant-is-public', 'true');
    setVal('user-matrix-bulk-photo-file', '');
    var bulkPhotoLbl = document.getElementById('user-matrix-bulk-photo-name');
    if (bulkPhotoLbl) bulkPhotoLbl.textContent = '';
    var matrixCard = document.getElementById('user-plant-matrix-card');
    if (matrixCard) matrixCard.style.display = 'none';
    var matrixTbody = document.getElementById('user-plant-matrix-tbody');
    if (matrixTbody) matrixTbody.innerHTML = '';
    var matrixBadge = document.getElementById('user-matrix-count-badge');
    if (matrixBadge) matrixBadge.textContent = '0 cây trong ma trận';
    var radioSingle = document.querySelector('input[name="user-plant-mode"][value="single"]');
    if (radioSingle) radioSingle.checked = true;
    if (activeFarm && activeFarm.latitude && activeFarm.longitude) {
      var latEl = document.getElementById('user-plant-lat'), lngEl = document.getElementById('user-plant-lng');
      if (latEl && !latEl.value) latEl.value = Number(activeFarm.latitude).toFixed(6);
      if (lngEl && !lngEl.value) lngEl.value = Number(activeFarm.longitude).toFixed(6);
    }
    return true;
  }

  function getSinglePlantGps(toastFn) {
    var notify = typeof toastFn === 'function' ? toastFn : root.toast;
    if (!root.navigator || !root.navigator.geolocation) {
      if (typeof notify === 'function') notify('Trình duyệt không hỗ trợ định vị GPS!', 'error');
      return;
    }
    if (typeof notify === 'function') notify('📡 Đang định vị vệ tinh GPS thiết bị...');
    root.navigator.geolocation.getCurrentPosition(
      function (pos) {
        var lat = pos.coords.latitude.toFixed(6), lng = pos.coords.longitude.toFixed(6);
        var latEl = document.getElementById('user-plant-lat'), lngEl = document.getElementById('user-plant-lng');
        if (latEl) latEl.value = lat;
        if (lngEl) lngEl.value = lng;
        if (typeof notify === 'function') notify('📍 Đã lấy GPS: ' + lat + ', ' + lng + ' (±' + Math.round(pos.coords.accuracy || 0) + 'm)', 'success');
      },
      function (err) {
        if (typeof notify === 'function') notify('Không thể lấy tọa độ GPS: ' + err.message, 'error');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }

  function readBaseCreatePayload(farmId, plantType, getPastDiseasesFn) {
    var val = function (id) { return document.getElementById(id) ? document.getElementById(id).value : ''; };
    var latVal = val('user-plant-lat'), lngVal = val('user-plant-lng');
    return {
      farm_id: parseInt(farmId, 10), plant_type: plantType, plant_variety: String(val('user-plant-variety') || '').trim(),
      planting_date: val('user-plant-planting-date') || null, plant_age: String(val('user-plant-age') || '').trim(),
      health_status: val('user-plant-health') || 'Tốt', initial_yield: String(val('user-plant-initial-yield') || '').trim(),
      past_diseases: typeof getPastDiseasesFn === 'function' ? getPastDiseasesFn() : [],
      is_public: val('user-plant-is-public') === 'true',
      latitude: latVal && !isNaN(parseFloat(latVal)) ? parseFloat(latVal) : null,
      longitude: lngVal && !isNaN(parseFloat(lngVal)) ? parseFloat(lngVal) : null
    };
  }

  function buildRangeOrSinglePayload(mode, base, matrix, normalizeFn) {
    var val = function (id) { return document.getElementById(id) ? document.getElementById(id).value : ''; };
    var plotVal = normalizeFn(val('user-plant-plot')), rowVal = parseInt(val('user-plant-row'), 10) || 1;
    var compositeLoc = plotVal ? (plotVal + ' - Hàng ' + rowVal) : val('user-plant-location');
    if (mode === 'range') {
      if (matrix && matrix.length > 0 && root.PBPlantsMatrix) return root.PBPlantsMatrix.buildBatchMatrixPayload(base, matrix, normalizeFn);
      var prefix = String(val('user-plant-range-prefix') || '').trim();
      var start = parseInt(val('user-plant-range-start'), 10), end = parseInt(val('user-plant-range-end'), 10);
      var padEl = document.getElementById('user-plant-range-pad-zeros');
      if (isNaN(start) || isNaN(end) || start > end) throw new Error('Dải số thứ tự không hợp lệ (số bắt đầu phải <= số kết thúc)!');
      return Object.assign({}, base, {
        location: compositeLoc, plot_code: plotVal || undefined, row_number: rowVal || undefined,
        start_num: start, end_num: end, prefix: prefix, pad_zeros: Boolean(padEl && padEl.checked),
        data: { initial_yield: base.initial_yield, past_diseases: base.past_diseases }
      });
    }
    return Object.assign({}, base, {
      location: compositeLoc, plot_code: plotVal || undefined, row_number: rowVal || undefined,
      tree_code: String(val('user-plant-tree-code') || '').trim() || undefined,
      nfc_uid: String(val('user-plant-nfc-uid') || '').trim().toUpperCase() || undefined,
      data: { initial_yield: base.initial_yield, past_diseases: base.past_diseases }
    });
  }

  function uploadGrowthPhoto(plantId, file, stage) {
    var token = localStorage.getItem('token') || localStorage.getItem('pb_token');
    var formData = new FormData();
    formData.append('files', file);
    formData.append('growth_stage', stage || 'Xuống giống / Cây con');
    return fetch('/api/plants/' + plantId + '/growth-photo', {
      method: 'POST', headers: token ? { Authorization: 'Bearer ' + token } : {}, body: formData
    });
  }

  root.PBPlantsCreateFlow = {
    applyCreateModeUi: applyCreateModeUi, readMatrixDefaults: readMatrixDefaults,
    resetCreateModalDom: resetCreateModalDom, getSinglePlantGps: getSinglePlantGps,
    readBaseCreatePayload: readBaseCreatePayload, buildRangeOrSinglePayload: buildRangeOrSinglePayload,
    uploadGrowthPhoto: uploadGrowthPhoto
  };
})(typeof window !== 'undefined' ? window : globalThis);
