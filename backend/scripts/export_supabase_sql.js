const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const SKIP_TABLES = new Set([
  'spatial_ref_sys',
  'geometry_columns',
  'geography_columns',
  '_sync_state',
  '_sync_tombstones'
]);

const TABLE_ORDER = [
  'system_configs',
  'app_versions',
  'users',
  'farms',
  'farm_plots',
  'devices',
  'plant_schemas',
  'plants',
  'plant_media',
  'plant_logs',
  'nfc_tags_inventory',
  'nfc_security_audit_logs',
  'supplies',
  'supply_restock_logs',
  'supply_usages',
  'livestock_animals',
  'fixed_assets',
  'iot_readings',
  'farm_iot_sensors',
  'user_alert_rules',
  'user_notification_preferences',
  'user_notifications',
  'user_push_tokens',
  'user_activities',
  'saved_reports',
  'signed_report_certificates',
  'password_reset_requests',
  'security_incidents',
  'data_audit_logs',
  'audit_logs',
  'ai_knowledge_articles',
  'ai_training_qa',
  'ai_training_logs',
  'ai_unanswered_queries'
];

function quoteIdent(name) {
  return '"' + String(name).replace(/"/g, '""') + '"';
}

function escapeSqlString(str) {
  const s = String(str);
  if (/[\r\n\t\b\f\\]/.test(s)) {
    return "E'" + s
      .replace(/\\/g, '\\\\')
      .replace(/'/g, "''")
      .replace(/\r/g, '\\r')
      .replace(/\n/g, '\\n')
      .replace(/\t/g, '\\t') + "'";
  }
  return "'" + s.replace(/'/g, "''") + "'";
}

function mapOpenApiToPgType(prop) {
  const fmt = String((prop && prop.format) || '').trim();
  const safe = new Set([
    'character varying', 'text', 'integer', 'bigint', 'smallint',
    'numeric', 'double precision', 'real', 'boolean', 'date',
    'timestamp with time zone', 'timestamp without time zone',
    'jsonb', 'json', 'uuid', 'bytea', 'text[]', 'integer[]', 'bigint[]'
  ]);
  if (safe.has(fmt)) {
    if (fmt === 'character varying' && prop.maxLength) {
      return `character varying(${Number(prop.maxLength)})`;
    }
    return fmt;
  }
  const typ = String((prop && prop.type) || '').toLowerCase();
  if (typ === 'boolean') return 'boolean';
  if (typ === 'integer') return 'integer';
  if (typ === 'number') return 'double precision';
  if (typ === 'string') return 'text';
  if (typ === 'object') return 'jsonb';
  return null;
}

function toSqlLiteral(val, propDef) {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE';
  if (typeof val === 'number') return Number.isFinite(val) ? String(val) : 'NULL';
  const fmt = String((propDef && propDef.format) || '').toLowerCase();
  const typ = String((propDef && propDef.type) || '').toLowerCase();
  if (typeof val === 'object') {
    if (Array.isArray(val) && (fmt.includes('[]') || typ === 'array') && fmt !== 'jsonb' && fmt !== 'json') {
      return 'ARRAY[' + val.map(v => toSqlLiteral(v, {})).join(', ') + ']';
    }
    return escapeSqlString(JSON.stringify(val)) + '::jsonb';
  }
  if (fmt === 'jsonb' || fmt === 'json') {
    return escapeSqlString(JSON.stringify(val)) + '::jsonb';
  }
  return escapeSqlString(String(val));
}

async function fetchJson(url, key, extraHeaders = {}) {
  const res = await fetch(url, {
    headers: {
      apikey: key,
      Authorization: 'Bearer ' + key,
      ...extraHeaders
    }
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`HTTP ${res.status} for ${url}: ${txt.slice(0, 200)}`);
  }
  return res.json();
}

async function fetchAllRows(baseUrl, key, tableName, pkCols) {
  const rows = [];
  const pageSize = 1000;
  let offset = 0;
  const orderCol = pkCols && pkCols.length > 0 ? pkCols[0] : '';
  while (true) {
    const orderParam = orderCol ? `?order=${encodeURIComponent(orderCol)}.asc` : '';
    const batch = await fetchJson(`${baseUrl}/rest/v1/${encodeURIComponent(tableName)}${orderParam}`, key, {
      Range: `${offset}-${offset + pageSize - 1}`,
      Prefer: 'count=exact'
    });
    if (!Array.isArray(batch) || batch.length === 0) break;
    rows.push(...batch);
    if (batch.length < pageSize) break;
    offset += pageSize;
  }
  return rows;
}

async function main() {
  const baseUrl = String(process.env.SUPABASE_URL || '').replace(/\/+$/, '');
  const key = String(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SECRET_KEY || '').trim();
  if (!baseUrl || !key) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_KEY');
  }

  const outArg = process.argv.find(a => a.startsWith('--out='));
  const outPath = outArg
    ? path.resolve(outArg.slice(6))
    : path.resolve(__dirname, '../../backups/supabase_to_nas.sql');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });

  const spec = await fetchJson(`${baseUrl}/rest/v1/`, key);
  const defs = spec.definitions || {};
  const allNames = Object.keys(defs).filter(t => !SKIP_TABLES.has(t));
  const ordered = [
    ...TABLE_ORDER.filter(t => allNames.includes(t)),
    ...allNames.filter(t => !TABLE_ORDER.includes(t)).sort()
  ];

  const lines = [];
  lines.push('-- Plant-Book Supabase -> NAS Idempotent Data Export');
  lines.push(`-- Generated at: ${new Date().toISOString()}`);
  lines.push('-- Safe merge mode: ON CONFLICT DO NOTHING (preserves existing NAS records)');
  lines.push('BEGIN;');
  lines.push('');

  const summary = [];
  let deferredUserUpdates = [];

  for (const table of ordered) {
    const def = defs[table] || {};
    const props = def.properties || {};
    const cols = Object.keys(props);
    if (cols.length === 0) continue;
    const pkCols = Object.entries(props)
      .filter(([, v]) => String(v.description || '').includes('<pk/>'))
      .map(([k]) => k);

    const rows = await fetchAllRows(baseUrl, key, table, pkCols);
    summary.push({ table, rows: rows.length });
    if (rows.length === 0) continue;

    lines.push(`-- Table: public.${table} (${rows.length} rows)`);
    const colDefs = [];
    for (const c of cols) {
      const pgType = mapOpenApiToPgType(props[c]) || 'text';
      colDefs.push(`${quoteIdent(c)} ${pgType}`);
    }
    if (pkCols.length > 0) {
      colDefs.push(`PRIMARY KEY (${pkCols.map(quoteIdent).join(', ')})`);
    }
    lines.push(`CREATE TABLE IF NOT EXISTS public.${quoteIdent(table)} (${colDefs.join(', ')});`);
    for (const c of cols) {
      if (pkCols.includes(c)) continue;
      const pgType = mapOpenApiToPgType(props[c]);
      if (pgType) {
        lines.push(`ALTER TABLE public.${quoteIdent(table)} ADD COLUMN IF NOT EXISTS ${quoteIdent(c)} ${pgType};`);
      }
    }
    const conflictTarget = 'ON CONFLICT DO NOTHING';

    for (const row of rows) {
      const insertRow = { ...row };
      if (table === 'users') {
        if (insertRow.farm_id !== null && insertRow.farm_id !== undefined || insertRow.parent_user_id !== null && insertRow.parent_user_id !== undefined) {
          deferredUserUpdates.push({
            id: insertRow.id,
            farm_id: insertRow.farm_id,
            parent_user_id: insertRow.parent_user_id
          });
        }
        insertRow.farm_id = null;
        insertRow.parent_user_id = null;
      }

      const rowCols = cols.filter(c => insertRow[c] !== undefined);
      const colSql = rowCols.map(quoteIdent).join(', ');
      const valSql = rowCols.map(c => toSqlLiteral(insertRow[c], props[c])).join(', ');
      lines.push(`INSERT INTO public.${quoteIdent(table)} (${colSql}) VALUES (${valSql}) ${conflictTarget};`);
    }
    lines.push('');
  }

  if (deferredUserUpdates.length > 0) {
    lines.push('-- Restore circular FK links on public.users after farms exist');
    for (const u of deferredUserUpdates) {
      const sets = [];
      if (u.farm_id !== null && u.farm_id !== undefined) sets.push(`"farm_id" = ${Number(u.farm_id)}`);
      if (u.parent_user_id !== null && u.parent_user_id !== undefined) sets.push(`"parent_user_id" = ${Number(u.parent_user_id)}`);
      if (sets.length > 0) {
        lines.push(`UPDATE public."users" SET ${sets.join(', ')} WHERE "id" = ${Number(u.id)} AND ("farm_id" IS NULL OR "parent_user_id" IS NULL);`);
      }
    }
    lines.push('');
  }

  lines.push('-- Sync SERIAL/IDENTITY sequences');
  for (const table of ordered) {
    const props = (defs[table] && defs[table].properties) || {};
    if (!props.id) continue;
    lines.push(`SELECT setval(pg_get_serial_sequence('public.${table}', 'id'), COALESCE((SELECT MAX(id) FROM public.${quoteIdent(table)}), 1), true) WHERE pg_get_serial_sequence('public.${table}', 'id') IS NOT NULL;`);
  }

  lines.push('');
  lines.push('COMMIT;');
  lines.push('');

  fs.writeFileSync(outPath, lines.join('\n'), 'utf8');
  const totalRows = summary.reduce((acc, s) => acc + s.rows, 0);
  console.log(`Exported ${totalRows} rows across ${summary.filter(s => s.rows > 0).length} non-empty tables to ${outPath}`);
  for (const s of summary) {
    if (s.rows > 0) console.log(`  - ${s.table}: ${s.rows} rows`);
  }

  if (process.argv.includes('--media')) {
    const { createClient } = require('@supabase/supabase-js');
    const sb = createClient(baseUrl, key);
    const uploadRoot = path.resolve(__dirname, '../../frontend/assets/uploads');
    fs.mkdirSync(uploadRoot, { recursive: true });
    let downloaded = 0;
    let skipped = 0;

    async function syncDir(prefix) {
      const { data, error } = await sb.storage.from('plant-media').list(prefix, { limit: 1000 });
      if (error) throw new Error(`Storage list error (${prefix}): ${error.message}`);
      for (const item of data || []) {
        const rel = prefix ? `${prefix}/${item.name}` : item.name;
        if (item.id === null) {
          await syncDir(rel);
          continue;
        }
        const dest = path.join(uploadRoot, rel);
        if (fs.existsSync(dest)) {
          skipped += 1;
          continue;
        }
        const { data: blob, error: dlErr } = await sb.storage.from('plant-media').download(rel);
        if (dlErr) throw new Error(`Download failed (${rel}): ${dlErr.message}`);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, Buffer.from(await blob.arrayBuffer()));
        downloaded += 1;
      }
    }

    await syncDir('');
    console.log(`Media sync (plant-media -> ${uploadRoot}): downloaded=${downloaded}, skipped_existing=${skipped}`);
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
