// @ts-check
const webpush = require('web-push');

let vapidConfigured = false;
let lastVapidSig = '';

function getVapidConfig(env = process.env) {
  const publicKey = String((env && env.VAPID_PUBLIC_KEY) || '').trim();
  const privateKey = String((env && env.VAPID_PRIVATE_KEY) || '').trim();
  const subject = String((env && env.VAPID_SUBJECT) || 'mailto:phphuc0539@gmail.com').trim();
  return { publicKey, privateKey, subject };
}

function getVapidPublicKey(env = process.env) {
  return getVapidConfig(env).publicKey;
}

function isWebPushConfigured(env = process.env) {
  const { publicKey, privateKey } = getVapidConfig(env);
  return Boolean(publicKey && privateKey);
}

function ensureVapidReady(client = webpush, env = process.env) {
  const { publicKey, privateKey, subject } = getVapidConfig(env);
  if (!publicKey || !privateKey) return false;
  const sig = `${subject}|${publicKey}|${privateKey}`;
  if (client === webpush && vapidConfigured && lastVapidSig === sig) {
    return true;
  }
  if (typeof client.setVapidDetails === 'function') {
    client.setVapidDetails(subject, publicKey, privateKey);
  }
  if (client === webpush) {
    vapidConfigured = true;
    lastVapidSig = sig;
  }
  return true;
}

async function sendWebPushToUser(userId, payload = {}, opts = {}) {
  const targetUserId = Number(userId);
  if (!Number.isFinite(targetUserId) || targetUserId <= 0) {
    return { sent: 0, failed: 0, skipped: true, reason: 'INVALID_USER_ID' };
  }

  const env = opts.env || process.env;
  const pushClient = opts.webPushClient || webpush;
  if (!ensureVapidReady(pushClient, env)) {
    return { sent: 0, failed: 0, skipped: true, reason: 'DISABLED_NO_VAPID' };
  }

  const pool = opts.dbPool || require('../config/db');
  if (!pool || typeof pool.query !== 'function') {
    return { sent: 0, failed: 0, skipped: true, reason: 'NO_DB_POOL' };
  }

  const tokenRes = await pool.query(
    `SELECT id, token
     FROM user_push_tokens
     WHERE user_id = $1 AND platform = 'web_push' AND is_active = true`,
    [targetUserId]
  );
  const rows = (tokenRes && Array.isArray(tokenRes.rows)) ? tokenRes.rows : [];
  if (rows.length === 0) {
    return { sent: 0, failed: 0, skipped: true, reason: 'NO_SUBSCRIPTIONS' };
  }

  const notificationBody = JSON.stringify({
    title: String(payload.title || 'Tân Bảo AgTech — Thông báo').slice(0, 200),
    message: String(payload.message || '').slice(0, 500),
    severity: String(payload.severity || 'info'),
    event_code: String(payload.event_code || 'SYSTEM_EVENT'),
    url: String(payload.url || '/user/'),
    target_user_id: targetUserId
  });

  let sent = 0;
  let failed = 0;
  let deactivated = 0;

  for (const row of rows) {
    let sub = null;
    try {
      sub = typeof row.token === 'string' ? JSON.parse(row.token) : row.token;
    } catch (_) {
      sub = null;
    }
    if (!sub || !sub.endpoint || !sub.keys) {
      failed++;
      continue;
    }

    try {
      await pushClient.sendNotification(sub, notificationBody, { TTL: 3600 });
      sent++;
    } catch (err) {
      failed++;
      const status = Number(err && (err.statusCode || err.status));
      if (status === 404 || status === 410) {
        await pool.query(
          'UPDATE user_push_tokens SET is_active = false, updated_at = NOW() WHERE id = $1 AND user_id = $2',
          [row.id, targetUserId]
        ).catch(() => {});
        deactivated++;
      }
    }
  }

  return { sent, failed, deactivated, target_user_id: targetUserId };
}

module.exports = {
  getVapidPublicKey,
  isWebPushConfigured,
  sendWebPushToUser
};
