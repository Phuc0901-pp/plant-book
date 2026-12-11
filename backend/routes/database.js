const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const auth = require('../middleware/auth');
const admin = require('../middleware/admin');
const { delCacheByPattern } = require('../config/redis');
const { resolveSslConfig, isPrivateHost, extractHost, maskConnectionString } = require('../config/dbSsl');

const ALLOWED_TABLES = [
  'users', 'farms', 'plants', 'nfc_tags_inventory', 'nfc_inventory', 'farm_iot_sensors', 'farm_iot_modules',
  'supplies', 'supply_usages', 'plant_logs', 'fixed_assets', 'costs', 'saved_reports',
  'user_notifications', 'data_audit_logs', 'devices', 'plant_schemas', 'crop_schemas', 'user_activities'
];

const FORBIDDEN_MUTATION_COLUMNS = new Set(['id', 'password_hash', 'token_version', 'record_hash', 'prev_log_hash', 'is_locked', 'auth_config_enc']);

function sanitizeTableName(name) {
  if (!ALLOWED_TABLES.includes(name)) {
    throw new Error(`Bảng ${name} không nằm trong danh sách CSDL hợp lệ.`);
  }
  return name;
}

async function validateTableColumns(tableName, rawKeys) {
  const safeIdentifierRe = /^[a-z_][a-z0-9_]{0,62}$/;
  for (const k of rawKeys) {
    if (!safeIdentifierRe.test(String(k)) || FORBIDDEN_MUTATION_COLUMNS.has(String(k))) {
      const err = new Error(`Tên cột không hợp lệ hoặc bị cấm thay đổi trực tiếp: ${k}`);
      err.status = 400;
      err.code = 'INVALID_COLUMN_NAME';
      throw err;
    }
  }
  const colRes = await pool.query(
    `SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1`,
    [tableName]
  );
  if (colRes && Array.isArray(colRes.rows) && colRes.rows.length > 0) {
    const allowedSet = new Set(colRes.rows.map(r => r.column_name));
    for (const k of rawKeys) {
      if (!allowedSet.has(k)) {
        const err = new Error(`Cột "${k}" không tồn tại trong bảng "${tableName}".`);
        err.status = 400;
        err.code = 'INVALID_COLUMN_NAME';
        throw err;
      }
    }
  }
  return rawKeys;
}

router.get('/infrastructure', auth, admin, async (req, res) => {
  try {
    const rawUrl = process.env.DATABASE_URL || process.env.DATABASE_WRITE_URL || '';
    const host = extractHost(rawUrl);
    const isNas = isPrivateHost(host);
    const ssl = Boolean(resolveSslConfig(rawUrl));

    let pgVersion = 'Unknown';
    let dbSize = 0;
    let postgisVersion = null;

    try {
      const verRes = await pool.query('SELECT version()');
      pgVersion = verRes.rows[0]?.version?.split(' on ')[0] || verRes.rows[0]?.version || 'PostgreSQL';
    } catch (_) {}

    try {
      const sizeRes = await pool.query('SELECT pg_database_size(current_database())::bigint AS size, pg_size_pretty(pg_database_size(current_database())) AS pretty');
      dbSize = sizeRes.rows[0]?.pretty || '0 MB';
    } catch (_) {}

    try {
      const gisRes = await pool.query('SELECT PostGIS_Version() AS ver');
      postgisVersion = gisRes.rows[0]?.ver || null;
    } catch (_) {}

    res.json({
      success: true,
      deployment: {
        mode: isNas ? 'Máy chủ NAS Công ty (Local / On-Premise)' : 'Cloud Database (Supabase / Render)',
        is_nas: isNas,
        host_masked: host ? (host.length > 8 ? host.substring(0, 4) + '***' + host.substring(host.length - 4) : '***') : 'Local Socket',
        connection_masked: maskConnectionString(rawUrl),
        ssl_enabled: ssl,
        pg_version: pgVersion,
        postgis_enabled: Boolean(postgisVersion),
        postgis_version: postgisVersion,
        database_size: dbSize,
        storage_driver: process.env.STORAGE_DRIVER || 'supabase',
        nas_docker_package_ready: true,
        timestamp: new Date().toISOString()
      }
    });
  } catch (err) {
    res.status(500).json({ error: 'Lỗi kiểm tra hạ tầng CSDL: ' + err.message });
  }
});

router.get('/check', auth, admin, async (req, res) => {
  try {
    const tablesRes = await pool.query(`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
      ORDER BY table_name ASC
    `);

    const tables = [];

    for (const tRow of tablesRes.rows) {
      const tableName = tRow.table_name;
      if (!ALLOWED_TABLES.includes(tableName)) continue;

      const colsRes = await pool.query(`
        SELECT
          column_name,
          data_type,
          is_nullable,
          column_default
        FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = $1
        ORDER BY ordinal_position ASC
      `, [tableName]);

      let rowCount = 0;
      try {
        const countRes = await pool.query(`SELECT COUNT(*)::int as count FROM "${tableName}"`);
        rowCount = countRes.rows[0].count;
      } catch (_) {}

      tables.push({
        table_name: tableName,
        row_count: rowCount,
        column_count: colsRes.rows.length,
        columns: colsRes.rows.map(c => ({
          column_name: c.column_name,
          data_type: c.data_type,
          is_nullable: c.is_nullable === 'YES',
          column_default: c.column_default
        }))
      });
    }

    res.json({
      success: true,
      timestamp: new Date().toISOString(),
      inspected_by: {
        id: req.user.id,
        public_id: req.user.public_id || `adm-${req.user.id}`,
        name: req.user.full_name || req.user.email,
        role: req.user.role
      },
      database_type: 'PostgreSQL',
      total_tables: tables.length,
      tables
    });
  } catch (err) {
    console.error('Error inspecting database schema:', err);
    res.status(500).json({ error: 'Lỗi server khi kiểm tra CSDL: ' + err.message });
  }
});

router.get('/tables/:tableName/records', auth, admin, async (req, res) => {
  try {
    const tableName = sanitizeTableName(req.params.tableName);
    const limit = parseInt(req.query.limit) || 50;
    const page = parseInt(req.query.page) || 1;
    const offset = (page - 1) * limit;

    const countRes = await pool.query(`SELECT COUNT(*)::int as count FROM "${tableName}"`);
    const totalRecords = countRes.rows[0].count;

    const recordsRes = await pool.query(
      `SELECT * FROM "${tableName}" ORDER BY id DESC LIMIT $1 OFFSET $2`,
      [limit, offset]
    );

    const safeRecords = tableName === 'users'
      ? recordsRes.rows.map(r => {
          const { password_hash, ...rest } = r;
          return rest;
        })
      : recordsRes.rows;

    res.json({
      success: true,
      table_name: tableName,
      total_records: totalRecords,
      page,
      limit,
      records: safeRecords
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/tables/:tableName/records', auth, admin, async (req, res) => {
  try {
    const tableName = sanitizeTableName(req.params.tableName);
    const data = req.body;

    if (!data || Object.keys(data).length === 0) {
      return res.status(400).json({ error: 'Dữ liệu thêm mới không được rỗng.' });
    }

    const keys = await validateTableColumns(tableName, Object.keys(data));
    const values = keys.map(k => (typeof data[k] === 'object' && data[k] !== null) ? JSON.stringify(data[k]) : data[k]);
    const placeholders = keys.map((_, i) => `$${i + 1}`).join(', ');

    const queryStr = `
      INSERT INTO "${tableName}" (${keys.map(k => `"${k}"`).join(', ')})
      VALUES (${placeholders})
      RETURNING *
    `;

    const result = await pool.query(queryStr, values);
    await delCacheByPattern(`${tableName}_`);
    await delCacheByPattern('farms_');

    res.status(201).json({
      success: true,
      message: `Đã thêm 1 bản ghi mới vào bảng "${tableName}" thành công!`,
      record: result.rows[0]
    });
  } catch (err) {
    if (err.code === 'INVALID_COLUMN_NAME') {
      return res.status(400).json({ error: err.message, code: 'INVALID_COLUMN_NAME' });
    }
    res.status(500).json({ error: 'Lỗi khi thêm bản ghi: ' + err.message });
  }
});

router.put('/tables/:tableName/records/:id', auth, admin, async (req, res) => {
  try {
    const tableName = sanitizeTableName(req.params.tableName);
    const recordId = parseInt(req.params.id);
    const data = req.body;

    if (!data || Object.keys(data).length === 0) {
      return res.status(400).json({ error: 'Dữ liệu cập nhật không được rỗng.' });
    }

    const rawKeys = Object.keys(data).filter(k => k !== 'id');
    const keys = await validateTableColumns(tableName, rawKeys);
    if (keys.length === 0) {
      return res.status(400).json({ error: 'Không có trường hợp lệ để cập nhật.', code: 'INVALID_COLUMN_NAME' });
    }
    const setClause = keys.map((k, i) => `"${k}" = $${i + 1}`).join(', ');
    const values = keys.map(k => (typeof data[k] === 'object' && data[k] !== null) ? JSON.stringify(data[k]) : data[k]);
    values.push(recordId);

    const queryStr = `
      UPDATE "${tableName}"
      SET ${setClause}, updated_at = NOW()
      WHERE id = $${values.length}
      RETURNING *
    `;

    const result = await pool.query(queryStr, values);
    await delCacheByPattern(`${tableName}_`);
    await delCacheByPattern('farms_');

    res.json({
      success: true,
      message: `Đã cập nhật bản ghi #${recordId} trong bảng "${tableName}" thành công!`,
      record: result.rows[0]
    });
  } catch (err) {
    if (err.code === 'INVALID_COLUMN_NAME') {
      return res.status(400).json({ error: err.message, code: 'INVALID_COLUMN_NAME' });
    }
    res.status(500).json({ error: 'Lỗi khi cập nhật bản ghi: ' + err.message });
  }
});

router.delete('/tables/:tableName/records/:id', auth, admin, async (req, res) => {
  try {
    const tableName = sanitizeTableName(req.params.tableName);
    const recordId = parseInt(req.params.id);

    const result = await pool.query(`DELETE FROM "${tableName}" WHERE id = $1 RETURNING *`, [recordId]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: `Không tìm thấy bản ghi #${recordId} trong bảng ${tableName}.` });
    }

    await delCacheByPattern(`${tableName}_`);
    await delCacheByPattern('farms_');

    res.json({
      success: true,
      message: `Đã xóa bản ghi #${recordId} khỏi bảng "${tableName}" thành công!`,
      deleted_record: result.rows[0]
    });
  } catch (err) {
    res.status(500).json({ error: 'Lỗi khi xóa bản ghi: ' + err.message });
  }
});

module.exports = router;
