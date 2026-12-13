(function (root) {
  function h() {
    return root.PBCertsHelpers;
  }

  function getCheckedExportCategories() {
    const checkedCats = [];
    document.querySelectorAll('#export-categories-container input[name="export-cat"]:checked').forEach(cb => {
      checkedCats.push(cb.value);
    });
    return checkedCats;
  }

  function updateExportModalMatchSummary() {
    const helpers = h();
    const summaryEl = document.getElementById('export-modal-match-summary');
    const plant = helpers.getPlantData();
    if (!summaryEl || !plant) return 0;
    const fromDate = (document.getElementById('export-from-date') || {}).value || '';
    const toDate = (document.getElementById('export-to-date') || {}).value || '';
    const checkedCats = getCheckedExportCategories();
    if (checkedCats.length === 0) {
      summaryEl.textContent = 'Vui lòng chọn ít nhất 1 hạng mục canh tác để xuất báo cáo.';
      summaryEl.style.background = '#fef2f2';
      summaryEl.style.borderColor = '#fecaca';
      summaryEl.style.color = '#991b1b';
      return 0;
    }
    const logs = plant.logs || [];
    const count = logs.filter(log => {
      const rawDate = log.log_date || log.created_at;
      const logDateStr = helpers.toPublicLocalYmd(rawDate);
      const inDate = (!fromDate || !logDateStr || logDateStr >= fromDate) && (!toDate || !logDateStr || logDateStr <= toDate);
      return inDate && helpers.matchesExportCategory(checkedCats, log);
    }).length;
    summaryEl.style.background = '#ecfdf5';
    summaryEl.style.borderColor = '#a7f3d0';
    summaryEl.style.color = '#065f46';
    summaryEl.textContent = `Đã chọn ${checkedCats.length} hạng mục · Sẵn sàng xuất ${count} nhật ký hỗ trợ hồ sơ VietGAP / GlobalG.A.P.`;
    return count;
  }

  function bindCategoryChangeListener(container) {
    if (!container || (container.dataset && container.dataset.pbCertCatBound === '1')) return;
    if (container.dataset) container.dataset.pbCertCatBound = '1';
    container.addEventListener('change', (e) => {
      if (e.target && e.target.name === 'export-cat') {
        updateExportModalMatchSummary();
      }
    });
  }

  function openExportModal() {
    const helpers = h();
    const plant = helpers.getPlantData();
    if (!plant) {
      helpers.notify('Dữ liệu cây trồng chưa được tải xong.', 'warning');
      return;
    }
    const fromDateInput = document.getElementById('export-from-date');
    const toDateInput = document.getElementById('export-to-date');
    const today = new Date().toISOString().split('T')[0];
    if (toDateInput) toDateInput.value = today;

    const logs = plant.logs || [];
    const logDates = logs
      .map(l => (l.log_date || l.created_at) ? new Date(l.log_date || l.created_at).toISOString().split('T')[0] : '')
      .filter(Boolean)
      .sort();

    if (fromDateInput) {
      if (logDates.length > 0) {
        fromDateInput.value = logDates[0];
      } else if (plant.created_at) {
        fromDateInput.value = new Date(plant.created_at).toISOString().split('T')[0];
      } else {
        const oneYearAgo = new Date();
        oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);
        fromDateInput.value = oneYearAgo.toISOString().split('T')[0];
      }
    }

    const categories = ['Kiểm toán quả', 'Phun thuốc', 'Bón phân', 'Tưới nước', 'Nhân công', 'Bệnh cây', 'Thu hoạch'];
    logs.forEach(l => {
      if (l.log_type && !categories.includes(l.log_type) && !helpers.LEGACY_LABOR_ALIASES.includes(l.log_type)) {
        categories.push(l.log_type);
      }
    });

    const container = document.getElementById('export-categories-container');
    if (container) {
      container.innerHTML = categories.map(cat => {
        const label = cat === 'Nhân công' ? 'Thuê nhân công' : cat;
        const cnt = logs.filter(l => helpers.matchesExportCategory([cat], l)).length;
        return `
          <label class="export-category-item" style="justify-content:space-between;">
            <span style="display:inline-flex; align-items:center; gap:7px;">
              <input type="checkbox" name="export-cat" value="${helpers.escHtml(cat)}" checked>
              <span>${helpers.escHtml(label)}</span>
            </span>
            <span style="font-size:11px; font-weight:800; color:#047857; background:#ecfdf5; border:1px solid #a7f3d0; padding:1px 6px; border-radius:999px;">${cnt}</span>
          </label>
        `;
      }).join('');
      bindCategoryChangeListener(container);
    }

    updateExportModalMatchSummary();
    const modal = document.getElementById('export-modal');
    if (modal) modal.classList.add('active');
    document.body.style.overflow = 'hidden';
    if (root.PlantBookI18n && typeof root.PlantBookI18n.applyDomTranslations === 'function') {
      root.PlantBookI18n.applyDomTranslations();
    }
  }

  function closeExportModal() {
    const modal = document.getElementById('export-modal');
    if (modal) modal.classList.remove('active');
    document.body.style.overflow = '';
  }

  function toggleAllExportCategories(select) {
    document.querySelectorAll('#export-categories-container input[type="checkbox"]').forEach(cb => {
      cb.checked = select;
    });
    updateExportModalMatchSummary();
  }

  function selectExportCategoriesPreset(preset) {
    document.querySelectorAll('#export-categories-container input[type="checkbox"]').forEach(cb => {
      if (preset === 'all') cb.checked = true;
      else if (preset === 'none') cb.checked = false;
      else if (preset === 'fruit_audit') cb.checked = (cb.value === 'Kiểm toán quả' || cb.value === 'Thu hoạch');
      else if (preset === 'phi_safety') cb.checked = (cb.value === 'Phun thuốc' || cb.value === 'Bón phân' || cb.value === 'Bệnh cây');
    });
    updateExportModalMatchSummary();
  }

  function generateExportReport() {
    const helpers = h();
    const fromDate = (document.getElementById('export-from-date') || {}).value || '';
    const toDate = (document.getElementById('export-to-date') || {}).value || '';
    const standard = (document.getElementById('export-standard-select') || {}).value || 'vietgap_globalgap_iso';
    const checkedCats = getCheckedExportCategories();

    if (checkedCats.length === 0) {
      helpers.notify('Vui lòng chọn ít nhất một hạng mục nhật ký để xuất.', 'warning');
      return;
    }

    const targetId = helpers.getTargetPlantId(helpers.getPlantData());
    if (!targetId) {
      helpers.notify('Không xác định được mã cây trồng để xuất báo cáo.', 'error');
      return;
    }

    const reportUrl = `/plant/${encodeURIComponent(targetId)}/report?from=${fromDate}&to=${toDate}&categories=${encodeURIComponent(checkedCats.join(','))}&standard=${encodeURIComponent(standard)}`;
    root.open(reportUrl, '_blank');
    closeExportModal();
  }

  root.PBCertsExportModal = {
    getCheckedExportCategories: getCheckedExportCategories,
    updateExportModalMatchSummary: updateExportModalMatchSummary,
    openExportModal: openExportModal,
    closeExportModal: closeExportModal,
    toggleAllExportCategories: toggleAllExportCategories,
    selectExportCategoriesPreset: selectExportCategoriesPreset,
    generateExportReport: generateExportReport
  };
})(typeof window !== 'undefined' ? window : globalThis);
