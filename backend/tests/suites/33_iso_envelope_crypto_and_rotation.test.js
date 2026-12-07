const { describe, test, assert } = require('../test-framework');
const {
  VAULT_V2_PREFIX,
  encryptField,
  decryptField,
  rotateField,
  computeBlindIndex,
  resolveKeyRing
} = require('../../utils/cryptoVault');
const { HKDF_DOMAINS } = require('../../constants/security.constants');

describe('Suite 33: ISO Envelope Cryptography v2, AAD, HKDF Domain Isolation, Key Rotation & Blind Index', () => {
  const testRing = {
    activeKid: 'k1',
    keys: {
      k1: 'master-key-k1-tanbao-iso-27001-enterprise-32bytes',
      k2: 'master-key-k2-tanbao-iso-27001-rotated-32bytes!'
    }
  };

  test('33.1 AES-256-GCM v2 enforces AAD binding (blocks cipher-swap) and detects bit tampering', () => {
    const ct = encryptField('0909123456', {
      domain: HKDF_DOMAINS.PII,
      aad: 'users:phone:101',
      keyRing: testRing
    });
    assert.ok(ct.startsWith(VAULT_V2_PREFIX + 'k1:'));

    const pt = decryptField(ct, {
      domain: HKDF_DOMAINS.PII,
      aad: 'users:phone:101',
      keyRing: testRing
    });
    assert.strictEqual(pt, '0909123456');

    assert.throws(
      () => decryptField(ct, { domain: HKDF_DOMAINS.PII, aad: 'users:phone:102', keyRing: testRing }),
      /VAULT_TAMPERED_OR_INVALID_KEY/
    );

    assert.throws(
      () => decryptField(ct, { domain: HKDF_DOMAINS.AI, aad: 'users:phone:101', keyRing: testRing }),
      /VAULT_TAMPERED_OR_INVALID_KEY/
    );

    const parts = ct.split(':');
    const firstChar = parts[6][0];
    parts[6] = (firstChar === 'A' ? 'B' : 'A') + parts[6].slice(1);
    assert.throws(
      () => decryptField(parts.join(':'), { domain: HKDF_DOMAINS.PII, aad: 'users:phone:101', keyRing: testRing }),
      /VAULT_TAMPERED_OR_INVALID_KEY/
    );
  });

  test('33.2 Key rotation migrates ciphertext from k1 to k2 without plaintext exposure', () => {
    const oldCipher = encryptField('JBSWY3DPEHPK3PXP', {
      domain: HKDF_DOMAINS.TOTP,
      aad: 'users:totp:1',
      kid: 'k1',
      keyRing: testRing
    });
    const rotatedRing = { activeKid: 'k2', keys: testRing.keys };
    const newCipher = rotateField(oldCipher, {
      domain: HKDF_DOMAINS.TOTP,
      aad: 'users:totp:1',
      keyRing: rotatedRing
    });
    assert.ok(newCipher.startsWith(VAULT_V2_PREFIX + 'k2:'));
    assert.notStrictEqual(newCipher, oldCipher);

    const decrypted = decryptField(newCipher, {
      domain: HKDF_DOMAINS.TOTP,
      aad: 'users:totp:1',
      keyRing: rotatedRing
    });
    assert.strictEqual(decrypted, 'JBSWY3DPEHPK3PXP');
  });

  test('33.3 Fail-closed in production when keys are missing and Blind Index normalizes deterministically', () => {
    assert.throws(
      () => resolveKeyRing({ NODE_ENV: 'production' }),
      /CRITICAL_SECURITY_CONFIG/
    );
    assert.throws(
      () => computeBlindIndex('0909123456', HKDF_DOMAINS.BLIND_INDEX, null, { NODE_ENV: 'production' }),
      /CRITICAL_SECURITY_CONFIG/
    );

    const pepperA = 'pepper-a-tanbao-iso-27001-32-bytes-minimum';
    const pepperB = 'pepper-b-tanbao-iso-27001-32-bytes-minimum';
    const idx1 = computeBlindIndex('  Admin@TanBao.VN ', HKDF_DOMAINS.BLIND_INDEX, pepperA);
    const idx2 = computeBlindIndex('admin@tanbao.vn', HKDF_DOMAINS.BLIND_INDEX, pepperA);
    const idx3 = computeBlindIndex('admin@tanbao.vn', HKDF_DOMAINS.BLIND_INDEX, pepperB);
    assert.strictEqual(idx1.length, 64);
    assert.strictEqual(idx1, idx2);
    assert.notStrictEqual(idx1, idx3);
  });

  test('33.4 Performance budget: 1000 AES-256-GCM encrypt+decrypt operations complete in < 150ms', () => {
    const start = performance.now();
    for (let i = 0; i < 1000; i++) {
      const c = encryptField(`secret-payload-${i}`, {
        domain: HKDF_DOMAINS.CONFIG,
        aad: `cfg:${i}`,
        keyRing: testRing
      });
      const p = decryptField(c, {
        domain: HKDF_DOMAINS.CONFIG,
        aad: `cfg:${i}`,
        keyRing: testRing
      });
      if (p !== `secret-payload-${i}`) throw new Error('MISMATCH');
    }
    const elapsedMs = performance.now() - start;
    assert.ok(elapsedMs < 150, `Expected < 150ms, got ${elapsedMs.toFixed(2)}ms`);
  });
});
