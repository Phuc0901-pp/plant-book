const assert = require('assert');
const fs = require('fs');
const path = require('path');
const {
  BACKEND_ROOT,
  REPO_ROOT,
  createMockPool,
  checkM1ToM5Readiness,
  makeTestCollector
} = require('./helpers');
const {
  scanSqlMigrations,
  scanZeroComments,
  collectM1ToM6TargetFiles,
  scanGitDiffAddedLines,
  scanFlutterStatic,
  selfTestLexers
} = require('./guardrail-scanners');

function safeRequire(relPath) {
  return require(path.join(BACKEND_ROOT, relPath));
}

async function runTier1(ctx) {
  const { harness, mockServers } = ctx;
  const { results, runCase } = makeTestCollector(ctx.collectorOptions || {});

  const migrationPath = path.join(BACKEND_ROOT, 'db/migrations/021_iot_module_integrations.sql');
  const initDbPath = path.join(BACKEND_ROOT, 'db/init.js');

  await runCase('T1-F1-1', '021 migration exists and starts on line 1 with -- +migrate Up', ['m1'], async () => {
    assert.ok(fs.existsSync(migrationPath), '021_iot_module_integrations.sql missing');
    const scan = scanSqlMigrations(path.join(BACKEND_ROOT, 'db/migrations'), { requireMigration021: true });
    assert.ok(scan.ok, `SQL migration check failed: ${JSON.stringify(scan.violations)}`);
  });

  await runCase('T1-F1-2', '021 migration defines farm_iot_modules table and required columns', ['m1'], async () => {
    const sql = fs.readFileSync(migrationPath, 'utf8');
    for (const col of [
      'farm_iot_modules', 'customer_id', 'farm_id', 'device_name', 'device_type',
      'vendor_name', 'vendor_logo_url', 'protocol_preset', 'http_method',
      'api_page_url', 'telemetry_api_url', 'request_body_encrypted',
      'headers_encrypted', 'poll_interval_sec', 'render_mode', 'iframe_blocked', 'is_active'
    ]) {
      assert.ok(sql.includes(col), `Missing ${col} in 021 migration`);
    }
  });

  await runCase('T1-F1-3', '021 migration adds index and extends farm_iot_sensors', ['m1'], async () => {
    const sql = fs.readFileSync(migrationPath, 'utf8');
    assert.ok(sql.includes('idx_farm_iot_modules_farm_active'), 'Missing idx_farm_iot_modules_farm_active');
    assert.ok(sql.includes('normalized_readings'), 'Missing normalized_readings');
    assert.ok(sql.includes('device_meta'), 'Missing device_meta');
    assert.ok(sql.includes('source_module_id'), 'Missing source_module_id');
  });

  await runCase('T1-F1-4', '021 migration grants least-privilege permissions to plantbook_app safely', ['m1'], async () => {
    const sql = fs.readFileSync(migrationPath, 'utf8');
    assert.ok(sql.includes('plantbook_app'), 'Missing plantbook_app grant');
    assert.ok(/DO\s+\$\$/i.test(sql), 'Missing safe DO $$ role check');
  });

  await runCase('T1-F1-5', 'db/init.js maintains schema parity with farm_iot_modules', ['m1'], async () => {
    const initSql = fs.readFileSync(initDbPath, 'utf8');
    assert.ok(initSql.includes('farm_iot_modules'), 'init.js missing farm_iot_modules');
    assert.ok(initSql.includes('headers_encrypted'), 'init.js missing headers_encrypted');
  });

  await runCase('T1-F2-1', 'encryptModuleHeaders returns enc:gcm:v2 ciphertext without plaintext leak', ['m1'], async () => {
    const cryptoSvc = safeRequire('services/iotModuleCrypto');
    const enc = cryptoSvc.encryptModuleHeaders([{ key: 'X-API-Key', value: 'SecretKey-998877' }], 102);
    assert.ok(typeof enc === 'string' && enc.startsWith('enc:gcm:v2:'), 'Expected enc:gcm:v2 prefix');
    assert.ok(!enc.includes('SecretKey-998877'), 'Ciphertext leaked plaintext');
  });

  await runCase('T1-F2-2', 'decryptModuleHeaders round-trips header array with matching farmId', ['m1'], async () => {
    const cryptoSvc = safeRequire('services/iotModuleCrypto');
    const input = [{ key: 'Authorization', value: 'Bearer my-secret-token-2026' }];
    const enc = cryptoSvc.encryptModuleHeaders(input, 102);
    const dec = cryptoSvc.decryptModuleHeaders(enc, 102);
    const arr = Array.isArray(dec) ? dec : Object.entries(dec).map(([key, value]) => ({ key, value }));
    assert.strictEqual(arr.length, 1);
    assert.strictEqual(arr[0].key, 'Authorization');
    assert.strictEqual(arr[0].value, 'Bearer my-secret-token-2026');
  });

  await runCase('T1-F2-3', 'encryptRequestBody and decryptRequestBody round-trip JSON payload', ['m1'], async () => {
    const cryptoSvc = safeRequire('services/iotModuleCrypto');
    const bodyStr = JSON.stringify({ mac: '868956040789855', secret: 'body-token-abc' });
    const enc = cryptoSvc.encryptRequestBody(bodyStr, 102);
    assert.ok(enc.startsWith('enc:gcm:v2:') && !enc.includes('body-token-abc'));
    const dec = cryptoSvc.decryptRequestBody(enc, 102);
    assert.strictEqual(dec, bodyStr);
  });

  await runCase('T1-F2-4', 'maskHeadersPreview hides plaintext secrets and marks has_value true', ['m1'], async () => {
    const cryptoSvc = safeRequire('services/iotModuleCrypto');
    const masked = cryptoSvc.maskHeadersPreview([{ key: 'token', value: 'super-secret-value-999' }]);
    assert.ok(Array.isArray(masked) && masked.length === 1);
    assert.strictEqual(masked[0].key, 'token');
    assert.strictEqual(masked[0].has_value, true);
    assert.ok(!String(masked[0].value_masked || '').includes('super-secret-value-999'));
  });

  await runCase('T1-F2-5', 'redactSecrets strips secret values from diagnostic logs', ['m1'], async () => {
    const cryptoSvc = safeRequire('services/iotModuleCrypto');
    const out = cryptoSvc.redactSecrets('Upstream error with token=top-secret-42 failed', ['top-secret-42']);
    assert.ok(!out.includes('top-secret-42'), 'Secret was not redacted');
  });

  await runCase('T1-F3-1', 'validateOutboundUrl accepts public HTTPS URL with public IP', ['m1'], async () => {
    const ssrf = safeRequire('services/iotSsrfGuard');
    const res = await ssrf.validateOutboundUrl('https://8.8.8.8/tbsgagtech/v1/modules/devices/dev_1');
    assert.strictEqual(res.valid, true);
  });

  await runCase('T1-F3-2', 'isBlockedIp permits public IPv4 addresses', ['m1'], async () => {
    const ssrf = safeRequire('services/iotSsrfGuard');
    assert.strictEqual(ssrf.isBlockedIp('8.8.8.8'), false);
    assert.strictEqual(ssrf.isBlockedIp('1.1.1.1'), false);
  });

  await runCase('T1-F3-3', 'isBlockedIp permits public IPv6 addresses', ['m1'], async () => {
    const ssrf = safeRequire('services/iotSsrfGuard');
    assert.strictEqual(ssrf.isBlockedIp('2001:4860:4860::8888'), false);
  });

  await runCase('T1-F3-4', 'validateOutboundUrl returns parsedUrl and resolvedAddresses', ['m1'], async () => {
    const ssrf = safeRequire('services/iotSsrfGuard');
    const res = await ssrf.validateOutboundUrl('https://1.1.1.1/api/v1/telemetry');
    assert.ok(res.parsedUrl && res.parsedUrl.hostname === '1.1.1.1');
    assert.ok(Array.isArray(res.resolvedAddresses) && res.resolvedAddresses.some((r) => r === '1.1.1.1' || (r && r.address === '1.1.1.1')));
  });

  await runCase('T1-F3-5', 'safeFetch retrieves HTML via mock transport and direct executeSingleHop', ['m1'], async () => {
    const ssrf = safeRequire('services/iotSsrfGuard');
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      const resp = await ssrf.safeFetch('https://mock-axistech-html.tbsg.test/axistech/embed/dev_ok', { method: 'GET' });
      assert.strictEqual(resp.status, 200);
      assert.ok(resp.bodyText.includes('AxisTech Live Page'));
    });
    const directResp = await ssrf.safeFetch(`${mockServers.baseUrls.axistechHtml}/axistech/embed/dev_ok`, {
      method: 'GET',
      allowHttp: true,
      allowPrivateInTests: true
    });
    assert.strictEqual(directResp.status, 200);
    assert.ok(directResp.bodyText.includes('AxisTech Live Page'));
  });

  await runCase('T1-F4-1', 'Security headers include explicit CSP frame-src self https:', ['m1'], async () => {
    const res = await harness.apiRequest('GET', '/api/health');
    assert.strictEqual(res.status, 200);
    const csp = res.headers.get('content-security-policy') || '';
    assert.ok(csp.includes('frame-src'), `Missing frame-src in CSP: ${csp}`);
    assert.ok(csp.includes('https:'), `frame-src missing https: in CSP: ${csp}`);
  });

  await runCase('T1-F4-2', 'Security headers preserve frame-ancestors self and X-Frame-Options SAMEORIGIN', ['m1'], async () => {
    const res = await harness.apiRequest('GET', '/api/health');
    const csp = res.headers.get('content-security-policy') || '';
    assert.ok(csp.includes("frame-ancestors 'self'"));
    assert.strictEqual(res.headers.get('x-frame-options'), 'SAMEORIGIN');
  });

  await runCase('T1-F4-3', 'Security headers enforce nosniff and Referrer-Policy', ['m1'], async () => {
    const res = await harness.apiRequest('GET', '/api/health');
    assert.strictEqual(res.headers.get('x-content-type-options'), 'nosniff');
    assert.ok(res.headers.get('referrer-policy'));
  });

  await runCase('T1-F4-4', '.env.nas.example documents IoT Pull and SSRF environment settings', ['m1'], async () => {
    const envExample = fs.readFileSync(path.join(REPO_ROOT, '.env.nas.example'), 'utf8');
    assert.ok(envExample.includes('IOT_PULL_INTERVAL_SEC') || envExample.includes('IOT_ALLOW_HTTP'));
  });

  await runCase('T1-F4-5', 'docker-compose.nas.yml passes IoT Pull / SSRF env vars to backend', ['m1'], async () => {
    const compose = fs.readFileSync(path.join(REPO_ROOT, 'docker-compose.nas.yml'), 'utf8');
    assert.ok(compose.includes('IOT_PULL_INTERVAL_SEC') || compose.includes('IOT_ALLOW_HTTP'));
  });

  await runCase('T1-F5-1', 'Normalizes Axistech Cloud weather payload over HTTP into air_data', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    const farmer = await harness.loginFarmer10();
    let createdId = null;
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      try {
        const c = await harness.apiRequest('POST', '/api/admin/iot-modules', {
          token: admin.token,
          body: {
            customer_id: 10,
            farm_id: 102,
            device_name: 'T1 AxisTech Weather',
            protocol_preset: 'axistech',
            http_method: 'GET',
            api_page_url: 'https://mock-axisstream.tbsg.test/axistech/cloud/weather'
          }
        });
        assert.strictEqual(c.status, 201, `Create failed: ${c.text}`);
        createdId = c.body.module.id;
        await harness.clearFarmCache(102);
        const res = await harness.apiRequest('GET', '/api/farms/102/iot-data', { token: farmer.token });
        assert.strictEqual(res.status, 200);
        const air = res.body.air_data;
        assert.ok(air, 'Expected air_data');
        const tempVal = Number(air.temp ?? air.temperature);
        assert.ok(Math.abs(tempVal - 29.8) < 0.01, `Unexpected air temp: ${tempVal}`);
        assert.ok(Math.abs(Number(air.humidity) - 71.5) < 0.01, `Unexpected humidity: ${air.humidity}`);
      } finally {
        if (createdId) {
          await harness.apiRequest('DELETE', `/api/admin/iot-modules/${createdId}`, { token: admin.token });
          await harness.clearFarmCache(102);
        }
      }
    });
  });

  await runCase('T1-F5-2', 'Normalizes 16-point cardinal wind direction NNE over HTTP', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    const farmer = await harness.loginFarmer10();
    let createdId = null;
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      try {
        const c = await harness.apiRequest('POST', '/api/admin/iot-modules', {
          token: admin.token,
          body: {
            customer_id: 10,
            farm_id: 102,
            device_name: 'T1 AxisTech Wind',
            protocol_preset: 'axistech',
            http_method: 'GET',
            api_page_url: 'https://mock-axisstream.tbsg.test/axistech/cloud/weather'
          }
        });
        assert.strictEqual(c.status, 201);
        createdId = c.body.module.id;
        await harness.clearFarmCache(102);
        const res = await harness.apiRequest('GET', '/api/farms/102/iot-data', { token: farmer.token });
        assert.strictEqual(res.status, 200);
        const out = res.body;
        const windReading = (out.normalized_readings || []).find((r) => String(r.metric_key).includes('wind_dir'));
        const deg = windReading ? Number(windReading.value) : Number(out.air_data && (out.air_data.wind_dir_deg ?? out.air_data.wind_direction_deg));
        const dirText = String(out.air_data && (out.air_data.wind_dir ?? out.air_data.wind_direction ?? ''));
        assert.ok(Math.abs(deg - 22.5) < 0.1 || dirText.includes('NNE'));
      } finally {
        if (createdId) {
          await harness.apiRequest('DELETE', `/api/admin/iot-modules/${createdId}`, { token: admin.token });
          await harness.clearFarmCache(102);
        }
      }
    });
  });

  await runCase('T1-F5-3', 'Normalizes Axistech soilprobe multi-depth keys 1, 2, 3 over HTTP', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    const farmer = await harness.loginFarmer10();
    let createdId = null;
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      try {
        const c = await harness.apiRequest('POST', '/api/admin/iot-modules', {
          token: admin.token,
          body: {
            customer_id: 10,
            farm_id: 102,
            device_name: 'T1 AxisTech Soilprobe',
            protocol_preset: 'axistech',
            http_method: 'GET',
            api_page_url: 'https://mock-axisstream.tbsg.test/axistech/cloud/soilprobe'
          }
        });
        assert.strictEqual(c.status, 201);
        createdId = c.body.module.id;
        await harness.clearFarmCache(102);
        const res = await harness.apiRequest('GET', '/api/farms/102/iot-data', { token: farmer.token });
        assert.strictEqual(res.status, 200);
        assert.ok(res.body.soil_data, 'Expected soil_data');
        assert.ok(Array.isArray(res.body.normalized_readings) && res.body.normalized_readings.length >= 3);
      } finally {
        if (createdId) {
          await harness.apiRequest('DELETE', `/api/admin/iot-modules/${createdId}`, { token: admin.token });
          await harness.clearFarmCache(102);
        }
      }
    });
  });

  await runCase('T1-F5-4', 'Normalizes Axistech waterflow and waterlevel payloads into water_data over HTTP', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    const farmer = await harness.loginFarmer10();
    let createdId = null;
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      try {
        const c = await harness.apiRequest('POST', '/api/admin/iot-modules', {
          token: admin.token,
          body: {
            customer_id: 10,
            farm_id: 102,
            device_name: 'T1 AxisTech Waterflow',
            protocol_preset: 'axistech',
            http_method: 'GET',
            api_page_url: 'https://mock-axisstream.tbsg.test/axistech/cloud/waterflow'
          }
        });
        assert.strictEqual(c.status, 201);
        createdId = c.body.module.id;
        await harness.clearFarmCache(102);
        const res = await harness.apiRequest('GET', '/api/farms/102/iot-data', { token: farmer.token });
        assert.strictEqual(res.status, 200);
        assert.ok(res.body.water_data, 'Expected water_data');
        assert.ok(Array.isArray(res.body.normalized_readings) && res.body.normalized_readings.length >= 1);

        const wlRes = await harness.apiRequest('POST', '/api/admin/iot-modules/test-connection', {
          token: admin.token,
          body: {
            http_method: 'GET',
            api_page_url: 'https://mock-axisstream.tbsg.test/axistech/cloud/waterlevel',
            protocol_preset: 'axistech'
          }
        });
        assert.strictEqual(wlRes.status, 200);
        assert.strictEqual(wlRes.body.ok, true);
        assert.ok(wlRes.body.preview_metrics_count >= 3, 'Expected waterlevel readings');
      } finally {
        if (createdId) {
          await harness.apiRequest('DELETE', `/api/admin/iot-modules/${createdId}`, { token: admin.token });
          await harness.clearFarmCache(102);
        }
      }
    });
  });

  await runCase('T1-F5-5', 'Normalizes tbsgagtech portable device and forecast JSON schemas over HTTP', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    const farmer = await harness.loginFarmer10();
    let createdId = null;
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      try {
        const c = await harness.apiRequest('POST', '/api/admin/iot-modules', {
          token: admin.token,
          body: {
            customer_id: 10,
            farm_id: 102,
            device_name: 'T1 TBSG Portable JSON',
            protocol_preset: 'tbsgagtech',
            http_method: 'GET',
            api_page_url: 'https://mock-tbsgagtech.tbsg.test/api/tbsgagtech/v1/modules/devices/dev_sample123'
          }
        });
        assert.strictEqual(c.status, 201);
        createdId = c.body.module.id;
        await harness.clearFarmCache(102);
        const res = await harness.apiRequest('GET', '/api/farms/102/iot-data', { token: farmer.token });
        assert.strictEqual(res.status, 200);
        assert.ok(res.body.device_meta && res.body.device_meta.power_status === 'ON');
        assert.strictEqual(Number(res.body.device_meta.battery_level), 95);
        assert.ok(res.body.air_data && Math.abs(Number(res.body.air_data.temp ?? res.body.air_data.temperature) - 29.8) < 0.01);

        const fcTest = await harness.apiRequest('POST', '/api/admin/iot-modules/test-connection', {
          token: admin.token,
          body: {
            http_method: 'GET',
            api_page_url: 'https://mock-tbsgagtech.tbsg.test/tbsgagtech/v1/modules/forecast/fcp_sample123',
            protocol_preset: 'tbsgagtech'
          }
        });
        assert.strictEqual(fcTest.status, 200);
        assert.strictEqual(fcTest.body.ok, true);
        assert.strictEqual(fcTest.body.render_mode, 'TELEMETRY_FALLBACK');
        assert.ok(fcTest.body.preview_metrics_count >= 1);
      } finally {
        if (createdId) {
          await harness.apiRequest('DELETE', `/api/admin/iot-modules/${createdId}`, { token: admin.token });
          await harness.clearFarmCache(102);
        }
      }
    });
  });

  await runCase('T1-F6-1', 'Normalizes Xiaoma end_data/one and interval_one_mean over HTTP', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    const farmer = await harness.loginFarmer10();
    let createdId = null;
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      try {
        const c = await harness.apiRequest('POST', '/api/admin/iot-modules', {
          token: admin.token,
          body: {
            customer_id: 10,
            farm_id: 102,
            device_name: 'T1 Xiaoma Station',
            protocol_preset: 'xiaoma',
            http_method: 'POST',
            api_page_url: 'https://mock-xiaoma.tbsg.test/v6/device_chunk/end_data/one',
            headers: [{ key: 'token', value: 'xm-valid-token-2026' }],
            request_body: JSON.stringify({ mac: '868956040789855' })
          }
        });
        assert.strictEqual(c.status, 201);
        createdId = c.body.module.id;
        await harness.clearFarmCache(102);
        const res = await harness.apiRequest('GET', '/api/farms/102/iot-data', { token: farmer.token });
        assert.strictEqual(res.status, 200);
        assert.ok(res.body.air_data && Math.abs(Number(res.body.air_data.temp ?? res.body.air_data.temperature) - 29.4) < 0.01);
        assert.ok(res.body.soil_data);

        const meanRes = await harness.apiRequest('POST', '/api/admin/iot-modules/test-connection', {
          token: admin.token,
          body: {
            http_method: 'POST',
            api_page_url: 'https://mock-xiaoma.tbsg.test/v6/device_chunk/interval_one_mean',
            headers: [{ key: 'token', value: 'xm-valid-token-2026' }],
            request_body: JSON.stringify({ mac: '868956040789855' }),
            protocol_preset: 'xiaoma'
          }
        });
        assert.strictEqual(meanRes.status, 200);
        assert.strictEqual(meanRes.body.ok, true);
        assert.ok(meanRes.body.preview_metrics_count >= 2);
      } finally {
        if (createdId) {
          await harness.apiRequest('DELETE', `/api/admin/iot-modules/${createdId}`, { token: admin.token });
          await harness.clearFarmCache(102);
        }
      }
    });
  });

  await runCase('T1-F6-2', 'Trims leading whitespace from Xiaoma MAC address over HTTP', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      const res = await harness.apiRequest('POST', '/api/admin/iot-modules/test-connection', {
        token: admin.token,
        body: {
          http_method: 'POST',
          api_page_url: 'https://mock-xiaoma.tbsg.test/v6/device_chunk/end_data/one',
          headers: [{ key: 'token', value: 'xm-valid-token-2026' }],
          request_body: JSON.stringify({ mac: '868956040789855' }),
          protocol_preset: 'xiaoma'
        }
      });
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.ok, true);
      assert.ok(!res.text.includes('" 868956040789855"'), 'Untrimmed MAC found');
    });
  });

  await runCase('T1-F6-3', 'Converts naive Asia/Shanghai timestamp to UTC (-8h) over HTTP', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      const res = await harness.apiRequest('POST', '/api/admin/iot-modules/test-connection', {
        token: admin.token,
        body: {
          http_method: 'POST',
          api_page_url: 'https://mock-xiaoma.tbsg.test/v6/device_chunk/end_data/one',
          headers: [{ key: 'token', value: 'xm-valid-token-2026' }],
          request_body: JSON.stringify({ mac: '868956040789855' }),
          protocol_preset: 'xiaoma'
        }
      });
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.ok, true);
      const readings = res.body.preview_readings || [];
      assert.ok(readings.some((r) => r.recorded_at_utc && new Date(r.recorded_at_utc).toISOString() === '2026-11-26T08:09:16.000Z'));
    });
  });

  await runCase('T1-F6-4', 'Maps Xiaoma multi-depth soil addresses 1, 2, 3 cleanly over HTTP', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      const res = await harness.apiRequest('POST', '/api/admin/iot-modules/test-connection', {
        token: admin.token,
        body: {
          http_method: 'POST',
          api_page_url: 'https://mock-xiaoma.tbsg.test/v6/device_chunk/end_data/one',
          headers: [{ key: 'token', value: 'xm-valid-token-2026' }],
          request_body: JSON.stringify({ mac: '868956040789855' }),
          protocol_preset: 'xiaoma'
        }
      });
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.ok, true);
      const depths = new Set((res.body.preview_readings || []).map((r) => Number(r.depth_level || r.depth_cm)).filter((d) => d > 0));
      assert.ok(depths.size >= 3, 'Expected 3 distinct soil depths');
    });
  });

  await runCase('T1-F6-5', 'Normalizes Xiaoma special_device/all and nested device_data insect_kill_all over HTTP', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      const res = await harness.apiRequest('POST', '/api/admin/iot-modules/test-connection', {
        token: admin.token,
        body: {
          http_method: 'POST',
          api_page_url: 'https://mock-xiaoma.tbsg.test/v6/special_device/all',
          headers: [{ key: 'token', value: 'xm-valid-token-2026' }],
          request_body: JSON.stringify({}),
          protocol_preset: 'xiaoma'
        }
      });
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.ok, true);
      assert.ok(res.body.preview_metrics_count >= 1);
      assert.ok(Array.isArray(res.body.preview_readings) && res.body.preview_readings.length >= 1);

      const nestedRes = await harness.apiRequest('POST', '/api/admin/iot-modules/test-connection', {
        token: admin.token,
        body: {
          http_method: 'POST',
          api_page_url: 'https://mock-xiaoma.tbsg.test/v6/special_device/insect_kill_all',
          headers: [{ key: 'token', value: 'xm-valid-token-2026' }],
          request_body: JSON.stringify({}),
          protocol_preset: 'xiaoma'
        }
      });
      assert.strictEqual(nestedRes.status, 200);
      assert.strictEqual(nestedRes.body.ok, true);
      assert.ok(nestedRes.body.preview_metrics_count >= 5);
      assert.ok(nestedRes.body.preview_readings.some((r) => r.metric_key === 'kill_bugs' && Number(r.value) === 69));
    });
  });

  await runCase('T1-F7-1', 'Pull GET embeddable HTML returns render_mode IFRAME via test-connection', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      const res = await harness.apiRequest('POST', '/api/admin/iot-modules/test-connection', {
        token: admin.token,
        body: {
          http_method: 'GET',
          api_page_url: 'https://mock-axistech-html.tbsg.test/axistech/embed/dev_ok',
          protocol_preset: 'axistech'
        }
      });
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.ok, true);
      assert.strictEqual(res.body.render_mode, 'IFRAME');
      assert.strictEqual(res.body.iframe_blocked, false);
    });
  });

  await runCase('T1-F7-2', 'Pull POST embeddable HTML returns render_mode IFRAME via test-connection', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      const res = await harness.apiRequest('POST', '/api/admin/iot-modules/test-connection', {
        token: admin.token,
        body: {
          http_method: 'POST',
          api_page_url: 'https://mock-axistech-html.tbsg.test/axistech/embed/post_ok',
          request_body: JSON.stringify({ device: 'dev_ok' }),
          protocol_preset: 'custom'
        }
      });
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.ok, true);
      assert.strictEqual(res.body.render_mode, 'IFRAME');
    });
  });

  await runCase('T1-F7-3', 'Pull tbsgagtech X-Frame-Options DENY triggers companion JSON probe and TELEMETRY_FALLBACK', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      const res = await harness.apiRequest('POST', '/api/admin/iot-modules/test-connection', {
        token: admin.token,
        body: {
          http_method: 'GET',
          api_page_url: 'https://mock-tbsgagtech.tbsg.test/tbsgagtech/v1/modules/devices/dev_sample123',
          protocol_preset: 'axistech'
        }
      });
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.ok, true);
      assert.strictEqual(res.body.iframe_blocked, true);
      assert.strictEqual(res.body.render_mode, 'TELEMETRY_FALLBACK');
      assert.ok(res.body.preview_metrics_count >= 1);
    });
  });

  await runCase('T1-F7-4', 'Pull direct JSON endpoint classifies TELEMETRY_JSON via test-connection', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      const res = await harness.apiRequest('POST', '/api/admin/iot-modules/test-connection', {
        token: admin.token,
        body: {
          http_method: 'GET',
          api_page_url: 'https://mock-axisstream.tbsg.test/axistech/cloud/weather',
          protocol_preset: 'axistech'
        }
      });
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.ok, true);
      assert.strictEqual(res.body.render_mode, 'TELEMETRY_JSON');
      assert.ok(res.body.preview_metrics_count >= 1);
    });
  });

  await runCase('T1-F7-5', 'Pull forwards configured custom HTTP headers outbound via test-connection', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    mockServers.clearCapturedRequests();
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      const res = await harness.apiRequest('POST', '/api/admin/iot-modules/test-connection', {
        token: admin.token,
        body: {
          http_method: 'POST',
          api_page_url: 'https://mock-axisstream.tbsg.test/axistech/cloud/batch',
          headers: [{ key: 'X-API-Key', value: 'axis-secret-2026' }],
          request_body: JSON.stringify({ items: ['weather'] }),
          protocol_preset: 'axistech'
        }
      });
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.ok, true);
      assert.ok(!res.text.includes('axis-secret-2026'));
      const reqs = mockServers.getCapturedRequests('axistechCloud');
      assert.ok(reqs.some((r) => r.headers['x-api-key'] === 'axis-secret-2026'));
    });
  });

  await runCase('T1-F8-1', 'GET /api/admin/iot-modules/customers lists customers and farms', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    const res = await harness.apiRequest('GET', '/api/admin/iot-modules/customers', { token: admin.token });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.ok(Array.isArray(res.body.customers) && res.body.customers.length >= 1);
    const farmer10 = res.body.customers.find((c) => Number(c.id) === 10);
    assert.ok(farmer10 && Array.isArray(farmer10.farms) && farmer10.farms.some((f) => Number(f.id) === 102));
  });

  await runCase('T1-F8-2', 'POST /api/admin/iot-modules creates module and masks secrets', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    let createdId = null;
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      const res = await harness.apiRequest('POST', '/api/admin/iot-modules', {
        token: admin.token,
        body: {
          customer_id: 10,
          farm_id: 102,
          device_name: 'T1 AxisTech Embed',
          device_type: 'weather_station',
          vendor_name: 'AxisTech',
          vendor_logo_url: 'https://mock-axistech-html.tbsg.test/logo.png',
          protocol_preset: 'axistech',
          http_method: 'GET',
          api_page_url: 'https://mock-axistech-html.tbsg.test/axistech/embed/dev_ok',
          headers: [{ key: 'X-Custom-Secret', value: 'raw-secret-111' }],
          poll_interval_sec: 300
        }
      });
      assert.strictEqual(res.status, 201, `Create failed: ${res.text}`);
      assert.ok(res.body.module && res.body.module.id);
      createdId = res.body.module.id;
      assert.ok(!res.text.includes('raw-secret-111'), 'Plaintext secret leaked in response');
      assert.strictEqual(res.body.module.headers_encrypted, undefined);
    });
    if (createdId) {
      await harness.apiRequest('DELETE', `/api/admin/iot-modules/${createdId}`, { token: admin.token });
    }
  });

  await runCase('T1-F8-3', 'GET /api/admin/iot-modules lists modules with masked previews', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    let createdId = null;
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      const createRes = await harness.apiRequest('POST', '/api/admin/iot-modules', {
        token: admin.token,
        body: {
          customer_id: 10,
          farm_id: 102,
          device_name: 'T1 List Check',
          http_method: 'GET',
          api_page_url: 'https://mock-axistech-html.tbsg.test/axistech/embed/dev_ok',
          headers: [{ key: 'Authorization', value: 'Bearer list-secret-222' }]
        }
      });
      assert.strictEqual(createRes.status, 201);
      createdId = createRes.body.module.id;
      const listRes = await harness.apiRequest('GET', '/api/admin/iot-modules', { token: admin.token });
      assert.strictEqual(listRes.status, 200);
      assert.ok(!listRes.text.includes('list-secret-222'));
      const found = listRes.body.modules.find((m) => Number(m.id) === Number(createdId));
      assert.ok(found && Array.isArray(found.headers_masked));
    });
    if (createdId) {
      await harness.apiRequest('DELETE', `/api/admin/iot-modules/${createdId}`, { token: admin.token });
    }
  });

  await runCase('T1-F8-4', 'PUT /api/admin/iot-modules/:id updates module metadata', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    let createdId = null;
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      const c = await harness.apiRequest('POST', '/api/admin/iot-modules', {
        token: admin.token,
        body: {
          customer_id: 10,
          farm_id: 102,
          device_name: 'Initial Device Name',
          http_method: 'GET',
          api_page_url: 'https://mock-axistech-html.tbsg.test/axistech/embed/dev_ok'
        }
      });
      createdId = c.body.module.id;
      const u = await harness.apiRequest('PUT', `/api/admin/iot-modules/${createdId}`, {
        token: admin.token,
        body: {
          device_name: 'Updated Device Name',
          vendor_name: 'TBSG AxisTech',
          http_method: 'GET',
          api_page_url: 'https://mock-axistech-html.tbsg.test/axistech/embed/dev_ok'
        }
      });
      assert.strictEqual(u.status, 200);
      assert.strictEqual(u.body.module.device_name, 'Updated Device Name');
    });
    if (createdId) {
      await harness.apiRequest('DELETE', `/api/admin/iot-modules/${createdId}`, { token: admin.token });
    }
  });

  await runCase('T1-F8-5', 'POST /api/admin/iot-modules/test-connection returns diagnostics without secrets', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      const res = await harness.apiRequest('POST', '/api/admin/iot-modules/test-connection', {
        token: admin.token,
        body: {
          http_method: 'GET',
          api_page_url: 'https://mock-tbsgagtech.tbsg.test/tbsgagtech/v1/modules/devices/dev_sample123',
          headers: [{ key: 'X-Auth-Token', value: 'diag-secret-333' }],
          protocol_preset: 'axistech'
        }
      });
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.ok, true);
      assert.strictEqual(res.body.render_mode, 'TELEMETRY_FALLBACK');
      assert.ok(!res.text.includes('diag-secret-333'));
    });
  });

  await runCase('T1-F9-1', 'GET /api/farms/101/iot-data preserves NO_DEVICE_CONNECTED', ['m1', 'm2'], async () => {
    const farmer = await harness.loginFarmer10();
    await harness.clearFarmCache(101);
    const res = await harness.apiRequest('GET', '/api/farms/101/iot-data', { token: farmer.token });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.status, 'NO_DEVICE_CONNECTED');
    assert.strictEqual(res.body.device_connected, false);
    assert.strictEqual(res.body.air_data, null);
  });

  await runCase('T1-F9-2', 'GET /api/farms/102/iot-data pulls active attached module', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    const farmer = await harness.loginFarmer10();
    let createdId = null;
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      const c = await harness.apiRequest('POST', '/api/admin/iot-modules', {
        token: admin.token,
        body: {
          customer_id: 10,
          farm_id: 102,
          device_name: 'Farm 102 Cloud Weather',
          protocol_preset: 'axistech',
          http_method: 'GET',
          api_page_url: 'https://mock-axisstream.tbsg.test/axistech/cloud/weather'
        }
      });
      createdId = c.body.module.id;
      await harness.clearFarmCache(102);
      const res = await harness.apiRequest('GET', '/api/farms/102/iot-data', { token: farmer.token });
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.status, 'CONNECTED');
      assert.strictEqual(res.body.device_connected, true);
      assert.ok(res.body.api_page && res.body.api_page.attached === true);
      assert.ok(res.body.air_data && Number(res.body.air_data.temp ?? res.body.air_data.temperature) > 0);
    });
    if (createdId) {
      await harness.apiRequest('DELETE', `/api/admin/iot-modules/${createdId}`, { token: admin.token });
      await harness.clearFarmCache(102);
    }
  });

  await runCase('T1-F9-3', 'POST /api/farms/102/iot-data/refresh forces fresh upstream pull', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    const farmer = await harness.loginFarmer10();
    let createdId = null;
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      const c = await harness.apiRequest('POST', '/api/admin/iot-modules', {
        token: admin.token,
        body: {
          customer_id: 10,
          farm_id: 102,
          device_name: 'Farm 102 Refresh Embed',
          http_method: 'GET',
          api_page_url: 'https://mock-axistech-html.tbsg.test/axistech/embed/dev_ok'
        }
      });
      createdId = c.body.module.id;
      const res = await harness.apiRequest('POST', '/api/farms/102/iot-data/refresh', { token: farmer.token });
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.status, 'CONNECTED');
      assert.strictEqual(res.body.api_page.render_mode, 'IFRAME');
    });
    if (createdId) {
      await harness.apiRequest('DELETE', `/api/admin/iot-modules/${createdId}`, { token: admin.token });
      await harness.clearFarmCache(102);
    }
  });

  await runCase('T1-F9-4', 'POST /api/devices/telemetry-ingest accepts valid X-Device-Token with 201', ['m1', 'm2'], async () => {
    try {
      const res = await harness.apiRequest('POST', '/api/devices/telemetry-ingest', {
        deviceToken: 'tok_real_sensor_123456',
        body: {
          device_id: 1,
          farm_id: 102,
          battery_level: 88,
          metrics: [{ metric_key: 'air_temp', metric_value: 29.1, unit: '°C' }]
        }
      });
      assert.strictEqual(res.status, 201);
      assert.strictEqual(res.body.status, 'CONNECTED');
    } finally {
      await harness.clearFarmSensors(102);
    }
  });

  await runCase('T1-F9-5', 'POST /api/devices/telemetry-ingest accepts Bearer JWT with 201', ['m1', 'm2'], async () => {
    const farmer = await harness.loginFarmer10();
    try {
      const res = await harness.apiRequest('POST', '/api/devices/telemetry-ingest', {
        token: farmer.token,
        body: {
          farm_id: 102,
          metrics: [{ metric_key: 'soil_moisture', metric_value: 61.5, unit: '%' }]
        }
      });
      assert.strictEqual(res.status, 201);
      assert.strictEqual(res.body.status, 'CONNECTED');
    } finally {
      await harness.clearFarmSensors(102);
    }
  });

  const adminSidebarPath = path.join(REPO_ROOT, 'frontend/admin/src/layout/sidebar.html');
  const adminViewPath = path.join(REPO_ROOT, 'frontend/admin/src/views/iot-modules.html');
  const adminJsPath = path.join(REPO_ROOT, 'frontend/admin/js/iot-modules.js');
  const adminAppJsPath = path.join(REPO_ROOT, 'frontend/admin/js/app.js');
  const adminIndexPath = path.join(REPO_ROOT, 'frontend/admin/index.html');
  const adminIotFragmentPath = path.join(REPO_ROOT, 'frontend/admin/fragments/views/iot-modules.html');

  await runCase('T1-F10-1', 'Admin sidebar includes Tich hop Module navigation', ['m3'], async () => {
    const sb = fs.readFileSync(adminSidebarPath, 'utf8');
    assert.ok(sb.includes('Tích hợp Module'));
  });

  await runCase('T1-F10-2', 'Admin view and compiled HTML include exact Tich hop Module header', ['m3'], async () => {
    assert.ok(fs.existsSync(adminViewPath), 'iot-modules.html missing');
    const view = fs.readFileSync(adminViewPath, 'utf8');
    const built = fs.readFileSync(adminIndexPath, 'utf8') + (fs.existsSync(adminIotFragmentPath) ? '\n' + fs.readFileSync(adminIotFragmentPath, 'utf8') : '');
    assert.ok(view.includes('Tích hợp Module thiết bị IoT cho khách hàng'));
    assert.ok(built.includes('Tích hợp Module thiết bị IoT cho khách hàng'));
  });

  await runCase('T1-F10-3', 'Admin 5-part workflow elements including vendor/logo and dynamic headers exist in view', ['m3'], async () => {
    const view = fs.readFileSync(adminViewPath, 'utf8');
    for (const part of ['Khách hàng', 'Trang trại', 'Tên thiết bị', 'API Page', 'Kiểm tra kết nối API']) {
      assert.ok(view.includes(part), `Missing ${part} in Admin IoT view`);
    }
    assert.ok(view.includes('vendor_name') || /hãng/i.test(view), 'Missing Part 3 vendor field in Admin IoT view');
    assert.ok(view.includes('vendor_logo_url') || /logo/i.test(view), 'Missing Part 3 logo field in Admin IoT view');
    assert.ok(/header/i.test(view) && (/thêm/i.test(view) || /add/i.test(view)), 'Missing Part 4 dynamic HTTP header add control in Admin IoT view');
  });

  await runCase('T1-F10-4', 'Admin JS wires dynamic HTTP header add/remove, CRUD, and connection test', ['m3'], async () => {
    assert.ok(fs.existsSync(adminJsPath), 'admin/js/iot-modules.js missing');
    const js = fs.readFileSync(adminJsPath, 'utf8');
    const appJs = fs.readFileSync(adminAppJsPath, 'utf8');
    assert.ok(js.includes('/admin/iot-modules'));
    assert.ok(js.includes('test-connection'));
    assert.ok(js.includes('headers') && (js.includes('appendChild') || js.includes('insertAdjacentHTML') || js.includes('addHeader')), 'Missing dynamic header add logic');
    assert.ok(js.includes('remove') || js.includes('splice'), 'Missing dynamic header remove logic');
    assert.ok(appJs.includes('iot-modules'));
  });

  await runCase('T1-F10-5', 'GET /admin/ serves compiled Admin HTML with Tich hop Module', ['m3'], async () => {
    const res = await harness.apiRequest('GET', '/admin/');
    assert.strictEqual(res.status, 200);
    const fragRes = await harness.apiRequest('GET', '/admin/fragments/views/iot-modules.html');
    assert.strictEqual(fragRes.status, 200);
    assert.ok(res.text.includes('Tích hợp Module'));
    assert.ok(fragRes.text.includes('Tích hợp Module thiết bị IoT cho khách hàng'));
  });

  const userPlantsHtmlPath = path.join(REPO_ROOT, 'frontend/user/src/views/plants.html');
  const userIotJsPath = path.join(REPO_ROOT, 'frontend/user/js/modules/plants-iot-weather.js');
  const userSwPath = path.join(REPO_ROOT, 'frontend/user/sw.js');
  const userIndexPath = path.join(REPO_ROOT, 'frontend/user/index.html');

  await runCase('T1-F11-1', 'User Web plants.html and index.html contain iframe container for Page trong Page', ['m4'], async () => {
    const html = fs.readFileSync(userPlantsHtmlPath, 'utf8');
    const built = fs.readFileSync(userIndexPath, 'utf8');
    assert.ok(html.includes('<iframe') || html.includes('iot-api-page-frame'));
    assert.ok(built.includes('<iframe') || built.includes('iot-api-page-frame'));
  });

  await runCase('T1-F11-2', 'User Web JS handles IFRAME render_mode with sandboxed iframe', ['m4'], async () => {
    const js = fs.readFileSync(userIotJsPath, 'utf8');
    assert.ok(js.includes('IFRAME'));
    assert.ok(js.includes('api_page'));
  });

  await runCase('T1-F11-3', 'User Web JS handles TELEMETRY_FALLBACK and TELEMETRY_JSON modes', ['m4'], async () => {
    const js = fs.readFileSync(userIotJsPath, 'utf8');
    assert.ok(js.includes('TELEMETRY_FALLBACK') || js.includes('TELEMETRY_JSON'));
    assert.ok(js.includes('normalized_readings'));
  });

  await runCase('T1-F11-4', 'User Web JS omits hardcoded DEMO sensor defaults', ['m4'], async () => {
    const js = fs.readFileSync(userIotJsPath, 'utf8');
    assert.ok(!js.includes("'Đông Nam'"), 'Old mock wind direction still present');
    assert.ok(!js.includes('650 W/m²'), 'Old mock solar still present');
  });

  await runCase('T1-F11-5', 'User Web sw.js precaches plants-iot-weather.js and supplies.js without /user/views/', ['m4'], async () => {
    const sw = fs.readFileSync(userSwPath, 'utf8');
    assert.ok(sw.includes('/user/js/modules/plants-iot-weather.js'));
    assert.ok(sw.includes('/user/js/supplies.js'));
    assert.ok(!sw.includes('/user/views/'));
  });

  await runCase('T1-F12-1', 'User Web displays empty-state message Can lap dat thiet bi moi co the su dung', ['m4'], async () => {
    const html = fs.readFileSync(userPlantsHtmlPath, 'utf8');
    const built = fs.readFileSync(userIndexPath, 'utf8');
    assert.ok(html.includes('Cần lắp đặt thiết bị mới có thể sử dụng'));
    assert.ok(built.includes('Cần lắp đặt thiết bị mới có thể sử dụng'));
  });

  await runCase('T1-F12-2', 'User Web displays Lien he ky thuat lap dat and hotline (028) 3620 9393', ['m4'], async () => {
    const html = fs.readFileSync(userPlantsHtmlPath, 'utf8');
    const built = fs.readFileSync(userIndexPath, 'utf8');
    assert.ok(html.includes('Liên hệ kỹ thuật lắp đặt'));
    assert.ok(html.includes('(028) 3620 9393'));
    assert.ok(built.includes('(028) 3620 9393'));
  });

  await runCase('T1-F12-3', 'User Web removes DEMO badge from IoT tab', ['m4'], async () => {
    const html = fs.readFileSync(userPlantsHtmlPath, 'utf8');
    assert.ok(!html.includes('Tính năng Demo IoT'));
    assert.ok(!/>DEMO</.test(html));
  });

  await runCase('T1-F12-4', 'User Web JS explicitly branches on NO_DEVICE_CONNECTED', ['m4'], async () => {
    const js = fs.readFileSync(userIotJsPath, 'utf8');
    assert.ok(js.includes('NO_DEVICE_CONNECTED'));
  });

  await runCase('T1-F12-5', 'User Web retains weather forecast section regardless of IoT connection', ['m4'], async () => {
    const html = fs.readFileSync(userPlantsHtmlPath, 'utf8');
    const js = fs.readFileSync(userIotJsPath, 'utf8');
    assert.ok(html.includes('iot-weather-forecast-grid'));
    assert.ok(js.includes('fetchLiveOpenMeteoForecast'));
  });

  const mobileRoot = path.join(REPO_ROOT, 'mobile_app');
  const dartDetailPath = path.join(mobileRoot, 'lib/pages/user/user_farm_detail_page.dart');
  const dartApiPath = path.join(mobileRoot, 'lib/services/api_service.dart');

  await runCase('T1-F13-1', 'Mobile pubspec.yaml declares webview_flutter dependency', ['m5'], async () => {
    const pubspec = fs.readFileSync(path.join(mobileRoot, 'pubspec.yaml'), 'utf8');
    assert.ok(pubspec.includes('webview_flutter:'));
  });

  await runCase('T1-F13-2', 'Mobile api_service.dart calls /farms/{id}/iot-data', ['m5'], async () => {
    const apiDir = path.join(mobileRoot, 'lib/services/api');
    const api = [
      fs.readFileSync(dartApiPath, 'utf8'),
      ...(fs.existsSync(apiDir) ? fs.readdirSync(apiDir).filter(f => f.endsWith('.dart')).map(f => fs.readFileSync(path.join(apiDir, f), 'utf8')) : [])
    ].join('\n');
    assert.ok(api.includes('/iot-data'));
  });

  await runCase('T1-F13-3', 'Mobile user_farm_detail_page.dart uses WebViewWidget and WebViewController', ['m5'], async () => {
    const dart = fs.readFileSync(dartDetailPath, 'utf8');
    assert.ok(dart.includes('package:webview_flutter/webview_flutter.dart'));
    assert.ok(dart.includes('WebViewWidget'));
    assert.ok(dart.includes('WebViewController'));
  });

  await runCase('T1-F13-4', 'Mobile user_farm_detail_page.dart reads api_page render_mode for fallback', ['m5'], async () => {
    const dart = fs.readFileSync(dartDetailPath, 'utf8');
    assert.ok(dart.includes('api_page'));
    assert.ok(dart.includes('render_mode'));
  });

  await runCase('T1-F13-5', 'Mobile Dart files pass balanced delimiters and string literals', ['m5'], async () => {
    const scan = scanFlutterStatic(mobileRoot, { requirePostM5: false });
    assert.ok(scan.ok, `Flutter static issues: ${JSON.stringify(scan.issues)}`);
  });

  await runCase('T1-F14-1', 'Mobile displays Can lap dat thiet bi moi co the su dung', ['m5'], async () => {
    const dart = fs.readFileSync(dartDetailPath, 'utf8');
    assert.ok(dart.includes('Cần lắp đặt thiết bị mới có thể sử dụng'));
  });

  await runCase('T1-F14-2', 'Mobile displays Lien he ky thuat lap dat and (028) 3620 9393', ['m5'], async () => {
    const dart = fs.readFileSync(dartDetailPath, 'utf8');
    assert.ok(dart.includes('Liên hệ kỹ thuật lắp đặt'));
    assert.ok(dart.includes('(028) 3620 9393'));
  });

  await runCase('T1-F14-3', 'Mobile retains _buildWeatherTab independently of IoT device connection', ['m5'], async () => {
    const dart = fs.readFileSync(dartDetailPath, 'utf8');
    assert.ok(dart.includes('_buildWeatherTab'));
    assert.ok(dart.includes('Dự Báo Thời Tiết') || dart.includes('Thời tiết Nông nghiệp'));
  });

  await runCase('T1-F14-4', 'Mobile removes hardcoded mock sensor fallbacks', ['m5'], async () => {
    const scan = scanFlutterStatic(mobileRoot, { requirePostM5: true });
    assert.ok(scan.ok, `Flutter post-M5 check failed: ${JSON.stringify(scan.issues)}`);
  });

  await runCase('T1-F14-5', 'Mobile M5 Dart files contain zero code comments', ['m5'], async () => {
    const scan = scanZeroComments([
      dartApiPath,
      dartDetailPath,
      path.join(mobileRoot, 'lib/core/i18n/app_localizations.dart')
    ]);
    assert.ok(scan.ok, `Dart comments detected: ${JSON.stringify(scan.violations)}`);
  });

  await runCase('T1-F15-1', 'E2E runner parseCliArgs supports --tier space/equals, --all, --self-check, --dry-run, --mode', ['m1', 'm2'], async () => {
    const { parseCliArgs } = require('./run-e2e-iot');
    const a = parseCliArgs(['node', 'run-e2e-iot.js', '--tier', '2', '--mode=live']);
    assert.strictEqual(a.tier, '2');
    assert.strictEqual(a.mode, 'live');
    const b = parseCliArgs(['node', 'run-e2e-iot.js', '--all', '--self-check']);
    assert.strictEqual(b.tier, 'all');
    assert.strictEqual(b.selfCheck, true);
    const c = parseCliArgs(['node', 'run-e2e-iot.js', '--dry-run', '--tier=guardrails']);
    assert.strictEqual(c.dryRun, true);
    assert.strictEqual(c.tier, 'guardrails');
  });

  await runCase('T1-F15-2', 'Mock servers expose Axistech waterlevel, tbsgagtech forecast, Xiaoma interval_one_mean and insect_kill_all', ['m1', 'm2'], async () => {
    const fcHtml = await fetch(`${mockServers.baseUrls.tbsgagtech}/tbsgagtech/v1/modules/forecast/fcp_sample123`);
    assert.strictEqual(fcHtml.status, 200);
    assert.strictEqual(fcHtml.headers.get('x-frame-options'), 'DENY');
    const fcJson = await (await fetch(`${mockServers.baseUrls.tbsgagtech}/api/tbsgagtech/v1/modules/forecast/fcp_sample123`)).json();
    assert.strictEqual(fcJson.namespace, 'tbsgagtech');
    assert.strictEqual(fcJson.token, 'fcp_sample123');

    const wl = await (await fetch(`${mockServers.baseUrls.axistechCloud}/axistech/cloud/waterlevel`)).json();
    assert.strictEqual(wl.recentData.fluidLevel, '3.58');

    const xmMean = await (await fetch(`${mockServers.baseUrls.xiaoma}/v6/device_chunk/interval_one_mean`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', token: 'xm-valid-token-2026' },
      body: JSON.stringify({ mac: '868956040789855' })
    })).json();
    assert.strictEqual(xmMean.error_code, 0);
    assert.strictEqual(xmMean.data[0].mean_number, 27.1);

    const xmKill = await (await fetch(`${mockServers.baseUrls.xiaoma}/v6/special_device/insect_kill_all`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', token: 'xm-valid-token-2026' },
      body: JSON.stringify({})
    })).json();
    assert.strictEqual(xmKill.error_code, 0);
    assert.strictEqual(xmKill.data[0].device_data.kill_bugs, 69);
  });

  await runCase('T1-F15-3', 'checkM1ToM5Readiness returns per-milestone booleans and makeTestCollector tracks PENDING', ['m1', 'm2'], async () => {
    const r = checkM1ToM5Readiness();
    assert.strictEqual(typeof r.milestones.m1, 'boolean');
    assert.strictEqual(typeof r.milestones.m2, 'boolean');
    assert.strictEqual(typeof r.milestones.m3, 'boolean');
    assert.strictEqual(typeof r.milestones.m4, 'boolean');
    assert.strictEqual(typeof r.milestones.m5, 'boolean');
    assert.strictEqual(r.milestones.m1, true);
    assert.strictEqual(r.milestones.m2, true);

    const col = makeTestCollector({
      readiness: { milestones: { m1: true, m2: true, m3: false, m4: false, m5: false } },
      strictLive: false
    });
    await col.runCase('X-READY', 'ready', ['m1'], async () => {});
    await col.runCase('X-PEND', 'pending', ['m3'], async () => {
      throw new Error('should not execute');
    });
    assert.strictEqual(col.results[0].status, 'PASS');
    assert.strictEqual(col.results[1].status, 'PENDING');
  });

  await runCase('T1-F15-4', 'Mock SQL pool deletes farm_iot_sensors selectively by farm_id AND source_module_id', ['m1', 'm2'], async () => {
    const pool = createMockPool();
    await pool.query(
      'INSERT INTO farm_iot_sensors (farm_id, air_data, source_module_id) VALUES ($1, $2, $3)',
      [102, JSON.stringify({ temp: 29 }), 11]
    );
    const noMatch = await pool.query(
      'DELETE FROM farm_iot_sensors WHERE farm_id = $1 AND source_module_id = $2',
      [102, 99]
    );
    assert.strictEqual(noMatch.rowCount, 0);
    const kept = await pool.query('SELECT * FROM farm_iot_sensors WHERE farm_id = $1', [102]);
    assert.strictEqual(kept.rows.length, 1);

    const match = await pool.query(
      'DELETE FROM farm_iot_sensors WHERE farm_id = $1 AND source_module_id = $2',
      [102, 11]
    );
    assert.strictEqual(match.rowCount, 1);
    const after = await pool.query('SELECT * FROM farm_iot_sensors WHERE farm_id = $1', [102]);
    assert.strictEqual(after.rows.length, 0);
  });

  await runCase('T1-F15-5', 'withLocalMockTransport maps .tbsg.test hosts and restores normal SSRF guard afterward', ['m1', 'm2'], async () => {
    const ssrf = safeRequire('services/iotSsrfGuard');
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      const v = await ssrf.validateOutboundUrl('https://mock-axisstream.tbsg.test/axistech/cloud/weather');
      assert.strictEqual(v.valid, true);
    });
    await assert.rejects(
      () => ssrf.validateOutboundUrl('https://127.0.0.1/internal'),
      (err) => err && err.code === 'SSRF_BLOCKED'
    );
  });

  await runCase('T1-F16-1', 'All 8 e2e_iot JS files and M1/M2 backend files contain zero code comments', ['m1', 'm2'], async () => {
    const files = [
      path.join(__dirname, 'mock-servers.js'),
      path.join(__dirname, 'helpers.js'),
      path.join(__dirname, 'guardrail-scanners.js'),
      path.join(__dirname, 'tier1-feature-coverage.js'),
      path.join(__dirname, 'tier2-boundary-corner.js'),
      path.join(__dirname, 'tier3-cross-feature.js'),
      path.join(__dirname, 'tier4-real-world.js'),
      path.join(__dirname, 'run-e2e-iot.js'),
      path.join(BACKEND_ROOT, 'services/iotSsrfGuard.js'),
      path.join(BACKEND_ROOT, 'services/iotModuleCrypto.js'),
      path.join(BACKEND_ROOT, 'services/iotNormalizer.js'),
      path.join(BACKEND_ROOT, 'services/iotPullService.js'),
      path.join(BACKEND_ROOT, 'routes/iotModules.js')
    ];
    const scan = scanZeroComments(files);
    assert.ok(scan.ok, `Comment violations: ${JSON.stringify(scan.violations)}`);
  });

  await runCase('T1-F16-2', 'All SQL migrations start on line 1 with -- +migrate Up and zero UTF-8 BOM', ['m1', 'm2'], async () => {
    const scan = scanSqlMigrations(path.join(BACKEND_ROOT, 'db/migrations'), { requireMigration021: true });
    assert.ok(scan.ok, `SQL migration violations: ${JSON.stringify(scan.violations)}`);
  });

  await runCase('T1-F16-3', 'Guardrail lexer selfTestLexers passes all JS/Dart/HTML/CSS/YAML checks', ['m1', 'm2'], async () => {
    const res = selfTestLexers();
    assert.ok(res.ok, `Lexer self-tests failed: ${JSON.stringify(res.results)}`);
  });

  await runCase('T1-F16-4', 'Mobile Flutter baseline Dart files pass balanced syntax and dependency checks', ['m1', 'm2'], async () => {
    const scan = scanFlutterStatic(path.join(REPO_ROOT, 'mobile_app'), { requirePostM5: false });
    assert.ok(scan.ok, `Flutter baseline issues: ${JSON.stringify(scan.issues)}`);
  });

  await runCase('T1-F16-5', 'Git diff added lines across unstaged and staged changes have zero code comments', ['m1', 'm2'], async () => {
    const scan = scanGitDiffAddedLines(REPO_ROOT);
    assert.ok(scan.ok, `Git diff comment violations: ${JSON.stringify(scan.violations)}`);
    const targets = collectM1ToM6TargetFiles(REPO_ROOT);
    assert.ok(Array.isArray(targets) && targets.length >= 8);
  });

  return results;
}

module.exports = { runTier1 };
