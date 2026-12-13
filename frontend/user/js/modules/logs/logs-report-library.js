(function (root) {
  function store() {
    return root.PBLogsReportStore;
  }

  function bindListEvents(container, deps) {
    container.__pbRepDeps = deps;
    if (container.dataset && container.dataset.pbRepBound === '1') return;
    if (container.dataset) container.dataset.pbRepBound = '1';
    container.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('[data-rep-action]') : null;
      if (!btn) return;
      var act = btn.getAttribute('data-rep-action');
      var id = btn.getAttribute('data-rep-id');
      var d = container.__pbRepDeps || {};
      if (act === 'rename') promptRename(id, d);
      else if (act === 'view') openSaved(id, false, d);
      else if (act === 'pdf') openSaved(id, true, d);
      else if (act === 'delete') deleteSaved(id, d);
    });
  }

  function renderList(deps) {
    var d = deps || {};
    var esc = d.esc || function (v) { return String(v == null ? '' : v); };
    var container = document.getElementById('user-report-library-list');
    if (!container) return;
    var qEl = document.getElementById('report-library-search');
    var q = qEl && qEl.value ? qEl.value.trim().toLowerCase() : '';
    var cache = store() ? store().getCached() : [];
    var items = (cache || []).filter(function (r) {
      if (!q) return true;
      return [r.title, r.farm_name, r.standard_label, r.report_meta && r.report_meta.farmName].some(function (v) {
        return String(v || '').toLowerCase().indexOf(q) >= 0;
      });
    });
    if (!items.length) {
      container.innerHTML = '<div class="empty-state" style="padding:36px 20px; text-align:center; color:#64748b;"><i data-lucide="folder-open" class="lucide-sm" style="width:28px; height:28px; color:#94a3b8; margin-bottom:8px;"></i><div style="font-weight:700; color:#334155; margin-bottom:4px;">Thư viện báo cáo đang trống</div><div style="font-size:12.5px;">Nhấn <strong>"Lưu &amp; Xuất PDF"</strong> khi xuất báo cáo để lưu trữ vào thư viện ứng dụng.</div></div>';
      if (root.lucide) root.lucide.createIcons();
      return;
    }
    container.innerHTML = items.map(function (r) {
      var dt = r.updated_at || r.created_at;
      var dtStr = dt ? new Date(dt).toLocaleString('vi-VN') : '—';
      var farmLbl = r.farm_name || (r.report_meta && r.report_meta.farmName) || 'Nông trại';
      var idEsc = esc(String(r.id));
      return '<div style="border:1px solid #e2e8f0; border-radius:12px; padding:12px 16px; background:#ffffff; display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap;">' +
        '<div style="flex:1; min-width:220px;"><div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;"><strong style="font-size:14px; color:#0f172a;">' + esc(r.title) + '</strong>' +
        '<button type="button" data-rep-action="rename" data-rep-id="' + idEsc + '" data-ux-tooltip="Đổi tên báo cáo" style="background:#f8fafc; border:1px solid #cbd5e1; color:#047857; border-radius:6px; width:26px; height:26px; display:inline-flex; align-items:center; justify-content:center; cursor:pointer;"><i data-lucide="pencil" class="lucide-xs"></i></button></div>' +
        '<div style="font-size:12px; color:#64748b; margin-top:4px;">' + esc(farmLbl) + ' · <strong class="tabular-nums">' + (r.total_logs || 0) + '</strong> bản ghi · ' + esc(r.standard_label || 'VietGAP / GlobalG.A.P.') + '</div>' +
        '<div class="tabular-nums" style="font-size:11px; color:#94a3b8; margin-top:2px;">Lưu lúc: ' + dtStr + '</div></div>' +
        '<div style="display:flex; gap:8px; align-items:center;">' +
        '<button type="button" data-rep-action="view" data-rep-id="' + idEsc + '" class="btn btn-secondary btn-sm" style="padding:6px 12px; font-size:12px; font-weight:700; border-radius:8px; display:inline-flex; align-items:center; gap:5px;"><i data-lucide="eye" class="lucide-xs"></i> Xem</button>' +
        '<button type="button" data-rep-action="pdf" data-rep-id="' + idEsc + '" class="btn btn-primary btn-sm" style="padding:6px 12px; font-size:12px; font-weight:700; border-radius:8px; background:#059669; border:none; color:#ffffff; display:inline-flex; align-items:center; gap:5px;"><i data-lucide="printer" class="lucide-xs"></i> Xuất PDF</button>' +
        '<button type="button" data-rep-action="delete" data-rep-id="' + idEsc + '" data-ux-tooltip="Xóa báo cáo" style="background:#fff1f2; border:1px solid #fecaca; color:#dc2626; border-radius:8px; padding:6px 9px; cursor:pointer; display:inline-flex; align-items:center;"><i data-lucide="trash-2" class="lucide-xs"></i></button>' +
        '</div></div>';
    }).join('');
    bindListEvents(container, d);
    if (root.LucianTooltip076 && typeof root.LucianTooltip076.init === 'function') root.LucianTooltip076.init(container);
    if (root.lucide) root.lucide.createIcons();
  }

  async function openModal(deps) {
    var d = deps || {};
    var modal = document.getElementById('user-report-library-modal');
    if (modal) {
      if (document.body && modal.parentElement !== document.body) document.body.appendChild(modal);
      if (modal.style && modal.style.setProperty) modal.style.setProperty('z-index', '100060', 'important');
      else if (modal.style) modal.style.zIndex = '100060';
      modal.style.display = 'flex';
    }
    if (store()) await store().refreshBadge(d.api);
    renderList(d);
  }

  function closeModal() {
    var modal = document.getElementById('user-report-library-modal');
    if (modal) modal.style.display = 'none';
  }

  async function promptRename(id, deps) {
    var cache = store() ? store().getCached() : [];
    var item = (cache || []).find(function (r) { return String(r.id) === String(id); });
    var nextTitle = prompt('Nhập tên mới cho báo cáo:', item ? item.title : '');
    if (!nextTitle || !nextTitle.trim()) return;
    if (store()) {
      await store().renameReport(id, nextTitle.trim(), deps);
      await store().refreshBadge(deps.api);
    }
    renderList(deps);
  }

  async function openSaved(id, autoPrint, deps) {
    var d = deps || {};
    var detail = null;
    if (!String(id).startsWith('local_')) {
      try { detail = await d.api('/plants/reports/' + id); } catch (_) {}
    }
    if (!detail) {
      var cache = store() ? store().getCached() : [];
      detail = (cache || []).find(function (r) { return String(r.id) === String(id); });
    }
    if (!detail || !detail.report_html) {
      if (d.toast) d.toast('Không tìm thấy nội dung báo cáo đã lưu.', 'error');
      return;
    }
    var win = window.open('', '_blank');
    if (!win) { alert('Trình duyệt đang chặn cửa sổ pop-up. Vui lòng cho phép mở pop-up để xem báo cáo.'); return; }
    win.document.open();
    win.document.write(detail.report_html);
    win.document.close();
    if (autoPrint) setTimeout(function () { try { win.print(); } catch (_) {} }, 300);
  }

  async function deleteSaved(id, deps) {
    var d = deps || {};
    if (!confirm('Bạn có chắc chắn muốn xóa báo cáo này khỏi Thư viện?')) return;
    try { if (!String(id).startsWith('local_')) await d.api('/plants/reports/' + id, { method: 'DELETE' }); } catch (_) {}
    if (store()) {
      store().setLocal(store().getLocal().filter(function (r) { return String(r.id) !== String(id); }));
      await store().refreshBadge(d.api);
    }
    renderList(d);
    if (d.toast) d.toast('Đã xóa báo cáo khỏi Thư viện.', 'success');
  }

  root.PBLogsReportLib = {
    refreshReportLibraryBadge: function (apiFn) { return store().refreshBadge(apiFn); },
    saveReportToAppLibrary: function (payload, deps) { return store().saveReport(payload, deps); },
    renameReportInAppLibrary: function (id, newTitle, deps) { return store().renameReport(id, newTitle, deps); },
    renderUserReportLibraryList: renderList,
    openUserReportLibraryModal: openModal,
    closeUserReportLibraryModal: closeModal,
    promptRenameSavedReport: promptRename,
    openSavedReportFromLibrary: openSaved,
    deleteSavedReportFromLibrary: deleteSaved
  };
})(typeof window !== 'undefined' ? window : globalThis);
