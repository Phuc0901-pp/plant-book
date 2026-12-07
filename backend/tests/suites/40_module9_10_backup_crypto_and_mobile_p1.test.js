const fs = require('fs');
const os = require('os');
const path = require('path');
const { describe, test, assert } = require('../test-framework');
const {
  MAGIC_HEADER,
  resolveBackupKey,
  sha256Hex,
  encryptBuffer,
  decryptBuffer,
  encryptFile,
  decryptFile
} = require('../../scripts/backup-crypto');

const rootDir = path.resolve(__dirname, '../../..');

describe('Suite 40: Module 9 & 10 — NAS Backup Crypto, Least-Privilege Roles & Flutter Mobile P1', () => {
  test('40.1 backup-crypto encrypts/decrypts with AES-256-GCM, verifies SHA-256, rejects tampered payloads & short keys', async () => {
    assert.throws(() => resolveBackupKey(null, {}), /CRITICAL_SECURITY_CONFIG/);
    assert.throws(() => resolveBackupKey('too-short', {}), /CRITICAL_SECURITY_CONFIG/);

    const key = 'tanbao-nas-backup-key-iso27001-32-bytes';
    const plain = Buffer.from('PGDMP_SYNTHETIC_BINARY_BACKUP_CONTENT_2026', 'utf8');
    const enc = encryptBuffer(plain, key);
    assert.ok(enc.subarray(0, MAGIC_HEADER.length).equals(MAGIC_HEADER));

    const dec = decryptBuffer(enc, key);
    assert.ok(dec.equals(plain));

    const tampered = Buffer.from(enc);
    tampered[tampered.length - 1] ^= 0xff;
    assert.throws(() => decryptBuffer(tampered, key), /BACKUP_CORRUPTED_OR_TAMPERED/);

    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-backup-test-'));
    try {
      const srcFile = path.join(tempDir, 'sample.dump');
      const encFile = path.join(tempDir, 'sample.dump.enc');
      const outFile = path.join(tempDir, 'restored.dump');
      fs.writeFileSync(srcFile, plain);

      const meta = await encryptFile(srcFile, encFile, key);
      assert.strictEqual(meta.checksum, sha256Hex(fs.readFileSync(encFile)));
      assert.strictEqual(fs.readFileSync(`${encFile}.sha256`, 'utf8').trim(), meta.checksum);

      await decryptFile(encFile, outFile, key);
      assert.ok(fs.readFileSync(outFile).equals(plain));
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  test('40.2 init-nas-roles.sql enforces least-privilege DB roles and revokes audit mutation on plantbook_app', () => {
    const rolesSql = fs.readFileSync(path.join(rootDir, 'scripts/init-nas-roles.sql'), 'utf8');
    assert.ok(rolesSql.includes('plantbook_migrator'));
    assert.ok(rolesSql.includes('plantbook_app'));
    assert.ok(rolesSql.includes('plantbook_readonly'));
    assert.ok(rolesSql.includes('REVOKE UPDATE, DELETE, TRUNCATE ON TABLE'));
    assert.ok(rolesSql.includes('public.audit_logs'));
    assert.ok(rolesSql.includes('public.data_audit_logs'));
    assert.ok(rolesSql.includes('public.nfc_security_audit_logs'));
    assert.ok(rolesSql.includes('public.security_incidents'));
    assert.ok(rolesSql.includes('FROM plantbook_app'));
  });

  test('40.3 Flutter Mobile P1 fixes: geolocator GPS, zero 5733.9 fallback, and PBKDF2-HMAC-SHA256 100k iterations', () => {
    const pubspec = fs.readFileSync(path.join(rootDir, 'mobile_app/pubspec.yaml'), 'utf8');
    const geoDart = fs.readFileSync(path.join(rootDir, 'mobile_app/lib/services/geo_fence_service.dart'), 'utf8');
    const farmDetailDart = fs.readFileSync(path.join(rootDir, 'mobile_app/lib/pages/user/user_farm_detail_page.dart'), 'utf8');
    const cryptoDart = fs.readFileSync(path.join(rootDir, 'mobile_app/lib/core/security/crypto_security_service.dart'), 'utf8');

    assert.ok(pubspec.includes('geolocator:'));
    assert.ok(geoDart.includes("import 'package:geolocator/geolocator.dart';"));
    assert.ok(geoDart.includes('Geolocator.getCurrentPosition'));
    assert.strictEqual(farmDetailDart.includes('5733.9'), false);
    assert.ok(farmDetailDart.includes('area: 0.0'));
    assert.ok(cryptoDart.includes('pbkdf2HmacSha256Hex'));
    assert.ok(cryptoDart.includes('verifyOfflinePasswordPbkdf2'));
    assert.ok(cryptoDart.includes('iterations = 100000'));
  });
});
