const DB_TIMEOUTS = Object.freeze({
  STATEMENT_TIMEOUT_MS: 10000,
  IDLE_IN_TX_TIMEOUT_MS: 15000,
  CONNECTION_TIMEOUT_MS: 6000,
  IDLE_TIMEOUT_MS: 30000
});

const DB_POOL_DEFAULTS = Object.freeze({
  MAX_CONNECTIONS: 20,
  APPLICATION_NAME: 'plantbook_nas_api'
});

const DB_ROLES = Object.freeze({
  MIGRATOR: 'plantbook_migrator',
  APP: 'plantbook_app',
  READONLY: 'plantbook_readonly'
});

const PAGINATION_LIMITS = Object.freeze({
  DEFAULT_CURSOR_LIMIT: 20,
  MAX_CURSOR_LIMIT: 200
});

module.exports = Object.freeze({
  DB_TIMEOUTS,
  DB_POOL_DEFAULTS,
  DB_ROLES,
  PAGINATION_LIMITS
});
