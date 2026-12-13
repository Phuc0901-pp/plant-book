(function (root) {
  function toggleCreateModeUi(mode) {
    var singleWrap = document.getElementById('wrap-single-tree-code');
    var rangeWrap = document.getElementById('wrap-range-tree-code');
    var rangeTypeWrap = document.getElementById('wrap-range-type-select');
    var labelSingle = document.getElementById('label-mode-single');
    var labelRange = document.getElementById('label-mode-range');
    var saveText = document.getElementById('plant-save-text');

    if (mode === 'range') {
      if (singleWrap) singleWrap.style.display = 'none';
      if (rangeWrap) rangeWrap.style.display = 'block';
      if (rangeTypeWrap) {
        rangeTypeWrap.style.display = 'flex';
        var typeSelect = document.getElementById('f-plant-type');
        var rangeTypeSelect = document.getElementById('f-plant-type-range');
        if (typeSelect && rangeTypeSelect) { rangeTypeSelect.innerHTML = typeSelect.innerHTML; rangeTypeSelect.value = typeSelect.value; }
      }
      if (labelSingle) { labelSingle.style.background = '#ffffff'; labelSingle.style.borderColor = '#cbd5e1'; labelSingle.style.color = '#334155'; }
      if (labelRange) { labelRange.style.background = '#ecfdf5'; labelRange.style.borderColor = '#34d399'; labelRange.style.color = '#065f46'; }
    } else {
      if (singleWrap) singleWrap.style.display = 'flex';
      if (rangeWrap) rangeWrap.style.display = 'none';
      if (rangeTypeWrap) rangeTypeWrap.style.display = 'none';
      if (labelSingle) { labelSingle.style.background = '#ecfdf5'; labelSingle.style.borderColor = '#34d399'; labelSingle.style.color = '#065f46'; }
      if (labelRange) { labelRange.style.background = '#ffffff'; labelRange.style.borderColor = '#cbd5e1'; labelRange.style.color = '#334155'; }
      if (saveText) saveText.innerHTML = '<i data-lucide="save" class="lucide-sm"></i> Lưu cây';
    }
    if (root.lucide) root.lucide.createIcons();
  }

  function updateHealthPillDom(healthPill, status) {
    if (!healthPill) return;
    var hs = status || 'Tốt', bg = '#ecfdf5', col = '#047857', dot = '<i data-lucide="check-circle-2" class="lucide-sm"></i>';
    if (hs === 'Cần chú ý') { bg = '#fffbeb'; col = '#b45309'; dot = '<i data-lucide="alert-triangle" class="lucide-sm"></i>'; }
    else if (hs === 'Bệnh') { bg = '#fef2f2'; col = '#b91c1c'; dot = '<i data-lucide="shield-alert" class="lucide-sm"></i>'; }
    else if (hs === 'Bình thường') { bg = '#f1f5f9'; col = '#475569'; dot = '<i data-lucide="circle-dot" class="lucide-sm"></i>'; }
    healthPill.style.background = bg; healthPill.style.color = col;
    healthPill.innerHTML = dot + ' ' + hs;
    healthPill.style.display = 'inline-flex'; healthPill.style.alignItems = 'center'; healthPill.style.gap = '4px';
    if (root.lucide) root.lucide.createIcons();
  }

  function populatePlantFormDom(plant) {
    var setVal = function (id, val) { var el = document.getElementById(id); if (el) el.value = val; };
    setVal('f-tree-code', plant.tree_code || ''); setVal('f-plant-type', plant.plant_type || '');
    setVal('f-plant-variety', plant.plant_variety || ''); setVal('f-plant-age', plant.plant_age || '');
    setVal('f-health-status', plant.health_status || 'Tốt'); setVal('f-location', plant.location || '');
    setVal('f-schema-id', plant.schema_id || ''); setVal('f-is-public', plant.is_public ? 'true' : 'false');
    setVal('f-farm-id', plant.farm_id || '');
    setVal('f-latitude', plant.latitude != null ? plant.latitude : '');
    setVal('f-longitude', plant.longitude != null ? plant.longitude : '');
    var codeBadge = document.getElementById('plant-modal-code-badge');
    if (codeBadge) { codeBadge.textContent = '#' + (plant.tree_code || plant.id); codeBadge.style.display = 'inline-block'; }
    updateHealthPillDom(document.getElementById('plant-modal-health-pill'), plant.health_status);
    var subVariety = document.getElementById('plant-modal-sub-variety');
    if (subVariety) {
      subVariety.textContent = (plant.plant_type || 'Cây trồng') + (plant.plant_variety ? (' · Giống: ' + plant.plant_variety) : '') + (plant.location ? (' · Vị trí: ' + plant.location) : '');
    }
  }

  function resetPlantFormDom() {
    ['f-tree-code', 'f-plant-type', 'f-plant-variety', 'f-plant-age', 'f-location', 'f-farm-id', 'f-latitude', 'f-longitude', 'f-range-prefix', 'f-range-start', 'f-range-end'].forEach(function (id) {
      var el = document.getElementById(id); if (el) el.value = '';
    });
    var setVal = function (id, v) { var el = document.getElementById(id); if (el) el.value = v; };
    setVal('f-health-status', 'Tốt'); setVal('f-schema-id', ''); setVal('f-is-public', 'true');
    var extraCont = document.getElementById('extra-fields-container');
    if (extraCont) extraCont.innerHTML = '<div class="empty-state" style="padding:40px 20px;text-align:center;background:#f8fafc;border-radius:12px;border:1.5px dashed #cbd5e1;"><i data-lucide="shapes" class="lucide-sm" style="font-size:36px;color:#94a3b8;margin-bottom:10px;display:inline-block;"></i><p style="font-size:13px;font-weight:700;color:#475569;margin:0 0 4px 0;">Không có trường thuộc tính đặc thù nào.</p><small style="color:#94a3b8;">Cấu hình schema tại Cài đặt > Quản lý Schema để thêm thuộc tính chuyên sâu cho giống cây này.</small></div>';
    var mediaCont = document.getElementById('plant-media-container');
    if (mediaCont) mediaCont.innerHTML = '<div class="empty-state" style="padding:40px 20px;text-align:center;background:#ffffff;border-radius:14px;border:1.5px dashed #cbd5e1;"><i data-lucide="images" class="lucide-sm" style="font-size:36px;color:#94a3b8;margin-bottom:10px;display:inline-block;"></i><p style="font-size:13.5px;font-weight:700;color:#475569;margin:0 0 4px 0;">Vui lòng lưu thông tin cây trước khi tải ảnh/video.</p><small style="color:#94a3b8;">Hệ thống tự động liên kết tệp phương tiện với cây trồng sau khi khởi tạo ID.</small></div>';
    var logsCont = document.getElementById('plant-logs-container');
    if (logsCont) logsCont.innerHTML = '<div class="empty-state" style="padding:40px 20px;text-align:center;background:#ffffff;border-radius:14px;border:1.5px dashed #cbd5e1;"><i data-lucide="bookmark" class="lucide-sm" style="font-size:36px;color:#94a3b8;margin-bottom:10px;display:inline-block;"></i><p style="font-size:13.5px;font-weight:700;color:#475569;margin:0 0 4px 0;">Vui lòng lưu thông tin cây trước khi ghi nhật ký canh tác.</p><small style="color:#94a3b8;">Nhật ký chăm sóc sẽ ghi nhận lịch sử bón phân, tưới tiêu, phun thuốc.</small></div>';
    ['plant-media-count-badge', 'plant-logs-count-badge'].forEach(function (id) {
      var b = document.getElementById(id); if (b) { b.textContent = '0'; b.style.display = 'none'; }
    });
  }

  function renderExtraFieldsDom(schemaId, schemasCache, plantData, escFn) {
    var container = document.getElementById('extra-fields-container');
    if (!container) return;
    if (!schemaId) {
      container.innerHTML = '<div class="empty-state" style="padding:24px"><i data-lucide="layers" class="lucide-sm"></i><p>Chọn schema để hiển thị các trường mở rộng</p></div>';
      return;
    }
    var schema = (Array.isArray(schemasCache) ? schemasCache : []).find(function (s) { return s.id == schemaId; });
    var fields = (schema && schema.fields) ? schema.fields : [];
    if (!fields.length) { container.innerHTML = '<p style="font-size:13px;color:var(--gray-400)">Schema này chưa có trường nào.</p>'; return; }
    var data = plantData || {};
    container.innerHTML = fields.map(function (f) {
      var val = escFn(data[f.name] || ''), key = 'ef-' + String(f.name || '').replace(/\s+/g, '-'), type = f.type || 'text', input = '';
      if (type === 'textarea') input = '<textarea id="' + key + '" data-field="' + escFn(f.name) + '">' + val + '</textarea>';
      else if (type === 'select' && Array.isArray(f.options)) {
        input = '<select id="' + key + '" data-field="' + escFn(f.name) + '">' + f.options.map(function (o) {
          return '<option ' + (val === escFn(o) ? 'selected' : '') + '>' + escFn(o) + '</option>';
        }).join('') + '</select>';
      } else input = '<input type="' + escFn(type) + '" id="' + key + '" data-field="' + escFn(f.name) + '" value="' + val + '" placeholder="' + escFn(f.name) + '">';
      return '<div class="field"><label>' + escFn(f.name) + '</label>' + input + '</div>';
    }).join('');
  }

  function collectExtraFieldsData() {
    var data = {};
    document.querySelectorAll('#extra-fields-container [data-field]').forEach(function (el) { data[el.dataset.field] = el.value; });
    return data;
  }

  function syncGpsInputsToLocationDom() {
    var latVal = (document.getElementById('f-latitude') && document.getElementById('f-latitude').value || '').trim();
    var lngVal = (document.getElementById('f-longitude') && document.getElementById('f-longitude').value || '').trim();
    var locEl = document.getElementById('f-location');
    if (locEl && latVal && lngVal && !isNaN(parseFloat(latVal)) && !isNaN(parseFloat(lngVal))) {
      locEl.value = 'GPS: ' + parseFloat(latVal).toFixed(6) + ', ' + parseFloat(lngVal).toFixed(6);
    }
  }

  function syncLocationInputToGpsDom() {
    var locVal = (document.getElementById('f-location') && document.getElementById('f-location').value || '').trim();
    if (!locVal) return;
    var m = locVal.match(/(-?\d+\.\d+)\s*[,;\s]\s*(-?\d+\.\d+)/);
    if (!m) return;
    var lat = parseFloat(m[1]), lng = parseFloat(m[2]);
    if ((lat < -90 || lat > 90) && (lng >= -90 && lng <= 90)) { var tmp = lat; lat = lng; lng = tmp; }
    var latEl = document.getElementById('f-latitude'), lngEl = document.getElementById('f-longitude');
    if (latEl && (!latEl.value || Math.abs(parseFloat(latEl.value) - lat) > 0.000001)) latEl.value = lat;
    if (lngEl && (!lngEl.value || Math.abs(parseFloat(lngEl.value) - lng) > 0.000001)) lngEl.value = lng;
  }

  root.PBAdminPlantsModal = {
    toggleCreateModeUi: toggleCreateModeUi,
    updateHealthPillDom: updateHealthPillDom,
    populatePlantFormDom: populatePlantFormDom,
    resetPlantFormDom: resetPlantFormDom,
    renderExtraFieldsDom: renderExtraFieldsDom,
    collectExtraFieldsData: collectExtraFieldsData,
    syncGpsInputsToLocationDom: syncGpsInputsToLocationDom,
    syncLocationInputToGpsDom: syncLocationInputToGpsDom
  };
})(typeof window !== 'undefined' ? window : globalThis);
