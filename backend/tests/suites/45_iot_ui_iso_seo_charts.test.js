const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');
const { describe, test } = require('../test-framework');

const ROOT = path.resolve(__dirname, '../../..');
const MODULE_PATH = path.join(ROOT, 'frontend', 'user', 'js', 'modules', 'plants-iot-weather.js');
const USER_HTML_PATH = path.join(ROOT, 'frontend', 'user', 'index.html');
const USER_VIEW_PATH = path.join(ROOT, 'frontend', 'user', 'src', 'views', 'plants.html');
const USER_CSS_PATH = path.join(ROOT, 'frontend', 'user', 'css', 'plants-iot.css');

function loadAnalyticsFromModule() {
  let src = fs.readFileSync(MODULE_PATH, 'utf8');
  src = src
    .replace(/^\s*import\s+[^;]+;\s*$/gm, '')
    .replace(/\bexport\s+async\s+function\s+/g, 'async function ')
    .replace(/\bexport\s+function\s+/g, 'function ')
    .replace(/\bexport\s+const\s+/g, 'const ');
  const sandbox = {
    window: {},
    document: { getElementById: () => null },
    esc: (v) => String(v || ''),
    toast: () => {},
    api: async () => ({}),
    getFarmsCache: () => [],
    getActiveFarmId: () => null,
    console,
    Date,
    Math,
    Number,
    String,
    Array,
    Object,
    Map,
    Set,
    URL,
    Promise,
    setTimeout,
    clearTimeout
  };
  vm.runInNewContext(
    `${src}\nthis.__exports = { localizeMetricLabel, getMetricVisualMeta, partitionKpiCards, groupReadingsByTimestamp, paginateTimelineRows, filterAndAggregateTimeline, aggregateRainfallByPeriod, buildTelemetryChartDatasets, buildMultiDepthSoilCharts };`,
    sandbox
  );
  return sandbox.__exports;
}

describe('Suite 45: IoT Pivot Table (10/Page), 4-Chart Analytics & ISO/SEO Compliance', () => {
  test('45.1 groupReadingsByTimestamp pivots multiple metrics per timestamp and sorts newest first', () => {
    const { groupReadingsByTimestamp } = loadAnalyticsFromModule();
    const readings = [
      { metric_key: 'atmos_pressure', label: 'Atmospheric Pressure', value: 1001.2, unit: 'hPa', recorded_at_utc: '2026-12-03T01:00:00Z', source_vendor: 'tbsgagtech' },
      { metric_key: 'temperature', label: 'Air Temperature', value: 29.4, unit: '°C', recorded_at_utc: '2026-12-03T01:00:00Z', source_vendor: 'tbsgagtech' },
      { metric_key: 'humidity', label: 'Air Humidity', value: 70.1, unit: '%', recorded_at_utc: '2026-12-03T01:00:00Z', source_vendor: 'tbsgagtech' },
      { metric_key: 'atmos_pressure', label: 'Atmospheric Pressure', value: 1000.8, unit: 'hPa', recorded_at_utc: '2026-12-03T02:00:00Z', source_vendor: 'tbsgagtech' },
      { metric_key: 'temperature', label: 'Air Temperature', value: 30.5, unit: '°C', recorded_at_utc: '2026-12-03T02:00:00Z', source_vendor: 'tbsgagtech' }
    ];

    const grouped = groupReadingsByTimestamp(readings);
    assert.strictEqual(grouped.rows.length, 2);
    assert.strictEqual(grouped.columns.length, 3);
    assert.strictEqual(grouped.columns[0].metric_key, 'temperature');
    assert.strictEqual(grouped.columns[0].label, 'Nhiệt độ không khí');
    assert.strictEqual(grouped.columns[1].metric_key, 'humidity');
    assert.strictEqual(grouped.columns[1].label, 'Độ ẩm không khí');
    assert.strictEqual(grouped.columns[2].metric_key, 'atmos_pressure');
    assert.strictEqual(grouped.columns[2].label, 'Áp suất khí quyển');
    assert.strictEqual(grouped.rows[0].timestamp_utc, '2026-12-03T02:00:00Z');
    assert.strictEqual(grouped.rows[0].values.temperature.value, 30.5);
    assert.strictEqual(grouped.rows[1].timestamp_utc, '2026-12-03T01:00:00Z');
    assert.strictEqual(grouped.rows[1].values.humidity.value, 70.1);
  });

  test('45.2 paginateTimelineRows enforces 10 records per page and clamps boundaries', () => {
    const { paginateTimelineRows } = loadAnalyticsFromModule();
    const rows = Array.from({ length: 23 }, (_, i) => ({
      timestamp_utc: `2026-12-03T${String(i).padStart(2, '0')}:00:00Z`,
      values: {}
    }));

    const p1 = paginateTimelineRows(rows, 1, 10);
    assert.strictEqual(p1.items.length, 10);
    assert.strictEqual(p1.totalRows, 23);
    assert.strictEqual(p1.totalPages, 3);
    assert.strictEqual(p1.startIndex, 1);
    assert.strictEqual(p1.endIndex, 10);

    const p3 = paginateTimelineRows(rows, 3, 10);
    assert.strictEqual(p3.items.length, 3);
    assert.strictEqual(p3.startIndex, 21);
    assert.strictEqual(p3.endIndex, 23);

    const clamped = paginateTimelineRows(rows, 99, 10);
    assert.strictEqual(clamped.page, 3);
    assert.strictEqual(clamped.items.length, 3);

    const empty = paginateTimelineRows([], 1, 10);
    assert.strictEqual(empty.totalRows, 0);
    assert.strictEqual(empty.totalPages, 1);
    assert.strictEqual(empty.startIndex, 0);
    assert.strictEqual(empty.items.length, 0);
  });

  test('45.3 buildTelemetryChartDatasets & aggregateRainfallByPeriod build 6 charts and day/month/quarter/year rainfall', () => {
    const { groupReadingsByTimestamp, aggregateRainfallByPeriod, buildTelemetryChartDatasets } = loadAnalyticsFromModule();
    const readings = [
      { metric_key: 'atmos_pressure', label: 'Atmospheric Pressure', value: 1001.2, unit: 'hPa', recorded_at_utc: '2026-12-03T01:00:00Z' },
      { metric_key: 'humidity', label: 'Air Humidity', value: 72, unit: '%', recorded_at_utc: '2026-12-03T01:00:00Z' },
      { metric_key: 'temperature', label: 'Air Temperature', value: 28.5, unit: '°C', recorded_at_utc: '2026-12-03T01:00:00Z' },
      { metric_key: 'dew_point', label: 'Dew Point', value: 22.1, unit: '°C', recorded_at_utc: '2026-12-03T01:00:00Z' },
      { metric_key: 'wind_direction', label: 'Wind Direction', value: 180, unit: 'deg', recorded_at_utc: '2026-12-03T01:00:00Z' },
      { metric_key: 'wind_speed', label: 'Wind Speed', value: 8.5, unit: 'km/h', recorded_at_utc: '2026-12-03T01:00:00Z' },
      { metric_key: 'wind_gust', label: 'Wind Gust', value: 12.2, unit: 'km/h', recorded_at_utc: '2026-12-03T01:00:00Z' },
      { metric_key: 'rainfall_last_24hrs', label: 'Rainfall (24h)', value: 4.5, unit: 'mm', recorded_at_utc: '2026-12-03T01:00:00Z' },
      { metric_key: 'wind_direction', label: 'Wind Direction', value: 90, unit: 'deg', recorded_at_utc: '2026-12-03T02:00:00Z' },
      { metric_key: 'wind_speed', label: 'Wind Speed', value: 6.0, unit: 'km/h', recorded_at_utc: '2026-12-03T02:00:00Z' },
      { metric_key: 'rainfall_last_24hrs', label: 'Rainfall (24h)', value: 6.8, unit: 'mm', recorded_at_utc: '2026-12-03T02:00:00Z' }
    ];

    const grouped = groupReadingsByTimestamp(readings);
    const ds = JSON.parse(JSON.stringify(buildTelemetryChartDatasets(grouped.rows, readings, 'day')));

    assert.strictEqual(ds.labels.length, 2);
    assert.deepStrictEqual(ds.pressureHumidity.pressure, [1001.2, null]);
    assert.deepStrictEqual(ds.pressureHumidity.humidity, [72, null]);
    assert.deepStrictEqual(ds.tempColumnLine.temperature, [28.5, null]);
    assert.deepStrictEqual(ds.tempColumnLine.secondary, [22.1, null]);

    const totalPieCount = ds.fieldsPie.counts.reduce((acc, n) => acc + n, 0);
    assert.strictEqual(totalPieCount, readings.length);
    assert.strictEqual(ds.fieldsPie.labels.includes('Nhiệt độ không khí'), true);

    assert.strictEqual(ds.windRadar.labels[0], 'Bắc (N)');
    assert.strictEqual(ds.windRadar.counts[2], 1);
    assert.strictEqual(ds.windRadar.counts[4], 1);

    assert.deepStrictEqual(ds.windSpeedColumn.windSpeed, [8.5, 6]);
    assert.deepStrictEqual(ds.windSpeedColumn.windGust, [12.2, null]);

    const rDay = JSON.parse(JSON.stringify(aggregateRainfallByPeriod(grouped.rows, 'day')));
    const rMonth = JSON.parse(JSON.stringify(aggregateRainfallByPeriod(grouped.rows, 'month')));
    const rQuarter = JSON.parse(JSON.stringify(aggregateRainfallByPeriod(grouped.rows, 'quarter')));
    const rYear = JSON.parse(JSON.stringify(aggregateRainfallByPeriod(grouped.rows, 'year')));
    assert.deepStrictEqual(rDay.values, [6.8]);
    assert.deepStrictEqual(rMonth.labels, ['12/2026']);
    assert.deepStrictEqual(rQuarter.labels, ['Q4/2026']);
    assert.deepStrictEqual(rYear.labels, ['2026']);
  });

  test('45.4 User Portal HTML & CSS include Chart.js, 6 chart canvases, pagination, and ISO/SEO semantics', () => {
    const { buildAll } = require('../../scripts/build-html');
    buildAll();

    const viewHtml = fs.readFileSync(USER_VIEW_PATH, 'utf8');
    const compiledHtml = fs.readFileSync(USER_HTML_PATH, 'utf8');
    const css = fs.readFileSync(USER_CSS_PATH, 'utf8');

    assert.strictEqual(compiledHtml.includes('chart.umd.min.js'), true);
    assert.strictEqual(compiledHtml.includes('chartjs-plugin-zoom'), true);
    assert.strictEqual(viewHtml.includes('<section id="farm-subtab-pane-iot" aria-labelledby="iot-hero-heading"'), true);
    assert.strictEqual(viewHtml.includes('id="farm-subtab-btn-weather"'), true);
    assert.strictEqual(viewHtml.includes('<section id="farm-subtab-pane-weather" aria-labelledby="iot-weather-heading"'), true);
    assert.strictEqual(viewHtml.includes('<caption class="sr-only">'), true);
    assert.strictEqual(viewHtml.includes('id="iot-btn-toggle-kpi-more"'), true);
    assert.strictEqual(viewHtml.includes('id="iot-global-period-pills"'), true);
    assert.strictEqual(viewHtml.includes('id="iot-table-sort-select"'), true);
    assert.strictEqual(viewHtml.includes('id="iot-btn-reset-zoom"'), true);
    assert.strictEqual(viewHtml.includes('id="iot-chart-pressure-humidity"'), true);
    assert.strictEqual(viewHtml.includes('id="iot-chart-temp-columnline"'), true);
    assert.strictEqual(viewHtml.includes('id="iot-chart-fields-pie"'), true);
    assert.strictEqual(viewHtml.includes('id="iot-chart-wind-radar"'), true);
    assert.strictEqual(viewHtml.includes('id="iot-chart-wind-speed-column"'), true);
    assert.strictEqual(viewHtml.includes('id="iot-chart-rainfall-column"'), true);
    assert.strictEqual(viewHtml.includes('id="iot-rainfall-period-pills"'), true);
    assert.strictEqual(viewHtml.includes('id="iot-telemetry-pagination"'), true);
    assert.strictEqual(css.includes('.iot-charts-grid'), true);
    assert.strictEqual(css.includes('.iot-extra-kpi-wrap'), true);
    assert.strictEqual(css.includes('.iot-period-btn'), true);
    assert.strictEqual(css.includes('.iot-page-btn'), true);
    assert.strictEqual(css.includes('tabular-nums'), true);
    assert.strictEqual(css.includes('prefers-reduced-motion'), true);
  });

  test('45.5 partitionKpiCards, getMetricVisualMeta & filterAndAggregateTimeline enforce 4+N KPIs, icons, and period/sort', () => {
    const { getMetricVisualMeta, partitionKpiCards, groupReadingsByTimestamp, filterAndAggregateTimeline } = loadAnalyticsFromModule();

    const tempVis = getMetricVisualMeta('temperature');
    const pressVis = getMetricVisualMeta('atmos_pressure');
    const humVis = getMetricVisualMeta('humidity');
    const gustVis = getMetricVisualMeta('wind_gust');
    assert.strictEqual(tempVis.icon, 'thermometer');
    assert.strictEqual(pressVis.icon, 'gauge');
    assert.strictEqual(humVis.icon, 'droplets');
    assert.strictEqual(gustVis.icon, 'wind');
    assert.notStrictEqual(tempVis.accent, pressVis.accent);

    const kpis = [
      { metric_key: 'uv_index', value: 0 },
      { metric_key: 'wind_gust', value: 7.5 },
      { metric_key: 'humidity', value: 65 },
      { metric_key: 'solar_radiation', value: 120 },
      { metric_key: 'atmos_pressure', value: 1001.4 },
      { metric_key: 'temperature', value: 31.2 }
    ];
    const partitioned = JSON.parse(JSON.stringify(partitionKpiCards(kpis)));
    assert.strictEqual(partitioned.primary.length, 4);
    assert.deepStrictEqual(
      partitioned.primary.map(x => x.metric_key),
      ['temperature', 'atmos_pressure', 'humidity', 'wind_gust']
    );
    assert.strictEqual(partitioned.extra.length, 2);

    const grouped = groupReadingsByTimestamp([
      { metric_key: 'temperature', value: 30, unit: '°C', recorded_at_utc: '2026-12-02T03:00:00Z' },
      { metric_key: 'temperature', value: 34, unit: '°C', recorded_at_utc: '2026-12-02T06:00:00Z' },
      { metric_key: 'temperature', value: 28, unit: '°C', recorded_at_utc: '2026-12-03T02:00:00Z' }
    ]);

    const ascRows = JSON.parse(JSON.stringify(filterAndAggregateTimeline(grouped.rows, 'all', 'asc')));
    assert.strictEqual(ascRows[0].timestamp_utc, '2026-12-02T03:00:00Z');

    const dayAgg = JSON.parse(JSON.stringify(filterAndAggregateTimeline(grouped.rows, 'day', 'desc')));
    assert.strictEqual(dayAgg.length, 2);
    assert.strictEqual(dayAgg[0].period_label, '03/12/2026');
    assert.strictEqual(dayAgg[1].period_label, '02/12/2026');
    assert.strictEqual(dayAgg[1].values.temperature.value, 32);

    const monthAgg = JSON.parse(JSON.stringify(filterAndAggregateTimeline(grouped.rows, 'month', 'desc')));
    assert.strictEqual(monthAgg.length, 1);
    assert.strictEqual(monthAgg[0].period_label, '12/2026');

    const quarterAgg = JSON.parse(JSON.stringify(filterAndAggregateTimeline(grouped.rows, 'quarter', 'desc')));
    assert.strictEqual(quarterAgg[0].period_label, 'Q4/2026');

    const yearAgg = JSON.parse(JSON.stringify(filterAndAggregateTimeline(grouped.rows, 'year', 'desc')));
    assert.strictEqual(yearAgg[0].period_label, '2026');
  });

  test('45.6 buildMultiDepthSoilCharts builds Line-Area per soil metric across N depth levels & respects chart_config', () => {
    const { groupReadingsByTimestamp, buildMultiDepthSoilCharts } = loadAnalyticsFromModule();
    const soilReadings = [
      { metric_key: 'soil_moisture', value: 79.4, unit: '%', depth_cm: 10, recorded_at_utc: '2026-12-03T01:00:00Z' },
      { metric_key: 'soil_moisture', value: 23.3, unit: '%', depth_cm: 20, recorded_at_utc: '2026-12-03T01:00:00Z' },
      { metric_key: 'soil_moisture', value: 79.2, unit: '%', depth_cm: 30, recorded_at_utc: '2026-12-03T01:00:00Z' },
      { metric_key: 'soil_ph', value: 6.8, unit: 'pH', depth_cm: 10, recorded_at_utc: '2026-12-03T01:00:00Z' },
      { metric_key: 'soil_ph', value: 7.3, unit: 'pH', depth_cm: 20, recorded_at_utc: '2026-12-03T01:00:00Z' }
    ];
    const grouped = groupReadingsByTimestamp(soilReadings);
    const autoCharts = JSON.parse(JSON.stringify(buildMultiDepthSoilCharts(grouped.rows, grouped.columns, [])));

    assert.strictEqual(autoCharts.length, 2);
    const moistChart = autoCharts.find(c => c.metric_key === 'soil_moisture');
    assert.strictEqual(moistChart.chart_type, 'line');
    assert.strictEqual(moistChart.fill, true);
    assert.strictEqual(moistChart.series.length, 3);
    assert.deepStrictEqual(moistChart.series.map(s => s.label), ['Tầng 10cm', 'Tầng 20cm', 'Tầng 30cm']);

    const customCharts = JSON.parse(JSON.stringify(buildMultiDepthSoilCharts(grouped.rows, grouped.columns, [
      { metric_key: 'soil_ph', chart_type: 'column', label_vi: 'pH đất tùy chỉnh' },
      { metric_key: 'soil_moisture', chart_type: 'none' }
    ])));
    assert.strictEqual(customCharts.length, 1);
    const phChart = customCharts.find(c => c.metric_key === 'soil_ph');
    assert.strictEqual(phChart.chart_type, 'bar');
    assert.strictEqual(phChart.fill, false);
    assert.strictEqual(phChart.title, 'pH đất tùy chỉnh (pH)');

    const viewHtml = fs.readFileSync(USER_VIEW_PATH, 'utf8');
    const adminViewHtml = fs.readFileSync(path.join(ROOT, 'frontend', 'admin', 'src', 'views', 'iot-modules.html'), 'utf8');
    assert.strictEqual(viewHtml.includes('id="iot-soil-charts-grid"'), true);
    assert.strictEqual(adminViewHtml.includes('id="iotm-btn-add-chart-rule"'), true);
    assert.strictEqual(adminViewHtml.includes('id="iotm-tab-rest"'), true);
    assert.strictEqual(adminViewHtml.includes('id="iotm-tab-iso"'), true);
    assert.strictEqual(adminViewHtml.includes('id="iotm-tab-uid"'), true);
    assert.strictEqual(adminViewHtml.includes('id="iotm-btn-inspect-iso"'), true);
    assert.strictEqual(adminViewHtml.includes('id="iotm-btn-parse-uids"'), true);
    assert.strictEqual(adminViewHtml.includes('id="iotm-product-cards"'), true);

    const iotNormalizer = require('../../services/iotNormalizer');
    const forecastNorm = iotNormalizer.normalizePayload({
      namespace: 'tbsgagtech',
      location: { name: '67700, Long Tan, Dong Nai' },
      current: { time_utc: '2026-12-03T04:00:00Z', temperature: 31.1, humidity: 63, pressure: 1013.4, uv_index: 9.3, wind_direction: 40.2 },
      chart: { metric: 'temperature', unit: '°C' },
      table: { rows: [{ time_utc: '2026-12-03T04:00:00Z', value: 31.1, unit: '°C', precipitation_1h: 0, wind_speed: 14.4 }] }
    });
    assert.strictEqual(forecastNorm.device_meta.device_type, 'weather_forecast');
    assert.strictEqual(forecastNorm.air_data.humidity, 63);
    assert.strictEqual(forecastNorm.air_data.uv_index, 9.3);
    assert.strictEqual(forecastNorm.air_data.wind_speed, 14.4);
  });

  test('45.7 Global SEO, OpenGraph, JSON-LD & WCAG 2.2 AA compliance across Admin, User & Public portals', () => {
    const adminHead = fs.readFileSync(path.join(ROOT, 'frontend', 'admin', 'src', 'layout', 'head.html'), 'utf8');
    const userHead = fs.readFileSync(path.join(ROOT, 'frontend', 'user', 'src', 'layout', 'head.html'), 'utf8');
    const plantHtml = fs.readFileSync(path.join(ROOT, 'frontend', 'public', 'plant.html'), 'utf8');
    const mapHtml = fs.readFileSync(path.join(ROOT, 'frontend', 'public', 'map.html'), 'utf8');
    const reportHtml = fs.readFileSync(path.join(ROOT, 'frontend', 'public', 'report.html'), 'utf8');
    const subHtml = fs.readFileSync(path.join(ROOT, 'frontend', 'public', 'sub.html'), 'utf8');

    assert.strictEqual(adminHead.includes('name="robots" content="noindex, nofollow"'), true);
    assert.strictEqual(adminHead.includes('name="description"'), true);
    assert.strictEqual(userHead.includes('name="robots" content="noindex, nofollow"'), true);
    assert.strictEqual(userHead.includes('property="og:title"'), true);

    assert.strictEqual(plantHtml.includes('name="description"'), true);
    assert.strictEqual(plantHtml.includes('rel="canonical"'), true);
    assert.strictEqual(plantHtml.includes('property="og:title"'), true);
    assert.strictEqual(plantHtml.includes('application/ld+json'), true);

    assert.strictEqual(mapHtml.includes('<html lang="vi">'), true);
    assert.strictEqual(mapHtml.includes('user-scalable=no'), false);
    assert.strictEqual(mapHtml.includes('maximum-scale=1'), false);
    assert.strictEqual(mapHtml.includes('<h1'), true);
    assert.strictEqual(mapHtml.includes('name="description"'), true);

    assert.strictEqual(reportHtml.includes('name="description"'), true);
    assert.strictEqual(reportHtml.includes('property="og:title"'), true);
    assert.strictEqual(reportHtml.includes('alt="Logo Tân Bảo AgTech"'), true);

    assert.strictEqual(subHtml.includes('user-scalable=no'), false);
    assert.strictEqual(subHtml.includes('maximum-scale=1'), false);
    assert.strictEqual(subHtml.includes('name="robots" content="noindex, nofollow"'), true);

    const cssFiles = [
      path.join(ROOT, 'frontend', 'admin', 'css', 'admin-layout.css'),
      path.join(ROOT, 'frontend', 'user', 'css', 'user-layout.css'),
      path.join(ROOT, 'frontend', 'public', 'css', 'plant.css'),
      path.join(ROOT, 'frontend', 'public', 'css', 'report.css'),
      path.join(ROOT, 'frontend', 'public', 'css', 'sub.css')
    ];
    cssFiles.forEach((cssPath) => {
      const css = fs.readFileSync(cssPath, 'utf8');
      assert.strictEqual(css.includes(':focus-visible'), true, `Missing :focus-visible in ${cssPath}`);
      assert.strictEqual(css.includes('prefers-reduced-motion'), true, `Missing prefers-reduced-motion in ${cssPath}`);
    });
  });
});
