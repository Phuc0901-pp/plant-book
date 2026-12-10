const fs = require('fs');
const path = require('path');
const { describe, it, expect } = require('../test-framework');
const { anonymizeExpiredDeletedAccounts } = require('../../modules/legal/piiAnonymizer.worker');
const serverExports = require('../../server');
const workerExports = require('../../worker');

const rootDir = path.resolve(__dirname, '../../..');

function createMockPiiPool(initialUsers = []) {
  const users = initialUsers.map((u) => ({ ...u }));
  const pushTokens = users.map((u) => ({ user_id: u.id, token: `tok_${u.id}` }));
  const auditLogs = [{ id: 1, action_type: 'ACCOUNT_DELETION_REQUESTED', table_name: 'users', record_id: '101' }];
  let auditMutationsAttempted = 0;

  const client = {
    async query(sql, params = []) {
      const s = String(sql).replace(/\s+/g, ' ').trim();
      if (s.includes('pg_try_advisory_lock')) return { rows: [{ locked: true }] };
      if (s.includes('pg_advisory_unlock')) return { rows: [{ pg_advisory_unlock: true }] };
      if (s.startsWith('UPDATE users SET full_name')) {
        const cutoffMs = Date.now() - Number(params[0] || 30) * 86400000;
        const updated = [];
        for (const u of users) {
          const reqMs = u.deletion_requested_at ? new Date(u.deletion_requested_at).getTime() : null;
          const isAnon = u.email && u.email.startsWith('deleted_') && u.email.endsWith('@anonymized.local');
          if (u.approved === false && reqMs !== null && reqMs <= cutoffMs && !isAnon) {
            u.full_name = 'Người dùng đã xóa';
            u.email = `deleted_${u.id}@anonymized.local`;
            u.phone = `DEL${u.id}`;
            u.address = null;
            u.avatar_url = null;
            updated.push({ id: u.id });
          }
        }
        return { rows: updated };
      }
      if (s.includes('information_schema.tables')) return { rows: [{ table_name: 'user_push_tokens' }] };
      if (s.startsWith('DELETE FROM user_push_tokens')) {
        const ids = new Set(params[0] || []);
        for (let i = pushTokens.length - 1; i >= 0; i--) {
          if (ids.has(pushTokens[i].user_id)) pushTokens.splice(i, 1);
        }
        return { rows: [] };
      }
      if (s.startsWith('UPDATE audit_logs') || s.startsWith('DELETE FROM audit_logs')) {
        auditMutationsAttempted += 1;
        throw new Error('Audit logs are immutable');
      }
      if (s.startsWith('INSERT INTO audit_logs')) {
        auditLogs.push({ id: auditLogs.length + 1, action_type: 'PII_ANONYMIZED_30D', table_name: 'users', record_id: params[0], user_id: null, notes: params[1] });
        return { rows: [{ id: auditLogs.length }] };
      }
      return { rows: [] };
    },
    release() {}
  };

  return { pool: { connect: async () => client, query: client.query }, users, pushTokens, auditLogs, getAuditMutationsAttempted: () => auditMutationsAttempted };
}

describe('Suite 63: 30-Day PII Anonymizer, Worker Split, WS Isolation & CI/Compose Hardening', () => {
  it('63.1 Skips accounts whose deletion_requested_at is younger than 30 days', async () => {
    const recentDate = new Date(Date.now() - 10 * 86400000).toISOString();
    const mock = createMockPiiPool([{ id: 101, full_name: 'Nguyen Van A', email: '0901112222@farmer.tanbaocorp.vn', phone: '0901112222', address: 'Dong Nai', avatar_url: 'https://cdn.example/a.jpg', approved: false, deletion_requested_at: recentDate }]);
    const res = await anonymizeExpiredDeletedAccounts(mock.pool, { retentionDays: 30 });
    expect(res.skipped).toBe(false);
    expect(res.anonymizedCount).toBe(0);
    expect(mock.users[0].full_name).toBe('Nguyen Van A');
    expect(mock.users[0].email).toBe('0901112222@farmer.tanbaocorp.vn');
    expect(mock.pushTokens.length).toBe(1);
    expect(mock.auditLogs.length).toBe(1);
  });

  it('63.2 Anonymizes expired >30d accounts in-place, preserves immutable audit_logs & is idempotent', async () => {
    const expiredDate = new Date(Date.now() - 31 * 86400000).toISOString();
    const mock = createMockPiiPool([{ id: 202, full_name: 'Tran Thi B', email: '0903334444@farmer.tanbaocorp.vn', phone: '0903334444', address: 'Tien Giang', avatar_url: 'https://cdn.example/b.jpg', approved: false, deletion_requested_at: expiredDate }]);
    const first = await anonymizeExpiredDeletedAccounts(mock.pool, { retentionDays: 30 });
    expect(first.anonymizedCount).toBe(1);
    expect(first.userIds).toEqual([202]);
    expect(mock.users[0].full_name).toBe('Người dùng đã xóa');
    expect(mock.users[0].email).toBe('deleted_202@anonymized.local');
    expect(mock.users[0].phone).toBe('DEL202');
    expect(mock.users[0].address).toBe(null);
    expect(mock.users[0].avatar_url).toBe(null);
    expect(mock.pushTokens.length).toBe(0);
    expect(mock.getAuditMutationsAttempted()).toBe(0);
    expect(mock.auditLogs.length).toBe(2);
    expect(mock.auditLogs[1].action_type).toBe('PII_ANONYMIZED_30D');

    const second = await anonymizeExpiredDeletedAccounts(mock.pool, { retentionDays: 30 });
    expect(second.anonymizedCount).toBe(0);
    expect(mock.auditLogs.length).toBe(2);
  });

  it('63.3 Enforces RUN_MODE=api worker guard in server.js and standalone worker.js without HTTP bind', () => {
    const serverSrc = fs.readFileSync(path.join(rootDir, 'backend/server.js'), 'utf8');
    const workerSrc = fs.readFileSync(path.join(rootDir, 'backend/worker.js'), 'utf8');
    const pkgJson = JSON.parse(fs.readFileSync(path.join(rootDir, 'backend/package.json'), 'utf8'));

    expect(typeof serverExports.RUN_MODE).toBe('string');
    expect(serverSrc.includes("const RUN_MODE = (process.env.RUN_MODE || 'all').toLowerCase();")).toBe(true);
    expect(serverSrc.includes("if (RUN_MODE !== 'api' && process.env.NODE_ENV !== 'test')")).toBe(true);
    expect(serverSrc.includes('startPiiAnonymizerWorker')).toBe(true);
    expect(typeof workerExports.startWorkers).toBe('function');
    expect(typeof workerExports.stopWorkers).toBe('function');
    expect(typeof workerExports.runSessionCleanupTick).toBe('function');
    expect(workerSrc.includes('.listen(')).toBe(false);
    expect(workerSrc.includes('http.createServer')).toBe(false);
    expect(Boolean(pkgJson.scripts['start:api'])).toBe(true);
    expect(pkgJson.scripts['start:worker']).toBe('node worker.js');
    expect(Boolean(pkgJson.scripts['test:load'])).toBe(true);
  });

  it('63.4 Enforces WebSocket tenant isolation across farms_updated, plants_updated & new_notification', () => {
    const { shouldDeliverBroadcast } = serverExports;
    const farmerA = { id: 11, role: 'user', farm_id: 100 };
    const farmerB = { id: 22, role: 'user', farm_id: 200 };

    expect(shouldDeliverBroadcast(farmerA, 'farms_updated', { farm_id: 100 })).toBe(true);
    expect(shouldDeliverBroadcast(farmerB, 'farms_updated', { farm_id: 100 })).toBe(false);
    expect(shouldDeliverBroadcast(farmerA, 'plants_updated', { farmId: 100 })).toBe(true);
    expect(shouldDeliverBroadcast(farmerB, 'plants_updated', { farmId: 100 })).toBe(false);
    expect(shouldDeliverBroadcast(farmerA, 'new_notification', { target_user_id: 11 })).toBe(true);
    expect(shouldDeliverBroadcast(farmerB, 'new_notification', { target_user_id: 11 })).toBe(false);
    expect(shouldDeliverBroadcast(null, 'farms_updated', { farm_id: 100 })).toBe(false);
  });

  it('63.5 Verifies hardened iOS CI workflow, production.vn compose & k6 local-only safety guard', () => {
    const iosWf = fs.readFileSync(path.join(rootDir, '.github/workflows/build-ios.yml'), 'utf8');
    const prodCompose = fs.readFileSync(path.join(rootDir, 'docker-compose.production.vn.yml'), 'utf8');
    const k6Script = fs.readFileSync(path.join(rootDir, 'backend/tests/load/k6-core-and-iot.js'), 'utf8');

    expect(iosWf.includes('concurrency:')).toBe(true);
    expect(iosWf.includes('cancel-in-progress: true')).toBe(true);
    expect(iosWf.includes('mobile_app/**')).toBe(true);
    expect(iosWf.includes('Unsigned IPA (No-Codesign)')).toBe(true);
    expect(iosWf.includes('IOS_CERT_P12_BASE64')).toBe(true);
    expect(prodCompose.includes('postgres:')).toBe(true);
    expect(prodCompose.includes('api:')).toBe(true);
    expect(prodCompose.includes('worker:')).toBe(true);
    expect(prodCompose.includes('RUN_MODE: api')).toBe(true);
    expect(prodCompose.includes('worker.js')).toBe(true);
    expect(prodCompose.includes('pg_data:')).toBe(true);
    expect(k6Script.includes('ALLOW_STAGING_LOAD')).toBe(true);
    expect(k6Script.includes('p(95)<250')).toBe(true);
  });
});
