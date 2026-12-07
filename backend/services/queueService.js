const { EventEmitter } = require('events');
const { CACHE_PREFIXES, STREAM_POLICY } = require('../constants/cache.constants');

let redisModule = null;
try {
  redisModule = require('../config/redis');
} catch (_) {}

function parseStreamFields(fieldArray) {
  if (!Array.isArray(fieldArray)) return {};
  const out = {};
  for (let i = 0; i < fieldArray.length; i += 2) {
    out[String(fieldArray[i])] = fieldArray[i + 1];
  }
  return out;
}

class DistributedQueueService extends EventEmitter {
  constructor() {
    super();
    this.inMemoryStreams = new Map();
    this.workers = new Map();
    this.deadLetterQueue = [];
    this.ensuredGroups = new Set();
    this.consumerId = `worker_${process.pid}`;
    this.isProcessing = false;
    this.maxConcurrency = 5;
    this.workerTimer = null;
    this.lastReclaimAt = 0;
    this.metrics = {
      published: 0,
      processed: 0,
      failed: 0,
      deadLetter: 0,
      reclaimed: 0
    };

    this.startWorkerLoop();
  }

  getActiveRedisClient(clientOverride = null) {
    if (clientOverride) return clientOverride;
    const modClient = redisModule && typeof redisModule.getRedisClient === 'function'
      ? redisModule.getRedisClient()
      : (redisModule ? redisModule.redisClient : null);
    if (modClient && modClient.status === 'ready') {
      return modClient;
    }
    return null;
  }

  async ensureConsumerGroup(topic, clientOverride = null) {
    const client = this.getActiveRedisClient(clientOverride);
    if (!client || typeof client.xgroup !== 'function') return false;
    const streamKey = `${CACHE_PREFIXES.STREAM}${topic}`;
    const cacheKey = `${streamKey}:${STREAM_POLICY.GROUP_NAME}`;
    if (this.ensuredGroups.has(cacheKey)) return true;

    try {
      await client.xgroup('CREATE', streamKey, STREAM_POLICY.GROUP_NAME, '0', 'MKSTREAM');
    } catch (err) {
      if (!String(err.message || '').includes('BUSYGROUP')) {
        return false;
      }
    }
    this.ensuredGroups.add(cacheKey);
    return true;
  }

  async publish(topic, payload = {}, options = {}, clientOverride = null) {
    const msgId = `evt_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    const maxRetries = options.maxRetries || STREAM_POLICY.DEFAULT_MAX_RETRIES;
    const eventRecord = {
      id: msgId,
      topic,
      payload,
      timestamp: Date.now(),
      retries: 0,
      maxRetries,
      status: 'pending'
    };

    this.metrics.published++;

    const client = this.getActiveRedisClient(clientOverride);
    if (client && typeof client.xadd === 'function') {
      try {
        const streamKey = `${CACHE_PREFIXES.STREAM}${topic}`;
        await client.xadd(
          streamKey,
          'MAXLEN', '~', '10000',
          '*',
          'payload',
          JSON.stringify(payload),
          'timestamp',
          String(eventRecord.timestamp),
          'retries',
          '0',
          'maxRetries',
          String(maxRetries)
        );
        this.emit('message_enqueued', { topic, id: msgId, transport: 'redis_stream' });
        return msgId;
      } catch (redisErr) {
        console.warn('[QueueService] Redis Stream fallback to in-memory:', redisErr.message);
      }
    }

    if (!this.inMemoryStreams.has(topic)) {
      this.inMemoryStreams.set(topic, []);
    }
    const stream = this.inMemoryStreams.get(topic);
    stream.push(eventRecord);

    if (stream.length > 2000) {
      stream.splice(0, stream.length - 2000);
    }

    this.emit('message_enqueued', { topic, id: msgId, transport: 'memory' });
    return msgId;
  }

  registerWorker(topic, handler) {
    if (!this.workers.has(topic)) {
      this.workers.set(topic, []);
    }
    this.workers.get(topic).push(handler);
    console.log(`👷 [QueueWorker] Registered worker for topic: '${topic}'`);
  }

  async sendToDeadLetter(topic, job, errorMessage, clientOverride = null) {
    this.metrics.failed++;
    this.metrics.deadLetter++;
    const dlqEntry = {
      ...job,
      error: errorMessage,
      failedAt: Date.now()
    };
    this.deadLetterQueue.push(dlqEntry);
    if (this.deadLetterQueue.length > 500) this.deadLetterQueue.shift();

    const client = this.getActiveRedisClient(clientOverride);
    if (client && typeof client.xadd === 'function') {
      try {
        const dlqKey = `${CACHE_PREFIXES.DLQ}${topic}`;
        await client.xadd(
          dlqKey,
          'MAXLEN',
          '~',
          '1000',
          '*',
          'payload',
          JSON.stringify(job.payload || {}),
          'error',
          String(errorMessage || ''),
          'failedAt',
          String(dlqEntry.failedAt)
        );
      } catch (_) {}
    }
  }

  async processRedisStreamEntry(topic, streamKey, streamMsgId, fields, handlers, client) {
    let parsedPayload = {};
    try {
      parsedPayload = fields.payload ? JSON.parse(fields.payload) : {};
    } catch (_) {}

    const job = {
      id: streamMsgId,
      topic,
      payload: parsedPayload,
      timestamp: Number(fields.timestamp) || Date.now(),
      retries: Number(fields.retries) || 0,
      maxRetries: Number(fields.maxRetries) || STREAM_POLICY.DEFAULT_MAX_RETRIES,
      status: 'processing'
    };

    let failedError = null;
    for (const handler of handlers) {
      try {
        await handler(job.payload, job);
        this.metrics.processed++;
      } catch (err) {
        failedError = err;
        break;
      }
    }

    if (!failedError) {
      if (typeof client.xack === 'function') {
        await client.xack(streamKey, STREAM_POLICY.GROUP_NAME, streamMsgId);
      }
      return { ok: true, id: streamMsgId };
    }

    const nextRetries = job.retries + 1;
    if (nextRetries >= job.maxRetries) {
      await this.sendToDeadLetter(topic, { ...job, retries: nextRetries }, failedError.message, client);
      if (typeof client.xack === 'function') {
        await client.xack(streamKey, STREAM_POLICY.GROUP_NAME, streamMsgId);
      }
      return { ok: false, deadLettered: true, id: streamMsgId };
    }

    await client.xadd(
      streamKey,
      'MAXLEN',
      '~',
      String(STREAM_POLICY.MAX_LEN),
      '*',
      'payload',
      JSON.stringify(job.payload),
      'timestamp',
      String(job.timestamp),
      'retries',
      String(nextRetries),
      'maxRetries',
      String(job.maxRetries)
    );
    if (typeof client.xack === 'function') {
      await client.xack(streamKey, STREAM_POLICY.GROUP_NAME, streamMsgId);
    }
    return { ok: false, requeued: true, id: streamMsgId };
  }

  async reclaimStuckRedisPending(topic, options = {}, clientOverride = null) {
    const client = this.getActiveRedisClient(clientOverride);
    const handlers = this.workers.get(topic) || [];
    if (!client || handlers.length === 0 || typeof client.xautoclaim !== 'function') {
      return 0;
    }

    const groupReady = await this.ensureConsumerGroup(topic, client);
    if (!groupReady) return 0;

    const streamKey = `${CACHE_PREFIXES.STREAM}${topic}`;
    const minIdleMs = Math.max(1000, Number(options.minIdleMs || 60000));
    const batchSize = Math.max(1, Number(options.batchSize || STREAM_POLICY.BATCH_SIZE || 10));

    let res;
    try {
      res = await client.xautoclaim(
        streamKey,
        STREAM_POLICY.GROUP_NAME,
        this.consumerId,
        String(minIdleMs),
        '0-0',
        'COUNT',
        String(batchSize)
      );
    } catch (_) {
      return 0;
    }

    const claimedEntries = Array.isArray(res) && Array.isArray(res[1]) ? res[1] : [];
    if (claimedEntries.length === 0) return 0;

    let reclaimedCount = 0;
    for (const item of claimedEntries) {
      if (!Array.isArray(item) || !item[0]) continue;
      const streamMsgId = item[0];
      const fields = parseStreamFields(item[1]);
      await this.processRedisStreamEntry(topic, streamKey, streamMsgId, fields, handlers, client);
      this.metrics.reclaimed++;
      reclaimedCount++;
    }
    return reclaimedCount;
  }

  async consumeRedisStreamBatch(topic, clientOverride = null) {
    const client = this.getActiveRedisClient(clientOverride);
    const handlers = this.workers.get(topic) || [];
    if (!client || handlers.length === 0 || typeof client.xreadgroup !== 'function') {
      return 0;
    }

    const groupReady = await this.ensureConsumerGroup(topic, client);
    if (!groupReady) return 0;

    const streamKey = `${CACHE_PREFIXES.STREAM}${topic}`;
    const result = await client.xreadgroup(
      'GROUP',
      STREAM_POLICY.GROUP_NAME,
      this.consumerId,
      'COUNT',
      String(STREAM_POLICY.BATCH_SIZE),
      'STREAMS',
      streamKey,
      '>'
    );

    if (!Array.isArray(result) || result.length === 0) return 0;

    let handledCount = 0;
    for (const streamEntry of result) {
      const entries = Array.isArray(streamEntry) ? streamEntry[1] : [];
      for (const item of entries) {
        const streamMsgId = item[0];
        const fields = parseStreamFields(item[1]);
        await this.processRedisStreamEntry(topic, streamKey, streamMsgId, fields, handlers, client);
        handledCount++;
      }
    }

    return handledCount;
  }

  async processSingleJob(topic, job, handlers) {
    job.status = 'processing';
    for (const handler of handlers) {
      try {
        await handler(job.payload, job);
        job.status = 'completed';
        this.metrics.processed++;
      } catch (handlerErr) {
        job.retries++;
        console.error(`❌ [QueueWorker Error] Topic: ${topic} Job: ${job.id} Retry: ${job.retries}/${job.maxRetries}:`, handlerErr.message);

        if (job.retries >= job.maxRetries) {
          job.status = 'failed';
          await this.sendToDeadLetter(topic, job, handlerErr.message);
        } else {
          job.status = 'pending';
        }
      }
    }
  }

  async processInMemoryStreams() {
    let processedAny = 0;
    for (const [topic, stream] of this.inMemoryStreams.entries()) {
      const handlers = this.workers.get(topic) || [];
      if (handlers.length === 0) continue;

      const pendingJobs = stream.filter(job => job.status === 'pending');
      for (let i = 0; i < pendingJobs.length; i += this.maxConcurrency) {
        const batch = pendingJobs.slice(i, i + this.maxConcurrency);
        await Promise.allSettled(batch.map(job => this.processSingleJob(topic, job, handlers)));
        processedAny += batch.length;
      }

      const now = Date.now();
      const filtered = stream.filter(j => !(j.status === 'completed' && now - j.timestamp > 60000));
      this.inMemoryStreams.set(topic, filtered);
    }
    return processedAny;
  }

  startWorkerLoop() {
    this.workerTimer = setInterval(async () => {
      if (this.isProcessing) return;
      this.isProcessing = true;

      try {
        const redisActive = Boolean(this.getActiveRedisClient());
        if (redisActive) {
          const nowMs = Date.now();
          const shouldReclaim = (nowMs - this.lastReclaimAt) >= 60000;
          for (const topic of this.workers.keys()) {
            await this.consumeRedisStreamBatch(topic);
            if (shouldReclaim) {
              await this.reclaimStuckRedisPending(topic);
            }
          }
          if (shouldReclaim) {
            this.lastReclaimAt = nowMs;
          }
        }

        await this.processInMemoryStreams();
      } catch (loopErr) {
        console.error('[QueueWorker Fatal Loop Error]:', loopErr);
      } finally {
        this.isProcessing = false;
      }
    }, 250);
    if (typeof this.workerTimer.unref === 'function') {
      this.workerTimer.unref();
    }
  }

  shutdown() {
    if (this.workerTimer) {
      clearInterval(this.workerTimer);
      this.workerTimer = null;
    }
  }

  getMetrics() {
    let pendingCount = 0;
    for (const stream of this.inMemoryStreams.values()) {
      pendingCount += stream.filter(j => j.status === 'pending' || j.status === 'processing').length;
    }

    return {
      activeTopics: Array.from(new Set([...this.inMemoryStreams.keys(), ...this.workers.keys()])),
      activeWorkers: Array.from(this.workers.keys()),
      pendingJobs: pendingCount,
      deadLetterCount: this.deadLetterQueue.length,
      redisStreamActive: Boolean(this.getActiveRedisClient()),
      ...this.metrics
    };
  }
}

const queueService = new DistributedQueueService();

queueService.registerWorker('gis.spatial_index_refresh', async (payload) => {
  if (redisModule && typeof redisModule.delCacheByPattern === 'function') {
    await redisModule.delCacheByPattern('spatial_cluster_');
    await redisModule.delCacheByPattern('mvt_tile_');
  }
  if (global.broadcastWS) {
    global.broadcastWS('gis_clusters_updated', { farm_id: payload?.farm_id || null, timestamp: Date.now() });
  }
});

queueService.registerWorker('care_log.batch_synced', async (payload) => {
  if (redisModule && typeof redisModule.delCacheByPattern === 'function') {
    await redisModule.delCacheByPattern('plants_');
    await redisModule.delCacheByPattern('farms_');
  }
  if (global.broadcastWS) {
    global.broadcastWS('offline_batch_synced', {
      user_id: payload?.user_id || null,
      synced_logs: payload?.synced_logs || 0,
      synced_mutations: payload?.synced_mutations || 0,
      timestamp: Date.now()
    });
  }
});

module.exports = queueService;
module.exports.DistributedQueueService = DistributedQueueService;
