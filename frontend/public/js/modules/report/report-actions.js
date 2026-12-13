(function (root) {
  var _savedPublicReportId = null;

  function copyReportLink() {
    var btn = document.getElementById('btn-copy-link');
    if (!btn) return;
    navigator.clipboard.writeText(window.location.href).then(function () {
      var originalContent = btn.innerHTML;
      btn.innerHTML = '<i data-lucide="check" class="lucide-sm"></i> Đã sao chép!';
      btn.style.borderColor = 'var(--green-primary)';
      btn.style.color = 'var(--green-primary)';
      setTimeout(function () {
        btn.innerHTML = originalContent;
        btn.style.borderColor = 'var(--border-gray)';
        btn.style.color = 'var(--text-secondary)';
      }, 2000);
    }).catch(function (err) {
      console.error('Không thể sao chép liên kết:', err);
    });
  }

  function toggleReportTitleEdit(open) {
    var wrap = document.getElementById('report-title-edit-wrap');
    var inp = document.getElementById('report-title-input');
    var h1 = document.getElementById('report-main-heading');
    if (!wrap) return;
    wrap.style.display = open ? 'flex' : 'none';
    if (open && inp) {
      if (h1 && !inp.value.trim()) inp.value = h1.textContent.trim();
      inp.focus();
      inp.select();
    }
  }

  async function saveReportTitleEdit() {
    var inp = document.getElementById('report-title-input');
    var h1 = document.getElementById('report-main-heading');
    if (!inp || !h1) return;
    var newTitle = inp.value.trim();
    if (!newTitle) return;
    h1.textContent = newTitle;
    document.title = newTitle;
    toggleReportTitleEdit(false);

    var token = (typeof localStorage !== 'undefined') ? (localStorage.getItem('user_token') || localStorage.getItem('token') || '') : '';
    if (_savedPublicReportId && !String(_savedPublicReportId).startsWith('local_') && token) {
      try {
        await fetch('/api/plants/reports/' + _savedPublicReportId, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
          body: JSON.stringify({ title: newTitle })
        });
      } catch (_) {}
    }
    try {
      var key = 'plantbook_saved_reports_v1';
      var raw = localStorage.getItem(key);
      var list = raw ? JSON.parse(raw) : [];
      if (_savedPublicReportId && Array.isArray(list)) {
        var next = list.map(function (r) {
          return String(r.id) === String(_savedPublicReportId) ? Object.assign({}, r, { title: newTitle, updated_at: new Date().toISOString() }) : r;
        });
        localStorage.setItem(key, JSON.stringify(next));
      }
    } catch (_) {}
  }

  async function savePublicReportAndPrintPdf(plantData, activeConfig) {
    var h = root.PBReportHelpers || {};
    var ac = root.PBReportAuditChain || {};
    var cfg = activeConfig || {};
    var h1 = document.getElementById('report-main-heading');
    var title = (h1 ? h1.textContent.trim() : '') || 'Báo cáo lịch trình canh tác';
    var enrichedLogs = plantData && ac.enrichReportLogsWithFruitAuditChain ? ac.enrichReportLogsWithFruitAuditChain(plantData.logs || []) : [];
    var filteredLogs = plantData && h.filterReportLogsByConfig ? h.filterReportLogsByConfig(enrichedLogs, cfg) : [];
    var stdLabel = h.getReportStandardLabel ? h.getReportStandardLabel(cfg.standard) : '';
    var reportHtml = '<!DOCTYPE html>\n' + document.documentElement.outerHTML;
    var payload = {
      title: title,
      farm_id: (plantData && plantData.farm_id) || null,
      plant_id: (plantData && plantData.id) || null,
      standard_code: cfg.standard || 'vietgap_globalgap_iso',
      standard_label: stdLabel,
      categories: cfg.checkedCats || [],
      from_date: cfg.fromDate || null,
      to_date: cfg.toDate || null,
      total_logs: filteredLogs.length,
      report_html: reportHtml,
      report_meta: {
        farmName: (plantData && plantData.farm_name) || 'Nông Trại',
        treeCode: (plantData && (plantData.tree_code || plantData.id)) || ''
      }
    };

    var saved = null;
    var token = (typeof localStorage !== 'undefined') ? (localStorage.getItem('user_token') || localStorage.getItem('token') || '') : '';
    if (token) {
      try {
        var res = await fetch('/api/plants/reports', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
          body: JSON.stringify(payload)
        });
        if (res.ok) saved = await res.json();
      } catch (_) {}
    }

    if (saved && saved.id) {
      _savedPublicReportId = saved.id;
    } else {
      _savedPublicReportId = _savedPublicReportId || ('local_' + Date.now());
      try {
        var key = 'plantbook_saved_reports_v1';
        var raw = localStorage.getItem(key);
        var list = raw ? JSON.parse(raw) : [];
        var item = Object.assign({ id: _savedPublicReportId }, payload, {
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        });
        var next = [item].concat(Array.isArray(list) ? list.filter(function (r) { return String(r.id) !== String(_savedPublicReportId); }) : []).slice(0, 50);
        localStorage.setItem(key, JSON.stringify(next));
      } catch (_) {}
    }

    var btn = document.getElementById('btn-save-pdf-report');
    if (btn) btn.textContent = 'Đã lưu · Đang xuất PDF';
    setTimeout(function () {
      if (typeof window.print === 'function') window.print();
    }, 150);
  }

  root.PBReportActions = {
    copyReportLink: copyReportLink,
    toggleReportTitleEdit: toggleReportTitleEdit,
    saveReportTitleEdit: saveReportTitleEdit,
    savePublicReportAndPrintPdf: savePublicReportAndPrintPdf
  };
})(typeof window !== 'undefined' ? window : globalThis);
