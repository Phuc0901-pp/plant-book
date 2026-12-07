const { encryptField, decryptField, VAULT_V2_PREFIX } = require('../utils/cryptoVault');
const { HKDF_DOMAINS } = require('../constants/security.constants');

function buildModuleAad(farmId, suffix = '') {
  if (farmId === undefined || farmId === null || String(farmId).trim() === '') {
    const err = new Error('INVALID_MODULE_FARM_ID');
    err.code = 'INVALID_MODULE_FARM_ID';
    throw err;
  }
  const base = 'farm_iot_modules:' + String(farmId).trim();
  return suffix ? base + String(suffix) : base;
}

function sanitizeHeaderString(str) {
  return String(str).replace(/[\r\n\0]+/g, '');
}

function normalizeHeadersList(headersArrayOrObj) {
  if (headersArrayOrObj === undefined || headersArrayOrObj === null || headersArrayOrObj === '') {
    return [];
  }

  let input = headersArrayOrObj;
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed || (trimmed[0] !== '[' && trimmed[0] !== '{')) {
      return [];
    }
    try {
      input = JSON.parse(trimmed);
    } catch (_) {
      return [];
    }
  }

  const deduped = new Map();

  if (Array.isArray(input)) {
    for (const item of input) {
      if (!item || typeof item !== 'object') continue;
      const rawKey = item.key !== undefined ? item.key : item.name;
      if (rawKey === undefined || rawKey === null) continue;
      const key = sanitizeHeaderString(rawKey).trim();
      if (!key) continue;
      const value = item.value === undefined || item.value === null
        ? ''
        : sanitizeHeaderString(item.value);
      const lower = key.toLowerCase();
      deduped.delete(lower);
      deduped.set(lower, { key, value });
    }
    return Array.from(deduped.values());
  }

  if (typeof input === 'object') {
    for (const [rawKey, rawVal] of Object.entries(input)) {
      const key = sanitizeHeaderString(rawKey).trim();
      if (!key) continue;
      const value = rawVal === undefined || rawVal === null
        ? ''
        : sanitizeHeaderString(rawVal);
      const lower = key.toLowerCase();
      deduped.delete(lower);
      deduped.set(lower, { key, value });
    }
    return Array.from(deduped.values());
  }

  return [];
}

function headersListToObject(headersList) {
  const normalized = normalizeHeadersList(headersList);
  const out = {};
  for (const entry of normalized) {
    out[entry.key] = entry.value;
  }
  return out;
}

function encryptModuleHeaders(headersArrayOrObj, farmId, opts = {}) {
  const aad = buildModuleAad(farmId);
  const normalized = normalizeHeadersList(headersArrayOrObj);
  if (normalized.length === 0) return '';
  return encryptField(JSON.stringify(normalized), {
    ...opts,
    domain: HKDF_DOMAINS.CONFIG,
    aad
  });
}

function decryptModuleHeaders(encryptedStr, farmId, opts = {}) {
  const aad = buildModuleAad(farmId);
  if (encryptedStr === undefined || encryptedStr === null) return [];
  const raw = String(encryptedStr).trim();
  if (!raw) return [];
  if (!raw.startsWith(VAULT_V2_PREFIX)) {
    const err = new Error('VAULT_TAMPERED_OR_INVALID_KEY');
    err.code = 'VAULT_TAMPERED_OR_INVALID_KEY';
    throw err;
  }
  const json = decryptField(raw, {
    ...opts,
    domain: HKDF_DOMAINS.CONFIG,
    aad
  });
  try {
    const parsed = JSON.parse(json);
    if (!Array.isArray(parsed)) {
      throw new Error('INVALID_DECRYPTED_HEADERS');
    }
    return normalizeHeadersList(parsed);
  } catch (_) {
    const err = new Error('VAULT_TAMPERED_OR_INVALID_KEY');
    err.code = 'VAULT_TAMPERED_OR_INVALID_KEY';
    throw err;
  }
}

function maskHeadersPreview(headersList) {
  const normalized = normalizeHeadersList(headersList);
  return normalized.map(({ key, value }) => {
    if (!value || value.length === 0) {
      return { key, value_masked: '', has_value: false };
    }
    if (value.length <= 6) {
      return { key, value_masked: '••••', has_value: true };
    }
    return { key, value_masked: '••••' + value.slice(-4), has_value: true };
  });
}

function encryptRequestBody(bodyStr, farmId, opts = {}) {
  const aad = buildModuleAad(farmId, ':body');
  if (bodyStr === undefined || bodyStr === null) return '';
  const serialized = typeof bodyStr === 'string' ? bodyStr : JSON.stringify(bodyStr);
  if (!serialized) return '';
  return encryptField(serialized, {
    ...opts,
    domain: HKDF_DOMAINS.CONFIG,
    aad
  });
}

function decryptRequestBody(encryptedStr, farmId, opts = {}) {
  const aad = buildModuleAad(farmId, ':body');
  if (encryptedStr === undefined || encryptedStr === null) return '';
  const raw = String(encryptedStr).trim();
  if (!raw) return '';
  if (!raw.startsWith(VAULT_V2_PREFIX)) {
    const err = new Error('VAULT_TAMPERED_OR_INVALID_KEY');
    err.code = 'VAULT_TAMPERED_OR_INVALID_KEY';
    throw err;
  }
  return decryptField(raw, {
    ...opts,
    domain: HKDF_DOMAINS.CONFIG,
    aad
  });
}

function collectSecretStrings(input, targetSet) {
  if (input === undefined || input === null) return;
  if (typeof input === 'string') {
    if (input.length >= 4) {
      targetSet.add(input);
      try {
        const encoded = encodeURIComponent(input);
        if (encoded !== input && encoded.length >= 6) {
          targetSet.add(encoded);
        }
      } catch (_) {}
    }
    return;
  }
  if (Array.isArray(input) || input instanceof Set) {
    for (const item of input) {
      if (item && typeof item === 'object' && !Array.isArray(item) && !(item instanceof Set)) {
        if (item.value !== undefined) collectSecretStrings(item.value, targetSet);
      } else {
        collectSecretStrings(item, targetSet);
      }
    }
    return;
  }
  if (input instanceof Map) {
    for (const val of input.values()) {
      collectSecretStrings(val, targetSet);
    }
    return;
  }
  if (typeof input === 'object') {
    for (const val of Object.values(input)) {
      collectSecretStrings(val, targetSet);
    }
  }
}

function redactSecrets(text, secretValues = []) {
  if (text === undefined || text === null) return '';
  let out = String(text);
  if (!out) return '';

  const secretSet = new Set();
  collectSecretStrings(secretValues, secretSet);

  const orderedSecrets = Array.from(secretSet).sort((a, b) => b.length - a.length);
  for (const secret of orderedSecrets) {
    out = out.split(secret).join('[REDACTED]');
  }

  out = out.replace(/(authorization\s*[:=]\s*bearer\s+)([^\s,;]+)/gi, '$1[REDACTED]');
  out = out.replace(/\b(Bearer\s+)([A-Za-z0-9\-._~+/]+=*)/gi, '$1[REDACTED]');
  out = out.replace(/([a-zA-Z][a-zA-Z0-9+.-]*:\/\/[^:/\s@]+:)([^@\s]+)(@)/g, '$1[REDACTED]$3');
  out = out.replace(/([?&](?:token|api_?key|access_token|secret|password|app_?key|sign|signature|auth)=)([^&\s#]+)/gi, '$1[REDACTED]');

  return out;
}

module.exports = {
  buildModuleAad,
  normalizeHeadersList,
  headersListToObject,
  encryptModuleHeaders,
  decryptModuleHeaders,
  maskHeadersPreview,
  encryptRequestBody,
  decryptRequestBody,
  redactSecrets
};
