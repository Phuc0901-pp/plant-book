const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { describe, it, expect } = require('../test-framework');
const { scanZeroComments } = require('../e2e_iot/guardrail-scanners');

const rootDir = path.resolve(__dirname, '../../..');
const lineCount = (rel) => fs.readFileSync(path.join(rootDir, rel), 'utf8').split(/\r?\n/).length;

const LUCIAN_V3_FILES = [
  'frontend/assets/css/lucian/lucian-tour-197.css',
  'frontend/assets/js/lucian/lucian-tour-197.js',
  'frontend/assets/css/lucian/lucian-wizard-042.css',
  'frontend/assets/js/lucian/lucian-wizard-042.js',
  'frontend/assets/css/lucian/lucian-faq-044.css',
  'frontend/assets/js/lucian/lucian-faq-044.js'
];

const GUIDE_MODULES = [
  'frontend/user/js/modules/guide/guide-sop-data.js',
  'frontend/user/js/modules/guide/guide-progress-engine.js',
  'frontend/user/js/modules/guide/guide-tour-runner.js',
  'frontend/user/js/modules/guide/guide-print-a4.js'
];

const DECEPTIVE_CERT_RE = /đạt chứng nhận|ISO Certified|chứng chỉ quốc tế/i;

function loadGuideSandbox(extra = {}) {
  const store = {};
  const ctx = Object.assign({
    window: {},
    console,
    Math,
    Number,
    String,
    Array,
    Boolean,
    Object,
    Date,
    localStorage: {
      getItem: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v); },
      removeItem: (k) => { delete store[k]; }
    }
  }, extra);
  ctx.window = ctx;
  for (const rel of GUIDE_MODULES) {
    const src = fs.readFileSync(path.join(rootDir, rel), 'utf8');
    vm.runInNewContext(src, ctx);
  }
  return { ctx, store };
}

describe('Suite 72: User Guide 6-Step SOP Engine, RBAC Progress & Lucian v3 Tour', () => {
  it('72.1 All 6 Lucian v3 files exist, < 140 lines, MIT banner, reduced-motion, GPU keyframes & 0 onclick=', () => {
    for (const rel of LUCIAN_V3_FILES) {
      const abs = path.join(rootDir, rel);
      expect(fs.existsSync(abs)).toBe(true);
      const src = fs.readFileSync(abs, 'utf8');
      expect(lineCount(rel)).toBeLessThan(140);
      expect(src.includes('MIT License')).toBe(true);
      expect(src.includes('onclick=')).toBe(false);
      if (rel.endsWith('.css')) {
        expect(src.includes('@media (prefers-reduced-motion: reduce)')).toBe(true);
        const kfMatches = src.match(/@keyframes[\s\S]*?\}\s*\}/g) || [];
        for (const kf of kfMatches) {
          expect(/(?:^|[;{])\s*(width|height|top|left)\s*:/i.test(kf)).toBe(false);
        }
      }
    }
  });

  it('72.2 All 4 guide modules are <= 175 lines, 0 comments, 0 onclick=, and legally compliant', () => {
    const absPaths = [];
    for (const rel of GUIDE_MODULES) {
      const abs = path.join(rootDir, rel);
      expect(fs.existsSync(abs)).toBe(true);
      absPaths.push(abs);
      expect(lineCount(rel)).toBeLessThanOrEqual(175);
      const src = fs.readFileSync(abs, 'utf8');
      expect(src.includes('onclick=')).toBe(false);
      expect(DECEPTIVE_CERT_RE.test(src)).toBe(false);
    }
    const scan = scanZeroComments(absPaths);
    expect(scan.ok).toBe(true);
    const selfScan = scanZeroComments([__filename]);
    expect(selfScan.ok).toBe(true);
  });

  it('72.3 PBUserGuideProgress computes 0%/50%/100% and enforces RBAC Owner (6 steps) vs Sub-users (5 steps)', () => {
    const { ctx } = loadGuideSandbox();
    const { PBUserGuideData, PBUserGuideProgress } = ctx;

    expect(PBUserGuideData.SOP_STEPS.length).toBe(6);
    expect(PBUserGuideData.FAQ_ITEMS.length).toBe(6);

    const ownerRbac = { isOwner: true, subRole: 'farm_owner' };
    const ownerSteps = PBUserGuideProgress.getVisibleSteps(ownerRbac);
    expect(ownerSteps.length).toBe(6);
    expect(ownerSteps.some((s) => s.id === 'step_iot_rules')).toBe(true);

    for (const subRbac of [
      { subRole: 'manager' },
      { subRole: 'care_worker' },
      { subRole: 'auditor_readonly' },
      { subRole: 'sub_user' },
      { isOwner: true, isReadonlyAuditor: true }
    ]) {
      const steps = PBUserGuideProgress.getVisibleSteps(subRbac);
      expect(steps.length).toBe(5);
      expect(steps.some((s) => s.id === 'step_iot_rules')).toBe(false);
    }

    const p0 = PBUserGuideProgress.computeUserOnboardingProgress({}, ownerRbac);
    expect(p0.completedCount).toBe(0);
    expect(p0.totalSteps).toBe(6);
    expect(p0.percent).toBe(0);
    expect(p0.nextStepId).toBe('step_farm');

    const p50 = PBUserGuideProgress.computeUserOnboardingProgress({
      farmsCount: 1,
      plantsCount: 3,
      logsCount: 2,
      suppliesCount: 0,
      alertRulesCount: 0,
      exportedOrReviewedProfile: false
    }, ownerRbac);
    expect(p50.completedCount).toBe(3);
    expect(p50.totalSteps).toBe(6);
    expect(p50.percent).toBe(50);
    expect(p50.nextStepId).toBe('step_supplies');

    const p100 = PBUserGuideProgress.computeUserOnboardingProgress({
      farmsCount: 2,
      plantsCount: 12,
      logsCount: 5,
      suppliesCount: 4,
      alertRulesCount: 1,
      exportedOrReviewedProfile: true
    }, ownerRbac);
    expect(p100.completedCount).toBe(6);
    expect(p100.totalSteps).toBe(6);
    expect(p100.percent).toBe(100);
    expect(p100.nextStepId).toBe(null);

    const subP100 = PBUserGuideProgress.computeUserOnboardingProgress({
      farmsCount: 1,
      plantsCount: 4,
      logsCount: 1,
      suppliesCount: 1,
      alertRulesCount: 0,
      exportedOrReviewedProfile: true
    }, { subRole: 'care_worker' });
    expect(subP100.totalSteps).toBe(5);
    expect(subP100.completedCount).toBe(5);
    expect(subP100.percent).toBe(100);
    expect(subP100.nextStepId).toBe(null);
  });

  it('72.4 PBUserGuideTour skips hidden selectors, enforces RBAC stops, and sets pb_user_tour_v1_done', () => {
    let startedSteps = null;
    let startedOpts = null;
    const visibleSet = new Set([
      '.sidebar .nav-item[data-page="myplants"]',
      '.sidebar .nav-item[data-page="supplies"]',
      '.sidebar .nav-item[data-page="logs"]',
      '#offline-sync-badge'
    ]);
    const fakeDoc = {
      querySelector: (sel) => {
        if (!visibleSet.has(sel)) return null;
        return { getBoundingClientRect: () => ({ width: 80, height: 32 }) };
      }
    };
    const { ctx, store } = loadGuideSandbox({
      document: fakeDoc,
      getComputedStyle: () => ({ display: 'flex', visibility: 'visible', opacity: '1' }),
      LucianTour197: {
        start: (steps, opts) => {
          startedSteps = steps;
          startedOpts = opts;
        }
      }
    });

    const ownerStops = ctx.PBUserGuideTour.buildTourStops({ isOwner: true });
    const workerStops = ctx.PBUserGuideTour.buildTourStops({ subRole: 'care_worker' });
    expect(ownerStops.length).toBe(6);
    expect(ownerStops.some((s) => s.id === 'tour_iot_rules')).toBe(true);
    expect(workerStops.length).toBe(5);
    expect(workerStops.some((s) => s.id === 'tour_iot_rules')).toBe(false);

    const launched = ctx.PBUserGuideTour.maybeAutoStartOnce({ subRole: 'care_worker' });
    expect(launched).toBe(true);
    expect(startedSteps.length).toBe(4);
    expect(startedSteps.every((s) => visibleSet.has(s.selector))).toBe(true);

    startedOpts.onComplete();
    expect(store.pb_user_tour_v1_done).toBe('1');
    expect(ctx.PBUserGuideTour.maybeAutoStartOnce({ isOwner: true })).toBe(false);
  });

  it('72.5 PBUserGuidePrint & PBUserGuideData escape XSS payloads and render compliant A4 guide', () => {
    const toasts = [];
    const { ctx } = loadGuideSandbox({
      open: () => null,
      toast: (msg, type) => toasts.push({ msg, type })
    });

    ctx.PBUserGuideData.SOP_STEPS[0].title = '<img src=x onerror=alert(1)>';
    ctx.PBUserGuideData.FAQ_ITEMS[0].question = '<script>evil()</script>';
    ctx.PBUserGuideData.FAQ_ITEMS[0].answer = 'Test "quoted" & <svg onload=alert(2)>';

    const html = ctx.PBUserGuidePrint.buildPrintableHtml({ isOwner: true });
    expect(html.includes('<img src=x')).toBe(false);
    expect(html.includes('<script>evil()</script>')).toBe(false);
    expect(html.includes('<svg onload=')).toBe(false);
    expect(html.includes('&lt;img src=x onerror=alert(1)&gt;')).toBe(true);
    expect(html.includes('&lt;script&gt;evil()&lt;/script&gt;')).toBe(true);
    expect(html.includes('10-15')).toBe(true);
    expect(html.includes('onclick=')).toBe(false);
    expect(DECEPTIVE_CERT_RE.test(html)).toBe(false);

    const openedWhenBlocked = ctx.PBUserGuidePrint.openPrintableA4Guide({ isOwner: true });
    expect(openedWhenBlocked).toBe(false);
    expect(toasts.length).toBe(1);
    expect(toasts[0].type).toBe('warning');
  });
});
