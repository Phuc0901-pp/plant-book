class LruCache {
  constructor(options = {}) {
    const rawMax = Number(options.maxEntries);
    this.maxEntries = Number.isInteger(rawMax) && rawMax > 0 ? rawMax : 1000;
    this.defaultTtlMs = Number(options.defaultTtlMs) > 0 ? Number(options.defaultTtlMs) : 300000;
    this.map = new Map();
    this.stats = { hits: 0, misses: 0, sets: 0, evictions: 0 };
  }

  set(key, value, ttlMs = this.defaultTtlMs) {
    if (this.map.has(key)) {
      this.map.delete(key);
    } else if (this.map.size >= this.maxEntries) {
      const oldestKey = this.map.keys().next().value;
      if (oldestKey !== undefined) {
        this.map.delete(oldestKey);
        this.stats.evictions++;
      }
    }
    const effectiveTtl = Number(ttlMs) > 0 ? Number(ttlMs) : this.defaultTtlMs;
    this.map.set(key, {
      value,
      expireAt: Date.now() + effectiveTtl
    });
    this.stats.sets++;
    return true;
  }

  get(key, nowMs = Date.now()) {
    const entry = this.map.get(key);
    if (!entry) {
      this.stats.misses++;
      return null;
    }
    if (entry.expireAt && nowMs > entry.expireAt) {
      this.map.delete(key);
      this.stats.misses++;
      return null;
    }
    this.map.delete(key);
    this.map.set(key, entry);
    this.stats.hits++;
    return entry.value;
  }

  has(key, nowMs = Date.now()) {
    const entry = this.map.get(key);
    if (!entry) return false;
    if (entry.expireAt && nowMs > entry.expireAt) {
      this.map.delete(key);
      return false;
    }
    return true;
  }

  delete(key) {
    return this.map.delete(key);
  }

  deleteByPrefix(prefix) {
    let removed = 0;
    for (const k of this.map.keys()) {
      if (String(k).startsWith(prefix)) {
        this.map.delete(k);
        removed++;
      }
    }
    return removed;
  }

  cleanupExpired(nowMs = Date.now()) {
    let removed = 0;
    for (const [k, entry] of this.map.entries()) {
      if (entry.expireAt && nowMs > entry.expireAt) {
        this.map.delete(k);
        removed++;
      }
    }
    return removed;
  }

  clear() {
    this.map.clear();
  }

  get size() {
    return this.map.size;
  }

  getStats() {
    const total = this.stats.hits + this.stats.misses;
    const hitRate = total > 0 ? ((this.stats.hits / total) * 100).toFixed(1) + '%' : '0%';
    return {
      keysCount: this.map.size,
      maxEntries: this.maxEntries,
      hitRate,
      ...this.stats
    };
  }
}

module.exports = { LruCache };
