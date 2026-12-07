const COOKIE_NAMES = Object.freeze({
  ADMIN_SESSION: 'pb_admin_session',
  CSRF_TOKEN: 'pb_csrf'
});

const HEADER_NAMES = Object.freeze({
  AUTHORIZATION: 'authorization',
  CSRF_TOKEN: 'x-csrf-token',
  REQUEST_ID: 'x-request-id',
  ACCEL_REDIRECT: 'X-Accel-Redirect'
});

const MUTATING_HTTP_METHODS = Object.freeze(new Set(['POST', 'PUT', 'PATCH', 'DELETE']));

const HKDF_DOMAINS = Object.freeze({
  TOTP: 'vault:totp',
  CONFIG: 'vault:config',
  PII: 'vault:pii',
  AI: 'vault:ai',
  BLIND_INDEX: 'vault:blind-index',
  CURSOR: 'vault:cursor'
});

const CRYPTO_POLICY = Object.freeze({
  MIN_KEY_BYTES: 32,
  GCM_IV_BYTES: 12,
  GCM_TAG_BYTES: 16,
  VAULT_V1_PREFIX: 'enc:gcm:v1:',
  VAULT_V2_PREFIX: 'enc:gcm:v2:',
  DEFAULT_KEY_ID: 'k1',
  ADMIN_SESSION_MAX_AGE_MS: 30 * 60 * 1000,
  CSRF_TOKEN_BYTES: 24
});

const DLP_DEFAULTS = Object.freeze({
  WINDOW_MS: 300000,
  MAX_BULK_OPS_5M: 30,
  MAX_DISTINCT_FARMS_5M: 10,
  MAX_BUCKETS: 10000
});

module.exports = Object.freeze({
  COOKIE_NAMES,
  HEADER_NAMES,
  MUTATING_HTTP_METHODS,
  HKDF_DOMAINS,
  CRYPTO_POLICY,
  DLP_DEFAULTS
});
