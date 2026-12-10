let anonymizerTimer = null;

async function anonymizeExpiredDeletedAccounts(pool, { retentionDays = 30 } = {}) {
  if (!pool || typeof pool.query !== 'function') {
    return { skipped: true, reason: 'missing_pool', anonymizedCount: 0, userIds: [] };
  }
  const days = Math.max(1, parseInt(retentionDays, 10) || 30);
  const hasConnect = typeof pool.connect === 'function';
  const client = hasConnect ? await pool.connect() : pool;
  let lockAcquired = false;

  try {
    const lockRes = await client.query(
      "SELECT pg_try_advisory_lock(hashtextextended('pii_anonymizer_worker', 0)) AS locked"
    );
    lockAcquired = Boolean(lockRes && lockRes.rows && lockRes.rows[0] && lockRes.rows[0].locked);
    if (!lockAcquired) {
      return { skipped: true, reason: 'lock_busy', anonymizedCount: 0, userIds: [] };
    }

    const updateRes = await client.query(
      `UPDATE users
       SET full_name = 'Người dùng đã xóa',
           email = 'deleted_' || id || '@anonymized.local',
           phone = 'DEL' || id,
           address = NULL,
           avatar_url = NULL,
           updated_at = NOW()
       WHERE approved = false
         AND deletion_requested_at IS NOT NULL
         AND deletion_requested_at <= NOW() - ($1::int * INTERVAL '1 day')
         AND (email IS NULL OR email NOT LIKE 'deleted_%@anonymized.local')
       RETURNING id`,
      [days]
    );

    const rows = (updateRes && updateRes.rows) || [];
    const userIds = rows.map((r) => Number(r.id)).filter((id) => Number.isFinite(id));

    if (userIds.length > 0) {
      const candidateTables = [
        'user_push_tokens',
        'user_push_subscriptions',
        'fcm_tokens',
        'push_tokens',
        'user_sessions'
      ];
      const tblRes = await client.query(
        `SELECT table_name FROM information_schema.tables
         WHERE table_schema = 'public' AND table_name = ANY($1::text[])`,
        [candidateTables]
      ).catch(() => ({ rows: [] }));
      for (const t of (tblRes && tblRes.rows) || []) {
        await client.query(`DELETE FROM ${t.table_name} WHERE user_id = ANY($1::int[])`, [userIds]).catch(() => {});
      }
      for (const uid of userIds) {
        await client.query(
          `INSERT INTO audit_logs (action_type, table_name, record_id, user_id, notes, created_at)
           VALUES ('PII_ANONYMIZED_30D', 'users', $1, NULL, $2, NOW())`,
          [String(uid), `retention_days=${days}`]
        ).catch(() => {});
      }
    }

    return { skipped: false, anonymizedCount: userIds.length, userIds };
  } finally {
    if (lockAcquired) {
      await client.query(
        "SELECT pg_advisory_unlock(hashtextextended('pii_anonymizer_worker', 0))"
      ).catch(() => {});
    }
    if (hasConnect && typeof client.release === 'function') {
      client.release();
    }
  }
}

function startPiiAnonymizerWorker({ pool, intervalMs = 24 * 60 * 60 * 1000, retentionDays = 30 } = {}) {
  if (!pool || process.env.NODE_ENV === 'test' || anonymizerTimer) {
    return null;
  }
  let running = false;
  const runTick = async () => {
    if (running) return;
    running = true;
    try {
      await anonymizeExpiredDeletedAccounts(pool, { retentionDays });
    } catch (err) {
      console.warn('[PII Anonymizer Worker] tick error:', err.message);
    } finally {
      running = false;
    }
  };
  const safeInterval = Math.max(60000, Number(intervalMs) || 24 * 60 * 60 * 1000);
  anonymizerTimer = setInterval(runTick, safeInterval);
  if (typeof anonymizerTimer.unref === 'function') {
    anonymizerTimer.unref();
  }
  const initialTimer = setTimeout(runTick, 5000);
  if (typeof initialTimer.unref === 'function') {
    initialTimer.unref();
  }
  return anonymizerTimer;
}

function stopPiiAnonymizerWorker() {
  if (anonymizerTimer) {
    clearInterval(anonymizerTimer);
    anonymizerTimer = null;
  }
}

module.exports = {
  anonymizeExpiredDeletedAccounts,
  startPiiAnonymizerWorker,
  stopPiiAnonymizerWorker
};
