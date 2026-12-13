(function (root) {
  var selectedIds = new Set();
  var pendingBulkTimer = null;
  var SENSITIVE_COLS = { auth_config_enc: true, password_hash: true };

  function defaultEsc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function syncMasterCb(container) {
    var master = container && container.querySelector('.pb-db-rec-master-cb');
    if (!master) return;
    var boxes = Array.prototype.slice.call(container.querySelectorAll('.pb-db-rec-cb'));
    if (!boxes.length) { master.checked = false; master.indeterminate = false; return; }
    var n = boxes.filter(function (b) { return selectedIds.has(String(b.getAttribute('data-rec-id'))); }).length;
    master.checked = n === boxes.length;
    master.indeterminate = n > 0 && n < boxes.length;
  }

  function syncBulkDock(container, ctx) {
    syncMasterCb(container);
    if (!root.LucianBulk178 || typeof root.LucianBulk178.update !== 'function') return;
    var count = selectedIds.size;
    if (count <= 0) {
      if (typeof root.LucianBulk178.clear === 'function') root.LucianBulk178.clear();
      else root.LucianBulk178.update({ count: 0 });
      return;
    }
    root.LucianBulk178.update({
      count: count,
      label: count + ' bản ghi đã chọn (' + (ctx.tableName || '') + ')',
      actions: [
        {
          label: 'Copy ID (' + count + ')',
          variant: 'primary',
          onClick: function () {
            var payload = Array.from(selectedIds).join(', ');
            if (root.LucianCopy008 && typeof root.LucianCopy008.copy === 'function') root.LucianCopy008.copy(payload, null);
            else if (root.navigator && root.navigator.clipboard) root.navigator.clipboard.writeText(payload);
            if (typeof ctx.toast === 'function') ctx.toast('Đã sao chép ' + count + ' ID bản ghi!', 'success');
          }
        },
        { label: 'Xóa đã chọn', variant: 'danger', onClick: function () { if (typeof ctx.onBulkDelete === 'function') ctx.onBulkDelete(ctx.tableName, Array.from(selectedIds)); } }
      ],
      onClear: function () {
        selectedIds.clear();
        if (container) container.querySelectorAll('.pb-db-rec-cb').forEach(function (b) { b.checked = false; });
        syncBulkDock(container, ctx);
      }
    });
  }

  function bindRecordsEvents(container, ctx) {
    container.__pbRecCtx = ctx;
    if (container.dataset && container.dataset.dbRecBound === '1') return;
    if (container.dataset) container.dataset.dbRecBound = '1';
    container.addEventListener('click', function (e) {
      if (e.target && e.target.closest && e.target.closest('[data-copy-text]')) return;
      var btn = e.target && e.target.closest ? e.target.closest('[data-rec-action]') : null;
      if (!btn) return;
      var c = container.__pbRecCtx || {}, act = btn.getAttribute('data-rec-action'), tbl = btn.getAttribute('data-table') || c.tableName, id = Number(btn.getAttribute('data-rec-id'));
      if (act === 'add' && typeof c.onAdd === 'function') c.onAdd(tbl);
      else if (act === 'close') container.style.display = 'none';
      else if (act === 'edit' && typeof c.onEdit === 'function') c.onEdit(tbl, id);
      else if (act === 'delete' && typeof c.onDelete === 'function') c.onDelete(tbl, id);
    });
    container.addEventListener('change', function (e) {
      var c = container.__pbRecCtx || {}, master = e.target && e.target.closest ? e.target.closest('.pb-db-rec-master-cb') : null;
      if (master) {
        container.querySelectorAll('.pb-db-rec-cb').forEach(function (b) {
          b.checked = master.checked;
          var rid = String(b.getAttribute('data-rec-id') || '');
          if (master.checked && rid) selectedIds.add(rid);
          else selectedIds.delete(rid);
        });
        syncBulkDock(container, c);
        return;
      }
      var cb = e.target && e.target.closest ? e.target.closest('.pb-db-rec-cb') : null;
      if (cb) {
        var id = String(cb.getAttribute('data-rec-id') || '');
        if (cb.checked && id) selectedIds.add(id);
        else selectedIds.delete(id);
        syncBulkDock(container, c);
      }
    });
  }

  function renderTableRecordsView(opts) {
    var container = opts && opts.container;
    if (!container) return;
    var esc = opts.esc || defaultEsc, tableName = opts.tableName || '', records = Array.isArray(opts.records) ? opts.records : [];
    var total = Number(opts.totalRecords) || records.length, page = Number(opts.page) || 1, limit = Number(opts.limit) || 50, totalPages = Math.ceil(total / limit) || 1;
    selectedIds.clear();
    syncBulkDock(container, opts);
    bindRecordsEvents(container, opts);
    var colHeaders = records.length > 0 ? Object.keys(records[0]) : [];
    var bodyHtml = records.length === 0
      ? '<div style="text-align:center; padding:30px; color:#64748b; background:#f8fafc; border-radius:10px;">Bảng "' + esc(tableName) + '" hiện chưa có dữ liệu nào.</div>'
      : '<div class="pb-table-scroll" style="max-height:500px;"><table class="table tabular-nums" style="width:100%; border-collapse:collapse; font-size:12px;"><thead><tr style="background:#f1f5f9; text-align:left;">' +
        '<th style="padding:10px; border-bottom:2px solid #cbd5e1; width:34px;"><input type="checkbox" class="pb-db-rec-master-cb" aria-label="Chọn tất cả" style="accent-color:#059669; cursor:pointer;"></th>' +
        '<th style="padding:10px; border-bottom:2px solid #cbd5e1;">Thao tác</th>' +
        colHeaders.map(function (c) { return '<th style="padding:10px; border-bottom:2px solid #cbd5e1;">' + esc(c) + '</th>'; }).join('') +
        '</tr></thead><tbody>' + records.map(function (r) {
          return '<tr style="border-bottom:1px solid #e2e8f0;" data-rec-row-id="' + esc(r.id) + '">' +
            '<td style="padding:8px;"><input type="checkbox" class="pb-db-rec-cb" data-rec-id="' + esc(r.id) + '" aria-label="Chọn bản ghi #' + esc(r.id) + '" style="accent-color:#059669; cursor:pointer;"></td>' +
            '<td style="padding:8px; white-space:nowrap;">' +
            '<button type="button" class="btn btn-sm btn-secondary" data-rec-action="edit" data-table="' + esc(tableName) + '" data-rec-id="' + esc(r.id) + '" style="padding:3px 8px; font-size:11px; margin-right:4px;"><i data-lucide="edit-3" class="lucide-sm"></i> Sửa</button>' +
            '<button type="button" class="btn btn-sm btn-danger" data-rec-action="delete" data-table="' + esc(tableName) + '" data-rec-id="' + esc(r.id) + '" style="padding:3px 8px; font-size:11px; background:#dc2626; color:#fff; border:none; border-radius:4px;"><i data-lucide="trash-2" class="lucide-sm"></i> Xóa</button></td>' +
            colHeaders.map(function (c) {
              var val = SENSITIVE_COLS[c] ? '[PROTECTED]' : r[c];
              var valStr = (typeof val === 'object' && val !== null) ? JSON.stringify(val) : String(val == null ? '' : val);
              var cpHtml = ((c === 'id' || c === 'public_id' || c === 'nfc_uid') && valStr) ? ' <button type="button" class="u008" data-copy-text="' + esc(valStr) + '" title="Sao chép ' + esc(c) + '" style="border:1px solid #cbd5e1;background:#f8fafc;color:#475569;border-radius:4px;padding:1px 4px;font-size:10px;cursor:pointer;"><i data-lucide="copy" class="lucide-xs"></i></button>' : '';
              return '<td class="' + (typeof val === 'number' || c === 'id' ? 'tabular-nums' : '') + '" style="padding:8px; max-width:220px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="' + esc(valStr) + '">' + esc(valStr) + cpHtml + '</td>';
            }).join('') + '</tr>';
        }).join('') + '</tbody></table></div>';
    container.innerHTML = '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px; flex-wrap:wrap; gap:10px;">' +
      '<h3 class="tabular-nums" style="margin:0; font-size:16px; font-weight:800; color:#0f172a; display:flex; align-items:center; gap:8px;"><i data-lucide="database" class="lucide-sm" style="color:#059669;"></i> Dữ liệu Bảng "' + esc(tableName) + '" (' + total + ' dòng)</h3>' +
      '<div style="display:flex; gap:8px;"><button type="button" class="btn btn-primary btn-sm" data-rec-action="add" data-table="' + esc(tableName) + '" style="background:#059669; border:none; padding:6px 14px; font-weight:700;"><i data-lucide="plus" class="lucide-sm"></i> Thêm bản ghi mới</button>' +
      '<button type="button" class="btn btn-secondary btn-sm" data-rec-action="close" style="padding:6px 12px;"><i data-lucide="x" class="lucide-sm"></i> Đóng</button></div></div>' +
      bodyHtml + (totalPages > 1 ? '<div id="db-records-pager-mount" style="margin-top:12px; display:flex; justify-content:flex-end;"></div>' : '');
    var pagerMount = document.getElementById('db-records-pager-mount');
    if (pagerMount && totalPages > 1 && root.LucianPager449 && typeof root.LucianPager449.render === 'function') root.LucianPager449.render(pagerMount, { page: page, totalPages: totalPages, onChange: opts.onPageChange });
    if (root.LucianCopy008 && typeof root.LucianCopy008.bind === 'function') root.LucianCopy008.bind(container);
    if (root.lucide && typeof root.lucide.createIcons === 'function') root.lucide.createIcons();
  }

  function setRowsDisplay(container, ids, disp) {
    if (!container) return;
    ids.forEach(function (id) { var row = container.querySelector('tr[data-rec-row-id="' + id + '"]'); if (row) row.style.display = disp; });
  }

  function scheduleBulkDeleteRecords(tableName, ids, opts) {
    if (!ids || !ids.length) return;
    if (typeof opts.confirmFn === 'function' && !opts.confirmFn('Xóa ' + ids.length + ' bản ghi khỏi bảng "' + tableName + '"?')) return;
    var container = opts.container;
    selectedIds.clear();
    setRowsDisplay(container, ids, 'none');
    syncBulkDock(container, opts);
    if (root.LucianBulk178 && typeof root.LucianBulk178.showUndo === 'function') {
      if (pendingBulkTimer) { clearTimeout(pendingBulkTimer); pendingBulkTimer = null; }
      pendingBulkTimer = setTimeout(function () { pendingBulkTimer = null; if (typeof opts.onCommit === 'function') opts.onCommit(tableName, ids); }, 5500);
      root.LucianBulk178.showUndo('Đã xóa tạm ' + ids.length + ' bản ghi (' + tableName + ')', function () {
        if (pendingBulkTimer) { clearTimeout(pendingBulkTimer); pendingBulkTimer = null; }
        setRowsDisplay(container, ids, '');
        if (typeof opts.toast === 'function') opts.toast('Đã hoàn tác thao tác xóa bản ghi!', 'info');
      });
      return;
    }
    if (typeof opts.onCommit === 'function') opts.onCommit(tableName, ids);
  }

  root.PBAdminDbSchemaRecords = { renderTableRecordsView: renderTableRecordsView, scheduleBulkDeleteRecords: scheduleBulkDeleteRecords };
})(typeof window !== 'undefined' ? window : globalThis);