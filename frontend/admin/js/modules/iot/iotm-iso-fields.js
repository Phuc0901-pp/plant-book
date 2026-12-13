(function (root) {
  function cfg() {
    return root.PBAdminIotConfig;
  }

  function buildChartRulesPayload(state) {
    const merged = new Map();
    (Array.isArray(state.isoFields) ? state.isoFields : []).forEach(function (f) {
      if (!f || !String(f.metric_key || '').trim()) return;
      const key = String(f.metric_key).trim();
      const entry = {
        metric_key: key,
        chart_type: String(f.chart_type || 'auto').trim(),
        iso_group: String(f.iso_group || 'other').trim(),
        show_in_kpi: f.show_in_kpi !== false,
        show_in_table: f.show_in_table !== false
      };
      if (String(f.label_vi || '').trim()) {
        entry.label_vi = String(f.label_vi).trim();
      }
      merged.set(key, entry);
    });
    (Array.isArray(state.chartRules) ? state.chartRules : []).forEach(function (r) {
      if (!r || !String(r.metric_key || '').trim()) return;
      const key = String(r.metric_key).trim();
      const prev = merged.get(key) || { metric_key: key };
      merged.set(key, Object.assign({}, prev, {
        metric_key: key,
        chart_type: String(r.chart_type || 'linearea').trim()
      }));
    });
    return Array.from(merged.values());
  }

  function createSwitchControl(checked, ariaLabel, labelText, onChange) {
    const wrap = document.createElement('label');
    wrap.className = 'iotm-sw-wrap';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.className = 'iotm-sw-in';
    input.checked = checked;
    input.setAttribute('role', 'switch');
    input.setAttribute('aria-label', ariaLabel);
    input.addEventListener('change', function () {
      onChange(input.checked);
    });
    const sw = document.createElement('span');
    sw.className = 'iotm-sw';
    sw.setAttribute('aria-hidden', 'true');
    const txt = document.createElement('span');
    txt.textContent = labelText;
    wrap.appendChild(input);
    wrap.appendChild(sw);
    wrap.appendChild(txt);
    return wrap;
  }

  function renderIsoFields(state) {
    const { el, escapeHtml, ISO_GROUP_LABELS, CHART_TYPE_OPTIONS } = cfg();
    const listEl = el('iotm-iso-fields-list');
    const emptyEl = el('iotm-iso-fields-empty');
    if (!listEl) return;
    listEl.innerHTML = '';
    const fields = Array.isArray(state.isoFields) ? state.isoFields : [];
    if (emptyEl) emptyEl.style.display = fields.length === 0 ? 'block' : 'none';
    if (fields.length === 0) return;

    const groups = new Map();
    fields.forEach(function (f, idx) {
      const g = f.iso_group || 'other';
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g).push({ field: f, idx });
    });

    groups.forEach(function (items, groupKey) {
      const card = document.createElement('div');
      card.className = 'iotm-iso-group-card';

      const head = document.createElement('div');
      head.className = 'iotm-iso-group-head';
      head.innerHTML = '<span>' + escapeHtml(ISO_GROUP_LABELS[groupKey] || groupKey) + '</span>' +
        '<span class="badge badge-gray">' + items.length + ' trường</span>';
      card.appendChild(head);

      items.forEach(function (item) {
        const f = item.field;
        const idx = item.idx;
        const row = document.createElement('div');
        row.className = 'iotm-iso-row';

        const meta = document.createElement('div');
        meta.className = 'iotm-iso-field-meta';
        const depthBadge = f.depths && f.depths.length > 1 ? (' · ' + f.depths.length + ' tầng') : '';
        const sampleStr = f.sample_value !== null && f.sample_value !== undefined
          ? (String(f.sample_value) + (f.unit ? ' ' + f.unit : '') + depthBadge)
          : (f.unit || '—');
        meta.innerHTML = '<div class="iotm-iso-field-key">' + escapeHtml(f.metric_key) + '</div>' +
          '<div class="iotm-iso-field-sample">' + escapeHtml(sampleStr) + '</div>';

        const labelIn = document.createElement('input');
        labelIn.type = 'text';
        labelIn.placeholder = 'Nhãn tiếng Việt (tùy chọn)';
        labelIn.value = f.label_vi || '';
        labelIn.setAttribute('aria-label', 'Nhãn tiếng Việt cho ' + f.metric_key);
        labelIn.addEventListener('input', function () {
          state.isoFields[idx].label_vi = labelIn.value;
        });

        const selType = document.createElement('select');
        selType.setAttribute('aria-label', 'Loại đồ thị cho ' + f.metric_key);
        CHART_TYPE_OPTIONS.forEach(function (opt) {
          const o = document.createElement('option');
          o.value = opt.value;
          o.textContent = opt.label;
          if (opt.value === f.chart_type) o.selected = true;
          selType.appendChild(o);
        });
        selType.addEventListener('change', function () {
          state.isoFields[idx].chart_type = selType.value;
        });

        row.appendChild(meta);
        row.appendChild(labelIn);
        row.appendChild(selType);
        row.appendChild(createSwitchControl(f.show_in_kpi !== false, 'Hiện KPI ' + f.metric_key, 'KPI', function (v) {
          state.isoFields[idx].show_in_kpi = v;
        }));
        row.appendChild(createSwitchControl(f.show_in_table !== false, 'Hiện trong Bảng ' + f.metric_key, 'Bảng', function (v) {
          state.isoFields[idx].show_in_table = v;
        }));
        card.appendChild(row);
      });

      listEl.appendChild(card);
    });
  }

  function mergeIsoFieldsFromDiag(state, diag) {
    const schema = diag && diag.iso_schema && Array.isArray(diag.iso_schema.fields)
      ? diag.iso_schema.fields
      : [];
    if (schema.length === 0) return;
    const savedMap = new Map();
    buildChartRulesPayload(state).forEach(function (c) {
      savedMap.set(c.metric_key, c);
    });
    state.isoFields = schema.map(function (f) {
      const saved = savedMap.get(f.metric_key);
      return {
        metric_key: f.metric_key,
        iso_group: (saved && saved.iso_group) || f.iso_group || 'other',
        unit: f.unit || '',
        sample_value: f.sample_value,
        depths: Array.isArray(f.depths) ? f.depths : [],
        chart_type: (saved && saved.chart_type) || f.suggested_chart_type || 'auto',
        show_in_kpi: saved && typeof saved.show_in_kpi === 'boolean' ? saved.show_in_kpi : f.suggested_show_in_kpi !== false,
        show_in_table: saved && typeof saved.show_in_table === 'boolean' ? saved.show_in_table : f.suggested_show_in_table !== false,
        label_vi: (saved && saved.label_vi) || ''
      };
    });
    renderIsoFields(state);
  }

  root.PBAdminIotIsoFields = {
    buildChartRulesPayload,
    mergeIsoFieldsFromDiag,
    renderIsoFields
  };
})(typeof window !== 'undefined' ? window : globalThis);
