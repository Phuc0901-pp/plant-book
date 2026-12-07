const { LruCache } = require('../utils/lruCache');
const redisModule = require('../config/redis');
const { CACHE_PREFIXES } = require('../constants/cache.constants');
const { DLP_DEFAULTS } = require('../constants/security.constants');

const SLIDING_WINDOW_DLP_LUA = `
local opsKey = KEYS[1]
local farmsKey = KEYS[2]
local nowMs = tonumber(ARGV[1])
local windowMs = tonumber(ARGV[2])
local memberId = ARGV[3]
local farmId = ARGV[4]
local cutoff = nowMs - windowMs

redis.call('ZREMRANGEBYSCORE', opsKey, '-inf', cutoff)
redis.call('ZADD', opsKey, nowMs, memberId)
redis.call('PEXPIRE', opsKey, windowMs + 1000)
local opsCount = redis.call('ZCARD', opsKey)

local farmsCount = 0
if farmId and farmId ~= '' then
  redis.call('ZREMRANGEBYSCORE', farmsKey, '-inf', cutoff)
  redis.call('ZADD', farmsKey, nowMs, farmId)
  redis.call('PEXPIRE', farmsKey, windowMs + 1000)
  farmsCount = redis.call('ZCARD', farmsKey)
else
  redis.call('ZREMRANGEBYSCORE', farmsKey, '-inf', cutoff)
  farmsCount = redis.call('ZCARD', farmsKey)
end

return { opsCount, farmsCount }
`;

const dlpFallbackBuckets = new LruCache({
  maxEntries: DLP_DEFAULTS.MAX_BUCKETS,
  defaultTtlMs: DLP_DEFAULTS.WINDOW_MS
});

function shouldAutoRevoke(env = process.env) {
  if (env && env.DLP_AUTO_REVOKE !== undefined) {
    return String(env.DLP_AUTO_REVOKE).toLowerCase() === 'true';
  }
  return String((env && env.NODE_ENV) || '').toLowerCase() === 'production';
}

async function recordDlpAccess(actorKey, farmId, windowMs, nowMs = Date.now(), redisOverride = null) {
  const opsKey = `${CACHE_PREFIXES.DLP_OPS}${actorKey}`;
  const farmsKey = `${CACHE_PREFIXES.DLP_FARMS}${actorKey}`;
  const memberId = `${nowMs}:${Math.random().toString(36).slice(2, 10)}`;

  const client = redisOverride || (typeof redisModule.getRedisClient === 'function' ? redisModule.getRedisClient() : redisModule.redisClient);
  const canUseRedis = Boolean(
    client &&
    typeof client.eval === 'function' &&
    (redisOverride || (typeof redisModule.isRedisConnected === 'function' && redisModule.isRedisConnected()))
  );

  if (canUseRedis) {
    try {
      const result = await client.eval(
        SLIDING_WINDOW_DLP_LUA,
        2,
        opsKey,
        farmsKey,
        String(nowMs),
        String(windowMs),
        memberId,
        farmId ? String(farmId) : ''
      );
      if (Array.isArray(result) && result.length >= 2) {
        return {
          bulkOpsCount: Number(result[0]) || 0,
          distinctFarmsCount: Number(result[1]) || 0,
          backend: 'redis_lua'
        };
      }
    } catch (_) {}
  }

  let bucket = dlpFallbackBuckets.get(actorKey, nowMs);
  if (!bucket) {
    bucket = { timestamps: [], farms: new Map() };
  }
  const cutoff = nowMs - windowMs;
  bucket.timestamps = bucket.timestamps.filter(ts => ts >= cutoff);
  for (const [fId, ts] of bucket.farms.entries()) {
    if (ts < cutoff) bucket.farms.delete(fId);
  }
  bucket.timestamps.push(nowMs);
  if (farmId) {
    bucket.farms.set(String(farmId), nowMs);
  }
  dlpFallbackBuckets.set(actorKey, bucket, windowMs);

  return {
    bulkOpsCount: bucket.timestamps.length,
    distinctFarmsCount: bucket.farms.size,
    backend: 'memory_lru'
  };
}

function resetDlpBuckets() {
  dlpFallbackBuckets.clear();
}

module.exports = {
  SLIDING_WINDOW_DLP_LUA,
  shouldAutoRevoke,
  recordDlpAccess,
  resetDlpBuckets
};
