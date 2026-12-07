const express = require('express');
const fsp = require('fs').promises;
const auth = require('../middleware/auth');
const pool = require('../config/db');
const storageService = require('../services/storageService');
const { HEADER_NAMES } = require('../constants/security.constants');

const router = express.Router();

async function verifyPrivateMediaOwnership(subPath, user) {
  if (!user) return false;
  if (user.role === 'admin') return true;

  const userMatch = subPath.match(/(?:^|\/)user_(\d+)(?:\/|$)/);
  if (userMatch) {
    const ownerUserId = Number(userMatch[1]);
    return Number(user.id) === ownerUserId || Number(user.parent_user_id) === ownerUserId;
  }

  const farmMatch = subPath.match(/(?:^|\/)farms?[_/](\d+)(?:\/|$)/);
  if (farmMatch) {
    const targetFarmId = Number(farmMatch[1]);
    if (user.farm_id && Number(user.farm_id) === targetFarmId) return true;
    const ownerId = user.parent_user_id || user.id;
    const farmRes = await pool.query(
      'SELECT id FROM farms WHERE id = $1 AND (user_id = $2 OR user_id = $3) LIMIT 1',
      [targetFarmId, user.id, ownerId]
    );
    return !!(farmRes && farmRes.rows && farmRes.rows.length > 0);
  }

  return true;
}

router.get(/^\/private\/(.+)$/, auth, async (req, res) => {
  try {
    const subPath = String(req.params[0] || '').replace(/^\/+/, '');
    const allowed = await verifyPrivateMediaOwnership(subPath, req.user);
    if (!allowed) {
      return res.status(403).json({
        error: 'Bạn không có quyền truy cập tệp media này.',
        code: 'MEDIA_ACCESS_DENIED'
      });
    }

    const normalizedRel = subPath.startsWith('private/') ? subPath : `private/${subPath}`;
    const accelPath = storageService.buildAccelRedirectHeader(normalizedRel);

    if (process.env.ENABLE_ACCEL_REDIRECT === 'true' || req.headers['x-nginx-proxy'] === '1') {
      res.setHeader(HEADER_NAMES.ACCEL_REDIRECT, accelPath);
      res.setHeader('Cache-Control', 'private, no-store');
      return res.status(200).end();
    }

    const targetPath = storageService.resolveSafeLocalTarget(normalizedRel);
    try {
      await fsp.access(targetPath);
    } catch (_) {
      return res.status(404).json({ error: 'Không tìm thấy tệp media.', code: 'MEDIA_NOT_FOUND' });
    }
    res.setHeader('Cache-Control', 'private, no-store');
    return res.sendFile(targetPath);
  } catch (err) {
    if (err && err.code === 'INVALID_STORAGE_PATH') {
      return res.status(400).json({ error: 'Đường dẫn tệp không hợp lệ.', code: 'INVALID_STORAGE_PATH' });
    }
    return res.status(500).json({ error: 'Lỗi truy xuất tệp media.' });
  }
});

module.exports = router;
