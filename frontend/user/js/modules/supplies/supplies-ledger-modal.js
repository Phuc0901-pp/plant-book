(function (root) {
  function defaultEsc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function populateLedgerModalHeader(sp, isFinanceRedacted, formatVND, escFn) {
    var esc = escFn || defaultEsc;
    var title = document.getElementById('ledger-modal-title');
    var subtitle = document.getElementById('ledger-modal-subtitle');
    if (title) title.innerHTML = '<i data-lucide="bookmark" class="lucide-sm" style="color:#38bdf8;"></i> Sổ Thẻ Kho: ' + esc(sp.name);
    if (subtitle) subtitle.textContent = 'Hạng mục: ' + sp.category + ' • Mã SKU: VT-' + String(sp.id).padStart(3, '0');

    var currentStock = parseFloat(sp.stock_quantity) || 0;
    var totalUsed = parseFloat(sp.total_used_qty) || 0;
    var unitPrice = parseFloat(sp.unit_price) || 0;
    var isPermanent = sp.category === 'Tiền nước' || sp.category === 'Nhân công';

    var curStockEl = document.getElementById('ledger-stat-current-stock');
    var totalUsedEl = document.getElementById('ledger-stat-total-used');
    if (curStockEl) curStockEl.textContent = isPermanent ? 'Vô tận' : (currentStock + ' ' + sp.unit);
    if (totalUsedEl) {
      totalUsedEl.textContent = isFinanceRedacted
        ? (totalUsed + ' ' + sp.unit)
        : (totalUsed + ' ' + sp.unit + ' (' + formatVND(sp.total_spent || 0) + ')');
    }

    var valEl = document.getElementById('ledger-stat-valuation');
    var valCard = valEl && valEl.closest ? valEl.closest('.stat-card') : null;
    var valLabel = valCard && valCard.querySelector ? valCard.querySelector('.stat-label') : null;
    if (isFinanceRedacted) {
      if (valLabel) valLabel.textContent = 'QUY CÁCH ĐÓNG GÓI';
      if (valEl) valEl.textContent = sp.package_size ? (sp.package_size + ' (' + sp.package_qty + ' ' + (sp.package_unit || sp.unit) + ')') : 'Chuẩn thực địa';
    } else {
      if (valLabel) valLabel.textContent = 'ƯỚC TÍNH VỐN TỒN';
      if (valEl) valEl.textContent = isPermanent ? 'Theo thực tế' : formatVND(currentStock * unitPrice);
    }
  }

  function buildLedgerTimelineHtml(sp, supplyUsages, isFinanceRedacted, formatVND, escFn) {
    var esc = escFn || defaultEsc;
    var fmtTime = root.PBSuppliesFmt ? root.PBSuppliesFmt.formatSupplyRealtimeVi : function (v) { return String(v || ''); };
    var currentStock = parseFloat(sp.stock_quantity) || 0;
    var isPermanent = sp.category === 'Tiền nước' || sp.category === 'Nhân công';
    var createdDate = fmtTime(sp.updated_at || sp.created_at);
    var ledgerActor = sp.last_operator_name || sp.updated_by_name || sp.creator_name || 'Chủ trang trại';

    var html = '<div class="stock-timeline" style="display:flex; flex-direction:column; gap:14px; position:relative; padding-left:24px; border-left:2px solid #e2e8f0; margin-left:10px;">';
    html += '<div class="stock-timeline-item" style="position:relative;">' +
      '<div style="position:absolute; left:-31px; top:2px; width:14px; height:14px; border-radius:50%; background:#10b981; border:3px solid #fff; box-shadow:0 0 0 2px #10b981;"></div>' +
      '<div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:10px 14px;">' +
      '<div style="display:flex; justify-content:space-between; align-items:center;">' +
      '<strong style="color:#059669; font-size:13px;"><i data-lucide="flag" class="lucide-sm"></i> Khai báo &amp; Nhập kho (' + esc(sp.name) + ')</strong>' +
      '<span class="tabular-nums" style="font-size:11.5px; color:#64748b; font-weight:600;">' + esc(createdDate) + '</span></div>' +
      '<div class="tabular-nums" style="font-size:12px; color:#334155; margin-top:4px;">Số lượng: <strong style="color:#059669;">+' + sp.package_qty + ' ' + esc(sp.package_unit || sp.unit) + '</strong>' +
      (isFinanceRedacted ? '' : (' • Đơn giá: <strong>' + formatVND(sp.package_price) + '</strong>')) + '</div>' +
      '<div style="font-size:11.5px; color:#0f766e; font-weight:700; margin-top:3px;">Người thực hiện: ' + esc(ledgerActor) + ' • Thời gian thực: ' + esc(createdDate) + '</div>' +
      (sp.note ? ('<div style="font-size:11.5px; color:#64748b; margin-top:2px;">Ghi chú: ' + esc(sp.note) + '</div>') : '') +
      '</div></div>';

    (supplyUsages || []).forEach(function (u) {
      var uDate = u.usage_date ? new Date(u.usage_date).toLocaleDateString('vi-VN') : '—';
      var targetTree = u.tree_code ? ('Cây #' + u.tree_code + ' (' + (u.plant_type || 'Cây trồng') + ')') : (u.farm_name ? ('Toàn vườn (' + u.farm_name + ')') : 'Toàn vườn');
      html += '<div class="stock-timeline-item" style="position:relative;">' +
        '<div style="position:absolute; left:-31px; top:2px; width:14px; height:14px; border-radius:50%; background:#dc2626; border:3px solid #fff; box-shadow:0 0 0 2px #dc2626;"></div>' +
        '<div style="background:#fff; border:1px solid #fecaca; border-radius:10px; padding:10px 14px; box-shadow:0 2px 4px rgba(220,38,38,0.02);">' +
        '<div style="display:flex; justify-content:space-between; align-items:center;">' +
        '<strong style="color:#dc2626; font-size:13px;"><i data-lucide="upload" class="lucide-sm"></i> Xuất dùng chăm sóc cây</strong>' +
        '<span class="tabular-nums" style="font-size:11.5px; color:#64748b; font-weight:600;">' + esc(uDate) + '</span></div>' +
        '<div style="font-size:12.5px; color:#1e293b; margin-top:4px; display:flex; justify-content:space-between; align-items:center;">' +
        '<span>Đối tượng: <strong>' + esc(targetTree) + '</strong></span>' +
        '<span class="tabular-nums" style="color:#dc2626; font-weight:800;">-' + u.quantity + ' ' + esc(sp.unit) + (isFinanceRedacted ? '' : (' (' + formatVND(u.total_cost || 0) + ')')) + '</span></div>' +
        (u.note ? ('<div style="font-size:11.5px; color:#64748b; margin-top:2px;">Ghi chú: ' + esc(u.note) + '</div>') : '') +
        '</div></div>';
    });

    html += '<div class="stock-timeline-item" style="position:relative;">' +
      '<div style="position:absolute; left:-31px; top:2px; width:14px; height:14px; border-radius:50%; background:#0284c7; border:3px solid #fff; box-shadow:0 0 0 2px #0284c7;"></div>' +
      '<div style="background:linear-gradient(135deg, #eff6ff, #f8fafc); border:1.5px solid #bfdbfe; border-radius:10px; padding:10px 14px;">' +
      '<div style="display:flex; justify-content:space-between; align-items:center;">' +
      '<strong style="color:#0369a1; font-size:13px;"><i data-lucide="package" class="lucide-sm"></i> Tồn kho cuối kỳ thời gian thực</strong>' +
      '<span class="badge" style="background:#0284c7; color:#fff; font-size:10.5px; font-weight:800;">Hiện tại</span></div>' +
      '<div class="tabular-nums" style="font-size:13px; font-weight:800; color:#0f172a; margin-top:4px;">Số lượng còn: <span style="color:#059669;">' +
      (isPermanent ? 'Vô tận' : (currentStock + ' ' + esc(sp.unit))) + '</span></div>' +
      '</div></div></div>';
    return html;
  }

  root.PBSuppliesLedgerModal = {
    populateLedgerModalHeader: populateLedgerModalHeader,
    buildLedgerTimelineHtml: buildLedgerTimelineHtml
  };
})(typeof window !== 'undefined' ? window : globalThis);
