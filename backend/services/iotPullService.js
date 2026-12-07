const iotSsrfGuard = require('./iotSsrfGuard');
const iotModuleCrypto = require('./iotModuleCrypto');
const iotNormalizer = require('./iotNormalizer');
const { singleflight } = require('./singleflight');
const pool = require('../config/db');
const { delCache } = require('../config/redis');

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

let schedulerTimer = null;

function sanitizeHeaderEntries(headersList) {
  const normalized = iotModuleCrypto.normalizeHeadersList(headersList);
  return normalized.filter((entry) => entry && entry.key && !DANGEROUS_KEYS.has(entry.key.toLowerCase()) && !DANGEROUS_KEYS.has(entry.key));
}

function buildSafeHeadersObject(headersList) {
  const out = {};
  for (const entry of sanitizeHeaderEntries(headersList)) {
    out[entry.key] = entry.value;
  }
  return out;
}

function extractSecretValues(headersList, rawBody) {
  const secrets = [];
  const pushVal = (v) => {
    if (v === undefined || v === null) return;
    const str = String(v);
    if (str.length > 0) secrets.push(str);
  };
  for (const entry of sanitizeHeaderEntries(headersList)) {
    if (!entry.value) continue;
    const val = String(entry.value);
    pushVal(val);
    const schemeMatch = /^(?:Bearer|Basic|Token|ApiKey|Digest)\s+(.+)$/i.exec(val.trim());
    if (schemeMatch && schemeMatch[1]) {
      const bare = schemeMatch[1].trim();
      pushVal(bare);
    }
    if (entry.key && entry.key.toLowerCase() === 'cookie') {
      for (const pair of val.split(';')) {
        const eqIdx = pair.indexOf('=');
        if (eqIdx > 0) {
          let subVal = pair.slice(eqIdx + 1).trim();
          if (subVal.length >= 2 && subVal.startsWith('"') && subVal.endsWith('"')) {
            subVal = subVal.slice(1, -1);
          }
          if (subVal.length >= 4) {
            pushVal(subVal);
            try {
              const decoded = decodeURIComponent(subVal);
              if (decoded && decoded.length >= 4) pushVal(decoded);
            } catch (_) {}
          }
        }
      }
    }
  }
  if (rawBody !== undefined && rawBody !== null && String(rawBody).length > 0) {
    const bodyStr = typeof rawBody === 'string' ? rawBody : JSON.stringify(rawBody);
    pushVal(bodyStr);
    let parsedAsJson = false;
    try {
      const parsed = JSON.parse(bodyStr);
      parsedAsJson = true;
      const walk = (v) => {
        if (typeof v === 'string' && v.length >= 4) secrets.push(v);
        else if (typeof v === 'number' && String(v).length >= 4) secrets.push(String(v));
        else if (Array.isArray(v)) v.forEach(walk);
        else if (v && typeof v === 'object') {
          for (const k of Object.keys(v)) {
            if (!DANGEROUS_KEYS.has(k)) walk(v[k]);
          }
        }
      };
      walk(parsed);
    } catch (_) {}
    if (!parsedAsJson && bodyStr.includes('=')) {
      try {
        const params = new URLSearchParams(bodyStr);
        for (const [, val] of params.entries()) {
          if (val && val.length >= 4) pushVal(val);
        }
      } catch (_) {}
      for (const pair of bodyStr.split('&')) {
        const eqIdx = pair.indexOf('=');
        if (eqIdx > 0) {
          const rawVal = pair.slice(eqIdx + 1).trim();
          if (rawVal && rawVal.length >= 4) {
            pushVal(rawVal);
            try {
              const decoded = decodeURIComponent(rawVal.replace(/\+/g, ' '));
              if (decoded && decoded.length >= 4) pushVal(decoded);
            } catch (_) {}
          }
        }
      }
    }
  }
  return secrets;
}

function deriveTbsgCompanionJsonUrl(pageUrl) {
  try {
    const u = new URL(String(pageUrl));
    const m = /^(.*)\/tbsgagtech\/v1\/modules\/(devices|forecast)\/([^/?#]+)\/?$/i.exec(u.pathname);
    if (!m) return null;
    const prefix = m[1] || '';
    const kind = m[2].toLowerCase();
    const token = m[3];
    u.pathname = `${prefix}/api/tbsgagtech/v1/modules/${kind}/${token}`;
    u.searchParams.delete('embed');
    return u.toString();
  } catch (_) {
    return null;
  }
}

function parseOriginSafe(rawUrl) {
  if (!rawUrl) return null;
  try {
    return new URL(String(rawUrl)).origin;
  } catch (_) {
    return null;
  }
}

function matchesCspAncestorSource(src, appParsed, targetParsed) {
  if (!src || !appParsed) return false;
  const appProto = appParsed.protocol.toLowerCase();
  const appHost = appParsed.hostname.toLowerCase();
  const defaultPort = appProto === 'https:' ? '443' : '80';
  const appPort = appParsed.port || defaultPort;

  if (src === "'self'") {
    return Boolean(targetParsed && targetParsed.origin.toLowerCase() === appParsed.origin.toLowerCase());
  }
  if (src === 'https:' || src === 'http:') {
    return appProto === src;
  }

  let rest = src;
  let srcScheme = null;
  const schemeIdx = rest.indexOf('://');
  if (schemeIdx > 0) {
    srcScheme = rest.slice(0, schemeIdx + 1).toLowerCase();
    rest = rest.slice(schemeIdx + 3);
  }
  if (srcScheme && srcScheme !== appProto) {
    return false;
  }
  if (!srcScheme && targetParsed && targetParsed.protocol.toLowerCase() === 'https:' && appProto === 'http:') {
    return false;
  }

  const slashIdx = rest.indexOf('/');
  if (slashIdx >= 0) {
    rest = rest.slice(0, slashIdx);
  }
  if (!rest) return false;

  let hostPattern = rest;
  let srcPort = null;
  const colonIdx = rest.lastIndexOf(':');
  if (colonIdx > 0 && !rest.endsWith(']')) {
    hostPattern = rest.slice(0, colonIdx);
    srcPort = rest.slice(colonIdx + 1);
  }
  if (srcPort !== null && srcPort !== '*') {
    if (srcPort !== appPort) return false;
  } else if (srcPort === null && appParsed.port && appParsed.port !== defaultPort) {
    return false;
  }

  hostPattern = hostPattern.toLowerCase();
  if (hostPattern === appHost) {
    return true;
  }
  if (hostPattern.startsWith('*.')) {
    const suffix = hostPattern.slice(1);
    return appHost.endsWith(suffix) && appHost.length > suffix.length;
  }
  return false;
}

function evaluateFramingHeaders(headers, targetUrl, appOrigin) {
  const h = headers && typeof headers === 'object' ? headers : {};
  let targetParsed = null;
  try {
    targetParsed = new URL(String(targetUrl));
  } catch (_) {}

  const effectiveAppOrigin = parseOriginSafe(appOrigin || process.env.APP_URL || process.env.PUBLIC_APP_URL || '');
  if (effectiveAppOrigin && effectiveAppOrigin.startsWith('https:') && targetParsed && targetParsed.protocol === 'http:') {
    return { blocked: true, reason: 'MIXED_CONTENT_HTTP' };
  }

  const xfoRaw = String(h['x-frame-options'] || '').trim();
  if (xfoRaw) {
    const tokens = xfoRaw.split(/[,;]/).map((t) => t.trim().toUpperCase()).filter(Boolean);
    if (tokens.includes('DENY')) {
      return { blocked: true, reason: 'X_FRAME_OPTIONS_DENY' };
    }
    if (tokens.includes('SAMEORIGIN')) {
      if (!effectiveAppOrigin || !targetParsed || targetParsed.origin !== effectiveAppOrigin) {
        return { blocked: true, reason: 'X_FRAME_OPTIONS_SAMEORIGIN' };
      }
    }
    for (const token of tokens) {
      if (token.startsWith('ALLOW-FROM')) {
        const allowTarget = token.replace(/^ALLOW-FROM(?:\s+|=)/i, '').trim();
        const allowOrigin = parseOriginSafe(allowTarget);
        if (!effectiveAppOrigin || !allowOrigin || allowOrigin.toLowerCase() !== effectiveAppOrigin.toLowerCase()) {
          return { blocked: true, reason: 'X_FRAME_OPTIONS_ALLOW_FROM' };
        }
      }
    }
  }

  const cspRaw = String(h['content-security-policy'] || '').trim();
  if (cspRaw) {
    const policies = cspRaw.split(',').map((p) => p.trim()).filter(Boolean);
    for (const policy of policies) {
      const directives = policy.split(';').map((d) => d.trim()).filter(Boolean);
      for (const dir of directives) {
        const parts = dir.split(/\s+/).filter(Boolean);
        if (parts.length === 0) continue;
        if (parts[0].toLowerCase() !== 'frame-ancestors') continue;
        const sources = parts.slice(1).map((s) => s.toLowerCase());
        if (sources.includes("'none'") || sources.length === 0) {
          return { blocked: true, reason: 'CSP_FRAME_ANCESTORS' };
        }
        if (sources.includes('*')) {
          continue;
        }
        let matched = false;
        if (effectiveAppOrigin) {
          const appParsed = new URL(effectiveAppOrigin);
          for (const src of sources) {
            if (matchesCspAncestorSource(src, appParsed, targetParsed)) {
              matched = true;
              break;
            }
          }
        }
        if (!matched) {
          return { blocked: true, reason: 'CSP_FRAME_ANCESTORS' };
        }
      }
    }
  }

  return { blocked: false, reason: null };
}

function classifyResponseKind(headers, bodyText) {
  const ct = String((headers && headers['content-type']) || '').toLowerCase();
  const trimmed = String(bodyText || '').trim();

  if (ct.includes('application/json') || ct.includes('+json')) {
    return { kind: 'JSON', contentType: ct || 'application/json' };
  }
  if (ct.includes('text/html') || ct.includes('application/xhtml+xml')) {
    return { kind: 'HTML', contentType: ct || 'text/html' };
  }
  if (trimmed.startsWith('<!doctype') || trimmed.startsWith('<html') || trimmed.startsWith('<head') || trimmed.startsWith('<body')) {
    return { kind: 'HTML', contentType: ct || 'text/html' };
  }
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      JSON.parse(trimmed);
      return { kind: 'JSON', contentType: ct || 'application/json' };
    } catch (_) {}
  }
  return { kind: 'ERROR', contentType: ct || 'application/octet-stream' };
}

function buildDeviceMetaSeed(moduleConfig) {
  return {
    deviceName: moduleConfig.device_name || null,
    deviceType: moduleConfig.device_type || null,
    vendorName: moduleConfig.vendor_name || null,
    vendorLogoUrl: moduleConfig.vendor_logo_url || null,
    protocolPreset: moduleConfig.protocol_preset || 'custom'
  };
}

function extractMetricRowsWithLatestPoint(doc, fallbackMetric) {
  if (!doc || typeof doc !== 'object') return [];
  const chart = doc.chart && typeof doc.chart === 'object' ? doc.chart : {};
  const table = doc.table && typeof doc.table === 'object' ? doc.table : {};
  const metricName = String(chart.metric || fallbackMetric || '').trim();
  const baseRows = Array.isArray(table.rows) ? table.rows.filter((r) => r && typeof r === 'object') : [];
  const rows = baseRows.map((r) => ({
    ...r,
    metric: r.metric || metricName || undefined,
    unit: r.unit || table.unit || chart.unit || ''
  }));
  rows.sort((a, b) => {
    const ta = Date.parse(a.timestamp_utc || a.time_utc || '') || 0;
    const tb = Date.parse(b.timestamp_utc || b.time_utc || '') || 0;
    return ta - tb;
  });
  const points = Array.isArray(chart.points) ? chart.points : [];
  if (points.length > 0 && metricName) {
    const lastPt = points[points.length - 1];
    if (lastPt && typeof lastPt === 'object' && lastPt.v !== undefined && lastPt.v !== null) {
      const ptTs = lastPt.t || lastPt.timestamp_utc || lastPt.time_utc || null;
      const ptMs = ptTs ? Date.parse(ptTs) : 0;
      const newestRowMs = rows.length > 0 ? (Date.parse(rows[rows.length - 1].timestamp_utc || rows[rows.length - 1].time_utc || '') || 0) : 0;
      if (!rows.length || (Number.isFinite(ptMs) && ptMs > newestRowMs)) {
        rows.push({
          metric: metricName,
          value: lastPt.v,
          unit: (rows[0] && rows[0].unit) || table.unit || chart.unit || '',
          timestamp_utc: ptTs
        });
      }
    }
  }
  return rows;
}

async function enrichTbsgMultiMetrics(parsed, baseUrl, headersObj, rejectRedirects) {
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.available_metrics)) {
    return parsed;
  }
  const firstMetric = parsed.chart && parsed.chart.metric ? String(parsed.chart.metric).trim() : null;
  const mergedRows = extractMetricRowsWithLatestPoint(parsed, firstMetric);
  const extraMetrics = parsed.available_metrics
    .map((m) => String(m || '').trim())
    .filter((m) => m && m !== firstMetric && !DANGEROUS_KEYS.has(m))
    .slice(0, 24);

  if (extraMetrics.length > 0 && baseUrl) {
    const results = await Promise.allSettled(
      extraMetrics.map(async (metricName) => {
        const u = new URL(String(baseUrl));
        u.searchParams.set('metric', metricName);
        const subResp = await iotSsrfGuard.safeFetch(u.toString(), {
          method: 'GET',
          headers: headersObj,
          rejectRedirects
        });
        if (subResp.status < 200 || subResp.status >= 300) return [];
        const subDoc = JSON.parse(subResp.bodyText);
        return extractMetricRowsWithLatestPoint(subDoc, metricName);
      })
    );
    for (const r of results) {
      if (r.status === 'fulfilled' && Array.isArray(r.value) && r.value.length > 0) {
        mergedRows.push(...r.value);
      }
    }
  }

  return {
    ...parsed,
    table: {
      ...(parsed.table && typeof parsed.table === 'object' ? parsed.table : {}),
      rows: mergedRows
    }
  };
}

async function fetchCompanionTelemetry(companionUrl, headersObj, rejectRedirects, normOpts, secrets) {
  try {
    const resp = await iotSsrfGuard.safeFetch(companionUrl, {
      method: 'GET',
      headers: headersObj,
      rejectRedirects
    });
    if (resp.status < 200 || resp.status >= 300) {
      return null;
    }
    const rawParsed = JSON.parse(resp.bodyText);
    const parsed = await enrichTbsgMultiMetrics(rawParsed, companionUrl, headersObj, rejectRedirects);
    return iotNormalizer.normalizePayload(parsed, normOpts);
  } catch (err) {
    const safeMsg = iotModuleCrypto.redactSecrets(err && err.message ? err.message : 'COMPANION_FETCH_ERROR', secrets);
    return { _companionError: safeMsg };
  }
}

async function executeAndInspect(moduleConfig, options = {}) {
  const startedAt = Date.now();
  const method = String(moduleConfig.http_method || 'GET').trim().toUpperCase();
  const targetUrl = String(moduleConfig.api_page_url || moduleConfig.telemetry_api_url || '').trim();
  const telemetryUrl = String(moduleConfig.telemetry_api_url || '').trim();
  const headersList = sanitizeHeaderEntries(moduleConfig.headers || []);
  const headersObj = buildSafeHeadersObject(headersList);
  const rawBody = moduleConfig.request_body !== undefined && moduleConfig.request_body !== null
    ? (typeof moduleConfig.request_body === 'string' ? moduleConfig.request_body : JSON.stringify(moduleConfig.request_body))
    : '';
  const secrets = extractSecretValues(headersList, rawBody);
  const hasSensitiveOutbound = method === 'POST' || headersList.length > 0 || rawBody.length > 0;
  const rejectRedirects = hasSensitiveOutbound;
  const normOpts = buildDeviceMetaSeed(moduleConfig);

  if (method !== 'GET' && method !== 'POST') {
    return {
      success: false,
      ok: false,
      http_status: null,
      content_type: '',
      response_kind: 'ERROR',
      render_mode: 'NONE',
      iframe_allowed: false,
      iframe_blocked: false,
      block_reason: 'INVALID_HTTP_METHOD',
      latency_ms: Date.now() - startedAt,
      detected_vendor: moduleConfig.protocol_preset || 'custom',
      preview_metrics_count: 0,
      preview_readings: [],
      air_data: null,
      soil_data: null,
      water_data: null,
      device_meta: null,
      diagnostic_message: 'HTTP method must be GET or POST'
    };
  }

  let bodyToSend;
  const effectiveHeaders = { ...headersObj };
  if (method === 'POST' && rawBody.length > 0) {
    bodyToSend = rawBody;
    const hasCt = Object.keys(effectiveHeaders).some((k) => k.toLowerCase() === 'content-type');
    if (!hasCt && (rawBody.trim().startsWith('{') || rawBody.trim().startsWith('['))) {
      effectiveHeaders['Content-Type'] = 'application/json';
    }
  }

  let fetchRes;
  try {
    fetchRes = await iotSsrfGuard.safeFetch(targetUrl, {
      method,
      headers: effectiveHeaders,
      body: method === 'GET' || method === 'HEAD' ? undefined : bodyToSend,
      rejectRedirects
    });
  } catch (err) {
    const safeErr = iotModuleCrypto.redactSecrets(err && err.message ? err.message : 'Outbound fetch failed', secrets);
    return {
      success: false,
      ok: false,
      http_status: err && err.statusCode ? err.statusCode : null,
      content_type: '',
      response_kind: 'ERROR',
      render_mode: 'NONE',
      iframe_allowed: false,
      iframe_blocked: false,
      block_reason: err && err.code ? err.code : 'FETCH_ERROR',
      latency_ms: Date.now() - startedAt,
      detected_vendor: moduleConfig.protocol_preset || 'custom',
      preview_metrics_count: 0,
      preview_readings: [],
      air_data: null,
      soil_data: null,
      water_data: null,
      device_meta: null,
      diagnostic_message: safeErr
    };
  }

  const latencyMs = Date.now() - startedAt;
  const status = Number(fetchRes.status);
  const { kind, contentType } = classifyResponseKind(fetchRes.headers, fetchRes.bodyText);

  if (status < 200 || status >= 300) {
    return {
      success: false,
      ok: false,
      http_status: status,
      content_type: contentType,
      response_kind: 'ERROR',
      render_mode: 'NONE',
      iframe_allowed: false,
      iframe_blocked: false,
      block_reason: `HTTP_${status}`,
      latency_ms: latencyMs,
      detected_vendor: moduleConfig.protocol_preset || 'custom',
      preview_metrics_count: 0,
      preview_readings: [],
      air_data: null,
      soil_data: null,
      water_data: null,
      device_meta: null,
      diagnostic_message: iotModuleCrypto.redactSecrets(`Upstream responded with HTTP ${status}`, secrets)
    };
  }

  if (kind === 'JSON') {
    let parsedJson = null;
    try {
      parsedJson = JSON.parse(fetchRes.bodyText);
    } catch (_) {
      return {
        success: false,
        ok: false,
        http_status: status,
        content_type: contentType,
        response_kind: 'ERROR',
        render_mode: 'NONE',
        iframe_allowed: false,
        iframe_blocked: false,
        block_reason: 'INVALID_JSON',
        latency_ms: latencyMs,
        detected_vendor: moduleConfig.protocol_preset || 'custom',
        preview_metrics_count: 0,
        preview_readings: [],
        air_data: null,
        soil_data: null,
        water_data: null,
        device_meta: null,
        diagnostic_message: 'Upstream returned malformed JSON'
      };
    }

    const enrichedJson = await enrichTbsgMultiMetrics(parsedJson, fetchRes.finalUrl || targetUrl, effectiveHeaders, rejectRedirects);
    const normalized = iotNormalizer.normalizePayload(enrichedJson, normOpts);
    const isOk = normalized.ok !== false;
    return {
      success: isOk,
      ok: isOk,
      http_status: status,
      content_type: contentType,
      response_kind: 'JSON',
      render_mode: 'TELEMETRY_JSON',
      iframe_allowed: false,
      iframe_blocked: false,
      block_reason: normalized.business_error_code ? `BUSINESS_ERROR_${normalized.business_error_code}` : null,
      latency_ms: latencyMs,
      detected_vendor: normalized.source_vendor || moduleConfig.protocol_preset || 'custom',
      preview_metrics_count: normalized.normalized_readings.length,
      preview_readings: normalized.normalized_readings,
      air_data: normalized.air_data,
      soil_data: normalized.soil_data,
      water_data: normalized.water_data,
      device_meta: normalized.device_meta,
      diagnostic_message: iotModuleCrypto.redactSecrets(normalized.diagnostic_message || 'JSON telemetry normalized', secrets)
    };
  }

  if (kind === 'HTML') {
    const framing = evaluateFramingHeaders(fetchRes.headers, fetchRes.finalUrl || targetUrl, options.appOrigin);
    const renderMode = framing.blocked ? 'TELEMETRY_FALLBACK' : 'IFRAME';
    let telemetry = null;

    const companionUrl = telemetryUrl || (framing.blocked ? deriveTbsgCompanionJsonUrl(fetchRes.finalUrl || targetUrl) : null);
    if (companionUrl) {
      const companionRes = await fetchCompanionTelemetry(companionUrl, headersObj, rejectRedirects, normOpts, secrets);
      if (companionRes && !companionRes._companionError) {
        telemetry = companionRes;
      }
    }

    const readings = telemetry && Array.isArray(telemetry.normalized_readings) ? telemetry.normalized_readings : [];
    const diagMsg = framing.blocked
      ? `HTML iframe blocked (${framing.reason}); resolved TELEMETRY_FALLBACK (${readings.length} metrics)`
      : 'HTML API Page verified for embedded IFRAME display';

    return {
      success: true,
      ok: true,
      http_status: status,
      content_type: contentType,
      response_kind: 'HTML',
      render_mode: renderMode,
      iframe_allowed: !framing.blocked,
      iframe_blocked: framing.blocked,
      block_reason: framing.reason,
      latency_ms: latencyMs,
      detected_vendor: (telemetry && telemetry.source_vendor) || moduleConfig.protocol_preset || 'custom',
      preview_metrics_count: readings.length,
      preview_readings: readings,
      air_data: telemetry ? telemetry.air_data : null,
      soil_data: telemetry ? telemetry.soil_data : null,
      water_data: telemetry ? telemetry.water_data : null,
      device_meta: telemetry ? telemetry.device_meta : {
        name: moduleConfig.device_name || null,
        device_type: moduleConfig.device_type || null,
        vendor: moduleConfig.vendor_name || null,
        logo_url: moduleConfig.vendor_logo_url || null,
        external_id: null,
        power_status: 'ON',
        battery_level: null,
        battery_voltage: null,
        signal_strength_dbm: null,
        reading_interval: null,
        last_reported_utc: null
      },
      diagnostic_message: iotModuleCrypto.redactSecrets(diagMsg, secrets)
    };
  }

  return {
    success: false,
    ok: false,
    http_status: status,
    content_type: contentType,
    response_kind: 'ERROR',
    render_mode: 'NONE',
    iframe_allowed: false,
    iframe_blocked: false,
    block_reason: 'UNSUPPORTED_CONTENT_TYPE',
    latency_ms: latencyMs,
    detected_vendor: moduleConfig.protocol_preset || 'custom',
    preview_metrics_count: 0,
    preview_readings: [],
    air_data: null,
    soil_data: null,
    water_data: null,
    device_meta: null,
    diagnostic_message: iotModuleCrypto.redactSecrets(`Unsupported upstream content type: ${contentType}`, secrets)
  };
}

async function testModuleConnection(moduleConfig, options = {}) {
  return executeAndInspect(moduleConfig || {}, options);
}

async function pullModuleOnce(moduleRow, options = {}) {
  let headers = [];
  let requestBody = '';
  let decryptError = null;

  try {
    if (moduleRow.headers_encrypted) {
      headers = iotModuleCrypto.decryptModuleHeaders(moduleRow.headers_encrypted, moduleRow.farm_id);
    }
    if (moduleRow.request_body_encrypted) {
      requestBody = iotModuleCrypto.decryptRequestBody(moduleRow.request_body_encrypted, moduleRow.farm_id);
    }
  } catch (err) {
    decryptError = err && err.code ? err.code : 'VAULT_DECRYPT_ERROR';
  }

  const secrets = extractSecretValues(headers, requestBody);

  let diag;
  if (decryptError) {
    diag = {
      success: false,
      ok: false,
      http_status: null,
      content_type: '',
      response_kind: 'ERROR',
      render_mode: 'NONE',
      iframe_allowed: false,
      iframe_blocked: false,
      block_reason: decryptError,
      latency_ms: 0,
      detected_vendor: moduleRow.protocol_preset || 'custom',
      preview_metrics_count: 0,
      preview_readings: [],
      air_data: null,
      soil_data: null,
      water_data: null,
      device_meta: null,
      diagnostic_message: 'Unable to decrypt module credentials'
    };
  } else {
    diag = await executeAndInspect({
      ...moduleRow,
      headers,
      request_body: requestBody
    }, options);
  }

  const lastError = diag.ok ? '' : iotModuleCrypto.redactSecrets(diag.diagnostic_message || diag.block_reason || 'PULL_FAILED', secrets);

  let updatedModule = moduleRow;
  const db = options.dbPool || pool;
  const del = options.redisDel || delCache;
  try {
    const upd = await db.query(
      `UPDATE farm_iot_modules
       SET render_mode = $1,
           iframe_blocked = $2,
           last_response_type = $3,
           last_http_status = $4,
           last_error = $5,
           last_pulled_at = NOW(),
           updated_at = NOW()
       WHERE id = $6
       RETURNING *`,
      [
        diag.render_mode,
        Boolean(diag.iframe_blocked),
        diag.response_kind,
        diag.http_status,
        lastError,
        moduleRow.id
      ]
    );
    if (upd.rows && upd.rows[0]) {
      updatedModule = upd.rows[0];
    }
  } catch (err) {
    if (process.env.NODE_ENV !== 'test') {
      console.error('iotPullService update farm_iot_modules error:', err && err.message ? err.message : err);
    }
  }

  const hasTelemetryPayload = Boolean(
    diag.air_data ||
    diag.soil_data ||
    diag.water_data ||
    (Array.isArray(diag.preview_readings) && diag.preview_readings.length > 0)
  );

  if (diag.ok && hasTelemetryPayload) {
    try {
      await db.query(
        `INSERT INTO farm_iot_sensors (
           farm_id, air_data, soil_data, water_data, weather_forecast, normalized_readings, device_meta, source_module_id, updated_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
         ON CONFLICT (farm_id) DO UPDATE SET
           air_data = EXCLUDED.air_data,
           soil_data = EXCLUDED.soil_data,
           water_data = EXCLUDED.water_data,
           weather_forecast = EXCLUDED.weather_forecast,
           normalized_readings = EXCLUDED.normalized_readings,
           device_meta = EXCLUDED.device_meta,
           source_module_id = EXCLUDED.source_module_id,
           updated_at = NOW()`,
        [
          moduleRow.farm_id,
          JSON.stringify(diag.air_data || {}),
          JSON.stringify(diag.soil_data || {}),
          JSON.stringify(diag.water_data || {}),
          JSON.stringify([]),
          JSON.stringify(diag.preview_readings || []),
          JSON.stringify(diag.device_meta || {}),
          moduleRow.id
        ]
      );
    } catch (err) {
      if (process.env.NODE_ENV !== 'test') {
        console.error('iotPullService upsert farm_iot_sensors error:', err && err.message ? err.message : err);
      }
    }
  }

  await del(`farm_iot_${moduleRow.farm_id}`).catch(() => {});
  return { module: updatedModule, diagnostic: diag };
}

async function getOrPullFarmIotData(farmId, options = {}) {
  const forceRefresh = options.forceRefresh === true;
  const db = options.dbPool || pool;
  const normalKey = `iot_pull_${farmId}`;
  const forceKey = `iot_pull_force_${farmId}`;

  if (!forceRefresh && singleflight.calls.has(forceKey)) {
    return singleflight.calls.get(forceKey);
  }

  const sfKey = forceRefresh ? forceKey : normalKey;
  const inflightNormal = forceRefresh ? singleflight.calls.get(normalKey) : null;

  return singleflight.do(sfKey, async () => {
    if (inflightNormal) {
      await inflightNormal.catch(() => {});
    }

    let modRes;
    try {
      modRes = await db.query(
        `SELECT * FROM farm_iot_modules WHERE farm_id = $1 AND is_active = true ORDER BY id DESC LIMIT 1`,
        [farmId]
      );
    } catch (_) {
      return null;
    }

    if (!modRes || !modRes.rows || modRes.rows.length === 0) {
      return null;
    }

    let mod = modRes.rows[0];
    let diag = null;
    const ttlMs = Math.max(15, Number(mod.poll_interval_sec) || 300) * 1000;
    const lastPulledMs = mod.last_pulled_at ? new Date(mod.last_pulled_at).getTime() : 0;
    const prevFailed = mod.render_mode === 'NONE' || Boolean(mod.last_error);
    const isStale = !lastPulledMs || !Number.isFinite(lastPulledMs) || (Date.now() - lastPulledMs) >= ttlMs || prevFailed;

    if (forceRefresh || isStale) {
      const pulled = await pullModuleOnce(mod, {
        appOrigin: options.appOrigin || null,
        dbPool: db,
        redisDel: options.redisDel || delCache
      });
      mod = pulled.module;
      diag = pulled.diagnostic;
    }

    let sensorRow = null;
    try {
      const sRes = await db.query('SELECT * FROM farm_iot_sensors WHERE farm_id = $1', [farmId]);
      if (sRes && sRes.rows && sRes.rows[0]) {
        sensorRow = sRes.rows[0];
      }
    } catch (_) {}

    return { module: mod, sensorRow, diagnostic: diag };
  });
}

let isPullTickRunning = false;

async function runPullSchedulerTick() {
  if (process.env.NODE_ENV === 'test' || isPullTickRunning) return;
  isPullTickRunning = true;
  try {
    const res = await pool.query(
      `SELECT DISTINCT ON (m.farm_id) m.*
       FROM farm_iot_modules m
       INNER JOIN farms f ON f.id = m.farm_id
       WHERE m.is_active = true AND (f.is_deleted IS NOT TRUE)
       ORDER BY m.farm_id ASC, m.id DESC`
    );
    const rows = (res && res.rows) || [];
    const latestByFarm = new Map();
    for (const mod of rows) {
      if (!mod || mod.is_active === false || !mod.farm_id) continue;
      const fid = Number(mod.farm_id);
      const prev = latestByFarm.get(fid);
      if (!prev || Number(mod.id) > Number(prev.id)) {
        latestByFarm.set(fid, mod);
      }
    }
    const now = Date.now();
    for (const mod of latestByFarm.values()) {
      const intervalMs = Math.max(15, Number(mod.poll_interval_sec) || 300) * 1000;
      const lastMs = mod.last_pulled_at ? new Date(mod.last_pulled_at).getTime() : 0;
      if (!lastMs || (now - lastMs) >= intervalMs) {
        await getOrPullFarmIotData(mod.farm_id, { forceRefresh: true }).catch(() => {});
      }
    }
  } catch (_) {
  } finally {
    isPullTickRunning = false;
  }
}

function startPullScheduler() {
  if (process.env.NODE_ENV === 'test' || schedulerTimer) {
    return null;
  }
  const tickMs = Math.max(15000, Number(process.env.IOT_PULL_TICK_MS || 60000));
  schedulerTimer = setInterval(() => {
    runPullSchedulerTick().catch(() => {});
  }, tickMs);
  if (typeof schedulerTimer.unref === 'function') {
    schedulerTimer.unref();
  }
  return schedulerTimer;
}

function stopPullScheduler() {
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
}

module.exports = {
  deriveTbsgCompanionJsonUrl,
  evaluateFramingHeaders,
  testModuleConnection,
  pullModuleOnce,
  getOrPullFarmIotData,
  runPullSchedulerTick,
  startPullScheduler,
  stopPullScheduler
};
