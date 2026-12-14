const fs = require('fs');
const fsp = fs.promises;
const os = require('os');
const path = require('path');
const { describe, it, expect } = require('../test-framework');

const rootDir = path.resolve(__dirname, '../../..');
const backendDir = path.join(rootDir, 'backend');

describe('Suite 46: Phase 1 Enterprise Hardening (OWASP P0, DR Streaming, PII Blind-Index & OpenAPI)', () => {
  it('46.1 [P0-SEC] Blocks direct static access to /assets/uploads/private and enforces ownership in media.js', () => {
    const serverSrc = fs.readFileSync(path.join(backendDir, 'server.js'), 'utf8');
    const mediaSrc = fs.readFileSync(path.join(backendDir, 'routes/media.js'), 'utf8');

    expect(serverSrc).toContain("app.use('/assets/uploads/private'");
    expect(serverSrc).toContain('PRIVATE_MEDIA_DIRECT_ACCESS_DENIED');
    expect(mediaSrc).toContain('verifyPrivateMediaOwnership');
    expect(mediaSrc).toContain('MEDIA_ACCESS_DENIED');
    expect(serverSrc.indexOf("app.use('/assets/uploads/private'")).toBeLessThan(
      serverSrc.indexOf("express.static(path.join(__dirname, '../frontend')")
    );
  });

  it('46.2 [P0-AUTH] Reset password enforces POST confirmation, 24h TTL, CSPRNG, HTML escaping & blind-index wiring', () => {
    const authSrc = fs.readFileSync(path.join(backendDir, 'routes/auth.js'), 'utf8');
    const usersSrc = fs.readFileSync(path.join(backendDir, 'routes/users.js'), 'utf8');

    expect(authSrc).toContain("router.post('/approve-reset-password'");
    expect(authSrc).toContain("router.post('/reject-reset-password'");
    expect(authSrc).toContain("INTERVAL '24 hours'");
    expect(authSrc).toContain('crypto.randomInt(100000, 1000000)');
    expect(authSrc.includes('Math.floor(100000 + Math.random()')).toBe(false);
    expect(authSrc).toContain('APP_PUBLIC_URL');
    expect(authSrc).toContain('computeBlindIndex');
    expect(usersSrc).toContain('computeBlindIndex');
  });

  it('46.3 [P0-RBAC] Enforces auditor_readonly guard on plant batch-range, gps update & reorder-by-gps', () => {
    const plantsSvcDir = path.join(backendDir, 'services/plants');
    const coreSrc = fs.readFileSync(path.join(backendDir, 'routes/plants/core.routes.js'), 'utf8') + '\n' + fs.readdirSync(plantsSvcDir).filter(f => f.endsWith('.js')).map(f => fs.readFileSync(path.join(plantsSvcDir, f), 'utf8')).join('\n');
    const matches = coreSrc.match(/AUDITOR_READONLY/g) || [];
    expect(matches.length >= 3).toBe(true);
  });

  it('46.4 [P0-FE] Fixes toast XSS sink, inline onclick injection, hardcoded domain and missing saveOfflineCareLog import', () => {
    const utilsSrc = fs.readFileSync(path.join(rootDir, 'frontend/user/js/core/utils.js'), 'utf8');
    const plantsSrc = fs.readFileSync(path.join(rootDir, 'frontend/user/js/modules/plants.js'), 'utf8');
    const syncSrc = fs.readFileSync(path.join(rootDir, 'frontend/user/js/core/offline-sync.js'), 'utf8');

    expect(utilsSrc).toContain('msgSpan.textContent');
    expect(utilsSrc.includes('<span>${msg}</span>')).toBe(false);
    expect(plantsSrc).toContain('data-action="open-plant-care"');
    expect(plantsSrc).toContain('rel="noopener noreferrer"');
    expect(plantsSrc.includes('plant-book.onrender.com')).toBe(false);
    expect(plantsSrc.includes('onclick="openCareModal(')).toBe(false);
    expect(syncSrc).toContain('saveOfflineCareLog');
  });

  it('46.5 [P0-DR] Streaming backup-crypto roundtrip, tamper detection & safe backup-nas.ps1 without binary pipeline', async () => {
    const backupCrypto = require(path.join(backendDir, 'scripts/backup-crypto.js'));
    const ps1Src = fs.readFileSync(path.join(rootDir, 'scripts/backup-nas.ps1'), 'utf8');

    expect(ps1Src.includes('Set-Content -Path $rawDump -Encoding Byte')).toBe(false);
    expect(ps1Src.includes('Get-Content -Path $verifyDump -Encoding Byte')).toBe(false);
    expect(ps1Src).toContain('try {');
    expect(ps1Src).toContain('finally {');
    expect(ps1Src).toContain('$OffsiteDir');

    const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'pb-bk-stream-'));
    const plainPath = path.join(tmpDir, 'sample.dump');
    const encPath = path.join(tmpDir, 'sample.dump.enc');
    const decPath = path.join(tmpDir, 'sample.dec.dump');
    const testKey = 'PlantBookEnterpriseStreamingBackupKey_2026_Secret!';
    const payload = Buffer.concat([Buffer.from('PGDMP'), cryptoRandomSample(128 * 1024)]);

    try {
      await fsp.writeFile(plainPath, payload);
      const encInfo = await backupCrypto.encryptFile(plainPath, encPath, testKey);
      expect(encInfo.bytes > payload.length).toBe(true);

      const encBytes = await fsp.readFile(encPath);
      const bufDec = backupCrypto.decryptBuffer(encBytes, testKey);
      expect(bufDec.equals(payload)).toBe(true);

      await backupCrypto.decryptFile(encPath, decPath, testKey);
      const decBytes = await fsp.readFile(decPath);
      expect(decBytes.equals(payload)).toBe(true);

      encBytes[encBytes.length - 1] ^= 0xff;
      await fsp.writeFile(encPath, encBytes);
      let tamperDetected = false;
      try {
        await backupCrypto.decryptFile(encPath, decPath, testKey);
      } catch (err) {
        tamperDetected = err.code === 'BACKUP_CORRUPTED_OR_TAMPERED';
      }
      expect(tamperDetected).toBe(true);
    } finally {
      await fsp.rm(tmpDir, { recursive: true, force: true });
    }
  });

  it('46.6 [P1-ISO] Preserves WGS84/ISO-4217/DID checks on NAS migration, boots migrateUp & exposes OpenAPI 3.1 + validator', () => {
    const migrateSrc = fs.readFileSync(path.join(backendDir, 'db/migrate.js'), 'utf8');
    const serverSrc = fs.readFileSync(path.join(backendDir, 'server.js'), 'utf8');
    const openapiSrc = fs.readFileSync(path.join(backendDir, 'openapi.yaml'), 'utf8');
    const validatorSrc = fs.readFileSync(path.join(backendDir, 'middleware/requestValidator.js'), 'utf8');

    expect(migrateSrc).toContain('chk_plants_wgs84_lat');
    expect(migrateSrc).toContain('chk_supplies_currency_iso4217');
    expect(migrateSrc).toContain('chk_farms_w3c_did');
    expect(serverSrc).toContain('await migrateUp()');
    expect(serverSrc).toContain("app.get('/api/openapi.yaml'");
    expect(openapiSrc).toContain('openapi: 3.1.0');
    expect(validatorSrc).toContain('express-validator');
  });
});

function cryptoRandomSample(size) {
  return require('crypto').randomBytes(size);
}
