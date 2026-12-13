(function (root) {
  function renderNfcTable(opts) {
    var tbody = document.getElementById(opts.tbodyId);
    var pagInfo = document.getElementById(opts.pagInfoId);
    var pagBtns = document.getElementById(opts.pagBtnsId);
    if (!tbody) return;
    var tableUi = root.PBAdminPlantsTable;
    var esc = opts.esc || (tableUi ? tableUi.defaultEsc : function (v) { return String(v == null ? '' : v); });
    if (tableUi) tableUi.ensureTableChrome(tbody);

    var tags = Array.isArray(opts.tags) ? opts.tags : [];
    if (!tags.length) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:42px 20px;color:#94a3b8;"><i data-lucide="package" class="lucide-sm" style="font-size:34px;margin-bottom:10px;display:inline-block;color:#cbd5e1;"></i><p style="margin:0 0 6px 0;font-weight:800;font-size:14px;color:#475569;">' + esc(opts.emptyTitle || 'Kho thẻ NFC đang trống (0 thẻ).') + '</p><small style="color:#94a3b8;">' + esc(opts.emptySubtitle || 'Hãy bật quét liên tục hoặc nạp thẻ vào kho.') + '</small></td></tr>';
      if (pagInfo) { pagInfo.classList.add('tabular-nums'); pagInfo.textContent = 'Hiển thị 0 thẻ'; }
      if (pagBtns) pagBtns.innerHTML = '';
      if (root.lucide) root.lucide.createIcons();
      return;
    }

    var pageSize = opts.pageSize || 10;
    var totalItems = tags.length;
    var totalPages = Math.ceil(totalItems / pageSize) || 1;
    var curPage = Math.max(1, Math.min(totalPages, Number(opts.page) || 1));
    var startIdx = (curPage - 1) * pageSize;
    var endIdx = Math.min(startIdx + pageSize, totalItems);
    var pageItems = tags.slice(startIdx, endIdx);

    tbody.innerHTML = pageItems.map(function (t, idx) {
      var isAssigned = opts.mode === 'page' ? (t.status === 'assigned' || t.plant_id != null) : (t.status === 'assigned');
      var statusPill = isAssigned
        ? '<span style="background:#e0f2fe;color:#0369a1;border:1px solid #bae6fd;font-size:11px;font-weight:800;padding:3px 10px;border-radius:12px;display:inline-flex;align-items:center;gap:4px;"><i data-lucide="link" class="lucide-sm"></i> ' + (opts.mode === 'page' ? 'Đã gán cây' : 'Đã gán') + '</span>'
        : '<span style="background:#dcfce7;color:#15803d;border:1px solid #86efac;font-size:11px;font-weight:800;padding:3px 10px;border-radius:12px;display:inline-flex;align-items:center;gap:4px;"><i data-lucide="check" class="lucide-sm"></i> ' + (opts.mode === 'page' ? 'Còn trống (Sẵn sàng)' : 'Chưa gán') + '</span>';

      var plantInfo = '<span style="color:#94a3b8;font-style:italic;display:inline-flex;align-items:center;gap:5px;"><i data-lucide="clock" class="lucide-sm"></i> — Sẵn sàng gán —</span>';
      if (isAssigned && (t.tree_code || t.plant_id)) {
        var treeCodeText = t.tree_code ? ('Cây #' + t.tree_code) : ('Cây #' + t.plant_id);
        var plantTypeDesc = t.plant_variety ? ((t.plant_type || 'Cây') + ' (' + t.plant_variety + ')') : (t.plant_type || 'Cây trồng');
        var locText = t.location || (t.plant_data && (t.plant_data.tag_position || t.plant_data.location)) || '';
        var gpsHtml = tableUi ? tableUi.renderGpsChip(t.latitude, t.longitude, esc, false) : '';
        var unassignBtn = opts.mode === 'page'
          ? '<button type="button" data-nfc-action="unassign" data-tag-id="' + Number(t.id) + '" data-nfc-uid="' + esc(t.nfc_uid || '') + '" data-plant-id="' + esc(t.plant_id || '') + '" title="Gỡ thẻ khỏi cây này" style="background:#fff7ed;color:#c2410c;border:1px solid #fdba74;padding:3px 8px;border-radius:6px;font-size:11px;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:4px;white-space:nowrap;"><i data-lucide="unlink" class="lucide-sm"></i> Gỡ thẻ</button>'
          : '';
        plantInfo = '<div style="display:flex;flex-direction:column;gap:4px;">' +
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
            '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;"><span style="background:#ecfdf5;color:#065f46;border:1px solid #a7f3d0;font-weight:800;font-size:12px;padding:2px 8px;border-radius:6px;display:inline-flex;align-items:center;gap:4px;"><i data-lucide="trees" class="lucide-sm" style="color:#059669;"></i> ' + esc(treeCodeText) + '</span><span style="font-size:12px;color:#475569;font-weight:600;">' + esc(plantTypeDesc) + '</span></div>' +
            unassignBtn +
          '</div>' +
          '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' + gpsHtml +
            (locText ? '<div style="color:#475569;font-size:11px;display:inline-flex;align-items:center;gap:4px;background:#f8fafc;padding:2px 6px;border-radius:4px;border:1px solid #e2e8f0;"><i data-lucide="tag" class="lucide-sm" style="color:#0284c7;"></i> <strong>' + esc(locText) + '</strong></div>' : '') +
          '</div>' +
        '</div>';
      }

      var rawTime = t.tagged_at || t.assigned_at || t.scanned_at || t.created_at;
      var timeStr = rawTime ? new Date(rawTime).toLocaleString('vi-VN') : '—';
      var gs1Link = typeof opts.buildTagGs1Url === 'function' ? opts.buildTagGs1Url(t) : '';
      var gs1Chip = gs1Link && tableUi ? '<div style="margin-top:4px;">' + tableUi.makeCopyButton(gs1Link, 'Sao chép GS1 Digital Link', '<i data-lucide="link-2" class="lucide-xs"></i><span>GS1</span>', esc) + '</div>' : '';
      var uidCell = (tableUi ? tableUi.renderNfcUidChip(t.nfc_uid, esc) : '<code>' + esc(t.nfc_uid) + '</code>') + gs1Chip;

      return '<tr style="border-bottom:1px solid #f1f5f9;">' +
        '<td class="tabular-nums" style="padding:11px 12px;text-align:center;font-weight:800;color:#64748b;">' + (startIdx + idx + 1) + '</td>' +
        '<td style="padding:11px 12px;">' + uidCell + '</td>' +
        '<td style="padding:11px 12px;text-align:center;">' + statusPill + '</td>' +
        '<td style="padding:11px 12px;">' + plantInfo + '</td>' +
        '<td class="tabular-nums" style="padding:11px 12px;font-size:12px;color:#64748b;font-weight:600;">' + esc(timeStr) + '</td>' +
        '<td style="padding:11px 12px;text-align:center;"><button type="button" data-nfc-action="delete" data-tag-id="' + Number(t.id) + '" data-nfc-uid="' + esc(t.nfc_uid || '') + '" title="Xóa thẻ khỏi kho" style="border:none;background:#fee2e2;color:#dc2626;border-radius:8px;width:30px;height:30px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;"><i data-lucide="trash-2" class="lucide-sm"></i></button></td>' +
      '</tr>';
    }).join('');

    if (pagInfo) {
      pagInfo.classList.add('tabular-nums');
      pagInfo.textContent = 'Hiển thị ' + (startIdx + 1) + ' - ' + endIdx + ' trong tổng số ' + totalItems + ' thẻ (Trang ' + curPage + '/' + totalPages + ')';
    }
    if (tableUi) {
      tableUi.renderPagination(pagBtns, curPage, totalPages, opts.onPageChange);
      tableUi.bindCopyControls(tbody);
    }
    tbody.__pbNfcOpts = opts;
    if (!tbody.dataset || tbody.dataset.pbNfcActionsBound !== '1') {
      if (tbody.dataset) tbody.dataset.pbNfcActionsBound = '1';
      tbody.addEventListener('click', function (e) {
        var curOpts = tbody.__pbNfcOpts || opts;
        var btn = e.target && e.target.closest ? e.target.closest('[data-nfc-action]') : null;
        if (!btn) return;
        var act = btn.getAttribute('data-nfc-action');
        var id = Number(btn.getAttribute('data-tag-id'));
        var uid = btn.getAttribute('data-nfc-uid') || '';
        var pidAttr = btn.getAttribute('data-plant-id');
        if (act === 'delete' && typeof curOpts.onDeleteTag === 'function') curOpts.onDeleteTag(id, uid);
        if (act === 'unassign' && typeof curOpts.onUnassignTag === 'function') curOpts.onUnassignTag(id, uid, pidAttr ? Number(pidAttr) : null);
      });
    }
    if (root.lucide) root.lucide.createIcons();
  }

  root.PBAdminPlantsNfcTable = { renderNfcTable: renderNfcTable };
})(typeof window !== 'undefined' ? window : globalThis);
