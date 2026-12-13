(function (root) {
  function defaultEsc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function byId(id) { return document.getElementById(id); }
  function setHtml(id, html) { var el = byId(id); if (el) el.innerHTML = html; }
  function setText(id, text) { var el = byId(id); if (el) el.textContent = text; }

  var CAT_IDS = [
    ['erp-spent-fert', 'Bón phân'],
    ['erp-spent-pest', 'Phun thuốc'],
    ['erp-spent-water', 'Tiền nước'],
    ['erp-spent-labor', 'Nhân công']
  ];

  function buildEmptyOverview(isFinanceRedacted, cachedSupplies) {
    return {
      finance_redacted: isFinanceRedacted,
      total_stock_inflow: 0,
      current_stock_valuation: 0,
      sku_count: cachedSupplies ? cachedSupplies.length : 0,
      fertilizer_sku_count: 0,
      pesticide_sku_count: 0,
      total_spent: 0,
      usage_count: 0,
      category_spent: { 'Bón phân': 0, 'Phun thuốc': 0, 'Tiền nước': 0, 'Nhân công': 0 },
      category_usage_count: { 'Bón phân': 0, 'Phun thuốc': 0, 'Tiền nước': 0, 'Nhân công': 0 },
      total_revenue: 0,
      fruit_count: 0,
      harvest_weight: 0,
      harvest_count: 0,
      tree_breakdown: []
    };
  }

  function applyFallbackUsageSpent(data, cachedUsageLogs, farmId, year) {
    if (!Array.isArray(cachedUsageLogs) || cachedUsageLogs.length === 0) return data;
    var fbSpent = 0, fbCount = 0;
    var fbCats = { 'Bón phân': 0, 'Phun thuốc': 0, 'Tiền nước': 0, 'Nhân công': 0 };
    cachedUsageLogs.forEach(function (u) {
      var uDate = String(u.usage_date || u.created_at || '');
      var matchYear = !year || year === 'all' || uDate.indexOf(String(year)) === 0;
      var matchFarm = !farmId || farmId === 'all' || String(u.farm_id) === String(farmId) || !u.farm_id;
      if (matchYear && matchFarm) {
        var c = parseFloat(u.total_cost || (u.quantity * u.unit_price)) || 0;
        fbSpent += c;
        fbCount++;
        var cat = u.category || u.supply_category || 'Tiền nước';
        fbCats[cat] = (fbCats[cat] || 0) + c;
      }
    });
    if (fbSpent > 0) {
      data.total_spent = fbSpent;
      data.usage_count = fbCount;
      data.category_spent = fbCats;
    }
    return data;
  }

  function renderTreesBreakdown(trees, isRedacted, formatVND, esc) {
    var el = byId('erp-kpi-trees-breakdown');
    if (!el) return;
    if (!trees || trees.length === 0) {
      var msg = isRedacted ? 'Chưa có dữ liệu thu hoạch trên cây phụ trách' : 'Chưa có dữ liệu thu hoạch trong kỳ';
      el.innerHTML = '<div style="color:rgba(255,255,255,0.7); font-style:italic; display:flex; align-items:center; gap:5px;"><i data-lucide="inbox" class="lucide-xs" style="opacity:0.7;"></i> ' + msg + '</div>';
      return;
    }
    el.innerHTML = trees.slice(0, 5).map(function (t) {
      var val = isRedacted ? (Number((parseFloat(t.weight) || 0).toFixed(1)) + ' kg (' + (t.fruits || 0) + ' quả)') : formatVND(t.revenue);
      return '<div style="display:flex; justify-content:space-between; align-items:center;">' +
        '<span style="display:inline-flex; align-items:center; gap:4px;"><i data-lucide="trees" class="lucide-xs" style="color:#a7f3d0;"></i> ' + esc(t.tree_code) + ' <small style="opacity:0.8;">(' + esc(t.plant_type) + ')</small></span>' +
        '<strong class="tabular-nums" style="color:#ffffff;">' + val + '</strong></div>';
    }).join('');
  }

  function renderRedactedCockpit(data, cachedSupplies, rbac, esc) {
    var skuCount = parseInt(data.sku_count, 10) || (cachedSupplies ? cachedSupplies.length : 0);
    var usageCount = parseInt(data.usage_count, 10) || 0;
    var totalWeight = parseFloat(data.harvest_weight) || 0;
    var totalFruits = parseFloat(data.fruit_count) || 0;
    var harvestCount = parseInt(data.harvest_count, 10) || 0;
    var fertSkus = data.fertilizer_sku_count !== undefined ? data.fertilizer_sku_count : (cachedSupplies || []).filter(function (s) { return s.category === 'Bón phân'; }).length;
    var pestSkus = data.pesticide_sku_count !== undefined ? data.pesticide_sku_count : (cachedSupplies || []).filter(function (s) { return s.category === 'Phun thuốc'; }).length;

    setHtml('erp-card1-title', '<i data-lucide="package-check" class="lucide-sm" style="color: #38bdf8;"></i> DANH MỤC VẬT TƯ KỸ THUẬT');
    setText('erp-kpi-total-valuation', skuCount + ' mặt hàng');
    setText('erp-card1-sub', 'Vật tư phân bón & BVTV khả dụng thực địa');
    setHtml('erp-card1-footer-left', 'Phân bón: <strong style="color:#ffffff;">' + fertSkus + '</strong> · Thuốc BVTV: <strong style="color:#ffffff;">' + pestSkus + '</strong>');
    setText('erp-kpi-sku-count', 'Chuẩn VietGAP');

    var catCounts = data.category_usage_count || {};
    setHtml('erp-card2-title', '<i data-lucide="flask-conical" class="lucide-sm" style="color: #059669;"></i> ĐỊNH MỨC &amp; LƯỢT SỬ DỤNG VẬT TƯ');
    setText('erp-kpi-total-consumed', usageCount + ' đợt thực địa');
    setHtml('erp-kpi-usage-count', 'Đã ghi nhận chăm sóc: <strong>' + usageCount + '</strong> đợt canh tác');
    CAT_IDS.forEach(function (pair) { setText(pair[0], (catCounts[pair[1]] || 0) + ' đợt'); });
    setText('erp-scope-text-usage', rbac && rbac.viewPlantsScope === 'assigned' ? 'Thống kê trên các cây bạn phụ trách' : 'Thống kê kỹ thuật tại trang trại');

    setHtml('erp-card3-title', '<i data-lucide="trees" class="lucide-sm" style="color: #6ee7b7;"></i> SẢN LƯỢNG THU HOẠCH PHỤ TRÁCH');
    setText('erp-kpi-harvest-rev', Number(totalWeight.toFixed(1)) + ' kg');
    setHtml('erp-kpi-harvest-yield', 'Số trái thu hoạch: <strong>' + totalFruits.toLocaleString('vi-VN') + ' quả</strong> (' + harvestCount + ' đợt hái)');
    setText('erp-card3-breakdown-label', 'SẢN LƯỢNG THEO TỪNG CÂY:');
    var roiBadge = byId('erp-kpi-roi-badge');
    if (roiBadge) { roiBadge.innerHTML = 'VietGAP Kỹ Thuật'; roiBadge.style.background = '#dcfce7'; roiBadge.style.color = '#15803d'; }
    setText('erp-card3-net-label', 'Bảo mật Tài chính:');
    setHtml('erp-kpi-net-profit', '<span style="font-size:11.5px; background:rgba(255,255,255,0.18); padding:2px 8px; border-radius:6px; color:#fef08a;">Đã ẩn Doanh thu &amp; Chi phí</span>');
    renderTreesBreakdown(data.tree_breakdown || [], true, null, esc);
  }

  function renderFinancialCockpit(data, cachedSupplies, formatVND, esc) {
    var skuCount = parseInt(data.sku_count, 10) || (cachedSupplies ? cachedSupplies.length : 0);
    var usageCount = parseInt(data.usage_count, 10) || 0;
    var totalWeight = parseFloat(data.harvest_weight) || 0;
    var totalFruits = parseFloat(data.fruit_count) || 0;
    var totalInflow = parseFloat(data.total_stock_inflow) || 0;
    var curStockVal = parseFloat(data.current_stock_valuation) || 0;
    if (totalInflow === 0 && data.total_spent > 0) totalInflow = data.total_spent;

    setHtml('erp-card1-title', '<i data-lucide="warehouse" class="lucide-sm" style="color: #38bdf8;"></i> GIÁ TRỊ NHẬP KHO VẬT TƯ');
    setText('erp-kpi-total-valuation', formatVND(totalInflow));
    setText('erp-card1-sub', 'Tổng vốn mua hàng nhập vào trang trại');
    setHtml('erp-card1-footer-left', 'Tồn kho thực tế: <strong id="erp-kpi-current-stock-val" class="tabular-nums" style="color:#ffffff;">' + formatVND(curStockVal) + '</strong>');
    setText('erp-kpi-sku-count', skuCount + ' mặt hàng lưu kho');

    var totalSpent = parseFloat(data.total_spent) || 0;
    var catSpent = data.category_spent || {};
    setHtml('erp-card2-title', '<i data-lucide="flask-conical" class="lucide-sm" style="color: #059669;"></i> TIÊU HAO VẬT TƯ LŨY KẾ');
    setText('erp-kpi-total-consumed', formatVND(totalSpent));
    setHtml('erp-kpi-usage-count', 'Đã chiết xuất sử dụng: <strong>' + usageCount + '</strong> đợt canh tác');
    CAT_IDS.forEach(function (pair) { setText(pair[0], formatVND(catSpent[pair[1]] || 0)); });
    setText('erp-scope-text-usage', 'Hạch toán thực tế trên cây');

    var totalRev = parseFloat(data.total_revenue) || 0;
    var netProfit = (data && data.net_profit !== undefined && !isNaN(Number(data.net_profit))) ? Number(data.net_profit) : (totalRev - totalSpent);
    var roi = (data && data.roi_percentage !== undefined && !isNaN(Number(data.roi_percentage)))
      ? Number(data.roi_percentage)
      : (totalSpent > 0 ? Math.round(((netProfit / totalSpent) * 100) * 10) / 10 : (totalRev > 0 ? 100 : 0));

    setHtml('erp-card3-title', '<i data-lucide="badge-dollar-sign" class="lucide-sm" style="color: #6ee7b7;"></i> DOANH THU THU HOẠCH CÂY TRỒNG');
    setText('erp-kpi-harvest-rev', formatVND(totalRev));
    setHtml('erp-kpi-harvest-yield', 'Sản lượng: <strong>' + Number(totalWeight.toFixed(1)) + ' kg</strong> (' + totalFruits.toLocaleString('vi-VN') + ' quả)');
    setText('erp-card3-breakdown-label', 'ĐÓNG GÓP THEO TỪNG CÂY:');
    var roiBadge = byId('erp-kpi-roi-badge');
    if (roiBadge) {
      roiBadge.textContent = 'ROI: ' + (roi >= 0 ? '+' : '') + roi + '%';
      roiBadge.style.background = roi >= 0 ? '#fef08a' : '#fee2e2';
      roiBadge.style.color = roi >= 0 ? '#854d0e' : '#b91c1c';
    }
    setText('erp-card3-net-label', 'Lợi nhuận ròng (Net Profit):');
    var netEl = byId('erp-kpi-net-profit');
    if (netEl) { netEl.textContent = (netProfit >= 0 ? '+' : '') + formatVND(netProfit); netEl.style.color = netProfit >= 0 ? '#ffffff' : '#fca5a5'; }
    renderTreesBreakdown(data.tree_breakdown || [], false, formatVND, esc);
  }

  function renderCockpit(opts) {
    var o = opts || {};
    var esc = o.esc || defaultEsc;
    if (o.isFinanceRedacted || (o.data && o.data.finance_redacted)) {
      renderRedactedCockpit(o.data || {}, o.cachedSupplies, o.rbac, esc);
    } else {
      renderFinancialCockpit(o.data || {}, o.cachedSupplies, o.formatVND, esc);
    }
  }

  root.PBSuppliesCockpit = {
    buildEmptyOverview: buildEmptyOverview,
    applyFallbackUsageSpent: applyFallbackUsageSpent,
    renderCockpit: renderCockpit
  };
})(typeof window !== 'undefined' ? window : globalThis);