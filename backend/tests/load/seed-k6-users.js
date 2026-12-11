require('dotenv').config();
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const pool = require('../../config/db');

async function seedK6Users(count = Number(process.env.K6_USER_COUNT || 15)) {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error('JWT_SECRET (>= 16 chars) is required to mint local k6 JWTs.');
  }
  const dbUrl = String(process.env.DATABASE_URL || '');
  if (/render\.com|supabase\.co/i.test(dbUrl) && process.env.ALLOW_REMOTE_SEED !== '1') {
    throw new Error('Refusing to seed load-test accounts against non-local DATABASE_URL.');
  }
  const total = Math.min(20, Math.max(10, parseInt(count, 10) || 15));
  const passHash = await bcrypt.hash('K6CoopLoadTest@2026', 6);
  const tokens = [];
  const farmIds = [];

  for (let i = 1; i <= total; i++) {
    const phone = `0988000${String(i).padStart(3, '0')}`;
    const email = `k6_coop_${i}@loadtest.local`;
    let userRes = await pool.query(
      'SELECT id, email, role, sub_role, COALESCE(token_version, 1) AS token_version, farm_id FROM users WHERE email = $1 LIMIT 1',
      [email]
    );
    let user = userRes.rows[0];
    if (!user) {
      const ins = await pool.query(
        `INSERT INTO users (email, password_hash, full_name, role, sub_role, phone, approved, account_tier, consent_accepted_at, consent_version)
         VALUES ($1, $2, $3, 'user', 'farm_owner', $4, true, 'normal', NOW(), '2026-12-v1')
         RETURNING id, email, role, sub_role, COALESCE(token_version, 1) AS token_version, farm_id`,
        [email, passHash, `K6 Coop Farmer ${i}`, phone]
      );
      user = ins.rows[0];
    }
    let farmRes = await pool.query(
      'SELECT id FROM farms WHERE user_id = $1 AND (is_deleted IS NOT TRUE) ORDER BY id ASC LIMIT 1',
      [user.id]
    );
    let farmId = farmRes.rows[0] ? farmRes.rows[0].id : null;
    if (!farmId) {
      const fIns = await pool.query(
        `INSERT INTO farms (name, user_id, created_by, puc_code, area, latitude, longitude)
         VALUES ($1, $2, $2, $3, 5000, 10.94, 107.24)
         RETURNING id`,
        [`Vườn K6 Coop ${i}`, user.id, `K6-PUC-${String(i).padStart(3, '0')}`]
      );
      farmId = fIns.rows[0].id;
    }
    if (Number(user.farm_id) !== Number(farmId)) {
      await pool.query('UPDATE users SET farm_id = $1 WHERE id = $2', [farmId, user.id]);
    }
    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role || 'user', sub_role: user.sub_role || 'farm_owner', farm_id: farmId, tv: Number(user.token_version || 1) },
      secret,
      { expiresIn: '2h' }
    );
    tokens.push(token);
    farmIds.push(farmId);
  }
  return { tokens, farmIds };
}

if (require.main === module) {
  seedK6Users()
    .then((res) => {
      console.log(JSON.stringify({ count: res.tokens.length, farmIds: res.farmIds, tokens: res.tokens }));
      return pool.end();
    })
    .catch(async (err) => {
      console.error('Seed K6 users failed:', err.message);
      await pool.end().catch(() => {});
      process.exit(1);
    });
}

module.exports = { seedK6Users };
