const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
const { suggestCompleteGs1Code } = require('./gs1.checkdigit');
const { buildGs1Path, validateIso11784Rfid } = require('./gs1.digitalLink');
const repo = require('./gs1.repository');

function buildSandboxFarmGln(farmId) {
  const padded = String(Math.abs(Number(farmId) || 0)).padStart(5, '0').slice(-5);
  return suggestCompleteGs1Code(`8939999${padded}`);
}

function buildSandboxFarmGtin14(farmId) {
  const padded = String(Math.abs(Number(farmId) || 0)).padStart(5, '0').slice(-5);
  return suggestCompleteGs1Code(`08939999${padded}`);
}

function buildSafeSerial(prefix, rawCode, entityId) {
  const clean = String(rawCode || '').trim().replace(/[^A-Za-z0-9._-]/g, '-');
  if (!clean) return `${prefix}${entityId}`;
  return `${prefix}${clean}-${entityId}`.slice(0, 64);
}

async function runGs1MigrationAndBackfill(pool) {
  const migrationPath = path.join(__dirname, '../../db/migrations/027_gs1_vnuid_identities.sql');
  const migrationSql = fs.readFileSync(migrationPath, 'utf8');
  await pool.query(migrationSql);

  try {
    await pool.query(
      `INSERT INTO public.schema_migrations (version) VALUES ($1) ON CONFLICT DO NOTHING`,
      ['027_gs1_vnuid_identities.sql']
    );
  } catch (_) {}

  const farmsRes = await pool.query('SELECT id FROM public.farms ORDER BY id ASC');
  let farmsSynced = 0;
  for (const f of farmsRes.rows) {
    const gln = buildSandboxFarmGln(f.id);
    await repo.upsertGs1Identity(pool, {
      entityType: 'farm',
      entityId: f.id,
      farmId: f.id,
      gln,
      gs1Path: `/414/${gln}`,
      mode: 'sandbox',
    });
    farmsSynced++;
  }

  const plantsRes = await pool.query(
    `SELECT id, farm_id, tree_code FROM public.plants
     WHERE deleted_at IS NULL AND COALESCE(is_deleted, false) = false
     ORDER BY id ASC`
  );
  let plantsSynced = 0;
  for (const p of plantsRes.rows) {
    const fid = p.farm_id || 0;
    const gln = buildSandboxFarmGln(fid);
    const gtin = buildSandboxFarmGtin14(fid);
    const serialNumber = buildSafeSerial('P', p.tree_code, p.id);
    const built = buildGs1Path({ gtin, serial: serialNumber });
    if (!built.ok) continue;
    await repo.upsertGs1Identity(pool, {
      entityType: 'plant',
      entityId: p.id,
      farmId: p.farm_id || null,
      gln,
      gtin,
      serialNumber,
      gs1Path: built.gs1Path,
      mode: 'sandbox',
    });
    plantsSynced++;
  }

  let animalsSynced = 0;
  let rfidsSynced = 0;
  try {
    const animalsRes = await pool.query(
      'SELECT id, farm_id, animal_code, rfid_tag FROM public.livestock_animals ORDER BY id ASC'
    );
    for (const a of animalsRes.rows) {
      const fid = a.farm_id || 0;
      const gln = buildSandboxFarmGln(fid);
      const gtin = buildSandboxFarmGtin14(fid);
      const serialNumber = buildSafeSerial('A', a.animal_code, a.id);
      const built = buildGs1Path({ gtin, serial: serialNumber });
      if (!built.ok) continue;
      await repo.upsertGs1Identity(pool, {
        entityType: 'animal',
        entityId: a.id,
        farmId: a.farm_id || null,
        gln,
        gtin,
        serialNumber,
        gs1Path: built.gs1Path,
        mode: 'sandbox',
      });
      animalsSynced++;

      const rfidCheck = validateIso11784Rfid(a.rfid_tag || '');
      if (rfidCheck.valid) {
        await repo.upsertRfidMapping(pool, {
          rfid15Digit: rfidCheck.rfid15Digit,
          animalId: a.id,
          farmId: a.farm_id || null,
          sgtinPath: built.gs1Path,
          countryCode: rfidCheck.countryCode,
        });
        rfidsSynced++;
      }
    }
  } catch (_) {}

  return { farmsSynced, plantsSynced, animalsSynced, rfidsSynced };
}

if (require.main === module) {
  require('dotenv').config({ path: path.join(__dirname, '../../.env') });
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    console.error('DATABASE_URL is required');
    process.exit(1);
  }
  const useSsl = dbUrl.includes('supabase.co') || dbUrl.includes('supabase.com');
  const cliPool = new Pool({
    connectionString: dbUrl,
    ssl: useSsl ? { rejectUnauthorized: false } : false,
  });
  runGs1MigrationAndBackfill(cliPool)
    .then((stats) => {
      console.log('GS1_BACKFILL_OK', JSON.stringify(stats));
      return cliPool.end();
    })
    .catch((err) => {
      console.error('GS1_BACKFILL_ERR', err.message);
      process.exit(1);
    });
}

module.exports = {
  buildSandboxFarmGln,
  buildSandboxFarmGtin14,
  buildSafeSerial,
  runGs1MigrationAndBackfill,
};
