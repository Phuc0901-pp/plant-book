const crypto = require('crypto');

const REDACT_KEYS = /password|secret|token|authorization|cookie|smtp_pass|api_key/i;

function sanitizeMeta(obj, depth = 0) {
  if (depth > 4) return '[Truncated]';
  if (obj === null || obj === undefined) return obj;
  if (typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.slice(0, 20).map((item) => sanitizeMeta(item, depth + 1));

  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (REDACT_KEYS.test(k)) {
      out[k] = '[REDACTED]';
    } else {
      out[k] = sanitizeMeta(v, depth + 1);
    }
  }
  return out;
}

function createStructuredLogger(baseBindings = {}, writer = null) {
  const sink = writer || ((line) => {
    if (process.env.NODE_ENV === 'test' && process.env.LOG_IN_TEST !== 'true') return;
    process.stdout.write(`${line}\n`);
  });

  function emit(level, msg, meta = {}) {
    const record = {
      time: new Date().toISOString(),
      level,
      service: 'plant-book-api',
      ...sanitizeMeta(baseBindings),
      ...sanitizeMeta(meta),
      msg: String(msg || '')
    };
    const serialized = JSON.stringify(record);
    sink(serialized, record);
    return record;
  }

  return {
    info: (msg, meta) => emit('info', msg, meta),
    warn: (msg, meta) => emit('warn', msg, meta),
    error: (msg, meta) => emit('error', msg, meta),
    child: (bindings = {}) => createStructuredLogger({ ...baseBindings, ...bindings }, writer),
    generateRequestId: () => crypto.randomUUID()
  };
}

const rootLogger = createStructuredLogger();

module.exports = {
  logger: rootLogger,
  createStructuredLogger,
  sanitizeMeta
};
