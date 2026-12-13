(function (root) {
  function fmt() {
    return root.PBPlantsErpFormatters || {};
  }

  function buildLogSpecialFieldsHtml(log, escFn) {
    var f = fmt();
    var esc = typeof escFn === 'function' ? escFn : f.defaultEsc;
    var d = f.parseDetails(log.details);

    if (log._isFruitAudit) {
      var fa = log._fruitAuditItem;
      return '<div style="margin-top:8px;padding:10px 14px;background:linear-gradient(135deg, #f0fdfa 0%, #ccfbf1 100%);border:1.5px solid #5eead4;border-radius:10px;">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">' +
          '<div style="font-size:13px;color:#0f766e;font-weight:800;display:inline-flex;align-items:center;gap:6px;">' +
            '<i data-lucide="clipboard-check" class="lucide-sm" style="color:#0d9488;"></i>' +
            '<span>Giai đoạn: <strong>[' + esc(fa.stage) + ']</strong> · Đếm: <strong style="font-size:14px;">' + fa.fruit_count + ' quả</strong></span>' +
          '</div>' +
          (fa.estimated_yield_kg > 0 ? '<span style="font-size:12px;font-weight:800;color:#065f46;background:#ffffff;border:1px solid #99f6e4;padding:2px 8px;border-radius:6px;">Ước tính: ~' + fa.estimated_yield_kg + ' kg</span>' : '') +
        '</div>' +
        '<div style="margin-top:5px;display:flex;gap:12px;flex-wrap:wrap;font-size:11.5px;color:#115e59;font-weight:600;">' +
          '<span>Rụng/Tỉa bỏ: <strong>' + fa.culled_count + ' quả</strong></span>' +
          (fa.audit_time ? '<span>Giờ kiểm đếm: <strong>' + esc(fa.audit_time) + '</strong></span>' : '') +
          (fa.reason ? '<span>Lý do: <strong>' + esc(fa.reason) + '</strong></span>' : '') +
        '</div>' +
        (fa.comparison_text ? '<div style="margin-top:6px;padding:6px 10px;background:#ffffff;border:1px solid #99f6e4;border-radius:7px;font-size:11.5px;font-weight:700;color:#0f766e;"><i data-lucide="git-compare" class="lucide-xs"></i> ' + esc(fa.comparison_text) + '</div>' : '') +
      '</div>';
    }

    if (log._isHarvest) {
      var hi = log._harvestItem;
      var batch = log.batch_code || d.batch_code;
      var comp = d.harvest_comparison_text || hi.harvest_comparison_text;
      return '<div style="margin-top:8px;padding:10px 14px;background:linear-gradient(135deg, #faf5ff 0%, #f3e8ff 100%);border:1.5px solid #d8b4fe;border-radius:10px;">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">' +
          '<div style="font-size:13px;color:#6b21a8;font-weight:800;display:inline-flex;align-items:center;gap:6px;">' +
            '<i data-lucide="package-check" class="lucide-sm" style="color:#9333ea;"></i>' +
            '<span>Sản lượng: <strong style="color:#581c87;font-size:14px;">' + hi.amount + ' ' + esc(hi.unit) + '</strong> ' + (hi.fruit_count > 0 ? ('(' + hi.fruit_count + ' quả)') : '') + '</span>' +
          '</div>' +
          '<div style="font-size:12.5px;font-weight:900;color:#047857;background:#dcfce7;border:1px solid #86efac;padding:3px 10px;border-radius:6px;display:inline-flex;align-items:center;gap:4px;">' +
            '<i data-lucide="badge-dollar-sign" class="lucide-xs"></i>' +
            '<span>+' + hi.revenue.toLocaleString('vi-VN') + ' VNĐ</span>' +
          '</div>' +
        '</div>' +
        '<div style="margin-top:6px;padding-top:6px;border-top:1px dashed #e9d5ff;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;font-size:11.5px;color:#7e22ce;">' +
          (hi.avg_price_per_fruit > 0 ? '<span style="font-weight:700;">Bình quân: <strong>' + hi.avg_price_per_fruit.toLocaleString('vi-VN') + ' VNĐ/quả</strong></span>' : '') +
          (hi.quality ? '<span style="color:#6b21a8;font-weight:600;">Phẩm cấp: <strong>' + esc(hi.quality) + '</strong></span>' : '') +
          (batch ? '<span style="font-family:monospace;font-weight:700;color:#0369a1;background:#e0f2fe;padding:1px 6px;border-radius:4px;border:1px solid #bae6fd;">Lô: ' + esc(batch) + '</span>' : '') +
        '</div>' +
        (comp ? '<div style="margin-top:6px;padding:6px 10px;background:#ffffff;border:1px solid #e9d5ff;border-radius:7px;font-size:11.5px;font-weight:700;color:#6b21a8;">' + esc(comp) + '</div>' : '') +
      '</div>';
    }

    var typeLower = String(log.log_type || '').toLowerCase();
    var chips = [];
    if (d.method) chips.push('<span>Phương pháp: <strong>' + esc(d.method) + '</strong></span>');
    if (d.active_ingredient) chips.push('<span>Hoạt chất: <strong>' + esc(d.active_ingredient) + '</strong></span>');
    if (d.water_volume) chips.push('<span>Nước pha: <strong>' + esc(d.water_volume) + ' L</strong></span>');
    if (d.phi_days) chips.push('<span>Cách ly PHI: <strong>' + esc(d.phi_days) + ' ngày</strong></span>');
    if (d.work_content) chips.push('<span>Công việc: <strong>' + esc(d.work_content) + '</strong></span>');
    if (d.worker_count || d.workers_count) chips.push('<span>Nhân công: <strong>' + esc(d.worker_count || d.workers_count) + ' người</strong></span>');
    if (d.time_range) chips.push('<span>Ca làm: <strong>' + esc(d.time_range) + '</strong></span>');
    if (d.disease_name) chips.push('<span>Tên bệnh: <strong>' + esc(d.disease_name) + '</strong></span>');
    if (d.severity) chips.push('<span>Mức độ: <strong>' + esc(d.severity) + '</strong></span>');
    if (typeLower.indexOf('bệnh') !== -1 && (d.treatment || d.solution)) {
      chips.push('<span>Xử lý: <strong>' + esc(d.treatment || d.solution) + '</strong></span>');
    }

    var supplyHtml = (log._materialName || log._cost > 0)
      ? '<div style="margin-top:8px;padding:8px 12px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">' +
          '<div style="font-size:12px;color:#166534;font-weight:700;display:inline-flex;align-items:center;gap:6px;">' +
            '<i data-lucide="package" class="lucide-xs" style="color:#16a34a;"></i>' +
            '<span>Vật tư: <strong>' + esc(log._materialName || 'Vật tư canh tác') + '</strong> ' + (log._materialQty ? ('(' + esc(log._materialQty) + ')') : '') + '</span>' +
          '</div>' +
          (log._cost > 0 ? '<div style="font-size:12.5px;font-weight:800;color:#15803d;background:#dcfce7;padding:2px 8px;border-radius:6px;display:inline-flex;align-items:center;gap:4px;"><i data-lucide="receipt" class="lucide-xs"></i><span>Tiêu hao: ' + log._cost.toLocaleString('vi-VN') + ' VNĐ</span></div>' : '') +
        '</div>'
      : '';

    var chipsHtml = chips.length
      ? '<div style="margin-top:6px;padding:7px 10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;display:flex;flex-wrap:wrap;gap:10px;font-size:11.5px;color:#334155;font-weight:600;">' + chips.join('') + '</div>'
      : '';

    return supplyHtml + chipsHtml;
  }

  root.PBPlantsErpLogsSpecial = {
    buildLogSpecialFieldsHtml: buildLogSpecialFieldsHtml
  };
})(typeof window !== 'undefined' ? window : globalThis);
