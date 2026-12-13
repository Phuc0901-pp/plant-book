(function (root) {
  function buildKpiMetaText(r, fmt) {
    var parts = [];
    if (r.depth_cm) parts.push(r.depth_cm + 'cm');
    if (r.source_vendor) parts.push(String(r.source_vendor));
    if (r.recorded_at_utc && fmt) {
      var ft = fmt.formatUtcTimestamp(r.recorded_at_utc);
      if (ft && ft !== '--') parts.push(ft);
    }
    return parts.join(' • ') || '--';
  }

  function renderKpiBucket(container, items, getMetricVisualMetaFn, localizeMetricLabelFn) {
    if (!container) return;
    var fmt = root.PBIotFmt;
    var signature = items.map(function (r) { return (r.metric_key || '') + '::' + (r.depth_cm || ''); }).join('|');
    if (container.dataset.sig === signature && container.children.length === items.length) {
      items.forEach(function (r, idx) {
        var card = container.children[idx];
        var valEl = card.querySelector('.iot-kpi-val');
        var metaEl = card.querySelector('.iot-kpi-meta');
        if (valEl) {
          valEl.classList.add('tabular-nums');
          valEl.textContent = fmt ? fmt.formatMetricValue(r.value, r.unit ? String(r.unit) : '') : String(r.value);
        }
        if (metaEl) metaEl.textContent = buildKpiMetaText(r, fmt);
      });
      return;
    }

    container.dataset.sig = signature;
    container.innerHTML = '';
    items.forEach(function (r) {
      var vis = getMetricVisualMetaFn(r.metric_key);
      var card = document.createElement('div');
      card.className = 'iot-kpi-card';
      card.style.setProperty('--kpi-accent', vis.accent);
      card.style.setProperty('--kpi-bg', vis.bg);
      card.style.setProperty('--kpi-icon-bg', vis.iconBg);
      card.style.setProperty('--kpi-border', vis.border);

      var top = document.createElement('div');
      top.className = 'iot-kpi-top';

      var lbl = document.createElement('div');
      lbl.className = 'iot-kpi-label';
      lbl.textContent = localizeMetricLabelFn(r.metric_key, r.label);

      var iconBadge = document.createElement('span');
      iconBadge.className = 'iot-kpi-icon-badge';
      iconBadge.setAttribute('aria-hidden', 'true');
      var iconEl = document.createElement('i');
      iconEl.setAttribute('data-lucide', vis.icon);
      iconEl.className = 'lucide-xs';
      iconBadge.appendChild(iconEl);

      top.appendChild(lbl);
      top.appendChild(iconBadge);

      var val = document.createElement('div');
      val.className = 'iot-kpi-val tabular-nums';
      val.textContent = fmt ? fmt.formatMetricValue(r.value, r.unit ? String(r.unit) : '') : String(r.value);

      var metaLine = document.createElement('div');
      metaLine.className = 'iot-kpi-meta tabular-nums';
      metaLine.textContent = buildKpiMetaText(r, fmt);

      card.appendChild(top);
      card.appendChild(val);
      card.appendChild(metaLine);
      container.appendChild(card);
    });
    if (root.lucide && typeof root.lucide.createIcons === 'function') {
      try { root.lucide.createIcons(); } catch (_) {}
    }
  }

  function syncKpiExpandState(expanded) {
    var wrap = document.getElementById('iot-extra-kpi-wrap');
    var btn = document.getElementById('iot-btn-toggle-kpi-more');
    var lbl = document.getElementById('iot-kpi-more-label');
    var extraGrid = document.getElementById('iot-extra-kpi-grid');
    var extraCount = extraGrid ? extraGrid.children.length : 0;
    if (wrap) {
      wrap.classList.toggle('is-open', expanded);
      wrap.setAttribute('aria-hidden', expanded ? 'false' : 'true');
    }
    if (btn) btn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    if (lbl) lbl.textContent = expanded ? 'Thu gọn chỉ số' : 'Xem thêm (' + extraCount + ' chỉ số)';
  }

  function extractLatestByMetric(readings, cfgByMetric) {
    var latestByMetric = new Map();
    readings.forEach(function (r) {
      if (!r || typeof r !== 'object') return;
      var cfg = cfgByMetric.get(String(r.metric_key || '').trim());
      if (cfg && cfg.show_in_kpi === false) return;
      var rawUnit = r.unit ? String(r.unit) : '';
      var displayUnit = (String(r.metric_key || '').toLowerCase() === 'cell_signal_quality' && (!rawUnit || rawUnit.toLowerCase() === 'mv'))
        ? 'CSQ'
        : rawUnit;
      var nextReading = Object.assign({}, r, {
        unit: displayUnit,
        label: (cfg && cfg.label_vi && String(cfg.label_vi).trim()) ? String(cfg.label_vi).trim() : r.label
      });
      var mKey = String(nextReading.metric_key || nextReading.label || '') + '::' + (nextReading.depth_cm || '');
      if (!latestByMetric.has(mKey)) {
        latestByMetric.set(mKey, nextReading);
      } else {
        var prev = latestByMetric.get(mKey);
        var prevTs = prev && prev.recorded_at_utc ? Date.parse(prev.recorded_at_utc) : 0;
        var curTs = nextReading.recorded_at_utc ? Date.parse(nextReading.recorded_at_utc) : 0;
        if (Number.isFinite(curTs) && (!Number.isFinite(prevTs) || curTs >= prevTs)) {
          latestByMetric.set(mKey, nextReading);
        }
      }
    });
    return Array.from(latestByMetric.values());
  }

  function clearKpiGrid(grid) {
    if (!grid) return;
    grid.innerHTML = '';
    delete grid.dataset.sig;
  }

  root.PBIotKpi = {
    renderKpiBucket: renderKpiBucket,
    syncKpiExpandState: syncKpiExpandState,
    extractLatestByMetric: extractLatestByMetric,
    clearKpiGrid: clearKpiGrid
  };
})(typeof window !== 'undefined' ? window : globalThis);
