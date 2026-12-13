(function (root) {
  function getAllAvailableReportCategories(plantData) {
    var h = root.PBReportHelpers || {};
    var base = h.BASE_REPORT_CATEGORIES || [];
    var aliases = h.LEGACY_LABOR_ALIASES || [];
    var cats = base.map(function (c) { return { value: c.value, label: c.label }; });
    var knownValues = new Set(cats.map(function (c) { return c.value; }));
    ((plantData && plantData.logs) || []).forEach(function (l) {
      if (l && l.log_type && !knownValues.has(l.log_type) && !aliases.includes(l.log_type)) {
        knownValues.add(l.log_type);
        cats.push({ value: l.log_type, label: l.log_type });
      }
    });
    return cats;
  }

  function countLogsForCategory(plantData, catValue) {
    var h = root.PBReportHelpers || {};
    var logs = (plantData && plantData.logs) || [];
    return logs.filter(function (l) {
      return h.matchesReportCategory ? h.matchesReportCategory([catValue], l) : false;
    }).length;
  }

  function readReportConfigFromModal() {
    var fromEl = document.getElementById('report-cfg-from');
    var toEl = document.getElementById('report-cfg-to');
    var stdEl = document.getElementById('report-cfg-standard');
    var checkedCats = [];
    document.querySelectorAll('#report-cfg-categories-grid input[name="report_cfg_cat"]:checked').forEach(function (cb) {
      checkedCats.push(cb.value);
    });
    return {
      fromDate: fromEl ? fromEl.value : '',
      toDate: toEl ? toEl.value : '',
      checkedCats: checkedCats,
      standard: stdEl ? stdEl.value : 'vietgap_globalgap_iso',
      explicitCats: true
    };
  }

  function updateReportConfigMatchCount(plantData) {
    var banner = document.getElementById('report-cfg-match-count');
    if (!banner || !plantData) return 0;
    var h = root.PBReportHelpers || {};
    var ac = root.PBReportAuditChain || {};
    var cfg = readReportConfigFromModal();
    var logs = ac.enrichReportLogsWithFruitAuditChain ? ac.enrichReportLogsWithFruitAuditChain(plantData.logs || []) : (plantData.logs || []);
    var matched = h.filterReportLogsByConfig ? h.filterReportLogsByConfig(logs, cfg) : logs;
    if (cfg.checkedCats.length === 0) {
      banner.textContent = 'Vui lòng chọn ít nhất 1 hạng mục canh tác để xuất báo cáo.';
      banner.style.background = '#fef2f2';
      banner.style.borderColor = '#fecaca';
      banner.style.color = '#991b1b';
      return 0;
    }
    banner.style.background = '#ecfdf5';
    banner.style.borderColor = '#a7f3d0';
    banner.style.color = '#065f46';
    banner.textContent = 'Đã chọn ' + cfg.checkedCats.length + ' hạng mục · Sẵn sàng xuất ' + matched.length + ' nhật ký canh tác hỗ trợ hồ sơ VietGAP / GlobalG.A.P.';
    return matched.length;
  }

  function openReportConfigModal(plantData, activeConfig, defaultMode) {
    if (!plantData) {
      alert('Dữ liệu cây trồng đang được tải. Vui lòng đợi giây lát.');
      return;
    }
    var h = root.PBReportHelpers || {};
    var esc = h.esc || function (v) { return String(v == null ? '' : v); };
    var grid = document.getElementById('report-cfg-categories-grid');
    var fromEl = document.getElementById('report-cfg-from');
    var toEl = document.getElementById('report-cfg-to');
    var stdEl = document.getElementById('report-cfg-standard');
    var titleEl = document.getElementById('report-cfg-modal-title');
    var cfg = activeConfig || {};

    if (titleEl) {
      if (defaultMode === 'csv') titleEl.textContent = 'Chọn Hạng Mục Canh Tác Trước Khi Xuất CSV (Excel)';
      else if (defaultMode === 'print') titleEl.textContent = 'Chọn Hạng Mục Canh Tác Trước Khi In / Tải PDF';
      else titleEl.textContent = 'Cấu Hình Hạng Mục Xuất Báo Cáo';
    }
    if (fromEl) fromEl.value = cfg.fromDate || '';
    if (toEl) toEl.value = cfg.toDate || '';
    if (stdEl && cfg.standard) stdEl.value = cfg.standard;

    if (grid) {
      var cats = getAllAvailableReportCategories(plantData);
      var activeSet = new Set(cfg.checkedCats || []);
      grid.innerHTML = cats.map(function (c) {
        var cnt = countLogsForCategory(plantData, c.value);
        var checkedAttr = (!cfg.explicitCats || activeSet.has(c.value)) ? 'checked' : '';
        return '<label class="report-cfg-cat-item"><span style="display:flex; align-items:center; gap:7px; min-width:0;"><input type="checkbox" name="report_cfg_cat" value="' + esc(c.value) + '" ' + checkedAttr + ' onchange="updateReportConfigMatchCount()"><span>' + esc(c.label) + '</span></span><span class="report-cfg-cat-count">' + cnt + '</span></label>';
      }).join('');
    }

    updateReportConfigMatchCount(plantData);
    var modal = document.getElementById('report-export-config-modal');
    if (modal) modal.style.display = 'flex';
    if (window.lucide && typeof window.lucide.createIcons === 'function') window.lucide.createIcons();
    if (window.PlantBookI18n && typeof window.PlantBookI18n.applyDomTranslations === 'function') {
      window.PlantBookI18n.applyDomTranslations();
    }
  }

  function closeReportConfigModal() {
    var modal = document.getElementById('report-export-config-modal');
    if (modal) modal.style.display = 'none';
  }

  function selectReportConfigCategoriesPreset(preset, plantData) {
    var boxes = document.querySelectorAll('#report-cfg-categories-grid input[name="report_cfg_cat"]');
    boxes.forEach(function (cb) {
      if (preset === 'all') cb.checked = true;
      else if (preset === 'none') cb.checked = false;
      else if (preset === 'fruit_audit') cb.checked = (cb.value === 'Kiểm toán quả' || cb.value === 'Thu hoạch');
      else if (preset === 'phi_safety') cb.checked = (cb.value === 'Phun thuốc' || cb.value === 'Bón phân' || cb.value === 'Bệnh cây');
    });
    updateReportConfigMatchCount(plantData);
  }

  function setReportConfigDatePreset(preset, plantData) {
    var fromEl = document.getElementById('report-cfg-from');
    var toEl = document.getElementById('report-cfg-to');
    if (!fromEl || !toEl) return;
    var today = new Date();
    var todayIso = today.toISOString().slice(0, 10);
    if (preset === 'all') {
      fromEl.value = '';
      toEl.value = '';
    } else if (preset === '30d') {
      fromEl.value = new Date(today.getTime() - 30 * 86400000).toISOString().slice(0, 10);
      toEl.value = todayIso;
    } else if (preset === '90d') {
      fromEl.value = new Date(today.getTime() - 90 * 86400000).toISOString().slice(0, 10);
      toEl.value = todayIso;
    } else if (preset === 'year') {
      fromEl.value = today.getFullYear() + '-01-01';
      toEl.value = todayIso;
    }
    updateReportConfigMatchCount(plantData);
  }

  root.PBReportConfigModal = {
    getAllAvailableReportCategories: getAllAvailableReportCategories,
    countLogsForCategory: countLogsForCategory,
    openReportConfigModal: openReportConfigModal,
    closeReportConfigModal: closeReportConfigModal,
    readReportConfigFromModal: readReportConfigFromModal,
    updateReportConfigMatchCount: updateReportConfigMatchCount,
    selectReportConfigCategoriesPreset: selectReportConfigCategoriesPreset,
    setReportConfigDatePreset: setReportConfigDatePreset
  };
})(typeof window !== 'undefined' ? window : globalThis);
