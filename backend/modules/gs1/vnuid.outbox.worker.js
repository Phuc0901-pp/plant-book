const crypto = require('crypto');
const outboxRepo = require('./vnuid.outbox.repository');

function isWorkerEnabled(env = process.env) {
  return String(env?.VNUID_SYNC_WORKER_ENABLED || '').toLowerCase() === 'true';
}

function buildDryRunTxHash(row) {
  const digest = crypto
    .createHash('sha256')
    .update(`${row.event_id}|${row.payload_sha256}|dry_run`)
    .digest('hex');
  return `0x${digest}`;
}

async function dispatchToGateway(row, env, fetchImpl) {
  const gatewayUrl = String(env?.VNUID_GATEWAY_URL || '').trim();
  if (!gatewayUrl) {
    return { status: 'dry_run', txHash: buildDryRunTxHash(row) };
  }

  const doFetch = fetchImpl || globalThis.fetch;
  if (typeof doFetch !== 'function') {
    throw new Error('HTTP client unavailable for VNUID gateway');
  }

  const headers = { 'Content-Type': 'application/json' };
  if (env.VNUID_GATEWAY_TOKEN) {
    headers.Authorization = `Bearer ${env.VNUID_GATEWAY_TOKEN}`;
  }

  const resp = await doFetch(gatewayUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      event_id: row.event_id,
      gs1_path: row.gs1_path,
      payload_sha256: row.payload_sha256,
      epcis_payload: row.epcis_payload,
    }),
  });
  if (!resp.ok) {
    throw new Error(`VNUID gateway HTTP ${resp.status}`);
  }
  const data = await resp.json().catch(() => ({}));
  const txHash = data.tx_hash || data.txHash || buildDryRunTxHash(row);
  return { status: 'anchored', txHash: String(txHash) };
}

async function processOutboxOnce({ pool, env = process.env, fetchImpl = null, force = false, limit = 10 }) {
  if (!force && !isWorkerEnabled(env)) {
    return { skipped: true, reason: 'worker_disabled', processed: 0, anchored: 0, failed: 0 };
  }

  const batch = await outboxRepo.claimDueOutboxBatch(pool, limit);
  let anchored = 0;
  let failed = 0;

  for (const row of batch) {
    try {
      const result = await dispatchToGateway(row, env, fetchImpl);
      await outboxRepo.markOutboxAnchored(pool, {
        id: row.id,
        status: result.status,
        txHash: result.txHash,
        gs1Path: row.gs1_path,
      });
      anchored += 1;
    } catch (err) {
      await outboxRepo.markOutboxRetry(pool, {
        id: row.id,
        attempts: row.attempts,
        errorMsg: err.message,
      });
      failed += 1;
    }
  }

  return { skipped: false, processed: batch.length, anchored, failed };
}

function startOutboxWorker({ pool, intervalMs = 30000 } = {}) {
  if (!isWorkerEnabled(process.env) || !pool) return null;
  let running = false;
  const timer = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      await processOutboxOnce({ pool, env: process.env });
    } catch (err) {
      console.warn('[VNUID Outbox Worker] tick error:', err.message);
    } finally {
      running = false;
    }
  }, Math.max(5000, Number(intervalMs) || 30000));
  if (typeof timer.unref === 'function') timer.unref();
  return timer;
}

module.exports = {
  isWorkerEnabled,
  buildDryRunTxHash,
  processOutboxOnce,
  startOutboxWorker,
};
