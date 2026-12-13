const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const FRONTEND_DIR = path.join(__dirname, '../../frontend');
const CONFIG_PATH = path.join(__dirname, '../../config/app.config.json');
const USER_LAZY_MODALS = [
  'plant-create-modal.html',
  'plant-profile-modal.html',
  'notification-rule-modal.html',
  'field-tagging-modal.html',
  'farm-modals.html',
  'reorder-gps-modal.html',
  'pro-modal.html',
  'care-modal.html',
  'supply-modals.html',
  'nfc-modal.html',
  'nfc-inventory-modal.html'
];
const USER_LAZY_VIEWS = [
  'supplies.html',
  'logs.html',
  'guide.html',
  'profile.html'
];
const ADMIN_LAZY_MODALS = [
  'plant-modal.html',
  'schema-modal.html',
  'user-modal.html',
  'user-tier-modal.html',
  'supply-modals.html',
  'qr-modal.html',
  'nfc-inventory-modal.html',
  'nfc-import-modal.html',
  'field-tagging-modal.html',
  'utility-modals.html',
  'ai-knowledge-modal.html',
  'ai-qa-modal.html'
];
const ADMIN_LAZY_VIEWS = [
  'users.html',
  'ai-training.html',
  'iot-modules.html',
  'gs1-console.html',
  'database/cultivation.html',
  'database/nfc-inventory.html',
  'database/devices.html',
  'database/schemas.html',
  'database/supplies.html',
  'database/media.html',
  'database/history.html',
  'database/check.html',
  'database/version.html'
];

function stripHtmlComments(html) {
  return String(html || '').replace(/<!--[\s\S]*?-->/g, '');
}

function loadAppConfig() {
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
    }
  } catch (err) {
    console.warn('[build-html] Could not read app.config.json, using defaults', err.message);
  }
  return {
    app: { name: 'Sổ Nông Tân Bảo Agtech', version: '1.3.5', versionTag: 'v1.3.5' },
    brand: {
      copyright: 'Sổ Nông Tân Bảo · Bản quyền © 2026 TBSG Agtech',
      company: 'TBSG Agtech',
      userPortalTitle: 'Sổ Nông Tân Bảo Agtech v1.3.5 — Cổng nông hộ',
      adminPortalTitle: 'Sổ Nông Tân Bảo Agtech v1.3.5 — Quản trị'
    },
    cache: { swCacheName: 'pb-farmer-cache-v1.3.5' }
  };
}

function applyPlaceholders(content, config) {
  const cfg = config || loadAppConfig();
  const versionTag = cfg.app?.versionTag || ('v' + (cfg.app?.version || '1.3.5'));
  const appName = cfg.app?.name || 'Sổ Nông Tân Bảo Agtech';
  const copyright = cfg.brand?.copyright || 'Sổ Nông Tân Bảo · Bản quyền © 2026 TBSG Agtech';
  const owner = cfg.brand?.owner || 'TBSG Agtech © 2026';
  const company = cfg.brand?.company || 'TBSG Agtech';
  const userTitle = cfg.brand?.userPortalTitle || `${appName} ${versionTag} — Cổng nông hộ`;
  const adminTitle = cfg.brand?.adminPortalTitle || `${appName} ${versionTag} — Quản trị`;
  const swCache = cfg.cache?.swCacheName || `pb-farmer-cache-${versionTag}`;

  return content
    .replace(/\{\{APP_VERSION\}\}/g, versionTag)
    .replace(/\{\{APP_NAME\}\}/g, appName)
    .replace(/\{\{APP_COPYRIGHT\}\}/g, copyright)
    .replace(/\{\{APP_OWNER\}\}/g, owner)
    .replace(/\{\{COMPANY_NAME\}\}/g, company)
    .replace(/\{\{USER_PORTAL_TITLE\}\}/g, userTitle)
    .replace(/\{\{ADMIN_PORTAL_TITLE\}\}/g, adminTitle)
    .replace(/\{\{SW_CACHE_NAME\}\}/g, swCache);
}

function resolveLocalFrontendAsset(urlPath, frontendDir = FRONTEND_DIR) {
  if (!urlPath || typeof urlPath !== 'string') return null;
  if (/^(?:https?:)?\/\//i.test(urlPath) || urlPath.startsWith('data:')) return null;
  const cleanRel = urlPath.split('?')[0].split('#')[0].replace(/^\/+/, '');
  if (!cleanRel) return null;

  const directCandidate = path.resolve(frontendDir, cleanRel);
  if (directCandidate.startsWith(path.resolve(frontendDir)) && fs.existsSync(directCandidate) && fs.statSync(directCandidate).isFile()) {
    return directCandidate;
  }

  const publicDir = path.resolve(frontendDir, 'public');
  const publicCandidate = path.resolve(publicDir, cleanRel);
  if (publicCandidate.startsWith(publicDir) && fs.existsSync(publicCandidate) && fs.statSync(publicCandidate).isFile()) {
    return publicCandidate;
  }

  return null;
}

function computeAssetHash8(filePath, hashCache = null) {
  if (hashCache && hashCache.has(filePath)) return hashCache.get(filePath);
  const digest = crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex').slice(0, 8);
  if (hashCache) hashCache.set(filePath, digest);
  return digest;
}

function injectContentHashes(html, config, frontendDir = FRONTEND_DIR, hashCache = new Map()) {
  const cfg = config || loadAppConfig();
  const versionTag = cfg.app?.versionTag || ('v' + (cfg.app?.version || '1.3.5'));
  let out = String(html || '');

  out = out.replace(/(<script\b[^>]*\bsrc=")([^"]+\.js(?:\?[^"]*)?)(")/gi, (full, pre, rawUrl, post) => {
    const absPath = resolveLocalFrontendAsset(rawUrl, frontendDir);
    if (!absPath) return full;
    const basePath = rawUrl.split('?')[0];
    const hash8 = computeAssetHash8(absPath, hashCache);
    return `${pre}${basePath}?v=${versionTag}-${hash8}${post}`;
  });

  out = out.replace(/(<link\b[^>]*\bhref=")([^"]+\.css(?:\?[^"]*)?)(")/gi, (full, pre, rawUrl, post) => {
    const absPath = resolveLocalFrontendAsset(rawUrl, frontendDir);
    if (!absPath) return full;
    const basePath = rawUrl.split('?')[0];
    const hash8 = computeAssetHash8(absPath, hashCache);
    return `${pre}${basePath}?v=${versionTag}-${hash8}${post}`;
  });

  return out;
}

function resolveIncludes(filePath, seen = new Set()) {
  if (seen.has(filePath)) {
    console.warn(`[build-html] Circular include detected: ${filePath}`);
    return `<!-- Circular include: ${filePath} -->`;
  }
  seen.add(filePath);

  if (!fs.existsSync(filePath)) {
    console.error(`[build-html] File not found: ${filePath}`);
    return `<!-- Missing include: ${filePath} -->`;
  }

  const content = fs.readFileSync(filePath, 'utf8');
  const baseDir = path.dirname(filePath);

  const includeRegex = /<!--\s*@include\s+['"]([^'"]+)['"]\s*-->/g;

  return content.replace(includeRegex, (match, includePath) => {
    const targetPath = path.resolve(baseDir, includePath);
    return resolveIncludes(targetPath, new Set(seen));
  });
}

function normalizeHtmlOutput(html) {
  return html
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map(l => l.replace(/[ \t]+$/g, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim() + '\n';
}

function buildAdminFragments(config, hashCache = new Map()) {
  const outDir = path.join(FRONTEND_DIR, 'admin/fragments');
  const viewOutDir = path.join(outDir, 'views');
  fs.mkdirSync(outDir, { recursive: true });
  fs.mkdirSync(viewOutDir, { recursive: true });
  const built = [];
  const emit = (srcDir, targetDir, list) => {
    for (const rel of list) {
      const srcPath = path.join(FRONTEND_DIR, srcDir, rel);
      if (!fs.existsSync(srcPath)) continue;
      let html = fs.readFileSync(srcPath, 'utf8');
      html = applyPlaceholders(html, config);
      html = injectContentHashes(html, config, FRONTEND_DIR, hashCache);
      html = stripHtmlComments(html);
      html = normalizeHtmlOutput(html);
      const outPath = path.join(targetDir, rel);
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      fs.writeFileSync(outPath, html, 'utf8');
      built.push(rel);
    }
  };
  emit('admin/src/modals', outDir, ADMIN_LAZY_MODALS);
  emit('admin/src/views', viewOutDir, ADMIN_LAZY_VIEWS);
  return built;
}

function buildAdminHtml(config, hashCache = new Map()) {
  const templatePath = path.join(FRONTEND_DIR, 'admin/src/index.template.html');
  const outputPath = path.join(FRONTEND_DIR, 'admin/index.html');

  if (!fs.existsSync(templatePath)) {
    console.warn(`[build-html] Admin template not found at ${templatePath}, skipping.`);
    return;
  }

  const startTime = Date.now();
  let assembled = resolveIncludes(templatePath);
  assembled = applyPlaceholders(assembled, config);
  assembled = injectContentHashes(assembled, config, FRONTEND_DIR, hashCache);
  assembled = stripHtmlComments(assembled);
  assembled = normalizeHtmlOutput(assembled);
  fs.writeFileSync(outputPath, assembled, 'utf8');
  const fragments = buildAdminFragments(config, hashCache);
  const elapsed = Date.now() - startTime;
  console.log(`[build-html] Built admin/index.html (${assembled.length} bytes, ${assembled.split('\n').length} lines) + ${fragments.length} fragments in ${elapsed}ms`);
}

function buildUserFragments(config, hashCache = new Map()) {
  const outDir = path.join(FRONTEND_DIR, 'user/fragments');
  const viewOutDir = path.join(outDir, 'views');
  fs.mkdirSync(outDir, { recursive: true });
  fs.mkdirSync(viewOutDir, { recursive: true });
  const built = [];
  const emit = (srcDir, targetDir, list) => {
    for (const name of list) {
      const srcPath = path.join(FRONTEND_DIR, srcDir, name);
      if (!fs.existsSync(srcPath)) continue;
      let html = fs.readFileSync(srcPath, 'utf8');
      html = applyPlaceholders(html, config);
      html = injectContentHashes(html, config, FRONTEND_DIR, hashCache);
      html = stripHtmlComments(html);
      html = normalizeHtmlOutput(html);
      fs.writeFileSync(path.join(targetDir, name), html, 'utf8');
      built.push(name);
    }
  };
  emit('user/src/modals', outDir, USER_LAZY_MODALS);
  emit('user/src/views', viewOutDir, USER_LAZY_VIEWS);
  return built;
}

function buildUserHtml(config, hashCache = new Map()) {
  const templatePath = path.join(FRONTEND_DIR, 'user/src/index.template.html');
  const outputPath = path.join(FRONTEND_DIR, 'user/index.html');

  if (!fs.existsSync(templatePath)) {
    console.warn(`[build-html] User template not found at ${templatePath}, skipping.`);
    return;
  }

  const startTime = Date.now();
  let assembled = resolveIncludes(templatePath);
  assembled = applyPlaceholders(assembled, config);
  assembled = injectContentHashes(assembled, config, FRONTEND_DIR, hashCache);
  assembled = stripHtmlComments(assembled);
  assembled = normalizeHtmlOutput(assembled);
  fs.writeFileSync(outputPath, assembled, 'utf8');
  const fragments = buildUserFragments(config, hashCache);
  const elapsed = Date.now() - startTime;
  console.log(`[build-html] Built user/index.html (${assembled.length} bytes, ${assembled.split('\n').length} lines) + ${fragments.length} fragments in ${elapsed}ms`);
}

function hashPublicHtmlFiles(config, hashCache = new Map()) {
  const publicFiles = ['plant.html', 'report.html', 'sub.html', 'map.html'];
  publicFiles.forEach(fileName => {
    const filePath = path.join(FRONTEND_DIR, 'public', fileName);
    if (!fs.existsSync(filePath)) return;
    const prev = fs.readFileSync(filePath, 'utf8');
    const hashed = injectContentHashes(prev, config, FRONTEND_DIR, hashCache);
    if (hashed !== prev) {
      fs.writeFileSync(filePath, hashed, 'utf8');
    }
  });
}

function buildAll() {
  console.log('[build-html] Compiling modular HTML components with SSOT config...');
  const config = loadAppConfig();
  const hashCache = new Map();
  buildAdminHtml(config, hashCache);
  buildUserHtml(config, hashCache);
  hashPublicHtmlFiles(config, hashCache);
  console.log('[build-html] All HTML portals assembled successfully.');
  return { admin: true, user: true, public: true };
}

if (require.main === module) {
  buildAll();
}

module.exports = {
  buildAll,
  buildAdminHtml,
  buildAdminFragments,
  buildUserHtml,
  buildUserFragments,
  ADMIN_LAZY_MODALS,
  ADMIN_LAZY_VIEWS,
  USER_LAZY_MODALS,
  USER_LAZY_VIEWS,
  stripHtmlComments,
  hashPublicHtmlFiles,
  resolveIncludes,
  loadAppConfig,
  applyPlaceholders,
  resolveLocalFrontendAsset,
  computeAssetHash8,
  injectContentHashes
};
