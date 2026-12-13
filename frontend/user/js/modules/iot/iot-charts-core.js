(function (root) {
  var _instances = {};
  var ZOOM_OPTIONS = {
    pan: { enabled: true, mode: 'x' },
    zoom: { wheel: { enabled: true }, pinch: { enabled: true }, mode: 'x' }
  };

  function destroyChart(key) {
    if (_instances[key]) {
      try { _instances[key].destroy(); } catch (_) {}
      delete _instances[key];
    }
  }

  function destroyByPrefix(prefix) {
    Object.keys(_instances).forEach(function (k) {
      if (k.indexOf(prefix) === 0) destroyChart(k);
    });
  }

  function upsertChart(key, canvas, config) {
    if (!canvas || typeof root.Chart !== 'function') return null;
    var existing = _instances[key];
    if (existing && existing.canvas === canvas && existing.config.type === config.type) {
      existing.data.labels = config.data.labels;
      existing.data.datasets = config.data.datasets;
      existing.update('none');
      return existing;
    }
    destroyChart(key);
    _instances[key] = new root.Chart(canvas.getContext('2d'), config);
    return _instances[key];
  }

  function resetAllZoom() {
    Object.keys(_instances).forEach(function (k) {
      var ch = _instances[k];
      if (ch && typeof ch.resetZoom === 'function') {
        try { ch.resetZoom(); } catch (_) {}
      }
    });
  }

  function setChartCardVisibility(canvasEl, visible) {
    var card = canvasEl && canvasEl.closest ? canvasEl.closest('.iot-chart-card') : null;
    if (card) card.style.display = visible ? 'block' : 'none';
  }

  function hasAnyNumericPoint(arr) {
    return Array.isArray(arr) && arr.some(function (v) {
      return v !== null && v !== undefined && Number.isFinite(Number(v));
    });
  }

  function renderMultiDepthSoilChartsGrid(timelineRows, columns, chartConfig, buildFn) {
    var soilGrid = document.getElementById('iot-soil-charts-grid');
    if (!soilGrid) return;
    if (typeof root.Chart !== 'function') {
      soilGrid.style.display = 'none';
      return;
    }
    var soilCharts = buildFn(timelineRows, columns, chartConfig);
    if (soilCharts.length === 0) {
      soilGrid.style.display = 'none';
      destroyByPrefix('soil_');
      soilGrid.innerHTML = '';
      delete soilGrid.dataset.sig;
      return;
    }

    soilGrid.style.display = 'grid';
    var sig = soilCharts.map(function (c) { return c.metric_key + ':' + c.chart_type + ':' + c.series.length; }).join('|');
    if (soilGrid.dataset.sig !== sig) {
      destroyByPrefix('soil_');
      soilGrid.dataset.sig = sig;
      soilGrid.innerHTML = '';
      soilCharts.forEach(function (c) {
        var card = document.createElement('article');
        card.className = 'iot-chart-card';
        var head = document.createElement('header');
        head.className = 'iot-chart-card-head';
        var h4 = document.createElement('h4');
        h4.textContent = c.title;
        var badge = document.createElement('span');
        badge.className = 'iot-chart-badge';
        badge.textContent = c.badge;
        head.appendChild(h4);
        head.appendChild(badge);
        var wrap = document.createElement('div');
        wrap.className = 'iot-chart-canvas-wrap';
        var canvas = document.createElement('canvas');
        canvas.id = 'iot-soil-chart-' + c.metric_key;
        canvas.setAttribute('role', 'img');
        canvas.setAttribute('aria-label', 'Biểu đồ ' + c.title + ' theo các tầng độ sâu');
        wrap.appendChild(canvas);
        card.appendChild(head);
        card.appendChild(wrap);
        soilGrid.appendChild(card);
      });
    }

    soilCharts.forEach(function (c) {
      var canvas = document.getElementById('iot-soil-chart-' + c.metric_key);
      if (!canvas) return;
      upsertChart('soil_' + c.metric_key, canvas, {
        type: c.chart_type,
        data: {
          labels: c.labels,
          datasets: c.series.map(function (s) {
            return {
              label: s.label,
              data: s.data,
              borderColor: s.borderColor,
              backgroundColor: s.backgroundColor,
              fill: s.fill,
              tension: 0.35,
              spanGaps: true,
              borderWidth: 2
            };
          })
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: false,
          interaction: { mode: 'index', intersect: false },
          plugins: { zoom: ZOOM_OPTIONS }
        }
      });
    });
  }

  function renderRainfallColumnChart(timelineRows, rainfallPeriod, aggregateRainfallFn) {
    var cRain = document.getElementById('iot-chart-rainfall-column');
    if (!cRain) return;
    var rainDs = aggregateRainfallFn(timelineRows, rainfallPeriod);
    upsertChart('rainfallColumn', cRain, {
      type: 'bar',
      data: {
        labels: rainDs.labels,
        datasets: [{
          label: 'Lượng mưa (mm)',
          data: rainDs.values,
          backgroundColor: 'rgba(14, 165, 233, 0.72)',
          borderColor: '#0284c7',
          borderWidth: 1,
          borderRadius: 4
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        plugins: { zoom: ZOOM_OPTIONS },
        scales: { y: { beginAtZero: true } }
      }
    });
  }

  root.PBIotChartsCore = {
    ZOOM_OPTIONS: ZOOM_OPTIONS,
    destroyChart: destroyChart,
    upsertChart: upsertChart,
    resetAllZoom: resetAllZoom,
    setChartCardVisibility: setChartCardVisibility,
    hasAnyNumericPoint: hasAnyNumericPoint,
    renderMultiDepthSoilChartsGrid: renderMultiDepthSoilChartsGrid,
    renderRainfallColumnChart: renderRainfallColumnChart
  };
})(typeof window !== 'undefined' ? window : globalThis);
