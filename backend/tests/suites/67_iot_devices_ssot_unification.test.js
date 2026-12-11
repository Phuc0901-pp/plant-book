const fs = require('fs');
const path = require('path');
const { describe, it, expect } = require('../test-framework');

const rootDir = path.resolve(__dirname, '../../..');

describe('Suite 67: Admin IoT Devices & Modules SSOT Unification', () => {
  it('67.1 [DB-SSOT] backend/routes/database.js includes farm_iot_modules and protects auth_config_enc', () => {
    const dbRoute = fs.readFileSync(path.join(rootDir, 'backend/routes/database.js'), 'utf8');
    expect(dbRoute.includes("'farm_iot_modules'")).toBe(true);
    expect(dbRoute.includes("'auth_config_enc'")).toBe(true);
  });

  it('67.2 [NO-MOCK-SOIL] frontend/admin/js/devices.js removes hardcoded mock soilDepthData', () => {
    const devicesJs = fs.readFileSync(path.join(rootDir, 'frontend/admin/js/devices.js'), 'utf8');
    expect(devicesJs.includes('const soilDepthData')).toBe(false);
    expect(devicesJs.includes('N: 130 | P: 40 | K: 200')).toBe(false);
    expect(devicesJs.includes('PBAdminDevicesSsot')).toBe(true);
  });

  it('67.3 [SSOT-MODULE] devices-iot-ssot.js < 180 lines, queries /admin/iot-modules & uses Lucian #439/#039', () => {
    const modPath = path.join(rootDir, 'frontend/admin/js/modules/devices-iot-ssot.js');
    expect(fs.existsSync(modPath)).toBe(true);
    const src = fs.readFileSync(modPath, 'utf8');
    const lines = src.split('\n').length;
    expect(lines < 180).toBe(true);
    expect(src.includes('/admin/iot-modules')).toBe(true);
    expect(src.includes("showPage('iot-modules')")).toBe(true);
    expect(src.includes('u439-sk') && src.includes('u039-tabs')).toBe(true);
  });

  it('67.4 [LEGACY-COMPAT] backend/routes/devices.js preserves legacy telemetry-ingest and list routes', () => {
    const devRoute = fs.readFileSync(path.join(rootDir, 'backend/routes/devices.js'), 'utf8');
    expect(devRoute.includes('/telemetry-ingest')).toBe(true);
    expect(devRoute.includes("router.get('/', auth")).toBe(true);
  });
});
