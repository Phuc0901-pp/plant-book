(function (root) {
  function bindContainerEvents(container) {
    if (!container || (container.dataset && container.dataset.pbLogsPageBound === '1')) return;
    if (container.dataset) container.dataset.pbLogsPageBound = '1';
    container.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('[data-log-action]') : null;
      if (!btn) return;
      var d = container.__pbLogsDeps || {};
      var act = btn.getAttribute('data-log-action');
      if (act === 'delete-day' && typeof d.onDeleteDay === 'function') {
        d.onDeleteDay(btn.getAttribute('data-date-str') || '');
      } else if (act === 'delete' && typeof d.onDeleteLog === 'function') {
        var pid = btn.getAttribute('data-plant-id');
        d.onDeleteLog(Number(btn.getAttribute('data-log-id')), pid ? Number(pid) : null);
      } else if (act === 'edit' && typeof d.onEditLog === 'function') {
        var ep = btn.getAttribute('data-plant-id');
        d.onEditLog(ep ? Number(ep) : null, btn.getAttribute('data-tree-code') || '', btn.getAttribute('data-plant-type') || '', Number(btn.getAttribute('data-log-id')));
      }
    });
    container.addEventListener('change', function (e) {
      var t = e.target;
      if (!t) return;
      var d = container.__pbLogsDeps || {};
      if (t.classList && t.classList.contains('log-day-select-all') && typeof d.onToggleDayAll === 'function') {
        d.onToggleDayAll(t.getAttribute('data-date-str') || '', !!t.checked);
      } else if (t.classList && t.classList.contains('log-item-checkbox') && typeof d.onToggleItem === 'function') {
        d.onToggleItem(Number(t.value), !!t.checked);
      }
    });
  }

  function renderLogPage(state, deps) {
    var st = state || {};
    var d = deps || {};
    var esc = d.esc || function (v) { return String(v == null ? '' : v); };
    var ux = root.PBLogsUX;
    var container = document.getElementById('user-logs-grouped-container');
    var paginationContainer = document.getElementById('user-logs-pagination');
    if (!container) return 1;
    if (container.classList) container.classList.add('pb-table-scroll');
    container.__pbLogsDeps = d;

    var logs = st.filteredLogs || [];
    if (!logs.length) {
      container.innerHTML = '<div class="empty-state" style="padding:40px; background:#ffffff; border-radius:14px; border:1px solid #e2e8f0; text-align:center;"><i data-lucide="clipboard-list" class="lucide-sm" style="font-size:36px; color:#94a3b8; margin-bottom:10px;"></i><p style="font-size:14px; font-weight:700; color:#475569;">Không tìm thấy hoạt động canh tác nào được ghi nhận.</p></div>';
      if (paginationContainer) paginationContainer.innerHTML = '';
      if (ux) ux.enhanceToolbarTooltips();
      return 1;
    }

    var rbac = d.rbac || { isFinanceRedacted: false };
    var canDelete = !!(rbac.isOwner || rbac.isManager);
    var canEdit = !rbac.isReadonlyAuditor;
    var pageSize = st.pageSize || 20;
    var totalLogs = logs.length;
    var totalPages = Math.ceil(totalLogs / pageSize) || 1;
    var curPage = Math.max(1, Math.min(totalPages, st.currentPage || 1));
    var startIdx = (curPage - 1) * pageSize;
    var endIdx = Math.min(startIdx + pageSize, totalLogs);
    var pageLogs = logs.slice(startIdx, endIdx);

    var groupedByDate = {};
    pageLogs.forEach(function (item) {
      var dObj = new Date(item.log_date || item.created_at);
      var key = !isNaN(dObj) ? dObj.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }) : 'Khác / Chưa rõ ngày';
      if (!groupedByDate[key]) groupedByDate[key] = [];
      groupedByDate[key].push(item);
    });

    var dayArr = d.dayOfWeekArr || ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
    var fmt = root.PBLogsFmt;
    var selectedSet = st.selectedLogIds;
    var html = '';

    Object.keys(groupedByDate).forEach(function (dateStr) {
      var dayItems = groupedByDate[dateStr];
      var dFirst = dayItems[0] ? new Date(dayItems[0].log_date || dayItems[0].created_at) : null;
      var dow = dFirst && !isNaN(dFirst) ? dayArr[dFirst.getDay()] : '';
      var headerTitle = dow ? dow + ', Ngày ' + esc(dateStr) : 'Ngày ' + esc(dateStr);

      html += '<div style="background:#ffffff; border:1.5px solid #e2e8f0; border-radius:16px; overflow:hidden; box-shadow:0 4px 14px rgba(0,0,0,0.03);">' +
        '<div style="background:linear-gradient(135deg, #0f172a, #1e293b); color:#ffffff; padding:12px 18px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">' +
        '<div style="font-size:14.5px; font-weight:800; display:flex; align-items:center; gap:8px;">' +
        (st.batchSelectMode && canDelete ? '<input type="checkbox" class="log-day-select-all" data-date-str="' + esc(dateStr) + '" data-ux-tooltip="Chọn tất cả mục trong ngày này" style="width:17px; height:17px; cursor:pointer; accent-color:#10b981; margin-right:4px;">' : '') +
        '<i data-lucide="calendar-days" class="lucide-sm" style="color:#10b981;"></i> <span class="tabular-nums">' + headerTitle + '</span></div>' +
        '<div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">' +
        '<span class="tabular-nums" style="background:rgba(16,185,129,0.2); color:#10b981; border:1px solid rgba(16,185,129,0.4); font-size:11.5px; font-weight:700; padding:3px 12px; border-radius:20px;">' + dayItems.length + ' nhật ký hoạt động</span>' +
        (canDelete ? '<button type="button" class="btn btn-xs" data-log-action="delete-day" data-date-str="' + esc(dateStr) + '" data-ux-tooltip="Xóa mềm toàn bộ hoạt động trong ngày ' + esc(dateStr) + '" style="background:rgba(220,38,38,0.25); color:#fca5a5; border:1px solid rgba(220,38,38,0.4); border-radius:8px; padding:4px 10px; font-size:11.5px; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; gap:5px;"><i data-lucide="trash-2" class="lucide-sm"></i> Xóa ngày này</button>' : '') +
        '</div></div><div style="padding:16px; display:flex; flex-direction:column; gap:10px;">';

      dayItems.forEach(function (l) {
        var det = fmt ? fmt.buildLogDetailsHtml(l, { esc: esc, mode: 'card', isFinanceRedacted: !!rbac.isFinanceRedacted }) : { detailsStr: esc(l.note || ''), auditDeltaHtml: '' };
        var mediaHtml = fmt ? fmt.extractMediaHtml(l, d.buildMediaThumbnailsHtml, 40) : '';
        var targetDisplay = l.targetDisplay || (l.plant_id ? 'Cây #' + (l.tree_code || l.plant_id) : 'Toàn vườn');
        var isSel = l.id && selectedSet && typeof selectedSet.has === 'function' && selectedSet.has(l.id);
        var meta = fmt ? fmt.getBadgeMeta(l.log_type) : { icon: 'clipboard' };
        var isDis = l.isDiseaseLog || l.log_type === 'Bệnh cây';
        var cbHtml = st.batchSelectMode && canDelete && l.id ? '<input type="checkbox" class="log-item-checkbox log-cb-day-' + esc(dateStr) + '" value="' + l.id + '"' + (isSel ? ' checked' : '') + ' style="width:18px; height:18px; cursor:pointer; accent-color:#059669; flex-shrink:0;">' : '';
        var actHtml = '<div style="display:flex; gap:6px;">' +
          (canEdit ? '<button type="button" class="btn btn-secondary btn-sm" data-log-action="edit" data-log-id="' + l.id + '" data-plant-id="' + (l.plant_id || '') + '" data-tree-code="' + esc(l.tree_code || l.plant_id) + '" data-plant-type="' + esc(l.plant_type) + '" data-ux-tooltip="Chỉnh sửa nhật ký"' + (isDis ? ' style="border-color:#fca5a5; color:#dc2626;"' : '') + '><i data-lucide="edit-3" class="lucide-sm"></i> Sửa</button>' : '') +
          (canDelete ? '<button type="button" class="btn btn-danger btn-sm" data-log-action="delete" data-log-id="' + l.id + '" data-plant-id="' + (l.plant_id || '') + '" data-ux-tooltip="Xóa mềm nhật ký này"><i data-lucide="trash-2" class="lucide-sm"></i></button>' : '') +
          '</div>';

        html += '<div style="' + (isDis ? 'background:linear-gradient(135deg, #fef2f2 0%, #fff1f2 100%); border:1px solid #fca5a5; border-left:5px solid #ef4444;' : 'background:#f8fafc; border:1px solid #e2e8f0;') + ' border-radius:12px; padding:12px 14px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">' +
          '<div style="display:flex; align-items:center; gap:10px; flex:1; min-width:240px;">' + cbHtml + '<div>' +
          '<div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">' +
          (isDis ? '<span class="badge" style="background:#dc2626; color:#ffffff; font-weight:800; font-size:11px; display:inline-flex; align-items:center; gap:4px;"><i data-lucide="shield-alert" class="lucide-xs"></i> Bệnh cây</span><strong style="color:#dc2626; font-size:14px;"><i data-lucide="alert-triangle" class="lucide-sm"></i> ' + esc(targetDisplay) + '</strong>' : '<span class="badge badge-green" style="font-size:11px; font-weight:700; display:inline-flex; align-items:center; gap:4px;"><i data-lucide="' + meta.icon + '" class="lucide-xs"></i> ' + esc(l.log_type) + '</span><strong style="color:#0f172a; font-size:14px;">' + esc(targetDisplay) + '</strong>') +
          '</div>' +
          (det.detailsStr ? '<div style="font-size:12.5px; color:' + (isDis ? '#7f1d1d; font-weight:600' : '#475569') + '; margin-top:4px;">' + det.detailsStr + '</div>' : '') +
          (det.auditDeltaHtml || '') + (mediaHtml ? '<div style="margin-top:6px;">' + mediaHtml + '</div>' : '') +
          '<div style="font-size:11.5px; color:' + (isDis ? '#991b1b' : '#64748b') + '; margin-top:4px; display:flex; align-items:center; gap:8px; flex-wrap:wrap;">' +
          '<span style="display:inline-flex; align-items:center; gap:4px;"><i data-lucide="user" class="lucide-xs"' + (isDis ? '' : ' style="color:#059669;"') + '></i> Thực hiện: <strong>' + esc(l.creator_name || 'Nông hộ') + '</strong></span>' +
          (l.farm_name ? '<span style="display:inline-flex; align-items:center; gap:4px;"><i data-lucide="home" class="lucide-xs"' + (isDis ? '' : ' style="color:#059669;"') + '></i> ' + esc(l.farm_name) + '</span>' : '') +
          '</div></div></div>' + actHtml + '</div>';
      });
      html += '</div></div>';
    });

    container.innerHTML = html;
    bindContainerEvents(container);
    if (ux) {
      ux.renderLogPagination(paginationContainer, startIdx, endIdx, totalLogs, curPage, totalPages, d.onPageChange);
      ux.enhanceToolbarTooltips();
    }
    if (root.LucianTooltip076 && typeof root.LucianTooltip076.init === 'function') root.LucianTooltip076.init(container);
    if (root.lucide && typeof root.lucide.createIcons === 'function') root.lucide.createIcons();
    return curPage;
  }

  root.PBLogsPageRenderer = {
    enhanceToolbarTooltips: function () { if (root.PBLogsUX) root.PBLogsUX.enhanceToolbarTooltips(); },
    renderLogPage: renderLogPage
  };
})(typeof window !== 'undefined' ? window : globalThis);
