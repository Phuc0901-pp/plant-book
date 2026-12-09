const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { describe, it, expect } = require('../test-framework');

const rootDir = path.resolve(__dirname, '../../..');

function walkFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, out);
    else out.push(full);
  }
  return out;
}

function withMockedAuthRouter(fn) {
  const dbPath = require.resolve('../../config/db');
  const redisPath = require.resolve('../../config/redis');
  const authMwPath = require.resolve('../../middleware/auth');
  const auditPath = require.resolve('../../services/auditLogger');
  const authRoutePath = require.resolve('../../routes/auth');
  const orig = {
    db: require.cache[dbPath],
    redis: require.cache[redisPath],
    mw: require.cache[authMwPath],
    audit: require.cache[auditPath],
    route: require.cache[authRoutePath]
  };
  return async () => {
    const users = [];
    const auditLogs = [];
    let currentUser = { id: 10, role: 'user', email: 'farmer@tanbaocorp.vn' };
    try {
      const mockPool = {
        async query(sql, params = []) {
          const s = String(sql).replace(/\s+/g, ' ').trim();
          if (s.startsWith('SELECT id, approved FROM users')) {
            const hit = users.find((u) => u.phone === params[0] || u.email === params[1]);
            return { rows: hit ? [{ id: hit.id, approved: hit.approved }] : [] };
          }
          if (s.startsWith('INSERT INTO users')) {
            const row = { id: users.length + 100, email: params[0], password_hash: params[1], full_name: params[2], role: 'user', phone: params[3], approved: true, token_version: 1, account_tier: 'normal', created_at: new Date().toISOString() };
            users.push(row);
            return { rows: [{ ...row }] };
          }
          if (s.startsWith('UPDATE users SET consent_accepted_at')) {
            const u = users.find((x) => x.id === params[1]);
            if (u) { u.consent_accepted_at = new Date().toISOString(); u.consent_version = params[0]; }
            return { rows: [] };
          }
          if (s.startsWith('SELECT id, email, phone, password_hash, role FROM users')) {
            const u = users.find((x) => x.id === params[0]);
            return { rows: u ? [{ ...u }] : [] };
          }
          if (s.startsWith('UPDATE users SET approved = false, token_version')) {
            const uid = params.length === 2 ? params[1] : params[0];
            const u = users.find((x) => x.id === uid);
            if (u) { u.approved = false; u.token_version = (u.token_version || 1) + 1; u.deletion_requested_at = new Date().toISOString(); }
            return { rows: [] };
          }
          return { rows: [] };
        }
      };
      require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: mockPool };
      require.cache[redisPath] = { id: redisPath, filename: redisPath, loaded: true, exports: { delCacheByPattern: async () => 0, isRedisConnected: () => false, getCache: async () => null, setCache: async () => {}, deleteCache: async () => {} } };
      require.cache[authMwPath] = { id: authMwPath, filename: authMwPath, loaded: true, exports: (req, _res, next) => { req.user = { ...currentUser }; next(); } };
      require.cache[auditPath] = { id: auditPath, filename: auditPath, loaded: true, exports: { logAudit: async (entry) => { auditLogs.push(entry); return auditLogs.length; } } };
      delete require.cache[authRoutePath];
      const authRouter = require('../../routes/auth');
      const invoke = (method, routePath, body) => {
        const layer = authRouter.stack.find((l) => l.route && l.route.path === routePath && l.route.methods[method]);
        const handlers = layer.route.stack.map((s) => s.handle);
        return new Promise((resolve, reject) => {
          const req = { method: method.toUpperCase(), path: routePath, headers: {}, body, ip: '127.0.0.1', app: { get: () => null } };
          const res = { statusCode: 200, status(c) { this.statusCode = c; return this; }, json(p) { resolve({ status: this.statusCode, body: p }); return this; }, clearCookie() {} };
          let idx = 0;
          const next = (err) => {
            if (err) return reject(err);
            const h = handlers[idx++];
            if (!h) return resolve({ status: res.statusCode, body: null });
            Promise.resolve(h(req, res, next)).catch(reject);
          };
          next();
        });
      };
      await fn({ users, auditLogs, invoke, setCurrentUser: (u) => { currentUser = u; } });
    } finally {
      if (orig.db) require.cache[dbPath] = orig.db; else delete require.cache[dbPath];
      if (orig.redis) require.cache[redisPath] = orig.redis; else delete require.cache[redisPath];
      if (orig.mw) require.cache[authMwPath] = orig.mw; else delete require.cache[authMwPath];
      if (orig.audit) require.cache[auditPath] = orig.audit; else delete require.cache[auditPath];
      if (orig.route) require.cache[authRoutePath] = orig.route; else delete require.cache[authRoutePath];
    }
  };
}

describe('Suite 62: Legal Compliance (Decree 13/2023/ND-CP) & Account Deletion', () => {
  it('62.1 Removes unverified certification claims across user web, public pages & mobile app', () => {
    const targets = ['frontend/user/src', 'frontend/public', 'mobile_app/lib'].map((d) => path.join(rootDir, d));
    const forbidden = ['VietGAP 100%', 'Chuẩn bảo mật ISO/IEC 27001', 'đạt chuẩn VietGAP'];
    for (const dir of targets) {
      for (const file of walkFiles(dir)) {
        const content = fs.readFileSync(file, 'utf8');
        for (const phrase of forbidden) expect(content.includes(phrase)).toBe(false);
      }
    }
  });

  it('62.2 Serves privacy.html & terms.html with Decree 13/2023/ND-CP, u044 & clean user index.html', () => {
    const privacyPath = path.join(rootDir, 'frontend/public/privacy.html');
    const termsPath = path.join(rootDir, 'frontend/public/terms.html');
    const userIndexPath = path.join(rootDir, 'frontend/user/index.html');
    expect(fs.existsSync(privacyPath)).toBe(true);
    expect(fs.existsSync(termsPath)).toBe(true);
    expect(fs.readFileSync(privacyPath, 'utf8').includes('13/2023/NĐ-CP')).toBe(true);
    expect(fs.readFileSync(termsPath, 'utf8').includes('GS1')).toBe(true);
    for (const p of [privacyPath, termsPath]) {
      const html = fs.readFileSync(p, 'utf8');
      expect(html.includes('u044')).toBe(true);
    }
    if (fs.existsSync(userIndexPath)) expect(fs.readFileSync(userIndexPath, 'utf8').includes('<!--')).toBe(false);
  });

  it('62.3 POST /register rejects consent_accepted=false (400) and records consent when true', withMockedAuthRouter(async ({ users, auditLogs, invoke }) => {
    const denied = await invoke('post', '/register', { phone: '0909111222', password: 'Password@123', consent_accepted: false });
    expect(denied.status).toBe(400);
    const ok = await invoke('post', '/register', { phone: '0909111333', password: 'Password@123', full_name: 'Nong Ho A', consent_accepted: true, consent_version: '2026-12-v1' });
    expect([200, 201].includes(ok.status)).toBe(true);
    expect(users.length).toBe(1);
    expect(users[0].consent_version).toBe('2026-12-v1');
    expect(auditLogs.some((a) => a.actionType === 'LEGAL_CONSENT_ACCEPTED')).toBe(true);
  }));

  it('62.4 POST /delete-account validates XOA, password, blocks admin (403), and revokes farmer session', withMockedAuthRouter(async ({ users, auditLogs, invoke, setCurrentUser }) => {
    const hash = await bcrypt.hash('FarmerPass@2026', 6);
    users.push({ id: 201, email: '0901234567@farmer.tanbaocorp.vn', phone: '0901234567', password_hash: hash, role: 'user', approved: true, token_version: 1 });
    setCurrentUser({ id: 201, role: 'user', email: '0901234567@farmer.tanbaocorp.vn' });
    expect((await invoke('post', '/delete-account', { password: 'FarmerPass@2026', confirm_text: 'KHONG' })).status).toBe(400);
    expect((await invoke('post', '/delete-account', { password: 'WrongPassword', confirm_text: 'XOA' })).status).toBe(401);
    setCurrentUser({ id: 1, role: 'admin', email: 'admin@tanbaocorp.vn' });
    expect((await invoke('post', '/delete-account', { password: 'FarmerPass@2026', confirm_text: 'XOA' })).status).toBe(403);
    setCurrentUser({ id: 201, role: 'user', email: '0901234567@farmer.tanbaocorp.vn' });
    const deleted = await invoke('post', '/delete-account', { password: 'FarmerPass@2026', confirm_text: 'XOA', reason: 'Ngung su dung' });
    expect(deleted.status).toBe(200);
    expect(deleted.body.success).toBe(true);
    expect(users[0].approved).toBe(false);
    expect(users[0].token_version).toBe(2);
    expect(auditLogs.some((a) => a.actionType === 'ACCOUNT_DELETION_REQUESTED')).toBe(true);
  }));
});
