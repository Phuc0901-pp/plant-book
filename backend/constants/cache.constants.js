const CACHE_PREFIXES = Object.freeze({
  AUTH_USER: 'auth:u:',
  DLP_OPS: 'dlp:ops:',
  DLP_FARMS: 'dlp:farms:',
  STREAM: 'pb:stream:',
  DLQ: 'pb:dlq:'
});

const CACHE_TTL_SEC = Object.freeze({
  AUTH_L1_SEC: 5,
  AUTH_L2_SEC: 60,
  DEFAULT_SEC: 300
});

const CACHE_LIMITS = Object.freeze({
  L1_MAX_ENTRIES: 2000,
  MEMORY_FALLBACK_MAX_ENTRIES: 1000,
  CLEANUP_INTERVAL_MS: 60000
});

const BACKOFF_POLICY = Object.freeze({
  BASE_MS: 100,
  CAP_MS: 10000
});

const STREAM_POLICY = Object.freeze({
  GROUP_NAME: 'pb_nas_workers',
  MAX_LEN: 10000,
  BLOCK_MS: 2000,
  BATCH_SIZE: 10,
  DEFAULT_MAX_RETRIES: 3
});

module.exports = Object.freeze({
  CACHE_PREFIXES,
  CACHE_TTL_SEC,
  CACHE_LIMITS,
  BACKOFF_POLICY,
  STREAM_POLICY
});
