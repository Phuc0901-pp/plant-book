(function (root) {
  var LEGACY_LABOR_ALIASES = ['Nhân công', 'Cắt lá', 'Cắt tỉa', 'Cắt cành', 'Tỉa cành/lá', 'Tỉa hoa', 'Tỉa quả', 'Tỉa quả/hoa', 'Thụ phấn', 'Làm cỏ'];

  function isFruitAuditLog(logOrType) {
    if (!logOrType) return false;
    var lt = typeof logOrType === 'string' ? logOrType : (logOrType.log_type || '');
    var norm = String(lt).trim().toLowerCase();
    if (norm === 'kiểm toán quả' || norm === 'kiểm đếm quả' || norm === 'fruit_audit' || norm === 'fruit audit' || norm.startsWith('kiểm toán quả')) return true;
    if (typeof logOrType === 'object' && logOrType.details && (logOrType.details.audit_stage || logOrType.details.fruit_stage) && norm !== 'thu hoạch') return true;
    return false;
  }

  function toLocalYmd(dVal) {
    if (!dVal) return '';
    var s = String(dVal).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    if (/^\d{4}-\d{2}-\d{2}T00:00:00(\.000)?Z$/i.test(s)) return s.slice(0, 10);
    var d = new Date(dVal);
    if (isNaN(d.getTime())) return s.slice(0, 10);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function matchesUserLogCategory(selectedList, logOrType) {
    if (!selectedList || selectedList.length === 0) return true;
    var logType = typeof logOrType === 'string' ? logOrType : (logOrType && logOrType.log_type ? logOrType.log_type : '');
    if (selectedList.indexOf(logType) >= 0) return true;
    if (selectedList.indexOf('Kiểm toán quả') >= 0 && isFruitAuditLog(logOrType)) return true;
    if (selectedList.indexOf('Nhân công') >= 0 && LEGACY_LABOR_ALIASES.indexOf(logType) >= 0) return true;
    return false;
  }

  function fmtViShortDateLog(dVal) {
    if (!dVal) return '';
    var s = String(dVal).slice(0, 10), p = s.split('-');
    if (p.length === 3) return p[2] + '/' + p[1] + '/' + p[0];
    var d = new Date(dVal);
    return !isNaN(d) ? d.toLocaleDateString('vi-VN') : s;
  }

  function enrichLogsWithFruitAuditChain(logs) {
    if (!Array.isArray(logs) || logs.length === 0) return logs || [];
    var byPlant = new Map();
    logs.forEach(function (l) {
      if (!l || (l.log_type !== 'Kiểm toán quả' && l.log_type !== 'Thu hoạch')) return;
      var pKey = String(l.plant_id || 0);
      if (!byPlant.has(pKey)) byPlant.set(pKey, []);
      byPlant.get(pKey).push(l);
    });
    byPlant.forEach(function (pLogs) {
      pLogs.sort(function (a, b) {
        var dA = a.log_date ? new Date(a.log_date).toISOString().slice(0, 10) : '';
        var dB = b.log_date ? new Date(b.log_date).toISOString().slice(0, 10) : '';
        if (dA !== dB) return dA.localeCompare(dB);
        var tA = (a.details && (a.details.audit_time || a.details.time)) || a.created_at || '';
        var tB = (b.details && (b.details.audit_time || b.details.time)) || b.created_at || '';
        if (tA !== tB) return String(tA).localeCompare(String(tB));
        return (a.id || 0) - (b.id || 0);
      });
      var lastAudit = null;
      pLogs.forEach(function (l) {
        if (!l.details || typeof l.details !== 'object') l.details = {};
        var d = l.details;
        var dDateIso = l.log_date ? new Date(l.log_date).toISOString().slice(0, 10) : '';
        if (l.log_type === 'Kiểm toán quả') {
          var currStage = d.audit_stage || 'Đậu quả';
          var currCount = parseInt(d.fruit_count != null ? d.fruit_count : d.amount, 10);
          if (!isNaN(currCount)) {
            if (lastAudit) {
              var delta = currCount - lastAudit.count;
              var pct = lastAudit.count > 0 ? Number(((delta / lastAudit.count) * 100).toFixed(1)) : 0;
              var deltaLabel = delta < 0 ? ('Suy giảm ' + Math.abs(delta) + ' quả (' + pct + '%)') : (delta > 0 ? ('Tăng ' + delta + ' quả (+' + pct + '%)') : 'Giữ nguyên số quả (0%)');
              d.prev_stage = lastAudit.stage; d.prev_fruit_count = lastAudit.count; d.prev_log_date = lastAudit.dateIso;
              d.delta_count = delta; d.delta_pct = pct;
              d.comparison_text = lastAudit.stage + ' (' + fmtViShortDateLog(lastAudit.dateIso) + '): ' + lastAudit.count + ' quả → ' + currStage + ' (' + fmtViShortDateLog(dDateIso) + '): ' + currCount + ' quả (' + deltaLabel + ')';
            } else {
              d.comparison_text = d.comparison_text || ('Khởi tạo mốc ' + currStage + ' (' + fmtViShortDateLog(dDateIso) + '): ' + currCount + ' quả');
            }
            lastAudit = { stage: currStage, count: currCount, dateIso: dDateIso };
          }
        } else if (l.log_type === 'Thu hoạch') {
          var hCount = parseInt(d.fruit_count, 10);
          if (lastAudit && !isNaN(hCount) && hCount > 0) {
            var hDelta = hCount - lastAudit.count;
            var hPct = lastAudit.count > 0 ? Number(((hDelta / lastAudit.count) * 100).toFixed(1)) : 0;
            var hLabel = hDelta < 0 ? ('Suy giảm ' + Math.abs(hDelta) + ' quả (' + hPct + '%)') : (hDelta > 0 ? ('Tăng ' + hDelta + ' quả (+' + hPct + '%)') : 'Khớp 100% số quả (0%)');
            d.prev_audit_stage = lastAudit.stage; d.prev_audit_count = lastAudit.count; d.prev_audit_date = lastAudit.dateIso;
            d.harvest_delta_count = hDelta; d.harvest_delta_pct = hPct;
            d.harvest_comparison_text = 'So với Kiểm toán ' + lastAudit.stage + ' (' + fmtViShortDateLog(lastAudit.dateIso) + ': ' + lastAudit.count + ' quả): Thu hoạch ' + hCount + ' quả (' + hLabel + ')';
          }
        }
      });
    });
    return logs;
  }

  function buildFruitDeltaBadgeHtml(details, isHarvest, escFn) {
    if (!details) return '';
    var text = isHarvest ? details.harvest_comparison_text : details.comparison_text;
    if (!text) return '';
    var delta = isHarvest ? details.harvest_delta_count : details.delta_count;
    var bg = '#f0fdfa', color = '#0f766e', border = '#99f6e4';
    if (typeof delta === 'number') {
      if (delta < 0) { bg = '#fef2f2'; color = '#dc2626'; border = '#fecaca'; }
      else if (delta > 0) { bg = '#f0fdf4'; color = '#059669'; border = '#bbf7d0'; }
      else { bg = '#eff6ff'; color = '#0284c7'; border = '#bfdbfe'; }
    }
    var safeText = escFn ? escFn(text) : String(text);
    return '<div style="margin-top:4px; display:inline-flex; align-items:center; gap:5px; padding:3px 9px; border-radius:8px; font-size:11.5px; font-weight:700; background:' + bg + '; color:' + color + '; border:1px solid ' + border + ';"><i data-lucide="git-compare" class="lucide-xs"></i> ' + safeText + '</div>';
  }

  root.PBLogsHash = {
    LEGACY_LABOR_ALIASES: LEGACY_LABOR_ALIASES,
    isFruitAuditLog: isFruitAuditLog,
    toLocalYmd: toLocalYmd,
    matchesUserLogCategory: matchesUserLogCategory,
    fmtViShortDateLog: fmtViShortDateLog,
    enrichLogsWithFruitAuditChain: enrichLogsWithFruitAuditChain,
    buildFruitDeltaBadgeHtml: buildFruitDeltaBadgeHtml
  };
})(typeof window !== 'undefined' ? window : globalThis);
