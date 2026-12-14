const fs = require('fs');
const path = require('path');
const { describe, it, expect } = require('../test-framework');
const { createWsPubSubBridge, MAX_PAYLOAD_BYTES } = require('../../services/wsPubSubBridge');
const { shouldDeliverBroadcast } = require('../../server');

const rootDir = path.resolve(__dirname, '../../..');

function createMockPubSubBus() {
  const subs = new Map();
  const makeClient = () => {
    const handlers = {};
    const c = {
      status: 'ready',
      on(ev, fn) { handlers[ev] = fn; },
      duplicate() { return makeClient(); },
      async subscribe(ch) {
        if (!subs.has(ch)) subs.set(ch, new Set());
        subs.get(ch).add(c);
      },
      async unsubscribe(ch) { if (subs.has(ch)) subs.get(ch).delete(c); },
      async quit() {},
      async publish(ch, msg) {
        const set = subs.get(ch);
        if (!set) return 0;
        for (const sub of set) sub._emit(ch, msg);
        return set.size;
      },
      _emit(ch, msg) { if (handlers.message) handlers.message(ch, msg); }
    };
    return c;
  };
  return makeClient;
}

describe('Suite 65: Redis WS Pub/Sub Bridge, Read-Pool Scale & Encrypted Backup/Ops Readiness', () => {
  it('65.1 Fan-outs events across API nodes and deduplicates same origin_instance_id', async () => {
    const makeClient = createMockPubSubBus();
    const receivedA = [];
    const receivedB = [];
    const bridgeA = createWsPubSubBridge({ instanceId: 'node-a', redisClient: makeClient(), onMessage: (ev, data) => receivedA.push({ ev, data }) });
    const bridgeB = createWsPubSubBridge({ instanceId: 'node-b', redisClient: makeClient(), onMessage: (ev, data) => receivedB.push({ ev, data }) });

    await bridgeA.init({ subscribe: true });
    await bridgeB.init({ subscribe: true });

    const pub = await bridgeA.publish('plants_updated', { farm_id: 42, count: 3 });
    expect(pub.published).toBe(true);
    expect(receivedA.length).toBe(0);
    expect(receivedB.length).toBe(1);
    expect(receivedB[0].ev).toBe('plants_updated');
    expect(receivedB[0].data.farm_id).toBe(42);

    await bridgeA.close();
    await bridgeB.close();
  });

  it('65.2 Blocks >16KB payloads, strips sensitive keys, rejects >60s replay & enforces tenant isolation', async () => {
    const makeClient = createMockPubSubBus();
    const deliveredToClients = [];
    const farmerA = { id: 10, role: 'user', farm_id: 77 };
    const farmerB = { id: 20, role: 'user', farm_id: 88 };

    const bridgeA = createWsPubSubBridge({ instanceId: 'node-a', redisClient: makeClient() });
    const bridgeB = createWsPubSubBridge({
      instanceId: 'node-b',
      redisClient: makeClient(),
      onMessage: (ev, data) => {
        if (shouldDeliverBroadcast(farmerA, ev, data)) deliveredToClients.push({ user: 10, ev, data });
        if (shouldDeliverBroadcast(farmerB, ev, data)) deliveredToClients.push({ user: 20, ev, data });
      }
    });
    await bridgeA.init({ subscribe: true });
    await bridgeB.init({ subscribe: true });

    const oversized = await bridgeA.publish('farms_updated', { farm_id: 77, blob: 'x'.repeat(MAX_PAYLOAD_BYTES + 200) });
    expect(oversized.published).toBe(false);
    expect(oversized.reason).toBe('payload_too_large');

    await bridgeA.publish('farms_updated', { farm_id: 77, password_hash: 'secret_h', token: 'jwt_t', private_key: 'pk', safe: 'ok' });
    expect(deliveredToClients.length).toBe(1);
    expect(deliveredToClients[0].user).toBe(10);
    expect(deliveredToClients[0].data.password_hash).toBeUndefined();
    expect(deliveredToClients[0].data.token).toBeUndefined();
    expect(deliveredToClients[0].data.private_key).toBeUndefined();
    expect(deliveredToClients[0].data.safe).toBe('ok');

    const stale = bridgeB.handleIncoming(bridgeB.channel, {
      channel: bridgeB.channel,
      origin_instance_id: 'node-a',
      event: 'farms_updated',
      data: { farm_id: 77 },
      emitted_at: new Date(Date.now() - 120000).toISOString()
    });
    expect(stale.delivered).toBe(false);
    expect(stale.reason).toBe('stale_or_invalid_timestamp');

    await bridgeA.close();
    await bridgeB.close();
  });

  it('65.3 Falls back smoothly to local_only when Redis is absent or publish throws', async () => {
    const noRedis = createWsPubSubBridge({ instanceId: 'solo-node', redisClient: null });
    const initRes = await noRedis.init({ subscribe: true });
    expect(initRes.mode).toBe('local_only');
    const pubRes = await noRedis.publish('farms_updated', { farm_id: 1 });
    expect(pubRes.published).toBe(false);
    expect(pubRes.reason).toBe('local_only');

    const brokenRedis = createWsPubSubBridge({
      instanceId: 'broken-node',
      redisClient: { status: 'ready', async publish() { throw new Error('ECONNRESET'); } }
    });
    await brokenRedis.init({ subscribe: false });
    const brokenPub = await brokenRedis.publish('farms_updated', { farm_id: 1 });
    expect(brokenPub.published).toBe(false);
    expect(brokenPub.reason).toBe('publish_error');
  });

  it('65.4 Verifies readPool+singleflight, encrypted backup/restore, ops alerts, CI globs, DPIA & k6 coop guard', () => {
    const farmsSvcDir = path.join(rootDir, 'backend/services/farms');
    const farmsSrc = fs.readFileSync(path.join(rootDir, 'backend/routes/farms.js'), 'utf8') + '\n' + fs.readdirSync(farmsSvcDir).filter(f => f.endsWith('.js')).map(f => fs.readFileSync(path.join(farmsSvcDir, f), 'utf8')).join('\n');
    const backupSh = fs.readFileSync(path.join(rootDir, 'backend/scripts/backup-pg-encrypted.sh'), 'utf8');
    const restoreSh = fs.readFileSync(path.join(rootDir, 'backend/scripts/restore-pg-encrypted.sh'), 'utf8');
    const alertYml = fs.readFileSync(path.join(rootDir, 'ops/alert-rules.yml'), 'utf8');
    const composeVn = fs.readFileSync(path.join(rootDir, 'docker-compose.production.vn.yml'), 'utf8');
    const ciYml = fs.readFileSync(path.join(rootDir, '.github/workflows/ci-quality-gate.yml'), 'utf8');
    const dpiaMd = fs.readFileSync(path.join(rootDir, 'docs/DECREE_13_2023_DPIA_TEMPLATE.md'), 'utf8');
    const k6Coop = fs.readFileSync(path.join(rootDir, 'backend/tests/load/k6-multi-user-coop.js'), 'utf8');

    expect(farmsSrc.includes('pool.readPool') && farmsSrc.includes('singleflight.do')).toBe(true);
    expect(backupSh.includes('openssl enc -aes-256-cbc -pbkdf2 -salt') && backupSh.includes('pg_dump')).toBe(true);
    expect(restoreSh.includes('openssl enc -d -aes-256-cbc -pbkdf2') && restoreSh.includes('pg_restore')).toBe(true);
    expect(alertYml.includes('> 400') && alertYml.includes('> 0.01') && alertYml.includes('> 0.8')).toBe(true);
    expect(composeVn.includes('profiles: ["ops"]') && composeVn.includes('prometheus:')).toBe(true);
    expect(ciYml.includes('../frontend/user/js/*/*/*.js') && ciYml.includes('../frontend/admin/js/*/*.js') && ciYml.includes('../frontend/assets/js/*/*.js')).toBe(true);
    expect(dpiaMd.includes('13/2023/NĐ-CP') && dpiaMd.includes('PII_ANONYMIZED_30D')).toBe(true);
    expect(k6Coop.includes('K6_USER_TOKENS_JSON') && k6Coop.includes('ALLOW_STAGING_LOAD')).toBe(true);
  });
});
