(function (root) {
  function ensureTableScrollWrapper(tbody) {
    var table = tbody && tbody.closest ? tbody.closest('table') : document.getElementById('supplies-list-table');
    if (!table) return null;
    var wrap = table.closest ? table.closest('.table-responsive') : table.parentElement;
    if (wrap && wrap.classList) wrap.classList.add('pb-table-scroll');
    return wrap;
  }

  function ensurePagerContainer(tbody) {
    var existing = document.getElementById('supplies-table-pager');
    if (existing) return existing;
    var wrap = ensureTableScrollWrapper(tbody);
    if (!wrap || !wrap.parentElement || !document.createElement) return null;
    var pager = document.createElement('div');
    pager.id = 'supplies-table-pager';
    pager.style.cssText = 'display:flex; justify-content:flex-end; align-items:center; padding:10px 20px; border-top:1px solid #e2e8f0; background:#ffffff;';
    pager.hidden = true;
    if (wrap.nextSibling) wrap.parentElement.insertBefore(pager, wrap.nextSibling);
    else wrap.parentElement.appendChild(pager);
    return pager;
  }

  function syncSelectAllCheckbox(tbody, pageRows, canMutate) {
    var table = tbody && tbody.closest ? tbody.closest('table') : document.getElementById('supplies-list-table');
    if (!table || !table.querySelector) return;
    var firstTh = table.querySelector('thead tr th');
    if (!firstTh) return;
    var existing = firstTh.querySelector('.supply-select-all-cb');
    if (!canMutate) { if (existing) existing.remove(); return; }
    if (!existing && document.createElement) {
      existing = document.createElement('input');
      existing.type = 'checkbox';
      existing.className = 'supply-select-all-cb';
      existing.title = 'Chọn tất cả trên trang';
      existing.style.cssText = 'margin-right:6px; cursor:pointer; accent-color:#059669; vertical-align:middle;';
      existing.addEventListener('change', function () {
        if (root.PBSuppliesBatch) root.PBSuppliesBatch.setSuppliesSelection(tbody.__pbPageIds || [], existing.checked);
        Array.prototype.forEach.call(tbody.querySelectorAll('.supply-row-checkbox'), function (cb) { cb.checked = existing.checked; });
        if (typeof tbody.__pbSyncDock === 'function') tbody.__pbSyncDock();
      });
      firstTh.insertBefore(existing, firstTh.firstChild);
    }
    if (existing) {
      var batch = root.PBSuppliesBatch;
      existing.checked = pageRows.length > 0 && pageRows.every(function (sp) { return batch && batch.isSupplySelected(sp.id); });
    }
  }

  function bindTableDelegation(tbody, opts) {
    tbody.__pbOpts = opts;
    if (tbody.__pbDelegated) return;
    tbody.__pbDelegated = true;
    tbody.addEventListener('click', function (e) {
      var target = e.target && e.target.closest ? e.target.closest('[data-action]') : null;
      if (!target) return;
      var o = tbody.__pbOpts || {}, action = target.getAttribute('data-action'), id = target.getAttribute('data-id');
      if (action === 'add-supply' && typeof o.onOpenSupplyModal === 'function') o.onOpenSupplyModal();
      else if (action === 'restock' && typeof o.onOpenRestockModal === 'function') o.onOpenRestockModal(id);
      else if (action === 'ledger' && typeof o.onOpenLedgerModal === 'function') o.onOpenLedgerModal(id);
      else if (action === 'edit' && typeof o.onOpenSupplyModal === 'function') o.onOpenSupplyModal(id);
      else if (action === 'delete' && typeof o.onDeleteSupply === 'function') o.onDeleteSupply(id);
      else if (action === 'lightbox' && typeof o.onOpenLightbox === 'function') o.onOpenLightbox(target.getAttribute('data-url'), 'image');
    });
    tbody.addEventListener('change', function (e) {
      var cb = e.target;
      if (!cb || !cb.classList || !cb.classList.contains('supply-row-checkbox')) return;
      if (root.PBSuppliesBatch) root.PBSuppliesBatch.toggleSupplySelection(cb.getAttribute('data-id'), cb.checked);
      if (typeof tbody.__pbSyncDock === 'function') tbody.__pbSyncDock();
    });
  }

  function renderSuppliesTable(supplies, opts) {
    var o = opts || {}, tbody = document.getElementById('supplies-table-body'), countLabel = document.getElementById('supplies-table-count-label');
    if (!tbody) return;
    ensureTableScrollWrapper(tbody);
    var rbac = o.rbac || {}, isRedacted = Boolean(o.isFinanceRedacted || rbac.isFinanceRedacted);
    var canMutate = !rbac.isCareWorker && !rbac.isReadonlyAuditor;
    var thP = document.getElementById('th-supply-unit-price'), thV = document.getElementById('th-supply-valuation');
    if (thP) thP.style.display = isRedacted ? 'none' : '';
    if (thV) thV.style.display = isRedacted ? 'none' : '';

    var pagerEl = ensurePagerContainer(tbody), batch = root.PBSuppliesBatch;
    bindTableDelegation(tbody, o);

    if (!supplies || supplies.length === 0) {
      tbody.__pbPageIds = [];
      tbody.innerHTML = '<tr><td colspan="' + (isRedacted ? 5 : 7) + '" class="empty-state" style="padding: 40px; text-align: center;">' +
        '<i data-lucide="package" class="lucide-sm" style="font-size:32px; color:var(--gray-300); margin-bottom:8px; display:block;"></i>' +
        'Không tìm thấy vật tư nào phù hợp với bộ lọc hiện tại.<br>' +
        (canMutate ? '<button type="button" class="btn btn-primary btn-sm" data-action="add-supply" style="margin-top:10px;"><i data-lucide="plus" class="lucide-sm"></i> Khai báo vật tư mới</button>' : '') +
        '</td></tr>';
      if (countLabel) countLabel.textContent = 'Hiển thị 0 mặt hàng';
      if (pagerEl && batch) batch.renderSuppliesPager(pagerEl, 1, 1);
      if (batch) batch.syncSupplyBulkDock({ canMutate: false });
      syncSelectAllCheckbox(tbody, [], canMutate);
      if (root.lucide && typeof root.lucide.createIcons === 'function') root.lucide.createIcons();
      return;
    }

    var pageSize = Math.max(1, Number(o.pageSize) || 20), totalPages = Math.max(1, Math.ceil(supplies.length / pageSize));
    var page = Math.max(1, Math.min(totalPages, Number(o.page) || 1)), start = (page - 1) * pageSize, end = Math.min(start + pageSize, supplies.length);
    var pageRows = supplies.slice(start, end);
    tbody.__pbPageIds = pageRows.map(function (s) { return s.id; });
    tbody.__pbSyncDock = function () {
      if (batch) {
        batch.syncSupplyBulkDock({
          canMutate: canMutate,
          onExport: o.onExportSelected,
          onBatchDelete: o.onBatchDelete,
          onClear: function () {
            Array.prototype.forEach.call(tbody.querySelectorAll('.supply-row-checkbox'), function (cb) { cb.checked = false; });
            syncSelectAllCheckbox(tbody, pageRows, canMutate);
          }
        });
      }
      syncSelectAllCheckbox(tbody, pageRows, canMutate);
    };

    if (countLabel) {
      countLabel.textContent = totalPages > 1 ? ('Hiển thị ' + (start + 1) + '-' + end + ' / ' + supplies.length + ' mặt hàng') : ('Hiển thị ' + supplies.length + ' mặt hàng');
    }
    tbody.innerHTML = pageRows.map(function (sp) {
      return root.PBSuppliesRow.buildSupplyRowHtml(sp, {
        esc: o.esc, formatVND: o.formatVND, isFinanceRedacted: isRedacted, canMutate: canMutate,
        isSelected: batch ? batch.isSupplySelected(sp.id) : false
      });
    }).join('');

    if (pagerEl && batch) batch.renderSuppliesPager(pagerEl, page, totalPages, o.onPageChange);
    tbody.__pbSyncDock();
    if (root.lucide && typeof root.lucide.createIcons === 'function') root.lucide.createIcons();
  }

  root.PBSuppliesTable = { renderSuppliesTable: renderSuppliesTable };
})(typeof window !== 'undefined' ? window : globalThis);