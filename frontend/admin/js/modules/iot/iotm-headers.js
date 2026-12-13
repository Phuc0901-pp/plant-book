(function (root) {
  function cfg() {
    return root.PBAdminIotConfig;
  }

  function renderHeaderRows(state) {
    const { el, escapeHtml, refreshLucideIcons } = cfg();
    const listEl = el('iotm-headers-list');
    const emptyEl = el('iotm-headers-empty');
    if (!listEl) return;

    if (!state.headerRows.length) {
      listEl.innerHTML = '';
      if (emptyEl) emptyEl.style.display = 'block';
      return;
    }
    if (emptyEl) emptyEl.style.display = 'none';

    let html = '';
    for (let i = 0; i < state.headerRows.length; i++) {
      const row = state.headerRows[i];
      const isKeeping = Boolean(row.keep_existing);
      const canRestore = Boolean(row.has_value && !isKeeping && row.key.trim().toLowerCase() === String(row.origKey || '').trim().toLowerCase());
      const inputType = row.reveal ? 'text' : 'password';
      const valPlaceholder = isKeeping
        ? ('Đã mã hóa (' + escapeHtml(row.value_masked || '••••') + ') — nhập mới để đổi')
        : 'Giá trị Header (VD: Bearer ...)';

      html += '<div class="iotm-header-row" data-hdr-row="' + i + '">';
      html += '<div><input type="text" data-hdr-field="key" data-idx="' + i + '" value="' + escapeHtml(row.key) + '" placeholder="Header Key (VD: Authorization, X-API-Key)"></div>';
      html += '<div class="iotm-hdr-val-wrap">';
      html += '<input type="' + inputType + '" data-hdr-field="value" data-idx="' + i + '" value="' + escapeHtml(row.value) + '" placeholder="' + valPlaceholder + '">';
      if (isKeeping) {
        html += '<span class="iotm-keep-pill" data-keep-pill="' + i + '">Giữ bí mật cũ</span>';
      } else if (canRestore) {
        html += '<button type="button" class="btn btn-secondary btn-sm" data-action="restore-header" data-idx="' + i + '" title="Khôi phục giá trị đã mã hóa">Giữ cũ</button>';
      }
      html += '</div>';
      html += '<div class="iotm-hdr-actions">';
      html += '<button type="button" class="iotm-icon-btn" data-action="toggle-reveal-header" data-idx="' + i + '" title="' + (row.reveal ? 'Ẩn giá trị' : 'Hiện giá trị vừa nhập') + '"><i data-lucide="' + (row.reveal ? 'eye-off' : 'eye') + '" class="lucide-xs"></i></button>';
      html += '<button type="button" class="iotm-icon-btn is-danger" data-action="remove-header" data-idx="' + i + '" title="Xóa Header"><i data-lucide="trash-2" class="lucide-xs"></i></button>';
      html += '</div>';
      html += '</div>';
    }

    listEl.innerHTML = html;
    refreshLucideIcons();
  }

  function addHeaderRow(state) {
    state.headerRows.push({
      key: '',
      origKey: '',
      value: '',
      value_masked: '',
      has_value: false,
      keep_existing: false,
      reveal: false
    });
    renderHeaderRows(state);
  }

  function buildHeadersPayload(state) {
    const { DANGEROUS_KEYS } = cfg();
    const out = [];
    for (let i = 0; i < state.headerRows.length; i++) {
      const row = state.headerRows[i];
      const cleanKey = String(row.key || '').replace(/[\r\n\0]+/g, '').trim();
      if (!cleanKey || DANGEROUS_KEYS.has(cleanKey.toLowerCase())) continue;
      if (row.keep_existing === true) {
        out.push({ key: cleanKey, keep_existing: true });
      } else {
        out.push({ key: cleanKey, value: String(row.value || '').replace(/[\r\n\0]+/g, '') });
      }
    }
    return out;
  }

  function clearKeepStateDom(rowEl, idx, placeholderText, removeSavedAndRestore) {
    if (!rowEl) return;
    const pill = rowEl.querySelector('[data-keep-pill="' + idx + '"]');
    if (pill) pill.remove();
    if (removeSavedAndRestore) {
      const savedPill = rowEl.querySelector('.iotm-hdr-saved-pill');
      if (savedPill) savedPill.remove();
      const restoreBtn = rowEl.querySelector('[data-action="restore-header"]');
      if (restoreBtn) restoreBtn.remove();
    }
    const valInput = rowEl.querySelector('[data-hdr-field="value"]');
    if (valInput) valInput.placeholder = placeholderText;
  }

  function bindHeaderEvents(state) {
    const headersList = cfg().el('iotm-headers-list');
    if (!headersList) return;

    headersList.addEventListener('input', function (e) {
      const target = e.target;
      if (!target || !target.dataset) return;
      const idx = Number(target.dataset.idx);
      const field = target.dataset.hdrField;
      const row = state.headerRows[idx];
      if (!row || !field) return;

      const rowEl = headersList.querySelector('[data-hdr-row="' + idx + '"]');
      if (field === 'key') {
        row.key = target.value;
        if (row.has_value && target.value.trim().toLowerCase() !== String(row.origKey || '').trim().toLowerCase()) {
          row.keep_existing = false;
          row.has_value = false;
          row.value_masked = '';
          clearKeepStateDom(rowEl, idx, 'Nhập giá trị cho Header mới', true);
        }
        return;
      }

      if (field === 'value') {
        row.value = target.value;
        const valWrap = rowEl ? rowEl.querySelector('.iotm-hdr-val-wrap') : null;
        if (row.keep_existing && target.value.length > 0) {
          row.keep_existing = false;
          clearKeepStateDom(rowEl, idx, 'Giá trị Header mới', false);
        } else if (row.has_value && !row.keep_existing && target.value.length === 0) {
          const canRestore = row.key.trim().toLowerCase() === String(row.origKey || '').trim().toLowerCase();
          if (canRestore && valWrap && !valWrap.querySelector('[data-action="restore-header"]')) {
            const restoreBtn = document.createElement('button');
            restoreBtn.type = 'button';
            restoreBtn.className = 'btn btn-secondary btn-sm';
            restoreBtn.dataset.action = 'restore-header';
            restoreBtn.dataset.idx = String(idx);
            restoreBtn.title = 'Khôi phục giá trị đã mã hóa';
            restoreBtn.textContent = 'Giữ cũ';
            valWrap.appendChild(restoreBtn);
          }
        }
        if (target.value.length > 0 && valWrap) {
          const existingRestore = valWrap.querySelector('[data-action="restore-header"]');
          if (existingRestore) existingRestore.remove();
        }
      }
    });

    headersList.addEventListener('click', function (e) {
      const btn = e.target && e.target.closest ? e.target.closest('[data-action]') : null;
      if (!btn) return;
      const idx = Number(btn.dataset.idx);
      const action = btn.dataset.action;
      const row = state.headerRows[idx];
      if (!row) return;

      if (action === 'remove-header') {
        state.headerRows.splice(idx, 1);
        renderHeaderRows(state);
      } else if (action === 'toggle-reveal-header') {
        row.reveal = !row.reveal;
        renderHeaderRows(state);
      } else if (action === 'restore-header') {
        if (!row.has_value || String(row.key || '').trim().toLowerCase() !== String(row.origKey || '').trim().toLowerCase()) return;
        row.keep_existing = true;
        row.value = '';
        renderHeaderRows(state);
      }
    });
  }

  root.PBAdminIotHeaders = {
    renderHeaderRows,
    addHeaderRow,
    buildHeadersPayload,
    bindHeaderEvents
  };
})(typeof window !== 'undefined' ? window : globalThis);
