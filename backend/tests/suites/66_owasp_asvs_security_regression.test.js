const jwt = require('jsonwebtoken');
const { describe, it, expect } = require('../test-framework');
const { securityHeaders } = require('../../middleware/securityHeaders');
const { validateRulePayload } = require('../../modules/alerts/alert.metrics.ssot');
const { escapeHtml } = require('../../services/emailService');
const { userRateLimiter, authAttemptBucket } = require('../../middleware/userRateLimiter');

function makeRes() {
  const res = {
    statusCode: 200,
    headers: {},
    body: null,
    locals: {},
    setHeader(k, v) { this.headers[k] = v; },
    status(c) { this.statusCode = c; return this; },
    json(p) { this.body = p; return this; }
  };
  return res;
}

describe('Suite 66: OWASP ASVS Security Regression (IDOR, JWT Revoke, CSRF, CSP, XSS/SQLi, Rate-Limit)', () => {
  it('66.1 Blocks cross-tenant IDOR on GET /api/farms/:id/iot-data (403) and auditor_readonly rule writes (403)', async () => {
    const dbPath = require.resolve('../../config/db');
    const authMwPath = require.resolve('../../middleware/auth');
    const farmsPath = require.resolve('../../routes/farms');
    const notifPath = require.resolve('../../routes/notifications');
    const orig = { db: require.cache[dbPath], mw: require.cache[authMwPath], farms: require.cache[farmsPath], notif: require.cache[notifPath] };
    try {
      let activeUser = { id: 222, role: 'user', sub_role: 'farm_owner', farm_id: 20 };
      const mockPool = {
        async query(sql, params = []) {
          const s = String(sql).replace(/\s+/g, ' ').trim();
          if (s.includes('FROM farms WHERE id = $1')) return { rows: [{ id: Number(params[0]), user_id: 111 }] };
          if (s.includes('FROM user_alert_rules')) return { rows: [{ id: 5, user_id: 111, farm_id: 10 }] };
          return { rows: [] };
        }
      };
      mockPool.readPool = mockPool;
      require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: mockPool };
      require.cache[authMwPath] = { id: authMwPath, filename: authMwPath, loaded: true, exports: (req, _res, next) => { req.user = { ...activeUser }; next(); } };
      delete require.cache[farmsPath];
      delete require.cache[notifPath];
      const farmsRouter = require('../../routes/farms');
      const notifRouter = require('../../routes/notifications');

      const invokeRoute = (router, method, routePath, params, body = {}) => {
        const layer = router.stack.find((l) => l.route && l.route.path === routePath && l.route.methods[method]);
        const handlers = layer.route.stack.map((s) => s.handle);
        return new Promise((resolve, reject) => {
          const req = { method: method.toUpperCase(), path: routePath, params, query: {}, headers: {}, body, ip: '127.0.0.1', app: { get: () => null } };
          const res = makeRes();
          res.json = (p) => { res.body = p; resolve({ status: res.statusCode, body: p }); return res; };
          let i = 0;
          const next = (err) => { if (err) return reject(err); const h = handlers[i++]; if (!h) return resolve({ status: res.statusCode, body: res.body }); Promise.resolve(h(req, res, next)).catch(reject); };
          next();
        });
      };

      const idorRes = await invokeRoute(farmsRouter, 'get', '/:id/iot-data', { id: '10' });
      expect(idorRes.status).toBe(403);
      expect(idorRes.body.code).toBe('FARM_ACCESS_DENIED');

      activeUser = { id: 333, role: 'user', sub_role: 'auditor_readonly', farm_id: 10, parent_user_id: 111 };
      const roRes = await invokeRoute(notifRouter, 'put', '/rules/:id', { id: '5' }, { title: 'Hacked' });
      expect(roRes.status).toBe(403);
    } finally {
      if (orig.db) require.cache[dbPath] = orig.db; else delete require.cache[dbPath];
      if (orig.mw) require.cache[authMwPath] = orig.mw; else delete require.cache[authMwPath];
      if (orig.farms) require.cache[farmsPath] = orig.farms; else delete require.cache[farmsPath];
      if (orig.notif) require.cache[notifPath] = orig.notif; else delete require.cache[notifPath];
    }
  });

  it('66.2 Rejects revoked JWT (stale token_version) with 401 TOKEN_REVOKED', async () => {
    const prevSecret = process.env.JWT_SECRET;
    process.env.JWT_SECRET = process.env.JWT_SECRET || 'suite66_owasp_asvs_secret_32chars_min';
    const dbPath = require.resolve('../../config/db');
    const authMwPath = require.resolve('../../middleware/auth');
    const authSessPath = require.resolve('../../services/authSession.service');
    const orig = { db: require.cache[dbPath], mw: require.cache[authMwPath], sess: require.cache[authSessPath] };
    try {
      require.cache[dbPath] = {
        id: dbPath,
        filename: dbPath,
        loaded: true,
        exports: { async query() { return { rows: [{ id: 88801, email: 'u@t.vn', role: 'user', sub_role: 'farm_owner', full_name: 'U', farm_id: 1, token_version: 2 }] }; } }
      };
      delete require.cache[authSessPath];
      delete require.cache[authMwPath];
      const authMiddleware = require('../../middleware/auth');
      const staleJwt = jwt.sign({ id: 88801, role: 'user', tv: 1 }, process.env.JWT_SECRET, { expiresIn: '1h' });
      const res = makeRes();
      let nextCalled = false;
      await authMiddleware({ method: 'GET', headers: { authorization: `Bearer ${staleJwt}` } }, res, () => { nextCalled = true; });
      expect(nextCalled).toBe(false);
      expect(res.statusCode).toBe(401);
      expect(res.body.code).toBe('TOKEN_REVOKED');
    } finally {
      if (prevSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = prevSecret;
      if (orig.db) require.cache[dbPath] = orig.db; else delete require.cache[dbPath];
      if (orig.mw) require.cache[authMwPath] = orig.mw; else delete require.cache[authMwPath];
      if (orig.sess) require.cache[authSessPath] = orig.sess; else delete require.cache[authSessPath];
    }
  });

  it('66.3 Enforces double-submit X-CSRF-Token on cookie-authenticated Admin mutations (403 CSRF_TOKEN_INVALID)', async () => {
    const prevSecret = process.env.JWT_SECRET;
    process.env.JWT_SECRET = process.env.JWT_SECRET || 'suite66_owasp_asvs_secret_32chars_min';
    const dbPath = require.resolve('../../config/db');
    const authMwPath = require.resolve('../../middleware/auth');
    const authSessPath = require.resolve('../../services/authSession.service');
    const orig = { db: require.cache[dbPath], mw: require.cache[authMwPath], sess: require.cache[authSessPath] };
    try {
      require.cache[dbPath] = {
        id: dbPath,
        filename: dbPath,
        loaded: true,
        exports: { async query() { return { rows: [{ id: 88802, email: 'adm@t.vn', role: 'admin', sub_role: 'farm_owner', full_name: 'Adm', farm_id: null, token_version: 1 }] }; } }
      };
      delete require.cache[authSessPath];
      delete require.cache[authMwPath];
      const authMiddleware = require('../../middleware/auth');
      const admJwt = jwt.sign({ id: 88802, role: 'admin', tv: 1 }, process.env.JWT_SECRET, { expiresIn: '30m' });

      const badRes = makeRes();
      await authMiddleware({ method: 'POST', headers: { cookie: `pb_admin_session=${admJwt}; pb_csrf=good-csrf`, 'x-csrf-token': 'wrong-csrf' } }, badRes, () => {});
      expect(badRes.statusCode).toBe(403);
      expect(badRes.body.code).toBe('CSRF_TOKEN_INVALID');

      const okRes = makeRes();
      let okNext = false;
      await authMiddleware({ method: 'POST', headers: { cookie: `pb_admin_session=${admJwt}; pb_csrf=good-csrf`, 'x-csrf-token': 'good-csrf' } }, okRes, () => { okNext = true; });
      expect(okNext).toBe(true);
    } finally {
      if (prevSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = prevSecret;
      if (orig.db) require.cache[dbPath] = orig.db; else delete require.cache[dbPath];
      if (orig.mw) require.cache[authMwPath] = orig.mw; else delete require.cache[authMwPath];
      if (orig.sess) require.cache[authSessPath] = orig.sess; else delete require.cache[authSessPath];
    }
  });

  it('66.4 Emits strict CSP header and blocks XSS & SQLi-style operator injection', () => {
    const res = makeRes();
    securityHeaders({ secure: true, headers: {} }, res, () => {});
    const csp = res.headers['Content-Security-Policy'] || '';
    expect(csp.includes("default-src 'self'") && csp.includes("frame-ancestors 'self'") && csp.includes("object-src 'none'")).toBe(true);
    expect(csp.includes('unsafe-eval')).toBe(false);
    expect(escapeHtml('<script>alert(1)</script>').includes('<script>')).toBe(false);
    expect(validateRulePayload({ title: 'T', action_recommendation: 'A', metric_key: 'soil_ph', operator: "' OR 1=1--", threshold_value: 6 }).ok).toBe(false);
  });

  it('66.5 Triggers 429 AUTH_RATE_LIMIT_EXCEEDED when auth attempts exceed threshold', () => {
    const testIp = '10.66.66.66';
    authAttemptBucket.delete(`ip:${testIp}`);
    try {
      let lastRes = null;
      for (let i = 0; i < 26; i++) {
        lastRes = makeRes();
        userRateLimiter({ originalUrl: '/api/auth/login', ip: testIp, headers: {} }, lastRes, () => {});
      }
      expect(lastRes.statusCode).toBe(429);
      expect(lastRes.body.code).toBe('AUTH_RATE_LIMIT_EXCEEDED');
    } finally {
      authAttemptBucket.delete(`ip:${testIp}`);
    }
  });
});
