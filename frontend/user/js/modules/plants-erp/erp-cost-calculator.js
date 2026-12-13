(function (root) {
  function fmt() {
    return root.PBPlantsErpFormatters || {};
  }

  function isPesticideType(t) {
    return t.indexOf('thuốc') !== -1 || t.indexOf('thuoc') !== -1 || t.indexOf('pest') !== -1 || t.indexOf('sâu') !== -1 || t.indexOf('bệnh') !== -1;
  }

  function isFertilizerType(t) {
    return t.indexOf('phân') !== -1 || t.indexOf('phan') !== -1 || t.indexOf('fertil') !== -1;
  }

  function isWaterType(t) {
    return t.indexOf('tưới') !== -1 || t.indexOf('tuoi') !== -1 || t.indexOf('water') !== -1;
  }

  function estimateSupplyCost(supplies, matcher, materialName, cost, quantity, fallbackName, defaultUnitPrice, defaultFactor) {
    if (!materialName || cost === 0) {
      var sup = supplies.find(matcher);
      if (sup) {
        materialName = materialName || sup.name;
        var uP = parseFloat(sup.unit_price || sup.price) || defaultUnitPrice;
        cost = cost > 0 ? cost : Math.round(uP * (parseFloat(quantity) ? parseFloat(quantity) / 1000 : defaultFactor));
        if (cost <= 0) cost = defaultUnitPrice;
      } else {
        materialName = materialName || fallbackName;
        if (cost <= 0) cost = defaultUnitPrice;
      }
    }
    return { materialName: materialName, cost: cost };
  }

  function computeMaterialsAndCosts(logs, suppliesCache) {
    var f = fmt();
    var supplies = Array.isArray(suppliesCache) ? suppliesCache : [];
    var totalCost = 0, fertCost = 0, pestCost = 0, waterCost = 0;
    var materialsUsed = [], harvestList = [];
    var totalHarvestRev = 0, totalHarvestFruits = 0, totalHarvestKg = 0;

    var enrichedLogs = (Array.isArray(logs) ? logs : []).map(function (log) {
      var typeStr = String(log.log_type || '').toLowerCase();
      var details = f.parseDetails(log.details);

      if (typeStr.indexOf('kiểm toán quả') !== -1 || typeStr.indexOf('kiem toan qua') !== -1 || Boolean(details.audit_stage || details.fruit_stage)) {
        return Object.assign({}, log, {
          log_type: 'Kiểm toán quả',
          _isFruitAudit: true,
          _fruitAuditItem: {
            stage: details.audit_stage || details.fruit_stage || 'Đậu quả',
            fruit_count: parseInt(details.fruit_count || details.amount || 0, 10) || 0,
            culled_count: parseInt(details.dropped_or_culled_count || 0, 10) || 0,
            estimated_yield_kg: parseFloat(details.estimated_yield_kg || 0) || 0,
            audit_time: details.audit_time || '',
            comparison_text: details.comparison_text || '',
            reason: details.reason || ''
          }
        });
      }

      var isExplicitHarvest = typeStr.indexOf('thu hoạch') !== -1 || typeStr.indexOf('harvest') !== -1;
      var isHarvestByDetails = parseFloat(details.fruit_count) > 0 || parseFloat(details.price_per_tree) > 0 ||
        parseFloat(details.total_revenue) > 0 || parseFloat(details.avg_price_per_fruit) > 0 ||
        (details.quality && !details.pesticide_name && !details.fertilizer_name) ||
        (parseFloat(details.amount) >= 50 && (details.unit === 'kg' || details.unit === 'tấn' || details.unit === 'trái') && (log.equipment_used === 'Kéo' || !details.pesticide_name));

      if (isExplicitHarvest || isHarvestByDetails) {
        log.log_type = 'Thu hoạch';
        var hKg = parseFloat(details.amount || log.quantity || 0) || 0;
        var hUnit = details.unit || log.unit || 'kg';
        var hFruits = parseFloat(details.fruit_count || 0) || 0;
        var hRev = parseFloat(details.price_per_tree || details.total_revenue || log.cost || 0) || 0;
        var hAvg = hFruits > 0 ? (hRev > 0 ? Math.round(hRev / hFruits) : (parseFloat(details.avg_price_per_fruit || 0) || 0)) : 0;
        var harvestItem = {
          date: log.log_date || log.created_at,
          amount: hKg,
          unit: hUnit,
          fruit_count: hFruits,
          revenue: hRev,
          avg_price_per_fruit: hAvg,
          quality: details.quality || 'Loại A (Phân loại xuất khẩu)',
          note: log.note || ''
        };
        totalHarvestRev += hRev;
        totalHarvestFruits += hFruits;
        totalHarvestKg += hKg;
        harvestList.push(harvestItem);
        return Object.assign({}, log, { log_type: 'Thu hoạch', _isHarvest: true, _harvestItem: harvestItem });
      }

      var cost = parseFloat(log.cost || details.cost || details.total_cost || 0) || 0;
      var materialName = log.material_name || details.material_name || details.supply_name || details.fertilizer_name || details.pesticide_name;
      var quantity = log.quantity || details.quantity || details.amount;
      var unit = log.unit || details.unit || '';

      if (isWaterType(typeStr)) {
        if (!materialName) materialName = 'Nước tưới gốc';
        if (!unit) unit = 'lít';
        var numLiters = parseFloat(quantity) || 30;
        if (cost === 0 || cost > 50000) cost = Math.round(numLiters * 15);
        if (!quantity) quantity = 30;
      } else if (isPesticideType(typeStr)) {
        var pestEst = estimateSupplyCost(supplies, function (s) {
          var c = String(s.category || '').toLowerCase();
          var n = String(s.name || '').toLowerCase();
          return c.indexOf('thuốc') !== -1 || n.indexOf('thuốc') !== -1 || n.indexOf('sâu') !== -1 || n.indexOf('bệnh') !== -1;
        }, materialName, cost, quantity, 'Thuốc BVTV sinh học', 35000, 0.05);
        materialName = pestEst.materialName;
        cost = pestEst.cost;
        if (!quantity) { quantity = 1; unit = 'bình 20L'; }
      } else if (typeStr.indexOf('nhân công') !== -1 || typeStr.indexOf('nhan cong') !== -1 || typeStr.indexOf('labor') !== -1) {
        materialName = details.work_content ? ('Nhân công: ' + details.work_content) : (materialName || 'Nhân công canh tác');
        if (details.worker_count) {
          quantity = details.worker_count;
          unit = 'người' + (details.time_range ? (' · ' + details.time_range) : '');
        }
      } else if (isFertilizerType(typeStr)) {
        var fertEst = estimateSupplyCost(supplies, function (s) {
          var c = String(s.category || '').toLowerCase();
          var n = String(s.name || '').toLowerCase();
          return c.indexOf('phân') !== -1 || n.indexOf('phân') !== -1 || n.indexOf('npk') !== -1 || n.indexOf('hữu cơ') !== -1;
        }, materialName, cost, quantity, 'Phân bón NPK vi lượng', 25000, 0.2);
        materialName = fertEst.materialName;
        cost = fertEst.cost;
        if (!quantity) { quantity = 200; unit = 'gam'; }
      }

      if (materialName && cost > 0) {
        materialsUsed.push({
          date: log.log_date || log.created_at,
          type: log.log_type,
          name: materialName,
          quantity: quantity ? (quantity + ' ' + unit).trim() : 'Định mức tiêu chuẩn',
          cost: cost
        });
        totalCost += cost;
        if (isFertilizerType(typeStr)) fertCost += cost;
        else if (isPesticideType(typeStr)) pestCost += cost;
        else if (isWaterType(typeStr)) waterCost += cost;
      }

      return Object.assign({}, log, {
        _materialName: materialName,
        _materialQty: quantity ? (quantity + ' ' + unit).trim() : '',
        _cost: cost
      });
    });

    return {
      enrichedLogs: enrichedLogs,
      materialsUsed: materialsUsed,
      totalCost: totalCost,
      fertCost: fertCost,
      pestCost: pestCost,
      waterCost: waterCost,
      harvestList: harvestList,
      totalHarvestRev: totalHarvestRev,
      totalHarvestFruits: totalHarvestFruits,
      totalHarvestKg: totalHarvestKg
    };
  }

  root.PBPlantsErpCostCalc = {
    computeMaterialsAndCosts: computeMaterialsAndCosts
  };
})(typeof window !== 'undefined' ? window : globalThis);
