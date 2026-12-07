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
      UPDATE public.plants
      SET latitude = NULL, longitude = NULL
      WHERE (latitude IS NOT NULL AND (latitude < -90 OR latitude > 90))
         OR (longitude IS NOT NULL AND (longitude < -180 OR longitude > 180));

      ALTER TABLE public.plants DROP CONSTRAINT IF EXISTS chk_plants_wgs84_lat;
      ALTER TABLE public.plants ADD CONSTRAINT chk_plants_wgs84_lat CHECK (latitude IS NULL OR (latitude >= -90 AND latitude <= 90));
      ALTER TABLE public.plants DROP CONSTRAINT IF EXISTS chk_plants_wgs84_lng;
      ALTER TABLE public.plants ADD CONSTRAINT chk_plants_wgs84_lng CHECK (longitude IS NULL OR (longitude >= -180 AND longitude <= 180));
      ALTER TABLE public.farms DROP CONSTRAINT IF EXISTS chk_farms_wgs84_lat;
      ALTER TABLE public.farms ADD CONSTRAINT chk_farms_wgs84_lat CHECK (latitude IS NULL OR (latitude >= -90 AND latitude <= 90));
      ALTER TABLE public.farms DROP CONSTRAINT IF EXISTS chk_farms_wgs84_lng;
      ALTER TABLE public.farms ADD CONSTRAINT chk_farms_wgs84_lng CHECK (longitude IS NULL OR (longitude >= -180 AND longitude <= 180));

      ALTER TABLE public.supplies ADD COLUMN IF NOT EXISTS currency_code char(3) NOT NULL DEFAULT 'VND';
      ALTER TABLE public.supply_usages ADD COLUMN IF NOT EXISTS currency_code char(3) NOT NULL DEFAULT 'VND';
      ALTER TABLE public.fixed_assets ADD COLUMN IF NOT EXISTS currency_code char(3) NOT NULL DEFAULT 'VND';

      ALTER TABLE public.supplies DROP CONSTRAINT IF EXISTS chk_supplies_currency_iso4217;
      ALTER TABLE public.supplies ADD CONSTRAINT chk_supplies_currency_iso4217 CHECK (currency_code ~ '^[A-Z]{3}$');
      ALTER TABLE public.supply_usages DROP CONSTRAINT IF EXISTS chk_supply_usages_currency_iso4217;
      ALTER TABLE public.supply_usages ADD CONSTRAINT chk_supply_usages_currency_iso4217 CHECK (currency_code ~ '^[A-Z]{3}$');
      ALTER TABLE public.fixed_assets DROP CONSTRAINT IF EXISTS chk_fixed_assets_currency_iso4217;
      ALTER TABLE public.fixed_assets ADD CONSTRAINT chk_fixed_assets_currency_iso4217 CHECK (currency_code ~ '^[A-Z]{3}$');

      ALTER TABLE public.supplies DROP CONSTRAINT IF EXISTS chk_supplies_non_negative;
      ALTER TABLE public.supplies ADD CONSTRAINT chk_supplies_non_negative CHECK (unit_price >= 0 AND COALESCE(stock_quantity, 0) >= 0 AND COALESCE(package_qty, 0) >= 0 AND COALESCE(package_price, 0) >= 0);
      ALTER TABLE public.supply_usages DROP CONSTRAINT IF EXISTS chk_supply_usages_non_negative;
      ALTER TABLE public.supply_usages ADD CONSTRAINT chk_supply_usages_non_negative CHECK (quantity >= 0 AND unit_price >= 0 AND total_cost >= 0);
      ALTER TABLE public.fixed_assets DROP CONSTRAINT IF EXISTS chk_fixed_assets_non_negative;
      ALTER TABLE public.fixed_assets ADD CONSTRAINT chk_fixed_assets_non_negative CHECK (cost >= 0 AND life > 0);

      ALTER TABLE public.farms DROP CONSTRAINT IF EXISTS chk_farms_w3c_did;
      ALTER TABLE public.farms ADD CONSTRAINT chk_farms_w3c_did CHECK (global_did IS NULL OR global_did ~ '^did:[a-z0-9]+:');
      ALTER TABLE public.plants DROP CONSTRAINT IF EXISTS chk_plants_w3c_did;
      ALTER TABLE public.plants ADD CONSTRAINT chk_plants_w3c_did CHECK (global_did IS NULL OR global_did ~ '^did:[a-z0-9]+:');
    `;
  }

  if ((!caps.has_vault || !caps.has_supabase_roles) && file === '010_phase2_optimization_and_vault.sql') {
    return `
      UPDATE public.plant_logs
      SET is_deleted = true, deleted_at = COALESCE(deleted_at, NOW())
      WHERE plant_id IS NULL AND COALESCE(is_deleted, false) = false;

      UPDATE public.plants
      SET is_deleted = true, deleted_at = COALESCE(deleted_at, NOW()), is_public = false
      WHERE farm_id IS NULL AND COALESCE(is_deleted, false) = false;

      ALTER TABLE public.users SET (
        autovacuum_vacuum_scale_factor = 0.05,
        autovacuum_vacuum_threshold = 10,
        autovacuum_analyze_scale_factor = 0.05
      );
    `;
  }

  if (!caps.has_postgis && file === '011_iso_19115_gps_gis_hardening.sql') {
    const markerIdx = sql.indexOf('CREATE INDEX IF NOT EXISTS idx_plants_postgis_gist');
    const cleanHead = (markerIdx >= 0 ? sql.slice(0, markerIdx) : sql)
      .replace(/CREATE EXTENSION IF NOT EXISTS postgis;/gi, '');
    return cleanHead.trim() || 'SELECT 1;';
  }

  if ((!caps.has_sync_tombstones || !caps.has_supabase_roles) && file === '012_enterprise_cleanup_and_security.sql') {
    return 'SELECT 1;';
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
