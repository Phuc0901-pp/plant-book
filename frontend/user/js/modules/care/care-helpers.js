(function (root) {
  function escFallback(v) {
    if (v == null) return '';
    return String(v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function fmtVND(v) {
    return new Intl.NumberFormat('vi-VN').format(Math.round(v || 0)) + ' VNĐ';
  }

  function getPlants(getPlantsCacheFn) {
    var p = root._allPlantsCache;
    if (Array.isArray(p) && p.length > 0) return p;
    var fromCache = typeof getPlantsCacheFn === 'function' ? getPlantsCacheFn() : [];
    if (Array.isArray(fromCache) && fromCache.length > 0) return fromCache;
    return [];
  }

  function getSelectedPlantMeta() {
    var multiEl = document.getElementById('c-plant-multi-select');
    var isMulti = multiEl && multiEl.style.display === 'block';
    var treeCount = 1;
    var firstPlantId = (document.getElementById('c-plant-id') || {}).value || null;
    if (isMulti) {
      var checked = document.querySelectorAll('.c-plant-checkbox:checked');
      if (checked.length > 0) {
        treeCount = checked.length;
        firstPlantId = checked[0].value;
      }
    }
    return { isMulti: Boolean(isMulti), treeCount: treeCount, firstPlantId: firstPlantId };
  }

  function computeWorkHours(startTime, endTime) {
    if (!startTime || !endTime) return 0;
    var sp = startTime.split(':').map(Number);
    var ep = endTime.split(':').map(Number);
    if (isNaN(sp[0]) || isNaN(ep[0])) return 0;
    var diffMin = (ep[0] * 60 + (ep[1] || 0)) - (sp[0] * 60 + (sp[1] || 0));
    if (diffMin < 0) diffMin += 24 * 60;
    return Number((diffMin / 60).toFixed(1));
  }

  function formatSupplyOptionText(s, escFn) {
    var esc = typeof escFn === 'function' ? escFn : escFallback;
    var pkgQty = parseFloat(s.package_qty) || 1;
    var pkgPrice = parseFloat(s.package_price) || 0;
    var unitPrice = parseFloat(s.unit_price) || 0;
    if (pkgPrice > 0 && pkgQty > 1 && unitPrice >= pkgPrice) {
      unitPrice = pkgPrice / pkgQty;
    }
    var pkgUnit = s.package_unit || s.unit || '';
    var pkgText = s.package_size
      ? (s.package_size.toLowerCase().indexOf(pkgUnit.toLowerCase()) >= 0 ? s.package_size : s.package_size + ' ' + pkgUnit)
      : pkgQty + ' ' + pkgUnit;
    var stock = parseFloat(s.stock_quantity) || 0;
    var isPermanent = s.category === 'Tiền nước' || s.category === 'Nhân công';
    var isOut = !isPermanent && stock <= 0;
    var stockBadge = isPermanent ? '' : (isOut ? ' ⚠️ [HẾT HÀNG]' : ' (Còn: ' + stock + ' ' + s.unit + ')');
    return esc(s.name) + ' (' + pkgText + ') — ' + fmtVND(unitPrice) + ' / ' + s.unit + stockBadge;
  }

  function findLatestFruitAuditForPlant(logs, plantId, beforeDateStr, excludeLogId) {
    if (!plantId) return null;
    var targetDate = (beforeDateStr || new Date().toISOString().slice(0, 10)).slice(0, 10);
    var audits = (logs || []).filter(function (l) {
      if (String(l.plant_id) !== String(plantId)) return false;
      if (l.log_type !== 'Kiểm toán quả') return false;
      if (excludeLogId && String(l.id) === String(excludeLogId)) return false;
      var dStr = l.log_date ? new Date(l.log_date).toISOString().slice(0, 10) : '';
      return !dStr || dStr <= targetDate;
    });
    if (audits.length === 0) return null;
    audits.sort(function (a, b) {
      var dA = a.log_date ? new Date(a.log_date).toISOString().slice(0, 10) : '';
      var dB = b.log_date ? new Date(b.log_date).toISOString().slice(0, 10) : '';
      if (dB !== dA) return dB.localeCompare(dA);
      return (b.id || 0) - (a.id || 0);
    });
    return audits[0];
  }

  function computeFruitDeltaSummary(prevCount, currCount) {
    var delta = currCount - prevCount;
    var pct = prevCount > 0 ? Number(((delta / prevCount) * 100).toFixed(1)) : 0;
    var label = 'Giữ nguyên số quả (0%)';
    var color = '#0284c7';
    var bg = '#e0f2fe';
    if (delta < 0) {
      label = 'Suy giảm ' + Math.abs(delta) + ' quả (' + pct + '%)';
      color = '#dc2626';
      bg = '#fee2e2';
    } else if (delta > 0) {
      label = 'Tăng ' + delta + ' quả (+' + pct + '%)';
      color = '#059669';
      bg = '#dcfce7';
    }
    return { delta: delta, pct: pct, label: label, color: color, bg: bg };
  }

  function setVal(id, val) {
    var el = document.getElementById(id);
    if (el && val !== undefined) el.value = val;
  }

  function buildDetailsString(logType, details) {
    var parts = [];
    var d = details || {};
    if (logType === 'Tưới nước') {
      if (d.method) parts.push('Cách: ' + d.method);
      if (d.amount) parts.push('Lượng: ' + d.amount + ' lít');
    } else if (logType === 'Bón phân') {
      if (d.fertilizer_name) parts.push('Phân: ' + d.fertilizer_name);
      if (d.amount) parts.push('Lượng: ' + d.amount + ' ' + (d.unit || ''));
    } else if (logType === 'Phun thuốc') {
      if (d.pesticide_name) parts.push('Thuốc: ' + d.pesticide_name);
      if (d.amount) parts.push('Lượng: ' + d.amount + ' ' + (d.unit || ''));
    } else if (logType === 'Nhân công') {
      if (d.work_content) parts.push('Nội dung: ' + d.work_content);
      if (d.worker_count) parts.push('Số người: ' + d.worker_count + ' người');
      if (d.time_range) parts.push('Giờ làm: ' + d.time_range);
      var costDisplay = d.batch_total_cost || d.total_cost;
      if (costDisplay) parts.push('Chi phí: ' + fmtVND(costDisplay));
    } else if (logType === 'Cắt lá' || logType === 'Tỉa hoa') {
      if (d.reason) parts.push('Lý do: ' + d.reason);
      if (d.amount) parts.push('Lượng: ' + d.amount);
    } else if (logType === 'Kiểm toán quả') {
      if (d.audit_stage) parts.push('Giai đoạn: ' + d.audit_stage);
      if (d.fruit_count !== undefined) parts.push('Số lượng: ' + d.fruit_count + ' quả');
      if (d.audit_time) parts.push('Giờ đếm: ' + d.audit_time);
      if (d.comparison_text) parts.push(d.comparison_text);
      if (d.reason) parts.push('Ghi nhận: ' + d.reason);
    } else if (logType === 'Thu hoạch') {
      if (d.amount) parts.push('Sản lượng: ' + d.amount + ' ' + (d.unit || 'kg'));
      if (d.fruit_count) parts.push('Số trái: ' + d.fruit_count + ' quả');
      if (d.harvest_comparison_text) parts.push(d.harvest_comparison_text);
      if (d.total_revenue) parts.push('Thu: ' + fmtVND(d.total_revenue));
      if (d.avg_price_per_fruit) parts.push('TB: ' + new Intl.NumberFormat('vi-VN').format(d.avg_price_per_fruit) + ' VNĐ/quả');
      if (d.quality) parts.push('Chất lượng: ' + d.quality);
    } else if (logType === 'Bệnh cây') {
      if (d.disease_name) parts.push('Bệnh: ' + d.disease_name);
      if (d.severity) parts.push('Mức độ: ' + d.severity);
    }
    return parts.join(', ');
  }

  root.PBCareHelpers = {
    escFallback: escFallback,
    fmtVND: fmtVND,
    getPlants: getPlants,
    getSelectedPlantMeta: getSelectedPlantMeta,
    computeWorkHours: computeWorkHours,
    formatSupplyOptionText: formatSupplyOptionText,
    findLatestFruitAuditForPlant: findLatestFruitAuditForPlant,
    computeFruitDeltaSummary: computeFruitDeltaSummary,
    setVal: setVal,
    buildDetailsString: buildDetailsString
  };
})(typeof window !== 'undefined' ? window : globalThis);
