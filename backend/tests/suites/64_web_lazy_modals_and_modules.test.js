const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { describe, it, expect } = require('../test-framework');
const { buildAll, USER_LAZY_MODALS } = require('../../scripts/build-html');

const rootDir = path.resolve(__dirname, '../../..');

describe('Suite 64: Lazy Modal Loader, Build Fragments & Strangler JS Modules', () => {
  it('64.1 modal-loader.js (<110 lines) handles ensureModalLoaded cache, dedup & reduced-motion', async () => {
    const loaderPath = path.join(rootDir, 'frontend/user/js/core/modal-loader.js');
    expect(fs.existsSync(loaderPath)).toBe(true);
    const src = fs.readFileSync(loaderPath, 'utf8');
    expect(src.split(/\r?\n/).length).toBeLessThan(110);
    expect(src.includes('prefers-reduced-motion')).toBe(true);

    let fetchCount = 0;
    const appended = [];
    const doc = {
      readyState: 'complete',
      head: { appendChild() {} },
      body: { appendChild(el) { if (el.id) elements[el.id] = el; } },
      createElement(tag) {
        if (tag === 'template') return { _html: '', set innerHTML(v) { this._html = v; }, get content() { return { children: [{ id: 'pro-upgrade-modal', classList: { add() {} } }] }; } };
        return { id: '', textContent: '', classList: { add() {} }, appendChild(n) { appended.push(n); } };
      },
      getElementById(id) { return elements[id] || null; },
      addEventListener() {}
    };
    const elements = {};
    const sandbox = {
      addEventListener() {},
      refreshIcons() {},
      document: doc,
      fetch: async () => { fetchCount++; return { ok: true, status: 200, text: async () => '<div id="pro-upgrade-modal"></div>' }; },
      console, Set, Map, Promise
    };
    sandbox.window = sandbox;
    vm.runInNewContext(src, sandbox);
    const [r1, r2] = await Promise.all([sandbox.ensureModalLoaded('pro-modal'), sandbox.ensureModalLoaded('pro-modal')]);
    const r3 = await sandbox.ensureModalLoaded('pro-modal');
    expect(r1).toBe(true);
    expect(r2).toBe(true);
    expect(r3).toBe(true);
    expect(fetchCount).toBe(1);
    expect(appended.length).toBe(1);
  });

  it('64.2 buildAll() outputs comment-free fragments, strips INFRA-09 comments & shrinks user/index.html', () => {
    buildAll();
    const userHtmlPath = path.join(rootDir, 'frontend/user/index.html');
    const userHtml = fs.readFileSync(userHtmlPath, 'utf8');
    const sizeBytes = fs.statSync(userHtmlPath).size;
    expect(userHtml.includes('<!--')).toBe(false);
    expect(sizeBytes).toBeGreaterThan(100000);
    expect(sizeBytes).toBeLessThan(420000);

    for (const name of USER_LAZY_MODALS) {
      const fragPath = path.join(rootDir, 'frontend/user/fragments', name);
      expect(fs.existsSync(fragPath)).toBe(true);
      const frag = fs.readFileSync(fragPath, 'utf8');
      expect(frag.length).toBeGreaterThan(500);
      expect(frag.includes('<!--')).toBe(false);
    }
  });

  it('64.3 Strangler helper modules are <180 lines, ordered before monoliths & execute cleanly', () => {
    const userHtml = fs.readFileSync(path.join(rootDir, 'frontend/user/index.html'), 'utf8');
    const adminHtml = fs.readFileSync(path.join(rootDir, 'frontend/admin/index.html'), 'utf8');
    const userMods = [
      'frontend/user/js/core/modal-loader.js',
      'frontend/user/js/modules/plants/plants-filter-helpers.js',
      'frontend/user/js/modules/plants/plants-card-renderer.js',
      'frontend/user/js/modules/supplies/supplies-formatters.js',
      'frontend/user/js/modules/logs/logs-hash-helpers.js'
    ];
    const adminMod = 'frontend/admin/js/modules/database-formatters.js';

    const appIdx = userHtml.indexOf('/user/js/app.js');
    expect(appIdx).toBeGreaterThan(0);
    for (const rel of userMods) {
      const p = path.join(rootDir, rel);
      const src = fs.readFileSync(p, 'utf8');
      expect(src.split(/\r?\n/).length).toBeLessThan(180);
      const webPath = '/' + rel.replace(/^frontend\//, '');
      const pos = userHtml.indexOf(webPath);
      expect(pos).toBeGreaterThan(0);
      expect(pos).toBeLessThan(appIdx);
    }

    const adminSrc = fs.readFileSync(path.join(rootDir, adminMod), 'utf8');
    expect(adminSrc.split(/\r?\n/).length).toBeLessThan(180);
    const fmtPos = adminHtml.indexOf('/admin/js/modules/database-formatters.js');
    const dbPos = adminHtml.indexOf('/admin/js/database.js');
    expect(fmtPos).toBeGreaterThan(0);
    expect(fmtPos).toBeLessThan(dbPos);

    const ctx = { window: {}, document: { getElementById: () => null }, Intl, Date, Math, Array, Map, Number, String, Boolean };
    ctx.window = ctx;
    for (const rel of [...userMods.slice(1), adminMod]) {
      vm.runInNewContext(fs.readFileSync(path.join(rootDir, rel), 'utf8'), ctx);
    }
    expect(ctx.PBPlantsFilter.normalizePlotName('A1')).toBe('Lô A1');
    expect(ctx.PBPlantsCard.formatSmartArea(15000)).toBe('1,50 ha');
    expect(ctx.PBSuppliesFmt.normalizePackageUnit('Chai')).toBe('chai');
    expect(ctx.PBLogsHash.isFruitAuditLog('Kiểm toán quả')).toBe(true);
    expect(ctx.PBAdminDbFmt.isVideoUrl('clip.mp4')).toBe(true);
  });
});
