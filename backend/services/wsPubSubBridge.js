const crypto = require('crypto');
const redisConfig = require('../config/redis');

const DEFAULT_CHANNEL = process.env.WS_PUBSUB_CHANNEL || 'pb:ws:events';
const MAX_PAYLOAD_BYTES = 16 * 1024;
const MAX_AGE_MS = 60 * 1000;
const SENSITIVE_KEYS = new Set(['password', 'password_hash', 'token', 'access_token', 'refresh_token', 'private_key', 'secret', 'totp_secret_enc', 'mfa_backup_codes_hash']);

function sanitizeWsData(value, seen = new WeakSet(), depth = 0) {
  if (value === null || value === undefined || typeof value !== 'object') return value;
  if (depth > 8 || seen.has(value)) return undefined;
  seen.add(value);
  if (Array.isArray(value)) return value.map((item) => sanitizeWsData(item, seen, depth + 1)).filter((v) => v !== undefined);
  const out = {};
  for (const [k, v] of Object.entries(value)) {
    const lower = String(k).toLowerCase();
    if (lower === '__proto__' || lower === 'constructor' || lower === 'prototype' || SENSITIVE_KEYS.has(lower)) continue;
    const cleanVal = sanitizeWsData(v, seen, depth + 1);
    if (cleanVal !== undefined) out[k] = cleanVal;
  }
  return out;
}

function createWsPubSubBridge({ channel, instanceId, redisClient, onMessage } = {}) {
  const activeChannel = String(channel || DEFAULT_CHANNEL);
  const originId = String(instanceId || `${process.pid}-${crypto.randomBytes(6).toString('hex')}`);
  const customClient = redisClient || null;
  let pubClient = customClient || (typeof redisConfig.getRedisClient === 'function' ? redisConfig.getRedisClient() : null);
  let subClient = null;
  let active = false;

  const handleIncoming = (msgChannel, rawPayload) => {
    if (msgChannel && msgChannel !== activeChannel) return { delivered: false, reason: 'channel_mismatch' };
    let parsed;
    try { parsed = typeof rawPayload === 'string' ? JSON.parse(rawPayload) : rawPayload; } catch (_) { return { delivered: false, reason: 'invalid_json' }; }
    if (!parsed || typeof parsed !== 'object' || !parsed.event) return { delivered: false, reason: 'invalid_envelope' };
    if (parsed.origin_instance_id === originId) return { delivered: false, reason: 'same_origin' };
    const emittedMs = Date.parse(parsed.emitted_at);
    if (!Number.isFinite(emittedMs) || Math.abs(Date.now() - emittedMs) > MAX_AGE_MS) return { delivered: false, reason: 'stale_or_invalid_timestamp' };
    const cleanData = sanitizeWsData(parsed.data || {});
    if (Buffer.byteLength(JSON.stringify(cleanData || {}), 'utf8') > MAX_PAYLOAD_BYTES) return { delivered: false, reason: 'payload_too_large' };
    if (typeof onMessage === 'function') onMessage(String(parsed.event), cleanData, parsed);
    return { delivered: true };
  };

  async function init({ subscribe = true } = {}) {
    if (!pubClient && !customClient && typeof redisConfig.getRedisClient === 'function') pubClient = redisConfig.getRedisClient();
    if (!pubClient) { active = false; return { connected: false, mode: 'local_only' }; }
    if (subscribe && typeof pubClient.subscribe === 'function') {
      try {
        subClient = typeof pubClient.duplicate === 'function' ? pubClient.duplicate() : pubClient;
        if (typeof subClient.on === 'function') {
          subClient.on('error', () => {});
          subClient.on('message', (ch, msg) => { handleIncoming(ch, msg); });
        }
        await subClient.subscribe(activeChannel);
        active = true;
      } catch (_) {
        active = false;
        return { connected: false, mode: 'local_only' };
      }
    } else {
      active = true;
    }
    return { connected: active, mode: active ? 'pubsub' : 'local_only', channel: activeChannel };
  }

  async function publish(event, data = {}) {
    if (!event) return { published: false, reason: 'missing_event' };
    const cleanData = sanitizeWsData(data || {});
    if (Buffer.byteLength(JSON.stringify(cleanData || {}), 'utf8') > MAX_PAYLOAD_BYTES) return { published: false, reason: 'payload_too_large' };
    const canPublish = Boolean(pubClient && typeof pubClient.publish === 'function' && (customClient || (typeof redisConfig.isRedisConnected === 'function' && redisConfig.isRedisConnected()) || pubClient.status === 'ready'));
    if (!canPublish) return { published: false, reason: 'local_only' };
    const envelope = {
      channel: activeChannel,
      origin_instance_id: originId,
      event: String(event),
      target_user_id: cleanData && (cleanData.target_user_id ?? cleanData.targetUserId ?? null),
      farm_id: cleanData && (cleanData.farm_id ?? cleanData.farmId ?? null),
      data: cleanData,
      emitted_at: new Date().toISOString()
    };
    try {
      await pubClient.publish(activeChannel, JSON.stringify(envelope));
      return { published: true, channel: activeChannel, origin_instance_id: originId };
    } catch (_) {
      return { published: false, reason: 'publish_error' };
    }
  }

  async function close() {
    active = false;
    if (subClient && typeof subClient.unsubscribe === 'function') await subClient.unsubscribe(activeChannel).catch(() => {});
    if (subClient && subClient !== pubClient && typeof subClient.quit === 'function') await subClient.quit().catch(() => {});
    subClient = null;
  }

  return { init, publish, close, handleIncoming, instanceId: originId, channel: activeChannel };
}

let defaultBridge = null;
async function initWsPubSubBridge(opts = {}) {
  if (defaultBridge) await defaultBridge.close().catch(() => {});
  defaultBridge = createWsPubSubBridge(opts);
  return defaultBridge.init({ subscribe: opts.subscribe !== false });
}
async function publishWsEvent(event, data = {}) {
  if (!defaultBridge) return { published: false, reason: 'not_initialized' };
  return defaultBridge.publish(event, data);
}
async function closeWsPubSubBridge() {
  if (!defaultBridge) return;
  await defaultBridge.close().catch(() => {});
  defaultBridge = null;
}

module.exports = { DEFAULT_CHANNEL, MAX_PAYLOAD_BYTES, MAX_AGE_MS, sanitizeWsData, createWsPubSubBridge, initWsPubSubBridge, publishWsEvent, closeWsPubSubBridge };
