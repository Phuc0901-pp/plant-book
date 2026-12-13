(function (root) {
  var selectedIds = new Set();
  var pendingDeleteTimer = null;

  function defaultEsc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function makeCopyChip(text, label, title, esc) {
    return '<button type="button" class="u008 pb-db-copy-btn" data-copy-text="' + esc(text) + '" title="' + esc(title) + '" style="border:1px solid #cbd5e1;background:#f8fafc;color:#475569;border-radius:5px;padding:2px 6px;font-size:10px;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:3px;"><i data-lucide="copy" class="lucide-xs"></i><span>' + esc(label) + '</span></button>';
  }

  function getPlantUrl(p) {
    var origin = (root.location && root.location.origin) ? root.location.origin : '';
    return origin + '/plant/' + encodeURIComponent(p.public_slug || p.id);
  }

  function syncCheckboxes(container) {
    if (!container) return;
    container.querySelectorAll('.pb-db-tree-cb').forEach(function (cb) {
      cb.checked = selectedIds.has(String(cb.getAttribute('data-tree-id')));
    });
  }

  function syncBulkDock(ctx) {
    if (!root.LucianBulk178 || typeof root.LucianBulk178.update !== 'function') return;
    var count = selectedIds.size;
    if (count <= 0) {
      if (typeof root.LucianBulk178.clear === 'function') root.LucianBulk178.clear();
      else root.LucianBulk178.update({ count: 0 });
      return;
    }
    var plants = typeof ctx.getPlants === 'function' ? ctx.getPlants() : [];
    root.LucianBulk178.update({
      count: count,
      label: count + ' cây đã chọn',
      actions: [
        {
          label: 'Copy Link QR (' + count + ')',
          variant: 'primary',
          onClick: function () {
            var urls = plants.filter(function (p) { return selectedIds.has(String(p.id)); }).map(getPlantUrl);
            if (!urls.length) return;
            var payload = urls.join('\n');
            if (root.LucianCopy008 && typeof root.LucianCopy008.copy === 'function') root.LucianCopy008.copy(payload, null);
            else if (root.navigator && root.navigator.clipboard) root.navigator.clipboard.writeText(payload);
            if (typeof ctx.toast === 'function') ctx.toast('Đã sao chép ' + urls.length + ' liên kết QR cây trồng!', 'success');
          }
        },
        {
          label: 'Xóa đã chọn',
          variant: 'danger',
          onClick: function () { if (typeof ctx.onBatchDelete === 'function') ctx.onBatchDelete(Array.from(selectedIds)); }
        }
      ],
      onClear: function () { selectedIds.clear(); syncCheckboxes(ctx.container); syncBulkDock(ctx); }
    });
  }

  function bindContainer(container, ctx) {
    container.__pbMasterCtx = ctx;
    if (container.dataset && container.dataset.dbMasterBound === '1') return;
    if (container.dataset) container.dataset.dbMasterBound = '1';
    container.addEventListener('click', function (e) {
      if (e.target && e.target.closest && (e.target.closest('[data-copy-text]') || e.target.closest('.pb-db-tree-cb'))) {
        e.stopPropagation();
        return;
      }
      var c = container.__pbMasterCtx || {};
      var actBtn = e.target && e.target.closest ? e.target.closest('[data-action]') : null;
      if (actBtn) {
        e.stopPropagation();
        var act = actBtn.getAttribute('data-action');
        var id = Number(actBtn.getAttribute('data-tree-id'));
        if (act === 'qr' && typeof c.onQr === 'function') c.onQr(id);
        else if (act === 'edit-plant' && typeof c.onEdit === 'function') c.onEdit(id);
        else if (act === 'delete-plant' && typeof c.onDelete === 'function') c.onDelete(id, actBtn.getAttribute('data-tree-name') || '');
        return;
      }
      var card = e.target && e.target.closest ? e.target.closest('.db-tree-card[data-tree-id]') : null;
      if (card && typeof c.onSelect === 'function') {
        var raw = card.getAttribute('data-tree-id');
        c.onSelect(raw === 'all' ? 'all' : Number(raw));
      }
    });
    container.addEventListener('change', function (e) {
      var cb = e.target && e.target.closest ? e.target.closest('.pb-db-tree-cb') : null;
      if (!cb) return;
      var id = String(cb.getAttribute('data-tree-id') || '');
      if (!id) return;
      if (cb.checked) selectedIds.add(id);
      else selectedIds.delete(id);
      syncBulkDock(container.__pbMasterCtx || {});
    });
  }

  function renderMasterPlantsList(opts) {
    var container = opts && opts.container;
    if (!container) return;
    var plants = Array.isArray(opts.plants) ? opts.plants : [];
    var esc = opts.esc || defaultEsc;
    if (plants.length === 0) {
      container.innerHTML = '<div style="padding:20px; text-align:center; color:#94a3b8; font-size:12.5px;">Không tìm thấy cây trồng phù hợp.</div>';
      return;
    }
    bindContainer(container, opts);
    var isAll = opts.selectedPlantId === 'all';
    var html = '<div class="db-tree-card" id="db-tree-card-all" data-tree-id="all" style="padding:10px 12px; border-radius:10px; cursor:pointer; transition:all 0.15s ease; border:' + (isAll ? '2px solid #059669' : '1px solid #e2e8f0') + '; background:' + (isAll ? '#ecfdf5' : '#f8fafc') + '; margin-bottom:4px;">' +
      '<div style="display:flex; justify-content:space-between; align-items:center;"><strong style="font-size:12.5px; color:' + (isAll ? '#064e3b' : '#0f172a') + '; display:flex; align-items:center; gap:6px;"><i data-lucide="layers" class="lucide-sm" style="color:' + (isAll ? '#059669' : '#64748b') + ';"></i> Toàn bộ trang trại</strong>' +
      '<span class="tabular-nums" style="font-size:11px; font-weight:700; color:#059669; background:#ffffff; padding:2px 8px; border-radius:10px; border:1px solid #a7f3d0;">Tất cả (' + plants.length + ')</span></div></div>';

    html += plants.map(function (p) {
      var sel = p.id === opts.selectedPlantId;
      var hs = p.health_status || 'Tốt';
      var hsStyle = hs === 'Bệnh' ? 'background:#fee2e2; color:#dc2626; border:1px solid #fca5a5;' : ((hs === 'Cần chú ý' || hs === 'Cần theo dõi') ? 'background:#fef3c7; color:#d97706; border:1px solid #fde68a;' : 'background:#ecfdf5; color:#047857; border:1px solid #a7f3d0;');
      var nfcBtn = p.nfc_uid ? makeCopyChip(p.nfc_uid, 'NFC', 'Sao chép NFC UID: ' + p.nfc_uid, esc) : '';
      var qrCopyBtn = makeCopyChip(getPlantUrl(p), 'Link', 'Sao chép liên kết QR công khai', esc);
      return '<div class="db-tree-card" id="db-tree-card-' + esc(p.id) + '" data-tree-id="' + esc(p.id) + '" style="padding:10px 12px; border-radius:10px; cursor:pointer; transition:all 0.15s ease; border:' + (sel ? '2px solid #059669' : '1px solid #e2e8f0') + '; background:' + (sel ? '#f0fdf4' : '#ffffff') + '; box-shadow:' + (sel ? '0 2px 8px rgba(5,150,105,0.12)' : '0 1px 2px rgba(0,0,0,0.02)') + ';">' +
        '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px; gap:6px;">' +
        '<label style="display:inline-flex; align-items:center; gap:6px; cursor:pointer; margin:0;"><input type="checkbox" class="pb-db-tree-cb" data-tree-id="' + esc(p.id) + '"' + (selectedIds.has(String(p.id)) ? ' checked' : '') + ' aria-label="Chọn cây ' + esc(p.tree_code || p.id) + '" style="accent-color:#059669; width:14px; height:14px; cursor:pointer;">' +
        '<strong class="tabular-nums" style="font-size:13px; color:' + (sel ? '#064e3b' : '#0f172a') + '; display:inline-flex; align-items:center; gap:5px;"><i data-lucide="trees" class="lucide-sm" style="color:' + (sel ? '#059669' : '#64748b') + ';"></i> #' + esc(p.tree_code || p.id) + '</strong></label>' +
        '<span style="font-size:10px; font-weight:800; padding:1px 6px; border-radius:6px; ' + hsStyle + '">' + esc(hs) + '</span></div>' +
        '<div style="font-size:11.5px; color:#475569; font-weight:700; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">' + esc(p.plant_type) + (p.plant_variety ? ' · ' + esc(p.plant_variety) : '') + '</div>' +
        '<div style="font-size:11px; color:#64748b; margin-top:6px; display:flex; justify-content:space-between; align-items:center; border-top:1px solid #f1f5f9; padding-top:6px; gap:4px; flex-wrap:wrap;">' +
        '<span style="min-width:0; overflow:hidden; text-overflow:ellipsis;">' + esc(p.location || 'Chưa gán vị trí') + '</span>' +
        '<div style="display:flex; gap:4px; align-items:center;">' + nfcBtn + qrCopyBtn +
        '<button type="button" data-action="qr" data-tree-id="' + esc(p.id) + '" class="btn btn-sm" title="Mã QR" style="padding:3px 7px; font-size:10.5px; background:#f8fafc; border:1px solid #cbd5e1; border-radius:5px; color:#0f172a; cursor:pointer;"><i data-lucide="qr-code" class="lucide-sm"></i></button>' +
        '<button type="button" data-action="edit-plant" data-tree-id="' + esc(p.id) + '" class="btn btn-sm" title="Chỉnh sửa" style="padding:3px 7px; font-size:10.5px; background:#f8fafc; border:1px solid #cbd5e1; border-radius:5px; color:#0284c7; cursor:pointer;"><i data-lucide="edit-3" class="lucide-sm"></i></button>' +
        '<button type="button" data-action="delete-plant" data-tree-id="' + esc(p.id) + '" data-tree-name="' + esc(p.plant_type || '') + '" class="btn btn-sm" title="Xóa" style="padding:3px 7px; font-size:10.5px; background:#fef2f2; border:1px solid #fca5a5; border-radius:5px; color:#dc2626; cursor:pointer;"><i data-lucide="trash-2" class="lucide-sm"></i></button>' +
        '</div></div></div>';
    }).join('');
    container.innerHTML = html;
    if (root.LucianCopy008 && typeof root.LucianCopy008.bind === 'function') root.LucianCopy008.bind(container);
    if (root.lucide && typeof root.lucide.createIcons === 'function') root.lucide.createIcons();
  }

  function scheduleBatchDeleteWithUndo(ids, opts) {
    if (!ids || !ids.length) return;
    if (typeof opts.confirmFn === 'function' && !opts.confirmFn('Xóa ' + ids.length + ' cây trồng đã chọn?')) return;
    selectedIds.clear();
    if (typeof opts.onOptimisticRemove === 'function') opts.onOptimisticRemove(ids);
    if (root.LucianBulk178 && typeof root.LucianBulk178.showUndo === 'function') {
      if (pendingDeleteTimer) { clearTimeout(pendingDeleteTimer); pendingDeleteTimer = null; }
      pendingDeleteTimer = setTimeout(function () { pendingDeleteTimer = null; if (typeof opts.onCommit === 'function') opts.onCommit(ids); }, 5500);
      root.LucianBulk178.showUndo('Đã xóa tạm ' + ids.length + ' cây trồng', function () {
        if (pendingDeleteTimer) { clearTimeout(pendingDeleteTimer); pendingDeleteTimer = null; }
        if (typeof opts.onUndo === 'function') opts.onUndo();
      });
      return;
    }
    if (typeof opts.onCommit === 'function') opts.onCommit(ids);
  }

  function clearSelection() {
    selectedIds.clear();
    if (root.LucianBulk178 && typeof root.LucianBulk178.clear === 'function') root.LucianBulk178.clear();
  }

  root.PBAdminDbCultivationMaster = { renderMasterPlantsList: renderMasterPlantsList, scheduleBatchDeleteWithUndo: scheduleBatchDeleteWithUndo, clearSelection: clearSelection };
})(typeof window !== 'undefined' ? window : globalThis);