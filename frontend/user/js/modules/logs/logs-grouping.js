(function (root) {
  function groupCareLogs(logs) {
    if (!Array.isArray(logs) || logs.length === 0) return [];
    var hashMod = root.PBLogsHash;
    if (hashMod && typeof hashMod.enrichLogsWithFruitAuditChain === 'function') {
      hashMod.enrichLogsWithFruitAuditChain(logs);
    }
    var isAudit = function (l) { return hashMod && typeof hashMod.isFruitAuditLog === 'function' ? hashMod.isFruitAuditLog(l) : false; };
    var grouped = [];
    var regularGroups = new Map();

    logs.forEach(function (rawLog) {
      var log = JSON.parse(JSON.stringify(rawLog));
      if (log.log_type === 'Bệnh cây' || isAudit(log)) {
        grouped.push(Object.assign({}, log, {
          isDiseaseLog: log.log_type === 'Bệnh cây',
          isFruitAuditLog: isAudit(log),
          targetDisplay: 'Cây #' + (log.tree_code || log.plant_id) + (log.farm_name ? ' (' + log.farm_name + ')' : '')
        }));
        return;
      }
      var d = log.details || {};
      var dateStr = log.log_date ? new Date(log.log_date).toISOString().slice(0, 10) : '';
      var farmId = log.farm_id || 0;
      var logType = log.log_type || 'Chăm sóc';
      var supName = String(d.supply_name || d.fertilizer_name || d.pesticide_name || d.foliar_nutrition || d.fertilizer || d.pesticide || '').trim().toLowerCase();
      var key = dateStr + '__' + farmId + '__' + logType + '__' + supName;

      if (!regularGroups.has(key)) {
        regularGroups.set(key, {
          baseLog: log,
          plantsMap: new Map(),
          farmId: log.farm_id,
          farmName: log.farm_name,
          totalQuantity: 0,
          unit: d.unit || d.package_unit || '',
          totalCost: 0,
          totalRevenue: 0,
          totalFruitCount: 0,
          timesList: [],
          notesList: [],
          occurrenceCount: 0
        });
      }
      var g = regularGroups.get(key);
      g.occurrenceCount += 1;
      if (log.plant_id) g.plantsMap.set(log.plant_id, log.tree_code || String(log.plant_id));
      var qRaw = d.quantity != null ? d.quantity : (d.amount != null ? d.amount : (d.qty != null ? d.qty : (d.dosage != null ? d.dosage : (d.volume != null ? d.volume : d.yield_kg))));
      g.totalQuantity += parseFloat(qRaw || 0) || 0;
      if (!g.unit && (d.unit || d.package_unit)) g.unit = d.unit || d.package_unit;
      g.totalCost += parseFloat(d.total_cost || 0) || 0;
      g.totalRevenue += parseFloat(d.total_revenue || 0) || 0;
      g.totalFruitCount += parseInt(d.fruit_count || 0, 10) || 0;
      var logTime = d.time || (log.log_date ? new Date(log.log_date).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : '');
      if (logTime && g.timesList.indexOf(logTime) < 0) g.timesList.push(logTime);
      if (log.note && log.note.trim() && g.notesList.indexOf(log.note.trim()) < 0) g.notesList.push(log.note.trim());
    });

    var allPlants = root._allPlantsCache || [];
    regularGroups.forEach(function (g) {
      var log = Object.assign({}, g.baseLog);
      log.details = Object.assign({}, log.details || {});
      var plantIds = Array.from(g.plantsMap.keys());
      var treeCodes = Array.from(g.plantsMap.values()).sort(function (a, b) { return (parseInt(a, 10) || 0) - (parseInt(b, 10) || 0); });
      var farmPlantsCount = g.farmId ? allPlants.filter(function (p) { return p.farm_id == g.farmId; }).length : allPlants.length;
      var suffix = g.farmName ? ' (' + g.farmName + ')' : '';
      var targetDisplay = '';
      if (!log.plant_id || log.plant_id === 0 || (treeCodes[0] && String(treeCodes[0]).indexOf('Toàn vườn') >= 0) || (farmPlantsCount > 0 && plantIds.length >= farmPlantsCount)) {
        targetDisplay = 'Toàn vườn' + suffix;
      } else if (treeCodes.length > 1) {
        targetDisplay = 'Cây #' + treeCodes.join(', #') + suffix;
      } else if (treeCodes.length === 1) {
        targetDisplay = 'Cây #' + treeCodes[0] + suffix;
      } else {
        targetDisplay = 'Toàn vườn' + suffix;
      }
      if (g.totalQuantity > 0) {
        var rounded = Number(g.totalQuantity.toFixed(2));
        log.details.quantity = rounded;
        log.details.amount = rounded;
        log.details.unit = g.unit;
      }
      if (g.totalCost > 0) log.details.total_cost = g.totalCost;
      if (g.totalRevenue > 0) log.details.total_revenue = g.totalRevenue;
      if (g.totalFruitCount > 0) log.details.fruit_count = g.totalFruitCount;
      if (g.occurrenceCount > 1) {
        var timesStr = g.timesList.length > 0 ? '[' + g.timesList.join(', ') + '] ' : '';
        var notesCombined = g.notesList.length > 0 ? g.notesList.join('; ') : 'Thực hiện định kỳ trong ngày';
        log.note = timesStr + 'Tổng hợp ' + g.occurrenceCount + ' lượt: ' + notesCombined;
        log.details.time = g.timesList.join(', ');
      } else if (g.timesList.length > 0) {
        log.details.time = g.timesList[0];
      }
      log.timesList = g.timesList || [];
      log.targetDisplay = targetDisplay;
      log.isGrouped = treeCodes.length > 1 || targetDisplay.indexOf('Toàn vườn') === 0 || g.occurrenceCount > 1;
      log.groupedPlantCount = treeCodes.length;
      log.occurrenceCount = g.occurrenceCount;
      grouped.push(log);
    });

    grouped.sort(function (a, b) {
      var timeA = new Date(a.log_date || a.created_at).getTime();
      var timeB = new Date(b.log_date || b.created_at).getTime();
      if (timeB !== timeA) return timeB - timeA;
      return (b.id || 0) - (a.id || 0);
    });
    return grouped;
  }

  function filterAndSortLogs(logs, opts) {
    var o = opts || {};
    var rbac = o.rbac || {};
    var hashMod = root.PBLogsHash;
    var filtered = Array.isArray(logs) ? logs.slice() : [];
    if (rbac.viewPlantsScope === 'assigned') {
      var assignedIds = new Set((rbac.assignedPlantIds || []).map(String));
      if (assignedIds.size > 0) {
        filtered = filtered.filter(function (l) {
          return !l.plant_id || assignedIds.has(String(l.plant_id)) || (l.assigned_to_user_id && String(l.assigned_to_user_id) === String(rbac.userId));
        });
      }
    }
    if (o.farmId && o.farmId !== 'all') {
      filtered = filtered.filter(function (l) { return String(l.farm_id) === o.farmId; });
    }
    if (o.filterType && o.filterType !== 'all') {
      filtered = filtered.filter(function (l) {
        return hashMod && typeof hashMod.matchesUserLogCategory === 'function' ? hashMod.matchesUserLogCategory([o.filterType], l) : l.log_type === o.filterType;
      });
    }
    if (o.diseaseOnly) {
      filtered = filtered.filter(function (l) { return l.log_type === 'Bệnh cây'; });
    }
    if (o.query) {
      var q = String(o.query).trim().toLowerCase();
      if (q) {
        filtered = filtered.filter(function (l) {
          var ds = l.details ? JSON.stringify(l.details).toLowerCase() : '';
          return [String(l.plant_id), String(l.tree_code || ''), l.farm_name, l.note, l.log_type, l.creator_name, ds]
            .some(function (v) { return (v || '').toLowerCase().indexOf(q) >= 0; });
        });
      }
    }
    var resultList = groupCareLogs(filtered);
    var sortBy = o.sortBy || 'date_desc';
    resultList.sort(function (a, b) {
      if (sortBy === 'date_desc') {
        var tA = new Date(a.log_date).getTime(), tB = new Date(b.log_date).getTime();
        return tB !== tA ? tB - tA : (b.id || 0) - (a.id || 0);
      }
      if (sortBy === 'date_asc') {
        var aA = new Date(a.log_date).getTime(), aB = new Date(b.log_date).getTime();
        return aA !== aB ? aA - aB : (a.id || 0) - (b.id || 0);
      }
      if (sortBy === 'disease_first') {
        var dA = a.log_type === 'Bệnh cây', dB = b.log_type === 'Bệnh cây';
        if (dA !== dB) return dA ? -1 : 1;
        return new Date(b.log_date).getTime() - new Date(a.log_date).getTime();
      }
      if (sortBy === 'plant_asc') {
        return (parseInt(a.tree_code || a.plant_id, 10) || a.plant_id) - (parseInt(b.tree_code || b.plant_id, 10) || b.plant_id);
      }
      if (sortBy === 'activity_asc') return (a.log_type || '').localeCompare(b.log_type || '', 'vi');
      return 0;
    });
    return resultList;
  }

  root.PBLogsGrouping = { groupCareLogs: groupCareLogs, filterAndSortLogs: filterAndSortLogs };
})(typeof window !== 'undefined' ? window : globalThis);
