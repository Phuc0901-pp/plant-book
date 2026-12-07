const crypto = require('crypto');
const path = require('path');
const { describe, it, expect } = require('../test-framework');

describe('Suite 61: Alert Deduplication/Cooldown & FCM-WebSocket-Mobile Parity', () => {
  it('61.1 Cooldown deduplicates 5 consecutive telemetry alerts into 1 DB row & 1 Push/FCM while WS emits silent_update=true', async () => {
    const backendDir = path.resolve(__dirname, '../..');
    const dbPath = path.join(backendDir, 'config/db.js');
    const dispPath = path.join(backendDir, 'services/notificationDispatcher.js');
    const webPushPath = path.join(backendDir, 'services/webPushService.js');
    const fcmPath = path.join(backendDir, 'services/fcmPushService.js');

    const origDb = require.cache[dbPath];
    const origDisp = require.cache[dispPath];
    const origWebPush = require.cache[webPushPath];
    const origFcm = require.cache[fcmPath];
    const origBroadcast = global.broadcastWS;

    const dbRows = [];
    const wsEvents = [];
    let webPushCount = 0;
    let fcmPushCount = 0;

    try {
      const mockPool = {
        async query(sql, params = []) {
          const s = String(sql).replace(/\s+/g, ' ').trim();
          if (s.includes('FROM user_notification_preferences')) return { rows: [] };
          if (s.includes('FROM user_notifications WHERE user_id = $1 AND is_read = false')) {
            const hit = dbRows.find((r) => r.user_id === params[0] && r.metadata && r.metadata.batch_key === params[1]);
            return { rows: hit ? [hit] : [] };
          }
          if (s.startsWith('UPDATE user_notifications SET message = $1')) {
            const hit = dbRows.find((r) => r.id === params[3]);
            if (hit) {
              hit.message = params[0];
              hit.metadata = JSON.parse(params[1]);
              hit.sound_profile = params[2];
            }
            return { rows: hit ? [hit] : [] };
          }
          if (s.startsWith('INSERT INTO user_notifications')) {
            const row = {
              id: dbRows.length + 1,
              user_id: params[0],
              farm_id: params[1],
              title: params[2],
              message: params[3],
              type: params[4],
              event_code: params[5],
              severity: params[6],
              sound_profile: params[7],
              metadata: JSON.parse(params[11] || '{}'),
              is_read: false,
              created_at: new Date().toISOString()
            };
            dbRows.push(row);
            return { rows: [row] };
          }
          return { rows: [] };
        }
      };

      global.broadcastWS = (event, data) => wsEvents.push({ event, data });
      require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: mockPool };
      require.cache[webPushPath] = { id: webPushPath, filename: webPushPath, loaded: true, exports: { sendWebPushToUser: async () => { webPushCount++; return { sent: 1 }; } } };
      require.cache[fcmPath] = { id: fcmPath, filename: fcmPath, loaded: true, exports: { sendFcmPushToUser: async () => { fcmPushCount++; return { sent: 1 }; } } };
      delete require.cache[dispPath];
      const dispatcher = require(dispPath);

      for (let i = 0; i < 5; i++) {
        await dispatcher.notifyUser(42, {
          dbPool: mockPool,
          farmId: 7,
          eventCode: 'IOT_THRESHOLD_EXCEEDED',
          severity: 'warning',
          title: 'Độ ẩm đất thấp',
          message: `Độ ẩm = ${30 - i}%`,
          batchKey: 'iot_rule:12:farm:7',
          cooldownSec: 3600,
          batchMessage: (c) => `Độ ẩm thấp (đã gộp ${c} lần đo liên tiếp)`,
          sendEmail: false
        });
      }

      expect(dbRows.length).toBe(1);
      expect(dbRows[0].metadata.batch_count).toBe(5);
      expect(webPushCount).toBe(1);
      expect(fcmPushCount).toBe(1);
      expect(wsEvents.length).toBe(5);
      expect(wsEvents[0].data.silent_update).toBe(false);
      expect(wsEvents[4].data.silent_update).toBe(true);
      expect(wsEvents[4].data.sound_profile).toBe('silent');
    } finally {
      global.broadcastWS = origBroadcast;
      if (origDb) require.cache[dbPath] = origDb; else delete require.cache[dbPath];
      if (origDisp) require.cache[dispPath] = origDisp; else delete require.cache[dispPath];
      if (origWebPush) require.cache[webPushPath] = origWebPush; else delete require.cache[webPushPath];
      if (origFcm) require.cache[fcmPath] = origFcm; else delete require.cache[fcmPath];
    }
  });

  it('61.2 FCM payload emits Flutter-aligned tbsg_* channels, dedup_key, collapse_key, and APNs metadata', async () => {
    const fcmPushService = require('../../services/fcmPushService');
    const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
    const privPem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
    const captured = [];

    const mockPool = {
      async query(sql) {
        if (String(sql).includes('FROM user_push_tokens')) {
          return { rows: [{ id: 1, token: 'fcm-tok-abc', platform: 'android' }] };
        }
        return { rows: [] };
      }
    };

    const res = await fcmPushService.sendFcmPushToUser(
      99,
      {
        title: 'Khẩn cấp pH đất',
        message: 'pH = 3.2',
        severity: 'danger',
        event_code: 'IOT_THRESHOLD_EXCEEDED',
        notification_id: 501,
        farm_id: 7,
        rule_id: 12,
        dedup_key: 'iot_rule:12:farm:7'
      },
      {
        dbPool: mockPool,
        accessToken: 'mock-tok',
        fetchImpl: async (_url, init) => {
          captured.push(JSON.parse(init.body));
          return { ok: true, status: 200, async json() { return { name: 'ok' }; } };
        },
        env: { FCM_PROJECT_ID: 'tanbao-agtech', FCM_CLIENT_EMAIL: 'fcm@tanbao.iam.gserviceaccount.com', FCM_PRIVATE_KEY: privPem }
      }
    );

    expect(res.sent).toBe(1);
    const msg = captured[0].message;
    expect(msg.android.notification.channel_id).toBe('tbsg_critical_alerts');
    expect(msg.android.collapse_key).toBe('iot_rule:12:farm:7');
    expect(msg.data.notification_id).toBe('501');
    expect(msg.data.sound_profile).toBe('siren');
    expect(msg.data.dedup_key).toBe('iot_rule:12:farm:7');
    expect(msg.apns.headers['apns-collapse-id']).toBe('iot_rule:12:farm:7');
    expect(msg.apns.payload.aps['interruption-level']).toBe('time-sensitive');
  });
});
