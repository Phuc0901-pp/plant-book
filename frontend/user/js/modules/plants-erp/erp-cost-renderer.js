(function (root) {
  function fmt() {
    return root.PBPlantsErpFormatters || {};
  }

  function renderHarvestHistoryTable(harvestList, esc) {
    var el = document.getElementById('erp-harvest-history-list');
    if (!el) return;
    if (!harvestList.length) {
      el.innerHTML = '<div style="text-align:center;padding:16px;color:#64748b;background:#f8fafc;border-radius:10px;border:1px dashed #cbd5e1;"><i data-lucide="package-open" class="lucide-sm" style="color:#94a3b8;margin-bottom:4px;"></i><div>Chưa có đợt thu hoạch nào được ghi nhận cho cây này.</div><div style="font-size:11px;color:#94a3b8;margin-top:2px;">Vào tab 2 "Lịch Sử Canh Tác" bấm "+ Thêm nhật ký mới" &gt; chọn hạng mục <strong>Thu hoạch</strong> để lưu kết quả.</div></div>';
      return;
    }
    var rows = harvestList.map(function (h) {
      return '<tr style="border-bottom:1px solid #f1f5f9;">' +
        '<td style="padding:8px 10px;color:#64748b;font-weight:600;">' + esc(h.date || '—') + '</td>' +
        '<td style="padding:8px 10px;font-weight:700;color:#0f172a;">' + (h.amount > 0 ? (h.amount + ' ' + esc(h.unit)) : '—') + '</td>' +
        '<td style="padding:8px 10px;font-weight:700;color:#0284c7;">' + (h.fruit_count > 0 ? (h.fruit_count + ' trái') : '—') + '</td>' +
        '<td style="padding:8px 10px;font-weight:800;color:#15803d;">' + (h.revenue > 0 ? (h.revenue.toLocaleString('vi-VN') + ' VNĐ') : '—') + '</td>' +
        '<td style="padding:8px 10px;color:#475569;font-weight:600;">' + (h.avg_price_per_fruit > 0 ? (h.avg_price_per_fruit.toLocaleString('vi-VN') + ' đ/trái') : '—') + '</td>' +
        '<td style="padding:8px 10px;"><span style="background:#ecfdf5;color:#047857;padding:2px 8px;border-radius:6px;font-weight:700;font-size:11px;">' + esc(h.quality) + '</span></td>' +
      '</tr>';
    }).join('');
    el.innerHTML = '<div style="overflow-x:auto;"><table style="width:100%;border-collapse:collapse;font-size:12px;"><thead><tr style="background:#f8fafc;color:#475569;text-align:left;"><th style="padding:8px 10px;border-bottom:1px solid #e2e8f0;">Ngày thu</th><th style="padding:8px 10px;border-bottom:1px solid #e2e8f0;">Sản lượng</th><th style="padding:8px 10px;border-bottom:1px solid #e2e8f0;">Số lượng trái</th><th style="padding:8px 10px;border-bottom:1px solid #e2e8f0;">Doanh thu</th><th style="padding:8px 10px;border-bottom:1px solid #e2e8f0;">Giá TB/Quả</th><th style="padding:8px 10px;border-bottom:1px solid #e2e8f0;">Phẩm cấp</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
  }

  function renderMaterialsTable(materialsUsed, totalCost, esc) {
    var el = document.getElementById('erp-cost-materials-list');
    if (!el) return;
    if (!materialsUsed.length) {
      el.innerHTML = '<span style="color:#64748b;">Chưa phát sinh chi phí vật tư phân bón / thuốc BVTV riêng biệt cho cây này.</span>';
      return;
    }
    var rows = materialsUsed.map(function (m) {
      return '<tr>' +
        '<td style="padding:8px 10px;border:1px solid #e2e8f0;color:#64748b;font-weight:600;">' + esc(m.date || '—') + '</td>' +
        '<td style="padding:8px 10px;border:1px solid #e2e8f0;"><div style="font-weight:700;color:#0f172a;">' + esc(m.name) + '</div><div style="font-size:11px;color:#64748b;">' + esc(m.type) + '</div></td>' +
        '<td style="padding:8px 10px;border:1px solid #e2e8f0;color:#334155;font-weight:600;">' + esc(m.quantity || 'Định mức chuẩn') + '</td>' +
        '<td style="padding:8px 10px;border:1px solid #e2e8f0;font-weight:800;color:#15803d;text-align:right;">' + m.cost.toLocaleString('vi-VN') + ' VNĐ</td>' +
      '</tr>';
    }).join('');
    el.innerHTML = '<div style="overflow-x:auto;"><table style="width:100%;border-collapse:collapse;font-size:12px;margin-top:6px;"><thead><tr style="background:#f1f5f9;color:#475569;text-align:left;"><th style="padding:8px 10px;border:1px solid #e2e8f0;">Ngày dùng</th><th style="padding:8px 10px;border:1px solid #e2e8f0;">Hoạt động & Vật tư</th><th style="padding:8px 10px;border:1px solid #e2e8f0;">Định lượng</th><th style="padding:8px 10px;border:1px solid #e2e8f0;text-align:right;">Chi phí tiêu hao</th></tr></thead><tbody>' + rows + '</tbody><tfoot><tr style="background:#f8fafc;font-weight:800;"><td colspan="3" style="padding:10px;border:1px solid #e2e8f0;text-align:right;color:#0f172a;"><i data-lucide="calculator" class="lucide-xs" style="color:#059669;margin-right:4px;"></i> TỔNG CỘNG CHI PHÍ VẬT TƯ:</td><td style="padding:10px;border:1px solid #e2e8f0;text-align:right;color:#b91c1c;font-size:13.5px;">' + totalCost.toLocaleString('vi-VN') + ' VNĐ</td></tr></tfoot></table></div>';
  }

  function renderCostAndHarvestTab(summary, plant, escFn) {
    var esc = typeof escFn === 'function' ? escFn : fmt().defaultEsc;
    var setText = function (id, val) { var el = document.getElementById(id); if (el) el.textContent = val; };
    setText('erp-cost-total-amount', summary.totalCost.toLocaleString('vi-VN') + ' VNĐ');
    setText('erp-cost-fertilizer-amount', summary.fertCost.toLocaleString('vi-VN') + ' VNĐ');
    setText('erp-cost-pesticide-amount', summary.pestCost.toLocaleString('vi-VN') + ' VNĐ');
    setText('erp-cost-water-amount', summary.waterCost.toLocaleString('vi-VN') + ' VNĐ');

    var netProfit = summary.totalHarvestRev - summary.totalCost;
    var roi = summary.totalCost > 0 ? Math.round((netProfit / summary.totalCost) * 100) : (summary.totalHarvestRev > 0 ? 100 : 0);
    setText('erp-harvest-total-revenue', summary.totalHarvestRev.toLocaleString('vi-VN') + ' VNĐ');
    setText('erp-harvest-total-kg-fruits', summary.totalHarvestKg.toLocaleString('vi-VN') + ' kg · ' + summary.totalHarvestFruits.toLocaleString('vi-VN') + ' trái');

    var netEl = document.getElementById('erp-harvest-net-profit');
    if (netEl) {
      netEl.textContent = (netProfit > 0 ? '+' : '') + netProfit.toLocaleString('vi-VN') + ' VNĐ';
      netEl.style.color = netProfit >= 0 ? '#15803d' : '#b91c1c';
    }
    var roiEl = document.getElementById('erp-harvest-roi-badge');
    if (roiEl) {
      roiEl.textContent = 'ROI: ' + (roi > 0 ? '+' : '') + roi + '%';
      roiEl.style.background = netProfit >= 0 ? '#dcfce7' : '#fee2e2';
      roiEl.style.color = netProfit >= 0 ? '#15803d' : '#b91c1c';
    }
    setText('erp-harvest-count-badge', summary.harvestList.length + ' đợt thu hoạch');

    var headerYieldEl = document.getElementById('erp-stat-initial-yield');
    if (headerYieldEl) {
      if (summary.totalHarvestKg > 0 || summary.totalHarvestRev > 0) {
        headerYieldEl.textContent = summary.totalHarvestKg.toLocaleString('vi-VN') + ' kg (' + summary.totalHarvestRev.toLocaleString('vi-VN') + ' đ)';
        headerYieldEl.title = 'Tổng sản lượng: ' + summary.totalHarvestKg + ' kg, Tổng số trái: ' + summary.totalHarvestFruits + ' quả, Doanh thu: ' + summary.totalHarvestRev.toLocaleString('vi-VN') + ' VNĐ';
      } else if (plant && plant.initial_yield) {
        headerYieldEl.textContent = plant.initial_yield + ' kg/năm';
      } else {
        headerYieldEl.textContent = 'Chưa thu hoạch';
      }
    }

    renderHarvestHistoryTable(summary.harvestList, esc);
    renderMaterialsTable(summary.materialsUsed, summary.totalCost, esc);
  }

  function applyLogsAndCosts(logs, suppliesCache, plant, deps) {
    var d = deps || {};
    var f = fmt();
    var esc = typeof d.esc === 'function' ? d.esc : f.defaultEsc;
    var logsCountEl = document.getElementById('erp-plant-logs-count');
    if (logsCountEl) logsCountEl.textContent = logs.length;

    var summary = root.PBPlantsErpCostCalc
      ? root.PBPlantsErpCostCalc.computeMaterialsAndCosts(logs, suppliesCache)
      : { enrichedLogs: [], materialsUsed: [], totalCost: 0, fertCost: 0, pestCost: 0, waterCost: 0, harvestList: [], totalHarvestRev: 0, totalHarvestFruits: 0, totalHarvestKg: 0 };

    if (root.PBPlantsErpAuditChain) root.PBPlantsErpAuditChain.enrichAuditChain(summary.enrichedLogs);
    root._currentErpEnrichedLogs = summary.enrichedLogs;

    if (root.PBPlantsErpLogsFilters) {
      root.PBPlantsErpLogsFilters.renderLatestCareBanner(summary.enrichedLogs, plant, esc);
      root.PBPlantsErpLogsFilters.populateSupplyFilter(summary.enrichedLogs, esc);
    }
    if (typeof root.resetErpModalLogFilters === 'function') root.resetErpModalLogFilters(true);
    else if (typeof d.resetFilters === 'function') d.resetFilters(true);
    if (typeof d.renderLogsList === 'function') d.renderLogsList(summary.enrichedLogs);
    renderCostAndHarvestTab(summary, plant, esc);
    if (f.refreshIconsAndI18n) f.refreshIconsAndI18n(50);
  }

  root.PBPlantsErpCostRenderer = {
    renderCostAndHarvestTab: renderCostAndHarvestTab,
    applyLogsAndCosts: applyLogsAndCosts
  };
})(typeof window !== 'undefined' ? window : globalThis);
