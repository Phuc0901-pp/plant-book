const crypto = require('crypto');
const { CRYPTO_POLICY, HKDF_DOMAINS } = require('../constants/security.constants');
const { LruCache } = require('./lruCache');

const VAULT_PREFIX = CRYPTO_POLICY.VAULT_V1_PREFIX;
const VAULT_V2_PREFIX = CRYPTO_POLICY.VAULT_V2_PREFIX;
const HKDF_SALT = Buffer.from('plantbook-iso27001-hkdf-salt-v2', 'utf8');
const derivedKeyCache = new LruCache({ maxEntries: 64, defaultTtlMs: 3600000 });

function isProductionEnv(env = process.env) {
  return String((env && env.NODE_ENV) || '').toLowerCase() === 'production';
}

function getVaultKey(env = process.env) {
  const rawSecret = (env && (env.CONFIG_VAULT_SECRET || env.FIELD_ENCRYPTION_KEY || env.JWT_SECRET))
    || (!isProductionEnv(env) ? 'tanbao-config-vault-dev-key-32-bytes' : '');
  if (!rawSecret || String(rawSecret).length < 16) {
    const err = new Error('CRITICAL_SECURITY_CONFIG: Vault secret is required in production.');
    err.code = 'CRITICAL_SECURITY_CONFIG';
    throw err;
  }
  return crypto.createHash('sha256').update(String(rawSecret)).digest();
}

function resolveKeyRing(env = process.env) {
  const rawRing = env && env.MASTER_KEY_RING;
  if (rawRing) {
    try {
      const parsed = JSON.parse(rawRing);
      if (parsed && parsed.keys && typeof parsed.keys === 'object') {
        const keys = {};
        for (const [k, v] of Object.entries(parsed.keys)) {
          if (typeof v === 'string' && v.length >= CRYPTO_POLICY.MIN_KEY_BYTES) {
            keys[k] = v;
          }
        }
        const activeKid = parsed.activeKid && keys[parsed.activeKid]
          ? parsed.activeKid
          : Object.keys(keys)[0];
        if (activeKid && keys[activeKid]) {
          return { activeKid, keys };
        }
      }
    } catch (_) {
      const keys = {};
      for (const part of String(rawRing).split(',')) {
        const idx = part.indexOf(':');
        if (idx > 0) {
          const k = part.slice(0, idx).trim();
          const v = part.slice(idx + 1).trim();
          if (k && v.length >= CRYPTO_POLICY.MIN_KEY_BYTES) {
            keys[k] = v;
          }
        }
      }
      const activeKid = Object.keys(keys)[0];
      if (activeKid) {
        return { activeKid, keys };
      }
    }
  }

  const singleSecret = env && (env.FIELD_ENCRYPTION_KEY || env.CONFIG_VAULT_SECRET || env.JWT_SECRET);
  if (singleSecret && String(singleSecret).length >= CRYPTO_POLICY.MIN_KEY_BYTES) {
    return {
      activeKid: CRYPTO_POLICY.DEFAULT_KEY_ID,
      keys: { [CRYPTO_POLICY.DEFAULT_KEY_ID]: String(singleSecret) }
    };
  }

  if (isProductionEnv(env)) {
    const err = new Error('CRITICAL_SECURITY_CONFIG: MASTER_KEY_RING or FIELD_ENCRYPTION_KEY (>= 32 chars) is required in production.');
    err.code = 'CRITICAL_SECURITY_CONFIG';
    throw err;
  }

  return {
    activeKid: CRYPTO_POLICY.DEFAULT_KEY_ID,
    keys: { [CRYPTO_POLICY.DEFAULT_KEY_ID]: 'tanbao-dev-master-key-do-not-use-in-prod-32b' }
  };
}

function deriveDomainKey(masterSecret, domainLabel = HKDF_DOMAINS.PII) {
  const masterStr = String(masterSecret);
  const domainStr = String(domainLabel);
  const fingerprint = crypto.createHash('sha256').update(masterStr).digest('hex');
  const cacheKey = `${fingerprint}|${domainStr}`;
  const cached = derivedKeyCache.get(cacheKey);
  if (cached) return cached;

  const keyMaterial = Buffer.from(masterStr, 'utf8');
  const info = Buffer.from(domainStr, 'utf8');
  const derived = Buffer.from(crypto.hkdfSync('sha256', keyMaterial, HKDF_SALT, info, 32));
  derivedKeyCache.set(cacheKey, derived, 3600000);
  return derived;
}

function isEncryptedSecret(value) {
  return typeof value === 'string' && (value.startsWith(VAULT_PREFIX) || value.startsWith(VAULT_V2_PREFIX));
}

function encryptSecret(plaintext) {
  if (plaintext === undefined || plaintext === null) return '';
  const str = String(plaintext);
  if (!str) return '';
  if (isEncryptedSecret(str)) return str;
  const iv = crypto.randomBytes(CRYPTO_POLICY.GCM_IV_BYTES);
  const cipher = crypto.createCipheriv('aes-256-gcm', getVaultKey(), iv);
  const encrypted = Buffer.concat([cipher.update(str, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${VAULT_PREFIX}${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

function decryptSecret(value) {
  if (value === undefined || value === null) return '';
  const str = String(value);
  if (!str) return '';
  if (str.startsWith(VAULT_V2_PREFIX)) {
    return decryptField(str);
  }
  if (!str.startsWith(VAULT_PREFIX)) return str;
  const payload = str.slice(VAULT_PREFIX.length);
  const parts = payload.split(':');
  if (parts.length !== 3) {
    const err = new Error('VAULT_TAMPERED_OR_INVALID_KEY');
    err.code = 'VAULT_TAMPERED_OR_INVALID_KEY';
    throw err;
  }
  const [ivHex, tagHex, cipherHex] = parts;
  try {
    const iv = Buffer.from(ivHex, 'hex');
    const tag = Buffer.from(tagHex, 'hex');
    const ciphertext = Buffer.from(cipherHex, 'hex');
    if (iv.length !== CRYPTO_POLICY.GCM_IV_BYTES || tag.length !== CRYPTO_POLICY.GCM_TAG_BYTES) {
      throw new Error('INVALID_CRYPTO_PARAMETERS');
    }
    const decipher = crypto.createDecipheriv('aes-256-gcm', getVaultKey(), iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return decrypted.toString('utf8');
  } catch (_) {
    const err = new Error('VAULT_TAMPERED_OR_INVALID_KEY');
    err.code = 'VAULT_TAMPERED_OR_INVALID_KEY';
    throw err;
  }
}

function encryptField(plaintext, opts = {}) {
  if (plaintext === undefined || plaintext === null) return '';
  const str = String(plaintext);
  if (!str) return '';
  const env = opts.env || process.env;
  const ring = opts.keyRing || resolveKeyRing(env);
  const kid = opts.kid || ring.activeKid;
  const masterSecret = ring.keys[kid];
  if (!masterSecret || String(masterSecret).length < CRYPTO_POLICY.MIN_KEY_BYTES) {
    const err = new Error('INVALID_KEY_ID_OR_LENGTH');
    err.code = 'INVALID_KEY_ID_OR_LENGTH';
    throw err;
  }

  const domain = opts.domain || HKDF_DOMAINS.PII;
  const aad = Buffer.from(String(opts.aad || ''), 'utf8');
  const key = deriveDomainKey(masterSecret, domain);
  const iv = crypto.randomBytes(CRYPTO_POLICY.GCM_IV_BYTES);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(aad);
  const encrypted = Buffer.concat([cipher.update(str, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${VAULT_V2_PREFIX}${kid}:${iv.toString('base64url')}:${tag.toString('base64url')}:${encrypted.toString('base64url')}`;
}

function decryptField(encryptedStr, opts = {}) {
  if (encryptedStr === undefined || encryptedStr === null) return '';
  const str = String(encryptedStr);
  if (!str) return '';
  if (str.startsWith(VAULT_PREFIX)) {
    return decryptSecret(str);
  }
  if (!str.startsWith(VAULT_V2_PREFIX)) {
    const err = new Error('VAULT_TAMPERED_OR_INVALID_KEY');
    err.code = 'VAULT_TAMPERED_OR_INVALID_KEY';
    throw err;
  }

  const parts = str.slice(VAULT_V2_PREFIX.length).split(':');
  if (parts.length !== 4) {
    const err = new Error('VAULT_TAMPERED_OR_INVALID_KEY');
    err.code = 'VAULT_TAMPERED_OR_INVALID_KEY';
    throw err;
  }

  const [kid, ivB64, tagB64, ctB64] = parts;
  const env = opts.env || process.env;
  const ring = opts.keyRing || resolveKeyRing(env);
  const masterSecret = ring.keys[kid];
  if (!masterSecret) {
    const err = new Error('VAULT_TAMPERED_OR_INVALID_KEY');
    err.code = 'VAULT_TAMPERED_OR_INVALID_KEY';
    throw err;
  }

  try {
    const iv = Buffer.from(ivB64, 'base64url');
    const tag = Buffer.from(tagB64, 'base64url');
    const ciphertext = Buffer.from(ctB64, 'base64url');
    if (iv.length !== CRYPTO_POLICY.GCM_IV_BYTES || tag.length !== CRYPTO_POLICY.GCM_TAG_BYTES) {
      throw new Error('INVALID_CRYPTO_PARAMETERS');
    }
    const domain = opts.domain || HKDF_DOMAINS.PII;
    const aad = Buffer.from(String(opts.aad || ''), 'utf8');
    const key = deriveDomainKey(masterSecret, domain);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAAD(aad);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return decrypted.toString('utf8');
  } catch (_) {
    const err = new Error('VAULT_TAMPERED_OR_INVALID_KEY');
    err.code = 'VAULT_TAMPERED_OR_INVALID_KEY';
    throw err;
  }
}

function rotateField(encryptedStr, opts = {}) {
  const plaintext = decryptField(encryptedStr, opts);
  const env = opts.env || process.env;
  const ring = opts.keyRing || resolveKeyRing(env);
  return encryptField(plaintext, { ...opts, kid: opts.targetKid || ring.activeKid, keyRing: ring });
}

function computeBlindIndex(value, domain = HKDF_DOMAINS.BLIND_INDEX, pepperOverride = null, env = process.env) {
  const normalized = String(value || '').trim().toLowerCase();
  if (!normalized) return '';
  let pepper = pepperOverride || (env && env.BLIND_INDEX_PEPPER);
  if (!pepper) {
    if (isProductionEnv(env)) {
      const err = new Error('CRITICAL_SECURITY_CONFIG: BLIND_INDEX_PEPPER (>= 32 chars) is required in production.');
      err.code = 'CRITICAL_SECURITY_CONFIG';
      throw err;
    }
    pepper = 'tanbao-dev-blind-index-pepper-32b';
  }
  if (String(pepper).length < CRYPTO_POLICY.MIN_KEY_BYTES) {
    const err = new Error('CRITICAL_SECURITY_CONFIG: BLIND_INDEX_PEPPER must be at least 32 characters.');
    err.code = 'CRITICAL_SECURITY_CONFIG';
    throw err;
  }
  return crypto.createHmac('sha256', String(pepper)).update(`${domain}|${normalized}`).digest('hex');
}

module.exports = {
  VAULT_PREFIX,
  VAULT_V2_PREFIX,
  getVaultKey,
  resolveKeyRing,
  deriveDomainKey,
  encryptSecret,
  decryptSecret,
  encryptField,
  decryptField,
  rotateField,
  computeBlindIndex,
  isEncryptedSecret
};
