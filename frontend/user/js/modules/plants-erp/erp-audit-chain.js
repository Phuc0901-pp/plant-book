(function (root) {
  function fmt() {
    return root.PBPlantsErpFormatters || {};
  }

  function enrichAuditChain(logs) {
    if (!Array.isArray(logs) || !logs.length) return;
    var f = fmt();
    var targets = logs.filter(function (l) {
      return l && (l.log_type === 'Kiểm toán quả' || l.log_type === 'Thu hoạch' || l._isFruitAudit || l._isHarvest);
    });
    targets.sort(function (a, b) {
      var dA = a.log_date ? String(a.log_date).slice(0, 10) : '';
      var dB = b.log_date ? String(b.log_date).slice(0, 10) : '';
      if (dA !== dB) return dA.localeCompare(dB);
      var tA = (a.details && (a.details.audit_time || a.details.performed_at)) || a.created_at || '';
      var tB = (b.details && (b.details.audit_time || b.details.performed_at)) || b.created_at || '';
      return String(tA).localeCompare(String(tB)) || ((a.id || 0) - (b.id || 0));
    });

    var lastAudit = null;
    for (var i = 0; i < targets.length; i++) {
      var l = targets[i];
      var d = f.parseDetails(l.details);
      if (typeof l.details === 'string') l.details = d;
      var dIso = (l.log_date || l.created_at) ? String(l.log_date || l.created_at).slice(0, 10) : '';
      if (l.log_type === 'Kiểm toán quả' || l._isFruitAudit) {
        var stage = d.audit_stage || d.fruit_stage || (l._fruitAuditItem && l._fruitAuditItem.stage) || 'Đậu quả';
        var rawCnt = d.fruit_count !== undefined && d.fruit_count !== null ? d.fruit_count : (d.amount !== undefined && d.amount !== null ? d.amount : (l._fruitAuditItem && l._fruitAuditItem.fruit_count));
        var cnt = parseInt(rawCnt, 10);
        if (!isNaN(cnt)) {
          if (lastAudit) {
            var delta = cnt - lastAudit.count;
            var pct = lastAudit.count > 0 ? Number(((delta / lastAudit.count) * 100).toFixed(1)) : 0;
            var label = delta < 0 ? ('Suy giảm ' + Math.abs(delta) + ' quả (' + pct + '%)') : (delta > 0 ? ('Tăng ' + delta + ' quả (+' + pct + '%)') : 'Giữ nguyên số quả (0%)');
            d.prev_stage = lastAudit.stage;
            d.prev_fruit_count = lastAudit.count;
            d.prev_log_date = lastAudit.dateIso;
            d.delta_count = delta;
            d.delta_pct = pct;
            d.comparison_text = lastAudit.stage + ' (' + f.fmtShortDate(lastAudit.dateIso) + '): ' + lastAudit.count + ' quả → ' + stage + ' (' + f.fmtShortDate(dIso) + '): ' + cnt + ' quả (' + label + ')';
          } else {
            d.comparison_text = d.comparison_text || ('Khởi tạo mốc ' + stage + ' (' + f.fmtShortDate(dIso) + '): ' + cnt + ' quả');
          }
          if (l._fruitAuditItem) l._fruitAuditItem.comparison_text = d.comparison_text;
          lastAudit = { stage: stage, count: cnt, dateIso: dIso };
        }
      } else if (l.log_type === 'Thu hoạch' || l._isHarvest) {
        var rawH = d.fruit_count !== undefined && d.fruit_count !== null ? d.fruit_count : (l._harvestItem && l._harvestItem.fruit_count);
        var hCount = parseInt(rawH, 10);
        if (lastAudit && !isNaN(hCount) && hCount > 0) {
          var hDelta = hCount - lastAudit.count;
          var hPct = lastAudit.count > 0 ? Number(((hDelta / lastAudit.count) * 100).toFixed(1)) : 0;
          var hLabel = hDelta < 0 ? ('Suy giảm ' + Math.abs(hDelta) + ' quả (' + hPct + '%)') : (hDelta > 0 ? ('Tăng ' + hDelta + ' quả (+' + hPct + '%)') : 'Khớp 100% số quả');
          d.prev_audit_stage = lastAudit.stage;
          d.prev_audit_count = lastAudit.count;
          d.prev_audit_date = lastAudit.dateIso;
          d.harvest_delta_count = hDelta;
          d.harvest_delta_pct = hPct;
          d.harvest_comparison_text = 'So với Kiểm toán ' + lastAudit.stage + ' (' + f.fmtShortDate(lastAudit.dateIso) + ': ' + lastAudit.count + ' quả): Thu hoạch ' + hCount + ' quả (' + hLabel + ')';
          if (l._harvestItem) l._harvestItem.harvest_comparison_text = d.harvest_comparison_text;
        }
      }
    }
  }

  root.PBPlantsErpAuditChain = {
    enrichAuditChain: enrichAuditChain
  };
})(typeof window !== 'undefined' ? window : globalThis);
