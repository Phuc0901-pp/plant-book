const Redis = require('ioredis');
const { LruCache } = require('../utils/lruCache');
const { computeFullJitterBackoff } = require('../utils/backoff');
const { CACHE_LIMITS, CACHE_TTL_SEC, BACKOFF_POLICY } = require('../constants/cache.constants');

let redisClient = null;
let isRedisReady = false;
const memoryFallbackCache = new LruCache({
  maxEntries: CACHE_LIMITS.MEMORY_FALLBACK_MAX_ENTRIES,
  defaultTtlMs: CACHE_TTL_SEC.DEFAULT_SEC * 1000
});

const REDIS_URL = process.env.REDIS_URL;
const UPSTASH_URL = process.env.UPSTASH_REDIS_REST_URL;
const UPSTASH_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN;
const isUpstashConfigured = Boolean(UPSTASH_URL && UPSTASH_TOKEN);

function retryStrategy(times) {
  return computeFullJitterBackoff(times, BACKOFF_POLICY.BASE_MS, BACKOFF_POLICY.CAP_MS);
}

if (REDIS_URL) {
  try {
    redisClient = new Redis(REDIS_URL, {
      maxRetriesPerRequest: 3,
      connectTimeout: 5000,
      enableReadyCheck: true,
      retryStrategy
    });

    redisClient.on('ready', () => {
      isRedisReady = true;
      console.log('⚡ [REDIS] Connected and ready via ioredis TCP!');
    });

    redisClient.on('connect', () => {
      isRedisReady = true;
    });

    redisClient.on('close', () => {
      isRedisReady = false;
    });

    redisClient.on('end', () => {
      isRedisReady = false;
    });

    redisClient.on('error', (err) => {
      isRedisReady = false;
      console.warn('⚠️ [REDIS TCP] Connection warning:', err.message);
    });
  } catch (err) {
    console.warn('⚠️ [REDIS TCP] Initialization error:', err.message);
  }
} else if (isUpstashConfigured) {
  console.log('⚡ [REDIS] Configured with Upstash Cloud REST API:', UPSTASH_URL);
} else {
  console.log('ℹ️ [REDIS] Running with high-performance LRU In-Memory Caching.');
}

async function upstashFetch(commandArray) {
  if (!isUpstashConfigured) return null;
  try {
    const res = await fetch(UPSTASH_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${UPSTASH_TOKEN}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(commandArray)
    });
    if (res.ok) {
      const data = await res.json();
      if (data && data.error) {
        console.warn('⚠️ [UPSTASH REST] Response warning:', data.error);
        return null;
      }
      return data.result;
    }
  } catch (err) {
    console.warn('⚠️ [UPSTASH REST] Fetch error:', err.message);
  }
  return null;
}

function getRedisClient() {
  return redisClient;
}

function isRedisAvailable() {
  return Boolean((isRedisReady && redisClient) || (redisClient && redisClient.status === 'ready'));
}

async function getCache(key) {
  try {
    if (isRedisAvailable()) {
      const val = await redisClient.get(key);
      if (val) return JSON.parse(val);
    }
  } catch (_) {}

  if (isUpstashConfigured) {
    try {
      const res = await upstashFetch(['GET', key]);
      if (res) return typeof res === 'string' ? JSON.parse(res) : res;
    } catch (_) {}
  }

  return memoryFallbackCache.get(key);
}

async function setCache(key, value, ttlSeconds = CACHE_TTL_SEC.DEFAULT_SEC) {
  const jsonStr = JSON.stringify(value);
  const ttlSec = Math.max(1, Number(ttlSeconds) || CACHE_TTL_SEC.DEFAULT_SEC);

  try {
    if (isRedisAvailable()) {
      await redisClient.set(key, jsonStr, 'EX', ttlSec);
      return;
    }
  } catch (_) {}

  if (isUpstashConfigured) {
    try {
      await upstashFetch(['SET', key, jsonStr, 'EX', ttlSec.toString()]);
    } catch (_) {}
  }

  memoryFallbackCache.set(key, value, ttlSec * 1000);
}

async function delCache(key) {
  try {
    if (isRedisAvailable()) {
      await redisClient.del(key);
    }
  } catch (_) {}

  if (isUpstashConfigured) {
    try {
      await upstashFetch(['DEL', key]);
    } catch (_) {}
  }

  memoryFallbackCache.delete(key);
}

async function delCacheByPattern(patternPrefix) {
  memoryFallbackCache.deleteByPrefix(patternPrefix);
  const matchPattern = `${patternPrefix}*`;

  try {
    if (isRedisAvailable()) {
      let cursor = '0';
      do {
        const scanResult = await redisClient.scan(cursor, 'MATCH', matchPattern, 'COUNT', 100);
        cursor = Array.isArray(scanResult) ? String(scanResult[0]) : '0';
        const batchKeys = Array.isArray(scanResult) && Array.isArray(scanResult[1]) ? scanResult[1] : [];
        if (batchKeys.length > 0) {
          if (typeof redisClient.unlink === 'function') {
            await redisClient.unlink(...batchKeys);
          } else {
            await redisClient.del(...batchKeys);
          }
        }
      } while (cursor !== '0');
    }
  } catch (_) {}

  if (isUpstashConfigured) {
    try {
      let cursor = '0';
      do {
        const scanResult = await upstashFetch(['SCAN', cursor, 'MATCH', matchPattern, 'COUNT', '100']);
        cursor = Array.isArray(scanResult) ? String(scanResult[0]) : '0';
        const batchKeys = Array.isArray(scanResult) && Array.isArray(scanResult[1]) ? scanResult[1] : [];
        if (batchKeys.length > 0) {
          await upstashFetch(['DEL', ...batchKeys]);
        }
      } while (cursor !== '0');
    } catch (_) {}
  }
}

async function evalLua(script, keys = [], args = [], clientOverride = null) {
  const client = clientOverride || redisClient;
  if (!client || (client === redisClient && !isRedisAvailable()) || typeof client.eval !== 'function') {
    return null;
  }
  return client.eval(script, keys.length, ...keys, ...args);
}

module.exports = {
  redisClient,
  getRedisClient,
  isRedisConnected: () => isRedisAvailable() || isUpstashConfigured,
  retryStrategy,
  getCache,
  setCache,
  delCache,
  delCacheByPattern,
  evalLua
};
