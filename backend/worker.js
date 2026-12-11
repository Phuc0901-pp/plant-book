require('dotenv').config();
const pool = require('./config/db');
const initDB = require('./db/init');
const iotPullService = require('./services/iotPullService');
const { startOutboxWorker } = require('./modules/gs1/vnuid.outbox.worker');
const { startPiiAnonymizerWorker, stopPiiAnonymizerWorker } = require('./modules/legal/piiAnonymizer.worker');
const { initWsPubSubBridge, publishWsEvent, closeWsPubSubBridge } = require('./services/wsPubSubBridge');

let sessionTimer = null;
let outboxTimer = null;
let shuttingDown = false;

async function runSessionCleanupTick(dbPool = pool) {
  const res = await dbPool.query(`
    UPDATE users SET is_online = false
    WHERE is_online = true AND last_active_at < NOW() - INTERVAL '30 minutes'
    RETURNING id, email
  `);
  for (const u of (res && res.rows) || []) {
    await dbPool.query(
      `INSERT INTO user_activities (user_id, activity_type, description)
       VALUES ($1, 'Đăng xuất', 'Hệ thống tự động đăng xuất do không hoạt động (quá 30 phút)')`,
      [u.id]
    ).catch(() => {});
  }
  return res && res.rows ? res.rows.length : 0;
}

async function startWorkers() {
  await initDB();
  if (process.env.AUTO_MIGRATE !== 'false' && process.env.NODE_ENV !== 'test') {
    const { migrateUp } = require('./db/migrate');
    await migrateUp();
  }
  iotPullService.startPullScheduler();
  sessionTimer = setInterval(() => {
    runSessionCleanupTick(pool).catch((err) => console.error('[Worker Session Cleanup Error]:', err.message));
  }, 30 * 60 * 1000);
  if (typeof sessionTimer.unref === 'function') sessionTimer.unref();
  outboxTimer = startOutboxWorker({ pool, intervalMs: 30000 });
  startPiiAnonymizerWorker({ pool, intervalMs: 24 * 60 * 60 * 1000 });
  await initWsPubSubBridge({ subscribe: false }).catch(() => {});
  global.broadcastWS = (event, data) => {
    publishWsEvent(event, data).catch(() => {});
  };
  console.log('[Worker] Background workers started (IoT Pull, Session, VNUID Outbox, PII Anonymizer)');
}

async function stopWorkers(signal = 'SIGTERM') {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[Worker] Shutting down on ${signal}...`);
  if (sessionTimer) { clearInterval(sessionTimer); sessionTimer = null; }
  if (outboxTimer) { clearInterval(outboxTimer); outboxTimer = null; }
  stopPiiAnonymizerWorker();
  if (typeof iotPullService.stopPullScheduler === 'function') iotPullService.stopPullScheduler();
  try {
    const qs = require('./services/queueService');
    if (qs && typeof qs.shutdown === 'function') qs.shutdown();
  } catch (_) {}
  try { await closeWsPubSubBridge(); } catch (_) {}
  try {
    const rm = require('./config/redis');
    if (rm && rm.redisClient && typeof rm.redisClient.quit === 'function') await rm.redisClient.quit().catch(() => {});
  } catch (_) {}
  try { if (pool && typeof pool.end === 'function') await pool.end(); } catch (_) {}
  if (require.main === module) process.exit(0);
}

if (require.main === module) {
  process.on('SIGTERM', () => { stopWorkers('SIGTERM'); });
  process.on('SIGINT', () => { stopWorkers('SIGINT'); });
  startWorkers().catch((err) => { console.error('[Worker] Fatal startup error:', err.message); process.exit(1); });
}

module.exports = { startWorkers, stopWorkers, runSessionCleanupTick };
