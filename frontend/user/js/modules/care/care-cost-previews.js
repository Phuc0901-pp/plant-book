(function (root) {
  function getTreeCountForCost() {
    var multiEl = document.getElementById('c-plant-multi-select');
    if (multiEl && multiEl.style.display === 'block') {
      return document.querySelectorAll('.c-plant-checkbox:checked').length || 1;
    }
    return 1;
  }

  function calculateWaterCostPreview() {
    var amountLiters = parseFloat((document.getElementById('c-detail-amount') || {}).value) || 0;
    var supplyId = (document.getElementById('c-detail-supply-id') || {}).value;
    var volEl = document.getElementById('water-calc-vol');
    var costEl = document.getElementById('water-calc-cost');
    if (!volEl || !costEl) return;

    var helpers = root.PBCareHelpers;
    var fmtVND = helpers ? helpers.fmtVND : function (v) { return Math.round(v) + ' VNĐ'; };
    var treeCount = getTreeCountForCost();
    var singleVolumeM3 = amountLiters / 1000;
    var totalVolumeM3 = singleVolumeM3 * treeCount;

    if (treeCount > 1) {
      volEl.textContent = amountLiters + ' Lít/cây x ' + treeCount + ' cây = ' + (amountLiters * treeCount) + ' Lít (' + (totalVolumeM3 < 0.01 ? totalVolumeM3.toFixed(3) : totalVolumeM3.toFixed(2)) + ' m³)';
    } else {
      volEl.textContent = amountLiters + ' Lít = ' + (singleVolumeM3 < 0.01 ? singleVolumeM3.toFixed(3) : singleVolumeM3.toFixed(2)) + ' m³';
    }

    if (!supplyId) {
      costEl.textContent = '0 VNĐ (Không hạch toán)';
      return;
    }

    var supplies = root._declaredSuppliesCache || [];
    var supply = supplies.find(function (s) { return s.id == supplyId; });
    var unitPriceM3 = supply ? (parseFloat(supply.unit_price) || 0) : 0;
    var singleCost = singleVolumeM3 * unitPriceM3;
    var totalCost = singleCost * treeCount;

    costEl.textContent = treeCount > 1
      ? fmtVND(totalCost) + ' (' + fmtVND(singleCost) + '/cây)'
      : fmtVND(totalCost);
  }

  function calculateCareSupplyCostPreview() {
    var logType = (document.getElementById('c-log-type') || {}).value;
    if (logType === 'Tưới nước') {
      calculateWaterCostPreview();
      return;
    }

    var amount = parseFloat((document.getElementById('c-detail-amount') || {}).value) || 0;
    var unit = ((document.getElementById('c-detail-unit') || {}).value || 'gam').toLowerCase().trim();
    var supplyId = (document.getElementById('c-detail-supply-id') || {}).value;
    var volEl = document.getElementById('supply-calc-vol');
    var costEl = document.getElementById('supply-calc-cost');
    if (!volEl || !costEl) return;

    var helpers = root.PBCareHelpers;
    var fmtVND = helpers ? helpers.fmtVND : function (v) { return Math.round(v) + ' VNĐ'; };
    var treeCount = getTreeCountForCost();
    var supplies = root._declaredSuppliesCache || [];
    var supply = supplies.find(function (s) { return s.id == supplyId; });

    if (!supply || !supplyId) {
      volEl.textContent = amount + ' ' + unit;
      costEl.textContent = '0 VNĐ (Chưa chọn vật tư)';
      return;
    }

    var supUnit = (supply.unit || 'kg').toLowerCase().trim();
    var unitPrice = parseFloat(supply.unit_price) || 0;
    var singleBaseQty = amount;
    if ((supUnit === 'kg' || supUnit === 'kilogram') && (unit === 'gam' || unit === 'g' || unit === 'gram' || unit === 'gr')) {
      singleBaseQty = amount / 1000;
    } else if ((supUnit === 'lít' || supUnit === 'lit' || supUnit === 'l') && (unit === 'ml' || unit === 'cc')) {
      singleBaseQty = amount / 1000;
    } else if ((supUnit === 'm3' || supUnit === 'm³') && (unit === 'lít' || unit === 'lit' || unit === 'l')) {
      singleBaseQty = amount / 1000;
    }

    var totalBaseQty = singleBaseQty * treeCount;
    var singleCost = singleBaseQty * unitPrice;
    var totalCost = singleCost * treeCount;

    if (treeCount > 1) {
      volEl.textContent = amount + ' ' + unit + '/cây x ' + treeCount + ' cây = ' + (amount * treeCount).toLocaleString('vi-VN') + ' ' + unit + ' (' + (totalBaseQty < 0.01 ? totalBaseQty.toFixed(4) : totalBaseQty.toFixed(3)) + ' ' + supply.unit + ')';
      costEl.textContent = fmtVND(totalCost) + ' (' + fmtVND(singleCost) + '/cây)';
    } else {
      volEl.textContent = amount + ' ' + unit + ' = ' + (singleBaseQty < 0.01 ? singleBaseQty.toFixed(4) : singleBaseQty.toFixed(3)) + ' ' + supply.unit;
      costEl.textContent = fmtVND(totalCost);
    }
  }

  function calculateLaborCostPreview() {
    var workerCount = parseInt((document.getElementById('c-detail-labor-workers') || {}).value, 10) || 0;
    var rawCostInput = parseFloat((document.getElementById('c-detail-labor-cost') || {}).value);
    var costVal = isNaN(rawCostInput) ? 0 : rawCostInput;
    var costMode = (document.getElementById('c-detail-labor-cost-mode') || {}).value || 'total';
    var startTime = (document.getElementById('c-detail-labor-start-time') || {}).value || '';
    var endTime = (document.getElementById('c-detail-labor-end-time') || {}).value || '';

    var helpers = root.PBCareHelpers;
    var fmtVND = helpers ? helpers.fmtVND : function (v) { return Math.round(v) + ' VNĐ'; };
    var treeCount = getTreeCountForCost();
    var workHours = helpers ? helpers.computeWorkHours(startTime, endTime) : 0;

    var totalBatchCost = costMode === 'per_person' ? Math.round(costVal * (workerCount || 1)) : Math.round(costVal);
    var avgPerWorker = workerCount > 0 ? Math.round(totalBatchCost / workerCount) : totalBatchCost;
    var perTreeCost = treeCount > 0 ? Math.round(totalBatchCost / treeCount) : totalBatchCost;

    var workersTimeEl = document.getElementById('labor-calc-workers-time');
    var avgWorkerEl = document.getElementById('labor-calc-avg-worker');
    var totalCostEl = document.getElementById('labor-calc-total-cost');
    var treeNoteEl = document.getElementById('labor-calc-tree-note');

    if (workersTimeEl) {
      var wText = workerCount > 0 ? workerCount + ' người' : 'Chưa nhập số người';
      var tText = (startTime && endTime)
        ? startTime + ' → ' + endTime + (workHours > 0 ? ' (' + workHours + 'h)' : '')
        : (startTime ? 'Từ ' + startTime : (endTime ? 'Đến ' + endTime : 'Chưa chọn giờ'));
      workersTimeEl.textContent = wText + ' · ' + tText;
    }
    if (avgWorkerEl) {
      avgWorkerEl.textContent = (workerCount > 0 && totalBatchCost > 0) ? 'Bình quân: ' + fmtVND(avgPerWorker) + ' / người' : 'Đơn giá: — VNĐ / người';
    }
    if (totalCostEl) totalCostEl.textContent = fmtVND(totalBatchCost);
    if (treeNoteEl) {
      treeNoteEl.textContent = treeCount > 1 ? 'Phân bổ ' + treeCount + ' cây: ' + fmtVND(perTreeCost) + '/cây' : '1 cây (' + fmtVND(perTreeCost) + '/cây)';
    }
  }

  function selectLaborWorkContent(val, btnEl) {
    var el = document.getElementById('c-detail-labor-content');
    if (el) { el.value = val; el.focus(); }
    if (btnEl && btnEl.parentElement) {
      btnEl.parentElement.querySelectorAll('button').forEach(function (b) {
        b.style.borderColor = '#cbd5e1';
        b.style.background = '#f8fafc';
        b.style.color = '#1e293b';
        b.style.fontWeight = '600';
      });
      btnEl.style.borderColor = '#2563eb';
      btnEl.style.background = '#eff6ff';
      btnEl.style.color = '#1d4ed8';
      btnEl.style.fontWeight = '700';
    }
  }

  root.PBCareCostPreviews = {
    calculateWaterCostPreview: calculateWaterCostPreview,
    calculateCareSupplyCostPreview: calculateCareSupplyCostPreview,
    calculateLaborCostPreview: calculateLaborCostPreview,
    selectLaborWorkContent: selectLaborWorkContent
  };
})(typeof window !== 'undefined' ? window : globalThis);
