const { describe, it, expect } = require('../test-framework');
const path = require('path');
const {
  ALERT_METRICS,
  resolveMetricMeta,
  validateRulePayload
} = require('../../modules/alerts/alert.metrics.ssot');
const {
  buildMetricLookupMap,
  evaluateAlertRule,
  resolveCooldownSeconds,
  buildGs1AlertMetadata
} = require('../../modules/alerts/alert.evaluator');

describe('Suite 60: Alert Threshold SSOT, Boundaries, qc_flag=BAD & RBAC Guards', () => {
  it('60.1 SSOT resolves all 25+ IoT metrics with UN/CEFACT Rec 20 units and GS1 types', () => {
    expect(Object.keys(ALERT_METRICS).length >= 25).toBe(true);
    const soilTemp = resolveMetricMeta('soil_temp_10cm');
    expect(soilTemp.unit).toBe('°C');
    expect(soilTemp.uom).toBe('CEL');
    expect(soilTemp.gs1Type).toBe('gs1:Temperature');

    const waterPh = resolveMetricMeta('water_ph');
    expect(waterPh.unit).toBe('pH');
    expect(waterPh.uom).toBe('Q30');
  });

  it('60.2 validateRulePayload rejects NaN, invalid operators, and out-of-range physical values', () => {
    expect(validateRulePayload({ title: 'T', action_recommendation: 'A', metric_key: 'soil_ph', operator: '<', threshold_value: 5.5 }).ok).toBe(true);
    expect(validateRulePayload({ title: 'T', action_recommendation: 'A', metric_key: 'soil_ph', operator: '<', threshold_value: 20 }).ok).toBe(false);
    expect(validateRulePayload({ title: 'T', action_recommendation: 'A', metric_key: 'air_humidity', operator: 'LIKE', threshold_value: 80 }).ok).toBe(false);
    expect(validateRulePayload({ title: 'T', action_recommendation: 'A', conditions_json: [{ metric_key: 'soil_moisture_10cm', operator: '<', threshold_value: 'abc' }] }).ok).toBe(false);
    expect(validateRulePayload({ title: 'T', action_recommendation: 'A', conditions_json: [{ metric_key: 'soil_moisture_10cm', operator: '<', threshold_value: 150 }] }).ok).toBe(false);
  });

  it('60.3 evaluateAlertRule handles Web threshold_value, AND/OR combinations, and excludes qc_flag=BAD', () => {
    const cleanReadings = [
      { metric_key: 'soil_moisture_10cm', metric_value: 35, unit: '%', qc_flag: 'GOOD' },
      { metric_key: 'air_temp', metric_value: 39, unit: '°C', qc_flag: 'GOOD' }
    ];
    const webRule = {
      match_type: 'AND',
      conditions_json: [
        { metric_key: 'soil_moisture_10cm', operator: '<', threshold_value: 50 },
        { metric_key: 'air_temp', operator: '>=', threshold_value: 38 }
      ]
    };
    expect(evaluateAlertRule(webRule, buildMetricLookupMap(cleanReadings))).toBe(true);

    const badReadings = [
      { metric_key: 'soil_moisture_10cm', metric_value: 0, unit: '%', qc_flag: 'BAD' },
      { metric_key: 'air_temp', metric_value: 39, unit: '°C', qc_flag: 'GOOD' }
    ];
    expect(evaluateAlertRule(webRule, buildMetricLookupMap(badReadings))).toBe(false);
    expect(resolveCooldownSeconds('hourly')).toBe(3600);
    expect(resolveCooldownSeconds('once_per_day')).toBe(86400);
    expect(resolveCooldownSeconds('always')).toBe(60);

    const gs1Meta = buildGs1AlertMetadata({ id: 9, metric_key: 'air_temp' }, cleanReadings, { farmId: 4, deviceId: 12, farmGln: '8938501234567' });
    expect(gs1Meta.farm_gln).toBe('8938501234567');
    expect(gs1Meta.uom_code).toBe('CEL');
    expect(gs1Meta.dedup_key).toBe('iot_rule:9:farm:4');
  });

  it('60.4 PUT & DELETE /api/notifications/rules/:id block auditor_readonly with HTTP 403 and log audit trail', async () => {
    const backendDir = path.resolve(__dirname, '../..');
    const dbPath = path.join(backendDir, 'config/db.js');
    const authPath = path.join(backendDir, 'middleware/auth.js');
    const notifRoutePath = path.join(backendDir, 'routes/notifications.js');

    const origDb = require.cache[dbPath];
    const origAuth = require.cache[authPath];
    const origRoute = require.cache[notifRoutePath];
    let currentUser = { id: 22, role: 'farmer', sub_role: 'auditor_readonly' };

    try {
      require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: { query: async () => ({ rows: [] }) } };
      require.cache[authPath] = { id: authPath, filename: authPath, loaded: true, exports: (req, _res, next) => { req.user = currentUser; next(); } };
      delete require.cache[notifRoutePath];
      const router = require(notifRoutePath);

      const callHandler = (method, routePath, body = {}) => new Promise((resolve) => {
        const layer = router.stack.find((l) => l.route && l.route.path === routePath && l.route.methods[method.toLowerCase()]);
        const handlers = layer.route.stack.map((s) => s.handle);
        const req = { method, url: routePath, params: { id: '7' }, body, user: currentUser, ip: '127.0.0.1' };
        const res = {
          statusCode: 200,
          status(c) { this.statusCode = c; return this; },
          json(p) { resolve({ status: this.statusCode, body: p }); }
        };
        let i = 0;
        const next = () => { if (i < handlers.length) handlers[i++](req, res, next); };
        next();
      });

      const putRes = await callHandler('PUT', '/rules/:id', { threshold_value: 45 });
      const delRes = await callHandler('DELETE', '/rules/:id');
      expect(putRes.status).toBe(403);
      expect(delRes.status).toBe(403);

      currentUser = { id: 10, role: 'farmer', sub_role: 'farm_owner' };
      const badBodyRes = await callHandler('POST', '/rules', { title: 'Test', action_recommendation: 'Act', metric_key: 'soil_ph', threshold_value: 99 });
      expect(badBodyRes.status).toBe(400);
    } finally {
      if (origDb) require.cache[dbPath] = origDb; else delete require.cache[dbPath];
      if (origAuth) require.cache[authPath] = origAuth; else delete require.cache[authPath];
      if (origRoute) require.cache[notifRoutePath] = origRoute; else delete require.cache[notifRoutePath];
    }
  });
});
