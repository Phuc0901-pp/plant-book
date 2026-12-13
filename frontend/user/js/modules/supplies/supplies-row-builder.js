(function (root) {
  function defaultEsc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function getSkuMeta(sp) {
    var map = {
      'Tiền nước': { prefix: 'NUOC-', pad: 2, icon: 'droplets', color: '#0284c7' },
      'Phun thuốc': { prefix: 'THUOC-', pad: 2, icon: 'spray-can', color: '#ea580c' },
      'Nhân công': { prefix: 'CONG-', pad: 2, icon: 'user-cog', color: '#8b5cf6' }
    };
    var cfg = map[sp.category] || { prefix: 'VT-', pad: 3, icon: 'flask-conical', color: '#059669' };
    return {
      sku: cfg.prefix + String(sp.id).padStart(cfg.pad, '0'),
      icon: cfg.icon,
      color: cfg.color
    };
  }

  function buildStockCellHtml(sp, isPermanent) {
    if (isPermanent) {
      return '<div><div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">' +
        '<span style="font-size:12.5px; font-weight:900; color:#0284c7;"><i data-lucide="infinity" class="lucide-sm"></i> Vô tận</span>' +
        '<span class="badge" style="background:#e0f2fe; color:#0369a1; font-size:10px; font-weight:800; border-radius:8px; padding:1px 6px;">Vĩnh cửu</span></div>' +
        '<div class="stock-level-bar" style="height:6px; background:#e2e8f0; border-radius:4px; overflow:hidden;">' +
        '<div style="width:100%; height:100%; background:linear-gradient(90deg, #38bdf8, #0284c7); border-radius:4px;"></div></div>' +
        '<div style="font-size:10.5px; color:#64748b; margin-top:4px;">Đo theo đồng hồ / công nhật</div></div>';
    }
    var stock = parseFloat(sp.stock_quantity) || 0;
    var pkgQty = parseFloat(sp.package_qty) || 1;
    var benchmark = Math.max(stock + (parseFloat(sp.total_used_qty) || 0), pkgQty);
    var pct = benchmark > 0 ? Math.min(100, Math.round((stock / benchmark) * 100)) : 0;
    var barColor = 'linear-gradient(90deg, #34d399, #10b981)';
    var badge = '<span class="badge" style="background:#dcfce7; color:#15803d; font-size:10px; font-weight:800; border-radius:8px; padding:1px 6px;"><i data-lucide="check" class="lucide-xs"></i> Còn hàng</span>';
    if (stock <= 0) {
      barColor = '#ef4444';
      badge = '<span class="badge" style="background:#fee2e2; color:#dc2626; font-size:10px; font-weight:800; border-radius:8px; padding:1px 6px; border:1px solid #fca5a5;"><i data-lucide="ban" class="lucide-xs"></i> HẾT HÀNG</span>';
    } else if (pct < 20) {
      barColor = 'linear-gradient(90deg, #f87171, #ef4444)';
      badge = '<span class="badge" style="background:#fff7ed; color:#ea580c; font-size:10px; font-weight:800; border-radius:8px; padding:1px 6px; border:1px solid #fed7aa;"><i data-lucide="alert-triangle" class="lucide-xs"></i> Sắp hết</span>';
    } else if (pct < 50) {
      barColor = 'linear-gradient(90deg, #fbbf24, #f59e0b)';
      badge = '<span class="badge" style="background:#fef3c7; color:#b45309; font-size:10px; font-weight:800; border-radius:8px; padding:1px 6px;"><i data-lucide="minus-circle" class="lucide-xs"></i> Mức TB</span>';
    }
    var pkgUnits = pkgQty > 0 ? (stock / pkgQty < 0.01 ? (stock / pkgQty).toFixed(4) : (stock / pkgQty).toFixed(3)) : stock;
    var stockDisplay = stock + ' ' + sp.unit;
    if (sp.unit === 'kg' && stock > 0 && stock % 1 !== 0) {
      var fullKg = Math.floor(stock);
      var remG = Math.round((stock - fullKg) * 1000);
      stockDisplay = Number(stock.toFixed(3)) + ' kg (' + (fullKg > 0 ? fullKg + ' kg ' : '') + remG + ' g)';
    } else if (stock > 0 && stock % 1 !== 0) {
      stockDisplay = Number(stock.toFixed(3)) + ' ' + sp.unit;
    }
    return '<div><div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">' +
      '<strong class="tabular-nums" style="font-size:13px; color:#0f172a;">' + stockDisplay + '</strong>' + badge + '</div>' +
      '<div class="stock-level-bar" style="height:6px; background:#e2e8f0; border-radius:4px; overflow:hidden;">' +
      '<div style="width:' + Math.max(4, pct) + '%; height:100%; background:' + barColor + '; border-radius:4px; transition:width 0.3s;"></div></div>' +
      '<div class="tabular-nums" style="font-size:11px; color:#64748b; margin-top:4px;">Tương đương: <strong>' + pkgUnits + '</strong> ' + (sp.package_unit || 'gói/bao') + '</div></div>';
  }

  function buildVietgapHtml(sp, esc) {
    if (sp.category === 'Phun thuốc') {
      return sp.active_ingredient
        ? '<span class="badge" style="background:#f5f3ff; color:#6d28d9; border:1px solid #ddd6fe; font-size:10.5px; font-weight:700; padding:3px 8px; border-radius:8px; display:inline-flex; align-items:center; gap:4px;" title="Hoạt chất: ' + esc(sp.active_ingredient) + '"><i data-lucide="shield-check" class="lucide-xs"></i> ' + esc(sp.active_ingredient) + '</span>'
        : '<span class="badge" style="background:#ecfdf5; color:#047857; border:1px solid #a7f3d0; font-size:10.5px; font-weight:700; padding:3px 8px; border-radius:8px; display:inline-flex; align-items:center; gap:4px;"><i data-lucide="check-circle-2" class="lucide-sm"></i> Đạt chuẩn</span>';
    }
    if (sp.category === 'Bón phân') {
      if (sp.fertilizer_composition) {
        return '<span class="badge" style="background:#f0fdf4; color:#15803d; border:1px solid #86efac; font-size:10.5px; font-weight:700; padding:3px 8px; border-radius:8px; display:inline-flex; align-items:center; gap:4px;" title="Thành phần: ' + esc(sp.fertilizer_composition) + '"><i data-lucide="sprout" class="lucide-xs"></i> ' + esc(sp.fertilizer_composition) + '</span>';
      }
      if (sp.fertilizer_type) {
        return '<span class="badge" style="background:#f0fdf4; color:#15803d; border:1px solid #86efac; font-size:10.5px; font-weight:700; padding:3px 8px; border-radius:8px; display:inline-flex; align-items:center; gap:4px;"><i data-lucide="check-circle-2" class="lucide-sm"></i> ' + esc(sp.fertilizer_type) + '</span>';
      }
      return '<span class="badge" style="background:#ecfdf5; color:#047857; border:1px solid #a7f3d0; font-size:10.5px; font-weight:700; padding:3px 8px; border-radius:8px; display:inline-flex; align-items:center; gap:4px;"><i data-lucide="check-circle-2" class="lucide-sm"></i> Đạt chuẩn</span>';
    }
    return '<span class="badge" style="background:#f8fafc; color:#64748b; border:1px solid #e2e8f0; font-size:10.5px; font-weight:700; padding:3px 8px; border-radius:8px; display:inline-flex; align-items:center; gap:4px;"><i data-lucide="check-circle-2" class="lucide-sm"></i> Đạt chuẩn</span>';
  }

  function buildActionsHtml(sp, isPermanent, canMutate) {
    var ledgerBtn = '<button type="button" class="btn btn-secondary btn-xs" data-action="ledger" data-id="' + sp.id + '" title="Xem sổ thẻ kho" style="padding:4px 8px; font-size:11.5px; font-weight:700; border-radius:6px;"><i data-lucide="bookmark" class="lucide-sm" style="color:#0284c7;"></i> Thẻ kho</button>';
    if (!canMutate) return ledgerBtn;
    var restockBtn = !isPermanent
      ? '<button type="button" class="btn btn-primary btn-xs" data-action="restock" data-id="' + sp.id + '" title="Nhập thêm hàng vào kho" style="padding:4px 8px; font-size:11.5px; font-weight:700; border-radius:6px; background:#059669; border-color:#059669;"><i data-lucide="truck" class="lucide-sm"></i> Nhập</button>'
      : '';
    return restockBtn + ledgerBtn +
      '<button type="button" class="btn btn-secondary btn-xs" data-action="edit" data-id="' + sp.id + '" title="Chỉnh sửa vật tư" style="padding:4px 8px; font-size:11.5px; border-radius:6px;"><i data-lucide="edit-3" class="lucide-sm"></i></button>' +
      '<button type="button" class="btn btn-danger btn-xs" data-action="delete" data-id="' + sp.id + '" title="Xóa vật tư" style="padding:4px 8px; font-size:11.5px; border-radius:6px;"><i data-lucide="trash-2" class="lucide-sm"></i></button>';
  }

  function buildSupplyRowHtml(sp, ctx) {
    var esc = ctx.esc || defaultEsc;
    var fmt = ctx.formatVND;
    var isPermanent = sp.category === 'Tiền nước' || sp.category === 'Nhân công';
    var priceLarge = parseFloat(sp.unit_price) || 0;
    var priceSmall = parseFloat(sp.unit_price_small) || (sp.package_qty > 0 ? priceLarge / sp.package_qty : priceLarge);
    var smallUnit = sp.unit === 'kg' ? 'g' : (sp.unit === 'lít' ? 'ml' : (sp.unit === 'm³' || sp.unit === 'm3' ? 'lít' : sp.unit));
    var stock = parseFloat(sp.stock_quantity) || 0;
    var pkgQty = parseFloat(sp.package_qty) || 1;
    var pkgPrice = parseFloat(sp.package_price) || (priceLarge * pkgQty);
    var valuation = isPermanent ? 0 : (stock * priceLarge);
    var meta = getSkuMeta(sp);
    var checkedAttr = ctx.isSelected ? ' checked' : '';
    var cbHtml = ctx.canMutate
      ? '<input type="checkbox" class="supply-row-checkbox" data-id="' + sp.id + '" aria-label="Chọn ' + esc(sp.name) + '" style="cursor:pointer; accent-color:#059669;"' + checkedAttr + '>'
      : '';
    var skuHtml = '<div style="display:flex; align-items:flex-start; gap:6px;">' + cbHtml +
      '<div style="display:flex; flex-direction:column; gap:3px;">' +
      '<span class="badge" style="background:#f1f5f9; color:#334155; font-family:monospace; font-weight:800; font-size:11px; border:1px solid #cbd5e1; width:fit-content;">' + meta.sku + '</span>' +
      '<span style="font-size:10px; font-weight:700; color:' + meta.color + '; display:inline-flex; align-items:center; gap:4px;"><i data-lucide="' + meta.icon + '" class="lucide-xs"></i> ' + esc(sp.category) + '</span>' +
      '</div></div>';

    var activeIng = sp.active_ingredient
      ? '<div style="font-size:11px; color:#047857; font-weight:600; margin-top:2px;"><i data-lucide="flask-round" class="lucide-sm"></i> Hoạt chất: ' + esc(sp.active_ingredient) + '</div>'
      : (sp.fertilizer_type ? '<div style="font-size:11px; color:#64748b; font-weight:600; margin-top:2px;">' + esc(sp.fertilizer_type) + '</div>' : '');
    var phiBadge = sp.phi_days && parseInt(sp.phi_days, 10) > 0
      ? '<div style="font-size:11px; color:#b45309; font-weight:700; margin-top:2px;"><i data-lucide="clock" class="lucide-xs"></i> Cách ly PHI: ' + sp.phi_days + ' ngày</div>'
      : '';
    var actor = sp.last_operator_name || sp.updated_by_name || sp.creator_name || 'Chủ trang trại';
    var updatedTime = root.PBSuppliesFmt ? root.PBSuppliesFmt.formatSupplyRealtimeVi(sp.updated_at || sp.created_at) : '';
    var imgHtml = sp.image_url
      ? '<img src="' + esc(sp.image_url) + '" data-action="lightbox" data-url="' + esc(sp.image_url) + '" style="width:42px; height:42px; border-radius:10px; object-fit:cover; border:1.5px solid #e2e8f0; box-shadow:0 2px 5px rgba(0,0,0,0.04); flex-shrink:0;" class="clickable" title="Xem ảnh bao bì">'
      : '<div style="width:42px; height:42px; border-radius:10px; background:#f8fafc; border:1.5px solid #e2e8f0; display:flex; align-items:center; justify-content:center; color:#94a3b8; font-size:18px; flex-shrink:0;"><i data-lucide="package" class="lucide-sm"></i></div>';

    var nameHtml = '<div style="display:flex; align-items:center; gap:10px;">' + imgHtml + '<div>' +
      '<strong style="font-size:13.5px; color:#0f172a; display:block;">' + esc(sp.name) + '</strong>' +
      '<div style="font-size:11.5px; color:#64748b; font-weight:600; margin-top:2px;">Quy cách: <span style="color:#334155; font-weight:700;">' + pkgQty + ' ' + esc(sp.package_unit || sp.unit) + '</span></div>' +
      activeIng + phiBadge +
      '<div style="font-size:11px; color:#0f766e; font-weight:700; margin-top:3px; display:flex; align-items:center; gap:4px;"><i data-lucide="user-check" class="lucide-xs"></i> Cập nhật: ' + esc(actor) + ' • Lúc: ' + esc(updatedTime) + '</div>' +
      '</div></div>';

    var priceTd = ctx.isFinanceRedacted ? '' : '<td class="tabular-nums" style="padding: 12px 14px;"><div>' +
      '<strong style="font-size:13px; color:#0f172a;">' + fmt(pkgPrice) + '</strong>' +
      '<div style="font-size:11px; color:#059669; font-weight:700; margin-top:2px;">' + fmt(priceLarge) + ' / ' + esc(sp.unit) + '</div>' +
      (!isPermanent && priceSmall > 0 ? '<div style="font-size:10.5px; color:#64748b; font-weight:600;">(' + (priceSmall < 1 ? priceSmall.toFixed(2) + 'đ' : fmt(priceSmall)) + ' / ' + esc(smallUnit) + ')</div>' : '') +
      '</div></td>';

    var valuationTd = ctx.isFinanceRedacted ? '' : '<td class="tabular-nums" style="padding: 12px 14px;">' +
      (isPermanent ? '<span style="font-size:12px; color:#64748b; font-style:italic;">Theo thực tế</span>' : '<strong style="font-size:13.5px; color:#0284c7;">' + fmt(valuation) + '</strong>') + '</td>';

    return '<tr style="border-bottom: 1px solid #e2e8f0; vertical-align: middle;">' +
      '<td style="padding: 12px 14px;">' + skuHtml + '</td>' +
      '<td style="padding: 12px 14px;">' + nameHtml + '</td>' +
      '<td class="tabular-nums" style="padding: 12px 14px;">' + buildStockCellHtml(sp, isPermanent) + '</td>' +
      priceTd + valuationTd +
      '<td style="padding: 12px 14px;">' + buildVietgapHtml(sp, esc) + '</td>' +
      '<td style="padding: 12px 14px; text-align: right; white-space: nowrap;"><div style="display: flex; gap: 4px; justify-content: flex-end; align-items: center;">' +
      buildActionsHtml(sp, isPermanent, ctx.canMutate) + '</div></td></tr>';
  }

  root.PBSuppliesRow = { buildSupplyRowHtml: buildSupplyRowHtml };
})(typeof window !== 'undefined' ? window : globalThis);
