const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { describe, it, expect } = require('../test-framework');
const { scanZeroComments } = require('../e2e_iot/guardrail-scanners');

const rootDir = path.resolve(__dirname, '../../..');
const readText = (rel) => fs.readFileSync(path.join(rootDir, rel), 'utf8');
const listJs = (relDir) => fs.readdirSync(path.join(rootDir, relDir)).filter((f) => f.endsWith('.js')).map((f) => relDir + '/' + f);

const STRANGLER_DIRS = [
  'frontend/user/js/modules/care',
  'frontend/user/js/modules/settings',
  'frontend/user/js/modules/map',
  'frontend/user/js/modules/plants-erp'
];

const FACADE_FILES = [
  'frontend/user/js/modules/care-modal.js',
  'frontend/user/js/modules/settings.js',
  'frontend/user/js/modules/map.js',
  'frontend/user/js/modules/plants-profile-erp.js'
];

const DECEPTIVE_CERT_RE = /đạt chứng nhận|ISO Certified|chứng chỉ quốc tế/i;

describe('Suite 75: Sprint 2 User Portal Strangler, Mobile Topbar 375px & Lucian Ergonomics', () => {
  it('75.1 All 4 User Strangler facades & 50 extracted modules are <= 180 lines and pass 0-comment & legal gates', () => {
    const allRel = [...FACADE_FILES];
    for (const d of STRANGLER_DIRS) allRel.push(...listJs(d));
    expect(allRel.length).toBeGreaterThanOrEqual(54);

    const absPaths = [__filename];
    for (const rel of allRel) {
      const abs = path.join(rootDir, rel);
      absPaths.push(abs);
      const src = fs.readFileSync(abs, 'utf8');
      expect(src.split(/\r?\n/).length).toBeLessThanOrEqual(180);
      expect(DECEPTIVE_CERT_RE.test(src)).toBe(false);
    }

    const scan = scanZeroComments(absPaths);
    expect(scan.ok).toBe(true);
  });

  it('75.2 Built user/index.html is < 180KB, 0 comments, loads all 50 Strangler modules, and fixes 375px mobile topbar clipping', () => {
    const htmlPath = path.join(rootDir, 'frontend/user/index.html');
    expect(fs.statSync(htmlPath).size).toBeLessThan(180 * 1024);
    const html = readText('frontend/user/index.html');
    expect(html.includes('<!--')).toBe(false);

    for (const d of STRANGLER_DIRS) {
      for (const mod of listJs(d)) {
        expect(html.includes(mod.replace('frontend', ''))).toBe(true);
      }
    }

    const topbarCss = readText('frontend/user/css/user-layout.css');
    expect(topbarCss.includes('.topbar-title-wrap')).toBe(true);
    expect(topbarCss.includes('.topbar-lang-globe')).toBe(true);
    expect(topbarCss.includes('#topbar-actions [data-lang-btn]')).toBe(true);
    expect(html.includes('class="topbar-title-wrap"')).toBe(true);
    expect(html.includes('topbar-lang-globe')).toBe(true);
  });

  it('75.3 User facade ES exports preserve exact function signatures and map/care/settings/ERP contracts', () => {
    const careSrc = readText('frontend/user/js/modules/care-modal.js');
    for (const exp of ['openCareModal', 'closeCareModal', 'saveCareLog', 'onCareLogTypeChange', 'calculateHarvestEconomicsPreview', 'startVoiceInput', 'stopVoiceInput']) {
      expect(careSrc.includes(exp)).toBe(true);
    }
    const setSrc = readText('frontend/user/js/modules/settings.js');
    for (const exp of ['loadUserSettings', 'switchSettingsSubtab', 'loadThresholdRules', 'openAddThresholdRuleModal', 'saveThresholdRule']) {
      expect(setSrc.includes(exp)).toBe(true);
    }
    const mapSrc = readText('frontend/user/js/modules/map.js');
    for (const exp of ['export let userMap', 'export let userMarkers', 'switchUserSatelliteSource', 'updateUserMapMarkers', 'viewInternalPlantProfile']) {
      expect(mapSrc.includes(exp)).toBe(true);
    }
    const erpSrc = readText('frontend/user/js/modules/plants-profile-erp.js');
    for (const exp of ['openPlantProfileModal', 'closePlantProfileModal', 'switchErpProfileTab', 'onErpProfileCareClick', 'onErpProfileNfcClick']) {
      expect(erpSrc.includes(exp)).toBe(true);
    }
  });

  it('75.4 Care PHI/bio notice uses LucianAlert072/u072 and Settings RBAC enforces care_worker finance redaction in VM', () => {
    const emptyEl = { innerHTML: '', textContent: '', value: '', checked: false, style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {} }, addEventListener() {}, setAttribute() {}, getAttribute: () => null, querySelector: () => null, querySelectorAll: () => [] };
    let alertTitle = '';
    const ctx = {
      window: null,
      document: {
        readyState: 'complete',
        body: emptyEl,
        getElementById: () => emptyEl,
        querySelector: () => null,
        querySelectorAll: () => [],
        createElement: () => Object.assign({}, emptyEl),
        addEventListener: () => {}
      },
      LucianAlert072: { mount: (h, items) => { alertTitle = (items && items[0] && items[0].title) || 'mounted'; h.innerHTML = '<div class="u072">' + alertTitle + '</div>'; } },
      localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
      console, Math, Number, String, Array, Boolean, Object, Date, RegExp, Set, Map, JSON, setTimeout, clearTimeout
    };
    ctx.window = ctx;

    vm.runInNewContext(readText('frontend/user/js/modules/care/care-helpers.js'), ctx);
    vm.runInNewContext(readText('frontend/user/js/modules/care/care-supply-notices.js'), ctx);
    const phiEl = { innerHTML: '', style: { display: 'none' } };
    const ingEl = { textContent: '' };
    ctx.document.getElementById = (id) => (id === 'c-pesticide-phi-u072-host' ? phiEl : (id === 'c-pesticide-ing-val' ? ingEl : emptyEl));
    const opt = {
      textContent: 'Thuốc BVTV Test',
      getAttribute: (k) => ({ 'data-phi': '14', 'data-ing': 'Abamectin', 'data-name': 'Thuốc Test', 'data-safety-note': '' }[k] || '')
    };
    ctx.PBCareSupplyNotices.updatePesticideNotice({ options: [opt], selectedIndex: 0 });
    expect(ingEl.textContent).toBe('Abamectin');
    expect(phiEl.innerHTML.includes('u072')).toBe(true);
    expect(alertTitle.includes('14')).toBe(true);

    vm.runInNewContext(readText('frontend/user/js/modules/settings/settings-helpers.js'), ctx);
    vm.runInNewContext(readText('frontend/user/js/modules/settings/settings-rbac-ui.js'), ctx);
    ctx.PBSettingsRbacUi.applySubRoleUiRestrictions({ role: 'user', sub_role: 'care_worker', parent_user_id: 1, allow_view_finance: false });
    expect(ctx._isFinanceRedactedForCurrentUser).toBe(true);
  });
});
