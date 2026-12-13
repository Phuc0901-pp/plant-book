const fs = require('fs');
const path = require('path');
const { buildAll } = require('../backend/scripts/build-html');

const ROOT_DIR = path.resolve(__dirname, '..');
const CONFIG_FILE = path.join(ROOT_DIR, 'config/app.config.json');

if (!fs.existsSync(CONFIG_FILE)) {
  console.error('[sync-config] Error: config/app.config.json not found!');
  process.exit(1);
}

const config = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));

const newVersionArg = process.argv[2];
if (newVersionArg && /^\d+\.\d+\.\d+$/.test(newVersionArg.replace(/^v/, ''))) {
  const cleanVer = newVersionArg.replace(/^v/, '');
  config.app.version = cleanVer;
  config.app.versionTag = 'v' + cleanVer;
  config.app.buildNumber = (config.app.buildNumber || 1) + 1;
  config.app.releaseDate = new Date().toISOString().split('T')[0];
  config.cache.swCacheName = 'pb-farmer-cache-v' + cleanVer;
  config.cache.assetVersion = cleanVer;
  config.brand.userPortalTitle = config.app.name + ' v' + cleanVer + ' — Cổng nông hộ';
  config.brand.adminPortalTitle = config.app.name + ' v' + cleanVer + ' — Quản trị';

  fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2), 'utf8');
  console.log(`[sync-config] 🚀 Bumped version to v${cleanVer} (Build ${config.app.buildNumber})`);
}

const version = config.app.version;
const versionTag = config.app.versionTag || ('v' + version);
const buildNumber = config.app.buildNumber || 1;
const swCache = config.cache.swCacheName || ('pb-farmer-cache-' + versionTag);

console.log(`[sync-config] Synchronizing configuration for ${config.app.name} (${versionTag})...`);

const pkgPath = path.join(ROOT_DIR, 'backend/package.json');
if (fs.existsSync(pkgPath)) {
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  pkg.version = version;
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
  console.log(`  ✔ backend/package.json -> ${version}`);
}

const pubspecPath = path.join(ROOT_DIR, 'mobile_app/pubspec.yaml');
if (fs.existsSync(pubspecPath)) {
  let pubspec = fs.readFileSync(pubspecPath, 'utf8');
  pubspec = pubspec.replace(/^version:\s*.*$/m, `version: ${version}+${buildNumber}`);
  fs.writeFileSync(pubspecPath, pubspec, 'utf8');
  console.log(`  ✔ mobile_app/pubspec.yaml -> ${version}+${buildNumber}`);
}

const appConstantsPath = path.join(ROOT_DIR, 'mobile_app/lib/core/constants/app_constants.dart');
if (fs.existsSync(appConstantsPath)) {
  let appConstants = fs.readFileSync(appConstantsPath, 'utf8');
  appConstants = appConstants.replace(/static const String appVersion = '[^']+';/, `static const String appVersion = '${versionTag}';`);
  fs.writeFileSync(appConstantsPath, appConstants, 'utf8');
  console.log(`  ✔ mobile_app/.../app_constants.dart -> ${versionTag}`);
}

const swPath = path.join(ROOT_DIR, 'frontend/user/sw.js');
if (fs.existsSync(swPath)) {
  let sw = fs.readFileSync(swPath, 'utf8');
  sw = sw.replace(/const CACHE_NAME = '[^']+';/, `const CACHE_NAME = '${swCache}';`);
  sw = sw.replace(/\?v=[0-9.]+/g, `?v=${version}`);
  fs.writeFileSync(swPath, sw, 'utf8');
  console.log(`  ✔ frontend/user/sw.js -> ${swCache}`);
}

const versionRoutePath = path.join(ROOT_DIR, 'backend/routes/version.js');
if (fs.existsSync(versionRoutePath)) {
  let vr = fs.readFileSync(versionRoutePath, 'utf8');
  vr = vr
    .replace(/(app:\s*\{\s*version:\s*')[^']+(')/, `$1${version}$2`)
    .replace(/(versionTag:\s*')[^']+(')/, `$1${versionTag}$2`)
    .replace(/(buildNumber:\s*)\d+/, `$1${buildNumber}`)
    .replace(/(releaseDate:\s*')[^']+(')/, `$1${config.app.releaseDate}$2`);
  fs.writeFileSync(versionRoutePath, vr, 'utf8');
  console.log(`  ✔ backend/routes/version.js -> ${versionTag}`);
}

const conceptsPath = path.join(ROOT_DIR, 'mobile_app/lib/core/state/app_state_and_concepts.dart');
if (fs.existsSync(conceptsPath)) {
  let cpDart = fs.readFileSync(conceptsPath, 'utf8');
  cpDart = cpDart
    .replace(/static const String appVersion = '[^']+';/, `static const String appVersion = '${versionTag}';`)
    .replace(/static const String buildNumber = '[^']+';/, `static const String buildNumber = '${buildNumber}';`)
    .replace(/static const String fullBuildTag = '[^']+';/, `static const String fullBuildTag = '${versionTag}+${buildNumber}';`)
    .replace(/static const String clientVersionHeader = '[^']+';/, `static const String clientVersionHeader = '${version}+${buildNumber}';`)
    .replace(/PlantBookMobileApp\/[0-9.]+/g, `PlantBookMobileApp/${version}`)
    .replace(/Sổ Nông Tân Bảo v[0-9.]+/g, `Sổ Nông Tân Bảo ${versionTag}`);
  fs.writeFileSync(conceptsPath, cpDart, 'utf8');
  console.log(`  ✔ mobile_app/.../app_state_and_concepts.dart -> ${versionTag}+${buildNumber}`);
}

const publicPlantPath = path.join(ROOT_DIR, 'frontend/public/plant.html');
if (fs.existsSync(publicPlantPath)) {
  let pHtml = fs.readFileSync(publicPlantPath, 'utf8');
  pHtml = pHtml.replace(/(<span class="app-version-badge">)[^<]*(<\/span>)/g, `$1${versionTag}$2`);
  fs.writeFileSync(publicPlantPath, pHtml, 'utf8');
  console.log(`  ✔ frontend/public/plant.html badge -> ${versionTag}`);
}

const mobilePreviewPath = path.join(ROOT_DIR, 'frontend/public/mobile-preview.html');
if (fs.existsSync(mobilePreviewPath)) {
  let mHtml = fs.readFileSync(mobilePreviewPath, 'utf8');
  mHtml = mHtml.replace(/Sổ Nông Tân Bảo v[0-9.]+/g, `Sổ Nông Tân Bảo ${versionTag}`);
  fs.writeFileSync(mobilePreviewPath, mHtml, 'utf8');
  console.log(`  ✔ frontend/public/mobile-preview.html -> ${versionTag}`);
}

const userConfigJs = path.join(ROOT_DIR, 'frontend/user/js/core/config.js');
const adminConfigJs = path.join(ROOT_DIR, 'frontend/admin/js/core/config.js');

const userConfigCode = `/* ═══════════════════════════════════════════════════════════════
   Plant Book – User Portal
   core/config.js — Centralized App Configuration (SSOT)
   ═══════════════════════════════════════════════════════════════ */

export const APP_CONFIG = ${JSON.stringify(config, null, 2)};

export function getAppVersion() {
  return APP_CONFIG.app.versionTag;
}

export function getAppName() {
  return APP_CONFIG.app.name;
}

export function getBrandInfo() {
  return APP_CONFIG.brand;
}

export function getAppConfig() {
  return APP_CONFIG;
}

/**
 * Dynamically synchronizes application version from database via /api/version
 */
export async function syncAppVersionFromDB() {
  try {
    const res = await fetch('/api/version');
    if (!res.ok) return APP_CONFIG.app;
    const data = await res.json();
    if (data.versionTag) {
      APP_CONFIG.app.version = data.version;
      APP_CONFIG.app.versionTag = data.versionTag;
      APP_CONFIG.app.buildNumber = data.buildNumber;
      updateAppVersionInDOM(data.versionTag);
    }
    return APP_CONFIG.app;
  } catch (err) {
    console.warn('[config] Could not sync version from DB:', err.message);
    return APP_CONFIG.app;
  }
}

/**
 * Updates version tags across the DOM dynamically
 */
export function updateAppVersionInDOM(versionTag) {
  if (!versionTag) return;
  document.querySelectorAll('.app-version-badge, .app-version-tag, [data-app-version]').forEach(el => {
    el.textContent = versionTag;
  });
}
`;

fs.writeFileSync(userConfigJs, userConfigCode, 'utf8');
fs.writeFileSync(adminConfigJs, userConfigCode, 'utf8');
console.log(`  ✔ frontend core config.js files synced`);

console.log('[sync-config] Compiling HTML templates...');
buildAll();
console.log(`[sync-config] 🎉 All project configurations synchronized successfully with SSOT!`);
