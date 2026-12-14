const fs = require('fs');
const path = require('path');
const { describe, it, expect } = require('../test-framework');

const rootDir = path.resolve(__dirname, '../../..');
const backendDir = path.join(rootDir, 'backend');

describe('Suite 49: Phase 4 Over-9.0 Excellence (Offline Icon Consolidation, rAF Motion, DB Retention & Zero-Trust CI)', () => {
  it('49.1 [PERF-FE] Zero FA/BI CDN & Tesseract eager load; Lucian/UX refinements (toast, rAF resize, 1x refreshIcons, h3 selector)', () => {
    const htmlTargets = [
      'frontend/user/src/layout/head.html',
      'frontend/user/src/layout/scripts.html',
      'frontend/admin/src/layout/head.html',
      'frontend/public/plant.html',
      'frontend/public/report.html',
      'frontend/public/sub.html'
    ];
    for (const rel of htmlTargets) {
      const content = fs.readFileSync(path.join(rootDir, rel), 'utf8');
      expect(content.includes('font-awesome')).toBe(false);
      expect(content.includes('bootstrap-icons')).toBe(false);
      expect(content.includes('tesseract.min.js')).toBe(false);
    }

    const subHtml = fs.readFileSync(path.join(rootDir, 'frontend/public/sub.html'), 'utf8');
    expect(subHtml.includes('fa-solid fa-spinner')).toBe(false);
    expect(subHtml).toContain('data-lucide="loader-2"');

    const plantsJs = fs.readFileSync(path.join(rootDir, 'frontend/user/js/modules/plants.js'), 'utf8');
    expect(plantsJs.includes("alert('Vui lòng nhập Tên Trang trại.')")).toBe(false);
    expect(plantsJs.includes("alert('Lỗi khi cập nhật trang trại:")).toBe(false);

    const iotModulesJs = fs.readFileSync(path.join(rootDir, 'frontend/admin/js/iot-modules.js'), 'utf8');
    expect(iotModulesJs).toContain('studioResizeRaf');
    expect(iotModulesJs).toContain('cardsResizeRaf');

    const adminAppJs = fs.readFileSync(path.join(rootDir, 'frontend/admin/js/app.js'), 'utf8');
    expect(adminAppJs.includes('setTimeout(window.refreshIcons, 250)')).toBe(false);
    expect(adminAppJs).toContain('requestAnimationFrame(() => window.refreshIcons())');

    const plantsIotCss = fs.readFileSync(path.join(rootDir, 'frontend/user/css/plants-iot.css'), 'utf8');
    expect(plantsIotCss).toContain('.iot-normalized-header h3');
  });

  it('49.2 [DB-GOV] Migration 025 adds time-series indexes & purge_expired_operational_data; Compose mounts init-nas-roles; supplies /usages uses tx', () => {
    const mig025 = fs.readFileSync(path.join(backendDir, 'db/migrations/025_phase4_perf_indexes_and_retention.sql'), 'utf8');
    expect(mig025).toContain('idx_audit_logs_created_at');
    expect(mig025).toContain('idx_data_audit_logs_created_at');
    expect(mig025).toContain('idx_iot_readings_device_metric_time');
    expect(mig025).toContain('idx_farm_iot_sensors_module_updated');
    expect(mig025).toContain('purge_expired_operational_data');

    const synCompose = fs.readFileSync(path.join(rootDir, 'docker-compose.synology.yml'), 'utf8');
    const nasCompose = fs.readFileSync(path.join(rootDir, 'docker-compose.nas.yml'), 'utf8');
    expect(synCompose).toContain('init-nas-roles.sql:/docker-entrypoint-initdb.d/02_roles.sql:ro');
    expect(nasCompose).toContain('init-nas-roles.sql:/docker-entrypoint-initdb.d/02_roles.sql:ro');

    const supSvcDir = path.join(backendDir, 'services/supplies');
    const suppliesSrc = fs.readFileSync(path.join(backendDir, 'routes/supplies.js'), 'utf8') + '\n' + fs.readdirSync(supSvcDir).filter(f => f.endsWith('.js')).map(f => fs.readFileSync(path.join(supSvcDir, f), 'utf8')).join('\n');
    expect(suppliesSrc).toContain('SELECT * FROM supplies WHERE id = $1 FOR UPDATE');
    expect(suppliesSrc).toContain("await client.query('COMMIT')");
  });

  it('49.3 [SEC-CI] TRUST_PROXY_HOPS configurable, /api/nfc DLP-protected, Admin cookie DLP actor, CSP form-action & CodeQL + npm audit', () => {
    const serverSrc = fs.readFileSync(path.join(backendDir, 'server.js'), 'utf8');
    expect(serverSrc).toContain('TRUST_PROXY_HOPS');
    expect(serverSrc).toContain("app.use('/api/nfc', dlpAntiExfiltration");

    const dlpSrc = fs.readFileSync(path.join(backendDir, 'middleware/dlpAntiExfiltration.js'), 'utf8');
    expect(dlpSrc).toContain('extractAuthCredential');

    const secHeadersSrc = fs.readFileSync(path.join(backendDir, 'middleware/securityHeaders.js'), 'utf8');
    expect(secHeadersSrc).toContain("form-action 'self'");
    expect(secHeadersSrc).toContain('STRICT_CSP_NO_UNSAFE_INLINE');

    const codeqlYaml = fs.readFileSync(path.join(rootDir, '.github/workflows/codeql.yml'), 'utf8');
    const ciYaml = fs.readFileSync(path.join(rootDir, '.github/workflows/ci-quality-gate.yml'), 'utf8');
    expect(codeqlYaml).toContain('github/codeql-action/analyze@v3');
    expect(ciYaml).toContain('npm audit --omit=dev --audit-level=critical');
  });
});
