(function (root) {
  function h() {
    return root.PBReportHelpers || {};
  }

  function enrichReportLogsWithFruitAuditChain(logs) {
    if (!Array.isArray(logs) || logs.length === 0) return logs || [];
    var formatDate = h().formatDate || function (d) { return String(d || '—'); };
    var chain = logs.filter(function (l) {
      return l && (l.log_type === 'Kiểm toán quả' || l.log_type === 'Thu hoạch');
    });
    chain.sort(function (a, b) {
      var dA = a.log_date ? new Date(a.log_date).toISOString().slice(0, 10) : '';
      var dB = b.log_date ? new Date(b.log_date).toISOString().slice(0, 10) : '';
      if (dA !== dB) return dA.localeCompare(dB);
      var tA = (a.details && (a.details.audit_time || a.details.performed_at)) || a.created_at || '';
      var tB = (b.details && (b.details.audit_time || b.details.performed_at)) || b.created_at || '';
      if (tA !== tB) return String(tA).localeCompare(String(tB));
      return (a.id || 0) - (b.id || 0);
    });
    var lastAudit = null;
    for (var i = 0; i < chain.length; i++) {
      var l = chain[i];
      if (!l.details || typeof l.details !== 'object') l.details = {};
      var d = l.details;
      var dDateIso = l.log_date ? new Date(l.log_date).toISOString().slice(0, 10) : '';
      if (l.log_type === 'Kiểm toán quả') {
        var stage = d.audit_stage || d.fruit_stage || 'Đậu quả';
        var cnt = parseInt(d.fruit_count !== undefined ? d.fruit_count : d.amount, 10);
        if (!isNaN(cnt)) {
          if (lastAudit) {
            var delta = cnt - lastAudit.count;
            var pct = lastAudit.count > 0 ? Number(((delta / lastAudit.count) * 100).toFixed(1)) : 0;
            var label = delta < 0 ? 'Suy giảm ' + Math.abs(delta) + ' quả (' + pct + '%)' : (delta > 0 ? 'Tăng ' + delta + ' quả (+' + pct + '%)' : 'Giữ nguyên số quả (0%)');
            d.prev_stage = lastAudit.stage;
            d.prev_fruit_count = lastAudit.count;
            d.prev_log_date = lastAudit.dateIso;
            d.delta_count = delta;
            d.delta_pct = pct;
            d.comparison_text = lastAudit.stage + ' (' + formatDate(lastAudit.dateIso) + '): ' + lastAudit.count + ' quả → ' + stage + ' (' + formatDate(dDateIso) + '): ' + cnt + ' quả (' + label + ')';
          } else {
            d.comparison_text = d.comparison_text || ('Khởi tạo mốc ' + stage + ' (' + formatDate(dDateIso) + '): ' + cnt + ' quả');
          }
          lastAudit = { stage: stage, count: cnt, dateIso: dDateIso };
        }
      } else if (l.log_type === 'Thu hoạch') {
        var hCount = parseInt(d.fruit_count, 10);
        if (lastAudit && !isNaN(hCount) && hCount > 0) {
          var hDelta = hCount - lastAudit.count;
          var hPct = lastAudit.count > 0 ? Number(((hDelta / lastAudit.count) * 100).toFixed(1)) : 0;
          var hLabel = hDelta < 0 ? 'Suy giảm ' + Math.abs(hDelta) + ' quả (' + hPct + '%)' : (hDelta > 0 ? 'Tăng ' + hDelta + ' quả (+' + hPct + '%)' : 'Khớp 100% số quả');
          d.prev_audit_stage = lastAudit.stage;
          d.prev_audit_count = lastAudit.count;
          d.prev_audit_date = lastAudit.dateIso;
          d.harvest_delta_count = hDelta;
          d.harvest_delta_pct = hPct;
          d.harvest_comparison_text = 'So với Kiểm toán ' + lastAudit.stage + ' (' + formatDate(lastAudit.dateIso) + ': ' + lastAudit.count + ' quả): Thu hoạch ' + hCount + ' quả (' + hLabel + ')';
        }
      }
    }
    return logs;
  }

  function computeReportPhiStatus(logs, farmSupplies) {
    var now = Date.now();
    var maxExpiryMs = 0;
    var lastPestName = '';
    var supplyMap = new Map();
    (farmSupplies || []).forEach(function (s) {
      if (s && s.name) supplyMap.set(String(s.name).trim().toLowerCase(), s);
    });
    (logs || []).forEach(function (log) {
      if (!log || log.log_type !== 'Phun thuốc') return;
      var d = (log.details && typeof log.details === 'object') ? log.details : {};
      var pName = (d.supply_name || d.pesticide_name || d.pesticide || d.material_name || d.name || '').trim();
      var linkedSup = pName ? supplyMap.get(pName.toLowerCase()) : null;
      var rawPhi = d.phi_days !== undefined ? d.phi_days : (d.phi !== undefined ? d.phi : (linkedSup && linkedSup.phi_days));
      var phiDays = parseInt(rawPhi, 10) || 14;
      var logDt = new Date(log.log_date || log.created_at);
      if (!isNaN(logDt.getTime())) {
        var expMs = logDt.getTime() + phiDays * 24 * 60 * 60 * 1000;
        if (expMs > maxExpiryMs) {
          maxExpiryMs = expMs;
          lastPestName = pName || 'Thuốc BVTV';
        }
      }
    });
    if (!maxExpiryMs) {
      return { isSafe: true, daysRemaining: 0, text: 'An Toàn Thu Hoạch (0 ngày cách ly PHI)' };
    }
    var diffDays = Math.ceil((maxExpiryMs - now) / (1000 * 60 * 60 * 24));
    if (diffDays > 0) {
      return { isSafe: false, daysRemaining: diffDays, text: 'Cách ly PHI: Còn ' + diffDays + ' ngày (' + lastPestName + ')' };
    }
    return { isSafe: true, daysRemaining: 0, text: 'An Toàn Thu Hoạch (Đã qua PHI: ' + lastPestName + ')' };
  }

  function getLogDetailsText(log) {
    var esc = h().esc || function (v) { return String(v == null ? '' : v); };
    var details = (log && log.details && typeof log.details === 'object') ? log.details : {};
    var qty = details.quantity !== undefined ? details.quantity : (details.amount !== undefined ? details.amount : (details.qty !== undefined ? details.qty : (details.dosage !== undefined ? details.dosage : (details.volume !== undefined ? details.volume : (details.water_volume !== undefined ? details.water_volume : '')))));
    var t = log && log.log_type;
    if (t === 'Tưới nước') {
      var wQty = details.water_liters ? details.water_liters + ' Lít' : (qty ? qty + ' ' + (details.unit || 'm³') : 'Định mức chuẩn');
      return 'Phương pháp: ' + esc(details.method || log.equipment_used || 'Tự động') + ' | Lượng nước: ' + esc(wQty);
    }
    if (t === 'Bón phân') {
      var fName = details.supply_name || details.fertilizer_name || details.fertilizer || details.material_name || details.name || '—';
      var fQty = qty ? qty + ' ' + (details.unit || 'kg') : '—';
      return 'Phân bón: ' + esc(fName) + ' | Loại: ' + esc(details.type || details.method || '—') + ' | Lượng bón: ' + esc(fQty);
    }
    if (t === 'Phun thuốc') {
      var pName = details.supply_name || details.pesticide_name || details.pesticide || details.material_name || details.name || '—';
      var parts = [
        'Thuốc BVTV: ' + esc(pName),
        'Loại: ' + esc(details.type || details.method || '—'),
        'Liều lượng: ' + esc(qty ? (qty + ' ' + (details.unit || '')).trim() : '—')
      ];
      if (details.active_ingredient) parts.push('Hoạt chất: ' + esc(details.active_ingredient));
      if (details.phi_days || details.phi) parts.push('Cách ly PHI: ' + esc(details.phi_days || details.phi) + ' ngày');
      if (details.reason) parts.push('Đối tượng: ' + esc(details.reason));
      return parts.join(' | ');
    }
    if (t === 'Nhân công') {
      var workContent = details.work_content || details.reason || 'Chăm sóc vườn';
      var workers = details.worker_count || details.workers_count || details.amount || 1;
      return 'Công việc: ' + esc(workContent) + ' | Số công: ' + esc(workers) + ' người';
    }
    if (t === 'Cắt lá' || t === 'Cắt tỉa') return 'Số cành/lá cắt tỉa: ' + esc(qty || '—') + ' | Lý do: ' + esc(details.reason || '—');
    if (t === 'Tỉa hoa') return 'Số bông/trái tỉa bớt: ' + esc(qty || '—') + ' | Lý do: ' + esc(details.reason || '—');
    if (t === 'Bệnh cây') return 'Bệnh: ' + esc(details.disease_name || 'Bệnh chưa xác định') + ' | Mức độ: ' + esc(details.severity || '—') + ' | Mô tả: ' + esc(details.description || details.treatment || '—');
    if (t === 'Kiểm toán quả') {
      var stg = details.audit_stage || details.fruit_stage || 'Đậu quả';
      var fCnt = details.fruit_count !== undefined ? details.fruit_count : (details.amount || 0);
      var culled = details.dropped_or_culled_count !== undefined ? details.dropped_or_culled_count : 0;
      var timePart = details.audit_time ? ' (' + esc(details.audit_time) + ')' : '';
      var culledPart = culled > 0 ? ' | Rụng/Tỉa bỏ: ' + esc(culled) + ' quả' : '';
      var cmpPart = details.comparison_text ? ' | Đối chiếu: ' + esc(details.comparison_text) : '';
      var reasonPart = details.reason ? ' | Nguyên nhân: ' + esc(details.reason) : '';
      return 'Giai đoạn: ' + esc(stg) + timePart + ' | Số quả: ' + esc(fCnt) + ' quả' + culledPart + cmpPart + reasonPart;
    }
    if (t === 'Thu hoạch') {
      var yieldVal = details.amount || details.yield_kg || '—';
      var yieldUnit = details.unit || 'kg';
      var fruitPart = details.fruit_count ? ' (' + esc(details.fruit_count) + ' quả)' : '';
      var qualityVal = details.quality || details.grade || 'Đạt chuẩn';
      var batchVal = log.batch_code || details.batch_code || '—';
      var hCmpPart = details.harvest_comparison_text ? ' | ' + esc(details.harvest_comparison_text) : '';
      return 'Sản lượng: ' + esc(yieldVal) + ' ' + esc(yieldUnit) + fruitPart + ' | Chất lượng: ' + esc(qualityVal) + ' | Mã lô: ' + esc(batchVal) + hCmpPart;
    }
    return details.method ? esc(details.method) + (qty ? ' (' + esc(qty) + ')' : '') : '';
  }

  root.PBReportAuditChain = {
    enrichReportLogsWithFruitAuditChain: enrichReportLogsWithFruitAuditChain,
    computeReportPhiStatus: computeReportPhiStatus,
    getLogDetailsText: getLogDetailsText
  };
})(typeof window !== 'undefined' ? window : globalThis);
