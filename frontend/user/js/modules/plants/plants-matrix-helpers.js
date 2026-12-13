(function (root) {
  function defaultEsc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function buildMatrixItems(opts) {
    var cfg = opts || {};
    var padZeros = !!cfg.padZeros;
    var padLen = padZeros ? Math.max(String(cfg.rawStart).length, String(cfg.rawEnd).length) : 0;
    var fmt = function (num) { return padLen > 1 ? String(num).padStart(padLen, '0') : String(num); };
    var items = [];
    var rowCounter = 1;
    for (var i = cfg.start; i <= cfg.end; i++) {
      var rowNum = cfg.bulkPlot ? Math.min(rowCounter, 99) : (rowCounter <= 99 ? rowCounter : 1);
      items.push({
        tree_code: (cfg.prefix || '') + fmt(i),
        plot_code: cfg.bulkPlot || '',
        row_number: rowNum,
        location: cfg.bulkPlot ? (cfg.bulkPlot + ' - Hàng ' + rowNum) : '',
        latitude: cfg.latitude,
        longitude: cfg.longitude,
        planting_date: cfg.plantingDate || null,
        plant_age: cfg.plantAge || '',
        health_status: cfg.healthStatus || 'Tốt',
        initial_yield: cfg.initialYield || '',
        past_diseases: Array.isArray(cfg.pastDiseases) ? cfg.pastDiseases.slice() : [],
        photo_file: null,
        photo_preview: null,
        growth_stage: cfg.growthStage || 'Xuống giống / Cây con'
      });
      rowCounter++;
    }
    return items;
  }

  function renderMatrixTable(matrix, escFn, handlers) {
    var esc = typeof escFn === 'function' ? escFn : defaultEsc;
    var tbody = document.getElementById('user-plant-matrix-tbody');
    var countBadge = document.getElementById('user-matrix-count-badge');
    var card = document.getElementById('user-plant-matrix-card');
    if (countBadge) countBadge.textContent = matrix.length + ' cây trong ma trận';
    if (!tbody) return;
    if (card) card.style.display = 'block';

    var wrap = tbody.closest ? tbody.closest('.matrix-table-wrap') : null;
    if (wrap) wrap.classList.add('pb-table-scroll');
    var tbl = tbody.closest ? tbody.closest('table') : null;
    if (tbl) tbl.classList.add('tabular-nums');

    bindMatrixEvents(tbody, handlers);

    if (!matrix.length) {
      tbody.innerHTML = '<tr><td colspan="13" style="text-align:center; padding:18px; color:#94a3b8;">Chưa có cây nào trong ma trận. Bấm <strong>Tạo Bảng Ma Trận Lô, GPS &amp; Nông Học</strong> hoặc <strong>+ Thêm 1 cây</strong>.</td></tr>';
      return;
    }

    var inpStyle = 'width:100%;padding:4px 6px;border:1px solid #cbd5e1;border-radius:6px;outline:none;box-sizing:border-box;background:#fff;';
    tbody.innerHTML = matrix.map(function (item, idx) {
      var diseasesStr = Array.isArray(item.past_diseases) ? item.past_diseases.join(', ') : (item.past_diseases || '');
      var acceptAttr = 'image\x2f*';
      var photoHtml = item.photo_preview
        ? '<div style="display:flex;align-items:center;justify-content:center;gap:4px;">' +
            '<img src="' + item.photo_preview + '" data-matrix-action="pick-photo" data-matrix-idx="' + idx + '" style="width:28px;height:28px;object-fit:cover;border-radius:6px;border:1.5px solid #059669;cursor:pointer;" title="Đổi ảnh (' + esc(item.growth_stage || 'Cây con') + ')">' +
            '<button type="button" data-matrix-action="remove-photo" data-matrix-idx="' + idx + '" title="Xóa ảnh" style="background:#fee2e2;border:1px solid #fecaca;color:#ef4444;border-radius:4px;width:18px;height:18px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;font-size:11px;font-weight:bold;padding:0;">×</button>' +
            '<input type="file" id="matrix-photo-input-' + idx + '" accept="' + acceptAttr + '" data-matrix-field="photo" data-matrix-idx="' + idx + '" style="display:none;"></div>'
        : '<div style="text-align:center;">' +
            '<button type="button" data-matrix-action="pick-photo" data-matrix-idx="' + idx + '" style="background:#f8fafc;border:1px dashed #cbd5e1;color:#64748b;border-radius:6px;padding:3px 6px;font-size:10.5px;font-weight:600;display:inline-flex;align-items:center;gap:3px;cursor:pointer;white-space:nowrap;"><i data-lucide="camera" class="lucide-xs"></i> <span>Chọn ảnh</span></button>' +
            '<input type="file" id="matrix-photo-input-' + idx + '" accept="' + acceptAttr + '" data-matrix-field="photo" data-matrix-idx="' + idx + '" style="display:none;"></div>';
      var hs = item.health_status || 'Tốt';
      return '<tr style="border-bottom:1px solid #f1f5f9;' + (idx % 2 === 1 ? 'background:#f8fafc;' : '') + '">' +
        '<td class="tabular-nums" style="padding:5px 6px;text-align:center;font-weight:700;color:#64748b;">' + (idx + 1) + '</td>' +
        '<td style="padding:5px 6px;"><input type="text" value="' + esc(item.tree_code) + '" data-matrix-field="tree_code" data-matrix-idx="' + idx + '" style="' + inpStyle + 'min-width:85px;font-weight:700;font-size:11.5px;color:#064e3b;"></td>' +
        '<td style="padding:5px 6px;text-align:center;">' + photoHtml + '</td>' +
        '<td style="padding:5px 6px;"><input type="text" value="' + esc(item.plot_code || '') + '" placeholder="VD: Lô A1" data-matrix-field="plot_code" data-matrix-idx="' + idx + '" style="' + inpStyle + 'min-width:95px;font-weight:600;font-size:11.5px;"></td>' +
        '<td style="padding:5px 6px;"><input type="number" min="1" max="99" step="1" value="' + (item.row_number || 1) + '" data-matrix-field="row_number" data-matrix-idx="' + idx + '" style="' + inpStyle + 'min-width:65px;font-size:11.5px;font-weight:700;"></td>' +
        '<td style="padding:5px 6px;"><input type="number" step="any" value="' + (item.latitude != null ? item.latitude : '') + '" placeholder="Vĩ độ" data-matrix-field="latitude" data-matrix-idx="' + idx + '" style="' + inpStyle + 'min-width:80px;font-size:11px;font-family:monospace;"></td>' +
        '<td style="padding:5px 6px;"><input type="number" step="any" value="' + (item.longitude != null ? item.longitude : '') + '" placeholder="Kinh độ" data-matrix-field="longitude" data-matrix-idx="' + idx + '" style="' + inpStyle + 'min-width:80px;font-size:11px;font-family:monospace;"></td>' +
        '<td style="padding:5px 6px;"><input type="date" value="' + esc(item.planting_date || '') + '" data-matrix-field="planting_date" data-matrix-idx="' + idx + '" style="' + inpStyle + 'min-width:115px;font-size:11px;"></td>' +
        '<td style="padding:5px 6px;"><input type="text" id="matrix-age-' + idx + '" value="' + esc(item.plant_age || '') + '" placeholder="VD: 2 năm" data-matrix-field="plant_age" data-matrix-idx="' + idx + '" style="' + inpStyle + 'min-width:85px;font-size:11.5px;"></td>' +
        '<td style="padding:5px 6px;"><select data-matrix-field="health_status" data-matrix-idx="' + idx + '" style="' + inpStyle + 'min-width:90px;font-size:11.5px;font-weight:700;">' +
          '<option value="Tốt"' + (hs === 'Tốt' ? ' selected' : '') + '>Tốt</option>' +
          '<option value="Bình thường"' + (hs === 'Bình thường' ? ' selected' : '') + '>Bình thường</option>' +
          '<option value="Cần chú ý"' + (hs === 'Cần chú ý' ? ' selected' : '') + '>Cần chú ý</option>' +
          '<option value="Bệnh"' + (hs === 'Bệnh' ? ' selected' : '') + '>Bệnh</option></select></td>' +
        '<td style="padding:5px 6px;"><input type="text" value="' + esc(item.initial_yield || '') + '" placeholder="VD: 80 kg" data-matrix-field="initial_yield" data-matrix-idx="' + idx + '" style="' + inpStyle + 'min-width:85px;font-size:11px;"></td>' +
        '<td style="padding:5px 6px;"><input type="text" value="' + esc(diseasesStr) + '" placeholder="VD: Rệp sáp..." data-matrix-field="past_diseases" data-matrix-idx="' + idx + '" style="' + inpStyle + 'min-width:110px;font-size:11px;"></td>' +
        '<td style="padding:5px 6px;text-align:center;"><button type="button" data-matrix-action="delete" data-matrix-idx="' + idx + '" title="Xóa cây này khỏi ma trận" style="background:#fee2e2;border:1px solid #fecaca;color:#ef4444;border-radius:6px;width:26px;height:26px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;font-size:13px;font-weight:bold;">×</button></td></tr>';
    }).join('');
    if (root.lucide && typeof root.lucide.createIcons === 'function') { try { root.lucide.createIcons(); } catch (_) {} }
  }

  function bindMatrixEvents(tbody, handlers) {
    if (!tbody || (tbody.dataset && tbody.dataset.pbMatrixBound === '1')) return;
    if (tbody.dataset) tbody.dataset.pbMatrixBound = '1';
    var h = handlers || {};
    tbody.addEventListener('click', function (e) {
      var target = e.target && e.target.closest ? e.target.closest('[data-matrix-action]') : null;
      if (!target) return;
      var idx = parseInt(target.getAttribute('data-matrix-idx'), 10);
      var act = target.getAttribute('data-matrix-action');
      if (act === 'pick-photo') {
        var inp = document.getElementById('matrix-photo-input-' + idx);
        if (inp) inp.click();
      } else if (act === 'remove-photo' && h.removePhoto) h.removePhoto(idx);
      else if (act === 'delete' && h.deleteRow) h.deleteRow(idx);
    });
    tbody.addEventListener('change', function (e) {
      var el = e.target && e.target.closest ? e.target.closest('[data-matrix-field]') : null;
      if (!el) return;
      var idx = parseInt(el.getAttribute('data-matrix-idx'), 10);
      var field = el.getAttribute('data-matrix-field');
      if (field === 'photo' && h.onPhoto) h.onPhoto(idx, el);
      else if (field === 'plot_code' && h.updatePlot) h.updatePlot(idx, el.value);
      else if (field === 'row_number' && h.updateRow) h.updateRow(idx, el.value);
      else if (field === 'past_diseases' && h.updatePastDiseases) h.updatePastDiseases(idx, el.value);
      else if (h.updateItem) {
        h.updateItem(idx, field, el.value);
        if (field === 'planting_date' && h.autoCalcAge) h.autoCalcAge(idx);
      }
    });
    tbody.addEventListener('blur', function (e) {
      var el = e.target && e.target.closest ? e.target.closest('[data-matrix-field="plot_code"]') : null;
      if (!el) return;
      var idx = parseInt(el.getAttribute('data-matrix-idx'), 10);
      if (h.updatePlot) h.updatePlot(idx, el.value);
    }, true);
  }

  function buildBatchMatrixPayload(base, matrix, normalizePlotFn) {
    return Object.assign({}, base, {
      items: matrix.map(function (it) {
        var itemPlot = it.plot_code ? normalizePlotFn(it.plot_code) : '';
        var itemRow = it.row_number || null;
        return {
          tree_code: it.tree_code,
          plot_code: itemPlot,
          row_number: itemRow,
          location: it.location || (itemPlot ? (itemPlot + (itemRow ? ' - Hàng ' + itemRow : '')) : ''),
          latitude: it.latitude != null && !isNaN(parseFloat(it.latitude)) ? parseFloat(it.latitude) : base.latitude,
          longitude: it.longitude != null && !isNaN(parseFloat(it.longitude)) ? parseFloat(it.longitude) : base.longitude,
          plant_type: base.plant_type,
          plant_variety: base.plant_variety,
          planting_date: it.planting_date || base.planting_date || null,
          plant_age: (it.plant_age !== undefined && it.plant_age !== '') ? it.plant_age : base.plant_age,
          health_status: it.health_status || base.health_status || 'Tốt',
          initial_yield: (it.initial_yield !== undefined && it.initial_yield !== '') ? it.initial_yield : base.initial_yield,
          past_diseases: (it.past_diseases && it.past_diseases.length) ? it.past_diseases : base.past_diseases
        };
      }),
      data: { initial_yield: base.initial_yield, past_diseases: base.past_diseases }
    });
  }

  root.PBPlantsMatrix = {
    buildMatrixItems: buildMatrixItems,
    renderMatrixTable: renderMatrixTable,
    buildBatchMatrixPayload: buildBatchMatrixPayload
  };
})(typeof window !== 'undefined' ? window : globalThis);
