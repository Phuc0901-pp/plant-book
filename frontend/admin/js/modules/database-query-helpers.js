(function () {
  function fmtViIso(iso) {
    return iso && iso.length >= 10
      ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`
      : iso;
  }

  function parseDetails(raw) {
    if (raw && typeof raw === 'object') return raw;
    if (typeof raw === 'string') {
      try { return JSON.parse(raw); } catch (_) { return {}; }
    }
    return {};
  }

  function enrichDbLogsWithFruitAuditChain(logs) {
    if (!Array.isArray(logs) || logs.length === 0) return logs || [];
    const byPlant = new Map();
    logs.forEach((l) => {
      if (!l || (l.log_type !== 'Kiểm toán quả' && l.log_type !== 'Thu hoạch')) return;
      const pKey = String(l.plant_id || 0);
      if (!byPlant.has(pKey)) byPlant.set(pKey, []);
      byPlant.get(pKey).push(l);
    });

    byPlant.forEach((pLogs) => {
      pLogs.sort((a, b) => {
        const dA = a.log_date ? new Date(a.log_date).toISOString().slice(0, 10) : '';
        const dB = b.log_date ? new Date(b.log_date).toISOString().slice(0, 10) : '';
        if (dA !== dB) return dA.localeCompare(dB);
        const dObjA = parseDetails(a.details);
        const dObjB = parseDetails(b.details);
        const tA = dObjA.audit_time || dObjA.performed_at || a.created_at || '';
        const tB = dObjB.audit_time || dObjB.performed_at || b.created_at || '';
        if (tA !== tB) return String(tA).localeCompare(String(tB));
        return (a.id || 0) - (b.id || 0);
      });

      let lastAudit = null;
      for (const l of pLogs) {
        const d = parseDetails(l.details);
        l.details = d;
        const dDateIso = l.log_date ? new Date(l.log_date).toISOString().slice(0, 10) : '';

        if (l.log_type === 'Kiểm toán quả') {
          const stage = d.audit_stage || 'Đậu quả';
          const cnt = parseInt(d.fruit_count ?? d.amount, 10);
          if (!isNaN(cnt)) {
            if (lastAudit) {
              const delta = cnt - lastAudit.count;
              const pct = lastAudit.count > 0 ? Number(((delta / lastAudit.count) * 100).toFixed(1)) : 0;
              const label = delta < 0
                ? `Suy giảm ${Math.abs(delta)} quả (${pct}%)`
                : (delta > 0 ? `Tăng ${delta} quả (+${pct}%)` : 'Giữ nguyên số quả (0%)');
              d.prev_stage = lastAudit.stage;
              d.prev_fruit_count = lastAudit.count;
              d.prev_log_date = lastAudit.dateIso;
              d.delta_count = delta;
              d.delta_pct = pct;
              d.comparison_text = `${lastAudit.stage} (${fmtViIso(lastAudit.dateIso)}): ${lastAudit.count} quả → ${stage} (${fmtViIso(dDateIso)}): ${cnt} quả (${label})`;
            } else {
              d.comparison_text = d.comparison_text || `Khởi tạo mốc ${stage} (${fmtViIso(dDateIso)}): ${cnt} quả`;
            }
            lastAudit = { stage, count: cnt, dateIso: dDateIso };
          }
        } else if (l.log_type === 'Thu hoạch') {
          const hCount = parseInt(d.fruit_count, 10);
          if (lastAudit && !isNaN(hCount) && hCount > 0) {
            const delta = hCount - lastAudit.count;
            const pct = lastAudit.count > 0 ? Number(((delta / lastAudit.count) * 100).toFixed(1)) : 0;
            const label = delta < 0
              ? `Suy giảm ${Math.abs(delta)} quả (${pct}%)`
              : (delta > 0 ? `Tăng ${delta} quả (+${pct}%)` : 'Khớp 100% số quả');
            d.prev_audit_stage = lastAudit.stage;
            d.prev_audit_count = lastAudit.count;
            d.prev_audit_date = lastAudit.dateIso;
            d.harvest_delta_count = delta;
            d.harvest_delta_pct = pct;
            d.harvest_comparison_text = `So với Kiểm toán ${lastAudit.stage} (${fmtViIso(lastAudit.dateIso)}: ${lastAudit.count} quả): Thu hoạch ${hCount} quả (${label})`;
          }
        }
      }
    });
    return logs;
  }

  window.PBAdminDbQuery = {
    enrichDbLogsWithFruitAuditChain,
  };
})();
