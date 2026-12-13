(function (root) {
  function cfg() {
    return root.PBAdminIotConfig;
  }

  function createRuleSelect(options, valueKey, currentValue, ariaLabel, onChange) {
    const sel = document.createElement('select');
    sel.setAttribute('aria-label', ariaLabel);
    options.forEach(function (opt) {
      const o = document.createElement('option');
      o.value = opt[valueKey];
      o.textContent = opt.label;
      if (opt[valueKey] === currentValue) o.selected = true;
      sel.appendChild(o);
    });
    sel.addEventListener('change', function () {
      onChange(sel.value);
    });
    return sel;
  }

  function renderChartRules(state) {
    const { el, CHART_METRIC_OPTIONS, CHART_TYPE_OPTIONS } = cfg();
    const listEl = el('iotm-chart-rules-list');
    const emptyEl = el('iotm-chart-rules-empty');
    if (!listEl) return;
    listEl.innerHTML = '';
    const rows = Array.isArray(state.chartRules) ? state.chartRules : [];
    if (emptyEl) emptyEl.style.display = rows.length === 0 ? 'block' : 'none';

    rows.forEach(function (rule, idx) {
      const row = document.createElement('div');
      row.className = 'iotm-header-row';
      row.dataset.index = String(idx);

      const selMetric = createRuleSelect(CHART_METRIC_OPTIONS, 'key', rule.metric_key, 'Chọn trường dữ liệu', function (v) {
        state.chartRules[idx].metric_key = v;
      });
      const selType = createRuleSelect(CHART_TYPE_OPTIONS, 'value', rule.chart_type, 'Chọn loại đồ thị', function (v) {
        state.chartRules[idx].chart_type = v;
      });

      const btnDel = document.createElement('button');
      btnDel.type = 'button';
      btnDel.className = 'btn btn-secondary btn-sm';
      btnDel.textContent = 'Xóa';
      btnDel.addEventListener('click', function () {
        state.chartRules.splice(idx, 1);
        renderChartRules(state);
      });

      row.appendChild(selMetric);
      row.appendChild(selType);
      row.appendChild(btnDel);
      listEl.appendChild(row);
    });
  }

  function buildUidBindingsPayload(state) {
    return (Array.isArray(state.uidBindings) ? state.uidBindings : [])
      .filter(function (u) { return u && String(u.uid || '').trim().length >= 2; })
      .map(function (u) {
        return {
          uid: String(u.uid).trim(),
          label: String(u.label || '').trim(),
          active: u.active !== false
        };
      });
  }

  function renderUidBindings(state) {
    const { el, escapeHtml } = cfg();
    const listEl = el('iotm-uid-preview-list');
    const emptyEl = el('iotm-uid-empty');
    const statsEl = el('iotm-uid-stats');
    if (statsEl) {
      const s = state.uidStats;
      statsEl.innerHTML = '<span class="badge badge-green">Tổng UID: ' + state.uidBindings.length + '</span>' +
        (s ? ('<span class="badge badge-gray">Mới nạp: ' + s.added + '</span>' +
          '<span class="badge badge-amber">Trùng: ' + s.duplicates + '</span>' +
          (s.invalid > 0 ? '<span class="badge badge-red">Sai định dạng: ' + s.invalid + '</span>' : '')) : '');
    }
    if (!listEl) return;
    listEl.innerHTML = '';
    if (emptyEl) emptyEl.style.display = state.uidBindings.length === 0 ? 'block' : 'none';
    listEl.style.display = state.uidBindings.length === 0 ? 'none' : 'block';

    state.uidBindings.forEach(function (item, idx) {
      const row = document.createElement('div');
      row.className = 'iotm-uid-item';
      const info = document.createElement('div');
      info.innerHTML = '<strong class="iotm-mono">' + escapeHtml(item.uid) + '</strong>' +
        (item.label ? (' <span style="color:#64748b;">· ' + escapeHtml(item.label) + '</span>') : '');
      const btnDel = document.createElement('button');
      btnDel.type = 'button';
      btnDel.className = 'btn btn-secondary btn-sm';
      btnDel.textContent = 'Xóa';
      btnDel.addEventListener('click', function () {
        state.uidBindings.splice(idx, 1);
        renderUidBindings(state);
      });
      row.appendChild(info);
      row.appendChild(btnDel);
      listEl.appendChild(row);
    });
  }

  function parseAndAddUids(state, rawText) {
    const { DANGEROUS_KEYS } = cfg();
    const lines = String(rawText || '').split(/\r?\n/);
    const existingSet = new Set(state.uidBindings.map(function (u) { return String(u.uid || '').toLowerCase(); }));
    let added = 0;
    let duplicates = 0;
    let invalid = 0;
    lines.forEach(function (line) {
      const trimmed = String(line || '').trim();
      if (!trimmed) return;
      const parts = trimmed.split(/[,\t;]/);
      const uid = String(parts[0] || '').trim();
      const label = parts.slice(1).join(' ').trim().slice(0, 120);
      if (!uid || uid.length < 2 || uid.length > 80 || !/^[A-Za-z0-9_.:-]+$/.test(uid) || DANGEROUS_KEYS.has(uid.toLowerCase())) {
        invalid += 1;
        return;
      }
      const key = uid.toLowerCase();
      if (existingSet.has(key)) {
        duplicates += 1;
        return;
      }
      existingSet.add(key);
      state.uidBindings.push({ uid, label, active: true });
      added += 1;
    });
    state.uidStats = { added, duplicates, invalid, total: state.uidBindings.length };
    renderUidBindings(state);
    return state.uidStats;
  }

  root.PBAdminIotChartUid = {
    renderChartRules,
    buildUidBindingsPayload,
    parseAndAddUids,
    renderUidBindings
  };
})(typeof window !== 'undefined' ? window : globalThis);
