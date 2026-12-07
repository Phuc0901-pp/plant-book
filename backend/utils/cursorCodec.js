const crypto = require('crypto');
const { HKDF_DOMAINS } = require('../constants/security.constants');

function resolveCursorSecret(secretOverride) {
  const raw = secretOverride || process.env.CURSOR_HMAC_SECRET || process.env.JWT_SECRET;
  if (raw && String(raw).length >= 16) {
    return crypto.createHmac('sha256', String(raw)).update(HKDF_DOMAINS.CURSOR).digest();
  }
  if (process.env.NODE_ENV === 'production') {
    const err = new Error('CRITICAL_SECURITY_CONFIG: CURSOR_HMAC_SECRET or JWT_SECRET is required in production.');
    err.code = 'CRITICAL_SECURITY_CONFIG';
    throw err;
  }
  return crypto.createHash('sha256').update('plantbook-dev-cursor-secret').digest();
}

function signEncodedPayload(encodedPayload, keyBuf) {
  return crypto.createHmac('sha256', keyBuf).update(encodedPayload).digest('base64url');
}

function encodeCursor(payload, secretOverride) {
  if (!payload || typeof payload !== 'object') {
    throw new Error('INVALID_CURSOR_PAYLOAD');
  }
  const keyBuf = resolveCursorSecret(secretOverride);
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = signEncodedPayload(encoded, keyBuf);
  return `${encoded}.${sig}`;
}

function decodeCursor(token, secretOverride) {
  if (!token || typeof token !== 'string') return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0 || dotIdx === token.length - 1) return null;
  const encoded = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!encoded || !sig) return null;

  const keyBuf = resolveCursorSecret(secretOverride);
  const expectedSig = signEncodedPayload(encoded, keyBuf);
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch (_) {
    return null;
  }
}

module.exports = {
  encodeCursor,
  decodeCursor
};
