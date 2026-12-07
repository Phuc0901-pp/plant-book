const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { startMockServers } = require('./mock-servers');
const {
  BACKEND_ROOT,
  REPO_ROOT,
  createTestHarness,
  checkM1ToM5Readiness,
  makeTestCollector
} = require('./helpers');
const {
  scanZeroComments,
  collectM1ToM6TargetFiles,
  scanGitDiffAddedLines,
  scanSqlMigrations,
  scanFlutterStatic,
  selfTestLexers
} = require('./guardrail-scanners');
const { runTier1 } = require('./tier1-feature-coverage');
const { runTier2 } = require('./tier2-boundary-corner');
const { runTier3 } = require('./tier3-cross-feature');
const { runTier4 } = require('./tier4-real-world');

const E2E_FILE_NAMES = [
  'mock-servers.js',
  'helpers.js',
  'guardrail-scanners.js',
  'tier1-feature-coverage.js',
  'tier2-boundary-corner.js',
  'tier3-cross-feature.js',
  'tier4-real-world.js',
  'run-e2e-iot.js'
];

function parseCliArgs(argv) {
  let mode = 'auto';
  let tier = 'all';
  let selfCheck = false;
  let dryRun = false;

  const args = argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    const arg = String(args[i] || '');
    const lower = arg.toLowerCase();
    if (lower.startsWith('--mode=')) {
      mode = lower.slice(7) || 'auto';
    } else if (lower === '--mode' && i + 1 < args.length) {
      const nextVal = String(args[i + 1] || '').toLowerCase();
      if (nextVal && !nextVal.startsWith('--')) {
        mode = nextVal;
        i += 1;
      }
    } else if (lower.startsWith('--tier=')) {
      tier = lower.slice(7) || 'all';
    } else if (lower === '--tier' && i + 1 < args.length) {
      const nextVal = String(args[i + 1] || '').toLowerCase();
      if (nextVal && !nextVal.startsWith('--')) {
        tier = nextVal;
        i += 1;
      }
    } else if (lower === '--all') {
      tier = 'all';
    } else if (lower === '--self-check') {
      selfCheck = true;
    } else if (lower === '--dry-run') {
      dryRun = true;
    }
  }
  return { mode, tier, selfCheck, dryRun };
}

async function runInfraChecks(harness, mockServers, readiness, collectorOptions = {}) {
  const { results, runCase } = makeTestCollector(collectorOptions);

  await runCase('INFRA-01', 'Guardrail lexer self-tests pass without false positives', async () => {
    const selfTest = selfTestLexers();
    assert.ok(selfTest.ok, `Lexer self-test failed: ${JSON.stringify(selfTest.results)}`);
  });

  await runCase('INFRA-02', 'Zero-comment scan passes on all files in backend/tests/e2e_iot/', async () => {
    const e2eFiles = E2E_FILE_NAMES.map((name) => path.join(__dirname, name));
    const scan = scanZeroComments(e2eFiles);
    assert.ok(scan.ok, `Comments found in e2e_iot: ${JSON.stringify(scan.violations)}`);
  });

  await runCase('INFRA-03', 'Existing SQL migrations 001..021+ start on line 1 with -- +migrate Up', async () => {
    const scan = scanSqlMigrations(path.join(BACKEND_ROOT, 'db/migrations'), { requireMigration021: Boolean(readiness && readiness.milestones && readiness.milestones.m1) });
    assert.ok(scan.ok, `SQL migration violations: ${JSON.stringify(scan.violations)}`);
  });

  await runCase('INFRA-04', 'Mobile Flutter baseline Dart files pass delimiter & string balance checks', async () => {
    const scan = scanFlutterStatic(path.join(REPO_ROOT, 'mobile_app'), { requirePostM5: false });
    assert.ok(scan.ok, `Flutter baseline issues: ${JSON.stringify(scan.issues)}`);
  });

  await runCase('INFRA-05', 'Mock Axistech HTML & tbsgagtech DENY + companion JSON + forecast servers respond accurately', async () => {
    const rOk = await fetch(`${mockServers.baseUrls.axistechHtml}/axistech/embed/dev_ok`);
    assert.strictEqual(rOk.status, 200);
    assert.strictEqual(rOk.headers.get('x-frame-options'), null);

    const rDeny = await fetch(`${mockServers.baseUrls.tbsgagtech}/tbsgagtech/v1/modules/devices/dev_sample123`);
    assert.strictEqual(rDeny.status, 200);
    assert.strictEqual(rDeny.headers.get('x-frame-options'), 'DENY');

    const rJson = await fetch(`${mockServers.baseUrls.tbsgagtech}/api/tbsgagtech/v1/modules/devices/dev_sample123`);
    assert.strictEqual(rJson.status, 200);
    const payload = await rJson.json();
    assert.strictEqual(payload.namespace, 'tbsgagtech');
    assert.ok(Array.isArray(payload.table.rows) && payload.table.rows.length >= 6);

    const rForecast = await fetch(`${mockServers.baseUrls.tbsgagtech}/api/tbsgagtech/v1/modules/forecast/fcp_sample123`);
    assert.strictEqual(rForecast.status, 200);
    const forecastPayload = await rForecast.json();
    assert.strictEqual(forecastPayload.namespace, 'tbsgagtech');
    assert.strictEqual(forecastPayload.token, 'fcp_sample123');
  });

  await runCase('INFRA-06', 'Mock Axistech Cloud & Xiaoma HTTP v6 POST servers handle normal + error codes', async () => {
    const wRes = await fetch(`${mockServers.baseUrls.axistechCloud}/axistech/cloud/weather`);
    const wJson = await wRes.json();
    assert.strictEqual(wJson.recentData.windDirection, 'NNE');

    const wlRes = await fetch(`${mockServers.baseUrls.axistechCloud}/axistech/cloud/waterlevel`);
    const wlJson = await wlRes.json();
    assert.strictEqual(wlJson.recentData.fluidLevel, '3.58');

    const s1970 = await (await fetch(`${mockServers.baseUrls.axistechCloud}/axistech/cloud/sentinel1970`)).json();
    assert.strictEqual(s1970.timeSegments.latestDate, '1970-01-01T00:00:00.000Z');

    const xOk = await (await fetch(`${mockServers.baseUrls.xiaoma}/v6/device_chunk/end_data/one`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', token: 'xm-valid-token-2026' },
      body: JSON.stringify({ mac: '868956040789855' })
    })).json();
    assert.strictEqual(xOk.error_code, 0);
    assert.ok(xOk.data.data.length >= 8);

    const xMean = await (await fetch(`${mockServers.baseUrls.xiaoma}/v6/device_chunk/interval_one_mean`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', token: 'xm-valid-token-2026' },
      body: JSON.stringify({ mac: '868956040789855' })
    })).json();
    assert.strictEqual(xMean.error_code, 0);
    assert.strictEqual(xMean.data[0].mean_number, 27.1);

    const xKill = await (await fetch(`${mockServers.baseUrls.xiaoma}/v6/special_device/insect_kill_all`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', token: 'xm-valid-token-2026' },
      body: JSON.stringify({})
    })).json();
    assert.strictEqual(xKill.error_code, 0);
    assert.strictEqual(xKill.data[0].device_data.kill_bugs, 69);

    const x1005 = await (await fetch(`${mockServers.baseUrls.xiaoma}/v6/device_chunk/end_data/one`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', token: 'xm-expired-token' },
      body: JSON.stringify({ mac: '868956040789855' })
    })).json();
    assert.strictEqual(x1005.error_code, 1005);
  });

  await runCase('INFRA-07', 'Baseline Farm 101 NO_DEVICE_CONNECTED and Admin/Farmer login + CSRF cookies work', async () => {
    const admin = await harness.loginAdmin();
    const farmer = await harness.loginFarmer10();
    assert.ok(admin.cookieHeader.includes('pb_admin_session='));
    assert.ok(admin.csrfToken.length >= 8);
    await harness.clearFarmCache(101);
    const f101 = await harness.apiRequest('GET', '/api/farms/101/iot-data', { token: farmer.token });
    assert.strictEqual(f101.status, 200);
    assert.strictEqual(f101.body.status, 'NO_DEVICE_CONNECTED');
  });

  await runCase('INFRA-08', 'Baseline POST /api/devices/telemetry-ingest returns 401 invalid and 201 valid', async () => {
    const bad = await harness.apiRequest('POST', '/api/devices/telemetry-ingest', {
      deviceToken: 'tok_bad_999',
      body: { device_id: 1, farm_id: 102, metrics: [{ metric_key: 'air_temp', metric_value: 25 }] }
    });
    assert.strictEqual(bad.status, 401);

    const good = await harness.apiRequest('POST', '/api/devices/telemetry-ingest', {
      deviceToken: 'tok_real_sensor_123456',
      body: { device_id: 1, farm_id: 102, metrics: [{ metric_key: 'air_temp', metric_value: 28.6, unit: '°C' }] }
    });
    assert.strictEqual(good.status, 201);
    assert.strictEqual(good.body.status, 'CONNECTED');
    await harness.clearFarmCache(102);
  });

  await runCase('INFRA-09', 'Full-repo M1-M6 zero-comment and git-diff guardrail check', ['m1', 'm2', 'm3', 'm4', 'm5'], async () => {
    const scan = scanZeroComments(collectM1ToM6TargetFiles(REPO_ROOT));
    assert.ok(scan.ok, `Zero-comment violations: ${JSON.stringify(scan.violations)}`);
    const diffScan = scanGitDiffAddedLines(REPO_ROOT);
    assert.ok(diffScan.ok, `Git diff violations: ${JSON.stringify(diffScan.violations)}`);
  });

  return results;
}

async function runSelfCheckCatalogValidation(ctx) {
  const { results, runCase } = makeTestCollector({ strictLive: true });

  await runCase('SELF-01', 'All 8 e2e_iot JS files compile cleanly under Node.js syntax parser', async () => {
    for (const fileName of E2E_FILE_NAMES) {
      const fullPath = path.join(__dirname, fileName);
      const source = fs.readFileSync(fullPath, 'utf8');
      new vm.Script(`(function(exports, require, module, __filename, __dirname){\n${source}\n})`, { filename: fullPath });
    }
  });

  await runCase('SELF-02', 'Tier 1-4 catalog satisfies 80 / 80 / 16 / 8 counts with unique test IDs', async () => {
    const dryCtx = { ...ctx, collectorOptions: { dryRun: true } };
    const t1 = await runTier1(dryCtx);
    const t2 = await runTier2(dryCtx);
    const t3 = await runTier3(dryCtx);
    const t4 = await runTier4(dryCtx);
    assert.strictEqual(t1.length, 80, `Expected 80 Tier 1 tests, got ${t1.length}`);
    assert.strictEqual(t2.length, 80, `Expected 80 Tier 2 tests, got ${t2.length}`);
    assert.strictEqual(t3.length, 16, `Expected 16 Tier 3 tests, got ${t3.length}`);
    assert.strictEqual(t4.length, 8, `Expected 8 Tier 4 tests, got ${t4.length}`);
    const allIds = [...t1, ...t2, ...t3, ...t4].map((item) => item.id);
    const uniqueIds = new Set(allIds);
    assert.strictEqual(uniqueIds.size, allIds.length, 'Duplicate test IDs detected in Tier 1-4 catalog');
  });

  return results;
}

function summarizeGroup(label, list) {
  const passed = list.filter((r) => r.status === 'PASS').length;
  const pending = list.filter((r) => r.status === 'PENDING').length;
  const failed = list.filter((r) => r.status === 'FAIL').length;
  return { label, passed, pending, failed, total: list.length, list };
}

function printGroupReport(group) {
  console.log(`\n[${group.label}] ${group.passed}/${group.total} PASSED | Pending: ${group.pending} | Failed: ${group.failed}`);
  for (const item of group.list) {
    if (item.status === 'FAIL') {
      console.log(`  FAIL ${item.id} (${item.name}): ${item.error}`);
    }
  }
}

async function main() {
  const { mode, tier, selfCheck, dryRun } = parseCliArgs(process.argv);
  const readiness = checkM1ToM5Readiness();
  const isSelfCheck = selfCheck || dryRun;
  const effectiveMode = isSelfCheck
    ? 'self-check'
    : (mode === 'infra' ? 'infra' : (mode === 'live' ? 'live' : 'auto'));
  const milestoneSummary = Object.entries(readiness.milestones)
    .map(([k, ok]) => `${k.toUpperCase()}=${ok ? 'READY' : 'PENDING'}`)
    .join(' ');

  console.log('============================================================');
  console.log(`Plant-Book IoT E2E Suite | requested=${mode} effective=${effectiveMode} tier=${tier}`);
  console.log(`Milestones: ${milestoneSummary}`);
  console.log(`M1-M5 Ready: ${readiness.ready}${readiness.missing.length ? ` (missing: ${readiness.missing.join(', ')})` : ''}`);
  console.log('============================================================');

  const mockServers = await startMockServers();
  const harness = await createTestHarness();
  const strictLive = effectiveMode === 'live';
  const collectorOptions = { readiness, strictLive };
  const ctx = { harness, mockServers, collectorOptions };
  const groups = [];

  try {
    if (isSelfCheck) {
      const infraResults = await runInfraChecks(harness, mockServers, readiness, { readiness, strictLive: false });
      groups.push(summarizeGroup('Guardrails & Infra', infraResults));
      const selfResults = await runSelfCheckCatalogValidation(ctx);
      groups.push(summarizeGroup('Self-Check & Catalog', selfResults));
    } else if (effectiveMode === 'infra') {
      const infraResults = await runInfraChecks(harness, mockServers, readiness, collectorOptions);
      groups.push(summarizeGroup('Guardrails & Infra', infraResults));
    } else {
      if (tier === 'all' || tier === 'guardrails') {
        const infraResults = await runInfraChecks(harness, mockServers, readiness, collectorOptions);
        groups.push(summarizeGroup('Guardrails & Infra', infraResults));
      }
      if (tier === 'all' || tier === '1') {
        groups.push(summarizeGroup('Tier 1 (Feature Coverage)', await runTier1(ctx)));
      }
      if (tier === 'all' || tier === '2') {
        groups.push(summarizeGroup('Tier 2 (Boundary & Corner)', await runTier2(ctx)));
      }
      if (tier === 'all' || tier === '3') {
        groups.push(summarizeGroup('Tier 3 (Cross-Feature)', await runTier3(ctx)));
      }
      if (tier === 'all' || tier === '4') {
        groups.push(summarizeGroup('Tier 4 (Real-World)', await runTier4(ctx)));
      }
    }
  } finally {
    await harness.stop();
    await mockServers.stop();
  }

  let totalPassed = 0;
  let totalPending = 0;
  let totalFailed = 0;
  let totalCount = 0;
  for (const g of groups) {
    printGroupReport(g);
    totalPassed += g.passed;
    totalPending += g.pending;
    totalFailed += g.failed;
    totalCount += g.total;
  }

  const exitFailed = totalFailed + (strictLive ? totalPending : 0);
  console.log('\n------------------------------------------------------------');
  console.log(`E2E IOT SUMMARY (${effectiveMode.toUpperCase()}): ${totalPassed}/${totalCount} PASSED | Pending: ${totalPending} | Failed: ${totalFailed}`);
  console.log('------------------------------------------------------------');

  if (require.main === module) {
    process.exit(exitFailed === 0 ? 0 : 1);
  }
  return {
    mode: effectiveMode,
    tier,
    totalPassed,
    totalPending,
    totalFailed,
    totalCount,
    groups
  };
}

if (require.main === module) {
  main().catch((err) => {
    console.error('Fatal runner error:', err);
    process.exit(1);
  });
}

module.exports = {
  parseCliArgs,
  runInfraChecks,
  runSelfCheckCatalogValidation,
  main
};
