const { resolveMetricMeta } = require('./alert.metrics.ssot');

function normalizeMetricKey(rawKey) {
  return String(rawKey || '')
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function isBadQualityReading(reading) {
  return Boolean(reading && String(reading.qc_flag || '').trim().toUpperCase() === 'BAD');
}

function buildMetricLookupMap(readings) {
  const map = new Map();
  if (!Array.isArray(readings)) return map;
  for (const r of readings) {
    if (!r || isBadQualityReading(r)) continue;
    const key = normalizeMetricKey(r.metric_key);
    const num = Number(r.metric_value);
    if (!key || !Number.isFinite(num)) continue;
    map.set(key, num);
    if (key === 'temperature' || key === 'temp') map.set('air_temp', num);
    if (key === 'air_temp') map.set('temperature', num);
    if (key === 'moisture' || key === 'humidity_soil') map.set('soil_moisture', num);
    if (key === 'soil_moisture') map.set('moisture', num);
  }
  return map;
}

function evaluateRuleCondition(cond, metricMap) {
  if (!cond || typeof cond !== 'object' || !(metricMap instanceof Map)) return null;
  const rawKey = cond.metric || cond.metric_key || cond.field || cond.key;
  const normKey = normalizeMetricKey(rawKey);
  if (!normKey || !metricMap.has(normKey)) return null;

  const target = Number(cond.value ?? cond.threshold ?? cond.threshold_value);
  if (!Number.isFinite(target)) return null;

  const actual = metricMap.get(normKey);
  const op = String(cond.operator || cond.op || '<').trim().toLowerCase();
  switch (op) {
    case '<':
    case 'lt':
      return actual < target;
    case '<=':
    case 'lte':
      return actual <= target;
    case '>':
    case 'gt':
      return actual > target;
    case '>=':
    case 'gte':
      return actual >= target;
    case '=':
    case '==':
    case '===':
    case 'eq':
      return actual === target;
    case '!=':
    case '!==':
    case 'neq':
      return actual !== target;
    default:
      return null;
  }
}

function parseRuleConditions(rule) {
  if (!rule || typeof rule !== 'object') return [];
  let conditions = [];
  if (Array.isArray(rule.conditions_json)) {
    conditions = rule.conditions_json;
  } else if (typeof rule.conditions_json === 'string' && rule.conditions_json.trim()) {
    try {
      const parsed = JSON.parse(rule.conditions_json);
      if (Array.isArray(parsed)) conditions = parsed;
    } catch (_) {}
  }
  if (conditions.length === 0 && rule.metric_key && rule.threshold_value !== undefined && rule.threshold_value !== null) {
    conditions = [{
      metric_key: rule.metric_key,
      operator: rule.operator || '<',
      threshold_value: rule.threshold_value
    }];
  }
  return conditions;
}

function evaluateAlertRule(rule, metricMap) {
  const conditions = parseRuleConditions(rule);
  if (conditions.length === 0) return false;
  const results = conditions.map((c) => evaluateRuleCondition(c, metricMap));
  const matchType = String(rule.match_type || 'AND').toUpperCase();
  return matchType === 'OR' ? results.some((v) => v === true) : results.every((v) => v === true);
}

function resolveCooldownSeconds(frequency) {
  switch (String(frequency || 'always').trim().toLowerCase()) {
    case 'daily':
    case 'once_per_day':
    case 'once':
      return 86400;
    case 'hourly':
      return 3600;
    case 'always':
    case 'cooldown':
    default:
      return 60;
  }
}

function buildGs1AlertMetadata(rule, readings, { farmId, deviceId = null, farmGln = null } = {}) {
  const meta = resolveMetricMeta(rule?.metric_key, rule?.unit);
  const summaryParts = (Array.isArray(readings) ? readings : [])
    .filter((r) => !isBadQualityReading(r))
    .map((r) => `${r.metric_key}=${r.metric_value}${r.unit ? r.unit : ''}`);
  return {
    rule_id: rule?.id || null,
    dedup_key: `iot_rule:${rule?.id || '0'}:farm:${farmId || '0'}`,
    device_id: deviceId || null,
    farm_gln: farmGln || null,
    uom_code: meta.uom,
    gs1_type: meta.gs1Type,
    event_time: new Date().toISOString(),
    readings: summaryParts
  };
}

module.exports = {
  normalizeMetricKey,
  isBadQualityReading,
  buildMetricLookupMap,
  evaluateRuleCondition,
  parseRuleConditions,
  evaluateAlertRule,
  resolveCooldownSeconds,
  buildGs1AlertMetadata
};
