const fs = require('fs');
const path = require('path');
const { describe, it, expect } = require('../test-framework');

const rootDir = path.resolve(__dirname, '../../..');
const backendDir = path.join(rootDir, 'backend');

describe('Suite 48: Phase 3 Enterprise Governance (SLSA Digest Pin, CycloneDX SBOM, SRE Alerting & ISO 22301/27031/20000-1)', () => {
  it('48.1 [SLSA-PIN] Dockerfile & Compose files pin immutable @sha256: digests; render.yaml uses npm ci; SECURITY.md exists', () => {
    const dockerfile = fs.readFileSync(path.join(rootDir, 'Dockerfile'), 'utf8');
    const synCompose = fs.readFileSync(path.join(rootDir, 'docker-compose.synology.yml'), 'utf8');
    const nasCompose = fs.readFileSync(path.join(rootDir, 'docker-compose.nas.yml'), 'utf8');
    const renderYaml = fs.readFileSync(path.join(rootDir, 'render.yaml'), 'utf8');
    const securityMd = fs.readFileSync(path.join(rootDir, 'SECURITY.md'), 'utf8');

    expect(dockerfile).toContain('FROM node:20-alpine@sha256:');
    expect(synCompose).toContain('postgis/postgis:16-3.4-alpine@sha256:');
    expect(synCompose).toContain('redis:7.4-alpine@sha256:');
    expect(synCompose).toContain('nginx:1.27-alpine@sha256:');
    expect(nasCompose).toContain('postgis/postgis:16-3.4-alpine@sha256:');
    expect(nasCompose).toContain('redis:7.4-alpine@sha256:');
    expect(nasCompose).toContain('nginx:1.27-alpine@sha256:');
    expect(renderYaml).toContain('npm ci --omit=dev');
    expect(renderYaml.includes('npm install --omit=dev')).toBe(false);
    expect(securityMd).toContain('NIST SSDF');
  });

  it('48.2 [SBOM-CDX] Generates valid CycloneDX 1.5 SBOM with purls & hashes and wires CI artifact upload', () => {
    const { generateCycloneDxSbom } = require(path.join(backendDir, 'scripts/generate-sbom.js'));
    const sbom = generateCycloneDxSbom({ write: false });

    expect(sbom.bomFormat).toBe('CycloneDX');
    expect(sbom.specVersion).toBe('1.5');
    expect(String(sbom.serialNumber).startsWith('urn:uuid:')).toBe(true);
    expect(sbom.metadata && sbom.metadata.component && sbom.metadata.component.name).toBe('plant-book-backend');
    expect(Array.isArray(sbom.components) && sbom.components.length > 10).toBe(true);
    expect(String(sbom.components[0].purl).startsWith('pkg:npm/')).toBe(true);

    const pkgJson = JSON.parse(fs.readFileSync(path.join(backendDir, 'package.json'), 'utf8'));
    expect(pkgJson.scripts && pkgJson.scripts.sbom).toBe('node scripts/generate-sbom.js');

    const sbomPath = path.join(backendDir, 'sbom.cdx.json');
    expect(fs.existsSync(sbomPath)).toBe(true);

    const ciYaml = fs.readFileSync(path.join(rootDir, '.github/workflows/ci-quality-gate.yml'), 'utf8');
    expect(ciYaml).toContain('npm run sbom');
    expect(ciYaml).toContain('sbom-cyclonedx');
  });

  it('48.3 [SRE-ALERT] Prometheus config loads alert_rules.yml with 4 SLO rules (Down, ErrorRate, P95, EventLoopLag)', () => {
    const promYml = fs.readFileSync(path.join(rootDir, 'monitoring/prometheus.yml'), 'utf8');
    const rulesYml = fs.readFileSync(path.join(rootDir, 'monitoring/alert_rules.yml'), 'utf8');

    expect(promYml).toContain('alert_rules.yml');
    expect(rulesYml).toContain('PlantBookBackendDown');
    expect(rulesYml).toContain('PlantBookHighErrorRate');
    expect(rulesYml).toContain('PlantBookHighLatencyP95');
    expect(rulesYml).toContain('PlantBookEventLoopLag');
  });

  it('48.4 [ISO-GOV] Enterprise Governance doc covers ISO 22301, ISO/IEC 27031 (RTO/RPO + Drill), ISO/IEC 20000-1 & SRE/SLO', () => {
    const govDoc = fs.readFileSync(path.join(rootDir, 'docs/brain/11_BCP_DR_ITSM_SLO_GOVERNANCE.md'), 'utf8');
    expect(govDoc).toContain('ISO 22301');
    expect(govDoc).toContain('ISO/IEC 27031');
    expect(govDoc).toContain('ISO/IEC 20000-1');
    expect(govDoc).toContain('RTO');
    expect(govDoc).toContain('RPO');
    expect(govDoc).toContain('Error Budget');
    expect(govDoc).toContain('-VerifyRestore');
  });
});
