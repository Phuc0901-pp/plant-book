const fs = require('fs');
const path = require('path');
const http = require('http');
const jwt = require('jsonwebtoken');
const { describe, test, assert } = require('../test-framework');
const iotNormalizer = require('../../services/iotNormalizer');
const iotPullService = require('../../services/iotPullService');
const iotSsrfGuard = require('../../services/iotSsrfGuard');
const iotModuleCrypto = require('../../services/iotModuleCrypto');
const { scanZeroComments } = require('../e2e_iot/guardrail-scanners');

function withMockedModules(mocks, fn) {
  const snapshots = new Map();
  for (const [modPath, mockExports] of Object.entries(mocks)) {
    const resolved = require.resolve(modPath);
    snapshots.set(resolved, require.cache[resolved]);
    if (mockExports === null) {
      delete require.cache[resolved];
    } else {
      require.cache[resolved] = { id: resolved, filename: resolved, loaded: true, exports: mockExports };
    }
  }
  return Promise.resolve().then(fn).finally(() => {
    for (const [resolved, prev] of snapshots.entries()) {
      if (prev) require.cache[resolved] = prev;
      else delete require.cache[resolved];
    }
  });
}

function invokeRouter(router, baseMount, method, url, body = {}, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = {
      method,
      url,
      originalUrl: `${baseMount}${url}`,
      path: url.split('?')[0],
      headers: { ...headers },
      query: {},
      body,
      params: {},
      protocol: 'https',
      ip: '127.0.0.1',
      get(name) {
        const k = String(name || '').toLowerCase();
        if (k === 'host') return 'app.plantbook.test';
        return this.headers[k];
      },
      app: { get: () => null }
    };
    const res = {
      statusCode: 200,
      headers: {},
      setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
      status(code) { this.statusCode = code; return this; },
      json(data) { resolve({ status: this.statusCode, body: data }); },
      send(data) { resolve({ status: this.statusCode, body: data }); }
    };
    router.handle(req, res, (err) => {
      if (err) reject(err);
      else resolve({ status: res.statusCode, body: null });
    });
  });
}

async function withLocalTestTransport(targetBaseUrl, fn) {
  const origValidate = iotSsrfGuard.validateOutboundUrl;
  const origSafeFetch = iotSsrfGuard.safeFetch;

  const mapLocal = (rawUrl) => {
    const u = new URL(String(rawUrl));
    if (u.hostname !== 'mock-m2.tbsg.test') return null;
    return { parsed: u, localUrl: `${targetBaseUrl}${u.pathname}${u.search}` };
  };

  iotSsrfGuard.validateOutboundUrl = async function mockValidate(rawUrl, opts) {
    const m = mapLocal(rawUrl);
    if (!m) return origValidate.call(iotSsrfGuard, rawUrl, opts);
    return {
      valid: true,
      parsedUrl: m.parsed,
      hostname: m.parsed.hostname,
      port: 443,
      resolvedAddresses: [{ address: '127.0.0.1', family: 4 }],
      pinnedAddress: '127.0.0.1',
      family: 4
    };
  };

  iotSsrfGuard.safeFetch = async function mockSafeFetch(rawUrl, fetchOpts = {}) {
    const m = mapLocal(rawUrl);
    if (!m) return origSafeFetch.call(iotSsrfGuard, rawUrl, fetchOpts);
    const res = await origSafeFetch.call(iotSsrfGuard, m.localUrl, {
      ...fetchOpts,
      allowHttp: true,
      allowPrivateInTests: true
    });
    return {
      ...res,
      finalUrl: rawUrl
    };
  };

  try {
    return await fn();
  } finally {
    iotSsrfGuard.validateOutboundUrl = origValidate;
    iotSsrfGuard.safeFetch = origSafeFetch;
  }
}

describe('Suite 44: M2 IoT Normalizer, Pull Engine, Framing Detection & Admin/Farm APIs', () => {
  const backendDir = path.resolve(__dirname, '../..');
  const repoRoot = path.resolve(backendDir, '..');

  test('44.1 F5: Normalizes Axistech Cloud, tbsgagtech JSON, Bridge, and Generic JSON with edge-case & prototype guards', () => {
    const nowIso = '2026-12-02T05:00:00.000Z';

    const weather = iotNormalizer.normalizePayload({
      recentData: {
        time: nowIso,
        temperature: '29.80',
        humidity: '71.5',
        rainfall: '0.4',
        windSpeed: '12.4',
        windDirection: 'NNE',
        solarRadiation: '645',
        uvIndex: '6.1',
        sensor: 'Hunter-HC-20mm',
        broken: 'NaN',
        emptyVal: '--',
        nullLabel: 'N/A'
      },
      summaryData: { rainfall: { rainfallLast24hrs: '3.2' } },
      metadata: { batteryLevel: '95', signalStrength: '-66', readingInterval: '17 mins', time: nowIso }
    });
    assert.strictEqual(weather.ok, true);
    assert.strictEqual(weather.air_data.temp, 29.8);
    assert.strictEqual(weather.air_data.temperature, 29.8);
    assert.strictEqual(weather.air_data.wind_dir, 'NNE');
    assert.strictEqual(weather.air_data.wind_dir_deg, 22.5);
    assert.strictEqual(weather.air_data.wind_direction_deg, 22.5);
    assert.strictEqual(weather.air_data.rainfall_last_24hrs, 3.2);
    assert.strictEqual(weather.device_meta.battery_level, 95);
    assert.strictEqual(weather.device_meta.signal_strength_dbm, -66);
    assert.strictEqual(JSON.stringify(weather).includes('NaN'), false);

    const invalidWind = iotNormalizer.normalizePayload({
      recentData: { time: nowIso, temperature: '28.0', windDirection: 'INVALID_DIR' }
    });
    assert.strictEqual(invalidWind.ok, true);
    assert.strictEqual(invalidWind.air_data.temp, 28);
    assert.strictEqual(invalidWind.air_data.wind_dir_deg, undefined);

    const sentinel = iotNormalizer.normalizePayload({
      recentData: {},
      timeSegments: { latestDate: '1970-01-01T00:00:00.000Z' }
    });
    assert.strictEqual(sentinel.status, 'NO_DATA');
    assert.strictEqual(sentinel.normalized_readings.length, 0);
    assert.strictEqual(sentinel.device_meta.last_reported_utc, null);
    assert.strictEqual(JSON.stringify(sentinel).includes('1970-01-01'), false);

    const soil = iotNormalizer.normalizePayload({
      recentData: {
        '1': { temperature: '29.50', vic: '1377', moist: '28.30' },
        '2': { temperature: '29.70', vic: '1404', moist: '33.40' },
        '3': { temperature: '30.30', vic: '957', moist: '10.90' },
        time: nowIso
      }
    });
    assert.strictEqual(soil.soil_data.depth_10cm.moisture, 28.3);
    assert.strictEqual(soil.soil_data.depth_20cm.moisture, 33.4);
    assert.strictEqual(soil.soil_data.depth_30cm.moisture, 10.9);
    assert.strictEqual(soil.soil_data.moisture, 33.4);

    const batch = iotNormalizer.normalizePayload({
      results: [{ status: 200, body: { recentData: { time: nowIso, waterVolume: '14.5', cumulativeWater: '81.5' } } }]
    });
    assert.strictEqual(batch.water_data.flow_volume, 14.5);
    assert.strictEqual(batch.water_data.cumulative_water, 81.5);

    const tbsgJson = '{"namespace":"tbsgagtech","token":"dev_x","extra":{"__proto__":{"polluted":true}},"power_state":{"status":"ON"},"metadata":{"battery_level":91},"table":{"rows":[{"metric":"temperature","value":25.5,"unit":"°C","timestamp_utc":"2026-12-02T05:00:00.000Z"}]}}';
    const tbsg = iotNormalizer.normalizePayload(tbsgJson);
    assert.strictEqual(({}).polluted, undefined);
    assert.strictEqual(tbsg.air_data.temp, 25.5);
    assert.strictEqual(tbsg.device_meta.power_status, 'ON');

    const bridge = iotNormalizer.normalizePayload({
      data: [{
        device_id: 'dev-1',
        external_id: 'EXT-1',
        status: 'LIVE',
        readings: [{ metric: 'water_ph', value: 6.8, unit: 'pH', timestamp_utc: nowIso }],
        metadata: { battery_level: 80 }
      }]
    });
    assert.strictEqual(bridge.water_data.ph, 6.8);
    assert.strictEqual(bridge.device_meta.external_id, 'EXT-1');

    const generic = iotNormalizer.normalizePayload({ temperature: 27.2, soil_moisture: 55, water_ph: 7.0 });
    assert.strictEqual(generic.air_data.temp, 27.2);
    assert.strictEqual(generic.soil_data.moisture, 55);
    assert.strictEqual(generic.water_data.ph, 7.0);

    assert.strictEqual(iotNormalizer.parseAxistechTimestamp('0'), null);
    assert.strictEqual(iotNormalizer.parseAxistechTimestamp('123'), null);

    const genericNullErr = iotNormalizer.normalizePayload({ error_code: null, temperature: 29.1, humidity: 70 });
    assert.strictEqual(genericNullErr.status, 'CONNECTED');
    assert.strictEqual(genericNullErr.air_data.temp, 29.1);
    assert.strictEqual(genericNullErr.air_data.humidity, 70);

    const tbsgForecastChart = iotNormalizer.normalizePayload({
      namespace: 'tbsgagtech',
      chart: { metric: 'humidity', unit: '%' },
      table: { rows: [{ time_utc: nowIso, symbol: 'cloudy', value: 64, unit: '%' }] }
    });
    assert.strictEqual(tbsgForecastChart.air_data.humidity, 64);
    assert.strictEqual(tbsgForecastChart.air_data.temperature, undefined);
    assert.strictEqual(tbsgForecastChart.normalized_readings[0].metric_key, 'humidity');

    const tbsgCamelWind = iotNormalizer.normalizePayload({
      namespace: 'tbsgagtech',
      table: { rows: [{ metric: 'windDirection', value: 'NNE', time_utc: nowIso }] }
    });
    assert.strictEqual(tbsgCamelWind.air_data.wind_direction_deg, 22.5);
    assert.strictEqual(tbsgCamelWind.air_data.wind_dir, 'NNE');

    const tbsgCurrentWind = iotNormalizer.normalizePayload({
      namespace: 'tbsgagtech',
      current: { time_utc: nowIso, wind_direction: 'SW', wind_speed: 14 },
      table: { rows: [] }
    });
    assert.strictEqual(tbsgCurrentWind.air_data.wind_direction_deg, 225);
    assert.strictEqual(tbsgCurrentWind.air_data.wind_dir, 'SW');
    assert.strictEqual(tbsgCurrentWind.air_data.wind_speed, 14);

    assert.strictEqual(iotNormalizer.parseAxistechTimestamp('1700000000.5'), '2023-11-14T22:13:20.500Z');
    assert.strictEqual(iotNormalizer.parseAxistechTimestamp('123.5'), null);

    const soilWithTopBattery = iotNormalizer.normalizePayload({
      recentData: {
        '1': { temperature: '29.5', moist: '28.3' },
        battery: '42',
        time: nowIso
      }
    });
    assert.strictEqual(soilWithTopBattery.soil_data.depth_10cm.moisture, 28.3);
    assert.strictEqual(soilWithTopBattery.device_meta.battery_level, 42);

    const genericSoilNested = iotNormalizer.normalizePayload({
      soil_data: { moisture: 45, temperature: 25, ph: 6.5 }
    });
    assert.strictEqual(genericSoilNested.air_data, null);
    assert.strictEqual(genericSoilNested.soil_data.moisture, 45);
    assert.strictEqual(genericSoilNested.soil_data.temperature, 25);
    assert.strictEqual(genericSoilNested.soil_data.ph, 6.5);
  });

  test('44.2 F6: Normalizes Xiaoma end_data/one, interval_one, special_device, business codes, MAC trim & Asia/Shanghai TZ', () => {
    const endData = iotNormalizer.normalizePayload({
      error_code: 0,
      msg: 'ok',
      data: {
        mac: ' 868956040789855',
        data: [
          { address: '1', data_class: 'soil_humidity', mac: ' 868956040789855', number: '58.2', time: '2026-11-26T16:09:16' },
          { address: '2', data_class: 'soil_humidity', mac: ' 868956040789855', number: '62.5', time: '2026-11-26T16:09:16' },
          { address: '3', data_class: 'soil_humidity', mac: ' 868956040789855', number: '66.1', time: '2026-11-26T16:09:16' },
          { address: '1', data_class: 'temperature', mac: ' 868956040789855', number: '-5.25', time: '1970-01-01T00:00:00' },
          { address: '1', data_class: 'air_pressure', mac: ' 868956040789855', number: '101.2', time: '2026-11-26 16:09:16' },
          { address: '1', data_class: 'wind_velocity', mac: ' 868956040789855', number: '5', time: '2026-11-26 16:09:16' },
          { address: '1', data_class: 'humidity', mac: ' 868956040789855', number: '-9999', time: '2026-11-26 16:09:16' }
        ]
      }
    });
    assert.strictEqual(endData.ok, true);
    assert.strictEqual(endData.device_meta.external_id, '868956040789855');
    assert.strictEqual(endData.soil_data.depth_10cm.moisture, 58.2);
    assert.strictEqual(endData.soil_data.depth_20cm.moisture, 62.5);
    assert.strictEqual(endData.soil_data.depth_30cm.moisture, 66.1);
    assert.strictEqual(endData.air_data.temp, -5.25);
    assert.strictEqual(endData.air_data.pressure, 1012);
    assert.strictEqual(endData.air_data.wind_speed, 18);
    assert.strictEqual(endData.air_data.humidity, undefined);
    const tempReading = endData.normalized_readings.find((r) => r.metric_key === 'temperature');
    assert.strictEqual(tempReading.recorded_at_utc, null);
    const soilReading = endData.normalized_readings.find((r) => r.metric_key === 'soil_moisture');
    assert.strictEqual(soilReading.recorded_at_utc, '2026-11-26T08:09:16.000Z');

    const interval = iotNormalizer.normalizePayload({
      error_code: 0,
      data: [{ mean_number: 27.1, time: '2026-11-26T14:00:00+08:00' }]
    });
    assert.strictEqual(interval.air_data.temp, 27.1);
    assert.strictEqual(interval.normalized_readings[0].recorded_at_utc, '2026-11-26T06:00:00.000Z');

    assert.strictEqual(iotNormalizer.parseXiaomaTimestamp('2026-11-26 8:09:16'), '2026-11-26T00:09:16.000Z');
    assert.strictEqual(iotNormalizer.parseXiaomaTimestamp('2026/11/26 16:09:16'), '2026-11-26T08:09:16.000Z');
    assert.strictEqual(iotNormalizer.parseXiaomaTimestamp('2026/1/6 8:09:16'), '2026-01-06T00:09:16.000Z');
    assert.strictEqual(iotNormalizer.parseXiaomaTimestamp('2026/11/26'), '2026-11-25T16:00:00.000Z');

    const intervalDepth = iotNormalizer.normalizePayload({
      error_code: 0,
      data: [
        { mean_number: 25.1, data_class: 'soil_humidity', address: '1', time: '2026-11-26T14:00:00+08:00' },
        { mean_number: 29.9, data_class: 'soil_humidity', address: '2', time: '2026-11-26T15:00:00+08:00' },
        { mean_number: 27.5, data_class: 'temperature', address: '2', time: '2026-11-26T15:00:00+08:00' }
      ]
    });
    assert.strictEqual(intervalDepth.soil_data.depth_10cm.moisture, 25.1);
    assert.strictEqual(intervalDepth.soil_data.depth_20cm.moisture, 29.9);
    assert.strictEqual(intervalDepth.soil_data.moisture, 29.9);
    assert.strictEqual(intervalDepth.air_data.temp, 27.5);
    const intervalSoil2 = intervalDepth.normalized_readings.find((r) => r.metric_key === 'soil_moisture' && r.depth_level === 2);
    assert.ok(intervalSoil2);
    assert.strictEqual(intervalSoil2.depth_cm, 20);
    const intervalTemp = intervalDepth.normalized_readings.find((r) => r.metric_key === 'temperature');
    assert.strictEqual(intervalTemp.depth_level, null);

    const special = iotNormalizer.normalizePayload({
      error_code: 0,
      data: [{ mac: ' 865328069328598', kill_bugs: 42, lamp_status: 1, battery_voltage: 12.6, signal_number: 20, time: '2026-11-26T16:09:16' }]
    });
    assert.strictEqual(special.device_meta.external_id, '865328069328598');
    assert.strictEqual(special.device_meta.signal_strength_dbm, -73);
    assert.strictEqual(special.device_meta.battery_voltage, 12.6);

    const noData = iotNormalizer.normalizePayload({ error_code: 1001, msg: 'empty', data: null });
    assert.strictEqual(noData.status, 'NO_DATA');
    assert.strictEqual(noData.business_error_code, 1001);
    assert.ok(noData.diagnostic_message.includes('1001'));

    for (const errCode of [1000, 1005, 40002, 90001, 90002, 90003]) {
      const errOut = iotNormalizer.normalizePayload({ error_code: errCode, msg: 'err', data: null });
      assert.strictEqual(errOut.ok, false);
      assert.strictEqual(errOut.business_error_code, errCode);
    }

    const nonSoilAddr2 = iotNormalizer.normalizePayload({
      error_code: 0,
      data: {
        mac: '868956040789855',
        data: [{ address: '2', data_class: 'temperature', number: '27.5', time: '2026-11-26 16:00:00' }]
      }
    });
    assert.strictEqual(nonSoilAddr2.air_data.temp, 27.5);
    assert.strictEqual(nonSoilAddr2.soil_data, null);
    assert.strictEqual(nonSoilAddr2.normalized_readings[0].metric_key, 'temperature');
    assert.strictEqual(nonSoilAddr2.normalized_readings[0].depth_level, null);

    const sporeOnline = iotNormalizer.normalizePayload({
      error_code: 0,
      data: [{
        device_data: {
          status: 'online',
          timeStamp: 1700000000000,
          sporeAnalyzerRealData: { PulseCurrent: '3', PulseTotal: '18' }
        }
      }]
    });
    assert.strictEqual(sporeOnline.device_meta.power_status, 'ON');
    assert.strictEqual(sporeOnline.device_meta.last_reported_utc, '2023-11-14T22:13:20.000Z');
    assert.strictEqual(sporeOnline.normalized_readings[0].recorded_at_utc, '2023-11-14T22:13:20.000Z');

    const sporeOffline = iotNormalizer.normalizePayload({
      error_code: 0,
      data: [{
        device_data: {
          status: 'offline',
          timeStamp: 1700000000000,
          sporeAnalyzerRealData: { PulseCurrent: '0' }
        }
      }]
    });
    assert.strictEqual(sporeOffline.device_meta.power_status, 'OFF');
  });

  test('44.3 F7: Pull service detects framing, probes tbsgagtech companion JSON, redacts secrets, deduplicates single-flight & honors test scheduler guard', async () => {
    let companionHits = 0;
    let slowJsonHits = 0;
    const server = http.createServer((req, res) => {
      if (req.url === '/embed/ok') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end('<!DOCTYPE html><html><body>Embed OK</body></html>');
      }
      if (req.url === '/tbsgagtech/v1/modules/devices/dev_m2') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'X-Frame-Options': 'DENY' });
        return res.end('<!DOCTYPE html><html><body>TBSG UI</body></html>');
      }
      if (req.url === '/api/tbsgagtech/v1/modules/devices/dev_m2') {
        companionHits += 1;
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({
          namespace: 'tbsgagtech',
          power_state: { status: 'ON' },
          metadata: { battery_level: 89 },
          table: { rows: [{ metric: 'temperature', value: 28.4, unit: '°C', timestamp_utc: '2026-12-02T05:00:00.000Z' }] }
        }));
      }
      if (req.url === '/csp-blocked') {
        res.writeHead(200, { 'Content-Type': 'text/html', 'Content-Security-Policy': "frame-ancestors 'self'" });
        return res.end('<html><body>Blocked</body></html>');
      }
      if (req.url === '/csp-multi-blocked') {
        res.writeHead(200, { 'Content-Type': 'text/html', 'Content-Security-Policy': "default-src 'self', frame-ancestors 'none'" });
        return res.end('<html><body>Multi CSP Blocked</body></html>');
      }
      if (req.url === '/csp-report-only') {
        res.writeHead(200, { 'Content-Type': 'text/html', 'Content-Security-Policy-Report-Only': "frame-ancestors 'none'" });
        return res.end('<html><body>Report Only</body></html>');
      }
      if (req.url === '/xfo-semicolon') {
        res.writeHead(200, { 'Content-Type': 'text/html', 'X-Frame-Options': 'DENY;' });
        return res.end('<html><body>XFO Semicolon</body></html>');
      }
      if (req.url === '/xfo-allow-from') {
        res.writeHead(200, { 'Content-Type': 'text/html', 'X-Frame-Options': 'ALLOW-FROM https://other.test' });
        return res.end('<html><body>XFO Allow From</body></html>');
      }
      if (req.url === '/csp-wildcard-sub') {
        res.writeHead(200, { 'Content-Type': 'text/html', 'Content-Security-Policy': 'frame-ancestors https://*.plantbook.test' });
        return res.end('<html><body>CSP Wildcard Sub</body></html>');
      }
      if (req.url === '/xiaoma-no-data') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error_code: 1001, msg: 'empty', data: null }));
      }
      if (req.url === '/err500') {
        res.writeHead(500, { 'Content-Type': 'text/html' });
        return res.end('<html><body>Error</body></html>');
      }
      if (req.url === '/redirect-hop') {
        res.writeHead(302, { Location: '/embed/ok' });
        return res.end();
      }
      if (req.url === '/json/slow') {
        slowJsonHits += 1;
        setTimeout(() => {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ recentData: { temperature: '26.5', time: '2026-12-02T05:00:00.000Z' } }));
        }, 40);
        return;
      }
      if (req.url === '/tbsgagtech/v1/modules/devices/dev_multi') {
        res.writeHead(200, { 'Content-Type': 'text/html', 'X-Frame-Options': 'DENY' });
        res.end('<!doctype html><html><body>Multi Blocked</body></html>');
        return;
      }
      if (req.url.startsWith('/api/tbsgagtech/v1/modules/devices/dev_multi')) {
        const u = new URL(req.url, 'http://127.0.0.1');
        const metric = u.searchParams.get('metric') || 'atmos_pressure';
        const valMap = { atmos_pressure: 1001.2, temperature: 30.5, humidity: 66.5 };
        const unitMap = { atmos_pressure: 'hPa', temperature: '°C', humidity: '%' };
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          namespace: 'tbsgagtech',
          available_metrics: ['atmos_pressure', 'temperature', 'humidity'],
          chart: { metric, points: [{ t: '2026-12-03T01:45:00Z', v: valMap[metric] }] },
          table: { rows: [{ metric, value: valMap[metric], unit: unitMap[metric], timestamp_utc: '2026-12-03T01:45:00Z' }] }
        }));
        return;
      }
      res.writeHead(404);
      res.end('not found');
    });

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;
    const base = `http://127.0.0.1:${port}`;

    try {
      await withLocalTestTransport(base, async () => {
        const iframeRes = await iotPullService.testModuleConnection({
          http_method: 'GET',
          api_page_url: 'https://mock-m2.tbsg.test/embed/ok'
        });
        assert.strictEqual(iframeRes.ok, true);
        assert.strictEqual(iframeRes.render_mode, 'IFRAME');
        assert.strictEqual(iframeRes.iframe_blocked, false);

        const fallbackRes = await iotPullService.testModuleConnection({
          http_method: 'GET',
          api_page_url: 'https://mock-m2.tbsg.test/tbsgagtech/v1/modules/devices/dev_m2'
        });
        assert.strictEqual(fallbackRes.ok, true);
        assert.strictEqual(fallbackRes.iframe_blocked, true);
        assert.strictEqual(fallbackRes.render_mode, 'TELEMETRY_FALLBACK');
        assert.strictEqual(companionHits, 1);
        assert.strictEqual(fallbackRes.air_data.temp, 28.4);

        const multiRes = await iotPullService.testModuleConnection({
          http_method: 'GET',
          api_page_url: 'https://mock-m2.tbsg.test/tbsgagtech/v1/modules/devices/dev_multi'
        });
        assert.strictEqual(multiRes.ok, true);
        assert.strictEqual(multiRes.air_data.pressure, 1001.2);
        assert.strictEqual(multiRes.air_data.temp, 30.5);
        assert.strictEqual(multiRes.air_data.humidity, 66.5);

        const cspRes = await iotPullService.testModuleConnection({
          http_method: 'GET',
          api_page_url: 'https://mock-m2.tbsg.test/csp-blocked'
        }, { appOrigin: 'https://app.plantbook.test' });
        assert.strictEqual(cspRes.ok, true);
        assert.strictEqual(cspRes.iframe_blocked, true);
        assert.strictEqual(cspRes.render_mode, 'TELEMETRY_FALLBACK');
        assert.strictEqual(cspRes.preview_metrics_count, 0);

        const errRes = await iotPullService.testModuleConnection({
          http_method: 'GET',
          api_page_url: 'https://mock-m2.tbsg.test/err500',
          headers: [{ key: 'X-Api-Key', value: 'super-secret-500-val' }]
        });
        assert.strictEqual(errRes.ok, false);
        assert.strictEqual(errRes.render_mode, 'NONE');
        assert.strictEqual(JSON.stringify(errRes).includes('super-secret-500-val'), false);

        const redirAuthBlocked = await iotPullService.testModuleConnection({
          http_method: 'GET',
          api_page_url: 'https://mock-m2.tbsg.test/redirect-hop',
          headers: [{ key: 'Authorization', value: 'Bearer redir-secret-999' }]
        });
        assert.strictEqual(redirAuthBlocked.ok, false);
        assert.strictEqual(redirAuthBlocked.block_reason, 'SSRF_BLOCKED');
        assert.strictEqual(JSON.stringify(redirAuthBlocked).includes('redir-secret-999'), false);

        const cspMultiRes = await iotPullService.testModuleConnection({
          http_method: 'GET',
          api_page_url: 'https://mock-m2.tbsg.test/csp-multi-blocked'
        }, { appOrigin: 'https://app.plantbook.test' });
        assert.strictEqual(cspMultiRes.ok, true);
        assert.strictEqual(cspMultiRes.iframe_blocked, true);
        assert.strictEqual(cspMultiRes.render_mode, 'TELEMETRY_FALLBACK');
        assert.strictEqual(cspMultiRes.block_reason, 'CSP_FRAME_ANCESTORS');

        const cspReportOnlyRes = await iotPullService.testModuleConnection({
          http_method: 'GET',
          api_page_url: 'https://mock-m2.tbsg.test/csp-report-only'
        }, { appOrigin: 'https://app.plantbook.test' });
        assert.strictEqual(cspReportOnlyRes.ok, true);
        assert.strictEqual(cspReportOnlyRes.iframe_blocked, false);
        assert.strictEqual(cspReportOnlyRes.render_mode, 'IFRAME');

        const xfoSemicolonRes = await iotPullService.testModuleConnection({
          http_method: 'GET',
          api_page_url: 'https://mock-m2.tbsg.test/xfo-semicolon'
        }, { appOrigin: 'https://app.plantbook.test' });
        assert.strictEqual(xfoSemicolonRes.iframe_blocked, true);
        assert.strictEqual(xfoSemicolonRes.block_reason, 'X_FRAME_OPTIONS_DENY');

        const xfoAllowFromRes = await iotPullService.testModuleConnection({
          http_method: 'GET',
          api_page_url: 'https://mock-m2.tbsg.test/xfo-allow-from'
        }, { appOrigin: 'https://app.plantbook.test' });
        assert.strictEqual(xfoAllowFromRes.iframe_blocked, true);
        assert.strictEqual(xfoAllowFromRes.block_reason, 'X_FRAME_OPTIONS_ALLOW_FROM');

        const cspWildcardAllowed = await iotPullService.testModuleConnection({
          http_method: 'GET',
          api_page_url: 'https://mock-m2.tbsg.test/csp-wildcard-sub'
        }, { appOrigin: 'https://app.plantbook.test' });
        assert.strictEqual(cspWildcardAllowed.iframe_blocked, false);
        assert.strictEqual(cspWildcardAllowed.render_mode, 'IFRAME');

        const cspWildcardBlocked = await iotPullService.testModuleConnection({
          http_method: 'GET',
          api_page_url: 'https://mock-m2.tbsg.test/csp-wildcard-sub'
        }, { appOrigin: 'https://evil.other.test' });
        assert.strictEqual(cspWildcardBlocked.iframe_blocked, true);
        assert.strictEqual(cspWildcardBlocked.block_reason, 'CSP_FRAME_ANCESTORS');

        const maxListenerWarnings = [];
        const onWarn = (w) => {
          if (w && w.name === 'MaxListenersExceededWarning') maxListenerWarnings.push(w.message);
        };
        process.on('warning', onWarn);
        try {
          for (let i = 0; i < 12; i += 1) {
            const kaRes = await iotPullService.testModuleConnection({
              http_method: 'GET',
              api_page_url: 'https://mock-m2.tbsg.test/embed/ok'
            });
            assert.strictEqual(kaRes.ok, true);
          }
          assert.strictEqual(maxListenerWarnings.length, 0);
        } finally {
          process.removeListener('warning', onWarn);
        }

        const origSafeFetchRef = iotSsrfGuard.safeFetch;
        iotSsrfGuard.safeFetch = async () => {
          throw new Error('Failed https://user:urlPass123@api.test/x?sign=querySign999&auth=authTok777 with cookieValSecret888 and bareTokenSecret99 and formBodySecret88');
        };
        try {
          const redactTest = await iotPullService.testModuleConnection({
            http_method: 'POST',
            api_page_url: 'https://mock-m2.tbsg.test/embed/ok',
            headers: [
              { key: 'Authorization', value: 'Bearer bareTokenSecret99' },
              { key: 'Cookie', value: 'sid=cookieValSecret888; theme=dark' }
            ],
            request_body: 'app_key=formBodySecret88&mac=1122'
          });
          assert.strictEqual(redactTest.ok, false);
          for (const leaked of ['bareTokenSecret99', 'formBodySecret88', 'cookieValSecret888', 'urlPass123', 'querySign999', 'authTok777']) {
            assert.strictEqual(redactTest.diagnostic_message.includes(leaked), false);
          }

          const encModRow = {
            id: 88,
            farm_id: 102,
            device_name: 'Redact Pull',
            protocol_preset: 'xiaoma',
            http_method: 'POST',
            api_page_url: 'https://mock-m2.tbsg.test/embed/ok',
            headers_encrypted: iotModuleCrypto.encryptModuleHeaders([
              { key: 'Authorization', value: 'Bearer bareTokenSecret99' },
              { key: 'Cookie', value: 'sid=cookieValSecret888; theme=dark' }
            ], 102),
            request_body_encrypted: iotModuleCrypto.encryptRequestBody('app_key=formBodySecret88&mac=1122', 102),
            poll_interval_sec: 300,
            is_active: true
          };
          let savedLastError = '';
          const redactPool = {
            query: async (sql, params = []) => {
              if (sql.includes('UPDATE farm_iot_modules')) {
                savedLastError = params[4];
                return { rows: [{ ...encModRow, last_error: savedLastError }] };
              }
              return { rows: [] };
            }
          };
          const pullLeakRes = await iotPullService.pullModuleOnce(encModRow, { dbPool: redactPool, redisDel: async () => {} });
          for (const leaked of ['bareTokenSecret99', 'formBodySecret88', 'cookieValSecret888', 'urlPass123', 'querySign999', 'authTok777']) {
            assert.strictEqual(pullLeakRes.diagnostic.diagnostic_message.includes(leaked), false);
            assert.strictEqual(savedLastError.includes(leaked), false);
          }
        } finally {
          iotSsrfGuard.safeFetch = origSafeFetchRef;
        }

        const modRow = {
          id: 77,
          farm_id: 102,
          device_name: 'SF Device',
          protocol_preset: 'axistech',
          http_method: 'GET',
          api_page_url: 'https://mock-m2.tbsg.test/json/slow',
          headers_encrypted: '',
          request_body_encrypted: '',
          poll_interval_sec: 300,
          last_pulled_at: null,
          is_active: true
        };
        const sensorRows = [];
        const mockPool = {
          query: async (sql, params = []) => {
            if (sql.includes('FROM farm_iot_modules')) return { rows: [modRow] };
            if (sql.includes('UPDATE farm_iot_modules')) {
              modRow.render_mode = params[0];
              modRow.last_pulled_at = new Date().toISOString();
              return { rows: [modRow] };
            }
            if (sql.includes('INSERT INTO farm_iot_sensors')) {
              if (params[1] === null || params[1] === undefined || params[2] === null || params[2] === undefined || params[3] === null || params[3] === undefined || params[4] === null || params[4] === undefined) {
                throw new Error('null value in column violates not-null constraint');
              }
              sensorRows[0] = { farm_id: params[0], air_data: params[1], soil_data: params[2], water_data: params[3], normalized_readings: params[5], device_meta: params[6], updated_at: new Date().toISOString() };
              return { rows: [sensorRows[0]] };
            }
            if (sql.includes('FROM farm_iot_sensors')) return { rows: sensorRows };
            return { rows: [] };
          }
        };
        const [sf1, sf2] = await Promise.all([
          iotPullService.getOrPullFarmIotData(102, { dbPool: mockPool, redisDel: async () => {} }),
          iotPullService.getOrPullFarmIotData(102, { dbPool: mockPool, redisDel: async () => {} })
        ]);
        assert.strictEqual(slowJsonHits, 1);
        assert.strictEqual(sf1.module.id, 77);
        assert.strictEqual(sf2.module.id, 77);
        assert.strictEqual(sensorRows[0].soil_data, '{}');
        assert.strictEqual(sensorRows[0].water_data, '{}');

        slowJsonHits = 0;
        modRow.last_pulled_at = new Date().toISOString();
        modRow.render_mode = 'TELEMETRY_JSON';
        modRow.last_error = '';
        const delayedMockPool = {
          query: async (sql, params = []) => {
            if (sql.includes('FROM farm_iot_modules')) {
              await new Promise((r) => setTimeout(r, 30));
              return { rows: [modRow] };
            }
            return mockPool.query(sql, params);
          }
        };
        const [nonForceConcurrent, forceConcurrent] = await Promise.all([
          iotPullService.getOrPullFarmIotData(102, { forceRefresh: false, dbPool: delayedMockPool, redisDel: async () => {} }),
          iotPullService.getOrPullFarmIotData(102, { forceRefresh: true, dbPool: delayedMockPool, redisDel: async () => {} })
        ]);
        assert.strictEqual(slowJsonHits, 1);
        assert.ok(nonForceConcurrent);
        assert.ok(forceConcurrent.diagnostic);
        assert.strictEqual(forceConcurrent.diagnostic.ok, true);

        const prevUrl = modRow.api_page_url;
        modRow.api_page_url = 'https://mock-m2.tbsg.test/xiaoma-no-data';
        const noDataPull = await iotPullService.pullModuleOnce(modRow, { dbPool: mockPool, redisDel: async () => {} });
        assert.strictEqual(noDataPull.diagnostic.ok, true);
        assert.strictEqual(JSON.parse(sensorRows[0].air_data).temp, 26.5);
        modRow.api_page_url = prevUrl;

        const prevNodeEnv = process.env.NODE_ENV;
        process.env.NODE_ENV = 'test';
        try {
          assert.strictEqual(iotPullService.startPullScheduler(), null);
        } finally {
          if (prevNodeEnv !== undefined) process.env.NODE_ENV = prevNodeEnv;
          else delete process.env.NODE_ENV;
          iotPullService.stopPullScheduler();
        }

        const dbPath = path.join(backendDir, 'config/db.js');
        const redisPath = path.join(backendDir, 'config/redis.js');
        const pullPath = path.join(backendDir, 'services/iotPullService.js');
        const schedModOld = {
          id: 90,
          farm_id: 109,
          device_name: 'Sched Device Old',
          protocol_preset: 'axistech',
          http_method: 'GET',
          api_page_url: 'https://mock-m2.tbsg.test/json/slow',
          headers_encrypted: '',
          request_body_encrypted: '',
          poll_interval_sec: 300,
          last_pulled_at: null,
          is_active: true
        };
        const schedModFresh = {
          id: 91,
          farm_id: 109,
          device_name: 'Sched Device Fresh',
          protocol_preset: 'axistech',
          http_method: 'GET',
          api_page_url: 'https://mock-m2.tbsg.test/json/slow',
          headers_encrypted: '',
          request_body_encrypted: '',
          poll_interval_sec: 86400,
          last_pulled_at: new Date().toISOString(),
          is_active: true
        };
        const schedModDue = {
          id: 92,
          farm_id: 110,
          device_name: 'Sched Device Due',
          protocol_preset: 'axistech',
          http_method: 'GET',
          api_page_url: 'https://mock-m2.tbsg.test/json/slow',
          headers_encrypted: '',
          request_body_encrypted: '',
          poll_interval_sec: 300,
          last_pulled_at: null,
          is_active: true
        };
        const schedModules = [schedModOld, schedModFresh, schedModDue];
        let schedUpserts = 0;
        await withMockedModules({
          [dbPath]: {
            query: async (sql, params = []) => {
              if (sql.includes('FROM farm_iot_modules') && sql.includes('WHERE farm_id = $1')) {
                const fid = Number(params[0]);
                const list = schedModules.filter((m) => m.farm_id === fid && m.is_active).sort((a, b) => b.id - a.id);
                return { rows: list.slice(0, 1) };
              }
              if (sql.includes('FROM farm_iot_modules')) return { rows: schedModules };
              if (sql.includes('UPDATE farm_iot_modules')) {
                const target = schedModules.find((m) => m.id === Number(params[5]));
                if (target) target.last_pulled_at = new Date().toISOString();
                return { rows: target ? [target] : [] };
              }
              if (sql.includes('INSERT INTO farm_iot_sensors')) {
                schedUpserts += 1;
                return { rows: [{ farm_id: params[0] }] };
              }
              return { rows: [] };
            }
          },
          [redisPath]: { getCache: async () => null, setCache: async () => {}, delCache: async () => {}, delCacheByPattern: async () => {} },
          [pullPath]: null
        }, async () => {
          const freshPull = require(pullPath);
          const savedEnv = process.env.NODE_ENV;
          process.env.NODE_ENV = 'development';
          try {
            await freshPull.runPullSchedulerTick();
            assert.strictEqual(schedUpserts, 1);
            await freshPull.runPullSchedulerTick();
            assert.strictEqual(schedUpserts, 1);
            const timer = freshPull.startPullScheduler();
            assert.ok(timer);
            assert.strictEqual(freshPull.startPullScheduler(), null);
          } finally {
            freshPull.stopPullScheduler();
            if (savedEnv !== undefined) process.env.NODE_ENV = savedEnv;
            else delete process.env.NODE_ENV;
          }
        });
      });
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  test('44.4 F8: /api/admin/iot-modules enforces RBAC, CSRF, SSRF, encrypted storage, keep_existing & secret-free diagnostics', async () => {
    const dbPath = path.join(backendDir, 'config/db.js');
    const authPath = path.join(backendDir, 'middleware/auth.js');
    const authSessionPath = path.join(backendDir, 'services/authSession.service.js');
    const auditLoggerPath = path.join(backendDir, 'services/auditLogger.js');
    const redisPath = path.join(backendDir, 'config/redis.js');
    const routesPath = path.join(backendDir, 'routes/iotModules.js');
    const adminIpPath = path.join(backendDir, 'middleware/adminIpGuard.js');

    const prevJwt = process.env.JWT_SECRET;
    process.env.JWT_SECRET = 'suite44_iot_modules_jwt_secret_key_32_bytes';

    const modulesStore = [];
    const sensorsStore44_4 = [];
    const queryOrder = [];
    const delCacheCalls = [];
    let nextModId = 1;
    const farmsStore = [
      { id: 101, user_id: 10, created_by: 10, name: 'Farm 101', area: 5, latitude: 10.5, longitude: 106.5, is_deleted: false },
      { id: 102, user_id: 10, created_by: 10, name: 'Farm 102', area: 12, latitude: 10.8, longitude: 106.6, is_deleted: false }
    ];
    const usersStore = [
      { id: 1, role: 'admin', full_name: 'Admin', email: 'admin@test.vn', phone: '02836209393', token_version: 1 },
      { id: 10, role: 'user', full_name: 'Farmer 10', email: 'f10@test.vn', phone: '0901112222', farm_id: 101, token_version: 1 },
      { id: 20, role: 'user', full_name: 'Farmer 20', email: 'f20@test.vn', phone: '0903334444', farm_id: 201, token_version: 1 }
    ];

    const mockDb = {
      query: async (sql, params = []) => {
        const s = String(sql).replace(/\s+/g, ' ').trim();
        if (/from users\s+where\s+id\s*=\s*\$1/i.test(s)) {
          const u = usersStore.find((x) => x.id === Number(params[0]));
          return { rows: u ? [u] : [] };
        }
        if (s.includes('FROM users u') && s.includes('JOIN farms f')) {
          return {
            rows: [
              { id: 10, full_name: 'Farmer 10', email: 'f10@test.vn', phone: '0901112222', role: 'user', farm_id: 101, farm_name: 'Farm 101', area: 5, latitude: 10.5, longitude: 106.5 },
              { id: 10, full_name: 'Farmer 10', email: 'f10@test.vn', phone: '0901112222', role: 'user', farm_id: 102, farm_name: 'Farm 102', area: 12, latitude: 10.8, longitude: 106.6 }
            ]
          };
        }
        if (s.includes('FROM farms WHERE id = $1')) {
          const f = farmsStore.find((x) => x.id === Number(params[0]) && !x.is_deleted);
          return { rows: f ? [f] : [] };
        }
        if (s.startsWith('INSERT INTO farm_iot_modules')) {
          const row = {
            id: nextModId++,
            customer_id: params[0],
            farm_id: params[1],
            device_id: params[2],
            device_name: params[3],
            device_type: params[4],
            vendor_name: params[5],
            vendor_logo_url: params[6],
            protocol_preset: params[7],
            http_method: params[8],
            api_page_url: params[9],
            telemetry_api_url: params[10],
            request_body_encrypted: params[11],
            headers_encrypted: params[12],
            poll_interval_sec: params[13],
            is_active: params[14],
            chart_config: params[15] || '[]',
            uid_bindings: params[16] || '[]',
            render_mode: 'AUTO',
            iframe_blocked: false,
            last_response_type: '',
            last_http_status: null,
            last_error: '',
            last_pulled_at: null,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
          };
          modulesStore.push(row);
          return { rows: [row] };
        }
        if (s.startsWith('UPDATE farm_iot_modules')) {
          const id = Number(params[params.length - 1]);
          const row = modulesStore.find((m) => m.id === id);
          if (!row) return { rows: [] };
          row.customer_id = params[0];
          row.farm_id = params[1];
          row.device_id = params[2];
          row.device_name = params[3];
          row.device_type = params[4];
          row.vendor_name = params[5];
          row.vendor_logo_url = params[6];
          row.protocol_preset = params[7];
          row.http_method = params[8];
          row.api_page_url = params[9];
          row.telemetry_api_url = params[10];
          row.request_body_encrypted = params[11];
          row.headers_encrypted = params[12];
          row.poll_interval_sec = params[13];
          row.is_active = params[14];
          if (params.length > 16) row.chart_config = params[15];
          if (params.length > 17) row.uid_bindings = params[16];
          row.updated_at = new Date().toISOString();
          return { rows: [row] };
        }
        if (s.startsWith('DELETE FROM farm_iot_sensors')) {
          queryOrder.push('DELETE_SENSORS');
          const fid = Number(params[0]);
          const mid = Number(params[1]);
          for (let i = sensorsStore44_4.length - 1; i >= 0; i -= 1) {
            if (sensorsStore44_4[i].farm_id === fid && sensorsStore44_4[i].source_module_id === mid) {
              sensorsStore44_4.splice(i, 1);
            }
          }
          return { rows: [] };
        }
        if (s.startsWith('DELETE FROM farm_iot_modules')) {
          queryOrder.push('DELETE_MODULES');
          const id = Number(params[0]);
          const idx = modulesStore.findIndex((m) => m.id === id);
          if (idx === -1) return { rows: [] };
          const [removed] = modulesStore.splice(idx, 1);
          return { rows: [removed] };
        }
        if (s.includes('FROM farm_iot_modules') && s.includes('id <> $2')) {
          const fid = Number(params[0]);
          const excludeId = Number(params[1]);
          return { rows: modulesStore.filter((m) => m.farm_id === fid && m.is_active && m.id !== excludeId) };
        }
        if (s.includes('FROM farm_iot_modules') && s.includes('WHERE id = $1')) {
          const row = modulesStore.find((m) => m.id === Number(params[0]));
          return { rows: row ? [row] : [] };
        }
        if (s.includes('FROM farm_iot_modules')) {
          return { rows: modulesStore.slice().reverse() };
        }
        return { rows: [] };
      }
    };

    const server = http.createServer((req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ recentData: { temperature: '30.1', time: '2026-12-02T05:00:00.000Z' } }));
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;

    try {
      await withLocalTestTransport(`http://127.0.0.1:${port}`, async () => {
        await withMockedModules({
          [dbPath]: mockDb,
          [redisPath]: {
            getCache: async () => null,
            setCache: async () => {},
            delCache: async (k) => { delCacheCalls.push(k); },
            delCacheByPattern: async () => {}
          },
          [authSessionPath]: null,
          [auditLoggerPath]: null,
          [authPath]: null,
          [adminIpPath]: null,
          [routesPath]: null
        }, async () => {
          const iotModulesRouter = require(routesPath);
          const adminToken = jwt.sign({ id: 1, role: 'admin', tv: 1 }, process.env.JWT_SECRET, { expiresIn: '1h' });
          const userToken = jwt.sign({ id: 10, role: 'user', tv: 1 }, process.env.JWT_SECRET, { expiresIn: '1h' });

          const unauthRes = await invokeRouter(iotModulesRouter, '/api/admin/iot-modules', 'GET', '/');
          assert.strictEqual(unauthRes.status, 401);

          const forbiddenRes = await invokeRouter(iotModulesRouter, '/api/admin/iot-modules', 'GET', '/', {}, {
            authorization: `Bearer ${userToken}`
          });
          assert.strictEqual(forbiddenRes.status, 403);

          const csrfFail = await invokeRouter(iotModulesRouter, '/api/admin/iot-modules', 'POST', '/', {
            farm_id: 102,
            device_name: 'CSRF Test',
            api_page_url: 'https://mock-m2.tbsg.test/json'
          }, {
            cookie: `pb_admin_session=${adminToken}; pb_csrf=csrf123`
          });
          assert.strictEqual(csrfFail.status, 403);
          assert.strictEqual(csrfFail.body.code, 'CSRF_TOKEN_INVALID');

          const custRes = await invokeRouter(iotModulesRouter, '/api/admin/iot-modules', 'GET', '/customers', {}, {
            authorization: `Bearer ${adminToken}`
          });
          assert.strictEqual(custRes.status, 200);
          assert.strictEqual(custRes.body.customers[0].farms.length, 2);

          const ssrfRes = await invokeRouter(iotModulesRouter, '/api/admin/iot-modules', 'POST', '/', {
            customer_id: 10,
            farm_id: 102,
            device_name: 'Bad SSRF',
            http_method: 'GET',
            api_page_url: 'http://169.254.169.254/latest/meta-data/'
          }, { authorization: `Bearer ${adminToken}` });
          assert.strictEqual(ssrfRes.status, 400);
          assert.strictEqual(ssrfRes.body.code, 'SSRF_BLOCKED');

          const mismatchRes = await invokeRouter(iotModulesRouter, '/api/admin/iot-modules', 'POST', '/', {
            customer_id: 20,
            farm_id: 102,
            device_name: 'Mismatch',
            http_method: 'GET',
            api_page_url: 'https://mock-m2.tbsg.test/json'
          }, { authorization: `Bearer ${adminToken}` });
          assert.strictEqual(mismatchRes.status, 400);
          assert.strictEqual(mismatchRes.body.code, 'CUSTOMER_FARM_MISMATCH');

          const createRes = await invokeRouter(iotModulesRouter, '/api/admin/iot-modules', 'POST', '/', {
            customer_id: 10,
            farm_id: 102,
            device_name: 'Weather Station M2',
            http_method: 'POST',
            api_page_url: 'https://mock-m2.tbsg.test/json',
            headers: [
              { key: 'X-Api-Key', value: 'ultra-secret-m2-key' },
              { key: '__proto__', value: 'blocked' }
            ],
            request_body: JSON.stringify({ mac: '868956040789855', secret: 'body-secret-999' })
          }, { authorization: `Bearer ${adminToken}` });
          assert.strictEqual(createRes.status, 201);
          assert.strictEqual(createRes.body.module.headers_encrypted, undefined);
          assert.strictEqual(createRes.body.module.request_body_encrypted, undefined);
          assert.strictEqual(createRes.body.module.has_request_body, true);
          assert.strictEqual(JSON.stringify(createRes.body).includes('ultra-secret-m2-key'), false);
          assert.strictEqual(JSON.stringify(createRes.body).includes('body-secret-999'), false);
          assert.strictEqual(createRes.body.module.headers_masked.length, 1);

          const stored = modulesStore[0];
          assert.ok(stored.headers_encrypted.startsWith('enc:gcm:v2:'));
          assert.ok(stored.request_body_encrypted.startsWith('enc:gcm:v2:'));

          const updRes = await invokeRouter(iotModulesRouter, '/api/admin/iot-modules', 'PUT', `/${stored.id}`, {
            device_name: 'Weather Station M2 Updated',
            headers: [{ key: 'X-Api-Key', keep_existing: true }]
          }, { authorization: `Bearer ${adminToken}` });
          assert.strictEqual(updRes.status, 200);
          assert.strictEqual(updRes.body.module.device_name, 'Weather Station M2 Updated');
          const decryptedAfterPut = iotModuleCrypto.decryptModuleHeaders(stored.headers_encrypted, 102);
          assert.strictEqual(decryptedAfterPut[0].value, 'ultra-secret-m2-key');

          const testSavedRes = await invokeRouter(iotModulesRouter, '/api/admin/iot-modules', 'POST', `/${stored.id}/test`, {}, {
            authorization: `Bearer ${adminToken}`
          });
          assert.strictEqual(testSavedRes.status, 200);
          assert.strictEqual(testSavedRes.body.ok, true);
          assert.strictEqual(testSavedRes.body.render_mode, 'TELEMETRY_JSON');
          assert.strictEqual(JSON.stringify(testSavedRes.body).includes('ultra-secret-m2-key'), false);
          assert.strictEqual(JSON.stringify(testSavedRes.body).includes('body-secret-999'), false);

          const badMethodSavedRes = await invokeRouter(iotModulesRouter, '/api/admin/iot-modules', 'POST', `/${stored.id}/test`, {
            http_method: 'DELETE'
          }, { authorization: `Bearer ${adminToken}` });
          assert.strictEqual(badMethodSavedRes.status, 400);
          assert.strictEqual(badMethodSavedRes.body.code, 'INVALID_HTTP_METHOD');

          const protoRelLogoRes = await invokeRouter(iotModulesRouter, '/api/admin/iot-modules', 'POST', '/', {
            customer_id: 10,
            farm_id: 102,
            device_name: 'ProtoRel Logo',
            http_method: 'GET',
            api_page_url: 'https://mock-m2.tbsg.test/json',
            vendor_logo_url: '//evil.example/logo.png'
          }, { authorization: `Bearer ${adminToken}` });
          assert.strictEqual(protoRelLogoRes.status, 400);
          assert.strictEqual(protoRelLogoRes.body.code, 'INVALID_LOGO_URL');

          const longNameRes = await invokeRouter(iotModulesRouter, '/api/admin/iot-modules', 'POST', '/', {
            customer_id: 10,
            farm_id: 102,
            device_name: 'X'.repeat(161),
            http_method: 'GET',
            api_page_url: 'https://mock-m2.tbsg.test/json'
          }, { authorization: `Bearer ${adminToken}` });
          assert.strictEqual(longNameRes.status, 400);
          assert.strictEqual(longNameRes.body.code, 'INVALID_DEVICE_NAME');

          sensorsStore44_4.push({ farm_id: 102, source_module_id: stored.id });
          delCacheCalls.length = 0;
          const deactRes = await invokeRouter(iotModulesRouter, '/api/admin/iot-modules', 'PUT', `/${stored.id}`, {
            is_active: false
          }, { authorization: `Bearer ${adminToken}` });
          assert.strictEqual(deactRes.status, 200);
          assert.strictEqual(sensorsStore44_4.length, 0);
          assert.ok(delCacheCalls.includes('farm_iot_102'));

          sensorsStore44_4.push({ farm_id: 102, source_module_id: stored.id });
          queryOrder.length = 0;
          const delRes = await invokeRouter(iotModulesRouter, '/api/admin/iot-modules', 'DELETE', `/${stored.id}`, {}, {
            authorization: `Bearer ${adminToken}`
          });
          assert.strictEqual(delRes.status, 200);
          assert.strictEqual(modulesStore.length, 0);
          assert.strictEqual(sensorsStore44_4.length, 0);
          assert.strictEqual(queryOrder.indexOf('DELETE_SENSORS') < queryOrder.indexOf('DELETE_MODULES'), true);
        });
      });
    } finally {
      if (prevJwt !== undefined) process.env.JWT_SECRET = prevJwt;
      else delete process.env.JWT_SECRET;
      await new Promise((resolve) => server.close(resolve));
    }
  });

  test('44.5 F9: /api/farms/:id/iot-data & /refresh integrate active pull while preserving NO_DEVICE_CONNECTED, server.js mount & zero-comment guard', async () => {
    const dbPath = path.join(backendDir, 'config/db.js');
    const authPath = path.join(backendDir, 'middleware/auth.js');
    const redisPath = path.join(backendDir, 'config/redis.js');
    const farmsPath = path.join(backendDir, 'routes/farms.js');

    let currentUser = { id: 10, role: 'user', farm_id: 101 };
    const modulesStore = [{
      id: 1,
      farm_id: 102,
      device_name: 'Farm 102 Station',
      device_type: 'weather_station',
      vendor_name: 'AxisTech',
      vendor_logo_url: '',
      protocol_preset: 'axistech',
      http_method: 'GET',
      api_page_url: 'https://mock-m2.tbsg.test/farm102/weather',
      telemetry_api_url: '',
      headers_encrypted: '',
      request_body_encrypted: '',
      poll_interval_sec: 300,
      render_mode: 'AUTO',
      iframe_blocked: false,
      last_response_type: '',
      last_http_status: null,
      last_error: '',
      last_pulled_at: null,
      is_active: true
    }];
    const sensorsStore = [];
    const cacheWrites = [];
    let failNext500 = false;

    const mockDb = {
      query: async (sql, params = []) => {
        const s = String(sql).replace(/\s+/g, ' ').trim();
        if (s.includes('SELECT id, user_id FROM farms')) {
          const fid = Number(params[0]);
          if (fid === 101 || fid === 102 || fid === 103) return { rows: [{ id: fid, user_id: 10 }] };
          return { rows: [] };
        }
        if (s.includes('FROM farm_iot_modules')) {
          const fid = Number(params[0]);
          return { rows: modulesStore.filter((m) => m.farm_id === fid && m.is_active) };
        }
        if (s.startsWith('UPDATE farm_iot_modules')) {
          const m = modulesStore.find((x) => x.id === Number(params[5]));
          if (m) {
            m.render_mode = params[0];
            m.iframe_blocked = params[1];
            m.last_response_type = params[2];
            m.last_http_status = params[3];
            m.last_error = params[4];
            m.last_pulled_at = new Date().toISOString();
          }
          return { rows: m ? [m] : [] };
        }
        if (s.startsWith('INSERT INTO farm_iot_sensors')) {
          if (params[1] === null || params[1] === undefined || params[2] === null || params[2] === undefined || params[3] === null || params[3] === undefined || params[4] === null || params[4] === undefined) {
            throw new Error('null value in column violates not-null constraint');
          }
          const rec = {
            farm_id: Number(params[0]),
            air_data: JSON.parse(params[1]),
            soil_data: JSON.parse(params[2]),
            water_data: JSON.parse(params[3]),
            weather_forecast: JSON.parse(params[4] || '[]'),
            normalized_readings: JSON.parse(params[5] || '[]'),
            device_meta: JSON.parse(params[6] || '{}'),
            source_module_id: params[7],
            updated_at: new Date().toISOString()
          };
          const idx = sensorsStore.findIndex((x) => x.farm_id === rec.farm_id);
          if (idx >= 0) sensorsStore[idx] = rec;
          else sensorsStore.push(rec);
          return { rows: [rec] };
        }
        if (s.includes('FROM farm_iot_sensors')) {
          return { rows: sensorsStore.filter((x) => x.farm_id === Number(params[0])) };
        }
        return { rows: [] };
      }
    };

    const server = http.createServer((req, res) => {
      if (failNext500) {
        res.writeHead(500, { 'Content-Type': 'text/html' });
        return res.end('<html><body>Upstream 500</body></html>');
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        recentData: {
          time: '2026-12-02T05:00:00.000Z',
          temperature: '31.2',
          humidity: '68.5'
        }
      }));
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;

    try {
      await withLocalTestTransport(`http://127.0.0.1:${port}`, async () => {
        await withMockedModules({
          [dbPath]: mockDb,
          [authPath]: (req, _res, next) => { req.user = currentUser; next(); },
          [redisPath]: {
            getCache: async () => null,
            setCache: async (key, value, ttl) => { cacheWrites.push({ key, value, ttl }); },
            delCache: async () => {},
            delCacheByPattern: async () => {}
          },
          [farmsPath]: null
        }, async () => {
          const farmsRouter = require(farmsPath);

          const emptyRes = await invokeRouter(farmsRouter, '/api/farms', 'GET', '/101/iot-data');
          assert.strictEqual(emptyRes.status, 200);
          assert.strictEqual(emptyRes.body.status, 'NO_DEVICE_CONNECTED');
          assert.strictEqual(emptyRes.body.device_connected, false);
          assert.strictEqual(emptyRes.body.air_data, null);
          assert.strictEqual(emptyRes.body.api_page.attached, false);

          const connRes = await invokeRouter(farmsRouter, '/api/farms', 'GET', '/102/iot-data');
          assert.strictEqual(connRes.status, 200);
          assert.strictEqual(connRes.body.status, 'CONNECTED');
          assert.strictEqual(connRes.body.device_connected, true);
          assert.strictEqual(connRes.body.air_data.temp, 31.2);
          assert.strictEqual(connRes.body.soil_data, null);
          assert.strictEqual(connRes.body.water_data, null);
          assert.strictEqual(connRes.body.api_page.attached, true);
          assert.strictEqual(connRes.body.api_page.render_mode, 'TELEMETRY_JSON');

          const nonStaleRes = await invokeRouter(farmsRouter, '/api/farms', 'GET', '/102/iot-data');
          assert.strictEqual(nonStaleRes.status, 200);
          assert.strictEqual(nonStaleRes.body.air_data.temp, 31.2);
          assert.strictEqual(nonStaleRes.body.soil_data, null);
          assert.strictEqual(nonStaleRes.body.water_data, null);

          const refRes = await invokeRouter(farmsRouter, '/api/farms', 'POST', '/102/iot-data/refresh');
          assert.strictEqual(refRes.status, 200);
          assert.strictEqual(refRes.body.status, 'CONNECTED');
          assert.strictEqual(refRes.body.air_data.temperature, 31.2);
          assert.strictEqual(refRes.body.soil_data, null);
          assert.strictEqual(refRes.body.water_data, null);

          const writesBeforeFail = cacheWrites.length;
          failNext500 = true;
          const failRefRes = await invokeRouter(farmsRouter, '/api/farms', 'POST', '/102/iot-data/refresh');
          assert.strictEqual(failRefRes.status, 200);
          assert.strictEqual(failRefRes.body.api_page.render_mode, 'NONE');
          assert.strictEqual(failRefRes.body.api_page.block_reason, 'HTTP_500');
          assert.strictEqual(cacheWrites.length, writesBeforeFail);

          const failGetRes = await invokeRouter(farmsRouter, '/api/farms', 'GET', '/102/iot-data');
          assert.strictEqual(failGetRes.status, 200);
          assert.strictEqual(failGetRes.body.api_page.block_reason, 'HTTP_500');
          assert.strictEqual(cacheWrites.length, writesBeforeFail);

          failNext500 = false;
          const recoveredRes = await invokeRouter(farmsRouter, '/api/farms', 'GET', '/102/iot-data');
          assert.strictEqual(recoveredRes.status, 200);
          assert.strictEqual(recoveredRes.body.api_page.render_mode, 'TELEMETRY_JSON');
          assert.strictEqual(recoveredRes.body.api_page.block_reason, null);
          assert.strictEqual(recoveredRes.body.air_data.temp, 31.2);
          assert.strictEqual(cacheWrites.length, writesBeforeFail + 1);

          modulesStore[0].is_active = false;
          const deactivatedRes = await invokeRouter(farmsRouter, '/api/farms', 'GET', '/102/iot-data');
          assert.strictEqual(deactivatedRes.status, 200);
          assert.strictEqual(deactivatedRes.body.status, 'NO_DEVICE_CONNECTED');
          assert.strictEqual(deactivatedRes.body.device_connected, false);
          assert.strictEqual(deactivatedRes.body.air_data, null);
          assert.strictEqual(deactivatedRes.body.api_page.attached, false);

          sensorsStore.push({
            farm_id: 103,
            air_data: { temp: 31.2 },
            soil_data: {},
            water_data: {},
            weather_forecast: [],
            normalized_readings: [],
            device_meta: null,
            source_module_id: null,
            updated_at: new Date().toISOString()
          });
          const legacyEmptyBucketRes = await invokeRouter(farmsRouter, '/api/farms', 'GET', '/103/iot-data');
          assert.strictEqual(legacyEmptyBucketRes.status, 200);
          assert.strictEqual(legacyEmptyBucketRes.body.status, 'CONNECTED');
          assert.strictEqual(legacyEmptyBucketRes.body.device_connected, true);
          assert.strictEqual(legacyEmptyBucketRes.body.air_data.temp, 31.2);
          assert.strictEqual(legacyEmptyBucketRes.body.soil_data, null);
          assert.strictEqual(legacyEmptyBucketRes.body.water_data, null);
          assert.strictEqual(legacyEmptyBucketRes.body.api_page.attached, false);
          modulesStore[0].is_active = true;

          const badIdGet = await invokeRouter(farmsRouter, '/api/farms', 'GET', '/101abc/iot-data');
          assert.strictEqual(badIdGet.status, 400);
          assert.strictEqual(badIdGet.body.code, 'INVALID_FARM_ID');

          const badIdPost = await invokeRouter(farmsRouter, '/api/farms', 'POST', '/101abc/iot-data/refresh');
          assert.strictEqual(badIdPost.status, 400);
          assert.strictEqual(badIdPost.body.code, 'INVALID_FARM_ID');
        });
      });
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }

    const serverJs = fs.readFileSync(path.join(backendDir, 'server.js'), 'utf8');
    assert.ok(serverJs.includes("'/api/admin/iot-modules'"));
    assert.ok(serverJs.includes('startPullScheduler'));
    assert.ok(serverJs.includes('stopPullScheduler'));

    const m2Files = [
      path.join(repoRoot, 'backend/services/iotNormalizer.js'),
      path.join(repoRoot, 'backend/services/iotPullService.js'),
      path.join(repoRoot, 'backend/services/iotModuleCrypto.js'),
      path.join(repoRoot, 'backend/services/iotSsrfGuard.js'),
      path.join(repoRoot, 'backend/routes/iotModules.js'),
      path.join(repoRoot, 'backend/routes/farms.js'),
      path.join(repoRoot, 'backend/server.js'),
      path.join(repoRoot, 'backend/tests/suites/44_iot_pull_normalizer_api.test.js'),
      path.join(repoRoot, 'backend/tests/run-all-tests.js')
    ];
    const commentCheck = scanZeroComments(m2Files);
    assert.strictEqual(commentCheck.ok, true, `Zero-comment violations: ${JSON.stringify(commentCheck.violations)}`);
  });
});
