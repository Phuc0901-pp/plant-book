const assert = require('assert');
const fs = require('fs');
const http = require('http');
const net = require('net');
const path = require('path');
const bcrypt = require('bcryptjs');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'e2e_iot_jwt_secret_key_min_32_bytes_2026';
process.env.MASTER_KEY_RING = process.env.MASTER_KEY_RING || JSON.stringify({
  activeKid: 'k1',
  keys: {
    k1: 'e2e-iot-master-key-k1-min-32-bytes!!',
    k2: 'e2e-iot-master-key-k2-min-32-bytes!!'
  }
});
process.env.FIELD_ENCRYPTION_KEY = process.env.FIELD_ENCRYPTION_KEY || 'e2e-iot-master-key-k1-min-32-bytes!!';
process.env.BLIND_INDEX_PEPPER = process.env.BLIND_INDEX_PEPPER || 'e2e-iot-blind-index-pepper-32-bytes!';

const BACKEND_ROOT = path.resolve(__dirname, '../..');
const REPO_ROOT = path.resolve(BACKEND_ROOT, '..');
const DEFAULT_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) PlantBook-E2E/1.0';

function createInitialMockStore() {
  const passwordHash = bcrypt.hashSync('Tanbao@123', 4);
  return {
    users: [
      {
        id: 1,
        email: 'admin@tanbaocorp.vn',
        phone: '02836209393',
        password_hash: passwordHash,
        role: 'admin',
        sub_role: 'admin',
        parent_user_id: null,
        full_name: 'Admin Tan Bao',
        farm_id: null,
        approved: true,
        is_online: false,
        last_active_at: null,
        failed_login_attempts: 0,
        locked_until: null,
        mfa_enabled: false,
        totp_secret_enc: null,
        view_plants_scope: 'all',
        view_history_from_date: null,
        allow_shared_history: true,
        allow_view_supplies: true,
        allow_view_finance: true,
        token_version: 1,
        account_tier: 'enterprise',
        tier_expires_at: null
      },
      {
        id: 10,
        email: 'farmer10@tanbaocorp.vn',
        phone: '0901234567',
        password_hash: passwordHash,
        role: 'user',
        sub_role: 'farm_owner',
        parent_user_id: null,
        full_name: 'Nong dan 10',
        farm_id: 101,
        approved: true,
        is_online: false,
        last_active_at: null,
        failed_login_attempts: 0,
        locked_until: null,
        mfa_enabled: false,
        totp_secret_enc: null,
        view_plants_scope: 'all',
        view_history_from_date: null,
        allow_shared_history: true,
        allow_view_supplies: true,
        allow_view_finance: true,
        token_version: 1,
        account_tier: 'normal',
        tier_expires_at: null
      },
      {
        id: 20,
        email: 'farmer20@tanbaocorp.vn',
        phone: '0902223344',
        password_hash: passwordHash,
        role: 'user',
        sub_role: 'farm_owner',
        parent_user_id: null,
        full_name: 'Nong dan 20',
        farm_id: 201,
        approved: true,
        is_online: false,
        last_active_at: null,
        failed_login_attempts: 0,
        locked_until: null,
        mfa_enabled: false,
        totp_secret_enc: null,
        view_plants_scope: 'all',
        view_history_from_date: null,
        allow_shared_history: true,
        allow_view_supplies: true,
        allow_view_finance: true,
        token_version: 1,
        account_tier: 'normal',
        tier_expires_at: null
      }
    ],
    farms: [
      {
        id: 101,
        user_id: 10,
        created_by: 10,
        name: 'Trang trai 101',
        area: 5.5,
        latitude: 11.6901,
        longitude: 106.8494,
        is_deleted: false
      },
      {
        id: 102,
        user_id: 10,
        created_by: 10,
        name: 'Trang trai 102',
        area: 12.0,
        latitude: 10.8231,
        longitude: 106.6297,
        is_deleted: false
      },
      {
        id: 201,
        user_id: 20,
        created_by: 20,
        name: 'Trang trai 201',
        area: 8.2,
        latitude: 12.0472,
        longitude: 108.5018,
        is_deleted: false
      }
    ],
    devices: [
      {
        id: 1,
        farm_id: 102,
        device_name: 'Legacy Sensor 102',
        secret_token: 'tok_real_sensor_123456',
        status: 'Hoạt động',
        battery_level: 90,
        last_connection: null,
        last_seen: null,
        updated_at: new Date().toISOString()
      }
    ],
    farm_iot_sensors: [],
    farm_iot_modules: [],
    nextModuleId: 1,
    iot_readings: [],
    user_alert_rules: [],
    user_notifications: [],
    user_activities: [],
    refresh_tokens: [],
    audit_logs: [],
    data_audit_logs: [],
    security_incidents: [],
    plants: [],
    schema_migrations: []
  };
}

function parseSqlArgRef(expr) {
  const m = /^\$(\d+)$/.exec(String(expr || '').trim());
  return m ? parseInt(m[1], 10) - 1 : -1;
}

function extractSqlParenGroup(sql, openParenIdx) {
  if (openParenIdx < 0 || sql[openParenIdx] !== '(') return null;
  let depth = 0;
  let inSingle = false;
  let inDouble = false;
  for (let i = openParenIdx; i < sql.length; i++) {
    const ch = sql[i];
    if (inSingle) {
      if (ch === "'") {
        if (sql[i + 1] === "'") {
          i += 1;
        } else {
          inSingle = false;
        }
      }
      continue;
    }
    if (inDouble) {
      if (ch === '"') {
        if (sql[i + 1] === '"') {
          i += 1;
        } else {
          inDouble = false;
        }
      }
      continue;
    }
    if (ch === "'") {
      inSingle = true;
    } else if (ch === '"') {
      inDouble = true;
    } else if (ch === '(') {
      depth += 1;
    } else if (ch === ')') {
      depth -= 1;
      if (depth === 0) {
        return { inner: sql.slice(openParenIdx + 1, i), endIdx: i };
      }
    }
  }
  return null;
}

function splitTopLevelSqlList(str) {
  const items = [];
  let start = 0;
  let depth = 0;
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (inSingle) {
      if (ch === "'") {
        if (str[i + 1] === "'") {
          i += 1;
        } else {
          inSingle = false;
        }
      }
      continue;
    }
    if (inDouble) {
      if (ch === '"') {
        if (str[i + 1] === '"') {
          i += 1;
        } else {
          inDouble = false;
        }
      }
      continue;
    }
    if (ch === "'") {
      inSingle = true;
    } else if (ch === '"') {
      inDouble = true;
    } else if (ch === '(') {
      depth += 1;
    } else if (ch === ')') {
      if (depth > 0) depth -= 1;
    } else if (ch === ',' && depth === 0) {
      const part = str.slice(start, i).trim();
      if (part) items.push(part);
      start = i + 1;
    }
  }
  const tail = str.slice(start).trim();
  if (tail) items.push(tail);
  return items;
}

function resolveSqlExpr(rawExpr, params, existingVal, nowIso, colName) {
  const expr = String(rawExpr || '').trim();
  const argIdx = parseSqlArgRef(expr);
  if (argIdx >= 0) {
    return params[argIdx];
  }
  if (/^now\(\)$/i.test(expr)) {
    return nowIso;
  }
  if (/^true$/i.test(expr)) {
    return true;
  }
  if (/^false$/i.test(expr)) {
    return false;
  }
  if (/^null$/i.test(expr)) {
    return null;
  }
  const coalesceMatch = /^coalesce\((.+)\)$/i.exec(expr);
  if (coalesceMatch) {
    const args = splitTopLevelSqlList(coalesceMatch[1]);
    for (const arg of args) {
      const cleanArg = arg.trim().replace(/"/g, '');
      if (colName && cleanArg.toLowerCase() === colName.toLowerCase()) {
        if (existingVal !== undefined && existingVal !== null) {
          return existingVal;
        }
        continue;
      }
      const val = resolveSqlExpr(arg, params, existingVal, nowIso, colName);
      if (val !== undefined && val !== null) {
        return val;
      }
    }
    return existingVal;
  }
  const strMatch = /^'((?:[^']|'')*)'(?:::[a-z0-9_[\]]+)?$/i.exec(expr);
  if (strMatch) {
    return strMatch[1].replace(/''/g, "'");
  }
  if (/^-?\d+(?:\.\d+)?$/.test(expr)) {
    return Number(expr);
  }
  return undefined;
}

function findTopLevelSqlKeyword(sql, keyword, startIdx = 0) {
  const kwLower = keyword.toLowerCase();
  const kwLen = kwLower.length;
  let depth = 0;
  let inSingle = false;
  let inDouble = false;
  for (let i = startIdx; i <= sql.length - kwLen; i++) {
    const ch = sql[i];
    if (inSingle) {
      if (ch === "'") {
        if (sql[i + 1] === "'") {
          i += 1;
        } else {
          inSingle = false;
        }
      }
      continue;
    }
    if (inDouble) {
      if (ch === '"') {
        if (sql[i + 1] === '"') {
          i += 1;
        } else {
          inDouble = false;
        }
      }
      continue;
    }
    if (ch === "'") {
      inSingle = true;
    } else if (ch === '"') {
      inDouble = true;
    } else if (ch === '(') {
      depth += 1;
    } else if (ch === ')') {
      if (depth > 0) depth -= 1;
    } else if (depth === 0) {
      const prev = i > 0 ? sql[i - 1] : ' ';
      const next = i + kwLen < sql.length ? sql[i + kwLen] : ' ';
      if (!/[a-z0-9_$]/i.test(prev) && !/[a-z0-9_$]/i.test(next)) {
        if (sql.slice(i, i + kwLen).toLowerCase() === kwLower) {
          return i;
        }
      }
    }
  }
  return -1;
}

function createMockPool() {
  let store = createInitialMockStore();

  function joinModuleRow(mod) {
    const farm = store.farms.find((f) => Number(f.id) === Number(mod.farm_id)) || null;
    const customer = store.users.find((u) => Number(u.id) === Number(mod.customer_id || (farm && farm.user_id))) || null;
    return {
      ...mod,
      farm_name: farm ? farm.name : null,
      customer_name: customer ? customer.full_name : null,
      customer_email: customer ? customer.email : null
    };
  }

  async function executeQuery(rawSql, params = []) {
    const sql = String(rawSql || '').replace(/\s+/g, ' ').trim();
    const lower = sql.toLowerCase();

    if (/^(begin|commit|rollback)\b/i.test(lower)) {
      return { rows: [], rowCount: 0 };
    }
    if (lower.startsWith('select 1') || lower.includes('pg_advisory_xact_lock')) {
      return { rows: [{ ok: 1 }], rowCount: 1 };
    }

    if (lower.startsWith('insert into farm_iot_modules')) {
      const nowIso = new Date().toISOString();
      const row = {
        id: store.nextModuleId++,
        customer_id: null,
        farm_id: null,
        device_id: null,
        device_name: '',
        device_type: 'weather_station',
        vendor_name: '',
        vendor_logo_url: '',
        protocol_preset: 'custom',
        http_method: 'GET',
        api_page_url: '',
        telemetry_api_url: '',
        request_body_encrypted: '',
        headers_encrypted: '',
        poll_interval_sec: 300,
        render_mode: 'AUTO',
        iframe_blocked: false,
        last_response_type: '',
        last_http_status: null,
        last_error: '',
        last_pulled_at: null,
        is_active: true,
        created_at: nowIso,
        updated_at: nowIso
      };
      const headMatch = /^insert\s+into\s+farm_iot_modules\s*\(/i.exec(sql);
      if (headMatch) {
        const colsGroup = extractSqlParenGroup(sql, headMatch[0].length - 1);
        if (colsGroup) {
          const afterCols = sql.slice(colsGroup.endIdx + 1);
          const valsKeyword = /\bvalues\s*\(/i.exec(afterCols);
          if (valsKeyword) {
            const valsOpenIdx = colsGroup.endIdx + 1 + valsKeyword.index + valsKeyword[0].length - 1;
            const valsGroup = extractSqlParenGroup(sql, valsOpenIdx);
            if (valsGroup) {
              const cols = splitTopLevelSqlList(colsGroup.inner).map((c) => c.trim().replace(/"/g, ''));
              const vals = splitTopLevelSqlList(valsGroup.inner);
              for (let i = 0; i < cols.length; i++) {
                const col = cols[i];
                const resolved = resolveSqlExpr(vals[i] || '', params, row[col], nowIso, col);
                if (resolved !== undefined) {
                  row[col] = resolved;
                }
              }
            }
          }
        }
      }
      store.farm_iot_modules.push(row);
      return { rows: [joinModuleRow(row)], rowCount: 1 };
    }

    if (lower.startsWith('update farm_iot_modules')) {
      const headMatch = /^update\s+farm_iot_modules\b/i.exec(sql);
      const searchStart = headMatch ? headMatch[0].length : 0;
      const setIdx = findTopLevelSqlKeyword(sql, 'set', searchStart);
      const nowIso = new Date().toISOString();
      let targets = store.farm_iot_modules;
      if (setIdx >= 0) {
        const setStart = setIdx + 3;
        const whereIdx = findTopLevelSqlKeyword(sql, 'where', setStart);
        let setClause = '';
        let whereClause = '';
        if (whereIdx >= 0) {
          setClause = sql.slice(setStart, whereIdx).trim();
          const retIdx = findTopLevelSqlKeyword(sql, 'returning', whereIdx + 5);
          whereClause = (retIdx >= 0 ? sql.slice(whereIdx + 5, retIdx) : sql.slice(whereIdx + 5)).trim();
        } else {
          const retIdx = findTopLevelSqlKeyword(sql, 'returning', setStart);
          setClause = (retIdx >= 0 ? sql.slice(setStart, retIdx) : sql.slice(setStart)).trim();
        }

        if (whereClause) {
          const whereIdMatch = /\bid\s*=\s*(\$\d+|\d+)/i.exec(whereClause);
          const whereFarmMatch = /\bfarm_id\s*=\s*(\$\d+|\d+)/i.exec(whereClause);
          if (whereIdMatch) {
            const rawId = whereIdMatch[1];
            const idVal = rawId.startsWith('$') ? Number(params[parseInt(rawId.slice(1), 10) - 1]) : Number(rawId);
            targets = targets.filter((m) => Number(m.id) === idVal);
          } else if (whereFarmMatch) {
            const rawFarm = whereFarmMatch[1];
            const farmVal = rawFarm.startsWith('$') ? Number(params[parseInt(rawFarm.slice(1), 10) - 1]) : Number(rawFarm);
            targets = targets.filter((m) => Number(m.farm_id) === farmVal);
          }
        }

        const assignments = splitTopLevelSqlList(setClause);
        for (const row of targets) {
          for (const assign of assignments) {
            const eqIdx = assign.indexOf('=');
            if (eqIdx < 0) continue;
            const col = assign.slice(0, eqIdx).trim().replace(/"/g, '');
            const rhs = assign.slice(eqIdx + 1).trim();
            const resolved = resolveSqlExpr(rhs, params, row[col], nowIso, col);
            if (resolved !== undefined) {
              row[col] = resolved;
            }
          }
          row.updated_at = nowIso;
        }
      }
      return { rows: targets.map(joinModuleRow), rowCount: targets.length };
    }

    if (lower.startsWith('delete from farm_iot_modules')) {
      const before = store.farm_iot_modules.length;
      const whereIdMatch = /\bid\s*=\s*\$(\d+)/i.exec(lower);
      const whereFarmMatch = /\bfarm_id\s*=\s*\$(\d+)/i.exec(lower);
      let deleted = [];
      if (whereIdMatch) {
        const idVal = Number(params[parseInt(whereIdMatch[1], 10) - 1]);
        deleted = store.farm_iot_modules.filter((m) => Number(m.id) === idVal);
        store.farm_iot_modules = store.farm_iot_modules.filter((m) => Number(m.id) !== idVal);
      } else if (whereFarmMatch) {
        const farmVal = Number(params[parseInt(whereFarmMatch[1], 10) - 1]);
        deleted = store.farm_iot_modules.filter((m) => Number(m.farm_id) === farmVal);
        store.farm_iot_modules = store.farm_iot_modules.filter((m) => Number(m.farm_id) !== farmVal);
      }
      return { rows: deleted.map(joinModuleRow), rowCount: before - store.farm_iot_modules.length };
    }

    if (lower.includes('from farm_iot_modules')) {
      let rows = store.farm_iot_modules.map(joinModuleRow);
      const idMatch = /\b(?:m\.)?id\s*=\s*\$(\d+)/i.exec(lower);
      if (idMatch) {
        const targetId = Number(params[parseInt(idMatch[1], 10) - 1]);
        rows = rows.filter((r) => Number(r.id) === targetId);
      }
      const farmMatch = /\b(?:m\.)?farm_id\s*=\s*\$(\d+)/i.exec(lower);
      if (farmMatch) {
        const targetFarm = Number(params[parseInt(farmMatch[1], 10) - 1]);
        rows = rows.filter((r) => Number(r.farm_id) === targetFarm);
      }
      const custMatch = /\b(?:m\.)?customer_id\s*=\s*\$(\d+)/i.exec(lower);
      if (custMatch) {
        const targetCust = Number(params[parseInt(custMatch[1], 10) - 1]);
        rows = rows.filter((r) => Number(r.customer_id) === targetCust);
      }
      if (/\b(?:m\.)?is_active\s*=\s*true\b/i.test(lower) || /coalesce\((?:m\.)?is_active,\s*true\)\s*=\s*true/i.test(lower)) {
        rows = rows.filter((r) => r.is_active === true);
      }
      rows.sort((a, b) => Number(b.id) - Number(a.id));
      if (/\blimit\s+1\b/i.test(lower)) {
        rows = rows.slice(0, 1);
      }
      return { rows, rowCount: rows.length };
    }

    if (lower.includes('from users') && lower.includes('join farms')) {
      const rows = [];
      for (const u of store.users) {
        if (lower.includes("role != 'admin'") || lower.includes("role = 'user'")) {
          if (u.role === 'admin') continue;
        }
        const userFarms = store.farms.filter((f) => !f.is_deleted && (Number(f.user_id) === Number(u.id) || Number(u.farm_id) === Number(f.id)));
        if (userFarms.length === 0) {
          rows.push({
            id: u.id,
            user_id: u.id,
            full_name: u.full_name,
            email: u.email,
            phone: u.phone,
            role: u.role,
            farm_id: null,
            farm_name: null,
            area: null,
            latitude: null,
            longitude: null
          });
        } else {
          for (const f of userFarms) {
            rows.push({
              id: u.id,
              user_id: u.id,
              full_name: u.full_name,
              email: u.email,
              phone: u.phone,
              role: u.role,
              farm_id: f.id,
              farm_name: f.name,
              area: f.area,
              latitude: f.latitude,
              longitude: f.longitude
            });
          }
        }
      }
      return { rows, rowCount: rows.length };
    }

    if (lower.startsWith('update users')) {
      const whereIdMatch = /where\s+id\s*=\s*\$(\d+)/i.exec(lower);
      if (whereIdMatch) {
        const uid = Number(params[parseInt(whereIdMatch[1], 10) - 1]);
        const user = store.users.find((u) => Number(u.id) === uid);
        if (user) {
          user.last_active_at = new Date().toISOString();
          if (lower.includes('is_online = true')) user.is_online = true;
          if (lower.includes('failed_login_attempts = 0')) {
            user.failed_login_attempts = 0;
            user.locked_until = null;
          }
          return { rows: [user], rowCount: 1 };
        }
      }
      return { rows: [], rowCount: 0 };
    }

    if (lower.includes('from users')) {
      if (lower.includes('lower(email) = lower($1)') && params.length >= 1) {
        const q = String(params[0] || '').toLowerCase();
        const found = store.users.filter((u) => u.email.toLowerCase() === q || u.phone === String(params[0] || ''));
        return { rows: found, rowCount: found.length };
      }
      if (/\bwhere\b[^;]*\b(?:u\.)?id\s*=\s*\$1\b/i.test(lower) && params.length >= 1) {
        const uid = Number(params[0]);
        const found = store.users.filter((u) => Number(u.id) === uid);
        return { rows: found, rowCount: found.length };
      }
      let rows = store.users.slice();
      if (lower.includes("role = 'user'") || lower.includes("role != 'admin'") || lower.includes("role <> 'admin'")) {
        rows = rows.filter((u) => u.role !== 'admin');
      }
      return { rows, rowCount: rows.length };
    }

    if (lower.includes('from farms')) {
      let rows = store.farms.filter((f) => !f.is_deleted);
      if (lower.includes('where f.id = $1') || lower.includes('where id = $1')) {
        const fid = Number(params[0]);
        rows = rows.filter((f) => Number(f.id) === fid);
        if (lower.includes('f.user_id = $2') && params.length >= 2) {
          const uid = Number(params[1]);
          const u = store.users.find((usr) => Number(usr.id) === uid);
          rows = rows.filter((f) => Number(f.user_id) === uid || Number(f.created_by) === uid || (u && Number(u.farm_id) === Number(f.id)));
        }
        return { rows, rowCount: rows.length };
      }
      if (lower.includes('user_id = $1') && params.length >= 1) {
        const uid = Number(params[0]);
        const farmOpt = params[1] ? Number(params[1]) : 0;
        const parentOpt = params[2] ? Number(params[2]) : 0;
        rows = rows.filter((f) => Number(f.user_id) === uid || Number(f.user_id) === parentOpt || Number(f.id) === farmOpt);
        return { rows, rowCount: rows.length };
      }
      return { rows, rowCount: rows.length };
    }

    if (lower.includes('from devices')) {
      if (lower.includes('where id = $1')) {
        const did = Number(params[0]);
        const rows = store.devices.filter((d) => Number(d.id) === did);
        return { rows, rowCount: rows.length };
      }
      if (lower.includes('where secret_token = $1')) {
        const tok = String(params[0] || '');
        const rows = store.devices.filter((d) => d.secret_token === tok);
        return { rows, rowCount: rows.length };
      }
      if (lower.includes('where farm_id = $1')) {
        const fid = Number(params[0]);
        const rows = store.devices.filter((d) => Number(d.farm_id) === fid);
        return { rows, rowCount: rows.length };
      }
      return { rows: store.devices.slice(), rowCount: store.devices.length };
    }

    if (lower.startsWith('update devices')) {
      const did = Number(params[0]);
      const dev = store.devices.find((d) => Number(d.id) === did);
      if (dev) {
        dev.last_connection = new Date().toISOString();
        dev.last_seen = new Date().toISOString();
        dev.status = 'Hoạt động';
        if (params[1] !== null && params[1] !== undefined) dev.battery_level = Number(params[1]);
        dev.updated_at = new Date().toISOString();
        return { rows: [dev], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    }

    if (lower.startsWith('insert into iot_readings')) {
      store.iot_readings.push({
        id: store.iot_readings.length + 1,
        device_id: params[0] || null,
        farm_id: params[1] || null,
        metric_key: params[2],
        metric_value: params[3],
        unit: params[4],
        battery_level: params[5] || null,
        recorded_at: new Date().toISOString()
      });
      return { rows: [], rowCount: 1 };
    }

    if (lower.startsWith('insert into farm_iot_sensors')) {
      const nowIso = new Date().toISOString();
      const parseMaybeJson = (v) => {
        if (typeof v === 'string') {
          try {
            return JSON.parse(v);
          } catch (_) {
            return v;
          }
        }
        return v;
      };
      const jsonCols = new Set(['air_data', 'soil_data', 'water_data', 'weather_forecast', 'normalized_readings', 'device_meta']);
      const incoming = {};
      const headMatch = /^insert\s+into\s+farm_iot_sensors\s*\(/i.exec(sql);
      if (headMatch) {
        const colsGroup = extractSqlParenGroup(sql, headMatch[0].length - 1);
        if (colsGroup) {
          const afterCols = sql.slice(colsGroup.endIdx + 1);
          const valsKeyword = /\bvalues\s*\(/i.exec(afterCols);
          if (valsKeyword) {
            const valsOpenIdx = colsGroup.endIdx + 1 + valsKeyword.index + valsKeyword[0].length - 1;
            const valsGroup = extractSqlParenGroup(sql, valsOpenIdx);
            if (valsGroup) {
              const cols = splitTopLevelSqlList(colsGroup.inner).map((c) => c.trim().replace(/"/g, ''));
              const vals = splitTopLevelSqlList(valsGroup.inner);
              for (let i = 0; i < cols.length; i++) {
                const col = cols[i];
                const resolved = resolveSqlExpr(vals[i] || '', params, undefined, nowIso, col);
                if (resolved !== undefined) {
                  incoming[col] = jsonCols.has(col) ? parseMaybeJson(resolved) : resolved;
                }
              }
            }
          }
        }
      }
      const farmId = Number(incoming.farm_id !== undefined ? incoming.farm_id : params[0]);
      const existing = store.farm_iot_sensors.find((r) => Number(r.farm_id) === farmId);
      const record = {
        farm_id: farmId,
        air_data: existing ? existing.air_data : null,
        soil_data: existing ? existing.soil_data : null,
        water_data: existing ? existing.water_data : null,
        weather_forecast: existing ? existing.weather_forecast : [],
        normalized_readings: existing ? existing.normalized_readings : [],
        device_meta: existing ? existing.device_meta : {},
        source_module_id: existing ? existing.source_module_id : null,
        ...incoming,
        farm_id: farmId,
        updated_at: nowIso
      };
      if (existing) {
        Object.assign(existing, record);
      } else {
        store.farm_iot_sensors.push(record);
      }
      return { rows: [record], rowCount: 1 };
    }

    if (lower.startsWith('update farm_iot_sensors')) {
      const farmId = Number(params[params.length - 1]);
      const existing = store.farm_iot_sensors.find((r) => Number(r.farm_id) === farmId);
      if (existing) {
        existing.updated_at = new Date().toISOString();
      }
      return { rows: existing ? [existing] : [], rowCount: existing ? 1 : 0 };
    }

    if (lower.startsWith('delete from farm_iot_sensors')) {
      const before = store.farm_iot_sensors.length;
      const whereFarmMatch = /\bfarm_id\s*=\s*(\$\d+|\d+)/i.exec(lower);
      const whereModMatch = /\bsource_module_id\s*=\s*(\$\d+|\d+)/i.exec(lower);
      const resolveRef = (raw) => (raw.startsWith('$') ? Number(params[parseInt(raw.slice(1), 10) - 1]) : Number(raw));
      if (whereFarmMatch && whereModMatch) {
        const farmId = resolveRef(whereFarmMatch[1]);
        const modId = resolveRef(whereModMatch[1]);
        store.farm_iot_sensors = store.farm_iot_sensors.filter(
          (r) => !(Number(r.farm_id) === farmId && Number(r.source_module_id) === modId)
        );
      } else if (whereFarmMatch) {
        const farmId = resolveRef(whereFarmMatch[1]);
        store.farm_iot_sensors = store.farm_iot_sensors.filter((r) => Number(r.farm_id) !== farmId);
      } else if (whereModMatch) {
        const modId = resolveRef(whereModMatch[1]);
        store.farm_iot_sensors = store.farm_iot_sensors.filter((r) => Number(r.source_module_id) !== modId);
      } else if (params.length >= 1) {
        const farmId = Number(params[0]);
        store.farm_iot_sensors = store.farm_iot_sensors.filter((r) => Number(r.farm_id) !== farmId);
      } else {
        store.farm_iot_sensors = [];
      }
      return { rows: [], rowCount: before - store.farm_iot_sensors.length };
    }

    if (lower.includes('from farm_iot_sensors')) {
      if (lower.includes('farm_id = $1') && params.length >= 1) {
        const fid = Number(params[0]);
        const rows = store.farm_iot_sensors.filter((r) => Number(r.farm_id) === fid);
        return { rows, rowCount: rows.length };
      }
      return { rows: store.farm_iot_sensors.slice(), rowCount: store.farm_iot_sensors.length };
    }

    if (lower.includes('from user_alert_rules')) {
      return { rows: store.user_alert_rules.slice(), rowCount: store.user_alert_rules.length };
    }

    if (lower.startsWith('insert into user_activities')) {
      store.user_activities.push({ id: store.user_activities.length + 1, params });
      return { rows: [], rowCount: 1 };
    }

    if (lower.startsWith('insert into user_notifications')) {
      store.user_notifications.push({ id: store.user_notifications.length + 1, params });
      return { rows: [], rowCount: 1 };
    }

    if (lower.startsWith('insert into audit_logs') || lower.startsWith('insert into data_audit_logs') || lower.startsWith('insert into security_incidents')) {
      store.audit_logs.push({ id: store.audit_logs.length + 1, sql: lower.slice(0, 40), params });
      return { rows: [{ id: store.audit_logs.length }], rowCount: 1 };
    }

    if (lower.includes('from plants')) {
      return { rows: [], rowCount: 0 };
    }

    return { rows: [], rowCount: 0 };
  }

  const pool = {
    query: (text, params) => executeQuery(text, params),
    writeQuery: (text, params) => executeQuery(text, params),
    readQuery: (text, params) => executeQuery(text, params),
    poolConfig: { max: 10 },
    connect: async () => ({
      query: (text, params) => executeQuery(text, params),
      release: () => {}
    }),
    transaction: async (callback) => {
      const client = { query: (text, params) => executeQuery(text, params), release: () => {} };
      return callback(client);
    },
    withAdvisoryXactLock: async (_lockKey, callback) => {
      const client = { query: (text, params) => executeQuery(text, params), release: () => {} };
      return callback(client);
    },
    on: () => {},
    end: async () => {},
    _store: () => store,
    _reset: () => {
      store = createInitialMockStore();
    }
  };
  pool.readPool = pool;
  pool.writePool = pool;
  return pool;
}

function canConnectTcp(host, port, timeoutMs = 400) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port });
    let settled = false;
    const done = (ok) => {
      if (!settled) {
        settled = true;
        socket.destroy();
        resolve(ok);
      }
    };
    socket.setTimeout(timeoutMs);
    socket.on('connect', () => done(true));
    socket.on('timeout', () => done(false));
    socket.on('error', () => done(false));
  });
}

async function createTestHarness() {
  let usingMockDb = true;
  let dbPool = null;

  if (process.env.E2E_LIVE_PG === 'true' && (process.env.DATABASE_URL || process.env.DB_HOST)) {
    const host = process.env.DB_HOST || '127.0.0.1';
    const port = parseInt(process.env.DB_PORT || '5432', 10);
    const reachable = await canConnectTcp(host, port);
    if (reachable) {
      usingMockDb = false;
    }
  }

  const dbPath = require.resolve(path.join(BACKEND_ROOT, 'config/db'));
  const buildHtmlPath = require.resolve(path.join(BACKEND_ROOT, 'scripts/build-html'));
  const userRateLimiterPath = require.resolve(path.join(BACKEND_ROOT, 'middleware/userRateLimiter'));

  if (usingMockDb) {
    dbPool = createMockPool();
    require.cache[dbPath] = {
      id: dbPath,
      filename: dbPath,
      loaded: true,
      exports: dbPool
    };
  } else {
    dbPool = require(dbPath);
  }

  const origBuildHtmlModule = fs.existsSync(buildHtmlPath) ? require.cache[buildHtmlPath] : null;
  require.cache[buildHtmlPath] = {
    id: buildHtmlPath,
    filename: buildHtmlPath,
    loaded: true,
    exports: {
      buildAll: () => ({ admin: true, user: true, public: true }),
      buildAdminHtml: () => true,
      buildUserHtml: () => true
    }
  };

  const origUserRateLimiterModule = fs.existsSync(userRateLimiterPath) ? require.cache[userRateLimiterPath] : null;
  require.cache[userRateLimiterPath] = {
    id: userRateLimiterPath,
    filename: userRateLimiterPath,
    loaded: true,
    exports: {
      userRateLimiter: (_req, _res, next) => next(),
      authAttemptBucket: new Map(),
      pruneAuthBucket: () => {}
    }
  };

  let activeMockTransport = null;
  const ssrfPath = path.join(BACKEND_ROOT, 'services/iotSsrfGuard.js');
  const sensitiveRedirectHeaders = new Set([
    'authorization',
    'cookie',
    'x-api-key',
    'token',
    'access_token',
    'x-csrf-token',
    'proxy-authorization'
  ]);

  function makeTransportErr(message, code, statusCode) {
    const err = new Error(message);
    err.code = code;
    err.statusCode = statusCode;
    return err;
  }

  function sanitizeMockHeaders(rawHeaders) {
    const clean = {};
    if (!rawHeaders || typeof rawHeaders !== 'object') return clean;
    for (const [k, v] of Object.entries(rawHeaders)) {
      const key = String(k).replace(/[\r\n\0]+/g, '').trim();
      if (!key || v === undefined || v === null) continue;
      clean[key] = String(v).replace(/[\r\n\0]+/g, '');
    }
    return clean;
  }

  function stripSensitiveMockHeaders(headersObj) {
    const next = {};
    for (const [k, v] of Object.entries(headersObj)) {
      if (!sensitiveRedirectHeaders.has(k.toLowerCase())) {
        next[k] = v;
      }
    }
    return next;
  }

  function removeBodyMockHeaders(headersObj) {
    const next = {};
    for (const [k, v] of Object.entries(headersObj)) {
      const lower = k.toLowerCase();
      if (lower !== 'content-length' && lower !== 'content-type') {
        next[k] = v;
      }
    }
    return next;
  }

  function mapUrlWithHostMap(hostMap, rawUrl) {
    let parsed;
    try {
      parsed = new URL(String(rawUrl));
    } catch (_) {
      return null;
    }
    const targetBase = hostMap.get(parsed.hostname.toLowerCase());
    if (!targetBase) return null;
    return {
      parsed,
      localUrl: `${targetBase}${parsed.pathname}${parsed.search}`
    };
  }

  if (fs.existsSync(ssrfPath)) {
    const ssrfMod = require(ssrfPath);
    const origValidate = ssrfMod.__e2eOrigValidateOutboundUrl || ssrfMod.validateOutboundUrl;
    const origSafeFetch = ssrfMod.__e2eOrigSafeFetch || ssrfMod.safeFetch;
    ssrfMod.__e2eOrigValidateOutboundUrl = origValidate;
    ssrfMod.__e2eOrigSafeFetch = origSafeFetch;

    ssrfMod.validateOutboundUrl = async function delegatingValidate(rawUrl, options) {
      if (!activeMockTransport) {
        return origValidate.call(ssrfMod, rawUrl, options);
      }
      const mapped = mapUrlWithHostMap(activeMockTransport.hostMap, rawUrl);
      if (!mapped) {
        return origValidate.call(ssrfMod, rawUrl, options);
      }
      if (mapped.parsed.username || mapped.parsed.password) {
        throw makeTransportErr('Embedded credentials in outbound URL are prohibited', 'SSRF_BLOCKED', 400);
      }
      if (mapped.parsed.protocol !== 'https:' && mapped.parsed.protocol !== 'http:') {
        throw makeTransportErr('Outbound URL scheme must be HTTPS or HTTP', 'SSRF_BLOCKED', 400);
      }
      return {
        valid: true,
        parsedUrl: mapped.parsed,
        hostname: mapped.parsed.hostname.toLowerCase(),
        port: mapped.parsed.port ? Number(mapped.parsed.port) : (mapped.parsed.protocol === 'https:' ? 443 : 80),
        resolvedAddresses: [{ address: '127.0.0.1', family: 4 }],
        pinnedAddress: '127.0.0.1',
        family: 4
      };
    };

    ssrfMod.safeFetch = async function delegatingSafeFetch(rawUrl, fetchOpts = {}) {
      if (!activeMockTransport) {
        return origSafeFetch.call(ssrfMod, rawUrl, fetchOpts);
      }
      const initialMapped = mapUrlWithHostMap(activeMockTransport.hostMap, rawUrl);
      if (!initialMapped) {
        return origSafeFetch.call(ssrfMod, rawUrl, fetchOpts);
      }

      const maxRedirects = fetchOpts.maxRedirects !== undefined ? Math.max(0, Number(fetchOpts.maxRedirects)) : 2;
      const rejectRedirects = fetchOpts.rejectRedirects === true;
      const timeoutMs = Number(fetchOpts.timeoutMs) > 0 ? Number(fetchOpts.timeoutMs) : 12000;
      const maxBytes = Number(fetchOpts.maxBytes) > 0 ? Number(fetchOpts.maxBytes) : 2 * 1024 * 1024;

      let currentLogical = String(rawUrl);
      let currentMethod = String(fetchOpts.method || 'GET').trim().toUpperCase();
      let currentBody = fetchOpts.body !== undefined ? fetchOpts.body : null;
      let currentHeaders = sanitizeMockHeaders(fetchOpts.headers);

      for (let hop = 0; hop <= maxRedirects; hop++) {
        const mapped = mapUrlWithHostMap(activeMockTransport.hostMap, currentLogical);
        if (!mapped) {
          await origValidate.call(ssrfMod, currentLogical, fetchOpts);
          return origSafeFetch.call(ssrfMod, currentLogical, {
            ...fetchOpts,
            method: currentMethod,
            headers: currentHeaders,
            body: currentBody
          });
        }
        if (mapped.parsed.username || mapped.parsed.password) {
          throw makeTransportErr('Embedded credentials in outbound URL are prohibited', 'SSRF_BLOCKED', 400);
        }
        if (mapped.parsed.protocol !== 'https:' && mapped.parsed.protocol !== 'http:') {
          throw makeTransportErr('Outbound URL scheme must be HTTPS or HTTP', 'SSRF_BLOCKED', 400);
        }

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        let res;
        try {
          const reqInit = {
            method: currentMethod,
            headers: currentHeaders,
            redirect: 'manual',
            signal: controller.signal
          };
          if (currentBody !== null && currentBody !== undefined && currentMethod !== 'GET' && currentMethod !== 'HEAD') {
            reqInit.body = currentBody;
          }
          res = await fetch(mapped.localUrl, reqInit);
        } catch (err) {
          if (err && err.name === 'AbortError') {
            throw makeTransportErr('Outbound request timed out', 'REQUEST_TIMEOUT', 504);
          }
          throw err;
        } finally {
          clearTimeout(timer);
        }

        if (res.status === 301 || res.status === 302 || res.status === 303 || res.status === 307 || res.status === 308) {
          const location = res.headers.get('location');
          if (rejectRedirects || hop >= maxRedirects || !location) {
            throw makeTransportErr('Outbound redirect blocked by SSRF policy', 'SSRF_BLOCKED', 400);
          }
          let nextParsed;
          try {
            nextParsed = new URL(location, currentLogical);
          } catch (_) {
            throw makeTransportErr('Invalid redirect target URL', 'SSRF_BLOCKED', 400);
          }
          if (nextParsed.origin !== mapped.parsed.origin) {
            currentHeaders = stripSensitiveMockHeaders(currentHeaders);
          }
          if (res.status === 301 || res.status === 302 || res.status === 303) {
            currentMethod = 'GET';
            currentBody = null;
            currentHeaders = removeBodyMockHeaders(currentHeaders);
          }
          currentLogical = nextParsed.toString();
          continue;
        }

        const contentLenHeader = res.headers.get('content-length');
        if (contentLenHeader !== null && Number.isFinite(Number(contentLenHeader)) && Number(contentLenHeader) > maxBytes) {
          if (res.body && typeof res.body.cancel === 'function') {
            try { await res.body.cancel(); } catch (_) {}
          }
          throw makeTransportErr('Response exceeds maximum allowed size', 'RESPONSE_TOO_LARGE', 413);
        }

        const ab = await res.arrayBuffer();
        const bodyBuffer = Buffer.from(ab);
        if (bodyBuffer.length > maxBytes) {
          throw makeTransportErr('Response exceeds maximum allowed size', 'RESPONSE_TOO_LARGE', 413);
        }
        const headersObj = {};
        res.headers.forEach((val, key) => {
          headersObj[key.toLowerCase()] = val;
        });
        return {
          status: res.status,
          headers: headersObj,
          bodyBuffer,
          bodyText: bodyBuffer.toString('utf8'),
          finalUrl: currentLogical
        };
      }

      throw makeTransportErr('Too many redirects', 'SSRF_BLOCKED', 400);
    };
  }

  let app;
  try {
    ({ app } = require(path.join(BACKEND_ROOT, 'server')));
  } finally {
    if (origBuildHtmlModule) {
      require.cache[buildHtmlPath] = origBuildHtmlModule;
    } else {
      delete require.cache[buildHtmlPath];
    }
    if (origUserRateLimiterModule) {
      require.cache[userRateLimiterPath] = origUserRateLimiterModule;
    } else {
      delete require.cache[userRateLimiterPath];
    }
  }

  const httpServer = http.createServer(app);
  const port = await new Promise((resolve, reject) => {
    httpServer.once('error', reject);
    httpServer.listen(0, '127.0.0.1', () => resolve(httpServer.address().port));
  });

  const baseUrl = `http://127.0.0.1:${port}`;
  const sessionCache = new Map();

  async function apiRequest(method, urlPath, opts = {}) {
    const headers = {
      'User-Agent': DEFAULT_UA,
      ...(opts.headers || {})
    };
    if (opts.body !== undefined && !headers['Content-Type'] && !headers['content-type']) {
      headers['Content-Type'] = 'application/json';
    }
    if (opts.token) {
      headers['Authorization'] = `Bearer ${opts.token}`;
    }
    if (opts.cookieHeader) {
      headers['Cookie'] = opts.cookieHeader;
    }
    if (opts.csrfToken) {
      headers['X-CSRF-Token'] = opts.csrfToken;
    }
    if (opts.deviceToken) {
      headers['X-Device-Token'] = opts.deviceToken;
    }

    const fetchOpts = {
      method,
      headers,
      redirect: 'manual'
    };
    if (opts.body !== undefined) {
      fetchOpts.body = typeof opts.body === 'string' ? opts.body : JSON.stringify(opts.body);
    }

    const res = await fetch(`${baseUrl}${urlPath}`, fetchOpts);
    const rawText = await res.text();
    let json = null;
    try {
      json = rawText ? JSON.parse(rawText) : null;
    } catch (_) {
      json = null;
    }
    const setCookies = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
    const cookies = {};
    for (const sc of setCookies) {
      const pair = sc.split(';')[0];
      const eq = pair.indexOf('=');
      if (eq > 0) {
        cookies[pair.slice(0, eq).trim()] = pair.slice(eq + 1).trim();
      }
    }
    return {
      status: res.status,
      headers: res.headers,
      text: rawText,
      body: json,
      cookies,
      setCookies
    };
  }

  async function loginAccount(email, password) {
    if (sessionCache.has(email)) {
      return sessionCache.get(email);
    }
    const res = await apiRequest('POST', '/api/auth/login', {
      body: { email, password }
    });
    assert.strictEqual(res.status, 200, `Login failed for ${email}: status=${res.status} body=${res.text}`);
    assert.ok(res.body && res.body.token, `Missing token on login for ${email}`);
    const cookieParts = [];
    if (res.cookies.pb_admin_session) cookieParts.push(`pb_admin_session=${res.cookies.pb_admin_session}`);
    if (res.cookies.pb_csrf) cookieParts.push(`pb_csrf=${res.cookies.pb_csrf}`);
    const session = {
      token: res.body.token,
      user: res.body.user,
      cookies: res.cookies,
      cookieHeader: cookieParts.join('; '),
      csrfToken: res.cookies.pb_csrf || ''
    };
    sessionCache.set(email, session);
    return session;
  }

  async function loginAdmin() {
    return loginAccount('admin@tanbaocorp.vn', 'Tanbao@123');
  }

  async function loginFarmer10() {
    return loginAccount('farmer10@tanbaocorp.vn', 'Tanbao@123');
  }

  async function loginFarmer20() {
    return loginAccount('farmer20@tanbaocorp.vn', 'Tanbao@123');
  }

  function clearFarmCache(farmId) {
    try {
      const redisMod = require(path.join(BACKEND_ROOT, 'config/redis'));
      if (redisMod && typeof redisMod.delCache === 'function') {
        return redisMod.delCache(`farm_iot_${farmId}`);
      }
    } catch (_) {}
    return Promise.resolve();
  }

  async function clearFarmSensors(farmId) {
    if (dbPool && typeof dbPool.query === 'function') {
      await dbPool.query('DELETE FROM farm_iot_sensors WHERE farm_id = $1', [Number(farmId)]);
    }
    await clearFarmCache(farmId);
  }

  function resetMockDb() {
    if (usingMockDb && dbPool && typeof dbPool._reset === 'function') {
      dbPool._reset();
      sessionCache.clear();
    }
  }

  function getMockDbStore() {
    if (usingMockDb && dbPool && typeof dbPool._store === 'function') {
      return dbPool._store();
    }
    return null;
  }

  function withLocalMockTransport(mockBaseUrls, fn) {
    if (!fs.existsSync(ssrfPath)) {
      return Promise.resolve().then(fn);
    }
    const prevTransport = activeMockTransport;
    const hostMap = new Map([
      ['mock-axistech-html.tbsg.test', mockBaseUrls.axistechHtml],
      ['mock-tbsgagtech.tbsg.test', mockBaseUrls.tbsgagtech],
      ['mock-axisstream.tbsg.test', mockBaseUrls.axistechCloud],
      ['mock-xiaoma.tbsg.test', mockBaseUrls.xiaoma]
    ]);
    activeMockTransport = { hostMap };

    return Promise.resolve().then(fn).finally(() => {
      activeMockTransport = prevTransport;
    });
  }

  async function stop() {
    await new Promise((resolve) => httpServer.close(() => resolve()));
  }

  return {
    app,
    baseUrl,
    port,
    dbPool,
    usingMockDb,
    apiRequest,
    loginAdmin,
    loginFarmer10,
    loginFarmer20,
    clearFarmCache,
    clearFarmSensors,
    resetMockDb,
    getMockDbStore,
    withLocalMockTransport,
    stop
  };
}

function checkM1ToM5Readiness() {
  const checks = {
    m1_migration: fs.existsSync(path.join(BACKEND_ROOT, 'db/migrations/021_iot_module_integrations.sql')),
    m1_ssrf: fs.existsSync(path.join(BACKEND_ROOT, 'services/iotSsrfGuard.js')),
    m1_crypto: fs.existsSync(path.join(BACKEND_ROOT, 'services/iotModuleCrypto.js')),
    m2_normalizer: fs.existsSync(path.join(BACKEND_ROOT, 'services/iotNormalizer.js')),
    m2_pull: fs.existsSync(path.join(BACKEND_ROOT, 'services/iotPullService.js')),
    m2_routes: fs.existsSync(path.join(BACKEND_ROOT, 'routes/iotModules.js')),
    m3_admin_view: fs.existsSync(path.join(REPO_ROOT, 'frontend/admin/src/views/iot-modules.html')),
    m3_admin_js: fs.existsSync(path.join(REPO_ROOT, 'frontend/admin/js/iot-modules.js')),
    m4_user_empty_state: (() => {
      const p = path.join(REPO_ROOT, 'frontend/user/src/views/plants.html');
      return fs.existsSync(p) && fs.readFileSync(p, 'utf8').includes('Cần lắp đặt thiết bị mới có thể sử dụng');
    })(),
    m5_mobile_empty_state: (() => {
      const p = path.join(REPO_ROOT, 'mobile_app/lib/pages/user/user_farm_detail_page.dart');
      return fs.existsSync(p) && fs.readFileSync(p, 'utf8').includes('Cần lắp đặt thiết bị mới có thể sử dụng');
    })()
  };
  const milestones = {
    m1: checks.m1_migration && checks.m1_ssrf && checks.m1_crypto,
    m2: checks.m2_normalizer && checks.m2_pull && checks.m2_routes,
    m3: checks.m3_admin_view && checks.m3_admin_js,
    m4: checks.m4_user_empty_state,
    m5: checks.m5_mobile_empty_state
  };
  const missing = Object.entries(checks).filter(([, ok]) => !ok).map(([k]) => k);
  return {
    ready: missing.length === 0,
    checks,
    milestones,
    missing
  };
}

function makeTestCollector(options = {}) {
  const results = [];
  const readiness = options.readiness || null;
  const strictLive = options.strictLive !== false;
  const dryRun = options.dryRun === true;

  async function runCase(id, name, depsOrFn, maybeFn) {
    let milestones = [];
    let fn = depsOrFn;
    if (typeof depsOrFn !== 'function') {
      milestones = Array.isArray(depsOrFn)
        ? depsOrFn
        : (depsOrFn && Array.isArray(depsOrFn.milestones) ? depsOrFn.milestones : []);
      fn = maybeFn;
    }

    if (dryRun) {
      results.push({ id, name, milestones, status: 'DRY_RUN', ms: 0 });
      return;
    }

    if (!strictLive && readiness && readiness.milestones && milestones.length > 0) {
      const missingMilestones = milestones.filter((m) => !readiness.milestones[m]);
      if (missingMilestones.length > 0) {
        results.push({
          id,
          name,
          milestones,
          status: 'PENDING',
          ms: 0,
          missingMilestones
        });
        return;
      }
    }

    const start = Date.now();
    try {
      await fn();
      results.push({ id, name, milestones, status: 'PASS', ms: Date.now() - start });
    } catch (err) {
      results.push({
        id,
        name,
        milestones,
        status: 'FAIL',
        ms: Date.now() - start,
        error: err && err.message ? err.message : String(err)
      });
    }
  }
  return { results, runCase };
}

module.exports = {
  BACKEND_ROOT,
  REPO_ROOT,
  DEFAULT_UA,
  createMockPool,
  createTestHarness,
  checkM1ToM5Readiness,
  makeTestCollector
};
