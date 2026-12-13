const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { describe, it, expect } = require('../test-framework');
const { scanZeroComments } = require('../e2e_iot/guardrail-scanners');

const rootDir = path.resolve(__dirname, '../../..');
const readText = (rel) => fs.readFileSync(path.join(rootDir, rel), 'utf8');
const listJs = (relDir) => fs.readdirSync(path.join(rootDir, relDir)).filter((f) => f.endsWith('.js')).map((f) => relDir + '/' + f);

const ADMIN_DIRS = [
  'frontend/admin/js/modules/iot',
  'frontend/admin/js/modules/users'
];

const ADMIN_FACADES = [
  'frontend/admin/js/iot-modules.js',
  'frontend/admin/js/users.js'
];

const DECEPTIVE_CERT_RE = /đạt chứng nhận|ISO Certified|chứng chỉ quốc tế/i;

describe('Suite 76: Sprint 3 Admin Portal Strangler (IoT Modules & Users) & Lucian Gate', () => {
  it('76.1 All 2 Admin facades & 24 extracted modules are <= 180 lines, 0 comments, 0 onclick= & legally compliant', () => {
    const allRel = [...ADMIN_FACADES];
    for (const d of ADMIN_DIRS) allRel.push(...listJs(d));
    expect(allRel.length).toBeGreaterThanOrEqual(26);

    const absPaths = [__filename];
    for (const rel of allRel) {
      const abs = path.join(rootDir, rel);
      absPaths.push(abs);
      const src = fs.readFileSync(abs, 'utf8');
      expect(src.split(/\r?\n/).length).toBeLessThanOrEqual(180);
      expect(src.includes('onclick=')).toBe(false);
      expect(DECEPTIVE_CERT_RE.test(src)).toBe(false);
    }

    const scan = scanZeroComments(absPaths);
    expect(scan.ok).toBe(true);
  });

  it('76.2 Built admin/index.html is < 120KB, 0 HTML comments, loads all 24 Admin Strangler modules & Lucian UX pack', () => {
    const htmlPath = path.join(rootDir, 'frontend/admin/index.html');
    expect(fs.statSync(htmlPath).size).toBeLessThan(120 * 1024);
    const html = readText('frontend/admin/index.html');
    expect(html.includes('<!--')).toBe(false);

    for (const d of ADMIN_DIRS) {
      for (const mod of listJs(d)) {
        expect(html.includes(mod.replace('frontend', ''))).toBe(true);
      }
    }
    for (const luc of ['lucian-pager-449', 'lucian-bulk-178', 'lucian-digits-098', 'lucian-copy-008']) {
      expect(html.includes(luc)).toBe(true);
    }
  });

  it('76.3 Admin facades preserve Suite 26 escapeHtml and Suite 49 studioResizeRaf/cardsResizeRaf invariants', () => {
    const iotSrc = readText('frontend/admin/js/iot-modules.js');
    const usersSrc = readText('frontend/admin/js/users.js');
    expect(iotSrc.includes('studioResizeRaf')).toBe(true);
    expect(iotSrc.includes('cardsResizeRaf')).toBe(true);
    expect(usersSrc.includes('escapeHtml(r.full_name || r.email)')).toBe(true);
  });

  it('76.4 Admin IoT & Users facades initialize and expose all expected window globals in VM', () => {
    const emptyEl = {
      innerHTML: '', textContent: '', value: '', checked: false, style: {}, dataset: {},
      classList: { add() {}, remove() {}, toggle() {} },
      addEventListener() {}, setAttribute() {}, getAttribute: () => null,
      querySelector: () => null, querySelectorAll: () => [],
      closest: () => null
    };
    const ctx = {
      window: null,
      document: {
        readyState: 'complete',
        cookie: '',
        body: emptyEl,
        getElementById: () => null,
        querySelector: () => null,
        querySelectorAll: () => [],
        createElement: () => Object.assign({}, emptyEl),
        addEventListener: () => {}
      },
      localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
      fetch: () => Promise.resolve({ ok: false, json: async () => ({}) }),
      requestAnimationFrame: (fn) => 1,
      console, Math, Number, String, Array, Boolean, Object, Date, RegExp, Set, Map, JSON, URLSearchParams, setTimeout, clearTimeout
    };
    ctx.window = ctx;

    const iotOrder = [
      'iotm-config.js', 'iotm-api.js', 'iotm-form-controls.js', 'iotm-customer-farm.js',
      'iotm-headers.js', 'iotm-iso-fields.js', 'iotm-chart-uid.js', 'iotm-studio-motion.js',
      'iotm-form-state.js', 'iotm-form-edit.js', 'iotm-diagnostics.js', 'iotm-table.js', 'iotm-crud.js'
    ];
    for (const f of iotOrder) vm.runInNewContext(readText('frontend/admin/js/modules/iot/' + f), ctx);
    vm.runInNewContext(readText('frontend/admin/js/iot-modules.js'), ctx);

    expect(typeof ctx.initIotModulesPage).toBe('function');
    expect(typeof ctx.loadIotModules).toBe('function');

    const userOrder = [
      'users-helpers.js', 'users-tree.js', 'users-badges.js', 'users-table.js',
      'users-plants-picker.js', 'users-modal-form.js', 'users-tier-modal.js', 'users-pending.js',
      'users-resets.js', 'users-activity.js', 'users-admin-profile.js'
    ];
    for (const f of userOrder) vm.runInNewContext(readText('frontend/admin/js/modules/users/' + f), ctx);
    vm.runInNewContext(readText('frontend/admin/js/users.js'), ctx);

    for (const fn of ['loadUsers', 'openUserModal', 'openUserTierModal', 'approveFarmerUser', 'switchUserTab', 'buildUserHierarchyTree']) {
      expect(typeof ctx[fn]).toBe('function');
    }
  });
});
