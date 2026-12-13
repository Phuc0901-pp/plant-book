(function (root) {
  function onModalExportFarmChange(deps) {
    var d = deps || {};
    var esc = d.esc || function (v) { return String(v == null ? '' : v); };
    var farmSel = document.getElementById('modal-export-farm');
    var plantSel = document.getElementById('modal-export-plant');
    var plotSel = document.getElementById('modal-export-plot-id');
    var typeSel = document.getElementById('modal-export-plant-type');
    var financeWrap = document.getElementById('modal-export-finance-wrap');
    if (financeWrap) financeWrap.style.display = (d.rbac && d.rbac.isFinanceRedacted) ? 'none' : 'flex';
    if (!plantSel) return;
    var farmId = farmSel ? farmSel.value : 'all';
    var allPlants = [];
    try { allPlants = typeof d.getPlantsCache === 'function' ? (d.getPlantsCache() || []) : []; } catch (_) { allPlants = []; }
    var plants = farmId !== 'all' ? allPlants.filter(function (p) { return String(p.farm_id) === String(farmId); }) : allPlants;
    plantSel.innerHTML = '<option value="all">Tất cả cây trồng</option>' + plants.map(function (p) {
      return '<option value="' + p.id + '">Cây #' + esc(p.tree_code || p.id) + ' (' + esc(p.plant_type || '') + ')</option>';
    }).join('');
    if (plotSel) {
      var plotMap = new Map();
      plants.forEach(function (p) { if (p.plot_id) plotMap.set(String(p.plot_id), p.plot_name || p.plot_code || ('Lô #' + p.plot_id)); });
      plotSel.innerHTML = '<option value="all">Tất cả lô trồng</option>' + Array.from(plotMap.entries()).map(function (kv) {
        return '<option value="' + esc(kv[0]) + '">' + esc(kv[1]) + '</option>';
      }).join('');
    }
    if (typeSel) {
      var types = Array.from(new Set(plants.map(function (p) { return String(p.plant_type || '').trim(); }).filter(Boolean)));
      typeSel.innerHTML = '<option value="all">Tất cả chủng loại</option>' + types.map(function (t) {
        return '<option value="' + esc(t) + '">' + esc(t) + '</option>';
      }).join('');
    }
  }

  async function openUserExportLogsModal(deps) {
    var d = deps || {};
    var esc = d.esc || function (v) { return String(v == null ? '' : v); };
    var ef = root.PBLogsExportFilters;
    var farmSel = document.getElementById('modal-export-farm');
    var plantSel = document.getElementById('modal-export-plant');
    var fromEl = document.getElementById('modal-export-date-from');
    var toEl = document.getElementById('modal-export-date-to');
    var titleEl = document.getElementById('modal-export-report-title');
    var erpPlant = d.presetPlantObj || null;
    var rawPlantLogs = (erpPlant && Array.isArray(erpPlant.logs) && erpPlant.logs.length) ? erpPlant.logs
      : ((d.presetPlantId && d.presetPlantId !== 'all' && Array.isArray(root._currentErpEnrichedLogs)) ? root._currentErpEnrichedLogs : []);
    if (rawPlantLogs.length && typeof d.mergeLogsIntoCache === 'function') {
      d.mergeLogsIntoCache(rawPlantLogs.map(function (l) {
        return Object.assign({}, l, {
          farm_id: l.farm_id || (erpPlant && erpPlant.farm_id) || (d.presetFarmId && d.presetFarmId !== 'all' ? d.presetFarmId : null),
          farm_name: l.farm_name || (erpPlant && erpPlant.farm_name) || '',
          plant_id: l.plant_id || (erpPlant && erpPlant.id) || (d.presetPlantId && d.presetPlantId !== 'all' ? d.presetPlantId : null),
          tree_code: l.tree_code || (erpPlant && (erpPlant.tree_code || erpPlant.id)) || '',
          plant_type: l.plant_type || (erpPlant && erpPlant.plant_type) || '',
          plant_variety: l.plant_variety || (erpPlant && erpPlant.plant_variety) || ''
        });
      }));
    }
    var filterFarmSel = document.getElementById('user-log-filter-farm');
    if (farmSel) {
      if (filterFarmSel && filterFarmSel.options && filterFarmSel.options.length > 1) farmSel.innerHTML = filterFarmSel.innerHTML;
      else {
        var farms = [];
        try { farms = typeof d.getFarmsCache === 'function' ? (d.getFarmsCache() || []) : []; } catch (_) { farms = []; }
        farmSel.innerHTML = '<option value="all">Tất cả trang trại</option>' + farms.map(function (f) { return '<option value="' + f.id + '">' + esc(f.name) + '</option>'; }).join('');
      }
      var targetFarm = (d.presetFarmId && d.presetFarmId !== 'all') ? String(d.presetFarmId) : ((filterFarmSel && filterFarmSel.value) || 'all');
      var fOpts = farmSel.options ? Array.from(farmSel.options) : [];
      if (targetFarm !== 'all' && !fOpts.some(function (o) { return String(o.value) === targetFarm; }) && typeof document.createElement === 'function' && farmSel.appendChild) {
        var fOpt = document.createElement('option');
        fOpt.value = targetFarm;
        fOpt.textContent = (erpPlant && erpPlant.farm_name) || ('Trang trại #' + targetFarm);
        farmSel.appendChild(fOpt);
      }
      farmSel.value = targetFarm;
      if (!farmSel.value) farmSel.value = 'all';
    }
    onModalExportFarmChange(d);
    if (plantSel && d.presetPlantId && d.presetPlantId !== 'all') {
      var pOpts = plantSel.options ? Array.from(plantSel.options) : [];
      if (!pOpts.some(function (o) { return String(o.value) === String(d.presetPlantId); }) && typeof document.createElement === 'function' && plantSel.appendChild) {
        var opt = document.createElement('option');
        opt.value = String(d.presetPlantId);
        opt.textContent = 'Cây #' + ((erpPlant && erpPlant.tree_code) || d.presetPlantId) + ((erpPlant && erpPlant.plant_type) ? ' (' + erpPlant.plant_type + ')' : '');
        plantSel.appendChild(opt);
      }
      plantSel.value = String(d.presetPlantId);
    }
    if (titleEl && !titleEl.dataset.userEdited) {
      var selOpt = (farmSel && farmSel.options && farmSel.selectedIndex >= 0) ? farmSel.options[farmSel.selectedIndex] : null;
      var fLbl = (selOpt && farmSel.value !== 'all') ? ' — ' + selOpt.text : '';
      var pLbl = (plantSel && plantSel.value !== 'all' && erpPlant) ? ' · Cây #' + (erpPlant.tree_code || erpPlant.id) : '';
      titleEl.value = 'SỔ NHẬT KÝ CANH TÁC & KIỂM ĐỊNH CHẤT LƯỢNG CÂY TRỒNG' + fLbl + pLbl;
    }
    var logsNow = typeof d.getLogsCache === 'function' ? d.getLogsCache() : [];
    var scoped = ef ? ef.getScopedLogsForExportModal(logsNow) : logsNow;
    var pool = scoped.length ? scoped : logsNow;
    var toYmd = ef ? ef.toYmd : function (v) { return String(v || '').slice(0, 10); };
    var dates = pool.map(function (l) { return toYmd(l.log_date || l.created_at); }).filter(Boolean).sort();
    if (fromEl) fromEl.value = dates.length ? dates[0] : '';
    if (toEl) toEl.value = toYmd(new Date());
    if (ef) { ef.renderCategoryGrid(logsNow, esc); ef.updateUserExportMatchSummary(logsNow); }

    var modal = document.getElementById('user-export-logs-modal');
    if (modal) {
      if (document.body && modal.parentElement !== document.body) document.body.appendChild(modal);
      if (modal.style && modal.style.setProperty) modal.style.setProperty('z-index', '100050', 'important');
      else if (modal.style) modal.style.zIndex = '100050';
      modal.style.display = 'flex';
      if (root.PBLogsUX && root.PBLogsUX.enhanceToolbarTooltips) root.PBLogsUX.enhanceToolbarTooltips();
      if (root.lucide) root.lucide.createIcons();
      if (root.PlantBookI18n && root.PlantBookI18n.applyDomTranslations) root.PlantBookI18n.applyDomTranslations();
    }
    try {
      var freshRes = await d.api('/plants/logs/recent?days=all');
      if (Array.isArray(freshRes) && freshRes.length && typeof d.mergeLogsIntoCache === 'function') {
        d.mergeLogsIntoCache(freshRes);
        var updatedLogs = typeof d.getLogsCache === 'function' ? d.getLogsCache() : [];
        var mScoped = ef ? ef.getScopedLogsForExportModal(updatedLogs) : updatedLogs;
        var mDates = (mScoped.length ? mScoped : updatedLogs).map(function (l) { return toYmd(l.log_date || l.created_at); }).filter(Boolean).sort();
        if (fromEl && mDates.length && (!fromEl.value || mDates[0] < fromEl.value)) fromEl.value = mDates[0];
        if (ef) { ef.renderCategoryGrid(updatedLogs, esc); ef.updateUserExportMatchSummary(updatedLogs); }
      }
    } catch (_) {}
  }

  root.PBLogsExportModal = {
    getScopedLogsForExportModal: function (c) { return root.PBLogsExportFilters ? root.PBLogsExportFilters.getScopedLogsForExportModal(c) : []; },
    updateUserExportMatchSummary: function (c) { return root.PBLogsExportFilters ? root.PBLogsExportFilters.updateUserExportMatchSummary(c) : 0; },
    onModalExportFarmChange: onModalExportFarmChange,
    openUserExportLogsModal: openUserExportLogsModal
  };
})(typeof window !== 'undefined' ? window : globalThis);
