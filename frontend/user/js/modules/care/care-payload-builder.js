(function (root) {
  function valOf(id) {
    var el = document.getElementById(id);
    return el ? el.value : '';
  }

  async function buildCareDetails(logType, selectedPlants, suppliesCache, btn, uploadDeps) {
    var mediaMod = root.PBCareMedia;
    var helpers = root.PBCareHelpers;
    if (logType === 'Tưới nước') {
      var waterAmt = parseFloat(valOf('c-detail-amount'));
      if (isNaN(waterAmt) || waterAmt <= 0) throw new Error('Vui lòng nhập lượng nước hợp lệ!');
      var waterSupId = valOf('c-detail-supply-id');
      var wSup = suppliesCache.find(function (s) { return String(s.id) === String(waterSupId); });
      var wPrice = wSup ? (parseFloat(wSup.unit_price) || 0) : 0;
      return {
        details: {
          method: valOf('c-detail-method'),
          amount: waterAmt,
          unit: 'lít',
          supply_id: waterSupId ? parseInt(waterSupId, 10) : null,
          supply_name: wSup ? wSup.name : 'Nước tưới',
          material_name: wSup ? wSup.name : 'Nước tưới',
          unit_price: wPrice,
          total_cost: Math.round((waterAmt / 1000) * wPrice)
        },
        media_urls: []
      };
    }

    if (logType === 'Bón phân') {
      var fertAmt = parseFloat(valOf('c-detail-amount'));
      if (isNaN(fertAmt) || fertAmt <= 0) throw new Error('Vui lòng nhập liều lượng hợp lệ!');
      var fertSupId = valOf('c-detail-supply-id');
      var fertUnit = valOf('c-detail-unit') || 'gam';
      var fSup = suppliesCache.find(function (s) { return String(s.id) === String(fertSupId); });
      var fName = fSup ? fSup.name : (valOf('c-detail-fertilizer') || 'Phân bón');
      var fQty = fertAmt;
      if (fSup && (fSup.unit === 'kg' || fSup.unit === 'kilogram') && (fertUnit === 'gam' || fertUnit === 'g')) fQty = fertAmt / 1000;
      var fPrice = fSup ? (parseFloat(fSup.unit_price) || 0) : 0;
      return {
        details: {
          fertilizer_name: fName,
          material_name: fName,
          supply_name: fName,
          amount: fertAmt,
          unit: fertUnit,
          supply_id: fertSupId ? parseInt(fertSupId, 10) : null,
          unit_price: fPrice,
          total_cost: Math.round(fQty * fPrice)
        },
        media_urls: []
      };
    }

    if (logType === 'Phun thuốc') {
      var pestAmt = parseFloat(valOf('c-detail-amount'));
      if (isNaN(pestAmt) || pestAmt <= 0) throw new Error('Vui lòng nhập liều lượng hợp lệ!');
      var pestSupId = valOf('c-detail-supply-id');
      var pestUnit = valOf('c-detail-unit') || 'ml';
      var pSup = suppliesCache.find(function (s) { return String(s.id) === String(pestSupId); });
      var pName = pSup ? pSup.name : (valOf('c-detail-pesticide') || 'Thuốc BVTV');
      var pQty = pestAmt;
      if (pSup && (pSup.unit === 'lít' || pSup.unit === 'lit') && (pestUnit === 'ml' || pestUnit === 'cc')) pQty = pestAmt / 1000;
      var pPrice = pSup ? (parseFloat(pSup.unit_price) || 0) : 0;
      return {
        details: {
          pesticide_name: pName,
          material_name: pName,
          supply_name: pName,
          amount: pestAmt,
          unit: pestUnit,
          supply_id: pestSupId ? parseInt(pestSupId, 10) : null,
          unit_price: pPrice,
          total_cost: Math.round(pQty * pPrice)
        },
        media_urls: []
      };
    }

    if (logType === 'Nhân công') {
      var workContent = String(valOf('c-detail-labor-content') || '').trim();
      var workerCount = parseInt(valOf('c-detail-labor-workers'), 10);
      var rawCostInput = parseFloat(valOf('c-detail-labor-cost'));
      var costMode = valOf('c-detail-labor-cost-mode') || 'total';
      var startTime = valOf('c-detail-labor-start-time') || '';
      var endTime = valOf('c-detail-labor-end-time') || '';
      if (!workContent) throw new Error('Vui lòng nhập nội dung thuê nhân công!');
      if (isNaN(workerCount) || workerCount <= 0) throw new Error('Vui lòng nhập số lượng người tham gia hợp lệ!');
      if (isNaN(rawCostInput) || rawCostInput < 0) throw new Error('Vui lòng nhập chi phí thuê nhân công hợp lệ!');

      var treeCount = selectedPlants.length || 1;
      var totalBatchCost = costMode === 'per_person' ? Math.round(rawCostInput * workerCount) : Math.round(rawCostInput);
      var costPerWorker = workerCount > 0 ? Math.round(totalBatchCost / workerCount) : totalBatchCost;
      var workHours = helpers ? helpers.computeWorkHours(startTime, endTime) : 0;
      var timeRange = (startTime && endTime) ? (startTime + ' - ' + endTime) : (startTime || endTime || '');
      var laborSupply = suppliesCache.find(function (s) { return s.category === 'Nhân công'; });
      var laborMedia = mediaMod ? await mediaMod.uploadCareMediaFiles(selectedPlants[0].id, selectedPlants[0].treeCode, 'Nhân công: ' + workContent, btn, uploadDeps) : [];
      return {
        details: {
          work_content: workContent, worker_count: workerCount, cost_mode: costMode, raw_cost_input: rawCostInput,
          cost_per_worker: costPerWorker, batch_total_cost: totalBatchCost, total_cost: Math.round(totalBatchCost / treeCount),
          unit_price: costPerWorker, start_time: startTime, end_time: endTime, work_hours: workHours,
          time_range: timeRange, time: timeRange, amount: workerCount, quantity: Number((workerCount / treeCount).toFixed(4)),
          unit: 'người', supply_id: laborSupply ? laborSupply.id : null,
          supply_name: 'Nhân công: ' + workContent, material_name: 'Nhân công: ' + workContent
        },
        media_urls: laborMedia
      };
    }

    if (logType === 'Kiểm toán quả') {
      var auditStage = valOf('c-detail-audit-stage') || 'Đậu quả';
      var fruitCount = parseInt(valOf('c-detail-audit-fruit-count'), 10);
      var auditTime = valOf('c-detail-audit-time') || '';
      var reason = String(valOf('c-detail-audit-reason') || '').trim();
      if (isNaN(fruitCount) || fruitCount < 0) throw new Error('Vui lòng nhập số lượng quả đếm thực tế hợp lệ (≥ 0)!');
      var auditMedia = mediaMod ? await mediaMod.uploadCareMediaFiles(selectedPlants[0].id, selectedPlants[0].treeCode, 'Kiểm toán ' + auditStage + ': ' + fruitCount + ' quả', btn, uploadDeps) : [];
      return {
        details: { audit_stage: auditStage, fruit_count: fruitCount, amount: fruitCount, unit: 'quả', audit_time: auditTime, time: auditTime, reason: reason },
        media_urls: auditMedia
      };
    }

    if (logType === 'Cắt lá' || logType === 'Tỉa hoa') {
      return { details: { reason: valOf('c-detail-reason'), amount: parseInt(valOf('c-detail-amount'), 10) || 0 }, media_urls: [] };
    }

    if (logType === 'Thu hoạch') {
      var hAmt = parseFloat(valOf('c-detail-harvest-amount')) || 0;
      var hFruits = parseFloat(valOf('c-detail-harvest-fruit-count')) || 0;
      var treeRev = parseFloat(valOf('c-detail-harvest-tree-revenue')) || 0;
      if (hAmt <= 0 && hFruits <= 0) throw new Error('Vui lòng nhập sản lượng hoặc số lượng trái thu hoạch!');
      var tCount = selectedPlants.length || 1;
      return {
        details: {
          amount: hAmt, unit: valOf('c-detail-harvest-unit') || 'kg', fruit_count: hFruits,
          price_per_tree: treeRev, total_revenue: treeRev * tCount,
          avg_price_per_fruit: hFruits > 0 ? Math.round(treeRev / hFruits) : 0,
          quality: valOf('c-detail-harvest-quality') || ''
        },
        media_urls: []
      };
    }

    if (logType === 'Bệnh cây') {
      var diseaseName = String(valOf('c-detail-disease-name') || '').trim();
      if (!diseaseName) throw new Error('Vui lòng nhập tên bệnh hoặc triệu chứng!');
      var disMedia = mediaMod ? await mediaMod.uploadCareMediaFiles(selectedPlants[0].id, selectedPlants[0].treeCode, diseaseName, btn, uploadDeps) : [];
      return {
        details: { disease_name: diseaseName, severity: valOf('c-detail-severity'), description: String(valOf('c-detail-description') || '').trim() },
        media_urls: disMedia
      };
    }

    return { details: {}, media_urls: [] };
  }

  function computeOfflineUsageQty(logType) {
    var amount = parseFloat(valOf('c-detail-amount')) || 1;
    var unit = valOf('c-detail-unit') || 'kg';
    if (logType === 'Tưới nước' || unit === 'gam' || unit === 'g' || unit === 'ml') {
      return amount / 1000;
    }
    return amount;
  }

  root.PBCarePayloadBuilder = {
    buildCareDetails: buildCareDetails,
    computeOfflineUsageQty: computeOfflineUsageQty
  };
})(typeof window !== 'undefined' ? window : globalThis);
