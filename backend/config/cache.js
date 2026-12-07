const { LruCache } = require('../utils/lruCache');
const { CACHE_LIMITS, CACHE_TTL_SEC } = require('../constants/cache.constants');

class MemoryCacheEngine {
  constructor(options = {}) {
    this.lru = new LruCache({
      maxEntries: options.maxEntries || CACHE_LIMITS.L1_MAX_ENTRIES,
      defaultTtlMs: (options.defaultTtlSeconds || CACHE_TTL_SEC.DEFAULT_SEC) * 1000
    });

    const cleanupTimer = setInterval(() => this.cleanupExpiredKeys(), CACHE_LIMITS.CLEANUP_INTERVAL_MS);
    if (typeof cleanupTimer.unref === 'function') {
      cleanupTimer.unref();
    }
    this.cleanupTimer = cleanupTimer;
  }

  set(key, value, ttlSeconds = CACHE_TTL_SEC.DEFAULT_SEC) {
    const ttlMs = (Number(ttlSeconds) || CACHE_TTL_SEC.DEFAULT_SEC) * 1000;
    this.lru.set(key, value, ttlMs);
  }

  get(key) {
    return this.lru.get(key);
  }

  del(key) {
    this.lru.delete(key);
  }

  invalidatePattern(patternPrefix) {
    this.lru.deleteByPrefix(patternPrefix);
  }

  cleanupExpiredKeys() {
    return this.lru.cleanupExpired();
  }

  getStats() {
    return this.lru.getStats();
  }

  flushAll() {
    this.lru.clear();
  }

  flush() {
    this.lru.clear();
  }

  clear() {
    this.lru.clear();
  }
}

const memoryCache = new MemoryCacheEngine();

module.exports = memoryCache;
module.exports.MemoryCacheEngine = MemoryCacheEngine;
