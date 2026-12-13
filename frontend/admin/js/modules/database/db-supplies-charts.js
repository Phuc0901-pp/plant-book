(function (root) {
  var chartInstance = null;
  var CAT_CONFIGS = {
    'Bón phân': { color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.12)', icon: 'sprout' },
    'Phun thuốc': { color: '#8b5cf6', bg: 'rgba(139, 92, 246, 0.12)', icon: 'spray-can' },
    'Tiền nước': { color: '#3b82f6', bg: 'rgba(59, 130, 246, 0.12)', icon: 'droplets' },
    'Nhân công': { color: '#10b981', bg: 'rgba(16, 185, 129, 0.12)', icon: 'user-cog' },
    'Vật tư khác': { color: '#64748b', bg: 'rgba(100, 116, 139, 0.12)', icon: 'package' }
  };

  function defaultEsc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function updateSuppliesKPICards(supplies) {
    var totalCountEl = document.getElementById('kpi-supply-total-count');
    var totalValEl = document.getElementById('kpi-supply-total-value');
    var lowStockEl = document.getElementById('kpi-supply-low-stock');
    var catEl = document.getElementById('kpi-supply-categories');
    var totalValue = 0;
    var lowStockCount = 0;
    var catMap = {};
    (supplies || []).forEach(function (s) {
      var cat = s.category || s.type || 'Vật tư';
      catMap[cat] = (catMap[cat] || 0) + 1;
      var isEndless = ['Nhân công', 'Tiền nước'].indexOf(cat) >= 0;
      var qty = parseFloat(s.stock_quantity || s.quantity || 0);
      var price = parseFloat(s.unit_price || s.package_price || 0);
      if (!isNaN(qty) && !isNaN(price) && !isEndless && qty > 0 && price > 0) totalValue += qty * price;
      if (!isEndless && qty <= 5) lowStockCount++;
    });
    if (totalCountEl) { totalCountEl.classList.add('tabular-nums'); totalCountEl.textContent = (supplies || []).length; }
    if (totalValEl) { totalValEl.classList.add('tabular-nums'); totalValEl.textContent = totalValue > 0 ? totalValue.toLocaleString('vi-VN') + ' đ' : '0 đ'; }
    if (lowStockEl) { lowStockEl.classList.add('tabular-nums'); lowStockEl.textContent = lowStockCount; }
    if (catEl) { catEl.classList.add('tabular-nums'); catEl.textContent = Object.keys(catMap).length + ' Nhóm hàng'; }
  }

  function renderSupplyChipsBar(container, supplies, activeChip, getCatCfg, onSelect, escFn) {
    if (!container) return;
    var esc = escFn || defaultEsc;
    var counts = { all: supplies.length, low_stock: 0, endless: 0 };
    supplies.forEach(function (s) {
      var cat = s.category || s.type || 'Khác';
      counts[cat] = (counts[cat] || 0) + 1;
      var isEndless = ['Nhân công', 'Tiền nước'].indexOf(cat) >= 0;
      var qty = parseFloat(s.stock_quantity || s.quantity || 0);
      if (!isEndless && qty <= 5) counts.low_stock++;
      if (isEndless) counts.endless++;
    });
    var chips = [
      { id: 'all', label: 'Tất cả mặt hàng', icon: 'boxes', count: counts.all },
      { id: 'low_stock', label: 'Cảnh báo tồn thấp (≤ 5)', icon: 'alert-triangle', count: counts.low_stock, isAlert: true }
    ];
    Object.keys(counts).filter(function (k) { return ['all', 'low_stock', 'endless'].indexOf(k) === -1 && counts[k] > 0; }).forEach(function (cat) {
      var cfg = getCatCfg(cat);
      chips.push({ id: cat, label: cat, icon: cfg.icon, count: counts[cat] });
    });
    if (counts.endless > 0) chips.push({ id: 'endless', label: 'Dịch vụ & Vô hạn', icon: 'infinity', count: counts.endless });

    container.__pbSupplyChipSelect = onSelect;
    if (!container.dataset || container.dataset.dbSupplyChipsBound !== '1') {
      if (container.dataset) container.dataset.dbSupplyChipsBound = '1';
      container.addEventListener('click', function (e) {
        var btn = e.target && e.target.closest ? e.target.closest('[data-supply-chip]') : null;
        if (btn && typeof container.__pbSupplyChipSelect === 'function') container.__pbSupplyChipSelect(btn.getAttribute('data-supply-chip'));
      });
    }
    container.innerHTML = chips.map(function (c) {
      var act = activeChip === c.id;
      var style = act
        ? (c.isAlert ? 'background:#dc2626; color:#ffffff; border:1.5px solid #dc2626;' : 'background:#059669; color:#ffffff; border:1.5px solid #059669;')
        : (c.isAlert ? 'background:#fffafb; color:#dc2626; border:1.5px solid #fecaca;' : 'background:#ffffff; color:#475569; border:1.5px solid #cbd5e1;');
      return '<button type="button" data-supply-chip="' + esc(c.id) + '" style="padding:6px 12px; border-radius:20px; font-size:12px; font-weight:700; cursor:pointer; transition:all 0.15s ease; ' + style + ' display:inline-flex; align-items:center; gap:6px;"><i data-lucide="' + c.icon + '" class="lucide-sm"></i> ' + esc(c.label) + ' <span class="tabular-nums" style="opacity:0.85; font-size:11px;">(' + c.count + ')</span></button>';
    }).join('');
    if (root.lucide && typeof root.lucide.createIcons === 'function') root.lucide.createIcons();
  }

  function renderSupplyCostChart(cache, escFn) {
    var canvas = document.getElementById('db-supply-cost-chart');
    if (!canvas || typeof root.Chart === 'undefined') return null;
    var esc = escFn || defaultEsc;
    var year = parseInt((document.getElementById('db-supply-chart-year') && document.getElementById('db-supply-chart-year').value) || new Date().getFullYear(), 10);
    var selectedCat = (document.getElementById('db-supply-chart-cat') && document.getElementById('db-supply-chart-cat').value) || 'all';
    var months = ['Tháng 1', 'Tháng 2', 'Tháng 3', 'Tháng 4', 'Tháng 5', 'Tháng 6', 'Tháng 7', 'Tháng 8', 'Tháng 9', 'Tháng 10', 'Tháng 11', 'Tháng 12'];
    var totals = {
      'Bón phân': Array(12).fill(0),
      'Phun thuốc': Array(12).fill(0),
      'Tiền nước': Array(12).fill(0),
      'Nhân công': Array(12).fill(0),
      'Vật tư khác': Array(12).fill(0)
    };
    (cache || []).forEach(function (item) {
      if (!item.date && !item.usage_date && !item.created_at) return;
      var d = new Date(item.date || item.usage_date || item.created_at);
      if (!isNaN(d) && d.getFullYear() === year) {
        var cat = item.category || item.type || 'Vật tư khác';
        var norm = totals[cat] ? cat : 'Vật tư khác';
        totals[norm][d.getMonth()] += parseFloat(item.total || item.total_cost || (item.qty * item.price) || 0);
      }
    });
    var datasets = [];
    Object.keys(totals).forEach(function (cat) {
      if (selectedCat !== 'all' && selectedCat !== cat) return;
      var cfg = CAT_CONFIGS[cat];
      var totalYear = totals[cat].reduce(function (s, v) { return s + v; }, 0);
      if (selectedCat !== 'all' || totalYear > 0 || ['Bón phân', 'Phun thuốc', 'Tiền nước', 'Nhân công'].indexOf(cat) >= 0) {
        datasets.push({ label: cat, data: totals[cat], borderColor: cfg.color, backgroundColor: cfg.bg, borderWidth: 3, pointRadius: 5, pointHoverRadius: 7, pointBackgroundColor: cfg.color, tension: 0.35, fill: false });
      }
    });
    if (chartInstance) { chartInstance.destroy(); chartInstance = null; }
    chartInstance = new root.Chart(canvas, {
      type: 'line',
      data: { labels: months, datasets: datasets },
      options: {
        responsive: true,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { position: 'top', labels: { font: { size: 12, family: 'Inter', weight: '700' }, padding: 16, usePointStyle: true } },
          tooltip: {
            backgroundColor: '#0f172a', titleColor: '#f1f5f9', bodyColor: '#cbd5e1', borderColor: 'rgba(255,255,255,0.1)', borderWidth: 1, padding: 12,
            callbacks: { label: function (ctx) { return ' ' + ctx.dataset.label + ': ' + ctx.raw.toLocaleString('vi-VN') + ' ₫'; } }
          }
        },
        scales: {
          x: { grid: { color: 'rgba(0,0,0,0.04)' }, ticks: { font: { size: 12, family: 'Inter', weight: '600' }, color: '#64748b' } },
          y: { grid: { color: 'rgba(0,0,0,0.04)' }, ticks: { font: { size: 11, family: 'Inter' }, color: '#64748b', callback: function (v) { return v >= 1000000 ? (v / 1000000).toFixed(1) + 'M ₫' : (v >= 1000 ? (v / 1000).toFixed(0) + 'K ₫' : v + ' ₫'); } } }
        }
      }
    });
    var summary = document.getElementById('db-supply-chart-summary');
    if (summary) {
      summary.innerHTML = Object.keys(totals).map(function (cat) {
        var cfg = CAT_CONFIGS[cat];
        var totalYear = totals[cat].reduce(function (s, v) { return s + v; }, 0);
        return '<div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:14px; padding:16px; display:flex; align-items:center; gap:14px; box-shadow:0 2px 8px rgba(0,0,0,0.02);">' +
          '<div style="width:44px; height:44px; background:' + cfg.bg + '; border-radius:12px; display:flex; align-items:center; justify-content:center; flex-shrink:0;"><i data-lucide="' + cfg.icon + '" class="lucide-sm" style="color:' + cfg.color + '; font-size:18px;"></i></div>' +
          '<div><div style="font-size:11.5px; color:#64748b; font-weight:700; text-transform:uppercase; letter-spacing:0.04em;">' + esc(cat) + '</div><div class="tabular-nums" style="font-size:17px; font-weight:800; color:#0f172a; margin-top:2px;">' + totalYear.toLocaleString('vi-VN') + ' ₫</div></div></div>';
      }).join('');
      if (root.lucide && typeof root.lucide.createIcons === 'function') root.lucide.createIcons();
    }
    return chartInstance;
  }

  root.PBAdminDbSuppliesChart = {
    updateSuppliesKPICards: updateSuppliesKPICards,
    renderSupplyChipsBar: renderSupplyChipsBar,
    renderSupplyCostChart: renderSupplyCostChart
  };
})(typeof window !== 'undefined' ? window : globalThis);
