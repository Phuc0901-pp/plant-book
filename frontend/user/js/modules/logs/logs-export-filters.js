(function (root) {
  function getScopedLogs(logsCache) {
    var farmEl = document.getElementById('modal-export-farm');
    var plantEl = document.getElementById('modal-export-plant');
    var farmId = farmEl ? farmEl.value : 'all';
    var plantId = plantEl ? plantEl.value : 'all';
    var list = Array.isArray(logsCache) ? logsCache.slice() : [];
    if (farmId !== 'all') list = list.filter(function (l) { return String(l.farm_id) === String(farmId); });
    if (plantId !== 'all') list = list.filter(function (l) { return String(l.plant_id) === String(plantId); });
    return list;
  }

  function matchesCat(cats, l) {
    return root.PBLogsHash && typeof root.PBLogsHash.matchesUserLogCategory === 'function'
      ? root.PBLogsHash.matchesUserLogCategory(cats, l)
      : cats.indexOf(l && l.log_type) >= 0;
  }

  function toYmd(v) {
    return root.PBLogsHash && typeof root.PBLogsHash.toLocalYmd === 'function' ? root.PBLogsHash.toLocalYmd(v) : String(v || '').slice(0, 10);
  }

  function updateCategoryCounts(logsCache) {
    var scoped = getScopedLogs(logsCache);
    document.querySelectorAll('[data-export-cat-count]').forEach(function (el) {
      var cat = el.getAttribute('data-export-cat-count');
      if (cat) el.textContent = String(scoped.filter(function (l) { return matchesCat([cat], l); }).length);
    });
  }

  function updateUserExportMatchSummary(logsCache) {
    updateCategoryCounts(logsCache);
    var summaryEl = document.getElementById('modal-export-match-summary');
    if (!summaryEl) return 0;
    var fromEl = document.getElementById('modal-export-date-from');
    var toEl = document.getElementById('modal-export-date-to');
    var fromDate = fromEl ? fromEl.value : '';
    var toDate = toEl ? toEl.value : '';
    var checkedCats = [];
    document.querySelectorAll('input[name="user_export_cat"]:checked').forEach(function (cb) { checkedCats.push(cb.value); });
    if (!checkedCats.length) {
      summaryEl.textContent = 'Vui lòng chọn ít nhất 1 hạng mục canh tác để xuất báo cáo.';
      summaryEl.style.background = '#fef2f2';
      summaryEl.style.borderColor = '#fecaca';
      summaryEl.style.color = '#991b1b';
      return 0;
    }
    var list = getScopedLogs(logsCache);
    if (fromDate) list = list.filter(function (l) { var d = toYmd(l.log_date || l.created_at); return d && d >= fromDate; });
    if (toDate) list = list.filter(function (l) { var d = toYmd(l.log_date || l.created_at); return d && d <= toDate; });
    list = list.filter(function (l) { return matchesCat(checkedCats, l); });
    summaryEl.style.background = '#ecfdf5';
    summaryEl.style.borderColor = '#a7f3d0';
    summaryEl.style.color = '#065f46';
    summaryEl.textContent = 'Đã chọn ' + checkedCats.length + ' hạng mục · Tìm thấy ' + list.length + ' bản ghi nhật ký phù hợp chuẩn VietGAP / GlobalG.A.P.';
    return list.length;
  }

  function renderCategoryGrid(logsCache, escFn) {
    var esc = escFn || function (v) { return String(v == null ? '' : v); };
    var grid = document.getElementById('modal-export-categories-grid');
    if (!grid) return;
    var cats = ['Kiểm toán quả', 'Phun thuốc', 'Bón phân', 'Tưới nước', 'Nhân công', 'Bệnh cây', 'Thu hoạch'];
    var logs = getScopedLogs(logsCache);
    grid.innerHTML = cats.map(function (cat) {
      var label = cat === 'Nhân công' ? 'Thuê nhân công' : cat;
      var cnt = logs.filter(function (l) { return matchesCat([cat], l); }).length;
      return '<label style="display:flex; align-items:center; justify-content:space-between; gap:6px; background:#f8fafc; border:1px solid #e2e8f0; padding:7px 10px; border-radius:8px; font-size:12.5px; font-weight:600; color:#334155; cursor:pointer;">' +
        '<span style="display:inline-flex; align-items:center; gap:6px;"><input type="checkbox" name="user_export_cat" value="' + esc(cat) + '" checked style="accent-color:#059669; cursor:pointer;"><span>' + esc(label) + '</span></span>' +
        '<span class="tabular-nums" data-export-cat-count="' + esc(cat) + '" style="font-size:11px; font-weight:800; color:#047857; background:#ecfdf5; border:1px solid #a7f3d0; padding:1px 6px; border-radius:999px;">' + cnt + '</span></label>';
    }).join('');
    if (!grid.dataset || grid.dataset.pbExportGridBound !== '1') {
      if (grid.dataset) grid.dataset.pbExportGridBound = '1';
      grid.addEventListener('change', function (e) {
        if (e.target && e.target.name === 'user_export_cat' && typeof root.updateUserExportMatchSummary === 'function') {
          root.updateUserExportMatchSummary();
        }
      });
    }
  }

  root.PBLogsExportFilters = {
    getScopedLogsForExportModal: getScopedLogs,
    updateUserExportMatchSummary: updateUserExportMatchSummary,
    renderCategoryGrid: renderCategoryGrid,
    toYmd: toYmd
  };
})(typeof window !== 'undefined' ? window : globalThis);
