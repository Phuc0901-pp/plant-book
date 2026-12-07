const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { describe, test, assert } = require('../test-framework');

const rootDir = path.resolve(__dirname, '../../..');

describe('Suite 39: Module 7 & 8 — Admin Cookie/CSRF Client, Smart Guard, Private Media X-Accel-Redirect & Cursor/ETag Routes', () => {
  test('39.1 Admin csrf-client.js sends credentials=include and attaches X-CSRF-Token only on mutating methods', () => {
    const csrfSrc = fs.readFileSync(path.join(rootDir, 'frontend/admin/js/core/csrf-client.js'), 'utf8');
    const sandbox = {
      document: { cookie: 'other=1; pb_csrf=csrf-token-abc-123' }
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    vm.runInContext(csrfSrc, vm.createContext(sandbox));

    assert.strictEqual(sandbox.getAdminCsrfToken(), 'csrf-token-abc-123');
    const getOpts = sandbox.buildAdminFetchOptions({ method: 'GET' }, '');
    assert.strictEqual(getOpts.credentials, 'include');
    assert.strictEqual(getOpts.headers['X-CSRF-Token'], undefined);

    const postOpts = sandbox.buildAdminFetchOptions({ method: 'POST' }, '');
    assert.strictEqual(postOpts.credentials, 'include');
    assert.strictEqual(postOpts.headers['X-CSRF-Token'], 'csrf-token-abc-123');

    const adminAuthSrc = fs.readFileSync(path.join(rootDir, 'frontend/admin/js/auth.js'), 'utf8');
    const adminAppSrc = fs.readFileSync(path.join(rootDir, 'frontend/admin/js/app.js'), 'utf8');
    assert.ok(adminAuthSrc.includes("localStorage.removeItem('pb_token')"));
    assert.ok(!adminAppSrc.includes("localStorage.setItem('pb_token'"));
  });

  test('39.2 enterprise-security-guard.js allows right-click on selected text & inputs while blocking generic prod right-click', () => {
    const guardSrc = fs.readFileSync(path.join(rootDir, 'frontend/assets/js/enterprise-security-guard.js'), 'utf8');
    const listeners = {};
    let selectionText = '';
    const sb = {
      location: { hostname: 'plantbook.tanbaocorp.vn' },
      getSelection: () => selectionText,
      document: {
        readyState: 'complete',
        addEventListener(type, fn) { listeners[type] = fn; },
        getElementById() { return null; },
        createElement() { return { style: {}, innerHTML: '' }; },
        body: { appendChild() {} }
      },
      console: { log() {} },
      setTimeout() {},
      setInterval() {}
    };
    sb.window = sb;
    vm.runInContext(guardSrc, vm.createContext(sb));

    let prevented = false;
    listeners.contextmenu({
      target: { tagName: 'DIV' },
      preventDefault() { prevented = true; },
      stopPropagation() {}
    });
    assert.strictEqual(prevented, true);

    prevented = false;
    selectionText = 'PUC-2026-001';
    const allowedSelection = listeners.contextmenu({
      target: { tagName: 'DIV' },
      preventDefault() { prevented = true; },
      stopPropagation() {}
    });
    assert.strictEqual(prevented, false);
    assert.strictEqual(allowedSelection, true);
  });

  test('39.3 routes/media.js enforces auth, blocks path traversal (400), and emits X-Accel-Redirect for Nginx offload', async () => {
    const authPath = require.resolve('../../middleware/auth');
    const mediaPath = require.resolve('../../routes/media');
    const origAuth = require.cache[authPath];
    const origMedia = require.cache[mediaPath];
    const prevAccel = process.env.ENABLE_ACCEL_REDIRECT;

    try {
      let allowAuth = false;
      require.cache[authPath] = {
        id: authPath,
        filename: authPath,
        loaded: true,
        exports: (req, res, next) => {
          if (!allowAuth) return res.status(401).json({ error: 'Unauthorized' });
          req.user = { id: 1, role: 'admin' };
          next();
        }
      };
      delete require.cache[mediaPath];
      const mediaRouter = require('../../routes/media');

      const invokeMedia = (urlPath) => new Promise((resolve, reject) => {
        const req = { method: 'GET', url: urlPath, path: urlPath, headers: {} };
        const res = {
          statusCode: 200,
          _headers: {},
          setHeader(k, v) { this._headers[k] = v; },
          status(c) { this.statusCode = c; return this; },
          json(p) { resolve({ status: this.statusCode, body: p, headers: this._headers }); },
          end() { resolve({ status: this.statusCode, body: null, headers: this._headers }); }
        };
        mediaRouter.handle(req, res, (err) => reject(err || new Error('Unhandled')));
      });

      const unauth = await invokeMedia('/private/2026/11/ab/disease.jpg');
      assert.strictEqual(unauth.status, 401);

      allowAuth = true;
      process.env.ENABLE_ACCEL_REDIRECT = 'true';

      const badPath = await invokeMedia('/private/../../.env.nas');
      assert.strictEqual(badPath.status, 400);
      assert.strictEqual(badPath.body.code, 'INVALID_STORAGE_PATH');

      const okRes = await invokeMedia('/private/2026/11/ab/disease.jpg');
      assert.strictEqual(okRes.status, 200);
      assert.strictEqual(okRes.headers['X-Accel-Redirect'], '/_internal_media/private/2026/11/ab/disease.jpg');
    } finally {
      if (origAuth) require.cache[authPath] = origAuth; else delete require.cache[authPath];
      if (origMedia) require.cache[mediaPath] = origMedia; else delete require.cache[mediaPath];
      if (prevAccel === undefined) delete process.env.ENABLE_ACCEL_REDIRECT; else process.env.ENABLE_ACCEL_REDIRECT = prevAccel;
    }
  });

  test('39.4 GET /api/plants supports Keyset Cursor Pagination and Conditional ETag 304 Not Modified', async () => {
    const dbPath = require.resolve('../../config/db');
    const authPath = require.resolve('../../middleware/auth');
    const helpersPath = require.resolve('../../routes/plants/helpers');
    const corePath = require.resolve('../../routes/plants/core.routes');
    const origDb = require.cache[dbPath];
    const origAuth = require.cache[authPath];
    const origHelpers = require.cache[helpersPath];
    const origCore = require.cache[corePath];

    try {
      const sampleRows = [
        { id: 30, tree_code: 'S03', created_at: '2026-11-30T10:00:00Z' },
        { id: 29, tree_code: 'S02', created_at: '2026-11-29T10:00:00Z' },
        { id: 28, tree_code: 'S01', created_at: '2026-11-28T10:00:00Z' }
      ];

      require.cache[dbPath] = {
        id: dbPath,
        filename: dbPath,
        loaded: true,
        exports: {
          async query(sql, params) {
            if (sql.includes('(p.created_at, p.id) <')) {
              return { rows: [sampleRows[2]] };
            }
            return { rows: sampleRows.slice(0, params[params.length - 1] || 3) };
          }
        }
      };
      require.cache[authPath] = {
        id: authPath,
        filename: authPath,
        loaded: true,
        exports: (req, _res, next) => { req.user = { id: 1, role: 'admin' }; next(); }
      };
      delete require.cache[helpersPath];
      delete require.cache[corePath];
      const coreRouter = require('../../routes/plants/core.routes');

      const invokeCore = (queryObj, hdrs = {}) => new Promise((resolve, reject) => {
        const req = { method: 'GET', url: '/', path: '/', query: queryObj, headers: hdrs, user: { id: 1, role: 'admin' } };
        const res = {
          statusCode: 200,
          _headers: {},
          setHeader(k, v) { this._headers[k] = v; },
          status(c) { this.statusCode = c; return this; },
          json(p) { resolve({ status: this.statusCode, body: p, headers: this._headers }); },
          end() { resolve({ status: this.statusCode, body: null, headers: this._headers }); }
        };
        coreRouter.handle(req, res, (err) => reject(err || new Error('Unhandled')));
      });

      const page1 = await invokeCore({ pagination: 'cursor', limit: '2' });
      assert.strictEqual(page1.status, 200);
      assert.strictEqual(page1.body.items.length, 2);
      assert.strictEqual(page1.body.has_more, true);
      assert.ok(page1.body.next_cursor);
      assert.ok(page1.headers.ETag);

      const notModified = await invokeCore(
        { pagination: 'cursor', limit: '2' },
        { 'if-none-match': page1.headers.ETag }
      );
      assert.strictEqual(notModified.status, 304);

      const page2 = await invokeCore({ cursor: page1.body.next_cursor, limit: '2' });
      assert.strictEqual(page2.status, 200);
      assert.strictEqual(page2.body.items.length, 1);
      assert.strictEqual(page2.body.has_more, false);
      assert.strictEqual(page2.body.next_cursor, null);

      const badCursor = await invokeCore({ cursor: 'forged.cursor' });
      assert.strictEqual(badCursor.status, 400);
      assert.strictEqual(badCursor.body.code, 'INVALID_CURSOR');
    } finally {
      if (origDb) require.cache[dbPath] = origDb; else delete require.cache[dbPath];
      if (origAuth) require.cache[authPath] = origAuth; else delete require.cache[authPath];
      if (origHelpers) require.cache[helpersPath] = origHelpers; else delete require.cache[helpersPath];
      if (origCore) require.cache[corePath] = origCore; else delete require.cache[corePath];
    }
  });
});
