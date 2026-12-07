const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

function extractPackageName(pkgPath) {
  const idx = pkgPath.lastIndexOf('node_modules/');
  return idx >= 0 ? pkgPath.slice(idx + 'node_modules/'.length) : pkgPath;
}

function buildPurl(name, version) {
  const encoded = name.startsWith('@') ? name.replace('@', '%40') : name;
  return `pkg:npm/${encoded}@${version}`;
}

function parseIntegrityHash(integrity) {
  if (!integrity || typeof integrity !== 'string') return [];
  const dashIdx = integrity.indexOf('-');
  if (dashIdx <= 0) return [];
  const algRaw = integrity.slice(0, dashIdx).toLowerCase();
  const b64 = integrity.slice(dashIdx + 1);
  const algMap = {
    sha512: 'SHA-512',
    sha384: 'SHA-384',
    sha256: 'SHA-256',
    sha1: 'SHA-1'
  };
  const alg = algMap[algRaw];
  if (!alg) return [];
  try {
    const hex = Buffer.from(b64, 'base64').toString('hex');
    return [{ alg, content: hex }];
  } catch (_) {
    return [];
  }
}

function generateCycloneDxSbom(options = {}) {
  const backendDir = options.backendDir || path.resolve(__dirname, '..');
  const pkgJsonPath = path.join(backendDir, 'package.json');
  const lockJsonPath = path.join(backendDir, 'package-lock.json');
  const outPath = options.outputPath || path.join(backendDir, 'sbom.cdx.json');

  const pkg = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8'));
  const lock = JSON.parse(fs.readFileSync(lockJsonPath, 'utf8'));

  const components = [];
  const seen = new Set();
  const packagesObj = lock.packages || {};

  for (const [pkgPath, meta] of Object.entries(packagesObj)) {
    if (!pkgPath || !meta || !meta.version) continue;
    const name = meta.name || extractPackageName(pkgPath);
    if (!name) continue;
    const purl = buildPurl(name, meta.version);
    if (seen.has(purl)) continue;
    seen.add(purl);

    const comp = {
      type: 'library',
      'bom-ref': purl,
      name,
      version: meta.version,
      purl,
      scope: meta.dev ? 'optional' : 'required'
    };
    if (meta.license) {
      comp.licenses = [{ license: { id: String(meta.license) } }];
    }
    const hashes = parseIntegrityHash(meta.integrity);
    if (hashes.length > 0) {
      comp.hashes = hashes;
    }
    components.push(comp);
  }

  components.sort((a, b) => a.purl.localeCompare(b.purl));

  const rootName = pkg.name || 'plant-book-backend';
  const rootVersion = pkg.version || '1.0.0';
  const sbom = {
    bomFormat: 'CycloneDX',
    specVersion: '1.5',
    serialNumber: `urn:uuid:${crypto.randomUUID()}`,
    version: 1,
    metadata: {
      timestamp: new Date().toISOString(),
      tools: [
        {
          vendor: 'Tanbao AgTech',
          name: 'plant-book-sbom-generator',
          version: rootVersion
        }
      ],
      component: {
        type: 'application',
        'bom-ref': buildPurl(rootName, rootVersion),
        name: rootName,
        version: rootVersion,
        purl: buildPurl(rootName, rootVersion)
      }
    },
    components
  };

  if (options.write !== false) {
    fs.writeFileSync(outPath, `${JSON.stringify(sbom, null, 2)}\n`, 'utf8');
  }
  return sbom;
}

if (require.main === module) {
  const sbom = generateCycloneDxSbom();
  console.log(`[SBOM] Generated CycloneDX ${sbom.specVersion} with ${sbom.components.length} components -> sbom.cdx.json`);
}

module.exports = { generateCycloneDxSbom };
