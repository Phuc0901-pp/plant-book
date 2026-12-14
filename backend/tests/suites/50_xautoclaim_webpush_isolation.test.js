const fs = require('fs');
const path = require('path');
const { describe, it, expect } = require('../test-framework');

const rootDir = path.resolve(__dirname, '../../..');
const backendDir = path.join(rootDir, 'backend');

describe('Suite 50: Redis Stream XAUTOCLAIM, Web Push VAPID & Strict User/Admin Notification Isolation', () => {
  it('50.1 [QUEUE-XAUTOCLAIM] Reclaims stuck Redis PEL entries, executes handler, XACKs & routes exhausted retries to DLQ', async () => {
    const { DistributedQueueService } = require(path.join(backendDir, 'services/queueService.js'));
    const q = new DistributedQueueService();
    q.shutdown();

    const ackedIds = [];
    const dlqAdded = [];
    const processedPayloads = [];

    q.registerWorker('test.reclaim_topic', async (payload) => {
      if (payload.shouldFail) throw new Error('Simulated crash');
      processedPayloads.push(payload.orderId);
    });

    const fakeRedis = {
      status: 'ready',
      async xgroup() { return 'OK'; },
      async xautoclaim() {
        return [
          '0-0',
          [
            ['1700000000001-0', ['payload', JSON.stringify({ orderId: 77 }), 'timestamp', '1700000000001', 'retries', '0', 'maxRetries', '3']],
            ['1700000000002-0', ['payload', JSON.stringify({ shouldFail: true }), 'timestamp', '1700000000002', 'retries', '2', 'maxRetries', '3']]
          ]
        ];
      },
      async xack(_stream, _group, id) {
        ackedIds.push(id);
        return 1;
      },
      async xadd(streamKey, ...args) {
        dlqAdded.push({ streamKey, args });
        return '1700000000003-0';
      }
    };

    const reclaimed = await q.reclaimStuckRedisPending('test.reclaim_topic', { minIdleMs: 60000 }, fakeRedis);
    expect(reclaimed).toBe(2);
    expect(processedPayloads).toEqual([77]);
    expect(ackedIds).toEqual(['1700000000001-0', '1700000000002-0']);
    expect(q.metrics.reclaimed).toBe(2);
    expect(dlqAdded.some(d => d.streamKey.includes('dlq:test.reclaim_topic'))).toBe(true);
  });

  it('50.2 [WEBPUSH-ISOLATION] Sends Web Push strictly to target user_id, deactivates 410 gone tokens & skips safely without VAPID', async () => {
    const webPushService = require(path.join(backendDir, 'services/webPushService.js'));

    const disabledRes = await webPushService.sendWebPushToUser(101, { title: 'Test', message: 'Hi' }, { env: {} });
    expect(disabledRes.skipped).toBe(true);
    expect(disabledRes.reason).toBe('DISABLED_NO_VAPID');

    const queriedUsers = [];
    const deactivatedIds = [];
    const pushedEndpoints = [];

    const mockPool = {
      async query(sql, params) {
        const s = String(sql).trim();
        if (s.includes('FROM user_push_tokens')) {
          queriedUsers.push(params[0]);
          if (Number(params[0]) === 101) {
            return {
              rows: [
                { id: 1, token: JSON.stringify({ endpoint: 'https://push.example/user101-valid', keys: { p256dh: 'k1', auth: 'a1' } }) },
                { id: 2, token: JSON.stringify({ endpoint: 'https://push.example/user101-gone', keys: { p256dh: 'k2', auth: 'a2' } }) }
              ]
            };
          }
          return {
            rows: [
              { id: 3, token: JSON.stringify({ endpoint: 'https://push.example/user202-must-not-receive', keys: { p256dh: 'k3', auth: 'a3' } }) }
            ]
          };
        }
        if (s.startsWith('UPDATE user_push_tokens SET is_active = false')) {
          deactivatedIds.push({ id: params[0], userId: params[1] });
          return { rows: [] };
        }
        return { rows: [] };
      }
    };

    const mockWebPush = {
      setVapidDetails() {},
      async sendNotification(sub, bodyStr) {
        pushedEndpoints.push({ endpoint: sub.endpoint, body: JSON.parse(bodyStr) });
        if (sub.endpoint.includes('-gone')) {
          const err = new Error('Gone');
          err.statusCode = 410;
          throw err;
        }
      }
    };

    const res = await webPushService.sendWebPushToUser(
      101,
      { title: 'Cảnh báo sâu bệnh', message: 'Cây #SR-01', severity: 'danger', event_code: 'PLANT_DISEASE_DETECTED' },
      {
        dbPool: mockPool,
        webPushClient: mockWebPush,
        env: { VAPID_PUBLIC_KEY: 'BTestPublicKey123', VAPID_PRIVATE_KEY: 'TestPrivateKey123', VAPID_SUBJECT: 'mailto:test@tanbaocorp.vn' }
      }
    );

    expect(queriedUsers).toEqual([101]);
    expect(res.sent).toBe(1);
    expect(res.failed).toBe(1);
    expect(res.deactivated).toBe(1);
    expect(pushedEndpoints.length).toBe(2);
    expect(pushedEndpoints.every(p => p.body.target_user_id === 101)).toBe(true);
    expect(pushedEndpoints.some(p => p.endpoint.includes('user202'))).toBe(false);
    expect(deactivatedIds).toEqual([{ id: 2, userId: 101 }]);
  });

  it('50.3 [WS-ISOLATION] Enforces strict user/admin delivery isolation on new_notification & tenant data events', () => {
    const serverSrc = fs.readFileSync(path.join(backendDir, 'server.js'), 'utf8');
    expect(serverSrc).toContain('isTenantScopedDataEvent');

    const { shouldDeliverBroadcast } = require(path.join(backendDir, 'server.js'));
    const user101 = { id: 101, role: 'user', farm_id: 10 };
    const user202 = { id: 202, role: 'user', farm_id: 20 };
    const admin1 = { id: 1, role: 'admin', farm_id: null };

    // Personal alert for user 101 MUST only go to user 101 (never user 202 or unrelated admin 1)
    expect(shouldDeliverBroadcast(user101, 'new_notification', { target_user_id: 101 })).toBe(true);
    expect(shouldDeliverBroadcast(user202, 'new_notification', { target_user_id: 101 })).toBe(false);
    expect(shouldDeliverBroadcast(admin1, 'new_notification', { target_user_id: 101 })).toBe(false);
    expect(shouldDeliverBroadcast(null, 'new_notification', { target_user_id: 101 })).toBe(false);

    // Unscoped plants_updated without farmId/userId MUST NOT leak to farmers
    expect(shouldDeliverBroadcast(user101, 'plants_updated', {})).toBe(false);
    expect(shouldDeliverBroadcast(admin1, 'plants_updated', {})).toBe(true);

    // Scoped farm event goes ONLY to matching farm user or admin
    expect(shouldDeliverBroadcast(user101, 'plants_updated', { farm_id: 10 })).toBe(true);
    expect(shouldDeliverBroadcast(user202, 'plants_updated', { farm_id: 10 })).toBe(false);
    expect(shouldDeliverBroadcast(admin1, 'plants_updated', { farm_id: 10 })).toBe(true);
  });

  it('50.4 [AUTH-PB-TOKEN] Syncs pb_token key across sub.html, sub-gateway.js & api.js and wires VAPID UI helper', () => {
    const subHtml = fs.readFileSync(path.join(rootDir, 'frontend/public/sub.html'), 'utf8');
    const subModDir = path.join(rootDir, 'frontend/public/js/modules/sub-gateway');
    const subGateway = fs.readFileSync(path.join(rootDir, 'frontend/public/js/sub-gateway.js'), 'utf8') + '\n' + fs.readdirSync(subModDir).filter(f => f.endsWith('.js')).map(f => fs.readFileSync(path.join(subModDir, f), 'utf8')).join('\n');
    const apiJs = fs.readFileSync(path.join(rootDir, 'frontend/user/js/core/api.js'), 'utf8');
    const userNotifJs = fs.readFileSync(path.join(rootDir, 'frontend/user/js/modules/notifications.js'), 'utf8');
    const notifRoutes = fs.readFileSync(path.join(backendDir, 'routes/notifications.js'), 'utf8');

    expect(subHtml).toContain("localStorage.setItem('pb_token'");
    expect(subGateway).toContain("localStorage.setItem('pb_token'");
    expect(subGateway).toContain("localStorage.removeItem('pb_token')");
    expect(apiJs).toContain("localStorage.removeItem('token')");
    expect(userNotifJs).toContain('ensureWebPushSubscribed');
    expect(notifRoutes).toContain("'/vapid-public-key'");
  });
});
