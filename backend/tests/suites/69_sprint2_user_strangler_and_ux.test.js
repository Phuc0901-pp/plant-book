const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { describe, it, expect } = require('../test-framework');
const { buildAll } = require('../../scripts/build-html');
const { scanZeroComments } = require('../e2e_iot/guardrail-scanners');

const rootDir = path.resolve(__dirname, '../../..');
const lineCount = (rel) => fs.readFileSync(path.join(rootDir, rel), 'utf8').split(/\r?\n/).length;

const USER_LEGACY_TARGETS = [
  'frontend/user/js/supplies.js',
  'frontend/user/js/modules/plants-iot-weather.js',
  'frontend/user/js/modules/plants.js',
  'frontend/user/js/modules/logs.js'
];

const USER_SUBMODULE_DIRS = [
  'frontend/user/js/modules/plants',
  'frontend/user/js/modules/supplies',
  'frontend/user/js/modules/iot',
  'frontend/user/js/modules/logs'
];

describe('Suite 69: Sprint 2 User Portal 4-File Strangler Refactor & Lucian UX Gate', () => {
  it('69.1 All 4 User legacy JS files are < 1,500 lines and preserve comment-free INFRA-09 parity', () => {
    for (const rel of USER_LEGACY_TARGETS) {
      const abs = path.join(rootDir, rel);
      expect(fs.existsSync(abs)).toBe(true);
      expect(lineCount(rel)).toBeLessThan(1500);
    }
    const scan = scanZeroComments(USER_LEGACY_TARGETS.map((r) => path.join(rootDir, r)));
    expect(scan.ok).toBe(true);
  });

  it('69.2 All User Strangler sub-modules are <= 175 lines, 0 comments, 0 onclick=, and ordered before app.js', () => {
    buildAll();
    const userHtml = fs.readFileSync(path.join(rootDir, 'frontend/user/index.html'), 'utf8');
    const appPos = userHtml.indexOf('/user/js/app.js');
    expect(appPos).toBeGreaterThan(0);

    const legacyWave2 = new Set([
      'plants-card-renderer.js',
      'plants-profile-helpers.js'
    ]);
    const allSubFiles = [];
    for (const dirRel of USER_SUBMODULE_DIRS) {
      const dirAbs = path.join(rootDir, dirRel);
      expect(fs.existsSync(dirAbs)).toBe(true);
      const entries = fs.readdirSync(dirAbs).filter((f) => f.endsWith('.js')).sort();
      expect(entries.length).toBeGreaterThan(0);
      for (const file of entries) {
        const rel = dirRel + '/' + file;
        const abs = path.join(rootDir, rel);
        allSubFiles.push(abs);
        expect(lineCount(rel)).toBeLessThanOrEqual(175);
        const src = fs.readFileSync(abs, 'utf8');
        if (!legacyWave2.has(file)) {
          expect(src.includes('onclick=')).toBe(false);
        }
        const pos = userHtml.indexOf('/' + rel.replace(/^frontend\//, ''));
        expect(pos).toBeGreaterThan(0);
        expect(pos).toBeLessThan(appPos);
      }
    }
    expect(allSubFiles.length).toBeGreaterThanOrEqual(48);
    const commentScan = scanZeroComments(allSubFiles);
    expect(commentScan.ok).toBe(true);
  });

  it('69.3 Unit tests: PBPlantsFarm.dedupeById, GS1 Digital Link URLs, XSS escape & #449 pager hook', () => {
    const farmHelpers = fs.readFileSync(path.join(rootDir, 'frontend/user/js/modules/plants/plants-farm-helpers.js'), 'utf8');
    const tableHelpers = fs.readFileSync(path.join(rootDir, 'frontend/user/js/modules/plants/plants-table-helpers.js'), 'utf8');
    const suppliesBatch = fs.readFileSync(path.join(rootDir, 'frontend/user/js/modules/supplies/supplies-batch-dock.js'), 'utf8');

    let pagerCall = null;
    const fakeSelect = { innerHTML: '' };
    const ctx = {
      window: {},
      location: { origin: 'https://plantbook.test' },
      document: { getElementById: () => null },
      LucianPager449: { render: (c, cfg) => { pagerCall = cfg; return cfg; } },
      console, Math, Number, String, Array, Map, Set
    };
    ctx.window = ctx;
    vm.runInNewContext(farmHelpers, ctx);
    vm.runInNewContext(tableHelpers, ctx);
    vm.runInNewContext(suppliesBatch, ctx);

    const deduped = ctx.PBPlantsFarm.dedupeById([
      { id: 10, name: 'Vườn B' },
      { id: 10, name: 'Vườn B (dup)' },
      { id: 11, name: 'Vườn C' }
    ]);
    expect(deduped.length).toBe(2);
    expect(deduped[0].name).toBe('Vườn B');

    ctx.PBPlantsFarm.populateFarmFilter(fakeSelect, [
      { id: 1, name: '<script>xss</script>' },
      { id: 1, name: 'Duplicate' }
    ]);
    expect(fakeSelect.innerHTML.includes('<script>')).toBe(false);
    expect(fakeSelect.innerHTML.includes('&lt;script&gt;xss&lt;/script&gt;')).toBe(true);
    expect(fakeSelect.innerHTML.includes('Duplicate')).toBe(false);

    const urls = ctx.PBPlantsTable.resolvePlantUrls({
      id: 228, farm_id: 29, gtin: '08938500000018', lot_code: 'L26', tree_code: '001', nfc_uid: '04:74:73'
    }, 29);
    expect(urls.gs1Path).toBe('/01/08938500000018/10/L26/21/001');
    expect(urls.gs1Url).toBe('https://plantbook.test/01/08938500000018/10/L26/21/001');

    const badUrls = ctx.PBPlantsTable.resolvePlantUrls({
      id: 1, farm_id: 2, public_url: 'javascript:alert(1)'
    }, 2);
    expect(badUrls.pubUrl).toBe('');

    const container = { hidden: false, textContent: '', appendChild() {} };
    ctx.PBSuppliesBatch.renderSuppliesPager(container, 2, 9, () => {});
    expect(pagerCall.page).toBe(2);
    expect(pagerCall.totalPages).toBe(9);
  });

  it('69.4 User legacy files wire #449/#178/#008/#072/#076 & preserve Lucian UX guards', () => {
    const suppliesSrc = fs.readFileSync(path.join(rootDir, 'frontend/user/js/supplies.js'), 'utf8');
    const iotSrc = fs.readFileSync(path.join(rootDir, 'frontend/user/js/modules/plants-iot-weather.js'), 'utf8');
    const plantsSrc = fs.readFileSync(path.join(rootDir, 'frontend/user/js/modules/plants.js'), 'utf8');
    const logsSrc = fs.readFileSync(path.join(rootDir, 'frontend/user/js/modules/logs.js'), 'utf8');

    expect(suppliesSrc.includes('PBSuppliesBatch') && suppliesSrc.includes('PBSuppliesTable')).toBe(true);
    expect(iotSrc.includes('PBIotLucian') && iotSrc.includes('PBIotChartsCore')).toBe(true);
    expect(plantsSrc.includes('PBPlantsTable') && plantsSrc.includes('PBPlantsBulk')).toBe(true);
    const logsPageRenderer = fs.readFileSync(path.join(rootDir, 'frontend/user/js/modules/logs/logs-page-renderer.js'), 'utf8');
    const logsUx = fs.readFileSync(path.join(rootDir, 'frontend/user/js/modules/logs/logs-ux-helpers.js'), 'utf8');
    expect(logsSrc.includes('PBLogsPageRenderer') && logsSrc.includes('PBLogsGrouping')).toBe(true);
    expect(logsPageRenderer.includes('PBLogsUX') && logsUx.includes('LucianPager449') && logsUx.includes('LucianTooltip076')).toBe(true);
  });
});
