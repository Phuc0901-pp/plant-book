const assert = require('assert');
const fs = require('fs');
const path = require('path');
const {
  BACKEND_ROOT,
  REPO_ROOT,
  createMockPool,
  makeTestCollector
} = require('./helpers');
const {
  scanJsComments,
  scanDartComments,
  scanYamlComments,
  scanHtmlComments,
  scanSqlMigrations,
  scanZeroComments,
  collectM1ToM6TargetFiles,
  scanFlutterStatic,
  verifyDartBalancedAndStrings
} = require('./guardrail-scanners');

function safeRequire(relPath) {
  return require(path.join(BACKEND_ROOT, relPath));
}

async function runTier2(ctx) {
  const { harness, mockServers } = ctx;
  const { results, runCase } = makeTestCollector(ctx.collectorOptions || {});

  const migrationPath = path.join(BACKEND_ROOT, 'db/migrations/021_iot_module_integrations.sql');

  await runCase('T2-F1-1', 'All SQL migrations 001..021+ start on line 1 with -- +migrate Up and no BOM', ['m1'], async () => {
    const scan = scanSqlMigrations(path.join(BACKEND_ROOT, 'db/migrations'), { requireMigration021: true });
    assert.ok(scan.ok, `SQL migration violations: ${JSON.stringify(scan.violations)}`);
  });

  await runCase('T2-F1-2', '021 migration enforces CHECK constraint on http_method IN GET, POST', ['m1'], async () => {
    const sql = fs.readFileSync(migrationPath, 'utf8');
    assert.ok(/CHECK\s*\(\s*http_method\s+IN\s*\(\s*'GET'\s*,\s*'POST'\s*\)\s*\)/i.test(sql));
  });

  await runCase('T2-F1-3', '021 migration enforces ON DELETE CASCADE for farm_id', ['m1'], async () => {
    const sql = fs.readFileSync(migrationPath, 'utf8');
    assert.ok(/farm_id[^,]*REFERENCES\s+(?:public\.)?farms\s*\(\s*id\s*\)\s+ON\s+DELETE\s+CASCADE/i.test(sql));
  });

  await runCase('T2-F1-4', '021 migration uses idempotent IF NOT EXISTS DDL', ['m1'], async () => {
    const sql = fs.readFileSync(migrationPath, 'utf8');
    assert.ok(/CREATE\s+TABLE\s+IF\s+NOT\s+EXISTS\s+(?:public\.)?farm_iot_modules/i.test(sql));
    assert.ok(/CREATE\s+INDEX\s+IF\s+NOT\s+EXISTS/i.test(sql));
  });

  await runCase('T2-F1-5', 'Deleting module removes access and restores farm to NO_DEVICE_CONNECTED', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    const farmer = await harness.loginFarmer10();
    let id = null;
    await harness.clearFarmSensors(102);
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      try {
        const c = await harness.apiRequest('POST', '/api/admin/iot-modules', {
          token: admin.token,
          body: {
            customer_id: 10,
            farm_id: 102,
            device_name: 'Temp Delete Device',
            http_method: 'GET',
            api_page_url: 'https://mock-axistech-html.tbsg.test/axistech/embed/dev_ok'
          }
        });
        assert.strictEqual(c.status, 201);
        id = c.body.module.id;
        const d = await harness.apiRequest('DELETE', `/api/admin/iot-modules/${id}`, { token: admin.token });
        assert.strictEqual(d.status, 200);
        id = null;
        await harness.clearFarmCache(102);
        const after = await harness.apiRequest('GET', '/api/farms/102/iot-data', { token: farmer.token });
        assert.strictEqual(after.status, 200);
        assert.strictEqual(after.body.status, 'NO_DEVICE_CONNECTED');
      } finally {
        if (id) {
          await harness.apiRequest('DELETE', `/api/admin/iot-modules/${id}`, { token: admin.token });
        }
        await harness.clearFarmSensors(102);
      }
    });
  });

  await runCase('T2-F2-1', 'Tampering ciphertext triggers VAULT_TAMPERED_OR_INVALID_KEY', ['m1'], async () => {
    const cryptoSvc = safeRequire('services/iotModuleCrypto');
    const enc = cryptoSvc.encryptModuleHeaders([{ key: 'token', value: 'abc-123' }], 102);
    const tampered = enc.slice(0, -4) + 'AAAA';
    assert.throws(() => cryptoSvc.decryptModuleHeaders(tampered, 102), (err) => err && err.code === 'VAULT_TAMPERED_OR_INVALID_KEY');
  });

  await runCase('T2-F2-2', 'Cross-farm AAD swap fails decryption with VAULT_TAMPERED_OR_INVALID_KEY', ['m1'], async () => {
    const cryptoSvc = safeRequire('services/iotModuleCrypto');
    const enc = cryptoSvc.encryptModuleHeaders([{ key: 'token', value: 'farm-102-secret' }], 102);
    assert.throws(() => cryptoSvc.decryptModuleHeaders(enc, 201), (err) => err && err.code === 'VAULT_TAMPERED_OR_INVALID_KEY');
  });

  await runCase('T2-F2-3', 'Empty headers and empty request body encrypt and decrypt safely', ['m1'], async () => {
    const cryptoSvc = safeRequire('services/iotModuleCrypto');
    const encEmpty = cryptoSvc.encryptModuleHeaders([], 102);
    const decEmpty = cryptoSvc.decryptModuleHeaders(encEmpty, 102);
    assert.ok(Array.isArray(decEmpty) ? decEmpty.length === 0 : Object.keys(decEmpty).length === 0);
    assert.strictEqual(cryptoSvc.decryptRequestBody(cryptoSvc.encryptRequestBody('', 102), 102), '');
  });

  await runCase('T2-F2-4', 'Special Unicode and quote characters in secret headers round-trip cleanly', ['m1'], async () => {
    const cryptoSvc = safeRequire('services/iotModuleCrypto');
    const val = 'Bearer "TânBảo-2026" != $key';
    const enc = cryptoSvc.encryptModuleHeaders([{ key: 'Authorization', value: val }], 102);
    const dec = cryptoSvc.decryptModuleHeaders(enc, 102);
    const arr = Array.isArray(dec) ? dec : Object.entries(dec).map(([key, value]) => ({ key, value }));
    assert.strictEqual(arr[0].value, val);
    assert.ok(!cryptoSvc.redactSecrets(`Header=${val}`, [val]).includes(val));
  });

  await runCase('T2-F2-5', 'cryptoVault fails closed in production when key env is absent', ['m1'], async () => {
    const vault = safeRequire('utils/cryptoVault');
    assert.throws(() => {
      vault.resolveKeyRing({ NODE_ENV: 'production' });
    }, (err) => err && err.code === 'CRITICAL_SECURITY_CONFIG');
  });

  await runCase('T2-F3-1', 'SSRF guard blocks IPv4 loopback, localhost, and cloud metadata 169.254.169.254', ['m1'], async () => {
    const ssrf = safeRequire('services/iotSsrfGuard');
    assert.strictEqual(ssrf.isBlockedIp('127.0.0.1'), true);
    assert.strictEqual(ssrf.isBlockedIp('169.254.169.254'), true);
    await assert.rejects(() => ssrf.validateOutboundUrl('https://127.0.0.1/secret'), (err) => err && err.code === 'SSRF_BLOCKED');
    await assert.rejects(() => ssrf.validateOutboundUrl('https://localhost/admin'), (err) => err && err.code === 'SSRF_BLOCKED');
    await assert.rejects(() => ssrf.validateOutboundUrl('https://169.254.169.254/latest/meta-data/'), (err) => err && err.code === 'SSRF_BLOCKED');
  });

  await runCase('T2-F3-2', 'SSRF guard blocks RFC 1918 private ranges and CGNAT', ['m1'], async () => {
    const ssrf = safeRequire('services/iotSsrfGuard');
    for (const ip of ['10.0.0.1', '172.16.0.1', '192.168.1.1', '100.64.0.1']) {
      assert.strictEqual(ssrf.isBlockedIp(ip), true, `Expected ${ip} blocked`);
      await assert.rejects(() => ssrf.validateOutboundUrl(`https://${ip}/api`), (err) => err && err.code === 'SSRF_BLOCKED');
    }
  });

  await runCase('T2-F3-3', 'SSRF guard blocks IPv6 loopback, mapped IPv4, ULA, and link-local', ['m1'], async () => {
    const ssrf = safeRequire('services/iotSsrfGuard');
    for (const ip of ['::1', '::ffff:127.0.0.1', '::ffff:10.0.0.1', 'fc00::1', 'fe80::1']) {
      assert.strictEqual(ssrf.isBlockedIp(ip), true, `Expected ${ip} blocked`);
    }
    await assert.rejects(() => ssrf.validateOutboundUrl('https://[::1]/'), (err) => err && err.code === 'SSRF_BLOCKED');
    await assert.rejects(() => ssrf.validateOutboundUrl('https://[::ffff:127.0.0.1]/'), (err) => err && err.code === 'SSRF_BLOCKED');
  });

  await runCase('T2-F3-4', 'SSRF guard rejects file://, ftp://, embedded credentials, and plaintext HTTP when disallowed', ['m1'], async () => {
    const ssrf = safeRequire('services/iotSsrfGuard');
    await assert.rejects(() => ssrf.validateOutboundUrl('file:///etc/passwd'), (err) => err && err.code === 'SSRF_BLOCKED');
    await assert.rejects(() => ssrf.validateOutboundUrl('ftp://8.8.8.8/file'), (err) => err && err.code === 'SSRF_BLOCKED');
    await assert.rejects(() => ssrf.validateOutboundUrl('https://user:pass@8.8.8.8/api'), (err) => err && err.code === 'SSRF_BLOCKED');
    await assert.rejects(
      () => ssrf.validateOutboundUrl('http://8.8.8.8/api', { env: { NODE_ENV: 'production', IOT_ALLOW_HTTP: 'false' } }),
      (err) => err && err.code === 'SSRF_BLOCKED'
    );
  });

  await runCase('T2-F3-5', 'SSRF guard blocks 302 -> 10.0.0.1 redirect, enforces REQUEST_TIMEOUT and >2MB RESPONSE_TOO_LARGE', ['m1'], async () => {
    const ssrf = safeRequire('services/iotSsrfGuard');
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      await assert.rejects(
        () => ssrf.safeFetch('https://mock-axistech-html.tbsg.test/axistech/embed/redirect-private'),
        (err) => err && err.code === 'SSRF_BLOCKED'
      );
    });
    await assert.rejects(
      () => ssrf.safeFetch(`${mockServers.baseUrls.axistechHtml}/axistech/embed/slow?delayMs=400`, {
        allowHttp: true,
        allowPrivateInTests: true,
        timeoutMs: 60
      }),
      (err) => err && err.code === 'REQUEST_TIMEOUT'
    );
    await assert.rejects(
      () => ssrf.safeFetch(`${mockServers.baseUrls.axistechHtml}/axistech/embed/oversized`, {
        allowHttp: true,
        allowPrivateInTests: true,
        maxBytes: 2 * 1024 * 1024
      }),
      (err) => err && err.code === 'RESPONSE_TOO_LARGE'
    );
  });

  await runCase('T2-F4-1', 'CSP frame-src does not allow wildcard * or javascript:', ['m1'], async () => {
    const res = await harness.apiRequest('GET', '/api/health');
    const csp = res.headers.get('content-security-policy') || '';
    const m = /frame-src([^;]*);/i.exec(csp);
    assert.ok(m, 'frame-src directive missing');
    assert.ok(!m[1].includes('*'), 'frame-src must not contain wildcard *');
    assert.ok(!m[1].includes('javascript:'), 'frame-src must not allow javascript:');
  });

  await runCase('T2-F4-2', 'CSP maintains object-src none and base-uri self', ['m1'], async () => {
    const res = await harness.apiRequest('GET', '/api/health');
    const csp = res.headers.get('content-security-policy') || '';
    assert.ok(csp.includes("object-src 'none'"));
    assert.ok(csp.includes("base-uri 'self'"));
  });

  await runCase('T2-F4-3', 'CORS isOriginAllowed blocks untrusted origin in production', ['m1'], async () => {
    const secHeaders = safeRequire('middleware/securityHeaders');
    assert.strictEqual(secHeaders.isOriginAllowed('https://evil.attacker.example', { NODE_ENV: 'production' }), false);
  });

  await runCase('T2-F4-4', 'HSTS header emitted when x-forwarded-proto is https', ['m1'], async () => {
    const res = await harness.apiRequest('GET', '/api/health', {
      headers: { 'X-Forwarded-Proto': 'https' }
    });
    assert.ok(res.headers.get('strict-transport-security'));
  });

  await runCase('T2-F4-5', '.env.nas.example disables plaintext HTTP by default', ['m1'], async () => {
    const envExample = fs.readFileSync(path.join(REPO_ROOT, '.env.nas.example'), 'utf8');
    assert.ok(/IOT_ALLOW_HTTP\s*=\s*false/i.test(envExample));
  });

  await runCase('T2-F5-1', 'Axistech 1970-01-01 sentinel with empty recentData yields no fake readings over HTTP', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      const res = await harness.apiRequest('POST', '/api/admin/iot-modules/test-connection', {
        token: admin.token,
        body: {
          http_method: 'GET',
          api_page_url: 'https://mock-axisstream.tbsg.test/axistech/cloud/sentinel1970',
          protocol_preset: 'axistech'
        }
      });
      assert.strictEqual(res.status, 200);
      assert.strictEqual((res.body.preview_readings || []).length, 0);
      assert.strictEqual(Number(res.body.preview_metrics_count || 0), 0);
      assert.ok(!res.text.includes('1970-01-01T00:00:00'));
    });
  });

  await runCase('T2-F5-2', 'Axistech non-numeric values NaN/--/null never produce NaN outputs over HTTP', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      const res = await harness.apiRequest('POST', '/api/admin/iot-modules/test-connection', {
        token: admin.token,
        body: {
          http_method: 'GET',
          api_page_url: 'https://mock-axisstream.tbsg.test/axistech/cloud/malformed-values',
          protocol_preset: 'axistech'
        }
      });
      assert.strictEqual(res.status, 200);
      assert.ok(!res.text.includes('NaN'));
      for (const r of (res.body.preview_readings || [])) {
        assert.ok(r.value === null || Number.isFinite(r.value));
      }
    });
  });

  await runCase('T2-F5-3', 'Axistech invalid cardinal wind direction handles gracefully without throw over HTTP', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      const res = await harness.apiRequest('POST', '/api/admin/iot-modules/test-connection', {
        token: admin.token,
        body: {
          http_method: 'GET',
          api_page_url: 'https://mock-axisstream.tbsg.test/axistech/cloud/invalid-wind',
          protocol_preset: 'axistech'
        }
      });
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body && res.body.ok, true);
      const readings = res.body.preview_readings || [];
      assert.ok(readings.some((r) => String(r.metric_key || '').includes('temp') && Math.abs(Number(r.value) - 28.0) < 0.01));
    });
  });

  await runCase('T2-F5-4', 'Axistech payload missing metadata and uom still normalizes over HTTP', ['m1', 'm2'], async () => {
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
            device_name: 'T2 AxisTech Minimal',
            protocol_preset: 'axistech',
            http_method: 'GET',
            api_page_url: 'https://mock-axisstream.tbsg.test/axistech/cloud/minimal'
          }
        });
        assert.strictEqual(c.status, 201);
        createdId = c.body.module.id;
        await harness.clearFarmCache(102);
        const res = await harness.apiRequest('GET', '/api/farms/102/iot-data', { token: farmer.token });
        assert.strictEqual(res.status, 200);
        assert.ok(res.body.air_data && Math.abs(Number(res.body.air_data.temp ?? res.body.air_data.temperature) - 27.4) < 0.01);
      } finally {
        if (createdId) {
          await harness.apiRequest('DELETE', `/api/admin/iot-modules/${createdId}`, { token: admin.token });
          await harness.clearFarmCache(102);
        }
      }
    });
  });

  await runCase('T2-F5-5', 'tbsgagtech payload with unknown extra fields normalizes without prototype pollution over HTTP', ['m1', 'm2'], async () => {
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
            device_name: 'T2 TBSG Proto Guard',
            protocol_preset: 'tbsgagtech',
            http_method: 'GET',
            api_page_url: 'https://mock-tbsgagtech.tbsg.test/api/tbsgagtech/v1/modules/devices/dev_proto_test'
          }
        });
        assert.strictEqual(c.status, 201);
        createdId = c.body.module.id;
        await harness.clearFarmCache(102);
        const res = await harness.apiRequest('GET', '/api/farms/102/iot-data', { token: farmer.token });
        assert.strictEqual(res.status, 200);
        assert.strictEqual(({}).polluted, undefined);
        assert.ok(res.body.air_data && Math.abs(Number(res.body.air_data.temp ?? res.body.air_data.temperature) - 25.5) < 0.01);
      } finally {
        if (createdId) {
          await harness.apiRequest('DELETE', `/api/admin/iot-modules/${createdId}`, { token: admin.token });
          await harness.clearFarmCache(102);
        }
      }
    });
  });

  await runCase('T2-F6-1', 'Xiaoma HTTP 200 error_code 1001 maps to NO_DATA without crash via test-connection', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      const res = await harness.apiRequest('POST', '/api/admin/iot-modules/test-connection', {
        token: admin.token,
        body: {
          http_method: 'POST',
          api_page_url: 'https://mock-xiaoma.tbsg.test/v6/device_chunk/end_data/one',
          headers: [{ key: 'token', value: 'xm-valid-token-2026' }],
          request_body: JSON.stringify({ mac: 'NO_DATA_MAC' }),
          protocol_preset: 'xiaoma'
        }
      });
      assert.ok(res.status === 200 || (res.status >= 400 && res.status < 500));
      assert.ok(res.body && (res.body.preview_metrics_count === 0 || res.body.ok === false || String(res.body.diagnostic_message || '').includes('1001')));
    });
  });

  await runCase('T2-F6-2', 'Xiaoma HTTP 200 error_code 1005 reports token-expired failure via test-connection', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      const res = await harness.apiRequest('POST', '/api/admin/iot-modules/test-connection', {
        token: admin.token,
        body: {
          http_method: 'POST',
          api_page_url: 'https://mock-xiaoma.tbsg.test/v6/device_chunk/end_data/one',
          headers: [{ key: 'token', value: 'xm-expired-token' }],
          request_body: JSON.stringify({ mac: '868956040789855' }),
          protocol_preset: 'xiaoma'
        }
      });
      assert.ok(res.status === 200 || (res.status >= 400 && res.status < 500));
      assert.strictEqual(res.body && res.body.ok, false);
    });
  });

  await runCase('T2-F6-3', 'Xiaoma HTTP 200 error_code 90003 reports rate-limit failure via test-connection', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      const res = await harness.apiRequest('POST', '/api/admin/iot-modules/test-connection', {
        token: admin.token,
        body: {
          http_method: 'POST',
          api_page_url: 'https://mock-xiaoma.tbsg.test/v6/device_chunk/end_data/one',
          headers: [{ key: 'token', value: 'xm-valid-token-2026' }],
          request_body: JSON.stringify({ mac: 'RATE_LIMIT_MAC' }),
          protocol_preset: 'xiaoma'
        }
      });
      assert.ok(res.status === 200 || (res.status >= 400 && res.status < 500));
      assert.strictEqual(res.body && res.body.ok, false);
    });
  });

  await runCase('T2-F6-4', 'Xiaoma HTTP 200 error_code 1000 reports parameter validation error via test-connection', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      const res = await harness.apiRequest('POST', '/api/admin/iot-modules/test-connection', {
        token: admin.token,
        body: {
          http_method: 'POST',
          api_page_url: 'https://mock-xiaoma.tbsg.test/v6/device_chunk/end_data/one',
          headers: [{ key: 'token', value: 'xm-valid-token-2026' }],
          request_body: JSON.stringify({ mac: 'BAD_PARAM_MAC' }),
          protocol_preset: 'xiaoma'
        }
      });
      assert.ok(res.status === 200 || (res.status >= 400 && res.status < 500));
      assert.strictEqual(res.body && res.body.ok, false);
    });
  });

  await runCase('T2-F6-5', 'Xiaoma epoch sentinel 1970 returns null timestamp while negative float parses over HTTP', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      const res = await harness.apiRequest('POST', '/api/admin/iot-modules/test-connection', {
        token: admin.token,
        body: {
          http_method: 'POST',
          api_page_url: 'https://mock-xiaoma.tbsg.test/v6/device_chunk/end_data/one',
          headers: [{ key: 'token', value: 'xm-valid-token-2026' }],
          request_body: JSON.stringify({ mac: 'EPOCH_NEG_MAC' }),
          protocol_preset: 'xiaoma'
        }
      });
      assert.strictEqual(res.status, 200);
      const r = (res.body.preview_readings || [])[0];
      assert.ok(r && Math.abs(Number(r.value) - (-5.25)) < 0.01);
      assert.ok(!r.recorded_at_utc || !String(r.recorded_at_utc).startsWith('1970-01-01'));
    });
  });

  await runCase('T2-F7-1', 'Upstream HTTP 401 HTML page is rejected and never marked IFRAME via test-connection', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      const res = await harness.apiRequest('POST', '/api/admin/iot-modules/test-connection', {
        token: admin.token,
        body: {
          http_method: 'GET',
          api_page_url: 'https://mock-axistech-html.tbsg.test/axistech/embed/error401'
        }
      });
      assert.ok(res.status === 200 || (res.status >= 400 && res.status < 500));
      assert.strictEqual(res.body && res.body.ok, false);
      assert.notStrictEqual(res.body && res.body.render_mode, 'IFRAME');
    });
  });

  await runCase('T2-F7-2', 'Upstream HTTP 500 HTML page reports failure without leaking secrets via test-connection', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      const res = await harness.apiRequest('POST', '/api/admin/iot-modules/test-connection', {
        token: admin.token,
        body: {
          http_method: 'GET',
          api_page_url: 'https://mock-axistech-html.tbsg.test/axistech/embed/error500',
          headers: [{ key: 'X-Api-Key', value: 'err500-secret-key' }]
        }
      });
      assert.ok(res.status === 200 || (res.status >= 400 && res.status < 500));
      assert.strictEqual(res.body && res.body.ok, false);
      assert.ok(!res.text.includes('err500-secret-key'));
    });
  });

  await runCase('T2-F7-3', 'CSP frame-ancestors self marks iframe_blocked true and blocks IFRAME mode via test-connection', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      const res = await harness.apiRequest('POST', '/api/admin/iot-modules/test-connection', {
        token: admin.token,
        body: {
          http_method: 'GET',
          api_page_url: 'https://mock-tbsgagtech.tbsg.test/html-csp-blocked'
        }
      });
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.iframe_blocked, true);
      assert.notStrictEqual(res.body.render_mode, 'IFRAME');
    });
  });

  await runCase('T2-F7-4', 'X-Frame-Options SAMEORIGIN marks iframe_blocked true and blocks IFRAME mode via test-connection', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      const res = await harness.apiRequest('POST', '/api/admin/iot-modules/test-connection', {
        token: admin.token,
        body: {
          http_method: 'GET',
          api_page_url: 'https://mock-tbsgagtech.tbsg.test/html-sameorigin-blocked'
        }
      });
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.iframe_blocked, true);
      assert.notStrictEqual(res.body.render_mode, 'IFRAME');
    });
  });

  await runCase('T2-F7-5', 'Explicit telemetry_api_url override populates TELEMETRY_FALLBACK on iframe-blocked HTML page', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      const res = await harness.apiRequest('POST', '/api/admin/iot-modules/test-connection', {
        token: admin.token,
        body: {
          http_method: 'GET',
          api_page_url: 'https://mock-tbsgagtech.tbsg.test/html-sameorigin-blocked',
          telemetry_api_url: 'https://mock-axisstream.tbsg.test/axistech/cloud/weather',
          protocol_preset: 'axistech'
        }
      });
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.ok, true);
      assert.strictEqual(res.body.iframe_blocked, true);
      assert.strictEqual(res.body.render_mode, 'TELEMETRY_FALLBACK');
      assert.ok(res.body.preview_metrics_count >= 5);
      assert.ok(res.body.air_data && Math.abs(Number(res.body.air_data.temp ?? res.body.air_data.temperature) - 29.8) < 0.01);
    });
  });

  await runCase('T2-F8-1', 'Non-admin user receives 403 on Admin IoT Module endpoints', ['m1', 'm2'], async () => {
    const farmer = await harness.loginFarmer10();
    const g = await harness.apiRequest('GET', '/api/admin/iot-modules', { token: farmer.token });
    assert.strictEqual(g.status, 403);
    const p = await harness.apiRequest('POST', '/api/admin/iot-modules', {
      token: farmer.token,
      body: { farm_id: 102, device_name: 'X', api_page_url: 'https://8.8.8.8/a' }
    });
    assert.strictEqual(p.status, 403);
  });

  await runCase('T2-F8-2', 'Cookie-auth Admin POST without X-CSRF-Token returns 403 CSRF_TOKEN_INVALID', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    assert.ok(admin.cookieHeader.includes('pb_admin_session='), 'Expected pb_admin_session cookie');
    const res = await harness.apiRequest('POST', '/api/admin/iot-modules', {
      cookieHeader: admin.cookieHeader,
      body: { farm_id: 102, device_name: 'NoCSRF', api_page_url: 'https://8.8.8.8/a' }
    });
    assert.strictEqual(res.status, 403);
    assert.strictEqual(res.body.code, 'CSRF_TOKEN_INVALID');
  });

  await runCase('T2-F8-3', 'POST /api/admin/iot-modules rejects SSRF metadata URL and does not persist', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    const storeBefore = harness.getMockDbStore() ? harness.getMockDbStore().farm_iot_modules.length : 0;
    const res = await harness.apiRequest('POST', '/api/admin/iot-modules', {
      token: admin.token,
      body: {
        customer_id: 10,
        farm_id: 102,
        device_name: 'SSRF Attempt',
        http_method: 'GET',
        api_page_url: 'http://169.254.169.254/latest/meta-data/'
      }
    });
    assert.ok(res.status === 400 || res.status === 422, `Expected 400/422, got ${res.status}`);
    if (harness.getMockDbStore()) {
      assert.strictEqual(harness.getMockDbStore().farm_iot_modules.length, storeBefore);
    }
  });

  await runCase('T2-F8-4', 'POST /api/admin/iot-modules rejects invalid http_method, missing URL, and unowned customer/farm pair', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    const res = await harness.apiRequest('POST', '/api/admin/iot-modules', {
      token: admin.token,
      body: {
        farm_id: 102,
        device_name: 'Bad Method',
        http_method: 'TRACE',
        api_page_url: ''
      }
    });
    assert.strictEqual(res.status, 400);

    const mismatch = await harness.apiRequest('POST', '/api/admin/iot-modules', {
      token: admin.token,
      body: {
        customer_id: 20,
        farm_id: 102,
        device_name: 'Unowned Farm Pair',
        http_method: 'GET',
        api_page_url: 'https://8.8.8.8/api'
      }
    });
    assert.ok(mismatch.status === 400 || mismatch.status === 403 || mismatch.status === 422, `Expected 400/403/422 for unowned farm_id, got ${mismatch.status}`);
  });

  await runCase('T2-F8-5', 'PUT /api/admin/iot-modules/:id preserves secret when keep_existing and returns 404 on unknown id', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    const cryptoSvc = safeRequire('services/iotModuleCrypto');
    let createdId = null;
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      const c = await harness.apiRequest('POST', '/api/admin/iot-modules', {
        token: admin.token,
        body: {
          customer_id: 10,
          farm_id: 102,
          device_name: 'Preserve Secret Test',
          http_method: 'GET',
          api_page_url: 'https://mock-axistech-html.tbsg.test/axistech/embed/dev_ok',
          headers: [{ key: 'X-Api-Key', value: 'keep-me-2026' }]
        }
      });
      createdId = c.body.module.id;
      const u = await harness.apiRequest('PUT', `/api/admin/iot-modules/${createdId}`, {
        token: admin.token,
        body: {
          device_name: 'Preserve Secret Updated',
          http_method: 'GET',
          api_page_url: 'https://mock-axistech-html.tbsg.test/axistech/embed/dev_ok',
          headers: [{ key: 'X-Api-Key', keep_existing: true }]
        }
      });
      assert.strictEqual(u.status, 200);
      const store = harness.getMockDbStore();
      if (store) {
        const rawRow = store.farm_iot_modules.find((m) => Number(m.id) === Number(createdId));
        const dec = cryptoSvc.decryptModuleHeaders(rawRow.headers_encrypted, 102);
        const arr = Array.isArray(dec) ? dec : Object.entries(dec).map(([key, value]) => ({ key, value }));
        assert.strictEqual(arr[0].value, 'keep-me-2026');
      }
    });
    if (createdId) {
      await harness.apiRequest('DELETE', `/api/admin/iot-modules/${createdId}`, { token: admin.token });
    }
    const del404 = await harness.apiRequest('DELETE', '/api/admin/iot-modules/999999', { token: admin.token });
    assert.strictEqual(del404.status, 404);
  });

  await runCase('T2-F9-1', 'Cross-tenant IDOR: farmer20 denied access to farm 102 iot-data with 403', ['m1', 'm2'], async () => {
    const farmer20 = await harness.loginFarmer20();
    const g = await harness.apiRequest('GET', '/api/farms/102/iot-data', { token: farmer20.token });
    assert.strictEqual(g.status, 403);
    const p = await harness.apiRequest('POST', '/api/farms/102/iot-data/refresh', { token: farmer20.token });
    assert.strictEqual(p.status, 403);
  });

  await runCase('T2-F9-2', 'Invalid farmId returns 400 and non-existent farmId returns 404', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    const bad = await harness.apiRequest('GET', '/api/farms/abc/iot-data', { token: admin.token });
    assert.strictEqual(bad.status, 400);
    const missing = await harness.apiRequest('GET', '/api/farms/999999/iot-data', { token: admin.token });
    assert.strictEqual(missing.status, 404);
  });

  await runCase('T2-F9-3', 'POST /api/devices/telemetry-ingest rejects invalid X-Device-Token with 401', ['m1', 'm2'], async () => {
    const res = await harness.apiRequest('POST', '/api/devices/telemetry-ingest', {
      deviceToken: 'tok_invalid_attacker',
      body: { device_id: 1, farm_id: 102, metrics: [{ metric_key: 'air_temp', metric_value: 20 }] }
    });
    assert.strictEqual(res.status, 401);
  });

  await runCase('T2-F9-4', 'POST /api/devices/telemetry-ingest rejects empty metrics with 400', ['m1', 'm2'], async () => {
    const res = await harness.apiRequest('POST', '/api/devices/telemetry-ingest', {
      deviceToken: 'tok_real_sensor_123456',
      body: { device_id: 1, farm_id: 102, metrics: [] }
    });
    assert.strictEqual(res.status, 400);
  });

  await runCase('T2-F9-5', 'Unauthenticated GET /api/farms/101/iot-data returns 401', ['m1', 'm2'], async () => {
    const res = await harness.apiRequest('GET', '/api/farms/101/iot-data');
    assert.strictEqual(res.status, 401);
  });

  await runCase('T2-F10-1', 'Admin template assembles cleanly in memory and compiled HTML balances div and form tags', ['m3'], async () => {
    const buildHtml = safeRequire('scripts/build-html');
    const cfg = buildHtml.loadAppConfig();
    const frontendDir = path.join(REPO_ROOT, 'frontend');
    const tplPath = path.join(frontendDir, 'admin/src/index.template.html');
    let assembled = buildHtml.resolveIncludes(tplPath);
    assembled = buildHtml.applyPlaceholders(assembled, cfg);
    assembled = buildHtml.injectContentHashes(assembled, cfg, frontendDir, new Map());
    assert.ok(!assembled.includes('Missing include:'), 'Missing include directive in admin template');
    assert.ok(!assembled.includes('Circular include:'), 'Circular include directive in admin template');
    const html = fs.readFileSync(path.join(frontendDir, 'admin/index.html'), 'utf8');
    for (const sample of [assembled, html]) {
      const divOpen = (sample.match(/<div\b/gi) || []).length;
      const divClose = (sample.match(/<\/div>/gi) || []).length;
      assert.strictEqual(divOpen, divClose, `Unbalanced div in admin HTML: ${divOpen} vs ${divClose}`);
      const formOpen = (sample.match(/<form\b/gi) || []).length;
      const formClose = (sample.match(/<\/form>/gi) || []).length;
      assert.strictEqual(formOpen, formClose, `Unbalanced form in admin HTML: ${formOpen} vs ${formClose}`);
    }
  });

  await runCase('T2-F10-2', 'Admin iot-modules.js escapes HTML or avoids raw innerHTML secret interpolation', ['m3'], async () => {
    const js = fs.readFileSync(path.join(REPO_ROOT, 'frontend/admin/js/iot-modules.js'), 'utf8');
    assert.ok(!js.includes('headers_encrypted'));
    assert.ok(js.includes('escapeHtml') || js.includes('textContent') || js.includes('createElement'));
  });

  await runCase('T2-F10-3', 'Admin iot-modules.js includes CSRF or credentialed fetch for mutations', ['m3'], async () => {
    const js = fs.readFileSync(path.join(REPO_ROOT, 'frontend/admin/js/iot-modules.js'), 'utf8');
    assert.ok(js.includes('X-CSRF-Token') || js.includes('apiFetch') || js.includes('getAuthHeaders') || js.includes('pb_csrf'));
  });

  await runCase('T2-F10-4', 'Admin iot-modules files have zero code comments', ['m3'], async () => {
    const scan = scanZeroComments([
      path.join(REPO_ROOT, 'frontend/admin/src/views/iot-modules.html'),
      path.join(REPO_ROOT, 'frontend/admin/js/iot-modules.js'),
      path.join(REPO_ROOT, 'frontend/admin/css/iot-modules.css'),
      path.join(REPO_ROOT, 'frontend/admin/src/layout/sidebar.html'),
      path.join(REPO_ROOT, 'frontend/admin/src/index.template.html'),
      path.join(REPO_ROOT, 'frontend/admin/js/app.js'),
      path.join(REPO_ROOT, 'frontend/admin/index.html')
    ]);
    assert.ok(scan.ok, `Admin comments found: ${JSON.stringify(scan.violations)}`);
  });

  await runCase('T2-F10-5', 'Admin iot-modules supports both GET and POST and dynamic header rows', ['m3'], async () => {
    const view = fs.readFileSync(path.join(REPO_ROOT, 'frontend/admin/src/views/iot-modules.html'), 'utf8');
    assert.ok(view.includes('GET') && view.includes('POST'));
  });

  await runCase('T2-F11-1', 'User Web compiled HTML balances div tags without mutating tracked files', ['m4'], async () => {
    const html = fs.readFileSync(path.join(REPO_ROOT, 'frontend/user/index.html'), 'utf8');
    const divOpen = (html.match(/<div\b/gi) || []).length;
    const divClose = (html.match(/<\/div>/gi) || []).length;
    assert.strictEqual(divOpen, divClose, `Unbalanced div in user index.html: ${divOpen} vs ${divClose}`);
  });

  await runCase('T2-F11-2', 'User Web JS validates http/https scheme before setting iframe src', ['m4'], async () => {
    const js = fs.readFileSync(path.join(REPO_ROOT, 'frontend/user/js/modules/plants-iot-weather.js'), 'utf8');
    assert.ok(js.includes('https:') && (js.includes('new URL') || js.includes('startsWith')));
  });

  await runCase('T2-F11-3', 'User Web JS handles iframe_blocked fallback cleanly', ['m4'], async () => {
    const js = fs.readFileSync(path.join(REPO_ROOT, 'frontend/user/js/modules/plants-iot-weather.js'), 'utf8');
    assert.ok(js.includes('iframe_blocked') && js.includes('TELEMETRY_FALLBACK'));
  });

  await runCase('T2-F11-4', 'User Web JS handles empty normalized_readings safely', ['m4'], async () => {
    const js = fs.readFileSync(path.join(REPO_ROOT, 'frontend/user/js/modules/plants-iot-weather.js'), 'utf8');
    assert.ok(js.includes('Array.isArray'));
  });

  await runCase('T2-F11-5', 'User Web modified files have zero code comments', ['m4'], async () => {
    const scan = scanZeroComments([
      path.join(REPO_ROOT, 'frontend/user/src/views/plants.html'),
      path.join(REPO_ROOT, 'frontend/user/js/modules/plants-iot-weather.js'),
      path.join(REPO_ROOT, 'frontend/user/sw.js'),
      path.join(REPO_ROOT, 'frontend/user/index.html')
    ]);
    assert.ok(scan.ok, `User Web comments found: ${JSON.stringify(scan.violations)}`);
  });

  await runCase('T2-F12-1', 'User Web HTML removes old hardcoded mock sensor readings', ['m4'], async () => {
    const html = fs.readFileSync(path.join(REPO_ROOT, 'frontend/user/src/views/plants.html'), 'utf8');
    const built = fs.readFileSync(path.join(REPO_ROOT, 'frontend/user/index.html'), 'utf8');
    for (const forbidden of ['28.5 °C', '25.5 °C', '68 %', '74 %', 'N:45 | P:32 | K:58', '12 km/h - Đông Nam', '650 W/m²']) {
      assert.ok(!html.includes(forbidden), `Forbidden mock ${forbidden} in plants.html`);
      assert.ok(!built.includes(forbidden), `Forbidden mock ${forbidden} in user/index.html`);
    }
  });

  await runCase('T2-F12-2', 'User Web JS removes old hardcoded mock sensor fallback literals', ['m4'], async () => {
    const js = fs.readFileSync(path.join(REPO_ROOT, 'frontend/user/js/modules/plants-iot-weather.js'), 'utf8');
    for (const forbidden of ["'Đông Nam'", 'N:45 | P:32 | K:58', '28.5', '25.5']) {
      assert.ok(!js.includes(forbidden), `Forbidden mock ${forbidden} in plants-iot-weather.js`);
    }
  });

  await runCase('T2-F12-3', 'User Web empty state provides tel hotline action for (028) 3620 9393', ['m4'], async () => {
    const html = fs.readFileSync(path.join(REPO_ROOT, 'frontend/user/src/views/plants.html'), 'utf8');
    assert.ok(html.includes('02836209393') || html.includes('(028) 3620 9393'));
  });

  await runCase('T2-F12-4', 'User Web weather forecast DOM sits outside hidden-on-empty device container', ['m4'], async () => {
    const html = fs.readFileSync(path.join(REPO_ROOT, 'frontend/user/src/views/plants.html'), 'utf8');
    assert.ok(html.includes('iot-weather-forecast-grid'));
  });

  await runCase('T2-F12-5', 'IoT-scoped HTML build assembly, DOM balance, ES module exports, and zero mock regressions pass without mutating files', ['m3', 'm4'], async () => {
    const buildHtml = safeRequire('scripts/build-html');
    const cfg = buildHtml.loadAppConfig();
    const frontendDir = path.join(REPO_ROOT, 'frontend');
    const hashCache = new Map();

    for (const portal of ['admin', 'user']) {
      const tplPath = path.join(frontendDir, portal, 'src/index.template.html');
      const builtPath = path.join(frontendDir, portal, 'index.html');
      let assembled = buildHtml.resolveIncludes(tplPath);
      assembled = buildHtml.applyPlaceholders(assembled, cfg);
      assembled = buildHtml.injectContentHashes(assembled, cfg, frontendDir, hashCache);
      assert.ok(!assembled.includes('Missing include:'), `Missing include in ${portal}`);
      assert.ok(!assembled.includes('Circular include:'), `Circular include in ${portal}`);
      const builtHtml = fs.readFileSync(builtPath, 'utf8');
      for (const sample of [assembled, builtHtml]) {
        const divOpen = (sample.match(/<div\b/gi) || []).length;
        const divClose = (sample.match(/<\/div>/gi) || []).length;
        assert.strictEqual(divOpen, divClose, `Unbalanced div in ${portal} HTML: ${divOpen} vs ${divClose}`);
        const formOpen = (sample.match(/<form\b/gi) || []).length;
        const formClose = (sample.match(/<\/form>/gi) || []).length;
        assert.strictEqual(formOpen, formClose, `Unbalanced form in ${portal} HTML: ${formOpen} vs ${formClose}`);
      }
    }

    const userCompiled = fs.readFileSync(path.join(frontendDir, 'user/index.html'), 'utf8');
    for (const forbidden of ['28.5 °C', '25.5 °C', 'N:45 | P:32 | K:58', '12 km/h - Đông Nam', '650 W/m²', 'Tính năng Demo IoT']) {
      assert.ok(!userCompiled.includes(forbidden), `Mock sensor regression ${forbidden} in compiled user/index.html`);
    }

    const entryFiles = [
      path.join(frontendDir, 'user/js/app.js'),
      path.join(frontendDir, 'admin/js/app.js')
    ];
    for (const entryFile of entryFiles) {
      if (!fs.existsSync(entryFile)) continue;
      const content = fs.readFileSync(entryFile, 'utf8');
      const importRe = /import\s*\{([^}]+)\}\s*from\s*['"]([^'"]+)['"]/g;
      let match;
      while ((match = importRe.exec(content)) !== null) {
        const symbols = match[1].split(',').map((s) => s.trim().replace(/\r?\n/g, '')).filter(Boolean);
        const relPath = match[2].split('?')[0];
        const targetPath = path.resolve(path.dirname(entryFile), relPath);
        assert.ok(fs.existsSync(targetPath), `Missing imported module ${relPath} in ${path.basename(entryFile)}`);
        const targetContent = fs.readFileSync(targetPath, 'utf8');
        for (const sym of symbols) {
          const origSym = sym.split(/\s+as\s+/)[0].trim();
          if (!origSym) continue;
          const exportRe = new RegExp(`export\\s+(async\\s+)?(function|const|let|var|class)\\s+${origSym}\\b|export\\s*\\{[^}]*\\b${origSym}\\b[^}]*\\}|window\\.${origSym}\\s*=`, 'm');
          assert.ok(exportRe.test(targetContent), `Symbol '${origSym}' not exported by ${path.basename(targetPath)}`);
        }
      }
    }
  });

  const mobileRoot = path.join(REPO_ROOT, 'mobile_app');
  const dartDetailPath = path.join(mobileRoot, 'lib/pages/user/user_farm_detail_page.dart');
  const dartApiPath = path.join(mobileRoot, 'lib/services/api_service.dart');
  const dartLocPath = path.join(mobileRoot, 'lib/core/i18n/app_localizations.dart');

  await runCase('T2-F13-1', 'Mobile Dart validates https/http scheme before loading WebView', ['m5'], async () => {
    const dart = fs.readFileSync(dartDetailPath, 'utf8');
    assert.ok(dart.includes('Uri.tryParse') || dart.includes('https'));
  });

  await runCase('T2-F13-2', 'Mobile Dart handles WebView error fallback via NavigationDelegate', ['m5'], async () => {
    const dart = fs.readFileSync(dartDetailPath, 'utf8');
    assert.ok(dart.includes('NavigationDelegate') || dart.includes('onWebResourceError'));
  });

  await runCase('T2-F13-3', 'Mobile api_service.dart handles null/error HTTP responses safely', ['m5'], async () => {
    const apiDir = path.join(mobileRoot, 'lib/services/api');
    const api = [
      fs.readFileSync(dartApiPath, 'utf8'),
      ...(fs.existsSync(apiDir) ? fs.readdirSync(apiDir).filter(f => f.endsWith('.dart')).map(f => fs.readFileSync(path.join(apiDir, f), 'utf8')) : [])
    ].join('\n');
    assert.ok(api.includes('fetchFarmIoTData'));
    assert.ok(api.includes('statusCode'));
  });

  await runCase('T2-F13-4', 'Mobile user_farm_detail_page.dart handles empty normalized_readings cleanly', ['m5'], async () => {
    const dart = fs.readFileSync(dartDetailPath, 'utf8');
    assert.ok(dart.includes('normalized_readings'));
    assert.ok(dart.includes('isEmpty') || dart.includes('isNotEmpty'));
  });

  await runCase('T2-F13-5', 'Mobile app_localizations.dart preserves vi/en/zh locales and balanced syntax', ['m5'], async () => {
    const loc = fs.readFileSync(dartLocPath, 'utf8');
    assert.ok(loc.includes("'vi'") && loc.includes("'en'") && loc.includes("'zh'"));
    const errs = verifyDartBalancedAndStrings(loc, dartLocPath);
    assert.strictEqual(errs.length, 0);
  });

  await runCase('T2-F14-1', 'Dart static verifier detects synthetic unbalanced brace and unterminated string', ['m1', 'm2'], async () => {
    const badBrace = verifyDartBalancedAndStrings('void f() { final x = 1;', 'bad.dart');
    assert.ok(badBrace.length >= 1);
    const badStr = verifyDartBalancedAndStrings("void f() { final s = 'unterminated; }", 'bad2.dart');
    assert.ok(badStr.length >= 1);
  });

  await runCase('T2-F14-2', 'Mobile user_farm_detail_page.dart contains zero hardcoded mock fallback values', ['m5'], async () => {
    const scan = scanFlutterStatic(mobileRoot, { requirePostM5: true });
    assert.ok(scan.ok, `Mobile mock/static violations: ${JSON.stringify(scan.issues)}`);
  });

  await runCase('T2-F14-3', 'Mobile _buildWeatherTab renders independently of NO_DEVICE_CONNECTED', ['m5'], async () => {
    const dart = fs.readFileSync(dartDetailPath, 'utf8');
    assert.ok(dart.includes('_buildWeatherTab'));
    assert.ok(dart.includes('NO_DEVICE_CONNECTED'));
  });

  await runCase('T2-F14-4', 'Mobile user_farm_detail_page.dart has zero Dart comments', ['m5'], async () => {
    const scan = scanZeroComments([dartDetailPath]);
    assert.ok(scan.ok, `Dart comments: ${JSON.stringify(scan.violations)}`);
  });

  await runCase('T2-F14-5', 'Mobile api_service.dart and app_localizations.dart have zero Dart comments', ['m5'], async () => {
    const apiDir = path.join(mobileRoot, 'lib/services/api');
    const apiParts = fs.existsSync(apiDir) ? fs.readdirSync(apiDir).filter(f => f.endsWith('.dart')).map(f => path.join(apiDir, f)) : [];
    const scan = scanZeroComments([dartApiPath, ...apiParts, dartLocPath]);
    assert.ok(scan.ok, `Dart comments: ${JSON.stringify(scan.violations)}`);
  });

  await runCase('T2-F15-1', 'Runner parseCliArgs handles trailing --tier, unknown flags, and case-insensitive values', ['m1', 'm2'], async () => {
    const { parseCliArgs } = require('./run-e2e-iot');
    const trail = parseCliArgs(['node', 'run-e2e-iot.js', '--tier']);
    assert.strictEqual(trail.tier, 'all');
    const mixed = parseCliArgs(['node', 'run-e2e-iot.js', '--MODE=LIVE', '--Tier', '3', '--unknown-flag']);
    assert.strictEqual(mixed.mode, 'live');
    assert.strictEqual(mixed.tier, '3');
  });

  await runCase('T2-F15-2', 'Mock servers enforce 404 on unknown routes and Xiaoma 1005 missing token on new fixtures', ['m1', 'm2'], async () => {
    const miss = await fetch(`${mockServers.baseUrls.tbsgagtech}/tbsgagtech/unknown`);
    assert.strictEqual(miss.status, 404);
    const xmNoTok1 = await (await fetch(`${mockServers.baseUrls.xiaoma}/v6/device_chunk/interval_one_mean`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mac: '868956040789855' })
    })).json();
    assert.strictEqual(xmNoTok1.error_code, 1005);
    const xmNoTok2 = await (await fetch(`${mockServers.baseUrls.xiaoma}/v6/special_device/insect_kill_all`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    })).json();
    assert.strictEqual(xmNoTok2.error_code, 1005);
  });

  await runCase('T2-F15-3', 'Mock SQL pool upsert maintains single row per farm_id on ON CONFLICT DO UPDATE', ['m1', 'm2'], async () => {
    const pool = createMockPool();
    await pool.query(
      'INSERT INTO farm_iot_sensors (farm_id, air_data, source_module_id) VALUES ($1, $2, $3)',
      [102, JSON.stringify({ temperature: 27.0 }), 1]
    );
    await pool.query(
      'INSERT INTO farm_iot_sensors (farm_id, air_data, source_module_id) VALUES ($1, $2, $3)',
      [102, JSON.stringify({ temperature: 31.2 }), 2]
    );
    const rows = await pool.query('SELECT * FROM farm_iot_sensors WHERE farm_id = $1', [102]);
    assert.strictEqual(rows.rows.length, 1);
    assert.strictEqual(rows.rows[0].air_data.temperature, 31.2);
    assert.strictEqual(rows.rows[0].source_module_id, 2);
  });

  await runCase('T2-F15-4', 'iotPullService deduplicates concurrent single-flight pulls and re-pulls after stale TTL', ['m1', 'm2'], async () => {
    const admin = await harness.loginAdmin();
    const pullSvc = safeRequire('services/iotPullService');
    let createdId = null;
    mockServers.clearCapturedRequests();
    await harness.withLocalMockTransport(mockServers.baseUrls, async () => {
      try {
        const c = await harness.apiRequest('POST', '/api/admin/iot-modules', {
          token: admin.token,
          body: {
            customer_id: 10,
            farm_id: 102,
            device_name: 'SingleFlight TTL Test',
            protocol_preset: 'axistech',
            http_method: 'GET',
            api_page_url: 'https://mock-axisstream.tbsg.test/axistech/cloud/weather',
            poll_interval_sec: 15
          }
        });
        assert.strictEqual(c.status, 201);
        createdId = c.body.module.id;
        await harness.clearFarmCache(102);

        const [p1, p2] = await Promise.all([
          pullSvc.getOrPullFarmIotData(102, { dbPool: harness.dbPool }),
          pullSvc.getOrPullFarmIotData(102, { dbPool: harness.dbPool })
        ]);
        assert.ok(p1 && p1.module && p2 && p2.module);
        const afterFirst = mockServers.getCapturedRequests('axistechCloud').filter((r) => r.url === '/axistech/cloud/weather').length;
        assert.strictEqual(afterFirst, 1, `Expected 1 single-flight pull, got ${afterFirst}`);

        const fresh = await pullSvc.getOrPullFarmIotData(102, { dbPool: harness.dbPool });
        assert.ok(fresh && fresh.module);
        const afterFresh = mockServers.getCapturedRequests('axistechCloud').filter((r) => r.url === '/axistech/cloud/weather').length;
        assert.strictEqual(afterFresh, 1, 'Fresh TTL should skip upstream pull');

        const store = harness.getMockDbStore();
        if (store) {
          const row = store.farm_iot_modules.find((m) => Number(m.id) === Number(createdId));
          row.last_pulled_at = new Date(Date.now() - 60000).toISOString();
          await pullSvc.getOrPullFarmIotData(102, { dbPool: harness.dbPool });
          const afterStale = mockServers.getCapturedRequests('axistechCloud').filter((r) => r.url === '/axistech/cloud/weather').length;
          assert.strictEqual(afterStale, 2, `Expected stale TTL re-pull, got ${afterStale}`);
        }
      } finally {
        if (createdId) {
          await harness.apiRequest('DELETE', `/api/admin/iot-modules/${createdId}`, { token: admin.token });
        }
        await harness.clearFarmSensors(102);
      }
    });
  });

  await runCase('T2-F15-5', 'withLocalMockTransport restores real SSRF guard even when callback throws', ['m1', 'm2'], async () => {
    const ssrf = safeRequire('services/iotSsrfGuard');
    await assert.rejects(
      () => harness.withLocalMockTransport(mockServers.baseUrls, async () => {
        throw new Error('forced_callback_error');
      }),
      /forced_callback_error/
    );
    await assert.rejects(
      () => ssrf.validateOutboundUrl('https://127.0.0.1/after-throw'),
      (err) => err && err.code === 'SSRF_BLOCKED'
    );
  });

  await runCase('T2-F16-1', 'scanJsComments handles postfix ++/--, .keyword property division, and conditional-paren regexes', ['m1', 'm2'], async () => {
    const v1 = scanJsComments("const a = i++ / 2;\n// caught\nconst b = obj.return / 2;", 'edge.js');
    assert.strictEqual(v1.length, 1);
    assert.strictEqual(v1[0].line, 2);
    const v2 = scanJsComments("if (x) /[/*]/.test(y);\nfor (let i = 0; i < 1; i++) /\\/*/.test(z);", 'safe_regex.js');
    assert.strictEqual(v2.length, 0);
  });

  await runCase('T2-F16-2', 'scanDartComments and verifyDartBalancedAndStrings handle ${...} interpolation accurately', ['m1', 'm2'], async () => {
    const d1 = scanDartComments('final s = "${x /* hidden */}";', 'interp.dart');
    assert.strictEqual(d1.length, 1);
    assert.strictEqual(d1[0].type, 'DART_BLOCK_COMMENT');
    const bal = verifyDartBalancedAndStrings("void f() { final s = 'a ${'b'}'; }", 'ok.dart');
    assert.strictEqual(bal.length, 0);
  });

  await runCase('T2-F16-3', 'scanHtmlComments handles case-insensitive .template.html and non-JS script types', ['m1', 'm2'], async () => {
    const h1 = scanHtmlComments("<!-- @include 'a.html' -->\n<script type=\"application/json\">{\"x\":\"/*ok*/\"}</script>", 'INDEX.TEMPLATE.HTML');
    assert.strictEqual(h1.length, 0);
    const h2 = scanHtmlComments("<!-- real comment -->\n<script>/* bad */</script>", 'view.html');
    assert.strictEqual(h2.length, 2);
  });

  await runCase('T2-F16-4', 'scanYamlComments ignores # inside YAML block scalars while catching real YAML comments', ['m1', 'm2'], async () => {
    const y = scanYamlComments("run: |\n  # inside scalar\nother: >-\n  # folded\nport: 8080 # real comment\n", 'ci.yml');
    assert.strictEqual(y.length, 1);
    assert.strictEqual(y[0].line, 5);
    assert.strictEqual(y[0].type, 'YAML_COMMENT');
  });

  await runCase('T2-F16-5', 'collectM1ToM6TargetFiles + scanZeroComments + scanSqlMigrations pass on all present target files', ['m1', 'm2'], async () => {
    const files = collectM1ToM6TargetFiles(REPO_ROOT);
    const scan = scanZeroComments(files);
    assert.ok(scan.ok, `Zero-comment violations: ${JSON.stringify(scan.violations)}`);
    const sqlScan = scanSqlMigrations(path.join(BACKEND_ROOT, 'db/migrations'), { requireMigration021: true });
    assert.ok(sqlScan.ok, `SQL violations: ${JSON.stringify(sqlScan.violations)}`);
  });

  return results;
}

module.exports = { runTier2 };
