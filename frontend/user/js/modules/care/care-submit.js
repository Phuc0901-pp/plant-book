(function (root) {
  function valTrim(id) {
    var el = document.getElementById(id);
    return el ? String(el.value || '').trim() : '';
  }

  async function queueOfflineAndClose(body, selectedPlants, logType, toastFn) {
    var builder = root.PBCarePayloadBuilder;
    var supplyEl = document.getElementById('c-detail-supply-id');
    var supplyId = supplyEl ? supplyEl.value : '';
    var usageQty = builder ? builder.computeOfflineUsageQty(logType) : 0;
    var offlinePayload = Object.assign({}, body, {
      plant_ids: selectedPlants.map(function (p) { return p.id; }),
      plant_id: selectedPlants.length === 1 ? selectedPlants[0].id : null,
      supply_id: supplyId || null,
      usage_qty: usageQty || 0
    });
    await root.saveOfflineCareLog(offlinePayload);
    if (typeof root.updateOfflineSyncBadge === 'function') root.updateOfflineSyncBadge();
    if (typeof toastFn === 'function') {
      toastFn('💾 Đã lưu nhật ký vào bộ nhớ máy (Ngoại tuyến). Dữ liệu sẽ tự động gửi khi có kết nối mạng!', 'info');
    }
    if (typeof root.closeCareModal === 'function') root.closeCareModal();
  }

  function notifySaveSuccess(logType, lastSavedResult, supplyId, toastFn) {
    if (typeof toastFn !== 'function') return;
    if (logType === 'Thu hoạch' && lastSavedResult && lastSavedResult.batch_code) {
      var compareHint = lastSavedResult.details && lastSavedResult.details.harvest_comparison_text ? (' · ' + lastSavedResult.details.harvest_comparison_text) : '';
      toastFn('🌾 Thu hoạch thành công! Mã Lô VietGAP: ' + lastSavedResult.batch_code + compareHint, 'success');
    } else if (logType === 'Kiểm toán quả') {
      var cmp = lastSavedResult && lastSavedResult.details && lastSavedResult.details.comparison_text ? (' (' + lastSavedResult.details.comparison_text + ')') : '';
      toastFn('🍏 Đã lưu nhật ký Kiểm toán quả thành công!' + cmp, 'success');
    } else if (logType === 'Nhân công') {
      toastFn('👷 Đã ghi nhật ký Nhân công & tự động hạch toán chi phí lên bảng BI!', 'success');
    } else if (supplyId) {
      if (logType === 'Tưới nước') toastFn('💧 Đã ghi nhật ký, quy đổi m³ & tự động hạch toán tiền nước!', 'success');
      else toastFn('🧪 Đã ghi nhật ký & tự động trừ kho, tính chi phí vật tư chính xác!', 'success');
    } else {
      toastFn('Ghi nhật ký chăm sóc thành công!');
    }
  }

  function refreshAllAfterSave() {
    if (typeof root.reloadUserLogs === 'function') root.reloadUserLogs();
    if (typeof root.loadUserDashboard === 'function') root.loadUserDashboard();
    if (typeof root.loadSupplies === 'function') root.loadSupplies();
    if (typeof root.loadSuppliesAnalytics === 'function') root.loadSuppliesAnalytics();
    if (typeof root.updateSuppliesProfitCockpit === 'function') root.updateSuppliesProfitCockpit();
    if (typeof root.loadBiAnalyticsDashboard === 'function') root.loadBiAnalyticsDashboard();
  }

  async function saveCareLog(deps) {
    var d = deps || {};
    var toastFn = d.toast || root.toast;
    var apiFn = d.api;
    var helpers = root.PBCareHelpers;
    var treeSel = root.PBCareTreeSelector;
    var builder = root.PBCarePayloadBuilder;

    var allPlantsCount = helpers ? helpers.getPlants(d.getPlantsCache).length : 0;
    var selectedPlants = treeSel ? treeSel.collectSelectedPlants(allPlantsCount) : [];
    if (allPlantsCount > 0 && selectedPlants.length === 0) {
      if (typeof toastFn === 'function') toastFn('Vui lòng chọn ít nhất một cây trồng!', 'error');
      return;
    }

    var logTypeRaw = (document.getElementById('c-log-type') || {}).value;
    var isHarvestDom = Boolean(document.getElementById('c-detail-harvest-fruit-count') || document.getElementById('c-detail-harvest-amount'));
    var logType = isHarvestDom ? 'Thu hoạch' : logTypeRaw;
    var note = valTrim('c-note');
    var logDate = (document.getElementById('c-log-date') || {}).value || new Date().toISOString().slice(0, 10);
    var body = {
      log_type: logType,
      log_date: logDate,
      note: note,
      operator_name: valTrim('c-operator-name'),
      equipment_used: valTrim('c-equipment-used'),
      media_urls: [],
      details: {}
    };

    var btn = document.getElementById('care-save-btn');
    var oldText = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Đang lưu...'; }

    try {
      var suppliesCache = root._declaredSuppliesCache || [];
      var built = builder ? await builder.buildCareDetails(logType, selectedPlants, suppliesCache, btn, d.uploadDeps) : { details: {}, media_urls: [] };
      body.details = built.details;
      body.media_urls = built.media_urls;

      if (root._activeEditLogId) {
        var plantId = selectedPlants[0].id;
        var editTimeStr = new Date().toLocaleString('vi-VN');
        var logs = typeof d.getLogsCache === 'function' ? d.getLogsCache() : [];
        var originalLog = (logs || []).find(function (l) { return l.id === root._activeEditLogId; });
        var origDetailsStr = '';
        if (originalLog && helpers) {
          var origVal = helpers.buildDetailsString(originalLog.log_type, originalLog.details);
          var origNote = originalLog.note ? (' | Ghi chú gốc: ' + originalLog.note.replace(/\n\(Chỉnh sửa lúc: .*\)/g, '').trim()) : '';
          origDetailsStr = '. Dữ liệu gốc: ' + origVal + origNote;
        }
        var cleanedNote = note.replace(/\n\(Chỉnh sửa lúc: .*\)/g, '').trim();
        body.note = cleanedNote + '\n(Chỉnh sửa lúc: ' + editTimeStr + origDetailsStr + ')';
        if (btn) btn.innerHTML = '<span class="spinner"></span> Cập nhật...';
        await apiFn('/plants/' + plantId + '/logs/' + root._activeEditLogId, { method: 'PUT', body: JSON.stringify(body) });
        if (typeof toastFn === 'function') toastFn('Đã cập nhật nhật ký thành công!');
      } else {
        if (!navigator.onLine && typeof root.saveOfflineCareLog === 'function') {
          await queueOfflineAndClose(body, selectedPlants, logType, toastFn);
          return;
        }
        if (btn) btn.innerHTML = '<span class="spinner"></span> Tạo nhật ký...';
        var lastSavedResult = null;
        var totalSelectedCount = selectedPlants.length;
        var batchPlantIds = selectedPlants.map(function (p) { return parseInt(p.id, 10); }).filter(function (n) { return !isNaN(n) && n > 0; });
        if (totalSelectedCount > 1 && batchPlantIds.length === totalSelectedCount) {
          var batchPayload = Object.assign({}, body, { plant_ids: batchPlantIds, details: Object.assign({}, body.details || {}) });
          var batchRes = await apiFn('/plants/batch-care-logs', { method: 'POST', body: JSON.stringify(batchPayload) });
          lastSavedResult = (batchRes && Array.isArray(batchRes.logs) && batchRes.logs.length > 0) ? batchRes.logs[batchRes.logs.length - 1] : batchRes;
        } else {
          for (var i = 0; i < totalSelectedCount; i++) {
            var plant = selectedPlants[i];
            var reqBody = Object.assign({}, body, { details: Object.assign({}, body.details || {}) });
            if (logType === 'Nhân công' && totalSelectedCount > 1 && reqBody.details.batch_total_cost > 0) {
              var baseTreeCost = Math.floor(reqBody.details.batch_total_cost / totalSelectedCount);
              reqBody.details.total_cost = (i === totalSelectedCount - 1) ? (reqBody.details.batch_total_cost - baseTreeCost * (totalSelectedCount - 1)) : baseTreeCost;
            }
            lastSavedResult = await apiFn('/plants/' + plant.id + '/logs', { method: 'POST', body: JSON.stringify(reqBody) });
          }
        }
        var supplyId = (document.getElementById('c-detail-supply-id') || {}).value;
        notifySaveSuccess(logType, lastSavedResult, supplyId, toastFn);
      }

      if (typeof root.closeCareModal === 'function') root.closeCareModal();
      refreshAllAfterSave();
    } catch (err) {
      var msg = String((err && err.message) || '').toLowerCase();
      var isNetworkErr = !navigator.onLine || msg.indexOf('fetch') >= 0 || msg.indexOf('network') >= 0 || msg.indexOf('offline') >= 0;
      if (isNetworkErr && typeof root.saveOfflineCareLog === 'function' && !root._activeEditLogId) {
        await queueOfflineAndClose(body, selectedPlants, logType, toastFn);
        return;
      }
      if (typeof toastFn === 'function') toastFn('Lỗi lưu nhật ký: ' + err.message, 'error');
    } finally {
      if (btn) { btn.disabled = false; btn.innerHTML = oldText; }
    }
  }

  root.PBCareSubmit = { saveCareLog: saveCareLog };
})(typeof window !== 'undefined' ? window : globalThis);
