const fs = require('fs');
const path = require('path');
const { describe, it, expect } = require('../test-framework');

const rootDir = path.resolve(__dirname, '../../..');
const backendDir = path.join(rootDir, 'backend');

describe('Suite 52: CSP Nonce, Chaos Queue Resilience, Alertmanager Ops & Mobile A11y Gate', () => {
  it('52.1 [CSP-NONCE] Generates unique CSP nonces, drops unsafe-inline in strict script-src & attaches res.locals.cspNonce', () => {
    const sec = require(path.join(backendDir, 'middleware/securityHeaders.js'));
    const n1 = sec.generateCspNonce();
    const n2 = sec.generateCspNonce();
    expect(typeof n1 === 'string' && n1.length >= 20).toBe(true);
    expect(n1 === n2).toBe(false);

    const strictHeader = sec.buildCspHeader({ strict: true, nonce: n1 });
    expect(strictHeader.includes(`'nonce-${n1}'`)).toBe(true);
    expect(strictHeader.includes("script-src 'self' 'unsafe-inline'")).toBe(false);

    const req = { secure: true, headers: {} };
    const headers = {};
    const res = {
      locals: {},
      setHeader(k, v) { headers[k] = v; }
    };
    let nextCalled = false;
    sec.securityHeaders(req, res, () => { nextCalled = true; });
    expect(nextCalled).toBe(true);
    expect(typeof res.locals.cspNonce === 'string' && res.locals.cspNonce.length >= 20).toBe(true);
    expect(Boolean(headers['Content-Security-Policy'])).toBe(true);
  });

  it('52.2 [CHAOS-QUEUE] Falls back cleanly to in-memory stream and delivers 100% when Redis fails', async () => {
    const { DistributedQueueService } = require(path.join(backendDir, 'services/queueService.js'));
    const q = new DistributedQueueService();
    q.shutdown();

    const handled = [];
    q.registerWorker('chaos.outage_test', async (payload) => {
      handled.push(payload.seq);
    });

    const failingRedis = {
      status: 'ready',
      async xadd() {
        throw new Error('ECONNREFUSED');
      }
    };

    await q.publish('chaos.outage_test', { seq: 1 }, {}, failingRedis);
    await q.publish('chaos.outage_test', { seq: 2 }, {}, failingRedis);
    await q.processInMemoryStreams();

    expect(handled).toEqual([1, 2]);
    expect(q.metrics.processed).toBe(2);
  });

  it('52.3 [OPS-ALERT-CI] Alertmanager routing, Prometheus alerting target, CI IoT E2E gate & jsconfig exist', () => {
    const am = fs.readFileSync(path.join(rootDir, 'monitoring/alertmanager.yml'), 'utf8');
    const prom = fs.readFileSync(path.join(rootDir, 'monitoring/prometheus.yml'), 'utf8');
    const ci = fs.readFileSync(path.join(rootDir, '.github/workflows/ci-quality-gate.yml'), 'utf8');
    const jsconfig = JSON.parse(fs.readFileSync(path.join(backendDir, 'jsconfig.json'), 'utf8'));

    expect(am.includes('critical-ops') && am.includes('smtp.gmail.com:587')).toBe(true);
    expect(prom.includes('alertmanagers:') && prom.includes('alert_rules.yml')).toBe(true);
    expect(ci.includes('npm run test:e2e:iot')).toBe(true);
    expect(jsconfig.compilerOptions && jsconfig.compilerOptions.target === 'ES2022').toBe(true);
  });

  it('52.4 [FRONTEND-A11Y-MOBILE] Design tokens enforce system-ui + reduced-motion & Playwright covers 375px + A11y', () => {
    const tokens = fs.readFileSync(path.join(rootDir, 'frontend/assets/css/tokens.css'), 'utf8');
    const pw = fs.readFileSync(path.join(backendDir, 'tests/e2e/playwright-portals.e2e.js'), 'utf8');

    expect(tokens.includes('system-ui') && tokens.includes('prefers-reduced-motion: reduce')).toBe(true);
    expect(pw.includes('375') && pw.includes("reducedMotion: 'reduce'") && pw.includes('scrollWidth')).toBe(true);
  });
});
