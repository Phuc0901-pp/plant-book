(function (root) {
  function fmt() {
    return root.PBPlantsErpFormatters || {};
  }

  function renderLatestCareBanner(logs, plant, escFn) {
    var banner = document.getElementById('erp-plant-latest-care-banner');
    if (!banner) return;
    var f = fmt();
    var esc = typeof escFn === 'function' ? escFn : f.defaultEsc;
    var sorted = Array.isArray(logs) ? logs.slice().sort(function (a, b) {
      var da = String(a.log_date || a.created_at || '').slice(0, 10);
      var db = String(b.log_date || b.created_at || '').slice(0, 10);
      if (da !== db) return db.localeCompare(da);
      return (Number(b.id) || 0) - (Number(a.id) || 0);
    }) : [];
    var latest = sorted[0] || null;
    if (!latest && !(plant && plant.last_care_type)) {
      banner.style.display = 'none';
      banner.innerHTML = '';
      return;
    }
    var details = latest ? f.parseDetails(latest.details) : {};
    var latestType = (latest && latest.log_type) || (plant && plant.last_care_type) || 'Chăm sóc';
    var latestMat = (latest && (latest._materialName || details.material_name || details.supply_name || details.fertilizer_name || details.pesticide_name || details.work_content)) || (plant && plant.last_care_material) || '';
    var latestOp = (latest && (latest.operator_name || details.performed_by_name || latest.creator_name)) || (plant && plant.last_care_operator) || 'Kỹ thuật viên trang trại';
    var latestRawTime = (latest && (details.performed_at || latest.updated_at || latest.created_at || latest.log_date)) || (plant && (plant.last_care_at || plant.last_care_date));
    var latestTimeFormatted = f.formatRealtimeVi(latestRawTime);

    banner.style.display = 'block';
    banner.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">' +
      '<div style="font-size:12.5px;color:#065f46;font-weight:800;display:inline-flex;align-items:center;gap:6px;">' +
        '<i data-lucide="clock-check" class="lucide-xs" style="color:#059669;"></i>' +
        '<span>Lần chăm sóc gần nhất: <strong>' + esc(latestType) + '</strong>' + (latestMat ? (' (' + esc(latestMat) + ')') : '') + '</span>' +
      '</div>' +
      '<div style="font-size:12px;color:#047857;font-weight:700;">' +
        'Người thực hiện: <strong>' + esc(latestOp) + '</strong> · Lúc: <strong>' + esc(latestTimeFormatted) + '</strong>' +
      '</div>' +
    '</div>';
  }

  function populateSupplyFilter(logs, escFn) {
    var sel = document.getElementById('erp-log-filter-supply');
    if (!sel) return;
    var f = fmt();
    var esc = typeof escFn === 'function' ? escFn : f.defaultEsc;
    var suppliesSet = new Set();
    (logs || []).forEach(function (l) {
      var d = f.parseDetails(l.details);
      var name = l._materialName || d.supply_name || d.material_name || d.fertilizer_name || d.pesticide_name || d.name || '';
      if (name && String(name).trim()) suppliesSet.add(String(name).trim());
    });
    var opts = ['<option value="all">Tất cả vật tư</option>'];
    Array.from(suppliesSet).sort(function (a, b) { return a.localeCompare(b, 'vi'); }).forEach(function (name) {
      opts.push('<option value="' + esc(name) + '">' + esc(name) + '</option>');
    });
    sel.innerHTML = opts.join('');
  }

  function filterLogs(allLogs, renderFn) {
    var f = fmt();
    var all = Array.isArray(allLogs) ? allLogs : (root._currentErpEnrichedLogs || []);
    var typeVal = (document.getElementById('erp-log-filter-type') || {}).value || 'all';
    var fromVal = (document.getElementById('erp-log-filter-from') || {}).value || '';
    var toVal = (document.getElementById('erp-log-filter-to') || {}).value || '';
    var supplyVal = String((document.getElementById('erp-log-filter-supply') || {}).value || 'all').toLowerCase();
    var searchVal = String((document.getElementById('erp-log-filter-search') || {}).value || '').trim().toLowerCase();

    var filtered = all.filter(function (log) {
      if (typeVal !== 'all' && String(log.log_type || '').toLowerCase() !== typeVal.toLowerCase()) return false;
      var rawDate = log.log_date || log.created_at || '';
      var dateIso = rawDate ? String(rawDate).slice(0, 10) : '';
      if (fromVal && dateIso && dateIso < fromVal) return false;
      if (toVal && dateIso && dateIso > toVal) return false;
      var d = f.parseDetails(log.details);
      var mat = String(log._materialName || d.supply_name || d.material_name || d.fertilizer_name || d.pesticide_name || d.name || '').toLowerCase();
      if (supplyVal !== 'all' && mat.indexOf(supplyVal) === -1) return false;
      if (searchVal) {
        var hay = [
          log.log_type, log.note, log.action, log.operator_name, log.creator_name, log.equipment_used,
          mat, d.audit_stage, d.fruit_stage, d.comparison_text, d.reason, d.work_content, d.disease_name, log.batch_code
        ].filter(Boolean).join(' ').toLowerCase();
        if (hay.indexOf(searchVal) === -1) return false;
      }
      return true;
    });

    if (typeof renderFn === 'function') renderFn(filtered);
    return filtered;
  }

  function resetLogFilters(silent, filterFn) {
    var setVal = function (id, val) { var el = document.getElementById(id); if (el) el.value = val; };
    setVal('erp-log-filter-type', 'all');
    setVal('erp-log-filter-from', '');
    setVal('erp-log-filter-to', '');
    setVal('erp-log-filter-supply', 'all');
    setVal('erp-log-filter-search', '');
    if (!silent && typeof filterFn === 'function') filterFn();
  }

  root.PBPlantsErpLogsFilters = {
    renderLatestCareBanner: renderLatestCareBanner,
    populateSupplyFilter: populateSupplyFilter,
    filterLogs: filterLogs,
    resetLogFilters: resetLogFilters
  };
})(typeof window !== 'undefined' ? window : globalThis);
