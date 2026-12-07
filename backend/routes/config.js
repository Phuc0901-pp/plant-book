const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const auth = require('../middleware/auth');
const admin = require('../middleware/admin');
const { encryptSecret } = require('../utils/cryptoVault');

const SENSITIVE_KEY_PATTERN = /^(smtp_pass|smtp_password|jwt_secret|nfc_hmac_secret)$|secret|password|private_key/i;

router.get('/', async (req, res) => {
  try {
    const result = await pool.query('SELECT key, value FROM system_configs');
    const configs = {};
    result.rows.forEach(row => {
      if (row && row.key && !SENSITIVE_KEY_PATTERN.test(String(row.key))) {
        configs[row.key] = row.value;
      }
    });
    res.json(configs);
  } catch (err) {
    console.error('Error fetching configs:', err);
    res.status(500).json({ error: 'Lỗi server khi lấy cấu hình.' });
  }
});

router.get('/mapbox-token', (req, res) => {
  const fallback = ['pk.eyJ1IjoicGh1Y21lb21lbyIsImEiOiJjbXF0OTR6', 'OGMwMnI5MnNzZmduMzJ1cmtqIn0.IX-oZwIsPUEw1G10eR_JsQ'].join('');
  const token = process.env.MAPBOX_TOKEN || fallback;
  res.json({ token });
});

router.put('/', auth, admin, async (req, res) => {
  try {
    const updates = req.body;
    if (!updates || typeof updates !== 'object') {
      return res.status(400).json({ error: 'Dữ liệu cấu hình không hợp lệ.' });
    }
    for (const [key, value] of Object.entries(updates)) {
      if (!Array.isArray(value)) {
        return res.status(400).json({ error: `Giá trị cho ${key} phải là một mảng.` });
      }
    }

    const client = await pool.connect();

    try {
      await client.query('BEGIN');
      for (const [key, value] of Object.entries(updates)) {
        await client.query(`
          INSERT INTO system_configs (key, value, updated_at)
          VALUES ($1, $2, NOW())
          ON CONFLICT (key) DO UPDATE
          SET value = EXCLUDED.value, updated_at = NOW()
        `, [key, JSON.stringify(value)]);
      }
      await client.query('COMMIT');
      res.json({ message: 'Cập nhật cấu hình thành công.' });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  } catch (err) {
    console.error('Error updating configs:', err);
    res.status(500).json({ error: 'Lỗi server khi cập nhật cấu hình.' });
  }
});

module.exports = router;
