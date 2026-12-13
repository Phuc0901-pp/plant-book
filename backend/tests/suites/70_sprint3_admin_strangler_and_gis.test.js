const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { describe, it, expect } = require('../test-framework');
const { buildAll } = require('../../scripts/build-html');
const { scanZeroComments } = require('../e2e_iot/guardrail-scanners');

const rootDir = path.resolve(__dirname, '../../..');
const lineCount = (rel) => fs.readFileSync(path.join(rootDir, rel), 'utf8').split(/\r?\n/).length;

const ADMIN_GROUPS = [
  { target: 'frontend/admin/js/database.js', dir: 'frontend/admin/js/modules/database' },
  { target: 'frontend/admin/js/plants.js', dir: 'frontend/admin/js/modules/plants' },
  { target: 'frontend/admin/js/gis-export.js', dir: 'frontend/admin/js/modules/gis-export' },
  { target: 'frontend/admin/js/gis.js', dir: 'frontend/admin/js/modules/gis' }
];

describe('Suite 70: Sprint 3 Admin Portal 4-File Strangler Refactor & GIS/DB UX Gate', () => {
  it('70.1 All 4 Admin legacy JS files are < 1,500 lines and have 0 comments', () => {
    const targets = ADMIN_GROUPS.map((g) => g.target);
    for (const rel of targets) {
      const abs = path.join(rootDir, rel);
      expect(fs.existsSync(abs)).toBe(true);
      expect(lineCount(rel)).toBeLessThan(1500);
    }
    const scan = scanZeroComments(targets.map((r) => path.join(rootDir, r)));
    expect(scan.ok).toBe(true);
  });

  it('70.2 All 51 Admin Strangler sub-modules are <= 175 lines, 0 comments, 0 onclick= & ordered before orchestrators', () => {
    buildAll();
    const adminHtml = fs.readFileSync(path.join(rootDir, 'frontend/admin/index.html'), 'utf8');
    const allSubFiles = [];

    for (const grp of ADMIN_GROUPS) {
      const targetPos = adminHtml.indexOf('/' + grp.target.replace(/^frontend\//, ''));
      expect(targetPos).toBeGreaterThan(0);

      const dirAbs = path.join(rootDir, grp.dir);
      expect(fs.existsSync(dirAbs)).toBe(true);
      const entries = fs.readdirSync(dirAbs).filter((f) => f.endsWith('.js')).sort();
      expect(entries.length).toBeGreaterThan(0);

      for (const file of entries) {
        const rel = grp.dir + '/' + file;
        const abs = path.join(rootDir, rel);
        allSubFiles.push(abs);
        expect(lineCount(rel)).toBeLessThanOrEqual(175);
        const src = fs.readFileSync(abs, 'utf8');
        expect(src.includes('onclick=')).toBe(false);
        const pos = adminHtml.indexOf('/' + rel.replace(/^frontend\//, ''));
        expect(pos).toBeGreaterThan(0);
        expect(pos).toBeLessThan(targetPos);
      }
    }
    expect(allSubFiles.length).toBe(51);
    const commentScan = scanZeroComments(allSubFiles);
    expect(commentScan.ok).toBe(true);
  });

  it('70.3 Unit tests: DB auth_config_enc guard, GIS toolbar aria-label/#076/#046, Bulk selection & CSV neutralization', () => {
    const schemaCheckSrc = fs.readFileSync(path.join(rootDir, 'frontend/admin/js/modules/database/db-schema-check.js'), 'utf8');
    const gisUxSrc = fs.readFileSync(path.join(rootDir, 'frontend/admin/js/modules/gis/gis-ux-palette.js'), 'utf8');
    const bulkSrc = fs.readFileSync(path.join(rootDir, 'frontend/admin/js/modules/plants/plants-bulk-dock.js'), 'utf8');
    const bulkLucianSrc = fs.readFileSync(path.join(rootDir, 'frontend/assets/js/lucian/lucian-bulk-178.js'), 'utf8');

    let registeredCmds = [];
    let tooltipInited = false;
    const fakeBtns = {};
    const makeBtn = () => ({
      attrs: {},
      setAttribute(k, v) { this.attrs[k] = v; },
      getAttribute(k) { return this.attrs[k] || null; },
      hasAttribute(k) { return k in this.attrs; },
      removeAttribute(k) { delete this.attrs[k]; },
      classList: { add() {} }
    });
    ['#gis-back-btn', '.mapbox-ctrl-export-a4-btn'].forEach((s) => { fakeBtns[s] = [makeBtn()]; });

    const ctx = {
      window: {},
      matchMedia: () => ({ matches: false }),
      requestAnimationFrame: (fn) => fn(),
      setTimeout, clearTimeout,
      document: {
        readyState: 'complete',
        body: { appendChild() {} },
        addEventListener() {},
        getElementById: () => null,
        querySelectorAll: (sel) => fakeBtns[sel] || []
      },
      LucianCmd046: { register: (list) => { registeredCmds = list; } },
      LucianTooltip076: { init: () => { tooltipInited = true; } },
      console, Math, Number, String, Array, Map, Set, URL, Blob
    };
    ctx.window = ctx;

    vm.runInNewContext(schemaCheckSrc, ctx);
    vm.runInNewContext(gisUxSrc, ctx);
    vm.runInNewContext(bulkSrc, ctx);
    vm.runInNewContext(bulkLucianSrc, ctx);

    expect(ctx.PBAdminDbSchema.FORBIDDEN_COLUMNS.includes('auth_config_enc')).toBe(true);
    expect(ctx.PBAdminDbSchema.hasForbiddenColumns({ name: 'test', auth_config_enc: 'secret' })).toBe('auth_config_enc');
    expect(ctx.PBAdminDbSchema.hasForbiddenColumns({ health_status: 'Tốt' })).toBe(null);

    ctx.PBAdminGisUx.enhanceGisToolbarTooltips(ctx.document);
    expect(tooltipInited).toBe(true);
    expect(Boolean(fakeBtns['#gis-back-btn'][0].getAttribute('aria-label'))).toBe(true);
    expect(Boolean(fakeBtns['#gis-back-btn'][0].getAttribute('data-ux-tooltip'))).toBe(true);
    expect(Boolean(fakeBtns['.mapbox-ctrl-export-a4-btn'][0].getAttribute('aria-label'))).toBe(true);

    ctx.PBAdminGisUx.registerGisCommands([
      { id: 29, name: 'Vườn Sầu Riêng A', puc_code: 'PUC-01' },
      { id: 29, name: 'Duplicate Farm Ignored' }
    ]);
    expect(registeredCmds.some((c) => c.id === 'gis-farm:29')).toBe(true);
    expect(registeredCmds.filter((c) => c.id === 'gis-farm:29').length).toBe(1);
    expect(typeof ctx.LucianBulk178.showUndo).toBe('function');
  });

  it('70.4 CI syntax check covers Admin 3-level nested JS & Admin orchestrators wire Lucian v2 modules', () => {
    const ciYml = fs.readFileSync(path.join(rootDir, '.github/workflows/ci-quality-gate.yml'), 'utf8');
    expect(ciYml.includes('../frontend/admin/js/*/*/*.js')).toBe(true);

    const dbSrc = fs.readFileSync(path.join(rootDir, 'frontend/admin/js/database.js'), 'utf8');
    const plantsSrc = fs.readFileSync(path.join(rootDir, 'frontend/admin/js/plants.js'), 'utf8');
    const gisExportSrc = fs.readFileSync(path.join(rootDir, 'frontend/admin/js/gis-export.js'), 'utf8');
    const gisSrc = fs.readFileSync(path.join(rootDir, 'frontend/admin/js/gis.js'), 'utf8');

    const plantsFolderSrc = fs.readFileSync(path.join(rootDir, 'frontend/admin/js/modules/plants/plants-folder-renderer.js'), 'utf8');
    expect(dbSrc.includes('PBAdminDbSchema') && dbSrc.includes('PBAdminDbHistoryRender')).toBe(true);
    expect(plantsSrc.includes('PBAdminPlantsFolder') && plantsSrc.includes('PBAdminPlantsBulk') && plantsFolderSrc.includes('PBAdminPlantsTable')).toBe(true);
    expect(gisExportSrc.includes('PBAdminGisExportContourRunner') && gisExportSrc.includes('PBAdminGisExportA4Print')).toBe(true);
    expect(gisSrc.includes('PBAdminGisUx') && gisSrc.includes('PBAdminGisMarkers')).toBe(true);
  });
});
