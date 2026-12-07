const { describe, test, assert } = require('../test-framework');
const { computeFullJitterBackoff } = require('../../utils/backoff');
const { LruCache } = require('../../utils/lruCache');
const { retryStrategy } = require('../../config/redis');
const { DistributedQueueService } = require('../../services/queueService');
const {
  getCachedUserSnapshot,
  invalidateUserAuthCache,
  clearAuthL1Cache
} = require('../../services/authSession.service');

describe('Suite 36: Redis Full-Jitter Reconnect, Unified LRU, Auth Cache & Redis Streams', () => {
  test('36.1 computeFullJitterBackoff & redis retryStrategy never halt reconnects and stay within cap', () => {
    for (let attempt = 0; attempt <= 25; attempt++) {
      const delay = retryStrategy(attempt);
      assert.strictEqual(typeof delay, 'number');
      assert.ok(delay >= 1 && delay <= 10000);
    }
    const maxSample = computeFullJitterBackoff(10, 100, 10000, () => 0.999);
    assert.ok(maxSample >= 9900 && maxSample <= 10000);
    const minSample = computeFullJitterBackoff(10, 100, 10000, () => 0);
    assert.strictEqual(minSample, 1);
  });

  test('36.2 LruCache performs O(1) LRU eviction and TTL expiration', () => {
    const lru = new LruCache({ maxEntries: 2, defaultTtlMs: 5000 });
    lru.set('a', 1);
    lru.set('b', 2);
    assert.strictEqual(lru.get('a'), 1);
    lru.set('c', 3);
    assert.strictEqual(lru.get('b'), null);
    assert.strictEqual(lru.get('a'), 1);
    assert.strictEqual(lru.get('c'), 3);

    const now = Date.now();
    lru.set('ttl_key', 'val', 50);
    assert.strictEqual(lru.get('ttl_key', now + 100), null);
  });

  test('36.3 Auth L1/L2 cache eliminates repeated DB queries and invalidates immediately on revoke', async () => {
    clearAuthL1Cache();
    const l2Store = new Map();
    const mockRedis = {
      async getCache(k) { return l2Store.get(k) || null; },
      async setCache(k, v) { l2Store.set(k, v); },
      async delCache(k) { l2Store.delete(k); }
    };

    let dbQueries = 0;
    let currentTokenVersion = 1;
    const dbFetch = async (id) => {
      dbQueries++;
      return { id, role: 'admin', token_version: currentTokenVersion };
    };

    const first = await getCachedUserSnapshot(77, dbFetch, mockRedis);
    assert.strictEqual(first.cacheLayer, 'DB');
    assert.strictEqual(dbQueries, 1);

    const second = await getCachedUserSnapshot(77, dbFetch, mockRedis);
    assert.strictEqual(second.cacheLayer, 'L1');
    assert.strictEqual(dbQueries, 1);

    clearAuthL1Cache();
    const third = await getCachedUserSnapshot(77, dbFetch, mockRedis);
    assert.strictEqual(third.cacheLayer, 'L2');
    assert.strictEqual(dbQueries, 1);

    currentTokenVersion = 2;
    await invalidateUserAuthCache(77, mockRedis);
    const fourth = await getCachedUserSnapshot(77, dbFetch, mockRedis);
    assert.strictEqual(fourth.cacheLayer, 'DB');
    assert.strictEqual(fourth.user.token_version, 2);
    assert.strictEqual(dbQueries, 2);

    clearAuthL1Cache();
    const brokenRedis = {
      async getCache() { throw new Error('REDIS_DOWN'); },
      async setCache() { throw new Error('REDIS_DOWN'); }
    };
    const fallbackRes = await getCachedUserSnapshot(78, dbFetch, brokenRedis);
    assert.strictEqual(fallbackRes.cacheLayer, 'DB');
    assert.strictEqual(fallbackRes.user.id, 78);
    clearAuthL1Cache();
  });

  test('36.4 DistributedQueueService publishes to Redis Streams, consumes via XREADGROUP/XACK, and routes failures to DLQ', async () => {
    const qs = new DistributedQueueService();
    qs.shutdown();

    const streams = new Map();
    const acked = [];
    let seq = 1;
    const mockRedis = {
      status: 'ready',
      async xgroup() { return 'OK'; },
      async xadd(key, ...args) {
        const list = streams.get(key) || [];
        const id = `${Date.now()}-${seq++}`;
        const starIdx = args.indexOf('*');
        const fields = starIdx >= 0 ? args.slice(starIdx + 1) : args;
        list.push([id, fields]);
        streams.set(key, list);
        return id;
      },
      async xreadgroup(_g, _group, _consumer, _c, _cnt, _s, streamKey) {
        const list = streams.get(streamKey) || [];
        if (list.length === 0) return null;
        const batch = list.splice(0, list.length);
        return [[streamKey, batch]];
      },
      async xack(streamKey, _group, id) {
        acked.push({ streamKey, id });
        return 1;
      }
    };

    const processed = [];
    qs.registerWorker('plant.created', async (payload) => {
      if (payload.fail) throw new Error('WORKER_FAIL');
      processed.push(payload.plantId);
    });

    await qs.publish('plant.created', { plantId: 101 }, { maxRetries: 2 }, mockRedis);
    await qs.publish('plant.created', { plantId: 202, fail: true }, { maxRetries: 1 }, mockRedis);

    const count = await qs.consumeRedisStreamBatch('plant.created', mockRedis);
    assert.strictEqual(count, 2);
    assert.deepStrictEqual(processed, [101]);
    assert.strictEqual(acked.length, 2);
    assert.strictEqual(streams.get('pb:dlq:plant.created').length, 1);
  });
});
