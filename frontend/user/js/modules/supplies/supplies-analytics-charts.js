(function (root) {
  function defaultEsc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function renderCostHeatmap(breakdown, grandTotal, formatVND, escFn) {
    var container = document.getElementById('supplies-cost-heatmap-container');
    if (!container) return;
    var esc = escFn || defaultEsc;
    if (!breakdown || breakdown.length === 0) {
      container.innerHTML = '<div style="text-align:center; padding:32px 16px; color:var(--text-muted); background:#f8fafc; border-radius:12px; border:1px dashed #cbd5e1;">' +
        '<i data-lucide="trending-up" class="lucide-sm" style="font-size:28px; color:#cbd5e1; margin-bottom:8px; display:block;"></i>' +
        'Chưa có dữ liệu tiêu hao chi phí trong khoảng thời gian này.</div>';
      if (root.lucide && typeof root.lucide.createIcons === 'function') root.lucide.createIcons();
      return;
    }

    var periodCostsMap = new Map();
    breakdown.forEach(function (row) {
      var label = row.period_label || 'Khác';
      var cost = parseFloat(row.total_cost) || 0;
      periodCostsMap.set(label, (periodCostsMap.get(label) || 0) + cost);
    });
    var entries = Array.from(periodCostsMap.entries());
    if (entries.length === 0) return;

    var labels = entries.map(function (e) { return e[0]; });
    var values = entries.map(function (e) { return e[1]; });
    var maxVal = Math.max.apply(null, values.concat([100]));

    var svgW = 800, svgH = 220, padX = 55, padTop = 25, padBot = 35;
    var chartW = svgW - padX * 2;
    var chartH = svgH - padTop - padBot;
    var points = values.map(function (val, idx) {
      var x = padX + (entries.length > 1 ? (idx / (entries.length - 1)) * chartW : chartW / 2);
      var y = padTop + chartH - (val / maxVal) * chartH;
      return { x: x, y: y, val: val, label: labels[idx] };
    });

    var lineD = points.reduce(function (acc, p, idx) {
      return idx === 0 ? ('M ' + p.x + ' ' + p.y) : (acc + ' L ' + p.x + ' ' + p.y);
    }, '');
    var areaD = lineD + ' L ' + points[points.length - 1].x + ' ' + (padTop + chartH) + ' L ' + points[0].x + ' ' + (padTop + chartH) + ' Z';

    var gridLines = [0, 0.33, 0.66, 1].map(function (r) {
      var y = padTop + chartH - r * chartH;
      var v = r * maxVal;
      var lbl = r === 0 ? '0' : (v >= 1e6 ? ((v / 1e6).toFixed(1) + 'M') : ((v / 1e3).toFixed(0) + 'K'));
      return '<line x1="' + padX + '" y1="' + y + '" x2="' + (svgW - padX) + '" y2="' + y + '" stroke="#e2e8f0" stroke-dasharray="4,4" stroke-width="1" />' +
        '<text x="' + (padX - 8) + '" y="' + (y + 3) + '" font-size="10" fill="#94a3b8" text-anchor="end" font-weight="600">' + lbl + '</text>';
    }).join('');

    var dotsSvg = points.map(function (p) {
      return '<g class="chart-point-group" style="cursor:pointer;">' +
        '<circle cx="' + p.x + '" cy="' + p.y + '" r="5" fill="#22c55e" stroke="#ffffff" stroke-width="2.5">' +
        '<title>' + esc(p.label) + ': ' + formatVND(p.val) + '</title></circle>' +
        '<text x="' + p.x + '" y="' + (p.y - 10) + '" font-size="10" fill="#15803d" text-anchor="middle" font-weight="700">' + formatVND(p.val) + '</text>' +
        '<text x="' + p.x + '" y="' + (svgH - 10) + '" font-size="10" fill="#475569" text-anchor="middle" font-weight="700">' + esc(p.label) + '</text></g>';
    }).join('');

    container.innerHTML = '<div style="background:#ffffff; border:1px solid #e2e8f0; border-radius:14px; padding:16px; box-shadow:0 2px 8px rgba(0,0,0,0.02);">' +
      '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">' +
      '<span style="font-size:12px; font-weight:700; color:#15803d; display:inline-flex; align-items:center; gap:6px;"><i data-lucide="trending-up" class="lucide-sm"></i> BIỂU ĐỒ ĐƯỜNG CHI PHÍ TIÊU HAO (' + labels.length + ' KỲ CHỌN)</span>' +
      '<span class="tabular-nums" style="font-size:12px; font-weight:700; color:#1e293b; background:#f0fdf4; padding:4px 12px; border-radius:20px; border:1px solid #bbf7d0;">Tổng chi phí: ' + formatVND(grandTotal) + '</span></div>' +
      '<svg viewBox="0 0 ' + svgW + ' ' + svgH + '" style="width:100%; height:auto; overflow:visible;">' +
      '<defs><linearGradient id="costGradient" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="#22c55e" stop-opacity="0.30" /><stop offset="100%" stop-color="#22c55e" stop-opacity="0.02" /></linearGradient></defs>' +
      gridLines + '<path d="' + areaD + '" fill="url(#costGradient)" />' +
      '<path d="' + lineD + '" fill="none" stroke="#16a34a" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />' +
      dotsSvg + '</svg></div>';
    if (root.lucide && typeof root.lucide.createIcons === 'function') root.lucide.createIcons();
  }

  function renderBreakdownTable(breakdown, grandTotal, periodFilter, formatVND, getCategoryBadge, escFn) {
    var tbody = document.getElementById('supplies-breakdown-table-body');
    var title = document.getElementById('breakdown-table-title');
    var esc = escFn || defaultEsc;
    var periodNames = {
      day: 'Theo Khoảng Ngày',
      month: 'Theo Khoảng Tháng',
      quarter: 'Theo Khoảng Quý',
      year: 'Theo Khoảng Năm'
    };
    if (title) {
      title.innerHTML = '<i data-lucide="bar-chart-3" class="lucide-sm" style="color:var(--green)"></i> Bảng tổng hợp chi phí vật tư (' + (periodNames[periodFilter] || 'Theo thời gian') + ')';
    }
    if (!tbody) return;
    var wrap = tbody.closest ? tbody.closest('.table-responsive') : null;
    if (wrap && wrap.classList) wrap.classList.add('pb-table-scroll');

    if (!breakdown || breakdown.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5" class="empty-state">Không có dữ liệu tiêu hao vật tư trong khoảng thời gian này.</td></tr>';
      if (root.lucide && typeof root.lucide.createIcons === 'function') root.lucide.createIcons();
      return;
    }

    tbody.innerHTML = breakdown.map(function (row) {
      var cost = parseFloat(row.total_cost) || 0;
      var pct = grandTotal > 0 ? ((cost / grandTotal) * 100).toFixed(1) : 0;
      return '<tr>' +
        '<td><strong>' + esc(row.period_label) + '</strong></td>' +
        '<td>' + getCategoryBadge(row.category) + '</td>' +
        '<td class="tabular-nums">' + esc(row.total_quantity) + '</td>' +
        '<td class="tabular-nums"><strong style="color:var(--green-dark);">' + formatVND(cost) + '</strong></td>' +
        '<td><div style="display:flex; align-items:center; gap:8px;">' +
        '<div style="flex:1; height:8px; background:var(--gray-100); border-radius:4px; overflow:hidden;">' +
        '<div style="width:' + pct + '%; height:100%; background:var(--green); border-radius:4px;"></div></div>' +
        '<span class="tabular-nums" style="font-size:12px; font-weight:600; color:var(--text-muted); width:40px;">' + pct + '%</span></div></td></tr>';
    }).join('');
    if (root.lucide && typeof root.lucide.createIcons === 'function') root.lucide.createIcons();
  }

  root.PBSuppliesCharts = {
    renderCostHeatmap: renderCostHeatmap,
    renderBreakdownTable: renderBreakdownTable
  };
})(typeof window !== 'undefined' ? window : globalThis);
