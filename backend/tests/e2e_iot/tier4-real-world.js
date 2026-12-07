const assert = require('assert');
const path = require('path');
const { BACKEND_ROOT, REPO_ROOT, makeTestCollector } = require('./helpers');
const {
  collectM1ToM6TargetFiles,
  scanZeroComments,
  scanGitDiffAddedLines,
  scanSqlMigrations,
  scanFlutterStatic
} = require('./guardrail-scanners');

function safeRequire(relPath) {
  return require(path.join(BACKEND_ROOT, relPath));
}

async function runTier4(ctx) {
  const { harness, mockServers } = ctx;
  const { results, runCase } = makeTestCollector(ctx.collectorOptions || {});

  await runCase('T4-S1', 'Scenario 1: Admin 5-part onboarding of embeddable HTML API Page -> Page trong Page IFRAME', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    const farmer = await harness.loginFarmer10();
    let moduleId = null;
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      const custRes = await harness.apiRequest('GET', '/api/admin/iot-modules/customers', { token: admin.token });
      assert.strictEqual(custRes.status, 200);
      const customer = custRes.body.customers.find((c) => Number(c.id) === 10);
      assert.ok(customer && customer.farms.some((f) => Number(f.id) === 102));

      const testRes = await harness.apiRequest('POST', '/api/admin/iot-modules/test-connection', {
        token: admin.token,
        body: {
          http_method: 'GET',
          api_page_url: 'https://mock-axistech-html.tbsg.test/axistech/embed/dev_ok',
          headers: [{ key: 'X-Embed-Key', value: 'embed-secret-s1' }],
          protocol_preset: 'axistech'
        }
      });
      assert.strictEqual(testRes.status, 200);
      assert.strictEqual(testRes.body.ok, true);
      assert.strictEqual(testRes.body.render_mode, 'IFRAME');

      const saveRes = await harness.apiRequest('POST', '/api/admin/iot-modules', {
        token: admin.token,
        body: {
          customer_id: 10,
          farm_id: 102,
          device_name: 'AxisTech Live Portal',
          device_type: 'weather_station',
          vendor_name: 'AxisTech',
          vendor_logo_url: 'https://mock-axistech-html.tbsg.test/logo.png',
          protocol_preset: 'axistech',
          http_method: 'GET',
          api_page_url: 'https://mock-axistech-html.tbsg.test/axistech/embed/dev_ok',
          headers: [{ key: 'X-Embed-Key', value: 'embed-secret-s1' }],
          poll_interval_sec: 300
        }
      });
      assert.strictEqual(saveRes.status, 201);
      moduleId = saveRes.body.module.id;

      await harness.clearFarmCache(102);
      const userRes = await harness.apiRequest('GET', '/api/farms/102/iot-data', { token: farmer.token });
      assert.strictEqual(userRes.status, 200);
      assert.strictEqual(userRes.body.status, 'CONNECTED');
      assert.strictEqual(userRes.body.api_page.render_mode, 'IFRAME');
      assert.strictEqual(userRes.body.api_page.iframe_blocked, false);
      assert.ok(userRes.body.api_page.page_url.includes('/axistech/embed/dev_ok'));
      assert.ok(!userRes.text.includes('embed-secret-s1'));
    });
    if (moduleId) {
      await harness.apiRequest('DELETE', `/api/admin/iot-modules/${moduleId}`, { token: admin.token });
      await harness.clearFarmCache(102);
    }
  });

  await runCase('T4-S2', 'Scenario 2: tbsgagtech X-Frame-Options DENY -> companion JSON auto-probe -> TELEMETRY_FALLBACK', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    const farmer = await harness.loginFarmer10();
    let moduleId = null;
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      const saveRes = await harness.apiRequest('POST', '/api/admin/iot-modules', {
        token: admin.token,
        body: {
          customer_id: 10,
          farm_id: 102,
          device_name: 'TBSG AgTech Weather Station',
          vendor_name: 'TBSG AxisTech',
          protocol_preset: 'axistech',
          http_method: 'GET',
          api_page_url: 'https://mock-tbsgagtech.tbsg.test/tbsgagtech/v1/modules/devices/dev_sample123'
        }
      });
      assert.strictEqual(saveRes.status, 201);
      moduleId = saveRes.body.module.id;

      await harness.clearFarmCache(102);
      const userRes = await harness.apiRequest('GET', '/api/farms/102/iot-data', { token: farmer.token });
      assert.strictEqual(userRes.status, 200);
      assert.strictEqual(userRes.body.status, 'CONNECTED');
      assert.strictEqual(userRes.body.api_page.iframe_blocked, true);
      assert.strictEqual(userRes.body.api_page.render_mode, 'TELEMETRY_FALLBACK');
      assert.ok(userRes.body.air_data && Math.abs(Number(userRes.body.air_data.temp ?? userRes.body.air_data.temperature) - 29.8) < 0.01);
      assert.ok(userRes.body.normalized_readings.length >= 6);
    });
    if (moduleId) {
      await harness.apiRequest('DELETE', `/api/admin/iot-modules/${moduleId}`, { token: admin.token });
      await harness.clearFarmCache(102);
    }
  });

  await runCase('T4-S3', 'Scenario 3: Xiaoma HTTP v6 POST (end_data/one, interval_one, interval_one_mean, special_device/all, insect_kill_all) with encrypted token', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    const farmer = await harness.loginFarmer10();
    mockServers.clearCapturedRequests();
    let moduleId = null;
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      try {
        const saveRes = await harness.apiRequest('POST', '/api/admin/iot-modules', {
          token: admin.token,
          body: {
            customer_id: 10,
            farm_id: 102,
            device_name: 'Xiaoma Soil & Air Station',
            vendor_name: 'XiaomaIoT',
            protocol_preset: 'xiaoma',
            http_method: 'POST',
            api_page_url: 'https://mock-xiaoma.tbsg.test/v6/device_chunk/end_data/one',
            headers: [{ key: 'token', value: 'xm-valid-token-2026' }],
            request_body: JSON.stringify({ mac: '868956040789855' })
          }
        });
        assert.strictEqual(saveRes.status, 201);
        moduleId = saveRes.body.module.id;

        await harness.clearFarmCache(102);
        const userRes = await harness.apiRequest('GET', '/api/farms/102/iot-data', { token: farmer.token });
        assert.strictEqual(userRes.status, 200);
        assert.strictEqual(userRes.body.status, 'CONNECTED');
        assert.strictEqual(userRes.body.api_page.render_mode, 'TELEMETRY_JSON');
        assert.ok(userRes.body.soil_data && userRes.body.air_data);
        const utcTimes = userRes.body.normalized_readings.map((r) => r.recorded_at_utc).filter(Boolean);
        assert.ok(utcTimes.some((ts) => new Date(ts).toISOString() === '2026-11-26T08:09:16.000Z'));

        const intervalRes = await harness.apiRequest('POST', '/api/admin/iot-modules/test-connection', {
          token: admin.token,
          body: {
            http_method: 'POST',
            api_page_url: 'https://mock-xiaoma.tbsg.test/v6/device_chunk/interval_one',
            headers: [{ key: 'token', value: 'xm-valid-token-2026' }],
            request_body: JSON.stringify({ mac: '868956040789855' }),
            protocol_preset: 'xiaoma'
          }
        });
        assert.strictEqual(intervalRes.status, 200);
        assert.strictEqual(intervalRes.body.ok, true);
        assert.ok(intervalRes.body.preview_metrics_count >= 1);

        const specialRes = await harness.apiRequest('POST', '/api/admin/iot-modules/test-connection', {
          token: admin.token,
          body: {
            http_method: 'POST',
            api_page_url: 'https://mock-xiaoma.tbsg.test/v6/special_device/all',
            headers: [{ key: 'token', value: 'xm-valid-token-2026' }],
            request_body: JSON.stringify({}),
            protocol_preset: 'xiaoma'
          }
        });
        assert.strictEqual(specialRes.status, 200);
        assert.strictEqual(specialRes.body.ok, true);
        assert.ok(specialRes.body.preview_metrics_count >= 1);

        const intervalMeanRes = await harness.apiRequest('POST', '/api/admin/iot-modules/test-connection', {
          token: admin.token,
          body: {
            http_method: 'POST',
            api_page_url: 'https://mock-xiaoma.tbsg.test/v6/device_chunk/interval_one_mean',
            headers: [{ key: 'token', value: 'xm-valid-token-2026' }],
            request_body: JSON.stringify({ mac: '868956040789855' }),
            protocol_preset: 'xiaoma'
          }
        });
        assert.strictEqual(intervalMeanRes.status, 200);
        assert.strictEqual(intervalMeanRes.body.ok, true);
        assert.ok(intervalMeanRes.body.preview_metrics_count >= 2);

        const killAllRes = await harness.apiRequest('POST', '/api/admin/iot-modules/test-connection', {
          token: admin.token,
          body: {
            http_method: 'POST',
            api_page_url: 'https://mock-xiaoma.tbsg.test/v6/special_device/insect_kill_all',
            headers: [{ key: 'token', value: 'xm-valid-token-2026' }],
            request_body: JSON.stringify({}),
            protocol_preset: 'xiaoma'
          }
        });
        assert.strictEqual(killAllRes.status, 200);
        assert.strictEqual(killAllRes.body.ok, true);
        assert.ok(killAllRes.body.preview_metrics_count >= 5);

        const reqs = mockServers.getCapturedRequests('xiaoma');
        assert.ok(reqs.some((r) => r.headers['token'] === 'xm-valid-token-2026' && r.url.includes('/v6/device_chunk/end_data/one')));
        assert.ok(reqs.some((r) => r.headers['token'] === 'xm-valid-token-2026' && r.url.includes('/v6/device_chunk/interval_one')));
        assert.ok(reqs.some((r) => r.headers['token'] === 'xm-valid-token-2026' && r.url.includes('/v6/device_chunk/interval_one_mean')));
        assert.ok(reqs.some((r) => r.headers['token'] === 'xm-valid-token-2026' && r.url.includes('/v6/special_device/all')));
        assert.ok(reqs.some((r) => r.headers['token'] === 'xm-valid-token-2026' && r.url.includes('/v6/special_device/insect_kill_all')));
      } finally {
        if (moduleId) {
          await harness.apiRequest('DELETE', `/api/admin/iot-modules/${moduleId}`, { token: admin.token });
          await harness.clearFarmCache(102);
        }
      }
    });
  });

  await runCase('T4-S4', 'Scenario 4: Axistech Cloud JSON multi-sensor (weather + soilprobe + waterflow + NNE wind)', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    const farmer = await harness.loginFarmer10();
    let moduleId = null;
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      try {
        const weatherSave = await harness.apiRequest('POST', '/api/admin/iot-modules', {
          token: admin.token,
          body: {
            customer_id: 10,
            farm_id: 102,
            device_name: 'AxisTech Cloud Weather',
            vendor_name: 'AxisTech',
            protocol_preset: 'axistech',
            http_method: 'GET',
            api_page_url: 'https://mock-axisstream.tbsg.test/axistech/cloud/weather'
          }
        });
        assert.strictEqual(weatherSave.status, 201);
        moduleId = weatherSave.body.module.id;

        await harness.clearFarmCache(102);
        const weatherRef = await harness.apiRequest('POST', '/api/farms/102/iot-data/refresh', { token: farmer.token });
        assert.strictEqual(weatherRef.status, 200);
        assert.strictEqual(weatherRef.body.status, 'CONNECTED');
        assert.ok(weatherRef.body.air_data, 'Expected air_data');
        assert.ok(Math.abs(Number(weatherRef.body.air_data.temp ?? weatherRef.body.air_data.temperature) - 29.8) < 0.01);
        assert.ok(Math.abs(Number(weatherRef.body.air_data.humidity) - 71.5) < 0.01);
        const windReading = (weatherRef.body.normalized_readings || []).find((r) => String(r.metric_key).includes('wind_dir'));
        const deg = windReading ? Number(windReading.value) : Number(weatherRef.body.air_data.wind_dir_deg ?? weatherRef.body.air_data.wind_direction_deg);
        const dirText = String(weatherRef.body.air_data.wind_dir ?? weatherRef.body.air_data.wind_direction ?? '');
        assert.ok(Math.abs(deg - 22.5) < 0.1 || dirText.includes('NNE'), 'Expected NNE wind direction');

        const soilUpd = await harness.apiRequest('PUT', `/api/admin/iot-modules/${moduleId}`, {
          token: admin.token,
          body: {
            device_name: 'AxisTech Cloud Soil Probe',
            protocol_preset: 'axistech',
            http_method: 'GET',
            api_page_url: 'https://mock-axisstream.tbsg.test/axistech/cloud/soilprobe'
          }
        });
        assert.strictEqual(soilUpd.status, 200);
        await harness.clearFarmCache(102);
        const soilRef = await harness.apiRequest('POST', '/api/farms/102/iot-data/refresh', { token: farmer.token });
        assert.strictEqual(soilRef.status, 200);
        assert.strictEqual(soilRef.body.status, 'CONNECTED');
        assert.ok(soilRef.body.soil_data, 'Expected soil_data from soilprobe');
        assert.ok(Array.isArray(soilRef.body.normalized_readings) && soilRef.body.normalized_readings.length >= 3);

        const waterUpd = await harness.apiRequest('PUT', `/api/admin/iot-modules/${moduleId}`, {
          token: admin.token,
          body: {
            device_name: 'AxisTech Cloud Water Flow',
            protocol_preset: 'axistech',
            http_method: 'GET',
            api_page_url: 'https://mock-axisstream.tbsg.test/axistech/cloud/waterflow'
          }
        });
        assert.strictEqual(waterUpd.status, 200);
        await harness.clearFarmCache(102);
        const waterRef = await harness.apiRequest('POST', '/api/farms/102/iot-data/refresh', { token: farmer.token });
        assert.strictEqual(waterRef.status, 200);
        assert.strictEqual(waterRef.body.status, 'CONNECTED');
        assert.ok(waterRef.body.water_data, 'Expected water_data from waterflow');
        assert.ok(Array.isArray(waterRef.body.normalized_readings) && waterRef.body.normalized_readings.length >= 1);
      } finally {
        if (moduleId) {
          await harness.apiRequest('DELETE', `/api/admin/iot-modules/${moduleId}`, { token: admin.token });
        }
        await harness.clearFarmCache(102);
      }
    });
  });

  await runCase('T4-S5', 'Scenario 5: Unassigned Farm 101 end-to-end empty state, hotline, zero mocks, weather retained', ['m1', 'm2', 'm4', 'm5'], async () => {
    const farmer = await harness.loginFarmer10();
    await harness.clearFarmCache(101);
    const farm101 = await harness.apiRequest('GET', '/api/farms/101/iot-data', { token: farmer.token });
    assert.strictEqual(farm101.status, 200);
    assert.strictEqual(farm101.body.status, 'NO_DEVICE_CONNECTED');
    assert.strictEqual(farm101.body.device_connected, false);
    assert.strictEqual(farm101.body.air_data, null);
    assert.strictEqual(farm101.body.soil_data, null);
    assert.strictEqual(farm101.body.water_data, null);

    const userHtmlRes = await harness.apiRequest('GET', '/user/');
    assert.strictEqual(userHtmlRes.status, 200);
    assert.ok(userHtmlRes.text.includes('Cần lắp đặt thiết bị mới có thể sử dụng'));
    assert.ok(userHtmlRes.text.includes('Liên hệ kỹ thuật lắp đặt'));
    assert.ok(userHtmlRes.text.includes('(028) 3620 9393'));
    assert.ok(userHtmlRes.text.includes('iot-weather-forecast-grid'));
    assert.ok(!userHtmlRes.text.includes('28.5 °C'));

    const mobileScan = scanFlutterStatic(path.join(REPO_ROOT, 'mobile_app'), { requirePostM5: true });
    assert.ok(mobileScan.ok, `Mobile empty-state/weather check failed: ${JSON.stringify(mobileScan.issues)}`);
  });

  await runCase('T4-S6', 'Scenario 6: Secret lifecycle & rotation (encrypt at rest, preserve on PUT, redact in test)', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    const cryptoSvc = safeRequire('services/iotModuleCrypto');
    let moduleId = null;
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      const c = await harness.apiRequest('POST', '/api/admin/iot-modules', {
        token: admin.token,
        body: {
          customer_id: 10,
          farm_id: 102,
          device_name: 'Lifecycle Module',
          protocol_preset: 'axistech',
          http_method: 'POST',
          api_page_url: 'https://mock-axisstream.tbsg.test/axistech/cloud/batch',
          headers: [{ key: 'X-API-Key', value: 'lifecycle-secret-v1' }],
          request_body: JSON.stringify({ items: ['weather'] })
        }
      });
      assert.strictEqual(c.status, 201);
      moduleId = c.body.module.id;
      assert.ok(!c.text.includes('lifecycle-secret-v1'));

      const store = harness.getMockDbStore();
      if (store) {
        const row = store.farm_iot_modules.find((m) => Number(m.id) === Number(moduleId));
        assert.ok(row.headers_encrypted.startsWith('enc:gcm:v2:'));
        assert.ok(row.request_body_encrypted.startsWith('enc:gcm:v2:'));
        assert.ok(!row.headers_encrypted.includes('lifecycle-secret-v1'));
        assert.strictEqual(cryptoSvc.decryptRequestBody(row.request_body_encrypted, 102), JSON.stringify({ items: ['weather'] }));
      }

      const u = await harness.apiRequest('PUT', `/api/admin/iot-modules/${moduleId}`, {
        token: admin.token,
        body: {
          device_name: 'Lifecycle Module Updated',
          http_method: 'POST',
          api_page_url: 'https://mock-axisstream.tbsg.test/axistech/cloud/batch',
          headers: [{ key: 'X-API-Key', keep_existing: true }]
        }
      });
      assert.strictEqual(u.status, 200);
      assert.ok(!u.text.includes('lifecycle-secret-v1'));

      const t = await harness.apiRequest('POST', `/api/admin/iot-modules/${moduleId}/test`, { token: admin.token });
      assert.strictEqual(t.status, 200);
      assert.strictEqual(t.body.ok, true);
      assert.ok(!t.text.includes('lifecycle-secret-v1'));
    });
    if (moduleId) {
      await harness.apiRequest('DELETE', `/api/admin/iot-modules/${moduleId}`, { token: admin.token });
    }
  });

  await runCase('T4-S7', 'Scenario 7: Hostile SSRF, CSRF, and IDOR defense-in-depth', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    const farmer20 = await harness.loginFarmer20();
    const hostileUrls = [
      'http://127.0.0.1:5432/',
      'http://169.254.169.254/latest/meta-data/',
      'http://[::1]/',
      'http://[::ffff:10.0.0.1]/',
      'file:///etc/passwd',
      'https://admin:pass@8.8.8.8/'
    ];
    for (const badUrl of hostileUrls) {
      const r = await harness.apiRequest('POST', '/api/admin/iot-modules/test-connection', {
        token: admin.token,
        body: { http_method: 'GET', api_page_url: badUrl }
      });
      assert.ok(r.status === 400 || r.status === 422 || (r.body && r.body.ok === false), `Expected block for ${badUrl}`);
    }

    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      const redir = await harness.apiRequest('POST', '/api/admin/iot-modules/test-connection', {
        token: admin.token,
        body: { http_method: 'GET', api_page_url: 'https://mock-axistech-html.tbsg.test/axistech/embed/redirect-192' }
      });
      assert.ok(redir.status === 400 || redir.status === 422 || (redir.body && redir.body.ok === false));
    });

    const noCsrf = await harness.apiRequest('POST', '/api/admin/iot-modules', {
      cookieHeader: admin.cookieHeader,
      body: { farm_id: 102, device_name: 'X', api_page_url: 'https://8.8.8.8/a' }
    });
    assert.strictEqual(noCsrf.status, 403);

    const idor = await harness.apiRequest('GET', '/api/farms/102/iot-data', { token: farmer20.token });
    assert.strictEqual(idor.status, 403);
  });

  await runCase('T4-S8', 'Scenario 8: Backward compatibility + Full Guardrails (0 comments, -- +migrate Up, Flutter static)', ['m1', 'm2', 'm3', 'm4', 'm5'], async () => {
    const farmer = await harness.loginFarmer10();
    try {
      await harness.clearFarmCache(101);
      const f101 = await harness.apiRequest('GET', '/api/farms/101/iot-data', { token: farmer.token });
      assert.strictEqual(f101.status, 200);
      assert.strictEqual(f101.body.status, 'NO_DEVICE_CONNECTED');

      const badIngest = await harness.apiRequest('POST', '/api/devices/telemetry-ingest', {
        deviceToken: 'tok_wrong',
        body: { device_id: 1, farm_id: 102, metrics: [{ metric_key: 'air_temp', metric_value: 25 }] }
      });
      assert.strictEqual(badIngest.status, 401);

      const okIngest = await harness.apiRequest('POST', '/api/devices/telemetry-ingest', {
        deviceToken: 'tok_real_sensor_123456',
        body: { device_id: 1, farm_id: 102, metrics: [{ metric_key: 'air_temp', metric_value: 28.4, unit: '°C' }] }
      });
      assert.strictEqual(okIngest.status, 201);
    } finally {
      await harness.clearFarmSensors(102);
    }

    const commentScan = scanZeroComments(collectM1ToM6TargetFiles(REPO_ROOT));
    assert.ok(commentScan.ok, `Zero-comment violations: ${JSON.stringify(commentScan.violations)}`);

    const diffScan = scanGitDiffAddedLines(REPO_ROOT);
    assert.ok(diffScan.ok, `Git diff comment violations: ${JSON.stringify(diffScan.violations)}`);

    const sqlScan = scanSqlMigrations(path.join(BACKEND_ROOT, 'db/migrations'), { requireMigration021: true });
    assert.ok(sqlScan.ok, `SQL migration violations: ${JSON.stringify(sqlScan.violations)}`);

    const flutterScan = scanFlutterStatic(path.join(REPO_ROOT, 'mobile_app'), { requirePostM5: true });
    assert.ok(flutterScan.ok, `Flutter static violations: ${JSON.stringify(flutterScan.issues)}`);
  });

  return results;
}

module.exports = { runTier4 };
