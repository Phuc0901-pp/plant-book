const fs = require('fs');
const path = require('path');
const http = require('http');
const { describe, test, assert } = require('../test-framework');
const {
  buildModuleAad,
  normalizeHeadersList,
  headersListToObject,
  encryptModuleHeaders,
  decryptModuleHeaders,
  maskHeadersPreview,
  encryptRequestBody,
  decryptRequestBody,
  redactSecrets
} = require('../../services/iotModuleCrypto');
const {
  isBlockedIp,
  validateOutboundUrl,
  safeFetch
} = require('../../services/iotSsrfGuard');
const { decryptField, VAULT_V2_PREFIX } = require('../../utils/cryptoVault');
const { HKDF_DOMAINS } = require('../../constants/security.constants');
const { securityHeaders } = require('../../middleware/securityHeaders');

describe('Suite 43: M1 IoT Module Schema, Crypto, OWASP SSRF Guard & Security Headers', () => {
  const repoRoot = path.resolve(__dirname, '../../..');
  const testRing = {
    activeKid: 'k1',
    keys: {
      k1: 'master-key-k1-tanbao-iot-module-m1-32bytes!'
    }
  };

  test('43.1 F1: 021_iot_module_integrations.sql & init.js schema parity and zero-comment SQL guard', () => {
    const sqlPath = path.join(repoRoot, 'backend/db/migrations/021_iot_module_integrations.sql');
    const initPath = path.join(repoRoot, 'backend/db/init.js');
    const sql = fs.readFileSync(sqlPath, 'utf8');
    const initJs = fs.readFileSync(initPath, 'utf8');

    const lines = sql.split(/\r?\n/);
    assert.strictEqual(lines[0], '-- +migrate Up');
    const restSql = lines.slice(1).join('\n');
    assert.strictEqual(restSql.includes('--'), false);
    assert.strictEqual(restSql.includes('/*'), false);
    assert.strictEqual(/\bBEGIN\s*;/i.test(sql), false);
    assert.strictEqual(/\bCOMMIT\s*;/i.test(sql), false);

    assert.ok(sql.includes('CREATE TABLE IF NOT EXISTS public.farm_iot_modules'));
    assert.ok(sql.includes('idx_farm_iot_modules_farm_active'));
    assert.ok(sql.includes('ALTER TABLE public.farm_iot_sensors'));
    assert.ok(sql.includes('normalized_readings'));
    assert.ok(sql.includes('device_meta'));
    assert.ok(sql.includes('source_module_id'));
    assert.ok(sql.includes("rolname = 'plantbook_app'"));
    assert.ok(sql.includes('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.farm_iot_modules TO plantbook_app'));
    assert.ok(sql.includes('GRANT USAGE, SELECT ON SEQUENCE public.farm_iot_modules_id_seq TO plantbook_app'));

    const devicesIdx = initJs.indexOf('CREATE TABLE IF NOT EXISTS devices');
    const modulesIdx = initJs.indexOf('CREATE TABLE IF NOT EXISTS farm_iot_modules');
    assert.ok(devicesIdx > -1);
    assert.ok(modulesIdx > devicesIdx);
    assert.ok(initJs.includes('idx_farm_iot_modules_farm_active'));
    assert.ok(initJs.includes('ADD COLUMN IF NOT EXISTS normalized_readings'));
    assert.ok(initJs.includes('ADD COLUMN IF NOT EXISTS device_meta'));
    assert.ok(initJs.includes('ADD COLUMN IF NOT EXISTS source_module_id'));
  });

  test('43.2 F2: iotModuleCrypto encrypts headers with AES-256-GCM v2 & farm AAD and blocks tampering', () => {
    const normalized = normalizeHeadersList([
      { key: 'X-Api-Key\r\n', value: 'old-key' },
      { name: 'x-api-key', value: 'super-secret-value-9876\n' },
      { key: 'Authorization', value: 'Bearer token-alpha-1234' },
      { key: '   ', value: 'ignored' }
    ]);
    assert.strictEqual(normalized.length, 2);
    assert.strictEqual(normalized[0].key, 'x-api-key');
    assert.strictEqual(normalized[0].value, 'super-secret-value-9876');
    assert.strictEqual(normalized[1].key, 'Authorization');
    assert.strictEqual(normalized[1].value, 'Bearer token-alpha-1234');

    const obj = headersListToObject(normalized);
    assert.strictEqual(obj['x-api-key'], 'super-secret-value-9876');
    assert.strictEqual(obj.Authorization, 'Bearer token-alpha-1234');

    const encrypted = encryptModuleHeaders(normalized, 101, { keyRing: testRing });
    assert.ok(encrypted.startsWith(VAULT_V2_PREFIX + 'k1:'));
    assert.strictEqual(encrypted.includes('super-secret-value-9876'), false);
    assert.strictEqual(encrypted.includes('token-alpha-1234'), false);

    const directDecrypt = decryptField(encrypted, {
      domain: HKDF_DOMAINS.CONFIG,
      aad: 'farm_iot_modules:101',
      keyRing: testRing
    });
    assert.strictEqual(JSON.parse(directDecrypt)[0].value, 'super-secret-value-9876');

    const decrypted = decryptModuleHeaders(encrypted, 101, { keyRing: testRing });
    assert.deepStrictEqual(decrypted, normalized);

    assert.throws(
      () => decryptModuleHeaders(encrypted, 102, { keyRing: testRing }),
      /VAULT_TAMPERED_OR_INVALID_KEY/
    );

    const parts = encrypted.split(':');
    parts[6] = (parts[6][0] === 'A' ? 'B' : 'A') + parts[6].slice(1);
    assert.throws(
      () => decryptModuleHeaders(parts.join(':'), 101, { keyRing: testRing }),
      /VAULT_TAMPERED_OR_INVALID_KEY/
    );

    assert.throws(
      () => decryptModuleHeaders('plaintext-not-encrypted', 101, { keyRing: testRing }),
      /VAULT_TAMPERED_OR_INVALID_KEY/
    );

    assert.throws(() => buildModuleAad(''), /INVALID_MODULE_FARM_ID/);
    assert.strictEqual(encryptModuleHeaders([], 101, { keyRing: testRing }), '');
    assert.deepStrictEqual(decryptModuleHeaders('', 101, { keyRing: testRing }), []);
  });

  test('43.3 F2: maskHeadersPreview, request body encryption, and redactSecrets protect secrets', () => {
    const masked = maskHeadersPreview([
      { key: 'X-Long-Key', value: 'secret-token-9988' },
      { key: 'X-Short-Key', value: '123456' },
      { key: 'X-Empty-Key', value: '' }
    ]);
    assert.deepStrictEqual(masked, [
      { key: 'X-Long-Key', value_masked: '••••9988', has_value: true },
      { key: 'X-Short-Key', value_masked: '••••', has_value: true },
      { key: 'X-Empty-Key', value_masked: '', has_value: false }
    ]);
    assert.strictEqual(JSON.stringify(masked).includes('secret-token-9988'), false);
    assert.strictEqual(JSON.stringify(masked).includes('123456'), false);

    const bodyPayload = { device_id: 'dev_01', token: 'body-secret-xyz' };
    const encBody = encryptRequestBody(bodyPayload, 205, { keyRing: testRing });
    assert.ok(encBody.startsWith(VAULT_V2_PREFIX));
    assert.strictEqual(encBody.includes('body-secret-xyz'), false);
    assert.strictEqual(decryptRequestBody(encBody, 205, { keyRing: testRing }), JSON.stringify(bodyPayload));

    assert.throws(
      () => decryptRequestBody(encBody, 206, { keyRing: testRing }),
      /VAULT_TAMPERED_OR_INVALID_KEY/
    );

    const headerEnc = encryptModuleHeaders({ 'X-Key': 'abc' }, 205, { keyRing: testRing });
    assert.throws(
      () => decryptRequestBody(headerEnc, 205, { keyRing: testRing }),
      /VAULT_TAMPERED_OR_INVALID_KEY/
    );

    const rawLog = 'Request failed to https://admin:toppass@api.example.com/pull?api_key=querySecret99&ok=1 with Authorization: Bearer jwt.token.sig and secret=my+secret/val&enc=my%2Bsecret%2Fval';
    const redacted = redactSecrets(rawLog, ['my+secret/val']);
    assert.strictEqual(redacted.includes('toppass'), false);
    assert.strictEqual(redacted.includes('querySecret99'), false);
    assert.strictEqual(redacted.includes('jwt.token.sig'), false);
    assert.strictEqual(redacted.includes('my+secret/val'), false);
    assert.strictEqual(redacted.includes('my%2Bsecret%2Fval'), false);
    assert.ok(redacted.includes('&ok=1'));
  });

  test('43.4 F3: isBlockedIp blocks private/loopback/link-local/metadata/CGNAT/IPv6/hex-mapped IPs', () => {
    const blocked = [
      '', null, undefined, 'not-an-ip', 'fe80::1%eth0',
      '0.0.0.0', '10.0.0.1', '100.64.0.1', '127.0.0.1', '169.254.169.254',
      '172.16.0.1', '172.31.255.254', '192.0.0.1', '192.0.2.1', '192.88.99.1',
      '192.168.1.10', '198.18.0.1', '198.51.100.1', '203.0.113.1', '224.0.0.1', '240.0.0.1',
      '::', '::1', 'fc00::1', 'fd12:3456::1', 'fe80::1', 'fec0::1', 'ff02::1',
      '2001::1', '2001:db8::1', '2002::1', '100::1', '64:ff9b::1',
      '::ffff:127.0.0.1', '::ffff:7f00:1', '::ffff:169.254.169.254', '::ffff:a9fe:a9fe',
      '::ffff:10.0.0.1', '::ffff:a00:1'
    ];
    for (const ip of blocked) {
      assert.strictEqual(isBlockedIp(ip), true, `Expected IP to be blocked: ${String(ip)}`);
    }

    const allowed = ['8.8.8.8', '93.184.216.34', '1.1.1.1', '2606:4700:4700::1111', '::ffff:93.184.216.34'];
    for (const ip of allowed) {
      assert.strictEqual(isBlockedIp(ip), false, `Expected public IP to be allowed: ${ip}`);
    }
  });

  test('43.5 F3: validateOutboundUrl enforces scheme, credentials, hostnames, obfuscated IPs, ports & DNS', async () => {
    const expectSsrf = async (url, opts) => {
      let failed = false;
      try {
        await validateOutboundUrl(url, opts);
      } catch (err) {
        failed = err && err.code === 'SSRF_BLOCKED';
      }
      assert.strictEqual(failed, true, `Expected SSRF_BLOCKED for ${url}`);
    };

    await expectSsrf('file:///etc/passwd', {});
    await expectSsrf('ftp://example.com/file', {});
    await expectSsrf('javascript:alert(1)', {});
    await expectSsrf('http://example.com/api', { env: { IOT_ALLOW_HTTP: 'false', IOT_SSRF_STRICT: 'true' } });
    await expectSsrf('https://user:pass@example.com/api', {});
    await expectSsrf('https://localhost/api', {});
    await expectSsrf('https://localhost./api', {});
    await expectSsrf('https://sensor.local/api', {});
    await expectSsrf('https://metadata.google.internal/computeMetadata/v1/', {});
    await expectSsrf('https://host.docker.internal/api', {});
    await expectSsrf('https://redis/api', {});
    await expectSsrf('https://example.com:8443/api', { env: { IOT_SSRF_STRICT: 'true' } });
    await expectSsrf('http://0177.0.0.1/api', { allowHttp: true });
    await expectSsrf('http://0x7f000001/api', { allowHttp: true });
    await expectSsrf('http://2130706433/api', { allowHttp: true });
    await expectSsrf('http://[::ffff:127.0.0.1]/api', { allowHttp: true });
    await expectSsrf('https://127.0.0.1/api', { allowPrivateInTests: true, env: { NODE_ENV: 'production' } });

    await expectSsrf('https://dual-dns.example.com/api', {
      dnsLookup: async () => [
        { address: '93.184.216.34', family: 4 },
        { address: '127.0.0.1', family: 4 }
      ]
    });

    const okRes = await validateOutboundUrl('https://api.example.com/v1/devices', {
      dnsLookup: async () => [{ address: '93.184.216.34', family: 4 }]
    });
    assert.strictEqual(okRes.valid, true);
    assert.strictEqual(okRes.pinnedAddress, '93.184.216.34');
    assert.strictEqual(okRes.port, 443);
  });

  test('43.6 F3: safeFetch pins DNS, blocks SSRF redirects, strips cross-origin auth headers, and enforces size/timeout', async () => {
    let targetServer;
    let redirectServer;
    try {
      let lastSeenHeaders = null;
      let lastMethod = null;
      let lastBody = '';

      targetServer = http.createServer((req, res) => {
        lastSeenHeaders = req.headers;
        lastMethod = req.method;
        const chunks = [];
        req.on('data', (c) => chunks.push(c));
        req.on('end', () => {
          lastBody = Buffer.concat(chunks).toString('utf8');
          if (req.url === '/ok') {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: true, method: req.method, body: lastBody }));
            return;
          }
          if (req.url === '/large') {
            res.writeHead(200, { 'Content-Type': 'text/plain' });
            res.end('A'.repeat(2048));
            return;
          }
          if (req.url === '/slow') {
            setTimeout(() => {
              if (!res.writableEnded) {
                res.writeHead(200, { 'Content-Type': 'text/plain' });
                res.end('slow');
              }
            }, 400);
            return;
          }
          res.writeHead(404);
          res.end('not found');
        });
      });

      await new Promise((resolve) => targetServer.listen(0, '127.0.0.1', resolve));
      const targetPort = targetServer.address().port;

      redirectServer = http.createServer((req, res) => {
        if (req.url === '/to-meta') {
          res.writeHead(302, { Location: 'http://169.254.169.254/latest/meta-data/' });
          res.end();
          return;
        }
        if (req.url === '/to-target') {
          res.writeHead(302, { Location: `http://127.0.0.1:${targetPort}/ok` });
          res.end();
          return;
        }
        if (req.url === '/loop') {
          res.writeHead(302, { Location: '/loop' });
          res.end();
          return;
        }
        res.writeHead(200);
        res.end('redirect-origin');
      });

      await new Promise((resolve) => redirectServer.listen(0, '127.0.0.1', resolve));
      const redirectPort = redirectServer.address().port;

      let lookupCalls = 0;
      const rebindDnsLookup = async () => {
        lookupCalls++;
        if (lookupCalls === 1) return [{ address: '127.0.0.1', family: 4 }];
        return [{ address: '169.254.169.254', family: 4 }];
      };

      const postRes = await safeFetch(`http://rebind-test.example.com:${targetPort}/ok`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Api-Key': 'secret-1' },
        body: JSON.stringify({ ping: 1 }),
        allowHttp: true,
        allowPrivateInTests: true,
        dnsLookup: rebindDnsLookup
      });
      assert.strictEqual(postRes.status, 200);
      assert.strictEqual(lookupCalls, 1);
      assert.strictEqual(lastMethod, 'POST');
      assert.strictEqual(JSON.parse(postRes.bodyText).body, JSON.stringify({ ping: 1 }));

      let metaBlocked = false;
      try {
        await safeFetch(`http://127.0.0.1:${redirectPort}/to-meta`, {
          allowHttp: true,
          allowPrivateInTests: true
        });
      } catch (err) {
        metaBlocked = err.code === 'SSRF_BLOCKED';
      }
      assert.strictEqual(metaBlocked, true);

      let rejectRedirectBlocked = false;
      try {
        await safeFetch(`http://127.0.0.1:${redirectPort}/to-target`, {
          allowHttp: true,
          allowPrivateInTests: true,
          rejectRedirects: true
        });
      } catch (err) {
        rejectRedirectBlocked = err.code === 'SSRF_BLOCKED';
      }
      assert.strictEqual(rejectRedirectBlocked, true);

      let loopBlocked = false;
      try {
        await safeFetch(`http://127.0.0.1:${redirectPort}/loop`, {
          allowHttp: true,
          allowPrivateInTests: true,
          maxRedirects: 2
        });
      } catch (err) {
        loopBlocked = err.code === 'SSRF_BLOCKED';
      }
      assert.strictEqual(loopBlocked, true);

      const xOriginRes = await safeFetch(`http://127.0.0.1:${redirectPort}/to-target`, {
        allowHttp: true,
        allowPrivateInTests: true,
        headers: {
          Authorization: 'Bearer top-secret',
          'X-API-Key': 'key-123',
          Cookie: 'sid=abc',
          'X-Trace-Id': 'keep-me'
        }
      });
      assert.strictEqual(xOriginRes.status, 200);
      assert.strictEqual(lastSeenHeaders.authorization, undefined);
      assert.strictEqual(lastSeenHeaders['x-api-key'], undefined);
      assert.strictEqual(lastSeenHeaders.cookie, undefined);
      assert.strictEqual(lastSeenHeaders['x-trace-id'], 'keep-me');

      let tooLarge = false;
      try {
        await safeFetch(`http://127.0.0.1:${targetPort}/large`, {
          allowHttp: true,
          allowPrivateInTests: true,
          maxBytes: 512
        });
      } catch (err) {
        tooLarge = err.code === 'RESPONSE_TOO_LARGE';
      }
      assert.strictEqual(tooLarge, true);

      let timedOut = false;
      try {
        await safeFetch(`http://127.0.0.1:${targetPort}/slow`, {
          allowHttp: true,
          allowPrivateInTests: true,
          timeoutMs: 60
        });
      } catch (err) {
        timedOut = err.code === 'REQUEST_TIMEOUT';
      }
      assert.strictEqual(timedOut, true);
    } finally {
      if (targetServer) await new Promise((r) => targetServer.close(r));
      if (redirectServer) await new Promise((r) => redirectServer.close(r));
    }
  });

  test('43.7 F4: securityHeaders emits CSP frame-src & NAS env/compose files expose IoT Pull/SSRF vars', () => {
    const headers = {};
    const mockReq = { secure: true, headers: {} };
    const mockRes = { setHeader: (k, v) => { headers[k] = v; } };
    let nextCalled = false;
    securityHeaders(mockReq, mockRes, () => { nextCalled = true; });

    assert.strictEqual(nextCalled, true);
    assert.strictEqual(headers['X-Frame-Options'], 'SAMEORIGIN');
    assert.strictEqual(headers['X-Content-Type-Options'], 'nosniff');
    const csp = headers['Content-Security-Policy'];
    assert.ok(csp.includes("frame-src 'self' https:;"));
    assert.ok(csp.includes("frame-ancestors 'self';"));
    assert.ok(csp.includes("object-src 'none';"));
    assert.strictEqual(csp.includes('unsafe-eval'), false);

    const envExample = fs.readFileSync(path.join(repoRoot, '.env.nas.example'), 'utf8');
    const composeYml = fs.readFileSync(path.join(repoRoot, 'docker-compose.nas.yml'), 'utf8');
    for (const key of ['IOT_PULL_INTERVAL_SEC', 'IOT_SSRF_STRICT', 'IOT_ALLOW_HTTP', 'IOT_ALLOWED_HOSTS']) {
      assert.ok(envExample.includes(`${key}=`), `.env.nas.example missing ${key}`);
      assert.ok(composeYml.includes(`${key}:`), `docker-compose.nas.yml missing ${key}`);
    }
    assert.strictEqual(envExample.includes('#'), false);
    assert.strictEqual(composeYml.includes('#'), false);
  });
});
