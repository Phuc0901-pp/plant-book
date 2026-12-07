const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { describe, it, expect } = require('../test-framework');

const rootDir = path.resolve(__dirname, '../../..');
const backendDir = path.join(rootDir, 'backend');

describe('Suite 51: FCM HTTP v1 Native Push, Notification Retry/DLQ, Restore Drill & DB Partitioning', () => {
  it('51.1 [FCM-HTTP-V1] Signs RS256 JWT, sends strictly to target user_id & deactivates UNREGISTERED tokens', async () => {
    const fcmPushService = require(path.join(backendDir, 'services/fcmPushService.js'));

    const disabledRes = await fcmPushService.sendFcmPushToUser(101, { title: 'Test', message: 'Hi' }, { env: {} });
    expect(disabledRes.skipped).toBe(true);
    expect(disabledRes.reason).toBe('DISABLED_NO_FCM');

    const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
    const privPem = privateKey.export({ type: 'pkcs8', format: 'pem' });
    const jwt = fcmPushService.createSignedJwt('fcm@tanbao.iam.gserviceaccount.com', privPem, 1700000000);
    const parts = jwt.split('.');
    expect(parts.length).toBe(3);

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${parts[0]}.${parts[1]}`);
    verifier.end();
    const sigBuf = Buffer.from(parts[2].replace(/-/g, '+').replace(/_/g, '/'), 'base64');
    expect(verifier.verify(publicKey, sigBuf)).toBe(true);

    const queriedUsers = [];
    const deactivatedIds = [];
    const fcmCalls = [];

    const mockPool = {
      async query(sql, params) {
        const s = String(sql).trim();
        if (s.includes('FROM user_push_tokens')) {
          queriedUsers.push(params[0]);
          if (Number(params[0]) === 55) {
            return {
              rows: [
                { id: 10, token: 'fcm-token-55-valid', platform: 'fcm' },
                { id: 11, token: 'fcm-token-55-stale', platform: 'android' }
              ]
            };
          }
          return { rows: [{ id: 12, token: 'fcm-token-99-other', platform: 'fcm' }] };
        }
        if (s.startsWith('UPDATE user_push_tokens SET is_active = false')) {
          deactivatedIds.push({ id: params[0], userId: params[1] });
          return { rows: [] };
        }
        return { rows: [] };
      }
    };

    const mockFetch = async (url, init) => {
      const body = JSON.parse(init.body);
      fcmCalls.push({ url, token: body.message.token, channel: body.message.android.notification.channel_id, target: body.message.data.target_user_id });
      if (body.message.token.includes('-stale')) {
        return { ok: false, status: 404, async text() { return 'Requested entity was not found: UNREGISTERED'; } };
      }
      return { ok: true, status: 200, async json() { return { name: 'projects/tanbao/messages/1' }; } };
    };

    const res = await fcmPushService.sendFcmPushToUser(
      55,
      { title: 'Cảnh báo sâu bệnh', message: 'Cây #S10', severity: 'danger', event_code: 'PLANT_ALERT' },
      {
        dbPool: mockPool,
        fetchImpl: mockFetch,
        accessToken: 'ya29.mock-access-token',
        env: { FCM_PROJECT_ID: 'tanbao-agtech', FCM_CLIENT_EMAIL: 'fcm@tanbao.iam.gserviceaccount.com', FCM_PRIVATE_KEY: privPem }
      }
    );

    expect(queriedUsers).toEqual([55]);
    expect(res.sent).toBe(1);
    expect(res.failed).toBe(1);
    expect(res.deactivated).toBe(1);
    expect(fcmCalls.every(c => c.target === '55' && c.channel === 'tanbao_critical_alerts')).toBe(true);
    expect(deactivatedIds).toEqual([{ id: 11, userId: 55 }]);
  });

  it('51.2 [NOTIF-DLQ] deliverWithRetry retries transient failures 3 times then routes to Dead-Letter Queue', async () => {
    const dispatcher = require(path.join(backendDir, 'services/notificationDispatcher.js'));
    const { DistributedQueueService } = require(path.join(backendDir, 'services/queueService.js'));
    const q = new DistributedQueueService();
    q.shutdown();

    let attempts = 0;
    const res = await dispatcher.deliverWithRetry(
      'fcm_push',
      77,
      async () => {
        attempts += 1;
        throw new Error('Upstream 503');
      },
      { event_code: 'IOT_SPIKE', severity: 'danger' },
      { maxAttempts: 3, retryDelayMs: 0, queueService: q }
    );

    expect(attempts).toBe(3);
    expect(res.failed).toBe(true);
    expect(res.dlq).toBe(true);
    expect(q.deadLetterQueue.length).toBe(1);
    expect(q.deadLetterQueue[0].topic).toBe('notification.delivery');
    expect(q.deadLetterQueue[0].payload.target_user_id).toBe(77);
    expect(q.deadLetterQueue[0].payload.channel).toBe('fcm_push');
  });

  it('51.3 [DB-PARTITIONING] Migration 026 starts with -- +migrate Up and defines monthly range partitions', () => {
    const sqlPath = path.join(backendDir, 'db/migrations/026_phase5_timeseries_partitioning.sql');
    expect(fs.existsSync(sqlPath)).toBe(true);
    const sql = fs.readFileSync(sqlPath, 'utf8');
    expect(sql.startsWith('-- +migrate Up')).toBe(true);
    expect(sql.includes('PARTITION BY RANGE (recorded_at)')).toBe(true);
    expect(sql.includes('PARTITION BY RANGE (created_at)')).toBe(true);
    expect(sql.includes('iot_telemetry_partitioned_default')).toBe(true);
    expect(sql.includes('audit_logs_partitioned_default')).toBe(true);
    expect(sql.includes('ensure_monthly_partitions')).toBe(true);
  });

  it('51.4 [DRILL-AND-MOBILE] Restore drill scripts and Flutter NotificationService push hook exist cleanly', () => {
    const ps1 = fs.readFileSync(path.join(rootDir, 'scripts/restore-drill.ps1'), 'utf8');
    const sh = fs.readFileSync(path.join(rootDir, 'scripts/restore-drill.sh'), 'utf8');
    const dart = fs.readFileSync(path.join(rootDir, 'mobile_app/lib/services/notification_service.dart'), 'utf8');

    expect(ps1.includes('pg_restore') && ps1.includes('DROP DATABASE') && ps1.includes('RESTORE_DRILL_OK')).toBe(true);
    expect(sh.includes('pg_restore') && sh.includes('DROP DATABASE') && sh.includes('RESTORE_DRILL_OK')).toBe(true);
    expect(dart.includes('registerPushToken(') && dart.includes("platform = 'fcm'")).toBe(true);
  });
});
