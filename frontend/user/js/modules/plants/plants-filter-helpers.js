(function (root) {
  function sortPlantsByHealthThenId(plants) {
    if (!Array.isArray(plants)) return [];
    return plants.slice().sort(function (a, b) {
      var isDiseaseA = a.health_status && a.health_status !== 'Bình thường' && a.health_status !== 'Tốt';
      var isDiseaseB = b.health_status && b.health_status !== 'Bình thường' && b.health_status !== 'Tốt';
      if (isDiseaseA && !isDiseaseB) return -1;
      if (!isDiseaseA && isDiseaseB) return 1;
      var codeA = parseInt(a.tree_code || a.id, 10) || a.id;
      var codeB = parseInt(b.tree_code || b.id, 10) || b.id;
      return codeA - codeB;
    });
  }

  function filterPlantsList(list, opts) {
    var o = opts || {};
    var filtered = Array.isArray(list) ? list.slice() : [];
    if (o.farmId) {
      filtered = filtered.filter(function (p) { return String(p.farm_id) === String(o.farmId); });
    }
    if (!o.useGpsNearby && o.rangeFilter && o.rangeFilter !== 'all') {
      var parts = String(o.rangeFilter).split('-');
      if (parts.length === 2) {
        var min = parseInt(parts[0], 10), max = parseInt(parts[1], 10);
        filtered = filtered.filter(function (p) {
          var rawCode = String(p.tree_code || p.id || '').replace(/\D/g, '');
          var num = parseInt(rawCode, 10);
          return !isNaN(num) && num >= min && num <= max;
        });
      }
    }
    if (o.query) {
      var q = String(o.query).trim().toLowerCase();
      if (q) {
        filtered = filtered.filter(function (p) {
          return [p.tree_code, String(p.id), p.plant_type, p.plant_variety, p.location]
            .some(function (v) { return String(v || '').toLowerCase().includes(q); });
        });
      }
    }
    return filtered;
  }

  function calculatePlantAge(plantingDateStr) {
    if (!plantingDateStr) return '';
    var plantingDate = new Date(plantingDateStr);
    if (isNaN(plantingDate.getTime())) return '';
    var today = new Date();
    if (plantingDate > today) return 'Mới ươm (Chưa đến ngày trồng)';
    var years = today.getFullYear() - plantingDate.getFullYear();
    var months = today.getMonth() - plantingDate.getMonth();
    var days = today.getDate() - plantingDate.getDate();
    if (days < 0) {
      months -= 1;
      days += new Date(today.getFullYear(), today.getMonth(), 0).getDate();
    }
    if (months < 0) {
      years -= 1;
      months += 12;
    }
    var parts = [];
    if (years > 0) parts.push(years + ' năm');
    if (months > 0) parts.push(months + ' tháng');
    if (years === 0 && months === 0) parts.push(days + ' ngày');
    else if (years === 0 && days > 0 && months < 3) parts.push(days + ' ngày');
    return parts.join(' ') || '0 ngày';
  }

  function normalizePlotName(val) {
    if (!val || typeof val !== 'string') return '';
    var trimmed = val.trim();
    if (!trimmed) return '';
    if (/^l[ôo]\s+/i.test(trimmed)) return 'Lô ' + trimmed.replace(/^l[ôo]\s+/i, '').trim();
    return 'Lô ' + trimmed;
  }

  function autoSequenceRowsInPlot(matrix) {
    if (!Array.isArray(matrix)) return;
    var plotCounters = {};
    matrix.forEach(function (item) {
      var plot = item.plot_code ? normalizePlotName(item.plot_code) : (item.location ? normalizePlotName(item.location) : '');
      if (plot) {
        item.plot_code = plot;
        if (!plotCounters[plot]) plotCounters[plot] = 1;
        item.row_number = Math.min(plotCounters[plot], 99);
        plotCounters[plot]++;
        item.location = plot + ' - Hàng ' + item.row_number;
      }
    });
  }

  root.PBPlantsFilter = {
    sortPlantsByHealthThenId: sortPlantsByHealthThenId,
    filterPlantsList: filterPlantsList,
    calculatePlantAge: calculatePlantAge,
    normalizePlotName: normalizePlotName,
    autoSequenceRowsInPlot: autoSequenceRowsInPlot
  };
})(typeof window !== 'undefined' ? window : globalThis);
