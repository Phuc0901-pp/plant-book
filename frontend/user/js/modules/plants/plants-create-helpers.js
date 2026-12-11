(function () {
  function buildUserRangePreview(opts) {
    const { rawStart, rawEnd, prefix, padZeros, esc } = opts || {};
    const safeEsc = typeof esc === 'function' ? esc : (s) => String(s ?? '');
    const start = parseInt(rawStart, 10);
    const end = parseInt(rawEnd, 10);

    if (isNaN(start) || isNaN(end)) {
      return {
        html: '<span style="display:inline-flex; align-items:center; gap:4px;"><i data-lucide="info" class="lucide-xs"></i> Nhập số bắt đầu và số kết thúc để xem trước danh sách cây.</span>',
        btnText: 'Tạo Cây Hàng Loạt',
      };
    }
    if (start > end) {
      return {
        html: '<span style="color:#dc2626; font-weight:800; display:inline-flex; align-items:center; gap:4px;"><i data-lucide="alert-circle" class="lucide-xs"></i> Số bắt đầu phải nhỏ hơn hoặc bằng số kết thúc!</span>',
        btnText: 'Tạo Cây Hàng Loạt',
      };
    }
    const count = end - start + 1;
    if (count > 500) {
      return {
        html: `<span style="color:#dc2626; font-weight:800; display:inline-flex; align-items:center; gap:4px;"><i data-lucide="alert-triangle" class="lucide-xs"></i> Số lượng ${count} cây vượt quá giới hạn 500 cây mỗi lần!</span>`,
        btnText: null,
      };
    }
    const padLen = padZeros ? Math.max(String(rawStart).length, String(rawEnd).length) : 0;
    const fmt = (n) => (padLen > 1 ? String(n).padStart(padLen, '0') : String(n));
    const firstCode = `${prefix || ''}${fmt(start)}`;
    const lastCode = `${prefix || ''}${fmt(end)}`;
    const secondCode = count > 2 ? `${prefix || ''}${fmt(start + 1)}` : '';

    let html = `<span style="display:inline-flex; align-items:center; gap:4px;"><i data-lucide="check-circle-2" class="lucide-xs" style="color:#059669;"></i> Sẽ tạo <strong>${count} cây</strong>: <code>${safeEsc(firstCode)}</code></span>`;
    if (secondCode) html += `, <code>${safeEsc(secondCode)}</code>`;
    if (count > 3) html += `, ...`;
    if (count > 1) html += `, <code>${safeEsc(lastCode)}</code>`;
    return { html, btnText: `Tạo ${count} Cây Hàng Loạt` };
  }

  function updateUserRangePreviewDom(mode, esc) {
    if (mode !== 'range') return;
    const prefix = (document.getElementById('user-plant-range-prefix')?.value || '').trim();
    const rawStart = document.getElementById('user-plant-range-start')?.value;
    const rawEnd = document.getElementById('user-plant-range-end')?.value;
    const padZeros = document.getElementById('user-plant-range-pad-zeros')?.checked;
    const previewEl = document.getElementById('user-plant-range-preview-text');
    const btnText = document.getElementById('user-plant-save-btn-text');
    const res = buildUserRangePreview({ rawStart, rawEnd, prefix, padZeros, esc });
    if (previewEl) {
      previewEl.innerHTML = res.html;
      if (window.lucide) { try { window.lucide.createIcons(); } catch (_) {} }
    }
    if (btnText && res.btnText) btnText.textContent = res.btnText;
  }

  function togglePastDiseaseChip(btn, diseaseName) {
    if (!btn) return;
    const isBatch = btn.closest('#batch-past-disease-chips-container') !== null;
    const container = document.getElementById(isBatch ? 'batch-past-disease-chips-container' : 'past-disease-chips-container');
    const customWrap = document.getElementById(isBatch ? 'user-batch-custom-disease-wrap' : 'user-plant-custom-disease-wrap');

    if (diseaseName === 'Chưa từng nhiễm bệnh') {
      if (container) {
        container.querySelectorAll('.past-disease-chip').forEach((chip) => {
          if (chip !== btn) chip.classList.remove('active');
        });
      }
      btn.classList.toggle('active');
      if (customWrap) customWrap.style.display = 'none';
      return;
    }

    if (container) {
      const healthyChip = Array.from(container.querySelectorAll('.past-disease-chip'))
        .find((c) => c.textContent.includes('Chưa từng nhiễm bệnh'));
      if (healthyChip) healthyChip.classList.remove('active');
    }

    btn.classList.toggle('active');
    if (diseaseName === 'Bệnh khác' && customWrap) {
      customWrap.style.display = btn.classList.contains('active') ? 'block' : 'none';
      if (btn.classList.contains('active')) {
        const inp = document.getElementById(isBatch ? 'user-batch-custom-past-disease' : 'user-plant-custom-past-disease');
        if (inp) inp.focus();
      }
    }
  }

  function readSelectedDiseases(containerId, customInputId) {
    const container = document.getElementById(containerId);
    if (!container) return [];
    const selected = [];
    container.querySelectorAll('.past-disease-chip.active').forEach((chip) => {
      const text = chip.querySelector('span')?.textContent?.trim() || chip.textContent.trim();
      if (text === 'Bệnh khác...') {
        const customVal = (document.getElementById(customInputId)?.value || '').trim();
        if (customVal) selected.push(customVal);
      } else if (text) {
        selected.push(text);
      }
    });
    return selected;
  }

  function resetPastDiseaseChips() {
    const container = document.getElementById('past-disease-chips-container');
    if (container) container.querySelectorAll('.past-disease-chip').forEach((c) => c.classList.remove('active'));
    const customWrap = document.getElementById('user-plant-custom-disease-wrap');
    if (customWrap) customWrap.style.display = 'none';
    const customInp = document.getElementById('user-plant-custom-past-disease');
    if (customInp) customInp.value = '';
    const yieldInp = document.getElementById('user-plant-initial-yield');
    if (yieldInp) yieldInp.value = '';
  }

  function resetBatchPastDiseaseChips() {
    const container = document.getElementById('batch-past-disease-chips-container');
    if (container) container.querySelectorAll('.past-disease-chip').forEach((c) => c.classList.remove('active'));
    const customWrap = document.getElementById('user-batch-custom-disease-wrap');
    if (customWrap) customWrap.style.display = 'none';
    const customInp = document.getElementById('user-batch-custom-past-disease');
    if (customInp) customInp.value = '';
    const dateInp = document.getElementById('user-batch-planting-date');
    if (dateInp) dateInp.value = '';
    const ageInp = document.getElementById('user-batch-plant-age');
    if (ageInp) ageInp.value = '';
    const healthInp = document.getElementById('user-batch-health');
    if (healthInp) healthInp.value = 'Tốt';
    const yieldInp = document.getElementById('user-batch-initial-yield');
    if (yieldInp) yieldInp.value = '';
  }

  window.PBPlantsCreate = {
    buildUserRangePreview,
    updateUserRangePreviewDom,
    togglePastDiseaseChip,
    getSelectedPastDiseases: () => readSelectedDiseases('past-disease-chips-container', 'user-plant-custom-past-disease'),
    getSelectedBatchPastDiseases: () => readSelectedDiseases('batch-past-disease-chips-container', 'user-batch-custom-past-disease'),
    resetPastDiseaseChips,
    resetBatchPastDiseaseChips,
  };
})();
