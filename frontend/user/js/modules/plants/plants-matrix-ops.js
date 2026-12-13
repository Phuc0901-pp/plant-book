(function (root) {
  function onSinglePhoto(input, setFile) {
    if (!input || !input.files || !input.files[0]) return;
    var file = input.files[0];
    if (typeof setFile === 'function') setFile(file);
    var preview = document.getElementById('user-single-photo-preview');
    var placeholder = document.getElementById('user-single-photo-placeholder');
    var removeBtn = document.getElementById('user-single-photo-remove-btn');
    var reader = new FileReader();
    reader.onload = function (e) {
      if (preview) { preview.src = e.target.result; preview.style.display = 'block'; }
      if (placeholder) placeholder.style.display = 'none';
      if (removeBtn) removeBtn.style.display = 'inline-flex';
      if (root.refreshIcons) root.refreshIcons();
    };
    reader.readAsDataURL(file);
  }

  function removeSinglePhoto(setFile) {
    if (typeof setFile === 'function') setFile(null);
    var fileInput = document.getElementById('user-single-photo-file');
    if (fileInput) fileInput.value = '';
    var preview = document.getElementById('user-single-photo-preview');
    var placeholder = document.getElementById('user-single-photo-placeholder');
    var removeBtn = document.getElementById('user-single-photo-remove-btn');
    if (preview) { preview.src = ''; preview.style.display = 'none'; }
    if (placeholder) placeholder.style.display = 'block';
    if (removeBtn) removeBtn.style.display = 'none';
    if (root.refreshIcons) root.refreshIcons();
  }

  function updateMatrixPlotItem(matrix, idx, value, normalizeFn, renderFn) {
    if (!matrix[idx]) return;
    var raw = String(value || '').trim();
    var normPlot = raw ? normalizeFn(raw) : '';
    matrix[idx].plot_code = normPlot;
    if (normPlot) {
      var usedRows = new Set(matrix.filter(function (it, i) { return i !== idx && it.plot_code === normPlot && it.row_number; }).map(function (it) { return it.row_number; }));
      var targetRow = matrix[idx].row_number || 1;
      if (usedRows.has(targetRow)) {
        for (var r = 1; r <= 99; r++) { if (!usedRows.has(r)) { targetRow = r; break; } }
      }
      matrix[idx].row_number = Math.min(targetRow, 99);
      matrix[idx].location = normPlot + ' - Hàng ' + matrix[idx].row_number;
    } else {
      matrix[idx].location = '';
    }
    if (typeof renderFn === 'function') renderFn();
  }

  function updateMatrixRowNum(matrix, idx, value) {
    if (!matrix[idx]) return;
    var row = parseInt(value, 10);
    if (isNaN(row) || row < 1) row = 1;
    if (row > 99) row = 99;
    var currentPlot = matrix[idx].plot_code;
    if (currentPlot) {
      var dup = matrix.some(function (it, i) { return i !== idx && it.plot_code === currentPlot && it.row_number === row; });
      if (dup && root.toast) root.toast('⚠️ Hàng ' + row + ' đã tồn tại trong ' + currentPlot + '! Vui lòng chọn số hàng không trùng lặp (1-99).', 'warning');
      matrix[idx].location = currentPlot + ' - Hàng ' + row;
    }
    matrix[idx].row_number = row;
  }

  function applyBulkPlot(matrix, normalizeFn, renderFn) {
    var bulkInput = document.getElementById('user-matrix-bulk-plot');
    var val = String(bulkInput && bulkInput.value ? bulkInput.value : '').trim();
    if (!val) {
      if (root.toast) root.toast('Vui lòng nhập tên Lô trồng cần áp dụng (VD: A1 hoặc Lô A1)!', 'warning');
      else alert('Vui lòng nhập tên Lô trồng cần áp dụng (VD: A1 hoặc Lô A1)!');
      return;
    }
    if (!matrix.length) {
      if (root.toast) root.toast('Chưa có cây nào trong ma trận. Vui lòng tạo bảng trước!', 'warning');
      else alert('Chưa có cây nào trong ma trận. Vui lòng tạo bảng trước!');
      return;
    }
    var normPlot = normalizeFn(val);
    if (bulkInput) bulkInput.value = normPlot;
    matrix.forEach(function (item, idx) {
      item.plot_code = normPlot;
      item.row_number = Math.min(idx + 1, 99);
      item.location = normPlot + ' - Hàng ' + item.row_number;
    });
    if (typeof renderFn === 'function') renderFn();
    if (root.toast) root.toast('✅ Đã áp dụng "' + normPlot + '" với số hàng tăng dần (1-' + Math.min(matrix.length, 99) + ') không trùng lặp!', 'success');
  }

  function applyBulkGps(matrix, renderFn) {
    if (!matrix.length) { if (root.toast) root.toast('Chưa có cây nào trong ma trận!', 'warning'); return; }
    if (!root.navigator || !root.navigator.geolocation) { if (root.toast) root.toast('Trình duyệt không hỗ trợ định vị GPS!', 'error'); return; }
    if (root.toast) root.toast('📡 Đang lấy GPS thiết bị...');
    root.navigator.geolocation.getCurrentPosition(
      function (pos) {
        var lat = parseFloat(pos.coords.latitude.toFixed(6)), lng = parseFloat(pos.coords.longitude.toFixed(6));
        matrix.forEach(function (item) { item.latitude = lat; item.longitude = lng; });
        if (typeof renderFn === 'function') renderFn();
        if (root.toast) root.toast('📍 Đã điền GPS (' + lat + ', ' + lng + ') cho ' + matrix.length + ' cây!', 'success');
      },
      function (err) { if (root.toast) root.toast('Không thể lấy tọa độ GPS: ' + err.message, 'error'); },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }

  function applyBulkAgronomy(matrix, diseasesVal, renderFn) {
    if (!matrix || !matrix.length) { if (root.toast) root.toast('Chưa có cây nào trong ma trận để áp dụng!', 'warning'); return; }
    var val = function (id) { return document.getElementById(id) ? document.getElementById(id).value : ''; };
    var dateVal = val('user-batch-planting-date'), ageVal = String(val('user-batch-plant-age') || '').trim();
    var healthVal = val('user-batch-health') || 'Tốt', yieldVal = String(val('user-batch-initial-yield') || '').trim();
    matrix.forEach(function (item) {
      if (dateVal) item.planting_date = dateVal;
      if (ageVal) item.plant_age = ageVal;
      if (healthVal) item.health_status = healthVal;
      if (yieldVal) item.initial_yield = yieldVal;
      if (diseasesVal && diseasesVal.length) item.past_diseases = diseasesVal.slice();
    });
    if (typeof renderFn === 'function') renderFn();
    if (root.toast) root.toast('✅ Đã áp dụng thông số nông học cho tất cả ' + matrix.length + ' cây!', 'success');
  }

  function addCustomRow(matrix, defaults, normalizeFn, renderFn) {
    var nextNum = matrix.length + 1;
    var prefix = String((document.getElementById('user-plant-range-prefix') && document.getElementById('user-plant-range-prefix').value) || '').trim();
    var bulkPlotEl = document.getElementById('user-matrix-bulk-plot') || document.getElementById('user-plant-plot');
    var bulkPlotRaw = String((bulkPlotEl && bulkPlotEl.value) || '').trim();
    var bulkPlot = bulkPlotRaw ? normalizeFn(bulkPlotRaw) : '';
    var nextRow = 1;
    if (bulkPlot) {
      var used = new Set(matrix.filter(function (it) { return it.plot_code === bulkPlot; }).map(function (it) { return it.row_number; }));
      for (var r = 1; r <= 99; r++) { if (!used.has(r)) { nextRow = r; break; } }
    }
    matrix.push({
      tree_code: prefix + nextNum,
      plot_code: bulkPlot || '',
      row_number: Math.min(nextRow, 99),
      location: bulkPlot ? (bulkPlot + ' - Hàng ' + Math.min(nextRow, 99)) : '',
      latitude: defaults.latitude,
      longitude: defaults.longitude,
      planting_date: defaults.plantingDate || null,
      plant_age: defaults.plantAge || '',
      health_status: defaults.healthStatus || 'Tốt',
      initial_yield: defaults.initialYield || '',
      past_diseases: defaults.pastDiseases.slice(),
      photo_file: null,
      photo_preview: null,
      growth_stage: defaults.growthStage
    });
    if (typeof renderFn === 'function') renderFn();
  }

  root.PBPlantsMatrixOps = {
    onSinglePhoto: onSinglePhoto,
    removeSinglePhoto: removeSinglePhoto,
    updateMatrixPlotItem: updateMatrixPlotItem,
    updateMatrixRowNum: updateMatrixRowNum,
    applyBulkPlot: applyBulkPlot,
    applyBulkGps: applyBulkGps,
    applyBulkAgronomy: applyBulkAgronomy,
    addCustomRow: addCustomRow
  };
})(typeof window !== 'undefined' ? window : globalThis);
