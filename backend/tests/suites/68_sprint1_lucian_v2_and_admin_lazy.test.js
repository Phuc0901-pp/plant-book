const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { describe, it, expect } = require('../test-framework');
const { buildAll, ADMIN_LAZY_MODALS, ADMIN_LAZY_VIEWS } = require('../../scripts/build-html');

const rootDir = path.resolve(__dirname, '../../..');
const lines = (p) => fs.readFileSync(path.join(rootDir, p), 'utf8').split(/\r?\n/).length;

describe('Suite 68: Sprint 1 Lucian v2 Assets & Admin Lazy HTML Fragments', () => {
  it('68.1 buildAll() outputs admin/index.html < 115,000 bytes (>=70% reduction) with 0 HTML comments', () => {
    const res = buildAll();
    expect(res.admin).toBe(true);
    const adminHtmlPath = path.join(rootDir, 'frontend/admin/index.html');
    const adminHtml = fs.readFileSync(adminHtmlPath, 'utf8');
    const sizeBytes = fs.statSync(adminHtmlPath).size;

    expect(sizeBytes).toBeGreaterThan(50000);
    expect(sizeBytes).toBeLessThan(115000);
    expect((392 * 1024 - sizeBytes) / (392 * 1024)).toBeGreaterThanOrEqual(0.7);
    expect(adminHtml.includes('<!--')).toBe(false);
    expect(adminHtml.includes('id="pb-admin-view-fragments-root"')).toBe(true);
    expect(adminHtml.includes('id="pb-admin-db-fragments-root"')).toBe(true);
    expect(adminHtml.includes('id="pb-admin-modal-fragments-root"')).toBe(true);
    expect(adminHtml.includes('/assets/css/ui-pro-polish.css')).toBe(true);
    expect(adminHtml.includes('/admin/js/core/admin-view-loader.js')).toBe(true);
    expect(adminHtml.includes('/admin/js/core/admin-modal-loader.js')).toBe(true);
  });

  it('68.2 All ADMIN_LAZY_MODALS (12) and ADMIN_LAZY_VIEWS (13) exist in fragments/ with 0 comments & balanced div tags', () => {
    expect(ADMIN_LAZY_MODALS.length).toBe(12);
    expect(ADMIN_LAZY_VIEWS.length).toBe(13);

    for (const modal of ADMIN_LAZY_MODALS) {
      const fragPath = path.join(rootDir, 'frontend/admin/fragments', modal);
      expect(fs.existsSync(fragPath)).toBe(true);
      const html = fs.readFileSync(fragPath, 'utf8');
      expect(html.length).toBeGreaterThan(200);
      expect(html.includes('<!--')).toBe(false);
      const openDivs = (html.match(/<div\b/gi) || []).length;
      const closeDivs = (html.match(/<\/div>/gi) || []).length;
      expect(openDivs).toBe(closeDivs);
    }

    for (const view of ADMIN_LAZY_VIEWS) {
      const fragPath = path.join(rootDir, 'frontend/admin/fragments/views', view);
      expect(fs.existsSync(fragPath)).toBe(true);
      const html = fs.readFileSync(fragPath, 'utf8');
      expect(html.length).toBeGreaterThan(200);
      expect(html.includes('<!--')).toBe(false);
      const openDivs = (html.match(/<div\b/gi) || []).length;
      const closeDivs = (html.match(/<\/div>/gi) || []).length;
      expect(openDivs).toBe(closeDivs);
    }
  });

  it('68.3 ui-pro-polish.css, loaders & 12 Lucian v2 files exist, meet line limits, MIT banners, reduced-motion & 0 onclick=', () => {
    const adminHtml = fs.readFileSync(path.join(rootDir, 'frontend/admin/index.html'), 'utf8');
    const strict140 = [
      'frontend/assets/css/ui-pro-polish.css',
      'frontend/admin/js/core/admin-view-loader.js',
      'frontend/admin/js/core/admin-modal-loader.js',
      'frontend/assets/css/lucian/lucian-cmd-046.css',
      'frontend/assets/css/lucian/lucian-pager-449.css',
      'frontend/assets/css/lucian/lucian-tooltip-076.css',
      'frontend/assets/css/lucian/lucian-bulk-178.css',
      'frontend/assets/css/lucian/lucian-copy-008.css',
      'frontend/assets/css/lucian/lucian-alert-072.css'
    ];
    const lucianV2Js = [
      ['frontend/assets/js/lucian/lucian-cmd-046.js', 140],
      ['frontend/assets/js/lucian/lucian-pager-449.js', 140],
      ['frontend/assets/js/lucian/lucian-tooltip-076.js', 140],
      ['frontend/assets/js/lucian/lucian-bulk-178.js', 140],
      ['frontend/assets/js/lucian/lucian-copy-008.js', 140],
      ['frontend/assets/js/lucian/lucian-alert-072.js', 140]
    ];

    for (const rel of strict140) {
      const abs = path.join(rootDir, rel);
      expect(fs.existsSync(abs)).toBe(true);
      const content = fs.readFileSync(abs, 'utf8');
      expect(lines(rel)).toBeLessThanOrEqual(140);
      expect(content.includes('onclick=')).toBe(false);
      expect(adminHtml.includes('/' + rel.replace(/^frontend\//, ''))).toBe(true);
      if (rel.endsWith('.css')) {
        expect(content.includes('prefers-reduced-motion')).toBe(true);
      }
      if (rel.includes('/lucian/')) {
        expect(content.includes('MIT License')).toBe(true);
      }
    }

    const viewLoader = fs.readFileSync(path.join(rootDir, 'frontend/admin/js/core/admin-view-loader.js'), 'utf8');
    const modalLoader = fs.readFileSync(path.join(rootDir, 'frontend/admin/js/core/admin-modal-loader.js'), 'utf8');
    expect(/\/\*|\/\//.test(viewLoader)).toBe(false);
    expect(/\/\*|\/\//.test(modalLoader)).toBe(false);
    expect(modalLoader.includes('prefers-reduced-motion')).toBe(true);
    expect(viewLoader.includes('u439')).toBe(true);

    for (const [rel, cap] of lucianV2Js) {
      const abs = path.join(rootDir, rel);
      expect(fs.existsSync(abs)).toBe(true);
      const content = fs.readFileSync(abs, 'utf8');
      expect(lines(rel)).toBeLessThanOrEqual(cap);
      expect(content.includes('MIT License')).toBe(true);
      expect(content.includes('onclick=')).toBe(false);
      expect(adminHtml.includes('/' + rel.replace(/^frontend\//, ''))).toBe(true);
    }
  });

  it('68.4 LucianPager449.computeWindow(cur, total) always returns 7 slots across edge cases', () => {
    const pagerSrc = fs.readFileSync(path.join(rootDir, 'frontend/assets/js/lucian/lucian-pager-449.js'), 'utf8');
    const ctx = {
      window: {}, document: { readyState: 'complete', addEventListener() {} },
      matchMedia: () => ({ matches: false }), setTimeout, clearTimeout, Math, Number, String, Array
    };
    ctx.window = ctx;
    vm.runInNewContext(pagerSrc, ctx);

    const { computeWindow } = ctx.LucianPager449;
    expect(computeWindow(1, 1)).toEqual([1, null, null, null, null, null, null]);
    expect(computeWindow(1, 5)).toEqual([1, 2, 3, 4, 5, null, null]);
    expect(computeWindow(4, 20)).toEqual([1, 2, 3, 4, 5, '', 20]);
    expect(computeWindow(5, 20)).toEqual([1, '', 4, 5, 6, '', 20]);
    expect(computeWindow(10, 20)).toEqual([1, '', 9, 10, 11, '', 20]);
    expect(computeWindow(20, 20)).toEqual([1, '', 16, 17, 18, 19, 20]);
    for (const cur of [1, 4, 5, 10, 20]) {
      expect(computeWindow(cur, 20).length).toBe(7);
    }
  });

  it('68.5 admin-view-loader.js & admin-modal-loader.js deduplicate async fetches, hydrate selects & block unsafe URLs', async () => {
    const viewSrc = fs.readFileSync(path.join(rootDir, 'frontend/admin/js/core/admin-view-loader.js'), 'utf8');
    const modalSrc = fs.readFileSync(path.join(rootDir, 'frontend/admin/js/core/admin-modal-loader.js'), 'utf8');

    const fetches = [];
    const elements = {};
    const makeEl = (tag) => ({
      tagName: tag, id: '', value: '', textContent: '', innerHTML: '', className: '',
      options: [], children: [],
      classList: { add() {} },
      setAttribute() {}, getAttribute() { return ''; }, remove() {},
      prepend(c) { this.children.unshift(c); },
      appendChild(c) {
        this.children.push(c);
        if (tag === 'select' && c.tagName === 'option') this.options.push(c);
      }
    });

    elements['pb-admin-view-fragments-root'] = makeEl('div');
    elements['pb-admin-db-fragments-root'] = makeEl('div');
    elements['pb-admin-modal-fragments-root'] = makeEl('div');
    elements['db-nfc-filter-farm'] = makeEl('select');
    elements['nfc-inv-farm-select'] = makeEl('select');

    const doc = {
      readyState: 'complete',
      head: { appendChild() {} },
      body: { appendChild(el) { if (el.id) elements[el.id] = el; } },
      createElement(tag) {
        if (tag === 'template') {
          return {
            _v: '',
            set innerHTML(v) { this._v = v; },
            get content() {
              const idMatch = this._v.match(/id="([^"]+)"/);
              const node = makeEl('div');
              if (idMatch) node.id = idMatch[1];
              return { children: [node] };
            }
          };
        }
        return makeEl(tag);
      },
      getElementById(id) { return elements[id] || null; },
      querySelectorAll() { return []; },
      addEventListener() {}
    };

    let shouldFailNext = false;
    const calls = [];
    const sandbox = {
      _allFarmsCache: [{ id: 101, name: 'Vườn Mẫu', owner_name: 'Bác Ba' }],
      showPage: (p) => calls.push(['showPage', p]),
      switchDatabaseTab: (t) => calls.push(['switchDatabaseTab', t]),
      initDatabasePage: () => calls.push(['initDatabasePage']),
      viewTableRecords: (tbl) => calls.push(['viewTableRecords', tbl]),
      openPlantModal: (id) => calls.push(['openPlantModal', id]),
      addEventListener() {}, refreshIcons() {}, document: doc, console, Set, Map, Promise, URLSearchParams,
      location: { search: '?tab=nfc' },
      fetch: async (url) => {
        fetches.push(url);
        if (shouldFailNext) {
          shouldFailNext = false;
          return { ok: false, status: 404, text: async () => '' };
        }
        if (url.includes('users.html')) return { ok: true, status: 200, text: async () => '<div id="page-users"></div>' };
        if (url.includes('nfc-inventory.html')) return { ok: true, status: 200, text: async () => '<div id="db-pane-nfc"></div>' };
        return { ok: true, status: 200, text: async () => '<div id="plant-modal"></div>' };
      }
    };
    sandbox.window = sandbox;

    vm.runInNewContext(viewSrc, sandbox);
    vm.runInNewContext(modalSrc, sandbox);

    const [v1, v2] = await Promise.all([sandbox.ensureAdminViewLoaded('users'), sandbox.ensureAdminViewLoaded('users')]);
    const [d1, d2] = await Promise.all([sandbox.ensureAdminDbTabLoaded('nfc'), sandbox.ensureAdminDbTabLoaded('nfc')]);
    const [m1, m2] = await Promise.all([sandbox.ensureAdminModalLoaded('plant-modal'), sandbox.ensureAdminModalLoaded('plant-modal')]);
    expect(v1 && v2 && d1 && d2 && m1 && m2).toBe(true);
    expect(fetches.length).toBe(3);
    expect(elements['db-nfc-filter-farm'].options.length).toBe(2);
    expect(elements['nfc-inv-farm-select'].options.length).toBe(2);

    await sandbox.openPlantModal(7);
    await sandbox.switchDatabaseTab('nfc');
    expect(calls.some((c) => c[0] === 'openPlantModal' && c[1] === 7)).toBe(true);
    expect(calls.some((c) => c[0] === 'switchDatabaseTab' && c[1] === 'nfc')).toBe(true);

    const beforeBadCount = fetches.length;
    expect(await sandbox.ensureAdminViewLoaded('../etc/passwd')).toBe(false);
    expect(await sandbox.ensureAdminViewLoaded('toString')).toBe(false);
    expect(await sandbox.ensureAdminDbTabLoaded('../../secret')).toBe(false);
    expect(await sandbox.ensureAdminModalLoaded('../secret')).toBe(false);
    expect(await sandbox.ensureAdminModalLoaded('sub/modal')).toBe(false);
    expect(fetches.length).toBe(beforeBadCount);

    shouldFailNext = true;
    expect(await sandbox.ensureAdminViewLoaded('ai-training')).toBe(false);
    expect(await sandbox.ensureAdminViewLoaded('ai-training')).toBe(true);
  });
});
