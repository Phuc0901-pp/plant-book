const fs = require('fs');
const path = require('path');
const { describe, test, assert } = require('../test-framework');

const rootDir = path.resolve(__dirname, '../../..');

describe('Suite 35: NAS PostgreSQL 16 Parity, Covering Indexes, Timeouts & Advisory Xact Lock', () => {
  test('35.1 database_init_nas.sql & migration 020 provide native PG16 parity without Supabase dependencies or hardcoded secrets', () => {
    const initNasSql = fs.readFileSync(path.join(rootDir, 'database_init_nas.sql'), 'utf8');
    assert.ok(initNasSql.includes('CREATE EXTENSION IF NOT EXISTS "pgcrypto"'));

    const mig020 = fs.readFileSync(
      path.join(rootDir, 'backend/db/migrations/020_nas_iso_parity_and_perf.sql'),
      'utf8'
    );
    assert.ok(mig020.includes('CREATE EXTENSION IF NOT EXISTS pgcrypto;'));
    assert.ok(mig020.includes('trg_audit_logs_immutable'));
    assert.ok(mig020.includes('trg_data_audit_logs_immutable'));
    assert.ok(mig020.includes('trg_nfc_security_audit_logs_immutable'));
    assert.ok(mig020.includes('trg_nfc_anti_replay'));
    assert.ok(mig020.includes('trg_plant_logs_hash_chain'));
    assert.ok(mig020.includes('chk_plants_wgs84_lat'));
    assert.ok(mig020.includes('chk_supplies_non_negative'));
    assert.ok(mig020.includes('idx_plants_farm_active_cursor'));
    assert.ok(mig020.includes('idx_plant_logs_phi_timeline'));
    assert.ok(mig020.includes('idx_plants_public_slug_active'));
    assert.ok(mig020.includes('idx_users_phone_bidx'));
    assert.ok(mig020.includes('idx_users_email_bidx'));

    assert.strictEqual(mig020.includes('service_role'), false);
    assert.strictEqual(mig020.includes('auth.jwt()'), false);
    assert.strictEqual(mig020.includes('plantbook-ntags-iso-secret-v1'), false);
  });

  test('35.2 db.js enforces query/idle-tx timeouts and executes pg_advisory_xact_lock with clean commit and rollback', async () => {
    const db = require('../../config/db');
    assert.strictEqual(db.poolConfig.statement_timeout >= 1000, true);
    assert.strictEqual(db.poolConfig.idle_in_transaction_session_timeout >= 1000, true);
    assert.strictEqual(db.poolConfig.application_name, 'plantbook_nas_api');

    const executed = [];
    let released = false;
    const origConnect = db.connect;
    db.connect = async () => ({
      async query(sql, params) {
        executed.push({ sql, params });
        return { rows: [] };
      },
      release() {
        released = true;
      }
    });

    try {
      const res = await db.withAdvisoryXactLock('farm:42', async (client) => {
        await client.query('INSERT INTO plant_logs VALUES ($1)', [1]);
        return 'ok';
      });
      assert.strictEqual(res, 'ok');
      assert.strictEqual(released, true);
      assert.strictEqual(executed[0].sql, 'BEGIN');
      assert.ok(executed[1].sql.includes('pg_advisory_xact_lock(hashtextextended($1, 0))'));
      assert.strictEqual(executed[1].params[0], 'farm:42');
      assert.strictEqual(executed[3].sql, 'COMMIT');

      executed.length = 0;
      released = false;
      await assert.rejects(
        () => db.withAdvisoryXactLock('farm:42', async () => {
          throw new Error('FORCED_TX_ERROR');
        }),
        /FORCED_TX_ERROR/
      );
      assert.strictEqual(released, true);
      assert.strictEqual(executed[executed.length - 1].sql, 'ROLLBACK');
    } finally {
      db.connect = origConnect;
    }
  });
});
