// @ts-check
const crypto = require('crypto');

const tokenCache = new Map();
const TOKEN_TTL_MS = 50 * 60 * 1000;

function base64UrlEncode(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input), 'utf8');
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function getFcmConfig(env = process.env) {
  const source = env || {};
  let projectId = String(source.FCM_PROJECT_ID || '').trim();
  let clientEmail = String(source.FCM_CLIENT_EMAIL || '').trim();
  let privateKey = String(source.FCM_PRIVATE_KEY || '').trim();

  if ((!projectId || !clientEmail || !privateKey) && source.FCM_SERVICE_ACCOUNT_JSON) {
    try {
      const parsed = typeof source.FCM_SERVICE_ACCOUNT_JSON === 'string'
        ? JSON.parse(source.FCM_SERVICE_ACCOUNT_JSON)
        : source.FCM_SERVICE_ACCOUNT_JSON;
      if (parsed && typeof parsed === 'object') {
        projectId = projectId || String(parsed.project_id || '').trim();
        clientEmail = clientEmail || String(parsed.client_email || '').trim();
        privateKey = privateKey || String(parsed.private_key || '').trim();
      }
    } catch (_) {}
  }

  return {
    projectId,
    clientEmail,
    privateKey: privateKey ? privateKey.replace(/\\n/g, '\n') : ''
  };
}

function isFcmConfigured(env = process.env) {
  const { projectId, clientEmail, privateKey } = getFcmConfig(env);
  return Boolean(projectId && clientEmail && privateKey);
}

function createSignedJwt(clientEmail, privateKey, nowSec = Math.floor(Date.now() / 1000)) {
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = base64UrlEncode(JSON.stringify({
    iss: clientEmail,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token',
    iat: nowSec,
    exp: nowSec + 3600
  }));
  const signingInput = `${header}.${payload}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  signer.end();
  const signature = base64UrlEncode(signer.sign(privateKey));
  return `${signingInput}.${signature}`;
}

async function getAccessToken(cfg, fetchImpl = fetch) {
  const cacheKey = `${cfg.projectId}|${cfg.clientEmail}`;
  const cached = tokenCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.token;
  }

  const assertion = createSignedJwt(cfg.clientEmail, cfg.privateKey);
  const res = await fetchImpl('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion
    }).toString()
  });

  if (!res || !res.ok) {
    const errText = res && typeof res.text === 'function' ? await res.text().catch(() => '') : '';
    throw new Error(`FCM OAuth token exchange failed (${res ? res.status : 'NO_RESPONSE'}): ${errText}`);
  }

  const data = await res.json();
  if (!data || !data.access_token) {
    throw new Error('FCM OAuth response missing access_token');
  }

  tokenCache.set(cacheKey, {
    token: data.access_token,
    expiresAt: Date.now() + TOKEN_TTL_MS
  });
  return data.access_token;
}

async function sendFcmPushToUser(userId, payload = {}, opts = {}) {
  const targetUserId = Number(userId);
  if (!Number.isFinite(targetUserId) || targetUserId <= 0) {
    return { sent: 0, failed: 0, skipped: true, reason: 'INVALID_USER_ID' };
  }

  const env = opts.env || process.env;
  const cfg = getFcmConfig(env);
  if (!opts.accessToken && !isFcmConfigured(env)) {
    return { sent: 0, failed: 0, skipped: true, reason: 'DISABLED_NO_FCM' };
  }
  if (opts.accessToken && !cfg.projectId) {
    return { sent: 0, failed: 0, skipped: true, reason: 'DISABLED_NO_PROJECT_ID' };
  }

  const pool = opts.dbPool || require('../config/db');
  if (!pool || typeof pool.query !== 'function') {
    return { sent: 0, failed: 0, skipped: true, reason: 'NO_DB_POOL' };
  }

  const tokenRes = await pool.query(
    `SELECT id, token, platform
     FROM user_push_tokens
     WHERE user_id = $1 AND platform IN ('fcm', 'android', 'ios', 'mobile') AND is_active = true`,
    [targetUserId]
  );
  const rows = (tokenRes && Array.isArray(tokenRes.rows)) ? tokenRes.rows : [];
  if (rows.length === 0) {
    return { sent: 0, failed: 0, skipped: true, reason: 'NO_MOBILE_TOKENS' };
  }

  const fetchImpl = opts.fetchImpl || fetch;
  const accessToken = opts.accessToken || await getAccessToken(cfg, fetchImpl);
  const severity = String(payload.severity || 'info').toLowerCase();
  const channelId = severity === 'danger' ? 'tbsg_critical_alerts' : 'tbsg_general_updates';
  const dedupKey = payload.dedup_key ? String(payload.dedup_key).slice(0, 64) : '';
  const soundProfile = String(payload.sound_profile || (severity === 'danger' ? 'siren' : (severity === 'warning' ? 'alert_double' : 'chime')));
  const endpoint = `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/messages:send`;

  let sent = 0;
  let failed = 0;
  let deactivated = 0;

  for (const row of rows) {
    const deviceToken = String(row.token || '').trim();
    if (!deviceToken) {
      failed++;
      continue;
    }

    const body = {
      message: {
        token: deviceToken,
        notification: {
          title: String(payload.title || 'Tân Bảo AgTech — Thông báo').slice(0, 200),
          body: String(payload.message || '').slice(0, 500)
        },
        data: {
          severity,
          sound_profile: soundProfile,
          event_code: String(payload.event_code || 'SYSTEM_EVENT'),
          url: String(payload.url || '/user/'),
          target_user_id: String(targetUserId),
          notification_id: payload.notification_id ? String(payload.notification_id) : '',
          farm_id: payload.farm_id ? String(payload.farm_id) : '',
          rule_id: payload.rule_id ? String(payload.rule_id) : '',
          dedup_key: dedupKey,
          event_time: String(payload.event_time || new Date().toISOString())
        },
        android: {
          priority: severity === 'danger' ? 'HIGH' : 'NORMAL',
          ...(dedupKey ? { collapse_key: dedupKey } : {}),
          notification: {
            channel_id: channelId
          }
        },
        apns: {
          headers: dedupKey ? { 'apns-collapse-id': dedupKey } : {},
          payload: {
            aps: {
              sound: soundProfile === 'silent' ? undefined : 'default',
              'interruption-level': severity === 'danger' ? 'time-sensitive' : 'active'
            }
          }
        }
      }
    };

    try {
      const resp = await fetchImpl(endpoint, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(body)
      });

      if (resp && resp.ok) {
        sent++;
      } else {
        failed++;
        const status = Number(resp ? resp.status : 0);
        const errText = resp && typeof resp.text === 'function' ? await resp.text().catch(() => '') : '';
        if (status === 404 || errText.includes('UNREGISTERED') || errText.includes('INVALID_ARGUMENT')) {
          await pool.query(
            'UPDATE user_push_tokens SET is_active = false, updated_at = NOW() WHERE id = $1 AND user_id = $2',
            [row.id, targetUserId]
          ).catch(() => {});
          deactivated++;
        }
      }
    } catch (_) {
      failed++;
    }
  }

  return { sent, failed, deactivated, target_user_id: targetUserId };
}

module.exports = {
  getFcmConfig,
  isFcmConfigured,
  createSignedJwt,
  getAccessToken,
  sendFcmPushToUser
};
