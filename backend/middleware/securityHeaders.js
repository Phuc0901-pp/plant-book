const crypto = require('crypto');

const DEFAULT_ALLOWED_ORIGINS = [
  'https://dev-plantbook.onrender.com',
  'https://plant-book.onrender.com',
  'https://plant-book-api.onrender.com',
  'https://tanbaocorp-agritech.vn',
  'https://www.tanbaocorp-agritech.vn',
  'https://tanbaocorp.vn',
  'https://www.tanbaocorp.vn',
  'capacitor://localhost',
  'ionic://localhost'
];

function getAllowedOrigins(env = process.env) {
  const envRaw = (env && env.CORS_ALLOWED_ORIGINS) || '';
  const fromEnv = envRaw
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
  return [...new Set([...DEFAULT_ALLOWED_ORIGINS, ...fromEnv])];
}

function isOriginAllowed(origin, env = process.env) {
  if (!origin) return true;

  const isProd = String((env && env.NODE_ENV) || '').toLowerCase() === 'production';
  if (!isProd && /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$/i.test(origin)) {
    return true;
  }

  if (/^https:\/\/([a-z0-9-]+\.)?tanbaocorp(-agritech)?\.vn$/i.test(origin)) {
    return true;
  }

  const allowed = getAllowedOrigins(env);
  if (allowed.includes('*')) return true;
  return allowed.includes(origin);
}

function buildCorsOptions() {
  return {
    origin: (origin, callback) => {
      if (isOriginAllowed(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`CORS policy blocked origin: ${origin}`), false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-CSRF-Token',
      'X-Api-Key',
      'X-Client-Version',
      'X-Security-Standard',
      'X-Client-Signature',
      'X-Client-Nonce',
      'X-Client-Timestamp',
      'X-Content-SHA256',
      'X-Requested-With'
    ]
  };
}

function generateCspNonce() {
  return crypto.randomBytes(16).toString('base64');
}

function buildCspHeader({ strict = false, nonce = '' } = {}) {
  const scriptSrc = strict
    ? (nonce ? `script-src 'self' 'nonce-${nonce}' https:;` : "script-src 'self' https:;")
    : "script-src 'self' 'unsafe-inline' https:;";
  return `default-src 'self' https: data: blob:; ${scriptSrc} worker-src 'self' blob:; style-src 'self' 'unsafe-inline' https:; img-src 'self' data: blob: https:; connect-src 'self' https: wss: ws:; frame-src 'self' https:; frame-ancestors 'self'; form-action 'self'; base-uri 'self'; object-src 'none';`;
}

function securityHeaders(req, res, next) {
  const nonce = generateCspNonce();
  if (!res.locals) res.locals = {};
  res.locals.cspNonce = nonce;

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(self), camera=(self), microphone=(self)');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-site');
  res.setHeader('X-XSS-Protection', '0');
  res.setHeader(
    'Content-Security-Policy',
    buildCspHeader({ strict: process.env.STRICT_CSP_NO_UNSAFE_INLINE === 'true', nonce })
  );

  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https' || process.env.NODE_ENV === 'production';
  if (isHttps) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }

  next();
}

module.exports = {
  securityHeaders,
  buildCorsOptions,
  isOriginAllowed,
  getAllowedOrigins,
  generateCspNonce,
  buildCspHeader
};
