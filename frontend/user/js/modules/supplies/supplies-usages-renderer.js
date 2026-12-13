(function (root) {
  function defaultEsc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function groupUsagesByDate(pageLogs) {
    var grouped = {};
    pageLogs.forEach(function (item) {
      var dObj = new Date(item.usage_date || item.created_at);
      var key = !isNaN(dObj.getTime())
        ? dObj.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })
        : 'Khác / Chưa rõ ngày';
      if (!grouped[key]) grouped[key] = [];
      grouped[key].push(item);
    });
    return grouped;
  }

  function aggregateCategorySupplies(catItems) {
    var agg = {};
    catItems.forEach(function (l) {
      var key = (l.supply_name || ('Supply_' + (l.supply_id || '0'))).trim();
      if (!agg[key]) {
        agg[key] = { supply_name: l.supply_name || 'Vật tư', unit: l.unit || 'đơn vị', unit_price: l.unit_price || 0, total_quantity: 0, total_cost: 0, ids: [], targets: [], notes: [] };
      }
      var grp = agg[key], qty = parseFloat(l.quantity) || 0;
      grp.total_quantity += qty;
      grp.total_cost += parseFloat(l.total_cost || (qty * l.unit_price)) || 0;
      if (l.id) grp.ids.push(l.id);
      var tgt = l.plant_id ? ('Cây #' + (l.tree_code || l.plant_id)) : 'Toàn vườn';
      var full = l.farm_name ? (tgt + ' (' + l.farm_name + ')') : tgt;
      if (grp.targets.indexOf(full) < 0) grp.targets.push(full);
      if (l.note && grp.notes.indexOf(l.note) < 0) grp.notes.push(l.note);
    });
    return Object.keys(agg).map(function (k) { return agg[k]; });
  }

  function buildUsageGroupCardHtml(grp, isRedacted, canDelete, fmt, esc) {
    var qtyStr = parseFloat(grp.total_quantity.toFixed(4));
    var targetsStr = grp.targets.length === 1 ? grp.targets[0] : (grp.targets.length <= 4 ? grp.targets.join(', ') : ('Áp dụng cho ' + grp.targets.length + ' cây trồng / khu vực'));
    var notesStr = grp.notes.join('; ');
    var costBadge = isRedacted
      ? '<div class="tabular-nums" style="font-size:13px; font-weight:800; color:#0284c7; background:#f0f9ff; padding:6px 14px; border-radius:10px; border:1px solid #bae6fd;">' + qtyStr + ' ' + esc(grp.unit) + '</div>'
      : '<div class="tabular-nums" style="font-size:15px; font-weight:900; color:#047857; background:#ecfdf5; padding:6px 14px; border-radius:10px; border:1px solid #a7f3d0; box-shadow:0 2px 6px rgba(4,120,87,0.06);">' + fmt(grp.total_cost) + '</div>';
    var delBtn = canDelete
      ? '<button type="button" class="btn btn-danger btn-xs" data-action="delete-usage-group" data-delete-ids="' + esc(JSON.stringify(grp.ids)) + '" title="Xóa đợt tiêu hao" style="padding:6px 10px;"><i data-lucide="trash-2" class="lucide-sm"></i></button>'
      : '';
    return '<div style="background:#ffffff; border:1px solid #e2e8f0; border-radius:10px; padding:12px 14px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">' +
      '<div><div style="font-size:13.5px; font-weight:800; color:#0f172a; display:flex; align-items:center; gap:8px;">' + esc(grp.supply_name) +
      (grp.ids.length > 1 ? '<span style="background:#eff6ff; color:#2563eb; font-size:11px; font-weight:700; padding:2px 8px; border-radius:10px;">Gom ' + grp.ids.length + ' đợt</span>' : '') + '</div>' +
      '<div class="tabular-nums" style="font-size:12px; color:#475569; margin-top:3px;">Tổng số lượng dùng: <strong style="color:#047857;">' + qtyStr + ' ' + esc(grp.unit) + '</strong>' +
      (isRedacted ? '' : (' · Đơn giá: <strong>' + fmt(grp.unit_price) + '</strong>')) + '</div>' +
      '<div style="font-size:11.5px; color:#64748b; margin-top:3px; display:flex; align-items:center; gap:12px; flex-wrap:wrap;">' +
      '<span><i data-lucide="home" class="lucide-sm" style="color:#059669;"></i> ' + esc(targetsStr) + '</span>' +
      (notesStr ? ('<span><i data-lucide="sticky-note" class="lucide-sm" style="color:#eab308;"></i> <em>' + esc(notesStr) + '</em></span>') : '') +
      '</div></div><div style="display:flex; align-items:center; gap:12px;">' + costBadge + delBtn + '</div></div>';
  }

  function bindUsagesDelegation(container, onDeleteGroup) {
    container.__pbDeleteGroup = onDeleteGroup;
    if (container.__pbUsagesBound) return;
    container.__pbUsagesBound = true;
    container.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('[data-action="delete-usage-group"]') : null;
      if (!btn) return;
      var raw = btn.getAttribute('data-delete-ids');
      if (!raw || typeof container.__pbDeleteGroup !== 'function') return;
      try { container.__pbDeleteGroup(JSON.parse(raw)); } catch (_) {}
    });
  }

  function renderSupplyUsagesPage(opts) {
    var o = opts || {};
    var container = document.getElementById('supplies-usages-grouped-container');
    var pagEl = document.getElementById('supplies-usages-pagination');
    if (!container) return 1;
    var logs = o.logs || [], esc = o.esc || defaultEsc, fmt = o.formatVND;
    var getCatBadge = o.getCategoryBadge || (root.PBSuppliesFmt && root.PBSuppliesFmt.getCategoryBadge) || function (c) { return esc(c); };
    bindUsagesDelegation(container, o.onDeleteGroup);

    if (logs.length === 0) {
      container.innerHTML = '<div class="empty-state" style="padding:40px; background:#ffffff; border-radius:14px; border:1px solid #e2e8f0; text-align:center;">' +
        '<i data-lucide="package" class="lucide-sm" style="font-size:36px; color:#94a3b8; margin-bottom:10px;"></i>' +
        '<p style="font-size:14px; font-weight:700; color:#475569;">Chưa có đợt tiêu hao vật tư nào được ghi nhận.</p></div>';
      if (pagEl) pagEl.innerHTML = '';
      if (root.lucide && typeof root.lucide.createIcons === 'function') root.lucide.createIcons();
      return 1;
    }

    var rbac = o.rbac || {}, isRedacted = Boolean(rbac.isFinanceRedacted), canDelete = Boolean(rbac.isFarmOwner || rbac.isManager);
    var pageSize = Math.max(1, Number(o.pageSize) || 20), totalLogs = logs.length, totalPages = Math.ceil(totalLogs / pageSize) || 1;
    var curPage = Math.max(1, Math.min(totalPages, Number(o.page) || 1));
    var startIdx = (curPage - 1) * pageSize, endIdx = Math.min(startIdx + pageSize, totalLogs);
    var groupedByDate = groupUsagesByDate(logs.slice(startIdx, endIdx));

    container.innerHTML = Object.keys(groupedByDate).map(function (dateStr) {
      var dayItems = groupedByDate[dateStr];
      var dayCost = dayItems.reduce(function (s, i) { return s + (parseFloat(i.total_cost || (i.quantity * i.unit_price)) || 0); }, 0);
      var byCat = {};
      dayItems.forEach(function (it) { var c = it.category || 'Vật tư khác'; if (!byCat[c]) byCat[c] = []; byCat[c].push(it); });
      var catBlocks = Object.keys(byCat).map(function (catName) {
        var catItems = byCat[catName];
        var catCost = catItems.reduce(function (s, i) { return s + (parseFloat(i.total_cost || (i.quantity * i.unit_price)) || 0); }, 0);
        var rowsHtml = aggregateCategorySupplies(catItems).map(function (g) { return buildUsageGroupCardHtml(g, isRedacted, canDelete, fmt, esc); }).join('');
        return '<div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; padding:12px 14px;">' +
          '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; padding-bottom:6px; border-bottom:1px dashed #cbd5e1; flex-wrap:wrap; gap:8px;">' +
          '<div>' + getCatBadge(catName) + '</div><span class="tabular-nums" style="font-size:12.5px; font-weight:800; color:#047857;">' +
          (isRedacted ? ('Tổng: ' + catItems.length + ' lượt áp dụng') : ('Tổng loại: ' + fmt(catCost))) + '</span></div>' +
          '<div style="display:flex; flex-direction:column; gap:8px;">' + rowsHtml + '</div></div>';
      }).join('');
      var dayBadge = isRedacted
        ? '<span style="background:rgba(56,189,248,0.2); color:#7dd3fc; font-size:12px; font-weight:800; padding:4px 12px; border-radius:20px; display:inline-flex; align-items:center; gap:4px;"><i data-lucide="clipboard-list" class="lucide-xs"></i> Nhật ký kỹ thuật</span>'
        : '<span class="tabular-nums" style="background:#059669; color:#ffffff; font-size:13px; font-weight:800; padding:4px 12px; border-radius:20px; display:inline-flex; align-items:center; gap:4px;"><i data-lucide="badge-dollar-sign" class="lucide-xs"></i> ' + fmt(dayCost) + '</span>';
      return '<div style="background:#ffffff; border:1.5px solid #e2e8f0; border-radius:16px; margin-bottom:20px; overflow:hidden; box-shadow:0 4px 14px rgba(0,0,0,0.03);">' +
        '<div style="background:linear-gradient(135deg, #0f172a, #1e293b); color:#ffffff; padding:12px 18px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">' +
        '<div style="font-size:14px; font-weight:800; display:flex; align-items:center; gap:8px;"><i data-lucide="calendar-check" class="lucide-sm" style="color:#10b981;"></i> Ngày ' + esc(dateStr) + '</div>' +
        '<div style="display:flex; gap:10px; align-items:center;"><span class="badge tabular-nums" style="background:rgba(255,255,255,0.15); color:#ffffff; font-size:11.5px; font-weight:700;">' + dayItems.length + ' mục tiêu hao</span>' + dayBadge + '</div></div>' +
        '<div style="padding:16px; display:flex; flex-direction:column; gap:14px;">' + catBlocks + '</div></div>';
    }).join('');

    if (pagEl) {
      pagEl.innerHTML = '<div class="tabular-nums" style="font-size:13px; font-weight:600; color:#64748b; display:flex; align-items:center; gap:6px;">' +
        '<i data-lucide="clipboard-check" class="lucide-sm" style="color:var(--green)"></i> Hiển thị <strong>' + (startIdx + 1) + ' - ' + endIdx + '</strong> / Tổng <strong>' + totalLogs + '</strong> đợt tiêu hao</div>' +
        '<div id="supplies-usages-lucian-pager"></div>';
      var pagerHost = document.getElementById('supplies-usages-lucian-pager');
      if (pagerHost && root.PBSuppliesBatch) root.PBSuppliesBatch.renderSuppliesPager(pagerHost, curPage, totalPages, o.onPageChange);
    }
    if (root.lucide && typeof root.lucide.createIcons === 'function') root.lucide.createIcons();
    return curPage;
  }

  root.PBSuppliesUsages = { renderSupplyUsagesPage: renderSupplyUsagesPage };
})(typeof window !== 'undefined' ? window : globalThis);