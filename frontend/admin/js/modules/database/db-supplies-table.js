(function (root) {
  var SUPPLIES_PAGE_SIZE = 25;

  function defaultEsc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function bindSupplyActions(host, ctx) {
    if (!host) return;
    host.__pbSupplyCtx = ctx;
    if (host.dataset && host.dataset.dbSupplyBound === '1') return;
    if (host.dataset) host.dataset.dbSupplyBound = '1';
    host.addEventListener('click', function (e) {
      if (e.target && e.target.closest && e.target.closest('[data-copy-text]')) return;
      var btn = e.target && e.target.closest ? e.target.closest('[data-supply-action]') : null;
      if (!btn) return;
      var c = host.__pbSupplyCtx || {}, id = Number(btn.getAttribute('data-supply-id')), act = btn.getAttribute('data-supply-action');
      if (act === 'view' && typeof c.onView === 'function') c.onView(id);
      else if (act === 'edit' && typeof c.onEdit === 'function') c.onEdit(id);
    });
  }

  function buildRowHtml(s, opts) {
    var esc = opts.esc, cat = s.category || s.type || 'Vật tư', cfg = opts.getCatCfg(cat);
    var priceVal = parseFloat(s.unit_price || s.package_price || 0);
    var priceDisplay = priceVal > 0 ? priceVal.toLocaleString('vi-VN') + ' đ' : '—';
    var isEndless = ['Nhân công', 'Tiền nước'].indexOf(cat) >= 0, qty = parseFloat(s.stock_quantity || s.quantity || 0);
    var totalAssetVal = (!isEndless && qty > 0 && priceVal > 0) ? (qty * priceVal).toLocaleString('vi-VN') + ' đ' : '—';
    var thumb = s.image_url
      ? '<img src="' + esc(s.image_url) + '" alt="' + esc(s.name) + '" data-supply-action="view" data-supply-id="' + esc(s.id) + '" style="width:46px; height:46px; object-fit:cover; border-radius:8px; border:1px solid #cbd5e1; cursor:pointer;">'
      : '<div data-supply-action="view" data-supply-id="' + esc(s.id) + '" style="width:46px; height:46px; border-radius:8px; background:' + cfg.bg + '; color:' + cfg.iconColor + '; display:flex; align-items:center; justify-content:center; font-size:20px; cursor:pointer;"><i data-lucide="' + cfg.icon + '" class="lucide-sm"></i></div>';
    return '<tr style="border-bottom:1px solid #f1f5f9;">' +
      '<td style="padding:12px 14px;">' + thumb + '</td>' +
      '<td style="padding:12px 14px; font-weight:700; color:#0f172a;"><button type="button" data-supply-action="view" data-supply-id="' + esc(s.id) + '" style="background:none;border:none;padding:0;font:inherit;font-weight:700;color:#0f172a;cursor:pointer;text-align:left;">' + esc(s.name) + '</button>' +
      '<div style="display:flex;align-items:center;gap:6px;margin-top:2px;"><span class="tabular-nums" style="font-size:10.5px;color:#64748b;font-family:monospace;">#' + esc(s.id) + '</span>' +
      '<button type="button" class="u008" data-copy-text="' + esc(s.id) + '" title="Sao chép ID vật tư" style="border:1px solid #cbd5e1;background:#f8fafc;color:#475569;border-radius:4px;padding:1px 5px;font-size:10px;cursor:pointer;"><i data-lucide="copy" class="lucide-xs"></i></button></div>' +
      (s.active_ingredient ? '<div style="font-size:11px; color:#047857; font-weight:600; margin-top:2px;">🧪 Hoạt chất: ' + esc(s.active_ingredient) + '</div>' : '') + '</td>' +
      '<td style="padding:12px 14px;"><span class="badge" style="background:' + cfg.bg + '; color:' + cfg.color + '; border:1px solid ' + cfg.border + '; font-weight:800; padding:4px 10px; border-radius:20px; font-size:11.5px; display:inline-flex; align-items:center; gap:5px;"><i data-lucide="' + cfg.icon + '" class="lucide-sm" style="color:' + cfg.iconColor + '"></i> ' + esc(cat) + '</span></td>' +
      '<td class="tabular-nums" style="padding:12px 14px;">' + opts.renderStockGauge(s.stock_quantity, s.unit, isEndless) + '</td>' +
      '<td class="tabular-nums" style="padding:12px 14px; font-weight:800; color:#059669;">' + priceDisplay + '</td>' +
      '<td class="tabular-nums" style="padding:12px 14px; font-weight:800; color:#0f172a;">' + totalAssetVal + '</td>' +
      '<td style="padding:12px 14px; font-size:12px; color:#64748b;">👤 ' + esc(s.creator_name || s.supplier || s.note || 'Admin') + '</td>' +
      '<td style="padding:12px 14px; text-align:center;"><div style="display:inline-flex; gap:6px;">' +
      '<button type="button" class="btn btn-primary btn-sm" data-supply-action="view" data-supply-id="' + esc(s.id) + '" style="padding:5px 10px; font-size:11.5px; font-weight:700;" title="Xem chi tiết"><i data-lucide="eye" class="lucide-sm"></i> Xem</button>' +
      '<button type="button" class="btn btn-secondary btn-sm" data-supply-action="edit" data-supply-id="' + esc(s.id) + '" style="padding:5px 10px; font-size:11.5px; font-weight:700;" title="Chỉnh sửa"><i data-lucide="edit-3" class="lucide-sm"></i> Sửa</button></div></td></tr>';
  }

  function buildGridCardHtml(s, opts) {
    var esc = opts.esc, cat = s.category || s.type || 'Vật tư', cfg = opts.getCatCfg(cat);
    var priceVal = parseFloat(s.unit_price || s.package_price || 0);
    var priceDisplay = priceVal > 0 ? priceVal.toLocaleString('vi-VN') + ' đ' : '—';
    var isEndless = ['Nhân công', 'Tiền nước'].indexOf(cat) >= 0;
    var thumb = s.image_url
      ? '<img src="' + esc(s.image_url) + '" alt="' + esc(s.name) + '" data-supply-action="view" data-supply-id="' + esc(s.id) + '" style="width:54px; height:54px; object-fit:cover; border-radius:10px; border:1px solid #cbd5e1; cursor:pointer;">'
      : '<div data-supply-action="view" data-supply-id="' + esc(s.id) + '" style="width:54px; height:54px; border-radius:10px; background:' + cfg.bg + '; color:' + cfg.iconColor + '; display:flex; align-items:center; justify-content:center; font-size:24px; cursor:pointer;"><i data-lucide="' + cfg.icon + '" class="lucide-sm"></i></div>';
    return '<div class="card" style="border-radius:14px; overflow:hidden; border:1.5px solid #e2e8f0; background:#ffffff; box-shadow:0 4px 12px rgba(0,0,0,0.03); display:flex; flex-direction:column; justify-content:space-between;"><div style="padding:16px;"><div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px; margin-bottom:12px;">' +
      '<span class="badge" style="background:' + cfg.bg + '; color:' + cfg.color + '; border:1px solid ' + cfg.border + '; font-weight:800; padding:3px 10px; border-radius:20px; font-size:11px; display:inline-flex; align-items:center; gap:4px;"><i data-lucide="' + cfg.icon + '" class="lucide-sm" style="color:' + cfg.iconColor + '"></i> ' + esc(cat) + '</span>' +
      '<span class="tabular-nums" style="font-size:14px; font-weight:800; color:#059669;">' + priceDisplay + '</span></div>' +
      '<div style="display:flex; gap:12px; align-items:center; margin-bottom:12px;">' + thumb +
      '<div style="flex:1;"><h4 data-supply-action="view" data-supply-id="' + esc(s.id) + '" style="margin:0 0 4px 0; font-size:14px; font-weight:800; color:#0f172a; line-height:1.3; cursor:pointer;">' + esc(s.name) + '</h4>' +
      '<div style="font-size:11.5px; color:#64748b;">👤 ' + esc(s.creator_name || s.supplier || 'Admin') + '</div></div></div>' +
      '<div class="tabular-nums" style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:10px; margin-top:8px;"><div style="font-size:11px; font-weight:700; color:#64748b; margin-bottom:4px;">Mức Tồn Kho</div>' + opts.renderStockGauge(s.stock_quantity, s.unit, isEndless) + '</div></div>' +
      '<div style="padding:10px 16px; background:#f8fafc; border-top:1px solid #e2e8f0; display:flex; justify-content:space-between; align-items:center;">' +
      '<button type="button" class="btn btn-secondary btn-sm" data-supply-action="view" data-supply-id="' + esc(s.id) + '" style="font-size:11.5px; font-weight:700; padding:4px 10px;"><i data-lucide="eye" class="lucide-sm"></i> Chi tiết</button>' +
      '<button type="button" class="btn btn-primary btn-sm" data-supply-action="edit" data-supply-id="' + esc(s.id) + '" style="font-size:11.5px; font-weight:700; padding:4px 10px;"><i data-lucide="edit-3" class="lucide-sm"></i> Sửa</button></div></div>';
  }

  function syncSuppliesPager(tableContainer, total, page, onPageChange) {
    var card = tableContainer ? tableContainer.parentElement : null;
    if (!card) return;
    var pagerBar = document.getElementById('db-supplies-pager-bar');
    var totalPages = Math.ceil(total / SUPPLIES_PAGE_SIZE) || 1;
    if (totalPages <= 1) { if (pagerBar) pagerBar.style.display = 'none'; return; }
    if (!pagerBar) {
      pagerBar = document.createElement('div');
      pagerBar.id = 'db-supplies-pager-bar';
      pagerBar.style.cssText = 'padding:12px 16px; border-top:1px solid #e2e8f0; background:#f8fafc; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;';
      pagerBar.innerHTML = '<span id="db-supplies-pager-summary" class="tabular-nums" style="font-size:12px; font-weight:700; color:#64748b;"></span><div id="db-supplies-pager-mount"></div>';
      card.appendChild(pagerBar);
    }
    pagerBar.style.display = 'flex';
    var start = (page - 1) * SUPPLIES_PAGE_SIZE + 1, end = Math.min(page * SUPPLIES_PAGE_SIZE, total);
    var sumEl = document.getElementById('db-supplies-pager-summary'), mountEl = document.getElementById('db-supplies-pager-mount');
    if (sumEl) sumEl.textContent = 'Hiển thị ' + start + ' - ' + end + ' / ' + total + ' vật tư';
    if (mountEl && root.LucianPager449 && typeof root.LucianPager449.render === 'function') root.LucianPager449.render(mountEl, { page: page, totalPages: totalPages, onChange: onPageChange });
  }

  function renderSuppliesTable(opts) {
    var tableContainer = document.getElementById('supplies-table-container'), gridContainer = document.getElementById('supplies-grid-container'), chartContainer = document.getElementById('supplies-chart-container'), tbody = document.getElementById('supplies-table-body');
    if (!tbody) return;
    if (tableContainer) tableContainer.classList.add('pb-table-scroll');
    var esc = opts.esc || defaultEsc, supplies = Array.isArray(opts.supplies) ? opts.supplies : [], mode = opts.mode || 'flat';
    if (mode === 'chart') {
      if (tableContainer) tableContainer.style.display = 'none';
      if (gridContainer) gridContainer.style.display = 'none';
      if (chartContainer) chartContainer.style.display = 'block';
      syncSuppliesPager(tableContainer, 0, 1);
      return;
    }
    if (chartContainer) chartContainer.style.display = 'none';
    if (supplies.length === 0) {
      if (tableContainer) tableContainer.style.display = 'block';
      if (gridContainer) gridContainer.style.display = 'none';
      tbody.innerHTML = '<tr><td colspan="8" class="empty-state" style="padding:40px; text-align:center; color:#94a3b8;"><i data-lucide="package-open" class="lucide-sm" style="font-size:36px; margin-bottom:10px; display:block;"></i>Kho vật tư hiện chưa có sản phẩm nào theo bộ lọc đã chọn.</td></tr>';
      syncSuppliesPager(tableContainer, 0, 1);
      if (root.lucide && typeof root.lucide.createIcons === 'function') root.lucide.createIcons();
      return;
    }
    var rowOpts = { esc: esc, getCatCfg: opts.getCatCfg, renderStockGauge: opts.renderStockGauge };
    var totalPages = Math.ceil(supplies.length / SUPPLIES_PAGE_SIZE) || 1;
    var curPage = Math.max(1, Math.min(totalPages, Number(opts.page) || 1));
    var paged = supplies.slice((curPage - 1) * SUPPLIES_PAGE_SIZE, curPage * SUPPLIES_PAGE_SIZE);
    if (mode === 'grid') {
      if (tableContainer) tableContainer.style.display = 'none';
      if (gridContainer) {
        bindSupplyActions(gridContainer, opts);
        gridContainer.style.display = 'grid';
        gridContainer.innerHTML = paged.map(function (s) { return buildGridCardHtml(s, rowOpts); }).join('');
      }
      syncSuppliesPager(tableContainer, supplies.length, curPage, opts.onPageChange);
      if (root.lucide && typeof root.lucide.createIcons === 'function') root.lucide.createIcons();
      return;
    }
    if (tableContainer) tableContainer.style.display = 'block';
    if (gridContainer) gridContainer.style.display = 'none';
    bindSupplyActions(tbody, opts);
    if (mode === 'flat') {
      tbody.innerHTML = paged.map(function (s) { return buildRowHtml(s, rowOpts); }).join('');
      syncSuppliesPager(tableContainer, supplies.length, curPage, opts.onPageChange);
    } else {
      syncSuppliesPager(tableContainer, 0, 1);
      var groups = {};
      supplies.forEach(function (s) {
        var key = mode === 'category' ? (s.category || s.type || 'Vật tư khác') : (s.creator_name || s.supplier || 'Mặc định trang trại');
        if (!groups[key]) groups[key] = [];
        groups[key].push(s);
      });
      tbody.innerHTML = Object.keys(groups).map(function (gName) {
        var items = groups[gName];
        var headerHtml = mode === 'category'
          ? (function () {
              var cfg = opts.getCatCfg(gName);
              return '<tr style="background:#f8fafc; border-top:2px solid ' + cfg.border + '; border-bottom:1.5px solid ' + cfg.border + ';"><td colspan="8" style="padding:10px 16px;"><div style="display:flex; align-items:center; justify-content:space-between;"><div style="display:flex; align-items:center; gap:8px;"><span style="width:24px; height:24px; border-radius:6px; background:' + cfg.bg + '; color:' + cfg.iconColor + '; display:inline-flex; align-items:center; justify-content:center; font-size:13px; border:1px solid ' + cfg.border + ';"><i data-lucide="' + cfg.icon + '" class="lucide-sm"></i></span><strong style="font-size:13px; color:' + cfg.color + '; font-weight:800;">NHÓM VẬT TƯ: ' + esc(gName).toUpperCase() + '</strong></div><span class="badge tabular-nums" style="background:#e2e8f0; color:#334155; font-weight:800; font-size:11px; padding:3px 10px; border-radius:12px;">' + items.length + ' sản phẩm</span></div></td></tr>';
            })()
          : '<tr style="background:#f0fdf4; border-top:2px solid #a7f3d0; border-bottom:1.5px solid #a7f3d0;"><td colspan="8" style="padding:10px 16px;"><div style="display:flex; align-items:center; justify-content:space-between;"><strong style="font-size:13px; color:#047857; font-weight:800;"><i data-lucide="home" class="lucide-sm"></i> NÔNG HỘ / TRANG TRẠI: ' + esc(gName).toUpperCase() + '</strong><span class="badge tabular-nums" style="background:#dcfce7; color:#15803d; font-weight:800; font-size:11px; padding:3px 10px; border-radius:12px;">' + items.length + ' vật tư khai báo</span></div></td></tr>';
        return headerHtml + items.map(function (s) { return buildRowHtml(s, rowOpts); }).join('');
      }).join('');
    }
    if (root.LucianCopy008 && typeof root.LucianCopy008.bind === 'function') root.LucianCopy008.bind(tbody);
    if (root.lucide && typeof root.lucide.createIcons === 'function') root.lucide.createIcons();
  }

  root.PBAdminDbSuppliesTable = { renderSuppliesTable: renderSuppliesTable };
})(typeof window !== 'undefined' ? window : globalThis);