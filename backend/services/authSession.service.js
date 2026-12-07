const crypto = require('crypto');
const { LruCache } = require('../utils/lruCache');
const redisModule = require('../config/redis');
const { COOKIE_NAMES, HEADER_NAMES, MUTATING_HTTP_METHODS } = require('../constants/security.constants');
const { CACHE_PREFIXES, CACHE_TTL_SEC, CACHE_LIMITS } = require('../constants/cache.constants');

const authL1Cache = new LruCache({
  maxEntries: CACHE_LIMITS.L1_MAX_ENTRIES,
  defaultTtlMs: CACHE_TTL_SEC.AUTH_L1_SEC * 1000
});

function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return cookies;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const eqIdx = pair.indexOf('=');
    if (eqIdx <= 0) continue;
    const name = pair.slice(0, eqIdx).trim();
    const rawVal = pair.slice(eqIdx + 1).trim();
    try {
      cookies[name] = decodeURIComponent(rawVal);
    } catch (_) {
      cookies[name] = rawVal;
    }
  }
  return cookies;
}

function constantTimeEquals(aStr, bStr) {
  if (!aStr || !bStr) return false;
  const a = Buffer.from(String(aStr), 'utf8');
  const b = Buffer.from(String(bStr), 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function verifyDoubleSubmitCsrf(req, cookies) {
  const method = String((req && req.method) || 'GET').toUpperCase();
  if (!MUTATING_HTTP_METHODS.has(method)) return true;
  const cookieCsrf = cookies && cookies[COOKIE_NAMES.CSRF_TOKEN];
  const headers = (req && req.headers) || {};
  const headerCsrf = headers[HEADER_NAMES.CSRF_TOKEN] || headers['X-CSRF-Token'] || headers['X-Csrf-Token'];
  return constantTimeEquals(cookieCsrf, headerCsrf);
}

function extractAuthCredential(req) {
  const headers = (req && req.headers) || {};
  const authHeader = headers[HEADER_NAMES.AUTHORIZATION] || headers.Authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) {
      return { source: 'bearer', token, csrfValid: true };
    }
  }

  const cookies = (req && req.cookies && typeof req.cookies === 'object')
    ? req.cookies
    : parseCookies(headers.cookie || headers.Cookie || '');
  const cookieToken = cookies[COOKIE_NAMES.ADMIN_SESSION];
  if (cookieToken) {
    return {
      source: 'cookie',
      token: String(cookieToken).trim(),
      csrfValid: verifyDoubleSubmitCsrf(req, cookies)
    };
  }

  return { source: null, token: null, csrfValid: false };
}

function generateCsrfToken() {
  return crypto.randomBytes(24).toString('base64url');
}

async function getCachedUserSnapshot(userId, dbQueryFn, redisOverride = null) {
  const cacheKey = `${CACHE_PREFIXES.AUTH_USER}${userId}`;
  const l1Hit = authL1Cache.get(cacheKey);
  if (l1Hit) {
    return { user: l1Hit, cacheLayer: 'L1' };
  }

  const cacheApi = redisOverride || redisModule;
  if (cacheApi && typeof cacheApi.getCache === 'function') {
    try {
      const l2Hit = await cacheApi.getCache(cacheKey);
      if (l2Hit) {
        authL1Cache.set(cacheKey, l2Hit, CACHE_TTL_SEC.AUTH_L1_SEC * 1000);
        return { user: l2Hit, cacheLayer: 'L2' };
      }
    } catch (_) {}
  }

  const user = await dbQueryFn(userId);
  if (!user) {
    return { user: null, cacheLayer: 'DB' };
  }

  authL1Cache.set(cacheKey, user, CACHE_TTL_SEC.AUTH_L1_SEC * 1000);
  if (cacheApi && typeof cacheApi.setCache === 'function') {
    try {
      await cacheApi.setCache(cacheKey, user, CACHE_TTL_SEC.AUTH_L2_SEC);
    } catch (_) {}
  }

  return { user, cacheLayer: 'DB' };
}

async function invalidateUserAuthCache(userId, redisOverride = null) {
  if (userId === undefined || userId === null) return;
  const cacheKey = `${CACHE_PREFIXES.AUTH_USER}${userId}`;
  authL1Cache.delete(cacheKey);
  const cacheApi = redisOverride || redisModule;
  if (cacheApi && typeof cacheApi.delCache === 'function') {
    try {
      await cacheApi.delCache(cacheKey);
    } catch (_) {}
  }
}

function clearAuthL1Cache() {
  authL1Cache.clear();
}

module.exports = {
  parseCookies,
  verifyDoubleSubmitCsrf,
  extractAuthCredential,
  generateCsrfToken,
  getCachedUserSnapshot,
  invalidateUserAuthCache,
  clearAuthL1Cache
};
