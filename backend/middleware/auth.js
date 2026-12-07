const jwt = require('jsonwebtoken');
const pool = require('../config/db');
const { LruCache } = require('../utils/lruCache');
const { extractAuthCredential, getCachedUserSnapshot } = require('../services/authSession.service');
require('dotenv').config();

const ACTIVE_PING_TTL_MS = 60000;
const MAX_ACTIVE_PING_ENTRIES = 10000;
const activePingLru = new LruCache({
  maxEntries: MAX_ACTIVE_PING_ENTRIES,
  defaultTtlMs: ACTIVE_PING_TTL_MS
});

function shouldPingUserActive(userId) {
  if (activePingLru.has(userId)) {
    return false;
  }
  activePingLru.set(userId, true, ACTIVE_PING_TTL_MS);
  return true;
}

async function fetchUserAuthRow(userId) {
  const userRes = await pool.query(
    `SELECT id, email, role, sub_role, parent_user_id, full_name, farm_id,
            view_plants_scope, view_history_from_date, allow_shared_history, allow_view_supplies, allow_view_finance,
            COALESCE(token_version, 1) as token_version
     FROM users WHERE id=$1`,
    [userId]
  );
  if (!userRes || !userRes.rows || userRes.rows.length === 0) {
    return null;
  }
  const u = userRes.rows[0];
  return {
    id: u.id,
    email: u.email,
    role: u.role,
    sub_role: u.sub_role,
    parent_user_id: u.parent_user_id || null,
    full_name: u.full_name,
    farm_id: u.farm_id,
    view_plants_scope: u.view_plants_scope || 'all',
    view_history_from_date: u.view_history_from_date instanceof Date
      ? u.view_history_from_date.toISOString().split('T')[0]
      : (u.view_history_from_date || null),
    allow_shared_history: u.allow_shared_history !== false,
    allow_view_supplies: u.allow_view_supplies !== false,
    allow_view_finance: u.allow_view_finance,
    token_version: Number(u.token_version || 1)
  };
}

async function authMiddleware(req, res, next) {
  const credential = extractAuthCredential(req);
  if (!credential || !credential.token) {
    return res.status(401).json({ error: 'Chưa xác thực. Vui lòng đăng nhập.' });
  }
  if (credential.source === 'cookie' && !credential.csrfValid) {
    return res.status(403).json({
      error: 'Thiếu hoặc sai mã bảo vệ CSRF cho phiên quản trị.',
      code: 'CSRF_TOKEN_INVALID'
    });
  }

  try {
    const decoded = jwt.verify(credential.token, process.env.JWT_SECRET);
    const { user: u } = await getCachedUserSnapshot(decoded.id, fetchUserAuthRow);
    if (!u) {
      return res.status(401).json({ error: 'Tài khoản không còn tồn tại.' });
    }

    const currentTv = Number(u.token_version || 1);
    if ((decoded.tv !== undefined && Number(decoded.tv) !== currentTv) || (decoded.tv === undefined && currentTv > 1)) {
      return res.status(401).json({
        error: 'Phiên đăng nhập đã bị thu hồi hoặc hết hiệu lực. Vui lòng đăng nhập lại.',
        code: 'TOKEN_REVOKED'
      });
    }

    const effectiveSubRole = u.sub_role || 'farm_owner';
    const isRestrictedFinanceRole = ['care_worker', 'auditor_readonly'].includes(effectiveSubRole);
    req.user = {
      id: u.id,
      email: u.email,
      role: u.role,
      sub_role: effectiveSubRole,
      parent_user_id: u.parent_user_id || null,
      name: u.full_name,
      full_name: u.full_name,
      farm_id: u.farm_id,
      token_version: currentTv,
      view_plants_scope: u.view_plants_scope || 'all',
      view_history_from_date: u.view_history_from_date || null,
      allow_shared_history: u.allow_shared_history !== false,
      allow_view_supplies: u.allow_view_supplies !== false,
      allow_view_finance: isRestrictedFinanceRole ? (u.allow_view_finance === true) : (u.allow_view_finance !== false)
    };

    if (shouldPingUserActive(u.id)) {
      pool.query(
        'UPDATE users SET last_active_at = NOW(), is_online = true WHERE id = $1',
        [u.id]
      ).catch(err => console.error('Error updating active status:', err));
    }

    next();
  } catch (err) {
    return res.status(401).json({ error: 'Token không hợp lệ hoặc đã hết hạn.' });
  }
}

module.exports = authMiddleware;
