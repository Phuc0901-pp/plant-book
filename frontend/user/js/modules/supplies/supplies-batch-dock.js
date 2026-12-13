(function (root) {
  var selectedIds = new Set();

  function renderSuppliesPager(container, page, totalPages, onChange) {
    if (!container) return null;
    var total = Math.max(1, Math.floor(Number(totalPages) || 1));
    var cur = Math.max(1, Math.min(total, Math.floor(Number(page) || 1)));
    if (total <= 1) {
      container.hidden = true;
      container.textContent = '';
      return null;
    }
    container.hidden = false;
    if (root.LucianPager449 && typeof root.LucianPager449.render === 'function') {
      return root.LucianPager449.render(container, {
        page: cur,
        totalPages: total,
        onChange: onChange
      });
    }
    container.textContent = '';
    var wrap = document.createElement('div');
    wrap.style.cssText = 'display:flex;align-items:center;gap:8px;';
    var prev = document.createElement('button');
    prev.type = 'button';
    prev.className = 'btn btn-secondary btn-sm';
    prev.textContent = 'Trang trước';
    prev.disabled = cur <= 1;
    prev.addEventListener('click', function () {
      if (typeof onChange === 'function' && cur > 1) onChange(cur - 1);
    });
    var label = document.createElement('span');
    label.className = 'tabular-nums';
    label.style.cssText = 'font-size:13px;font-weight:700;padding:4px 10px;';
    label.textContent = cur + ' / ' + total;
    var next = document.createElement('button');
    next.type = 'button';
    next.className = 'btn btn-secondary btn-sm';
    next.textContent = 'Trang sau';
    next.disabled = cur >= total;
    next.addEventListener('click', function () {
      if (typeof onChange === 'function' && cur < total) onChange(cur + 1);
    });
    wrap.appendChild(prev);
    wrap.appendChild(label);
    wrap.appendChild(next);
    container.appendChild(wrap);
    return wrap;
  }

  function isSupplySelected(id) {
    return selectedIds.has(String(id));
  }

  function toggleSupplySelection(id, checked) {
    var key = String(id);
    if (checked) selectedIds.add(key);
    else selectedIds.delete(key);
  }

  function setSuppliesSelection(ids, checked) {
    (ids || []).forEach(function (id) {
      toggleSupplySelection(id, checked);
    });
  }

  function clearSupplySelection() {
    selectedIds.clear();
  }

  function getSelectedSupplyIds() {
    return Array.from(selectedIds);
  }

  function pruneSelection(supplies) {
    var valid = new Set((supplies || []).map(function (s) { return String(s.id); }));
    Array.from(selectedIds).forEach(function (id) {
      if (!valid.has(id)) selectedIds.delete(id);
    });
  }

  function csvCell(val) {
    var s = String(val == null ? '' : val).replace(/"/g, '""');
    return '"' + s + '"';
  }

  function exportSuppliesCsv(rows, isFinanceRedacted) {
    if (!rows || !rows.length) return '';
    var header = isFinanceRedacted
      ? ['SKU', 'Ten vat tu', 'Hang muc', 'Ton kho', 'Don vi']
      : ['SKU', 'Ten vat tu', 'Hang muc', 'Ton kho', 'Don vi', 'Don gia'];
    var lines = [header.map(csvCell).join(',')];
    rows.forEach(function (sp) {
      var cols = ['VT-' + String(sp.id).padStart(3, '0'), sp.name || '', sp.category || '', sp.stock_quantity || 0, sp.unit || ''];
      if (!isFinanceRedacted) cols.push(sp.unit_price || 0);
      lines.push(cols.map(csvCell).join(','));
    });
    var csv = '\uFEFF' + lines.join('\r\n');
    if (typeof Blob !== 'undefined' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function' && document.createElement) {
      var blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'vat-tu-nong-nghiep.csv';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    }
    return csv;
  }

  function syncSupplyBulkDock(opts) {
    var o = opts || {};
    if (!root.LucianBulk178 || typeof root.LucianBulk178.update !== 'function') return;
    if (!o.canMutate) {
      root.LucianBulk178.update({ count: 0 });
      return;
    }
    var count = selectedIds.size;
    if (count <= 0) {
      root.LucianBulk178.update({ count: 0 });
      return;
    }
    var actions = [];
    if (typeof o.onExport === 'function') {
      actions.push({
        label: 'Xuất CSV',
        variant: 'primary',
        onClick: function () { o.onExport(getSelectedSupplyIds()); }
      });
    }
    if (typeof o.onBatchDelete === 'function') {
      actions.push({
        label: 'Xóa đã chọn',
        variant: 'danger',
        onClick: function () { o.onBatchDelete(getSelectedSupplyIds()); }
      });
    }
    root.LucianBulk178.update({
      count: count,
      label: count + ' vật tư đã chọn',
      actions: actions,
      onClear: function () {
        clearSupplySelection();
        if (typeof o.onClear === 'function') o.onClear();
      }
    });
  }

  function showBatchUndo(message, onUndo) {
    if (root.LucianBulk178 && typeof root.LucianBulk178.showUndo === 'function') {
      root.LucianBulk178.showUndo(message, onUndo);
    }
  }

  root.PBSuppliesBatch = {
    renderSuppliesPager: renderSuppliesPager,
    isSupplySelected: isSupplySelected,
    toggleSupplySelection: toggleSupplySelection,
    setSuppliesSelection: setSuppliesSelection,
    clearSupplySelection: clearSupplySelection,
    getSelectedSupplyIds: getSelectedSupplyIds,
    pruneSelection: pruneSelection,
    exportSuppliesCsv: exportSuppliesCsv,
    syncSupplyBulkDock: syncSupplyBulkDock,
    showBatchUndo: showBatchUndo
  };
})(typeof window !== 'undefined' ? window : globalThis);
