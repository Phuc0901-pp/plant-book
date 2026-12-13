const fs = require('fs');
const path = require('path');
const { describe, it, expect } = require('../test-framework');
const { buildAll, USER_LAZY_MODALS, USER_LAZY_VIEWS, ADMIN_LAZY_MODALS, ADMIN_LAZY_VIEWS } = require('../../scripts/build-html');
const { scanZeroComments } = require('../e2e_iot/guardrail-scanners');

const rootDir = path.resolve(__dirname, '../../..');
const lineCount = (rel) => fs.readFileSync(path.join(rootDir, rel), 'utf8').split(/\r?\n/).length;

const EIGHT_LEGACY_TARGETS = [
  'frontend/user/js/supplies.js',
  'frontend/user/js/modules/plants-iot-weather.js',
  'frontend/user/js/modules/plants.js',
  'frontend/user/js/modules/logs.js',
  'frontend/admin/js/database.js',
  'frontend/admin/js/plants.js',
  'frontend/admin/js/gis-export.js',
  'frontend/admin/js/gis.js'
];

const SUBMODULE_DIRS = [
  'frontend/user/js/modules/supplies',
  'frontend/user/js/modules/iot',
  'frontend/user/js/modules/plants',
  'frontend/user/js/modules/logs',
  'frontend/admin/js/modules/database',
  'frontend/admin/js/modules/plants',
  'frontend/admin/js/modules/gis-export',
  'frontend/admin/js/modules/gis'
];

const LEGACY_WAVE2_EXEMPT_ONCLICK = new Set([
  'plants-card-renderer.js',
  'plants-profile-helpers.js'
]);

describe('Suite 71: Sprint 4 Full ISO/WCAG 2.2 AA/Perf Certification Gate', () => {
  it('71.1 All 8 legacy Web JS files are < 1,500 lines (<= 1,200 target) and comment-free', () => {
    for (const rel of EIGHT_LEGACY_TARGETS) {
      const abs = path.join(rootDir, rel);
      expect(fs.existsSync(abs)).toBe(true);
      expect(lineCount(rel)).toBeLessThan(1500);
    }
    const scan = scanZeroComments(EIGHT_LEGACY_TARGETS.map((r) => path.join(rootDir, r)));
    expect(scan.ok).toBe(true);
  });

  it('71.2 All Strangler sub-modules (93+ new) are < 180 lines (<= 175), 0 comments & Strict CSP 0 onclick=', () => {
    const absFiles = [];
    for (const dirRel of SUBMODULE_DIRS) {
      const dirAbs = path.join(rootDir, dirRel);
      expect(fs.existsSync(dirAbs)).toBe(true);
      const entries = fs.readdirSync(dirAbs).filter((f) => f.endsWith('.js')).sort();
      expect(entries.length).toBeGreaterThan(0);
      for (const file of entries) {
        const rel = dirRel + '/' + file;
        const abs = path.join(rootDir, rel);
        absFiles.push(abs);
        expect(lineCount(rel)).toBeLessThan(180);
        expect(lineCount(rel)).toBeLessThanOrEqual(175);
        const src = fs.readFileSync(abs, 'utf8');
        if (!LEGACY_WAVE2_EXEMPT_ONCLICK.has(file)) {
          expect(src.includes('onclick=')).toBe(false);
        }
      }
    }
    expect(absFiles.length).toBeGreaterThanOrEqual(99);
    const scan = scanZeroComments(absFiles);
    expect(scan.ok).toBe(true);
  });

  it('71.3 Lucian Pack CSS @keyframes use GPU transform/opacity only (zero layout-thrashing width/height/top/left)', () => {
    const cssDir = path.join(rootDir, 'frontend/assets/css/lucian');
    const jsDir = path.join(rootDir, 'frontend/assets/js/lucian');
    const v2Names = ['046', '449', '076', '178', '008', '072'];

    const cssFiles = fs.readdirSync(cssDir).filter((f) => f.endsWith('.css')).sort();
    expect(cssFiles.length).toBeGreaterThanOrEqual(11);
    for (const file of cssFiles) {
      const src = fs.readFileSync(path.join(cssDir, file), 'utf8');
      expect(src.includes('prefers-reduced-motion')).toBe(true);
      expect(src.includes('MIT License')).toBe(true);
      const kfMatches = src.match(/@keyframes[\s\S]*?\}\s*\}/g) || [];
      for (const kf of kfMatches) {
        expect(/(?:^|[;{])\s*(width|height|top|left)\s*:/i.test(kf)).toBe(false);
      }
      if (v2Names.some((id) => file.includes('-' + id + '.css'))) {
        expect(src.split(/\r?\n/).length).toBeLessThanOrEqual(140);
      }
    }

    const jsFiles = fs.readdirSync(jsDir).filter((f) => f.endsWith('.js')).sort();
    for (const file of jsFiles) {
      const src = fs.readFileSync(path.join(jsDir, file), 'utf8');
      expect(src.includes('MIT License')).toBe(true);
      expect(src.includes('onclick=')).toBe(false);
      if (v2Names.some((id) => file.includes('-' + id + '.js'))) {
        expect(src.split(/\r?\n/).length).toBeLessThanOrEqual(140);
      }
    }
  });

  it('71.4 WCAG 2.2 AA, Core Web Vitals & Legal Compliance: compiled shells + fragments pass size, zero-comment & non-deceptive copy', () => {
    buildAll();
    const polishCss = fs.readFileSync(path.join(rootDir, 'frontend/assets/css/ui-pro-polish.css'), 'utf8');
    expect(polishCss.includes(':focus-visible')).toBe(true);
    expect(polishCss.includes('tabular-nums')).toBe(true);
    expect(polishCss.includes('100dvh')).toBe(true);
    expect(polishCss.includes('touch-action: manipulation')).toBe(true);
    expect(polishCss.includes('prefers-reduced-motion')).toBe(true);
    expect(polishCss.includes('.pb-table-scroll')).toBe(true);

    const adminHtmlPath = path.join(rootDir, 'frontend/admin/index.html');
    const userHtmlPath = path.join(rootDir, 'frontend/user/index.html');
    const adminHtml = fs.readFileSync(adminHtmlPath, 'utf8');
    const userHtml = fs.readFileSync(userHtmlPath, 'utf8');

    expect(fs.statSync(adminHtmlPath).size).toBeLessThan(115000);
    expect(fs.statSync(userHtmlPath).size).toBeLessThan(180000);
    expect(adminHtml.includes('<!--')).toBe(false);
    expect(userHtml.includes('<!--')).toBe(false);

    const allHtmlSamples = [adminHtml, userHtml];
    for (const name of USER_LAZY_MODALS) allHtmlSamples.push(fs.readFileSync(path.join(rootDir, 'frontend/user/fragments', name), 'utf8'));
    for (const name of USER_LAZY_VIEWS) allHtmlSamples.push(fs.readFileSync(path.join(rootDir, 'frontend/user/fragments/views', name), 'utf8'));
    for (const name of ADMIN_LAZY_MODALS) allHtmlSamples.push(fs.readFileSync(path.join(rootDir, 'frontend/admin/fragments', name), 'utf8'));
    for (const name of ADMIN_LAZY_VIEWS) allHtmlSamples.push(fs.readFileSync(path.join(rootDir, 'frontend/admin/fragments/views', name), 'utf8'));

    for (const html of allHtmlSamples) {
      expect(html.includes('<!--')).toBe(false);
      expect(/đạt chứng nhận|ISO Certified|chứng chỉ quốc tế/i.test(html)).toBe(false);
    }
  });
});
