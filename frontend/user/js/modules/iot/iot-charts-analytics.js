(function (root) {
  function baseOptions(core, extraOpts) {
    return Object.assign({
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      interaction: { mode: 'index', intersect: false },
      plugins: { zoom: core.ZOOM_OPTIONS }
    }, extraOpts || {});
  }

  function renderAnalyticsCharts(opts) {
    var core = root.PBIotChartsCore;
    var grid = document.getElementById('iot-charts-grid');
    if (!grid || !core) return;
    var timelineRows = opts.timelineRows;
    if (typeof root.Chart !== 'function' || !Array.isArray(timelineRows) || timelineRows.length === 0) {
      grid.style.display = 'none';
      core.renderMultiDepthSoilChartsGrid([], [], [], opts.buildMultiDepthSoilCharts);
      return;
    }
    grid.style.display = 'grid';
    opts.onBindControls();
    core.renderMultiDepthSoilChartsGrid(timelineRows, opts.columns, opts.chartConfig, opts.buildMultiDepthSoilCharts);

    var data = opts.buildTelemetryChartDatasets(timelineRows, opts.readings, opts.rainfallPeriod);

    var c1 = document.getElementById('iot-chart-pressure-humidity');
    var hasC1 = core.hasAnyNumericPoint(data.pressureHumidity.pressure) || core.hasAnyNumericPoint(data.pressureHumidity.humidity);
    core.setChartCardVisibility(c1, hasC1);
    if (c1 && hasC1) {
      core.upsertChart('pressureHumidity', c1, {
        type: 'line',
        data: {
          labels: data.labels,
          datasets: [
            {
              label: 'Áp suất (hPa)',
              data: data.pressureHumidity.pressure,
              borderColor: '#0284c7',
              backgroundColor: 'rgba(2, 132, 199, 0.14)',
              fill: true,
              tension: 0.35,
              yAxisID: 'yPressure',
              spanGaps: true
            },
            {
              label: 'Độ ẩm (%)',
              data: data.pressureHumidity.humidity,
              borderColor: '#059669',
              backgroundColor: 'rgba(5, 150, 105, 0.12)',
              fill: true,
              tension: 0.35,
              yAxisID: 'yHumidity',
              spanGaps: true
            }
          ]
        },
        options: baseOptions(core, {
          scales: {
            yPressure: { type: 'linear', position: 'left', ticks: { font: { size: 11 } } },
            yHumidity: { type: 'linear', position: 'right', min: 0, max: 100, grid: { drawOnChartArea: false }, ticks: { font: { size: 11 } } }
          }
        })
      });
    }

    var c2 = document.getElementById('iot-chart-temp-columnline');
    var hasC2 = core.hasAnyNumericPoint(data.tempColumnLine.temperature) || core.hasAnyNumericPoint(data.tempColumnLine.secondary);
    core.setChartCardVisibility(c2, hasC2);
    if (c2 && hasC2) {
      core.upsertChart('tempColumnLine', c2, {
        type: 'bar',
        data: {
          labels: data.labels,
          datasets: [
            {
              type: 'bar',
              label: 'Nhiệt độ (°C)',
              data: data.tempColumnLine.temperature,
              backgroundColor: 'rgba(245, 158, 11, 0.72)',
              borderColor: '#d97706',
              borderWidth: 1,
              borderRadius: 4
            },
            {
              type: 'line',
              label: 'Điểm sương (°C)',
              data: data.tempColumnLine.secondary,
              borderColor: '#0284c7',
              backgroundColor: '#0284c7',
              tension: 0.3,
              fill: false,
              spanGaps: true
            }
          ]
        },
        options: baseOptions(core)
      });
    }

    var c3 = document.getElementById('iot-chart-fields-pie');
    if (c3) {
      core.upsertChart('fieldsPie', c3, {
        type: 'pie',
        data: {
          labels: data.fieldsPie.labels,
          datasets: [{ data: data.fieldsPie.counts, backgroundColor: data.fieldsPie.colors, borderWidth: 1, borderColor: '#ffffff' }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: false,
          plugins: { legend: { position: 'right', labels: { boxWidth: 10, font: { size: 10.5 } } } }
        }
      });
    }

    var c4 = document.getElementById('iot-chart-wind-radar');
    var hasC4 = Array.isArray(data.windRadar.counts) && data.windRadar.counts.some(function (n) { return Number(n) > 0; });
    core.setChartCardVisibility(c4, hasC4);
    if (c4 && hasC4) {
      core.upsertChart('windRadar', c4, {
        type: 'radar',
        data: {
          labels: data.windRadar.labels,
          datasets: [{ label: 'Tần suất hướng gió', data: data.windRadar.counts, borderColor: '#7c3aed', backgroundColor: 'rgba(124, 58, 237, 0.22)', pointBackgroundColor: '#7c3aed' }]
        },
        options: { responsive: true, maintainAspectRatio: false, animation: false, scales: { r: { beginAtZero: true } } }
      });
    }

    var c5 = document.getElementById('iot-chart-wind-speed-column');
    var hasC5 = core.hasAnyNumericPoint(data.windSpeedColumn.windSpeed) || core.hasAnyNumericPoint(data.windSpeedColumn.windGust);
    core.setChartCardVisibility(c5, hasC5);
    if (c5 && hasC5) {
      core.upsertChart('windSpeedColumn', c5, {
        type: 'bar',
        data: {
          labels: data.labels,
          datasets: [
            { label: 'Tốc độ gió TB (km/h)', data: data.windSpeedColumn.windSpeed, backgroundColor: 'rgba(2, 132, 199, 0.75)', borderColor: '#0369a1', borderWidth: 1, borderRadius: 4 },
            { label: 'Gió giật (km/h)', data: data.windSpeedColumn.windGust, backgroundColor: 'rgba(245, 158, 11, 0.65)', borderColor: '#d97706', borderWidth: 1, borderRadius: 4 }
          ]
        },
        options: baseOptions(core, { scales: { y: { beginAtZero: true } } })
      });
    }

    var cRain = document.getElementById('iot-chart-rainfall-column');
    var hasRain = Array.isArray(timelineRows) && timelineRows.some(function (r) {
      var v = r && r.values;
      return v && (v.rainfall_last_24hrs || v.rainfall_total || v.rainfall);
    });
    core.setChartCardVisibility(cRain, hasRain);
    if (hasRain) {
      core.renderRainfallColumnChart(opts.rawRows && opts.rawRows.length ? opts.rawRows : timelineRows, opts.rainfallPeriod, opts.aggregateRainfallByPeriod);
    }
  }

  root.PBIotChartsAnalytics = {
    renderAnalyticsCharts: renderAnalyticsCharts
  };
})(typeof window !== 'undefined' ? window : globalThis);
