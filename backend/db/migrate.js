const fs = require('fs');
const path = require('path');
const pool = require('../config/db');
const initDB = require('./init');

async function ensureMigrationTable(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id SERIAL PRIMARY KEY,
      version VARCHAR(255) UNIQUE NOT NULL,
      executed_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);
}

async function detectPgCapabilities(client) {
  const res = await client.query(`
    SELECT
      EXISTS(SELECT 1 FROM pg_roles WHERE rolname = 'service_role') AS has_supabase_roles,
      EXISTS(SELECT 1 FROM information_schema.schemata WHERE schema_name = 'vault') AS has_vault,
      EXISTS(SELECT 1 FROM pg_available_extensions WHERE name = 'postgis') AS has_postgis,
      EXISTS(SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = '_sync_tombstones') AS has_sync_tombstones
  `);
  return res.rows[0] || {};
}

function adaptMigrationSqlForEnv(file, sql, caps) {
  if (!caps.has_supabase_roles && file === '009_enterprise_iso_hardening.sql') {
    return `
      ALTER TABLE public.supplies ADD COLUMN IF NOT EXISTS currency_code char(3) NOT NULL DEFAULT 'VND';
      ALTER TABLE public.supply_usages ADD COLUMN IF NOT EXISTS currency_code char(3) NOT NULL DEFAULT 'VND';
      ALTER TABLE public.fixed_assets ADD COLUMN IF NOT EXISTS currency_code char(3) NOT NULL DEFAULT 'VND';
    `;
  }

  if ((!caps.has_vault || !caps.has_supabase_roles) && file === '010_phase2_optimization_and_vault.sql') {
    return sql
      .replace(/REVOKE ALL ON FUNCTION[\s\S]*?TO service_role;/gi, '')
      .replace(/DO \$v\$[\s\S]*?END \$v\$;/gi, '')
      .replace(/CREATE OR REPLACE FUNCTION public\.get_nfc_hmac_secret[\s\S]*?TO service_role;/gi, '')
      .replace(/ALTER POLICY[\s\S]*?TO anon;/gi, '');
  }

  if (!caps.has_postgis && file === '011_iso_19115_gps_gis_hardening.sql') {
    return sql
      .replace(/CREATE EXTENSION IF NOT EXISTS postgis;/gi, '')
      .replace(/CREATE INDEX IF NOT EXISTS idx_plants_postgis_gist[\s\S]*?longitude IS NOT NULL;/gi, '');
  }

  if ((!caps.has_sync_tombstones || !caps.has_supabase_roles) && file === '012_enterprise_cleanup_and_security.sql') {
    let adapted = sql;
    if (!caps.has_sync_tombstones) {
      adapted = adapted
        .replace(/CREATE INDEX IF NOT EXISTS idx_sync_tombstones_deleted_at[\s\S]*?\(deleted_at\);/gi, '')
        .replace(/DROP FUNCTION IF EXISTS public\.cleanup_old_sync_tombstones[\s\S]*?\$\$;/gi, '');
    }
    if (!caps.has_supabase_roles) {
      adapted = adapted.replace(/DO \$\$[\s\S]*?REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public\.spatial_ref_sys[\s\S]*?END \$\$;/gi, '');
    }
    return adapted.trim() || 'SELECT 1;';
  }

  return sql;
}

async function getExecutedMigrations(client) {
  const res = await client.query('SELECT version FROM schema_migrations ORDER BY id ASC');
  return new Set(res.rows.map(r => r.version));
}

function getMigrationFiles() {
  const dir = path.join(__dirname, 'migrations');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter(f => f.endsWith('.sql'))
    .sort();
}

function parseSqlMigration(content) {
  const upMatch = content.match(/-- \+migrate Up([\s\S]*?)(?:-- \+migrate Down|$)/i);
  return upMatch ? upMatch[1].trim() : content;
}

async function migrateUp() {
  await initDB();
  const client = await pool.connect();
  try {
    await ensureMigrationTable(client);
    const caps = await detectPgCapabilities(client);
    const executed = await getExecutedMigrations(client);
    const files = getMigrationFiles();

    console.log(`\n📦 [DB MIGRATION] Found ${files.length} migration files. Env capabilities:`, caps);
    let appliedCount = 0;

    for (const file of files) {
      if (executed.has(file)) {
        console.log(`  ⏩ [SKIPPED] ${file} (Already executed)`);
        continue;
      }

      console.log(`  🚀 [EXECUTING] ${file}...`);
      const filePath = path.join(__dirname, 'migrations', file);
      const content = fs.readFileSync(filePath, 'utf8');
      const rawSql = parseSqlMigration(content);
      const sql = adaptMigrationSqlForEnv(file, rawSql, caps);

      await client.query('BEGIN');
      try {
        if (sql && sql.trim()) {
          await client.query(sql);
        }
        await client.query('INSERT INTO schema_migrations (version) VALUES ($1)', [file]);
        await client.query('COMMIT');
        console.log(`  ✅ [SUCCESS] ${file}`);
        appliedCount++;
      } catch (err) {
        await client.query('ROLLBACK');
        console.error(`  ❌ [FAILED] ${file}:`, err.message);
        throw err;
      }
    }

    console.log(`\n🎉 [DB MIGRATION] Finished. ${appliedCount} migrations applied successfully.\n`);
  } finally {
    client.release();
  }
}

async function migrateStatus() {
  const client = await pool.connect();
  try {
    await ensureMigrationTable(client);
    const executed = await getExecutedMigrations(client);
    const files = getMigrationFiles();

    console.log(`\n📋 [DB MIGRATION STATUS]`);
    console.log(`─────────────────────────────────────────────────────────────────`);
    for (const file of files) {
      const isApplied = executed.has(file);
      console.log(`  ${isApplied ? '✅ [APPLIED]' : '⏳ [PENDING]'}  ${file}`);
    }
    console.log(`─────────────────────────────────────────────────────────────────\n`);
  } finally {
    client.release();
  }
}

async function main() {
  const cmd = process.argv[2] || 'up';
  try {
    if (cmd === 'status') {
      await migrateStatus();
    } else if (cmd === 'up') {
      await migrateUp();
    } else {
      console.log(`Unknown command "${cmd}". Supported commands: up, status`);
    }
  } catch (err) {
    console.error('❌ Migration error:', err.message);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

if (require.main === module) {
  main();
}

module.exports = { migrateUp, migrateStatus };
