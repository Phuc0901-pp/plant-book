const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { BACKEND_ROOT, REPO_ROOT, makeTestCollector } = require('./helpers');

function safeRequire(relPath) {
  return require(path.join(BACKEND_ROOT, relPath));
}

async function runTier3(ctx) {
  const { harness, mockServers } = ctx;
  const { results, runCase } = makeTestCollector(ctx.collectorOptions || {});

  await runCase('T3-01', 'Admin POST module -> DB encrypted ciphertext + Farm GET IFRAME descriptor', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    const farmer = await harness.loginFarmer10();
    let moduleId = null;
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      const c = await harness.apiRequest('POST', '/api/admin/iot-modules', {
        token: admin.token,
        body: {
          customer_id: 10,
          farm_id: 102,
          device_name: 'T3 Embed Sensor',
          vendor_name: 'AxisTech',
          http_method: 'GET',
          api_page_url: 'https://mock-axistech-html.tbsg.test/axistech/embed/dev_ok',
          headers: [{ key: 'X-Pair-Secret', value: 'pair-secret-01' }]
        }
      });
      assert.strictEqual(c.status, 201);
      moduleId = c.body.module.id;
      const store = harness.getMockDbStore();
      if (store) {
        const row = store.farm_iot_modules.find((m) => Number(m.id) === Number(moduleId));
        assert.ok(row.headers_encrypted.startsWith('enc:gcm:v2:'));
        assert.ok(!row.headers_encrypted.includes('pair-secret-01'));
      }
      await harness.clearFarmCache(102);
      const farmRes = await harness.apiRequest('GET', '/api/farms/102/iot-data', { token: farmer.token });
      assert.strictEqual(farmRes.status, 200);
      assert.strictEqual(farmRes.body.status, 'CONNECTED');
      assert.strictEqual(farmRes.body.api_page.render_mode, 'IFRAME');
      assert.ok(!farmRes.text.includes('pair-secret-01'));
    });
    if (moduleId) {
      await harness.apiRequest('DELETE', `/api/admin/iot-modules/${moduleId}`, { token: admin.token });
      await harness.clearFarmCache(102);
    }
  });

  await runCase('T3-02', 'Admin cookie+CSRF auth -> POST module + decrypt outbound header to mock target', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    mockServers.clearCapturedRequests();
    let moduleId = null;
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      const c = await harness.apiRequest('POST', '/api/admin/iot-modules', {
        cookieHeader: admin.cookieHeader,
        csrfToken: admin.csrfToken,
        body: {
          customer_id: 10,
          farm_id: 102,
          device_name: 'T3 Cookie CSRF Pull',
          protocol_preset: 'axistech',
          http_method: 'POST',
          api_page_url: 'https://mock-axisstream.tbsg.test/axistech/cloud/batch',
          headers: [{ key: 'X-API-Key', value: 'csrf-key-999' }],
          request_body: JSON.stringify({ items: ['weather'] })
        }
      });
      assert.strictEqual(c.status, 201);
      moduleId = c.body.module.id;
      const t = await harness.apiRequest('POST', `/api/admin/iot-modules/${moduleId}/test`, {
        cookieHeader: admin.cookieHeader,
        csrfToken: admin.csrfToken
      });
      assert.strictEqual(t.status, 200);
      assert.strictEqual(t.body.ok, true);
      const reqs = mockServers.getCapturedRequests('axistechCloud');
      assert.ok(reqs.some((r) => r.headers['x-api-key'] === 'csrf-key-999'));
    });
    if (moduleId) {
      await harness.apiRequest('DELETE', `/api/admin/iot-modules/${moduleId}`, {
        cookieHeader: admin.cookieHeader,
        csrfToken: admin.csrfToken
      });
    }
  });

  await runCase('T3-03', 'tbsgagtech DENY HTML -> companion JSON probe -> Farm telemetry fallback', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    const farmer = await harness.loginFarmer10();
    let moduleId = null;
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      const c = await harness.apiRequest('POST', '/api/admin/iot-modules', {
        token: admin.token,
        body: {
          customer_id: 10,
          farm_id: 102,
          device_name: 'TBSG AgTech Station',
          protocol_preset: 'axistech',
          http_method: 'GET',
          api_page_url: 'https://mock-tbsgagtech.tbsg.test/tbsgagtech/v1/modules/devices/dev_sample123'
        }
      });
      assert.strictEqual(c.status, 201);
      moduleId = c.body.module.id;
      await harness.clearFarmCache(102);
      const farmRes = await harness.apiRequest('GET', '/api/farms/102/iot-data', { token: farmer.token });
      assert.strictEqual(farmRes.status, 200);
      assert.strictEqual(farmRes.body.api_page.iframe_blocked, true);
      assert.strictEqual(farmRes.body.api_page.render_mode, 'TELEMETRY_FALLBACK');
      assert.ok(Array.isArray(farmRes.body.normalized_readings) && farmRes.body.normalized_readings.length >= 4);
      assert.ok(farmRes.body.device_meta && farmRes.body.device_meta.power_status === 'ON');
    });
    if (moduleId) {
      await harness.apiRequest('DELETE', `/api/admin/iot-modules/${moduleId}`, { token: admin.token });
      await harness.clearFarmCache(102);
    }
  });

  await runCase('T3-04', 'Xiaoma encrypted token + body -> Farm refresh -> multi-depth soil & UTC conversion', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    const farmer = await harness.loginFarmer10();
    let moduleId = null;
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      const c = await harness.apiRequest('POST', '/api/admin/iot-modules', {
        token: admin.token,
        body: {
          customer_id: 10,
          farm_id: 102,
          device_name: 'Xiaoma Probe 102',
          protocol_preset: 'xiaoma',
          http_method: 'POST',
          api_page_url: 'https://mock-xiaoma.tbsg.test/v6/device_chunk/end_data/one',
          headers: [{ key: 'token', value: 'xm-valid-token-2026' }],
          request_body: JSON.stringify({ mac: '868956040789855' })
        }
      });
      assert.strictEqual(c.status, 201);
      moduleId = c.body.module.id;
      const ref = await harness.apiRequest('POST', '/api/farms/102/iot-data/refresh', { token: farmer.token });
      assert.strictEqual(ref.status, 200);
      assert.strictEqual(ref.body.api_page.render_mode, 'TELEMETRY_JSON');
      const depths = new Set(ref.body.normalized_readings.map((r) => Number(r.depth_level || r.depth_cm)).filter((d) => d > 0));
      assert.ok(depths.size >= 3);
      assert.ok(!ref.text.includes('xm-valid-token-2026'));
    });
    if (moduleId) {
      await harness.apiRequest('DELETE', `/api/admin/iot-modules/${moduleId}`, { token: admin.token });
      await harness.clearFarmCache(102);
    }
  });

  await runCase('T3-05', 'Module update with keep_existing secret preserves outbound auth header', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    mockServers.clearCapturedRequests();
    let moduleId = null;
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      const c = await harness.apiRequest('POST', '/api/admin/iot-modules', {
        token: admin.token,
        body: {
          customer_id: 10,
          farm_id: 102,
          device_name: 'Xiaoma Keep Secret',
          protocol_preset: 'xiaoma',
          http_method: 'POST',
          api_page_url: 'https://mock-xiaoma.tbsg.test/v6/device_chunk/end_data/one',
          headers: [{ key: 'token', value: 'xm-valid-token-2026' }],
          request_body: JSON.stringify({ mac: '868956040789855' })
        }
      });
      moduleId = c.body.module.id;
      const u = await harness.apiRequest('PUT', `/api/admin/iot-modules/${moduleId}`, {
        token: admin.token,
        body: {
          device_name: 'Xiaoma Renamed',
          protocol_preset: 'xiaoma',
          http_method: 'POST',
          api_page_url: 'https://mock-xiaoma.tbsg.test/v6/device_chunk/end_data/one',
          headers: [{ key: 'token', keep_existing: true }]
        }
      });
      assert.strictEqual(u.status, 200);
      const t = await harness.apiRequest('POST', `/api/admin/iot-modules/${moduleId}/test`, { token: admin.token });
      assert.strictEqual(t.status, 200);
      assert.strictEqual(t.body.ok, true);
      const reqs = mockServers.getCapturedRequests('xiaoma');
      assert.ok(reqs.some((r) => r.headers['token'] === 'xm-valid-token-2026'));
    });
    if (moduleId) {
      await harness.apiRequest('DELETE', `/api/admin/iot-modules/${moduleId}`, { token: admin.token });
    }
  });

  await runCase('T3-06', 'Module creation failure on SSRF URL does not affect Farm 101 NO_DEVICE_CONNECTED', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    const farmer = await harness.loginFarmer10();
    const bad = await harness.apiRequest('POST', '/api/admin/iot-modules', {
      token: admin.token,
      body: {
        customer_id: 10,
        farm_id: 101,
        device_name: 'Bad SSRF',
        http_method: 'GET',
        api_page_url: 'http://127.0.0.1:8080/internal'
      }
    });
    assert.ok(bad.status === 400 || bad.status === 422);
    await harness.clearFarmCache(101);
    const farm101 = await harness.apiRequest('GET', '/api/farms/101/iot-data', { token: farmer.token });
    assert.strictEqual(farm101.status, 200);
    assert.strictEqual(farm101.body.status, 'NO_DEVICE_CONNECTED');
  });

  await runCase('T3-07', 'Farm 102 telemetry-ingest push + Farm 101 unassigned state remain isolated', ['m1', 'm2'], async () => {
    const farmer = await harness.loginFarmer10();
    try {
      const ingest = await harness.apiRequest('POST', '/api/devices/telemetry-ingest', {
        deviceToken: 'tok_real_sensor_123456',
        body: {
          device_id: 1,
          farm_id: 102,
          metrics: [{ metric_key: 'air_temp', metric_value: 28.9, unit: '°C' }]
        }
      });
      assert.strictEqual(ingest.status, 201);
      await harness.clearFarmCache(101);
      const farm101 = await harness.apiRequest('GET', '/api/farms/101/iot-data', { token: farmer.token });
      assert.strictEqual(farm101.body.status, 'NO_DEVICE_CONNECTED');
    } finally {
      await harness.clearFarmSensors(102);
    }
  });

  await runCase('T3-08', 'Admin test-connection SSRF redirect 302 -> 10.0.0.1 is blocked end-to-end', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      const res = await harness.apiRequest('POST', '/api/admin/iot-modules/test-connection', {
        token: admin.token,
        body: {
          http_method: 'GET',
          api_page_url: 'https://mock-axistech-html.tbsg.test/axistech/embed/redirect-private'
        }
      });
      assert.ok(res.status === 400 || res.status === 422 || (res.body && res.body.ok === false));
    });
  });

  await runCase('T3-09', 'Deactivating module (is_active false) reverts farm to NO_DEVICE_CONNECTED', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    const farmer = await harness.loginFarmer10();
    let moduleId = null;
    await harness.clearFarmSensors(102);
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      try {
        const c = await harness.apiRequest('POST', '/api/admin/iot-modules', {
          token: admin.token,
          body: {
            customer_id: 10,
            farm_id: 102,
            device_name: 'Toggle Active Test',
            http_method: 'GET',
            api_page_url: 'https://mock-axistech-html.tbsg.test/axistech/embed/dev_ok',
            is_active: true
          }
        });
        assert.strictEqual(c.status, 201);
        moduleId = c.body.module.id;
        const u = await harness.apiRequest('PUT', `/api/admin/iot-modules/${moduleId}`, {
          token: admin.token,
          body: {
            device_name: 'Toggle Active Test',
            http_method: 'GET',
            api_page_url: 'https://mock-axistech-html.tbsg.test/axistech/embed/dev_ok',
            is_active: false
          }
        });
        assert.strictEqual(u.status, 200);
        await harness.clearFarmCache(102);
        const farmRes = await harness.apiRequest('GET', '/api/farms/102/iot-data', { token: farmer.token });
        assert.strictEqual(farmRes.status, 200);
        assert.strictEqual(farmRes.body.status, 'NO_DEVICE_CONNECTED');
      } finally {
        if (moduleId) {
          await harness.apiRequest('DELETE', `/api/admin/iot-modules/${moduleId}`, { token: admin.token });
        }
        await harness.clearFarmSensors(102);
      }
    });
  });

  await runCase('T3-10', 'SecurityHeaders CSP frame-src aligns with User Web iframe embedding', ['m1', 'm4'], async () => {
    const res = await harness.apiRequest('GET', '/user/');
    const csp = res.headers.get('content-security-policy') || '';
    assert.ok(csp.includes('frame-src') && csp.includes('https:'));
    assert.ok(res.text.includes('Cần lắp đặt thiết bị mới có thể sử dụng'));
  });

  await runCase('T3-11', 'Admin UI route contract matches Backend /api/admin/iot-modules endpoints', ['m2', 'm3'], async () => {
    const js = fs.readFileSync(path.join(REPO_ROOT, 'frontend/admin/js/iot-modules.js'), 'utf8');
    assert.ok(js.includes('/admin/iot-modules/customers'));
    assert.ok(js.includes('/admin/iot-modules/test-connection'));
  });

  await runCase('T3-12', 'User Web JS contract matches Backend api_page + normalized_readings + weather retention', ['m2', 'm4'], async () => {
    const js = fs.readFileSync(path.join(REPO_ROOT, 'frontend/user/js/modules/plants-iot-weather.js'), 'utf8');
    assert.ok(js.includes('api_page') && js.includes('render_mode'));
    assert.ok(js.includes('NO_DEVICE_CONNECTED') && js.includes('fetchLiveOpenMeteoForecast'));
  });

  await runCase('T3-13', 'Mobile Dart contract matches Backend api_page + WebView + empty state + weather tab', ['m2', 'm5'], async () => {
    const dart = fs.readFileSync(path.join(REPO_ROOT, 'mobile_app/lib/pages/user/user_farm_detail_page.dart'), 'utf8');
    assert.ok(dart.includes('api_page') && dart.includes('WebViewWidget'));
    assert.ok(dart.includes('NO_DEVICE_CONNECTED') && dart.includes('_buildWeatherTab'));
  });

  await runCase('T3-14', 'Axistech Cloud soilprobe + waterflow multi-module coexistence on single farm', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    const farmer = await harness.loginFarmer10();
    let id1 = null;
    let id2 = null;
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      try {
        const c1 = await harness.apiRequest('POST', '/api/admin/iot-modules', {
          token: admin.token,
          body: {
            customer_id: 10,
            farm_id: 102,
            device_name: 'AxisTech Soil Probe',
            protocol_preset: 'axistech',
            http_method: 'GET',
            api_page_url: 'https://mock-axisstream.tbsg.test/axistech/cloud/soilprobe'
          }
        });
        assert.strictEqual(c1.status, 201);
        id1 = c1.body.module.id;

        await harness.clearFarmCache(102);
        const res1 = await harness.apiRequest('GET', '/api/farms/102/iot-data', { token: farmer.token });
        assert.strictEqual(res1.status, 200);
        assert.strictEqual(res1.body.status, 'CONNECTED');
        assert.ok(res1.body.soil_data, 'Expected soil_data from soilprobe');
        assert.ok(Array.isArray(res1.body.normalized_readings) && res1.body.normalized_readings.length >= 3);

        const c2 = await harness.apiRequest('POST', '/api/admin/iot-modules', {
          token: admin.token,
          body: {
            customer_id: 10,
            farm_id: 102,
            device_name: 'AxisTech Water Flow',
            protocol_preset: 'axistech',
            http_method: 'GET',
            api_page_url: 'https://mock-axisstream.tbsg.test/axistech/cloud/waterflow'
          }
        });
        assert.strictEqual(c2.status, 201);
        id2 = c2.body.module.id;

        await harness.clearFarmCache(102);
        const res2 = await harness.apiRequest('GET', '/api/farms/102/iot-data', { token: farmer.token });
        assert.strictEqual(res2.status, 200);
        assert.strictEqual(res2.body.status, 'CONNECTED');
        assert.ok(res2.body.water_data, 'Expected water_data from waterflow');
        assert.ok(Array.isArray(res2.body.normalized_readings) && res2.body.normalized_readings.length >= 1);

        const testSoil = await harness.apiRequest('POST', `/api/admin/iot-modules/${id1}/test`, { token: admin.token });
        assert.strictEqual(testSoil.status, 200);
        assert.strictEqual(testSoil.body.ok, true);
        assert.ok(testSoil.body.preview_metrics_count >= 3);
      } finally {
        if (id1) {
          await harness.apiRequest('DELETE', `/api/admin/iot-modules/${id1}`, { token: admin.token });
        }
        if (id2) {
          await harness.apiRequest('DELETE', `/api/admin/iot-modules/${id2}`, { token: admin.token });
        }
        await harness.clearFarmSensors(102);
      }
    });
  });

  await runCase('T3-15', 'Axistech 1970 sentinel upstream response does not corrupt connected farm state', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    const farmer = await harness.loginFarmer10();
    let moduleId = null;
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      const c = await harness.apiRequest('POST', '/api/admin/iot-modules', {
        token: admin.token,
        body: {
          customer_id: 10,
          farm_id: 102,
          device_name: 'AxisTech WaterLevel Sentinel',
          protocol_preset: 'axistech',
          http_method: 'GET',
          api_page_url: 'https://mock-axisstream.tbsg.test/axistech/cloud/sentinel1970'
        }
      });
      moduleId = c.body.module.id;
      await harness.clearFarmCache(102);
      const res = await harness.apiRequest('GET', '/api/farms/102/iot-data', { token: farmer.token });
      assert.strictEqual(res.status, 200);
      assert.ok(!res.text.includes('1970-01-01T00:00:00'));
    });
    if (moduleId) {
      await harness.apiRequest('DELETE', `/api/admin/iot-modules/${moduleId}`, { token: admin.token });
      await harness.clearFarmCache(102);
    }
  });

  await runCase('T3-16', 'Cross-tenant farmer20 blocked from farmer10 farm refresh while farmer10 succeeds', ['m1', 'm2'], async () => {
    const f10 = await harness.loginFarmer10();
    const f20 = await harness.loginFarmer20();
    const denied = await harness.apiRequest('POST', '/api/farms/101/iot-data/refresh', { token: f20.token });
    assert.strictEqual(denied.status, 403);
    const ok = await harness.apiRequest('POST', '/api/farms/101/iot-data/refresh', { token: f10.token });
    assert.strictEqual(ok.status, 200);
    assert.strictEqual(ok.body.status, 'NO_DEVICE_CONNECTED');
  });

  return results;
}

module.exports = { runTier3 };
