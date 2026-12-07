const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const auth = require('../middleware/auth');
const admin = require('../middleware/admin');
const adminIpGuard = require('../middleware/adminIpGuard');
const { delCache } = require('../config/redis');
const { logAudit } = require('../services/auditLogger');
const iotSsrfGuard = require('../services/iotSsrfGuard');
const iotModuleCrypto = require('../services/iotModuleCrypto');
const iotPullService = require('../services/iotPullService');

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const ALLOWED_CHART_TYPES = new Set(['auto', 'none', 'linearea', 'line', 'column', 'columnline', 'pie', 'radar']);
const ALLOWED_ISO_GROUPS = new Set(['soil_multidepth', 'atmosphere', 'water', 'device_health', 'identity_time', 'other']);

function sanitizeChartConfig(rawConfig) {
  let list = rawConfig;
  if (typeof list === 'string') {
    try { list = JSON.parse(list); } catch (_) { list = []; }
  }
  if (!Array.isArray(list)) return [];
  const clean = [];
  for (const item of list) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const metricKey = String(item.metric_key || '').trim();
    if (!metricKey || DANGEROUS_KEYS.has(metricKey.toLowerCase()) || metricKey.length > 80) continue;
    const rawType = String(item.chart_type || 'auto').trim().toLowerCase();
    const chartType = ALLOWED_CHART_TYPES.has(rawType) ? rawType : 'auto';
    const title = String(item.title || '').trim().slice(0, 120);
    const labelVi = String(item.label_vi || '').trim().slice(0, 120);
    const rawGroup = String(item.iso_group || '').trim().toLowerCase();
    const isoGroup = ALLOWED_ISO_GROUPS.has(rawGroup) ? rawGroup : '';
    const entry = {
      metric_key: metricKey,
      chart_type: chartType
    };
    if (title) entry.title = title;
    if (labelVi) entry.label_vi = labelVi;
    if (isoGroup) entry.iso_group = isoGroup;
    if (typeof item.show_in_kpi === 'boolean') entry.show_in_kpi = item.show_in_kpi;
    if (typeof item.show_in_table === 'boolean') entry.show_in_table = item.show_in_table;
    clean.push(entry);
    if (clean.length >= 40) break;
  }
  return clean;
}

function sanitizeUidBindings(rawBindings) {
  let list = rawBindings;
  if (typeof list === 'string') {
    try { list = JSON.parse(list); } catch (_) { list = []; }
  }
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const clean = [];
  for (const item of list) {
    const rawUid = typeof item === 'string'
      ? item
      : (item && typeof item === 'object' && !Array.isArray(item) ? item.uid : '');
    const uid = String(rawUid || '').trim();
    if (!uid || uid.length < 2 || uid.length > 80) continue;
    if (DANGEROUS_KEYS.has(uid.toLowerCase()) || !/^[A-Za-z0-9_.:-]+$/.test(uid)) continue;
    const dedupeKey = uid.toLowerCase();
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    const label = item && typeof item === 'object' ? String(item.label || '').trim().slice(0, 120) : '';
    const active = item && typeof item === 'object' && item.active === false ? false : true;
    clean.push({ uid, label, active });
    if (clean.length >= 500) break;
  }
  return clean;
}

function classifyIsoFieldGroup(metricKey) {
  const k = String(metricKey || '').toLowerCase();
  if (/^soil_|^npk|moisture|salinity|^ph$|^ec$|_ec$/i.test(k)) return 'soil_multidepth';
  if (/water_|irrigation|flow|turbidity|dissolved/i.test(k)) return 'water';
  if (/battery|rssi|signal|voltage|power/i.test(k)) return 'device_health';
  if (/uid|device_id|mac|recorded_at|timestamp/i.test(k)) return 'identity_time';
  if (/air_|temp|humidity|pressure|wind|rain|precip|uv|solar|dew_point|delta_t|feels_like|cloud|fog/i.test(k)) return 'atmosphere';
  return 'other';
}

function suggestChartTypeForMetric(metricKey, isoGroup) {
  const k = String(metricKey || '').toLowerCase();
  if (isoGroup === 'soil_multidepth' || isoGroup === 'water') return 'linearea';
  if (isoGroup === 'device_health' || isoGroup === 'identity_time') return 'none';
  if (/rain|wind_speed|wind_gust/i.test(k)) return 'column';
  if (/wind_direction/i.test(k)) return 'radar';
  if (/air_temperature|dew_point/i.test(k)) return 'columnline';
  return 'line';
}

function buildIsoSchemaFromDiag(diag) {
  const readings = diag && Array.isArray(diag.preview_readings) ? diag.preview_readings : [];
  const fieldMap = new Map();
  for (const r of readings) {
    if (!r || typeof r !== 'object') continue;
    const metricKey = String(r.metric_key || '').trim();
    if (!metricKey || DANGEROUS_KEYS.has(metricKey.toLowerCase())) continue;
    let entry = fieldMap.get(metricKey);
    if (!entry) {
      const isoGroup = classifyIsoFieldGroup(metricKey);
      entry = {
        metric_key: metricKey,
        iso_group: isoGroup,
        unit: String(r.metric_unit || '').trim(),
        sample_value: r.metric_value !== undefined ? r.metric_value : null,
        depths: [],
        suggested_chart_type: suggestChartTypeForMetric(metricKey, isoGroup),
        suggested_show_in_kpi: isoGroup !== 'identity_time',
        suggested_show_in_table: isoGroup !== 'device_health' && isoGroup !== 'identity_time'
      };
      fieldMap.set(metricKey, entry);
    }
    const depth = Number(r.depth_level);
    if (Number.isFinite(depth) && depth > 0 && !entry.depths.includes(depth)) {
      entry.depths.push(depth);
      entry.depths.sort((a, b) => a - b);
    }
    if (!entry.unit && r.metric_unit) entry.unit = String(r.metric_unit).trim();
  }
  const fields = Array.from(fieldMap.values());
  const meta = diag && diag.device_meta && typeof diag.device_meta === 'object' ? diag.device_meta : {};
  const detectedUid = String(meta.external_id || meta.mac || meta.device_sn || '').trim();
  return {
    standard: 'ISO-19156/ISO-8601',
    total_fields: fields.length,
    fields,
    detected_uid: detectedUid || null
  };
}

router.use(auth, admin, adminIpGuard);

function parsePositiveInt(val) {
  const n = Number(val);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function sanitizeIncomingHeaders(rawHeaders) {
  const normalized = iotModuleCrypto.normalizeHeadersList(rawHeaders);
  return normalized.filter((h) => h && h.key && !DANGEROUS_KEYS.has(h.key.toLowerCase()) && !DANGEROUS_KEYS.has(h.key));
}

function decryptHeadersSafely(encryptedStr, farmId) {
  if (!encryptedStr || !farmId) return [];
  try {
    return sanitizeIncomingHeaders(iotModuleCrypto.decryptModuleHeaders(encryptedStr, farmId));
  } catch (_) {
    return [];
  }
}

function decryptBodySafely(encryptedStr, farmId) {
  if (!encryptedStr || !farmId) return '';
  try {
    return iotModuleCrypto.decryptRequestBody(encryptedStr, farmId);
  } catch (_) {
    return '';
  }
}

function toMaskedModule(row) {
  if (!row) return null;
  const decrypted = decryptHeadersSafely(row.headers_encrypted, row.farm_id);
  const headersMasked = iotModuleCrypto.maskHeadersPreview(decrypted);
  return {
    id: row.id,
    customer_id: row.customer_id || null,
    customer_name: row.customer_name || null,
    farm_id: row.farm_id,
    farm_name: row.farm_name || null,
    device_id: row.device_id || null,
    device_name: row.device_name,
    device_type: row.device_type || 'weather_station',
    vendor_name: row.vendor_name || '',
    vendor_logo_url: row.vendor_logo_url || '',
    protocol_preset: row.protocol_preset || 'custom',
    http_method: row.http_method || 'GET',
    api_page_url: row.api_page_url,
    telemetry_api_url: row.telemetry_api_url || '',
    headers_masked: headersMasked,
    has_request_body: Boolean(row.request_body_encrypted && String(row.request_body_encrypted).trim().length > 0),
    poll_interval_sec: Number(row.poll_interval_sec) || 300,
    render_mode: row.render_mode || 'AUTO',
    iframe_blocked: Boolean(row.iframe_blocked),
    last_response_type: row.last_response_type || '',
    last_http_status: row.last_http_status !== undefined ? row.last_http_status : null,
    last_error: row.last_error || '',
    last_pulled_at: row.last_pulled_at || null,
    is_active: row.is_active !== false,
    chart_config: sanitizeChartConfig(row.chart_config),
    uid_bindings: sanitizeUidBindings(row.uid_bindings),
    created_at: row.created_at || null,
    updated_at: row.updated_at || null
  };
}

function getClientIp(req) {
  if (adminIpGuard && typeof adminIpGuard.extractClientIp === 'function') {
    return adminIpGuard.extractClientIp(req);
  }
  return req.ip || null;
}

function getAppOrigin(req) {
  const proto = (req.headers['x-forwarded-proto'] || req.protocol || 'http').split(',')[0].trim();
  const host = req.get('host');
  if (!host) return null;
  return `${proto}://${host}`;
}

async function validateModuleUrls(payload) {
  const telemetryUrl = String(payload.telemetry_api_url || '').trim();
  const apiPageUrl = String(payload.api_page_url || '').trim() || telemetryUrl;
  if (!apiPageUrl) {
    const err = new Error('URL REST API hoặc API Page không được để trống.');
    err.statusCode = 400;
    err.code = 'INVALID_API_PAGE_URL';
    throw err;
  }
  await iotSsrfGuard.validateOutboundUrl(apiPageUrl);

  if (telemetryUrl) {
    await iotSsrfGuard.validateOutboundUrl(telemetryUrl);
  }

  const logoUrl = String(payload.vendor_logo_url || '').trim();
  if (logoUrl) {
    const lowerLogo = logoUrl.toLowerCase();
    if (lowerLogo.startsWith('//')) {
      const err = new Error('Logo URL không hợp lệ (không chấp nhận protocol-relative //).');
      err.statusCode = 400;
      err.code = 'INVALID_LOGO_URL';
      throw err;
    }
    if (lowerLogo.startsWith('http://') || lowerLogo.startsWith('https://')) {
      await iotSsrfGuard.validateOutboundUrl(logoUrl);
    } else if (!lowerLogo.startsWith('/')) {
      const err = new Error('Logo URL phải là đường dẫn hợp lệ (https:// hoặc /...).');
      err.statusCode = 400;
      err.code = 'INVALID_LOGO_URL';
      throw err;
    }
  }
  return { apiPageUrl, telemetryUrl };
}

async function verifyFarmAndCustomer(farmId, customerIdInput) {
  const farmRes = await pool.query(
    'SELECT id, user_id, created_by FROM farms WHERE id = $1 AND (is_deleted IS NOT TRUE) LIMIT 1',
    [farmId]
  );
  if (!farmRes.rows || farmRes.rows.length === 0) {
    return { ok: false, status: 404, code: 'FARM_NOT_FOUND', error: 'Không tìm thấy trang trại.' };
  }
  const farm = farmRes.rows[0];
  let resolvedCustomerId = farm.user_id || null;

  if (customerIdInput !== undefined && customerIdInput !== null && customerIdInput !== '') {
    const custId = parsePositiveInt(customerIdInput);
    if (!custId) {
      return { ok: false, status: 400, code: 'INVALID_CUSTOMER_ID', error: 'Mã khách hàng không hợp lệ.' };
    }
    let ownsFarm = Number(farm.user_id) === custId || Number(farm.created_by) === custId;
    if (!ownsFarm) {
      const userRes = await pool.query('SELECT id, farm_id FROM users WHERE id = $1 LIMIT 1', [custId]);
      if (userRes.rows && userRes.rows[0] && Number(userRes.rows[0].farm_id) === Number(farmId)) {
        ownsFarm = true;
      }
    }
    if (!ownsFarm) {
      return { ok: false, status: 400, code: 'CUSTOMER_FARM_MISMATCH', error: 'Trang trại không thuộc quyền sở hữu của khách hàng đã chọn.' };
    }
    resolvedCustomerId = custId;
  }

  return { ok: true, farm, customerId: resolvedCustomerId };
}

function mergeHeadersForUpdate(rawIncomingHeaders, existingHeaders) {
  if (rawIncomingHeaders === undefined) {
    return existingHeaders;
  }
  const existingMap = new Map();
  for (const entry of existingHeaders) {
    existingMap.set(entry.key.toLowerCase(), entry.value);
  }

  let list = [];
  if (Array.isArray(rawIncomingHeaders)) {
    list = rawIncomingHeaders;
  } else if (rawIncomingHeaders && typeof rawIncomingHeaders === 'object') {
    list = Object.entries(rawIncomingHeaders).map(([key, value]) => ({ key, value }));
  }

  const deduped = new Map();
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const rawKey = item.key !== undefined ? item.key : item.name;
    if (rawKey === undefined || rawKey === null) continue;
    const key = String(rawKey).replace(/[\r\n\0]+/g, '').trim();
    if (!key || DANGEROUS_KEYS.has(key.toLowerCase())) continue;

    const lower = key.toLowerCase();
    const valMissing = item.keep_existing === true || item.value === undefined || item.value === null || String(item.value).startsWith('••••');
    const resolvedValue = valMissing
      ? (existingMap.has(lower) ? existingMap.get(lower) : '')
      : String(item.value).replace(/[\r\n\0]+/g, '');

    deduped.delete(lower);
    deduped.set(lower, { key, value: resolvedValue });
  }
  return Array.from(deduped.values());
}

router.get('/customers', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT u.id, u.full_name, u.email, u.phone, u.role,
             f.id AS farm_id, f.name AS farm_name, f.area, f.latitude, f.longitude
      FROM users u
      LEFT JOIN farms f ON (f.user_id = u.id OR u.farm_id = f.id) AND (f.is_deleted IS NOT TRUE)
      WHERE u.role != 'admin'
      ORDER BY u.id ASC, f.id ASC
    `);
    const customerMap = new Map();
    for (const row of (result.rows || [])) {
      const uid = Number(row.id);
      if (!customerMap.has(uid)) {
        customerMap.set(uid, {
          id: row.id,
          full_name: row.full_name || '',
          email: row.email || '',
          phone: row.phone || '',
          farms: []
        });
      }
      if (row.farm_id) {
        const cust = customerMap.get(uid);
        if (!cust.farms.some((f) => Number(f.id) === Number(row.farm_id))) {
          cust.farms.push({
            id: row.farm_id,
            name: row.farm_name || '',
            area: row.area !== undefined ? row.area : null,
            latitude: row.latitude !== undefined ? row.latitude : null,
            longitude: row.longitude !== undefined ? row.longitude : null
          });
        }
      }
    }
    res.json({ success: true, customers: Array.from(customerMap.values()) });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Lỗi tải danh sách khách hàng và trang trại.' });
  }
});

router.get('/', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT m.*, f.name AS farm_name, u.full_name AS customer_name, u.email AS customer_email
      FROM farm_iot_modules m
      LEFT JOIN farms f ON f.id = m.farm_id
      LEFT JOIN users u ON u.id = COALESCE(m.customer_id, f.user_id)
      ORDER BY m.id DESC
    `);
    const modules = (result.rows || []).map(toMaskedModule);
    res.json({ success: true, modules });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Lỗi tải danh sách tích hợp module IoT.' });
  }
});

router.post('/', async (req, res) => {
  try {
    const body = req.body || {};
    const farmId = parsePositiveInt(body.farm_id);
    if (!farmId) {
      return res.status(400).json({ success: false, error: 'Mã trang trại không hợp lệ.', code: 'INVALID_FARM_ID' });
    }
    const deviceName = String(body.device_name || '').trim();
    if (!deviceName || deviceName.length > 160) {
      return res.status(400).json({ success: false, error: 'Tên thiết bị không hợp lệ (1-160 ký tự).', code: 'INVALID_DEVICE_NAME' });
    }
    const httpMethod = String(body.http_method || 'GET').trim().toUpperCase();
    if (httpMethod !== 'GET' && httpMethod !== 'POST') {
      return res.status(400).json({ success: false, error: 'HTTP method phải là GET hoặc POST.', code: 'INVALID_HTTP_METHOD' });
    }

    const ownership = await verifyFarmAndCustomer(farmId, body.customer_id);
    if (!ownership.ok) {
      return res.status(ownership.status).json({ success: false, error: ownership.error, code: ownership.code });
    }

    const { apiPageUrl, telemetryUrl } = await validateModuleUrls(body);

    const cleanHeaders = sanitizeIncomingHeaders(body.headers || []);
    const headersEncrypted = iotModuleCrypto.encryptModuleHeaders(cleanHeaders, farmId);
    const rawReqBody = body.request_body !== undefined && body.request_body !== null
      ? (typeof body.request_body === 'string' ? body.request_body : JSON.stringify(body.request_body))
      : '';
    const requestBodyEncrypted = iotModuleCrypto.encryptRequestBody(rawReqBody, farmId);

    const pollInterval = Math.min(86400, Math.max(15, parseInt(body.poll_interval_sec || '300', 10) || 300));
    const deviceId = parsePositiveInt(body.device_id);
    const isActive = body.is_active !== false;
    const chartConfig = sanitizeChartConfig(body.chart_config);
    const uidBindings = sanitizeUidBindings(body.uid_bindings);

    const insertRes = await pool.query(
      `INSERT INTO farm_iot_modules (
        customer_id, farm_id, device_id, device_name, device_type, vendor_name, vendor_logo_url,
        protocol_preset, http_method, api_page_url, telemetry_api_url,
        request_body_encrypted, headers_encrypted, poll_interval_sec, is_active, chart_config, uid_bindings, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16::jsonb, $17::jsonb, NOW(), NOW())
      RETURNING *`,
      [
        ownership.customerId,
        farmId,
        deviceId,
        deviceName,
        (String(body.device_type || 'weather_station').trim() || 'weather_station').slice(0, 80),
        String(body.vendor_name || '').trim().slice(0, 120),
        String(body.vendor_logo_url || '').trim(),
        (String(body.protocol_preset || 'custom').trim() || 'custom').slice(0, 40),
        httpMethod,
        apiPageUrl,
        telemetryUrl,
        requestBodyEncrypted,
        headersEncrypted,
        pollInterval,
        isActive,
        JSON.stringify(chartConfig),
        JSON.stringify(uidBindings)
      ]
    );

    const created = insertRes.rows[0];
    const masked = toMaskedModule(created);
    await delCache(`farm_iot_${farmId}`).catch(() => {});
    await logAudit({
      actionType: 'CREATE_IOT_MODULE',
      tableName: 'farm_iot_modules',
      recordId: created.id,
      userId: req.user ? req.user.id : null,
      newData: masked,
      ipAddress: getClientIp(req),
      notes: `Attached IoT module to farm ${farmId}`
    });

    res.status(201).json({ success: true, module: masked });
  } catch (err) {
    if (err && (err.code === 'SSRF_BLOCKED' || err.statusCode === 400 || err.code === '23503' || err.code === '22001')) {
      return res.status(400).json({ success: false, error: err.message, code: err.code || 'VALIDATION_ERROR' });
    }
    res.status(500).json({ success: false, error: 'Lỗi máy chủ khi tạo cấu hình module IoT.' });
  }
});

async function handleInspectConnection(req, res) {
  try {
    const body = req.body || {};
    const moduleId = parsePositiveInt(body.module_id);
    let existing = null;
    if (moduleId) {
      const exRes = await pool.query('SELECT * FROM farm_iot_modules WHERE id = $1 LIMIT 1', [moduleId]);
      if (exRes.rows && exRes.rows[0]) {
        existing = exRes.rows[0];
      }
    }

    const httpMethod = String(body.http_method || (existing && existing.http_method) || 'GET').trim().toUpperCase();
    if (httpMethod !== 'GET' && httpMethod !== 'POST') {
      return res.status(400).json({ success: false, ok: false, error: 'HTTP method phải là GET hoặc POST.', code: 'INVALID_HTTP_METHOD' });
    }

    const { apiPageUrl, telemetryUrl } = await validateModuleUrls({
      api_page_url: body.api_page_url !== undefined ? body.api_page_url : (existing ? existing.api_page_url : ''),
      telemetry_api_url: body.telemetry_api_url !== undefined ? body.telemetry_api_url : (existing ? existing.telemetry_api_url : ''),
      vendor_logo_url: body.vendor_logo_url
    });

    const existingHeaders = existing ? decryptHeadersSafely(existing.headers_encrypted, existing.farm_id) : [];
    const mergedHeaders = body.headers !== undefined
      ? mergeHeadersForUpdate(body.headers, existingHeaders)
      : existingHeaders;

    const rawRequestBody = body.request_body !== undefined
      ? body.request_body
      : (existing ? decryptBodySafely(existing.request_body_encrypted, existing.farm_id) : '');

    const diag = await iotPullService.testModuleConnection({
      http_method: httpMethod,
      api_page_url: apiPageUrl,
      telemetry_api_url: telemetryUrl,
      protocol_preset: body.protocol_preset || (existing && existing.protocol_preset) || 'custom',
      device_name: body.device_name || (existing && existing.device_name) || null,
      device_type: body.device_type || (existing && existing.device_type) || null,
      vendor_name: body.vendor_name || (existing && existing.vendor_name) || null,
      vendor_logo_url: body.vendor_logo_url || (existing && existing.vendor_logo_url) || null,
      headers: mergedHeaders,
      request_body: rawRequestBody
    }, { appOrigin: getAppOrigin(req) });

    res.json({
      ...diag,
      iso_schema: buildIsoSchemaFromDiag(diag)
    });
  } catch (err) {
    if (err && (err.code === 'SSRF_BLOCKED' || err.statusCode === 400)) {
      return res.status(400).json({
        success: false,
        ok: false,
        http_status: 400,
        response_kind: 'ERROR',
        render_mode: 'NONE',
        iframe_allowed: false,
        iframe_blocked: false,
        block_reason: err.code || 'VALIDATION_ERROR',
        preview_metrics_count: 0,
        preview_readings: [],
        diagnostic_message: err.message,
        error: err.message,
        code: err.code || 'VALIDATION_ERROR'
      });
    }
    res.status(500).json({ success: false, ok: false, error: 'Lỗi kiểm tra kết nối API module IoT.' });
  }
}

router.post('/test-connection', handleInspectConnection);
router.post('/inspect', handleInspectConnection);

router.post('/:id/test', async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ success: false, ok: false, error: 'ID module không hợp lệ.' });
    }
    const existingRes = await pool.query('SELECT * FROM farm_iot_modules WHERE id = $1 LIMIT 1', [id]);
    if (!existingRes.rows || existingRes.rows.length === 0) {
      return res.status(404).json({ success: false, ok: false, error: 'Không tìm thấy module IoT.' });
    }
    const existing = existingRes.rows[0];
    const body = req.body || {};

    const apiPageUrl = String(body.api_page_url !== undefined ? body.api_page_url : existing.api_page_url).trim();
    const telemetryApiUrl = String(body.telemetry_api_url !== undefined ? body.telemetry_api_url : (existing.telemetry_api_url || '')).trim();
    const httpMethod = String(body.http_method || existing.http_method || 'GET').trim().toUpperCase();
    if (httpMethod !== 'GET' && httpMethod !== 'POST') {
      return res.status(400).json({ success: false, ok: false, error: 'HTTP method phải là GET hoặc POST.', code: 'INVALID_HTTP_METHOD' });
    }

    await validateModuleUrls({
      api_page_url: apiPageUrl,
      telemetry_api_url: telemetryApiUrl,
      vendor_logo_url: body.vendor_logo_url
    });

    const existingHeaders = decryptHeadersSafely(existing.headers_encrypted, existing.farm_id);
    const mergedHeaders = body.headers !== undefined
      ? mergeHeadersForUpdate(body.headers, existingHeaders)
      : existingHeaders;
    const rawRequestBody = body.request_body !== undefined
      ? body.request_body
      : decryptBodySafely(existing.request_body_encrypted, existing.farm_id);

    const diag = await iotPullService.testModuleConnection({
      ...existing,
      http_method: httpMethod,
      api_page_url: apiPageUrl,
      telemetry_api_url: telemetryApiUrl,
      protocol_preset: body.protocol_preset || existing.protocol_preset,
      headers: mergedHeaders,
      request_body: rawRequestBody
    }, { appOrigin: getAppOrigin(req) });

    res.json(diag);
  } catch (err) {
    if (err && (err.code === 'SSRF_BLOCKED' || err.statusCode === 400)) {
      return res.status(400).json({
        success: false,
        ok: false,
        http_status: 400,
        response_kind: 'ERROR',
        render_mode: 'NONE',
        iframe_allowed: false,
        iframe_blocked: false,
        block_reason: err.code || 'VALIDATION_ERROR',
        preview_metrics_count: 0,
        preview_readings: [],
        diagnostic_message: err.message,
        error: err.message,
        code: err.code || 'VALIDATION_ERROR'
      });
    }
    res.status(500).json({ success: false, ok: false, error: 'Lỗi kiểm tra kết nối module IoT.' });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ success: false, error: 'ID module không hợp lệ.' });
    }
    const existingRes = await pool.query('SELECT * FROM farm_iot_modules WHERE id = $1 LIMIT 1', [id]);
    if (!existingRes.rows || existingRes.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Không tìm thấy module IoT.' });
    }
    const existing = existingRes.rows[0];
    const body = req.body || {};

    const nextFarmId = body.farm_id !== undefined ? parsePositiveInt(body.farm_id) : Number(existing.farm_id);
    if (!nextFarmId) {
      return res.status(400).json({ success: false, error: 'Mã trang trại không hợp lệ.', code: 'INVALID_FARM_ID' });
    }

    const ownership = await verifyFarmAndCustomer(
      nextFarmId,
      body.customer_id !== undefined ? body.customer_id : existing.customer_id
    );
    if (!ownership.ok) {
      return res.status(ownership.status).json({ success: false, error: ownership.error, code: ownership.code });
    }

    const nextDeviceName = body.device_name !== undefined ? String(body.device_name || '').trim() : existing.device_name;
    if (!nextDeviceName || nextDeviceName.length > 160) {
      return res.status(400).json({ success: false, error: 'Tên thiết bị không hợp lệ (1-160 ký tự).', code: 'INVALID_DEVICE_NAME' });
    }

    const nextHttpMethod = body.http_method !== undefined
      ? String(body.http_method || '').trim().toUpperCase()
      : existing.http_method;
    if (nextHttpMethod !== 'GET' && nextHttpMethod !== 'POST') {
      return res.status(400).json({ success: false, error: 'HTTP method phải là GET hoặc POST.', code: 'INVALID_HTTP_METHOD' });
    }

    const rawNextApiPageUrl = body.api_page_url !== undefined ? String(body.api_page_url || '').trim() : existing.api_page_url;
    const rawNextTelemetryUrl = body.telemetry_api_url !== undefined ? String(body.telemetry_api_url || '').trim() : (existing.telemetry_api_url || '');
    const nextLogoUrl = body.vendor_logo_url !== undefined ? String(body.vendor_logo_url || '').trim() : (existing.vendor_logo_url || '');

    const { apiPageUrl: nextApiPageUrl, telemetryUrl: nextTelemetryUrl } = await validateModuleUrls({
      api_page_url: rawNextApiPageUrl,
      telemetry_api_url: rawNextTelemetryUrl,
      vendor_logo_url: nextLogoUrl
    });

    const existingHeaders = decryptHeadersSafely(existing.headers_encrypted, existing.farm_id);
    let nextHeadersEncrypted = existing.headers_encrypted || '';
    if (body.headers !== undefined) {
      const mergedHeaders = mergeHeadersForUpdate(body.headers, existingHeaders);
      nextHeadersEncrypted = iotModuleCrypto.encryptModuleHeaders(mergedHeaders, nextFarmId);
    } else if (nextFarmId !== Number(existing.farm_id) && existingHeaders.length > 0) {
      nextHeadersEncrypted = iotModuleCrypto.encryptModuleHeaders(existingHeaders, nextFarmId);
    }

    let nextBodyEncrypted = existing.request_body_encrypted || '';
    if (body.request_body !== undefined) {
      const rawBody = body.request_body !== null
        ? (typeof body.request_body === 'string' ? body.request_body : JSON.stringify(body.request_body))
        : '';
      nextBodyEncrypted = iotModuleCrypto.encryptRequestBody(rawBody, nextFarmId);
    } else if (nextFarmId !== Number(existing.farm_id) && nextBodyEncrypted) {
      const oldBody = decryptBodySafely(existing.request_body_encrypted, existing.farm_id);
      nextBodyEncrypted = iotModuleCrypto.encryptRequestBody(oldBody, nextFarmId);
    }

    const nextPollInterval = body.poll_interval_sec !== undefined
      ? Math.min(86400, Math.max(15, parseInt(body.poll_interval_sec, 10) || 300))
      : (Number(existing.poll_interval_sec) || 300);

    const nextChartConfig = body.chart_config !== undefined
      ? sanitizeChartConfig(body.chart_config)
      : sanitizeChartConfig(existing.chart_config);

    const nextUidBindings = body.uid_bindings !== undefined
      ? sanitizeUidBindings(body.uid_bindings)
      : sanitizeUidBindings(existing.uid_bindings);

    const updRes = await pool.query(
      `UPDATE farm_iot_modules
       SET customer_id = $1,
           farm_id = $2,
           device_id = $3,
           device_name = $4,
           device_type = $5,
           vendor_name = $6,
           vendor_logo_url = $7,
           protocol_preset = $8,
           http_method = $9,
           api_page_url = $10,
           telemetry_api_url = $11,
           request_body_encrypted = $12,
           headers_encrypted = $13,
           poll_interval_sec = $14,
           is_active = $15,
           chart_config = $16::jsonb,
           uid_bindings = $17::jsonb,
           updated_at = NOW()
       WHERE id = $18
       RETURNING *`,
      [
        ownership.customerId,
        nextFarmId,
        body.device_id !== undefined ? parsePositiveInt(body.device_id) : existing.device_id,
        nextDeviceName,
        (body.device_type !== undefined ? (String(body.device_type || '').trim() || 'weather_station') : (existing.device_type || 'weather_station')).slice(0, 80),
        (body.vendor_name !== undefined ? String(body.vendor_name || '').trim() : (existing.vendor_name || '')).slice(0, 120),
        nextLogoUrl,
        (body.protocol_preset !== undefined ? (String(body.protocol_preset || '').trim() || 'custom') : (existing.protocol_preset || 'custom')).slice(0, 40),
        nextHttpMethod,
        nextApiPageUrl,
        nextTelemetryUrl,
        nextBodyEncrypted,
        nextHeadersEncrypted,
        nextPollInterval,
        body.is_active !== undefined ? Boolean(body.is_active) : existing.is_active,
        JSON.stringify(nextChartConfig),
        JSON.stringify(nextUidBindings),
        id
      ]
    );

    const updated = updRes.rows[0];
    if (updated.is_active === false || nextFarmId !== Number(existing.farm_id)) {
      try {
        const remaining = await pool.query(
          'SELECT id FROM farm_iot_modules WHERE farm_id = $1 AND is_active = true AND id <> $2 LIMIT 1',
          [existing.farm_id, id]
        );
        if (!remaining.rows || remaining.rows.length === 0) {
          await pool.query(
            'DELETE FROM farm_iot_sensors WHERE farm_id = $1 AND source_module_id = $2',
            [existing.farm_id, id]
          );
        }
      } catch (_) {}
    }

    const masked = toMaskedModule(updated);
    await delCache(`farm_iot_${existing.farm_id}`).catch(() => {});
    await delCache(`farm_iot_${nextFarmId}`).catch(() => {});

    await logAudit({
      actionType: 'UPDATE_IOT_MODULE',
      tableName: 'farm_iot_modules',
      recordId: id,
      userId: req.user ? req.user.id : null,
      oldData: toMaskedModule(existing),
      newData: masked,
      ipAddress: getClientIp(req),
      notes: `Updated IoT module ${id}`
    });

    res.json({ success: true, module: masked });
  } catch (err) {
    if (err && (err.code === 'SSRF_BLOCKED' || err.statusCode === 400 || err.code === '23503' || err.code === '22001')) {
      return res.status(400).json({ success: false, error: err.message, code: err.code || 'VALIDATION_ERROR' });
    }
    res.status(500).json({ success: false, error: 'Lỗi máy chủ khi cập nhật module IoT.' });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ success: false, error: 'ID module không hợp lệ.' });
    }
    const existingRes = await pool.query('SELECT * FROM farm_iot_modules WHERE id = $1 LIMIT 1', [id]);
    if (!existingRes.rows || existingRes.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Không tìm thấy module IoT.' });
    }
    const targetMod = existingRes.rows[0];

    try {
      const remaining = await pool.query(
        'SELECT id FROM farm_iot_modules WHERE farm_id = $1 AND is_active = true AND id <> $2 LIMIT 1',
        [targetMod.farm_id, id]
      );
      if (!remaining.rows || remaining.rows.length === 0) {
        await pool.query(
          'DELETE FROM farm_iot_sensors WHERE farm_id = $1 AND source_module_id = $2',
          [targetMod.farm_id, id]
        );
      }
    } catch (_) {}

    const delRes = await pool.query('DELETE FROM farm_iot_modules WHERE id = $1 RETURNING *', [id]);
    if (!delRes.rows || delRes.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Không tìm thấy module IoT.' });
    }
    const deleted = delRes.rows[0];

    await delCache(`farm_iot_${deleted.farm_id}`).catch(() => {});
    await logAudit({
      actionType: 'DELETE_IOT_MODULE',
      tableName: 'farm_iot_modules',
      recordId: id,
      userId: req.user ? req.user.id : null,
      oldData: toMaskedModule(deleted),
      ipAddress: getClientIp(req),
      notes: `Deleted IoT module ${id} from farm ${deleted.farm_id}`
    });

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Lỗi máy chủ khi xóa module IoT.' });
  }
});

router.post('/:id/import-uids', async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ success: false, error: 'ID module không hợp lệ.' });
    }
    const existingRes = await pool.query('SELECT * FROM farm_iot_modules WHERE id = $1 LIMIT 1', [id]);
    if (!existingRes.rows || existingRes.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Không tìm thấy module IoT.' });
    }
    const existing = existingRes.rows[0];
    const body = req.body || {};
    const mode = String(body.mode || 'merge').trim().toLowerCase() === 'replace' ? 'replace' : 'merge';
    const rawUids = Array.isArray(body.uids) ? body.uids : [];
    const current = mode === 'replace' ? [] : sanitizeUidBindings(existing.uid_bindings);
    const merged = sanitizeUidBindings([...current, ...rawUids]);

    const updRes = await pool.query(
      'UPDATE farm_iot_modules SET uid_bindings = $1::jsonb, updated_at = NOW() WHERE id = $2 RETURNING *',
      [JSON.stringify(merged), id]
    );
    const updated = updRes.rows[0];
    await delCache(`farm_iot_${updated.farm_id}`).catch(() => {});
    await logAudit({
      actionType: 'IMPORT_IOT_UID_BINDINGS',
      tableName: 'farm_iot_modules',
      recordId: id,
      userId: req.user ? req.user.id : null,
      newData: { mode, count: merged.length },
      ipAddress: getClientIp(req),
      notes: `Imported ${merged.length} UID bindings for IoT module ${id}`
    });
    res.json({
      success: true,
      uid_bindings: sanitizeUidBindings(updated.uid_bindings),
      total: merged.length
    });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Lỗi máy chủ khi import danh sách UID.' });
  }
});

module.exports = router;
