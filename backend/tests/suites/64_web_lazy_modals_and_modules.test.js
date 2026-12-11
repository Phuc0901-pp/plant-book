const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { describe, it, expect } = require('../test-framework');
const { buildAll, USER_LAZY_MODALS, USER_LAZY_VIEWS } = require('../../scripts/build-html');

const rootDir = path.resolve(__dirname, '../../..');
const lines = (p) => fs.readFileSync(path.join(rootDir, p), 'utf8').split(/\r?\n/).length;

describe('Suite 64: Lazy Modal/View Loaders, Lucian GPU Animations & Strangler Wave 2', () => {
  it('64.1 modal-loader.js & view-loader.js (<110 lines) handle cache, dedup & skeleton/reduced-motion', async () => {
    for (const rel of ['frontend/user/js/core/modal-loader.js', 'frontend/user/js/core/view-loader.js']) {
      expect(fs.existsSync(path.join(rootDir, rel))).toBe(true);
      expect(lines(rel)).toBeLessThan(110);
    }
    const modalSrc = fs.readFileSync(path.join(rootDir, 'frontend/user/js/core/modal-loader.js'), 'utf8');
    const viewSrc = fs.readFileSync(path.join(rootDir, 'frontend/user/js/core/view-loader.js'), 'utf8');
    expect(modalSrc.includes('prefers-reduced-motion')).toBe(true);
    expect(viewSrc.includes('u439')).toBe(true);

    let fetches = 0;
    const hostKids = [];
    const elements = { 'pb-view-fragments-root': { prepend() {}, appendChild(n) { hostKids.push(n); } } };
    const doc = {
      readyState: 'complete',
      head: { appendChild() {} },
      body: { appendChild(el) { if (el.id) elements[el.id] = el; } },
      createElement(tag) {
        if (tag === 'template') return { set innerHTML(v) { this._v = v; }, get content() { return { children: [{ id: 'page-wiki', classList: { add() {} } }] }; } };
        return { id: '', className: '', innerHTML: '', textContent: '', setAttribute() {}, remove() {}, classList: { add() {} }, appendChild() {} };
      },
      getElementById(id) { return elements[id] || null; },
      addEventListener() {}
    };
    const sandbox = {
      addEventListener() {}, refreshIcons() {}, document: doc, console, Set, Map, Promise,
      fetch: async () => { fetches++; return { ok: true, status: 200, text: async () => '<section id="page-wiki"></section>' }; }
    };
    sandbox.window = sandbox;
    vm.runInNewContext(modalSrc, sandbox);
    vm.runInNewContext(viewSrc, sandbox);
    const [m1, m2] = await Promise.all([sandbox.ensureModalLoaded('pro-modal'), sandbox.ensureModalLoaded('pro-modal')]);
    const [v1, v2] = await Promise.all([sandbox.ensureViewLoaded('wiki'), sandbox.ensureViewLoaded('wiki')]);
    expect(m1 && m2 && v1 && v2).toBe(true);
    expect(fetches).toBe(2);
    expect(hostKids.length).toBe(1);
  });
  it('64.2 buildAll() outputs comment-free fragments & keeps user/index.html under 180 KB', () => {
    buildAll();
    const userHtmlPath = path.join(rootDir, 'frontend/user/index.html');
    const userHtml = fs.readFileSync(userHtmlPath, 'utf8');
    const sizeBytes = fs.statSync(userHtmlPath).size;
    expect(userHtml.includes('<!--')).toBe(false);
    expect(sizeBytes).toBeGreaterThan(100000);
    expect(sizeBytes).toBeLessThan(180 * 1024);
    for (const name of USER_LAZY_MODALS) {
      const frag = fs.readFileSync(path.join(rootDir, 'frontend/user/fragments', name), 'utf8');
      expect(frag.length).toBeGreaterThan(500);
      expect(frag.includes('<!--')).toBe(false);
    }
    for (const name of USER_LAZY_VIEWS) {
      const frag = fs.readFileSync(path.join(rootDir, 'frontend/user/fragments/views', name), 'utf8');
      expect(frag.length).toBeGreaterThan(500);
      expect(frag.includes('<!--')).toBe(false);
    }
  });

  it('64.3 Lucian #439/#074/#435/#039/#098 assets respect line limits, reduced-motion & load cleanly', () => {
    const cssCaps = [
      ['frontend/assets/css/lucian/lucian-skeleton-439.css', 110],
      ['frontend/assets/css/lucian/lucian-bell-074.css', 140],
      ['frontend/assets/css/lucian/lucian-toast-435.css', 140],
      ['frontend/assets/css/lucian/lucian-tabs-039.css', 120],
      ['frontend/assets/css/lucian/lucian-digits-098.css', 140]
    ];
    const jsCaps = [
      ['frontend/assets/js/lucian/lucian-bell-074.js', 140],
      ['frontend/assets/js/lucian/lucian-toast-435.js', 140],
      ['frontend/assets/js/lucian/lucian-tabs-039.js', 120],
      ['frontend/assets/js/lucian/lucian-digits-098.js', 140]
    ];
    const userHtml = fs.readFileSync(path.join(rootDir, 'frontend/user/index.html'), 'utf8');
    const adminHtml = fs.readFileSync(path.join(rootDir, 'frontend/admin/index.html'), 'utf8');

    for (const [rel, cap] of cssCaps) {
      const css = fs.readFileSync(path.join(rootDir, rel), 'utf8');
      expect(lines(rel)).toBeLessThan(cap);
      expect(css.includes('prefers-reduced-motion')).toBe(true);
      expect(userHtml.includes('/' + rel.replace(/^frontend\//, ''))).toBe(true);
    }
    expect(adminHtml.includes('/assets/css/lucian/lucian-toast-435.css')).toBe(true);
    expect(adminHtml.includes('/assets/js/lucian/lucian-toast-435.js')).toBe(true);

    const ctx = {
      window: {}, addEventListener() {}, requestAnimationFrame: () => 0, setTimeout, clearTimeout,
      document: {
        readyState: 'complete', body: { appendChild() {} }, head: { appendChild() {} },
        getElementById: () => null, querySelectorAll: () => [], addEventListener() {}
      },
      MutationObserver: function () { this.observe = () => {}; },
      console, Math, Number, String, Array, Date
    };
    ctx.window = ctx;
    for (const [rel, cap] of jsCaps) {
      expect(lines(rel)).toBeLessThan(cap);
      expect(userHtml.includes('/' + rel.replace(/^frontend\//, ''))).toBe(true);
      vm.runInNewContext(fs.readFileSync(path.join(rootDir, rel), 'utf8'), ctx);
    }
    expect(typeof ctx.__lucianToast).toBe('function');
    expect(typeof ctx.LucianBell074.init).toBe('function');
    expect(typeof ctx.LucianTabs039.init).toBe('function');
    expect(typeof ctx.LucianDigits098.roll).toBe('function');
  });
  it('64.4 Strangler Wave 1 & 2 helper modules are <175 lines, ordered before monoliths & run cleanly', () => {
    const userHtml = fs.readFileSync(path.join(rootDir, 'frontend/user/index.html'), 'utf8');
    const adminHtml = fs.readFileSync(path.join(rootDir, 'frontend/admin/index.html'), 'utf8');
    const userMods = [
      'frontend/user/js/modules/plants/plants-filter-helpers.js',
      'frontend/user/js/modules/plants/plants-card-renderer.js',
      'frontend/user/js/modules/plants/plants-create-helpers.js',
      'frontend/user/js/modules/plants/plants-profile-helpers.js',
      'frontend/user/js/modules/supplies/supplies-formatters.js',
      'frontend/user/js/modules/logs/logs-hash-helpers.js'
    ];
    const adminPairs = [
      ['frontend/admin/js/modules/database-formatters.js', '/admin/js/database.js'],
      ['frontend/admin/js/modules/database-query-helpers.js', '/admin/js/database.js'],
      ['frontend/admin/js/modules/plants-helpers.js', '/admin/js/plants.js'],
      ['frontend/admin/js/modules/gis-geometry-helpers.js', '/admin/js/gis.js']
    ];

    const appIdx = userHtml.indexOf('/user/js/app.js');
    for (const rel of userMods) {
      expect(lines(rel)).toBeLessThan(175);
      const pos = userHtml.indexOf('/' + rel.replace(/^frontend\//, ''));
      expect(pos).toBeGreaterThan(0);
      expect(pos).toBeLessThan(appIdx);
    }
    for (const [rel, target] of adminPairs) {
      expect(lines(rel)).toBeLessThan(175);
      const pos = adminHtml.indexOf('/' + rel.replace(/^frontend\//, ''));
      expect(pos).toBeGreaterThan(0);
      expect(pos).toBeLessThan(adminHtml.indexOf(target));
    }

    const ctx = { window: {}, document: { getElementById: () => null }, Intl, Date, Math, Array, Map, Number, String, Boolean };
    ctx.window = ctx;
    for (const rel of [...userMods, ...adminPairs.map(([r]) => r)]) {
      vm.runInNewContext(fs.readFileSync(path.join(rootDir, rel), 'utf8'), ctx);
    }
    expect(ctx.PBPlantsCreate.buildUserRangePreview({ rawStart: '1', rawEnd: '5', prefix: 'SX-' }).btnText).toBe('Tạo 5 Cây Hàng Loạt');
    expect(ctx.PBPlantsProfile.buildNfcInventoryRowsHtml([], null)).toContain('chưa có thẻ NFC');
    expect(ctx.PBAdminPlantsHelpers.parseCsvContent('stt,e,n\n1,106.7,10.8').length).toBe(1);
    expect(ctx.PBAdminGisGeom.getShortTreeCode('SA-009', 9)).toBe('9');
    expect(ctx.PBAdminDbQuery.enrichDbLogsWithFruitAuditChain([]).length).toBe(0);
  });
});