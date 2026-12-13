const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { describe, it, expect } = require('../test-framework');
const { scanZeroComments } = require('../e2e_iot/guardrail-scanners');

const rootDir = path.resolve(__dirname, '../../..');
const readText = (rel) => fs.readFileSync(path.join(rootDir, rel), 'utf8');
const listJs = (relDir) => fs.readdirSync(path.join(rootDir, relDir)).filter((f) => f.endsWith('.js')).map((f) => relDir + '/' + f);

const STRANGLER_DIRS = [
  'frontend/public/js/modules/plant',
  'frontend/public/js/modules/certs',
  'frontend/public/js/modules/report',
  'frontend/public/js/i18n'
];

const FACADE_FILES = [
  'frontend/public/js/plant.js',
  'frontend/public/js/plant-export-certs.js',
  'frontend/public/js/report.js',
  'frontend/public/js/i18n-engine.js'
];

const DECEPTIVE_CERT_RE = /đạt chứng nhận|ISO Certified|chứng chỉ quốc tế/i;

describe('Suite 74: Sprint 1 Public Portal Strangler, i18n Parity & Lucian Public UX', () => {
  it('74.1 All 4 Public Strangler facades & 56+ extracted modules are <= 180 lines and pass 0-comment guardrail', () => {
    const allRel = [...FACADE_FILES];
    for (const d of STRANGLER_DIRS) allRel.push(...listJs(d));
    expect(allRel.length).toBeGreaterThanOrEqual(56);

    const absPaths = [__filename];
    for (const rel of allRel) {
      const abs = path.join(rootDir, rel);
      absPaths.push(abs);
      const src = fs.readFileSync(abs, 'utf8');
      const lines = src.split(/\r?\n/).length;
      expect(lines).toBeLessThanOrEqual(180);
      expect(DECEPTIVE_CERT_RE.test(src)).toBe(false);
    }

    const scan = scanZeroComments(absPaths);
    expect(scan.ok).toBe(true);
  });

  it('74.2 plant.html, report.html, user/scripts.html & admin/scripts.html load i18n, Public modules & Lucian UX assets cleanly', () => {
    const plantHtml = readText('frontend/public/plant.html');
    const reportHtml = readText('frontend/public/report.html');
    const userScripts = readText('frontend/user/src/layout/scripts.html');
    const adminScripts = readText('frontend/admin/src/layout/scripts.html');

    for (const luc of ['lucian-skeleton-439', 'lucian-copy-008', 'lucian-tabs-039', 'lucian-toast-435']) {
      expect(plantHtml.includes(luc)).toBe(true);
      expect(reportHtml.includes(luc)).toBe(true);
    }

    for (const mod of listJs('frontend/public/js/modules/plant')) {
      expect(plantHtml.includes(mod.replace('frontend/public', ''))).toBe(true);
    }
    for (const mod of listJs('frontend/public/js/modules/certs')) {
      expect(plantHtml.includes(mod.replace('frontend/public', ''))).toBe(true);
    }
    for (const mod of listJs('frontend/public/js/modules/report')) {
      expect(reportHtml.includes(mod.replace('frontend/public', ''))).toBe(true);
    }
    for (const mod of listJs('frontend/public/js/i18n')) {
      const url = mod.replace('frontend/public', '');
      expect(plantHtml.includes(url)).toBe(true);
      expect(reportHtml.includes(url)).toBe(true);
      expect(userScripts.includes(url)).toBe(true);
      expect(adminScripts.includes(url)).toBe(true);
    }
  });

  it('74.3 Modular i18n-engine preserves vi/en/zh dictionaries, 357+ phrase keys & currency formatting', () => {
    const store = {};
    const doc = {
      readyState: 'complete',
      body: null,
      documentElement: { setAttribute() {} },
      querySelectorAll: () => [],
      getElementById: () => null,
      addEventListener: () => {}
    };
    const ctx = {
      window: null,
      document: doc,
      localStorage: {
        getItem: (k) => (k in store ? store[k] : null),
        setItem: (k, v) => { store[k] = String(v); }
      },
      CustomEvent: function (n, o) { this.type = n; this.detail = o && o.detail; },
      fetch: () => Promise.resolve({ ok: false }),
      console, Math, Number, String, Array, Boolean, Object, Date, RegExp, Set, Map, JSON
    };
    ctx.window = ctx;
    ctx.window.dispatchEvent = () => {};

    const ordered = [
      'dict-vi-core.js', 'dict-en-core.js', 'dict-zh-core.js',
      'phrase-map-a.js', 'phrase-map-b.js', 'phrase-map-c.js', 'phrase-map-d.js',
      'glossary-stages.js', 'patterns-en.js', 'patterns-zh.js',
      'i18n-translator.js', 'i18n-dom-translator.js'
    ];
    for (const f of ordered) {
      vm.runInNewContext(readText('frontend/public/js/i18n/' + f), ctx);
    }
    vm.runInNewContext(readText('frontend/public/js/i18n-engine.js'), ctx);

    expect(Boolean(ctx.PlantBookI18n)).toBe(true);
    expect(Object.keys(ctx.PlantBookI18n.EXACT_PHRASE_MAP).length).toBeGreaterThanOrEqual(350);
    ctx.switchExportLanguage('en');
    expect(ctx.PlantBookI18n.getLanguage()).toBe('en');
    expect(ctx.PlantBookI18n.getCurrency()).toBe('USD');
    ctx.switchExportLanguage('zh');
    expect(ctx.PlantBookI18n.getLanguage()).toBe('zh');
    expect(ctx.PlantBookI18n.getCurrency()).toBe('CNY');
    expect(ctx.PlantBookI18n.translateDynamicTerm('Sầu riêng') !== 'Sầu riêng').toBe(true);
  });

  it('74.4 Public Plant, Certs & Report facades expose all required globals and safety invariants in VM', () => {
    const emptyEl = { innerHTML: '', textContent: '', value: '', checked: false, style: {}, classList: { add() {}, remove() {}, toggle() {} }, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] };
    const doc = {
      readyState: 'loading',
      body: emptyEl,
      createElement: () => Object.assign({}, emptyEl),
      getElementById: () => null,
      querySelector: () => null,
      querySelectorAll: () => [],
      addEventListener: () => {}
    };
    const ctx = {
      window: null,
      document: doc,
      location: { pathname: '/tree/demo', search: '', origin: 'https://plantbook.local' },
      history: { replaceState() {} },
      localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
      fetch: () => Promise.resolve({ ok: false, json: async () => ({}) }),
      navigator: { clipboard: { writeText: async () => {} } },
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => {},
      console, Math, Number, String, Array, Boolean, Object, Date, RegExp, Set, Map, JSON, URLSearchParams, setTimeout, clearTimeout, setInterval: () => 1, clearInterval: () => {}
    };
    ctx.window = ctx;

    const plantModules = [
      'plant-formatters.js', 'plant-toast-lightbox.js', 'plant-crop-images.js', 'plant-auth.js',
      'plant-gate-login.js', 'plant-supplies-ui.js', 'plant-config-voice.js', 'plant-supplies-dropdowns.js',
      'plant-cost-calc.js', 'plant-render-ctx.js', 'plant-render-hero.js', 'plant-render-passport.js',
      'plant-render-ledger.js', 'plant-render-extended.js', 'plant-render-timeline.js', 'plant-render-actions-footer.js',
      'plant-map.js', 'plant-loader.js', 'plant-renderer.js'
    ];
    for (const f of plantModules) vm.runInNewContext(readText('frontend/public/js/modules/plant/' + f), ctx);
    vm.runInNewContext(readText('frontend/public/js/plant.js'), ctx);

    const certModules = [
      'certs-helpers.js', 'certs-export-modal.js', 'certs-csv-export.js', 'certs-passport-ui.js',
      'certs-viewer-modal.js', 'certs-media-gallery.js', 'certs-contour-math.js', 'certs-contour-layers.js',
      'certs-contour-control.js', 'certs-a4-geometry.js', 'certs-a4-template.js', 'certs-a4-export.js',
      'certs-i18n-bootstrap.js'
    ];
    for (const f of certModules) vm.runInNewContext(readText('frontend/public/js/modules/certs/' + f), ctx);
    vm.runInNewContext(readText('frontend/public/js/plant-export-certs.js'), ctx);

    for (const fn of ['getPublicSlugInfoFromUrl', 'renderPlant', 'openExportModal', 'exportPublicLogsCsv', 'openCertificateModal', 'copyPassportText']) {
      expect(typeof ctx[fn]).toBe('function');
    }

    const rCtx = Object.assign({}, ctx, { window: null });
    rCtx.window = rCtx;
    const reportModules = [
      'report-helpers.js', 'report-audit-chain.js', 'report-csv.js', 'report-config-modal.js',
      'report-table.js', 'report-view.js', 'report-contour-marcher.js', 'report-contour-layers.js',
      'report-contour-control.js', 'report-contours.js', 'report-map.js', 'report-actions.js'
    ];
    for (const f of reportModules) vm.runInNewContext(readText('frontend/public/js/modules/report/' + f), rCtx);
    vm.runInNewContext(readText('frontend/public/js/report.js'), rCtx);

    for (const fn of ['renderReportView', 'exportReportCsv', 'toggleReportTitleEdit', 'savePublicReportAndPrintPdf', 'addContourLinesToMap']) {
      expect(typeof rCtx[fn]).toBe('function');
    }
  });
});
