const fs = require('fs');
const path = require('path');
const { describe, it, expect } = require('../test-framework');

const rootDir = path.resolve(__dirname, '../../..');
const backendDir = path.join(rootDir, 'backend');

describe('Suite 47: Phase 2 Enterprise Engineering (Design System, NAS Offline, A11y, Observability, WS & Infra)', () => {
  it('47.1 [FE-DS] Shared tokens.css, pinned self-hosted vendor JS (>1KB) & removal of duplicate hydrator/unpkg @latest', () => {
    const tokensCss = fs.readFileSync(path.join(rootDir, 'frontend/assets/css/tokens.css'), 'utf8');
    expect(tokensCss).toContain('--pb-primary: #059669');
    expect(tokensCss).toContain('.skip-link');
    expect(tokensCss).toContain('prefers-reduced-motion');

    const vendors = ['lucide.min.js', 'chart.umd.min.js', 'hammer.min.js', 'chartjs-plugin-zoom.min.js'];
    for (const v of vendors) {
      const stat = fs.statSync(path.join(rootDir, 'frontend/assets/vendor', v));
      expect(stat.size > 1024).toBe(true);
    }

    const userHead = fs.readFileSync(path.join(rootDir, 'frontend/user/src/layout/head.html'), 'utf8');
    const userScripts = fs.readFileSync(path.join(rootDir, 'frontend/user/src/layout/scripts.html'), 'utf8');
    const adminHead = fs.readFileSync(path.join(rootDir, 'frontend/admin/src/layout/head.html'), 'utf8');
    const adminScripts = fs.readFileSync(path.join(rootDir, 'frontend/admin/src/layout/scripts.html'), 'utf8');

    expect(userHead).toContain('/assets/css/tokens.css');
    expect(userHead).toContain('/assets/vendor/lucide.min.js');
    expect(userHead.includes('unpkg.com/lucide@latest')).toBe(false);
    expect(userScripts.includes('lucide-auto-hydrator.js')).toBe(false);

    expect(adminHead).toContain('/assets/css/tokens.css');
    expect(adminHead).toContain('/assets/vendor/lucide.min.js');
    expect(adminHead.includes('unpkg.com/lucide@latest')).toBe(false);
    expect(adminScripts.includes('lucide-auto-hydrator.js')).toBe(false);
  });

  it('47.2 [FE-A11Y] Public portals include skip-link, <main id="main-content">, tokens.css & bugfixes', () => {
    const publicPages = ['plant.html', 'map.html', 'report.html', 'sub.html'];
    for (const p of publicPages) {
      const html = fs.readFileSync(path.join(rootDir, 'frontend/public', p), 'utf8');
      expect(html).toContain('class="skip-link"');
      expect(html).toContain('id="main-content"');
      expect(html).toContain('/assets/css/tokens.css');
      expect(html.includes('unpkg.com/lucide@latest')).toBe(false);
    }

    const mapHtml = fs.readFileSync(path.join(rootDir, 'frontend/public/map.html'), 'utf8');
    const plantHtml = fs.readFileSync(path.join(rootDir, 'frontend/public/plant.html'), 'utf8');
    const reportHtml = fs.readFileSync(path.join(rootDir, 'frontend/public/report.html'), 'utf8');
    const subHtml = fs.readFileSync(path.join(rootDir, 'frontend/public/sub.html'), 'utf8');

    expect(mapHtml).toContain('/assets/vendor/lucide.min.js');
    expect(plantHtml.includes('plant-book.onrender.com')).toBe(false);
    expect(plantHtml.includes('style="display: none; margin-top: 8px; padding: 8px 12px; background: #f0fdf4; border-radius: 8px; border: 1px solid #86efac; font-size: 12.5px; color: #166534; display: flex;')).toBe(false);
    expect(reportHtml).toContain('alt="Tanbao AgTech Logo"');
    expect(subHtml).toContain("onkeydown=\"if(event.key==='Enter'||event.key===' ')");
  });

  it('47.3 [BE-OBS-WS] Structured JSON logger redacts secrets; server correlates X-Request-Id & enforces WS tv/anon cap', () => {
    const { createStructuredLogger } = require(path.join(backendDir, 'utils/logger.js'));
    const lines = [];
    const testLogger = createStructuredLogger({ component: 'unit' }, (s) => lines.push(JSON.parse(s)));
    testLogger.info('audit_event', { requestId: 'req-123', password: 'secret-value', farmId: 7 });

    expect(lines.length).toBe(1);
    expect(lines[0].requestId).toBe('req-123');
    expect(lines[0].password).toBe('[REDACTED]');
    expect(lines[0].farmId).toBe(7);

    const serverSrc = fs.readFileSync(path.join(backendDir, 'server.js'), 'utf8');
    expect(serverSrc).toContain("res.setHeader('X-Request-Id', requestId)");
    expect(serverSrc).toContain('verifyWsSessionVersion');
    expect(serverSrc).toContain('MAX_ANON_WS_CLIENTS');
    expect(serverSrc).toContain('TOKEN_REVOKED');
  });

  it('47.4 [BE-LOGIC] Quiet hours Asia/Ho_Chi_Minh, Hash-Chain Advisory Lock, unified global_did, /onboard-lead tv & scheduler lock', () => {
    const dispatcher = require(path.join(backendDir, 'services/notificationDispatcher.js'));
    const vnNightPref = { quiet_hours_enabled: true, quiet_start: '22:00', quiet_end: '06:00', timezone: 'Asia/Ho_Chi_Minh' };
    // 16:00 UTC = 23:00 Asia/Ho_Chi_Minh (within 22:00-06:00)
    expect(dispatcher.isWithinQuietHours(vnNightPref, new Date('2026-11-26T16:00:00.000Z'))).toBe(true);
    // 03:00 UTC = 10:00 Asia/Ho_Chi_Minh (outside 22:00-06:00)
    expect(dispatcher.isWithinQuietHours(vnNightPref, new Date('2026-11-26T03:00:00.000Z'))).toBe(false);

    const helpersSrc = fs.readFileSync(path.join(backendDir, 'routes/plants/helpers.js'), 'utf8');
    const farmsSvcDir = path.join(backendDir, 'services/farms');
    const farmsSrc = fs.readFileSync(path.join(backendDir, 'routes/farms.js'), 'utf8') + '\n' + fs.readdirSync(farmsSvcDir).filter(f => f.endsWith('.js')).map(f => fs.readFileSync(path.join(farmsSvcDir, f), 'utf8')).join('\n');
    const authSrc = fs.readFileSync(path.join(backendDir, 'routes/auth.js'), 'utf8');
    const pullSrc = fs.readFileSync(path.join(backendDir, 'services/iotPullService.js'), 'utf8');

    expect(helpersSrc).toContain('lockClient');
    expect(farmsSrc).toContain('ORDER BY pl.id ASC');
    expect(farmsSrc).toContain('did:agtech:vn:farm:${farm.id}');
    expect(farmsSrc.includes('did:agtech:vn:farm-${farm.id}')).toBe(false);
    expect(authSrc).toContain('tv: Number(user.token_version || 1)');
    expect(pullSrc).toContain('isPullTickRunning');
  });

  it('47.5 [INFRA-GOV] Nginx X-Accel-Redirect, Synology Compose limits/logs, Dependabot, iOS CI gate & Data Governance docs', () => {
    const nginxConf = fs.readFileSync(path.join(rootDir, 'infra/nginx/nas.conf'), 'utf8');
    const synCompose = fs.readFileSync(path.join(rootDir, 'docker-compose.synology.yml'), 'utf8');
    const nasCompose = fs.readFileSync(path.join(rootDir, 'docker-compose.nas.yml'), 'utf8');
    const dependabot = fs.readFileSync(path.join(rootDir, '.github/dependabot.yml'), 'utf8');
    const iosWf = fs.readFileSync(path.join(rootDir, '.github/workflows/build-ios.yml'), 'utf8');
    const dataGovDoc = fs.readFileSync(path.join(rootDir, 'docs/brain/09_DATA_GOVERNANCE_DICTIONARY.md'), 'utf8');
    const poDoc = fs.readFileSync(path.join(rootDir, 'docs/brain/10_PHASE2_RELEASE_ACCEPTANCE.md'), 'utf8');

    expect(nginxConf).toContain('X-Nginx-Proxy 1');
    expect(synCompose).toContain('ENABLE_ACCEL_REDIRECT: "true"');
    expect(synCompose).toContain('mem_limit:');
    expect(synCompose).toContain('max-size: "20m"');
    expect(nasCompose).toContain('ENABLE_ACCEL_REDIRECT: "true"');
    expect(dependabot).toContain('package-ecosystem: "npm"');
    expect(iosWf.includes('flutter test --reporter expanded || true')).toBe(false);
    expect(dataGovDoc).toContain('13/2023/NĐ-CP');
    expect(poDoc).toContain('AC-2.1');
  });
});
