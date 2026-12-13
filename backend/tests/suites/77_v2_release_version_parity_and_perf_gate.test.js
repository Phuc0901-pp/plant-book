const fs = require('fs');
const path = require('path');
const { describe, it, expect } = require('../test-framework');
const { scanZeroComments } = require('../e2e_iot/guardrail-scanners');

const rootDir = path.resolve(__dirname, '../../..');
const readText = (rel) => fs.readFileSync(path.join(rootDir, rel), 'utf8');

const VERSION_TARGETS = [
  'config/app.config.json',
  'backend/package.json',
  'backend/routes/version.js',
  'frontend/user/index.html',
  'frontend/admin/index.html',
  'frontend/user/sw.js',
  'frontend/user/js/core/config.js',
  'frontend/admin/js/core/config.js',
  'frontend/public/plant.html',
  'frontend/public/report.html',
  'frontend/public/map.html',
  'frontend/public/sub.html',
  'frontend/public/mobile-preview.html',
  'mobile_app/pubspec.yaml',
  'mobile_app/lib/core/state/app_state_and_concepts.dart',
  'mobile_app/test/widget_test.dart',
  '.github/workflows/build-apk.yml',
  '.github/workflows/build-ios.yml'
];

const ALL_STRANGLER_FACADES = [
  'frontend/public/js/plant.js',
  'frontend/public/js/plant-export-certs.js',
  'frontend/public/js/report.js',
  'frontend/public/js/i18n-engine.js',
  'frontend/user/js/modules/care-modal.js',
  'frontend/user/js/modules/settings.js',
  'frontend/user/js/modules/map.js',
  'frontend/user/js/modules/plants-profile-erp.js',
  'frontend/admin/js/iot-modules.js',
  'frontend/admin/js/users.js'
];

describe('Suite 77: Sprint 4 Platform v2.0.0 Parity, Legacy Debt Elimination & Final Release Gate', () => {
  it('77.1 Web User, Admin, Public, Service Worker, API & Mobile App all report version 2.0.0 / v2.0.0', () => {
    const appCfg = JSON.parse(readText('config/app.config.json'));
    expect(appCfg.app.version).toBe('2.0.0');
    expect(appCfg.app.versionTag).toBe('v2.0.0');
    expect(appCfg.app.buildNumber).toBeGreaterThanOrEqual(22);

    const pkg = JSON.parse(readText('backend/package.json'));
    expect(pkg.version).toBe('2.0.0');

    expect(readText('backend/routes/version.js').includes("versionTag: 'v2.0.0'")).toBe(true);
    expect(readText('frontend/user/index.html').includes('v2.0.0')).toBe(true);
    expect(readText('frontend/admin/index.html').includes('v2.0.0')).toBe(true);
    expect(readText('frontend/user/sw.js').includes('pb-farmer-cache-v2.0.0')).toBe(true);
    expect(readText('frontend/user/js/core/config.js').includes('"versionTag": "v2.0.0"')).toBe(true);
    expect(readText('frontend/admin/js/core/config.js').includes('"versionTag": "v2.0.0"')).toBe(true);
    expect(readText('frontend/public/plant.html').includes('<span class="app-version-badge">v2.0.0</span>')).toBe(true);
    expect(readText('frontend/public/report.html').includes('?v=v2.0.0-')).toBe(true);
    expect(readText('frontend/public/map.html').includes('?v=v2.0.0-')).toBe(true);
    expect(readText('frontend/public/sub.html').includes('?v=v2.0.0-')).toBe(true);
    expect(readText('frontend/public/mobile-preview.html').includes('v2.0.0')).toBe(true);
    expect(readText('mobile_app/pubspec.yaml').includes(`version: 2.0.0+${appCfg.app.buildNumber}`)).toBe(true);
    expect(readText('mobile_app/lib/core/state/app_state_and_concepts.dart').includes("appVersion = 'v2.0.0'")).toBe(true);
  });

  it('77.2 Zero stale 1.3.7 version literals remain across Web, API & Mobile release targets', () => {
    for (const rel of VERSION_TARGETS) {
      expect(readText(rel).includes('1.3.7')).toBe(false);
    }
  });

  it('77.3 All 10 Strangler facades are <= 180 lines and compiled portals meet strict byte budgets', () => {
    for (const rel of ALL_STRANGLER_FACADES) {
      const lines = readText(rel).split(/\r?\n/).length;
      expect(lines).toBeLessThanOrEqual(180);
    }
    expect(fs.statSync(path.join(rootDir, 'frontend/user/index.html')).size).toBeLessThan(180 * 1024);
    expect(fs.statSync(path.join(rootDir, 'frontend/admin/index.html')).size).toBeLessThan(120 * 1024);
  });

  it('77.4 Suite 77 complies with INFRA-09 zero-comment gate', () => {
    expect(scanZeroComments([__filename]).ok).toBe(true);
  });
});
