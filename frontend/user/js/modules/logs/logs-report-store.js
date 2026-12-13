(function (root) {
  var LOCAL_KEY = 'plantbook_saved_reports_v1';
  var _cache = [];

  function getLocal() {
    try {
      var parsed = JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) { return []; }
  }

  function setLocal(items) {
    try { localStorage.setItem(LOCAL_KEY, JSON.stringify((items || []).slice(0, 50))); } catch (_) {}
  }

  function getCached() {
    return _cache;
  }

  async function refreshBadge(apiFn) {
    var badge = document.getElementById('report-library-count-badge');
    try {
      var list = await apiFn('/plants/reports');
      if (Array.isArray(list)) {
        _cache = list;
        if (badge) {
          badge.textContent = String(list.length);
          badge.style.display = list.length > 0 ? 'inline-block' : 'none';
          if (badge.classList) badge.classList.add('tabular-nums');
        }
        return list;
      }
    } catch (_) {}
    var localList = getLocal();
    _cache = localList;
    if (badge) {
      badge.textContent = String(localList.length);
      badge.style.display = localList.length > 0 ? 'inline-block' : 'none';
      if (badge.classList) badge.classList.add('tabular-nums');
    }
    return localList;
  }

  async function saveReport(payload, deps) {
    var d = deps || {};
    try {
      var saved = (payload.id && !String(payload.id).startsWith('local_'))
        ? await d.api('/plants/reports/' + payload.id, { method: 'PATCH', body: JSON.stringify({ title: payload.title }) })
        : await d.api('/plants/reports', { method: 'POST', body: JSON.stringify(payload) });
      if (saved && saved.id) {
        if (d.toast) d.toast('Đã lưu báo cáo vào Thư viện ứng dụng!', 'success');
        await refreshBadge(d.api);
        return saved;
      }
    } catch (_) {}
    var localList = getLocal();
    var id = payload.id || ('local_' + Date.now());
    var item = {
      id: id,
      title: payload.title || 'Báo cáo canh tác',
      standard_label: payload.standard_label || '',
      total_logs: payload.total_logs || 0,
      from_date: payload.from_date || null,
      to_date: payload.to_date || null,
      report_html: payload.report_html || '',
      report_meta: payload.report_meta || {},
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
    var next = [item].concat(localList.filter(function (r) { return String(r.id) !== String(id); }));
    setLocal(next);
    _cache = next;
    if (d.toast) d.toast('Đã lưu báo cáo vào Thư viện cục bộ!', 'success');
    await refreshBadge(d.api);
    return item;
  }

  async function renameReport(id, newTitle, deps) {
    var d = deps || {};
    var cleanTitle = String(newTitle || '').trim();
    if (!cleanTitle) return null;
    try {
      if (!String(id).startsWith('local_')) {
        var updated = await d.api('/plants/reports/' + id, { method: 'PATCH', body: JSON.stringify({ title: cleanTitle }) });
        await refreshBadge(d.api);
        if (d.toast) d.toast('Đã đổi tên báo cáo thành công!', 'success');
        return updated;
      }
    } catch (_) {}
    var next = getLocal().map(function (r) {
      return String(r.id) === String(id) ? Object.assign({}, r, { title: cleanTitle, updated_at: new Date().toISOString() }) : r;
    });
    setLocal(next);
    _cache = next;
    if (d.toast) d.toast('Đã đổi tên báo cáo thành công!', 'success');
    return next.find(function (r) { return String(r.id) === String(id); }) || null;
  }

  root.PBLogsReportStore = {
    getLocal: getLocal,
    setLocal: setLocal,
    getCached: getCached,
    refreshBadge: refreshBadge,
    saveReport: saveReport,
    renameReport: renameReport
  };
})(typeof window !== 'undefined' ? window : globalThis);
