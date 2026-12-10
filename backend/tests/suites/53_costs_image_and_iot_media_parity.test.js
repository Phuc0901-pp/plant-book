const fs = require('fs');
const path = require('path');
const { describe, it, expect } = require('../test-framework');

const rootDir = path.resolve(__dirname, '../../..');
const backendDir = path.join(rootDir, 'backend');
const mobileDir = path.join(rootDir, 'mobile_app');

describe('Suite 53: Mobile Admin Webapp Parity (Supply Images, IoT Modules, Media API & WebView Guard)', () => {
  it('53.1 [COST-IMAGES] backend/routes/costs.js selects s.image_url and supply_id in GET /consumables', () => {
    const costsSrc = fs.readFileSync(path.join(backendDir, 'routes/costs.js'), 'utf8');
    expect(costsSrc.includes('s.image_url')).toBe(true);
    expect(costsSrc.includes('s.id as supply_id')).toBe(true);
  });

  function readMobileApiBundle() {
    const apiDir = path.join(mobileDir, 'lib/services/api');
    return [
      fs.readFileSync(path.join(mobileDir, 'lib/services/api_service.dart'), 'utf8'),
      ...(fs.existsSync(apiDir) ? fs.readdirSync(apiDir).filter(f => f.endsWith('.dart')).map(f => fs.readFileSync(path.join(apiDir, f), 'utf8')) : [])
    ].join('\n');
  }

  it('53.2 [MEDIA-REAL-API] AdminMediaPage removes fake Unsplash URLs and loads /api/plants/media/all via ApiService', () => {
    const mediaDart = fs.readFileSync(path.join(mobileDir, 'lib/pages/admin/admin_media_page.dart'), 'utf8');
    const apiDart = readMobileApiBundle();
    expect(mediaDart.includes('unsplash.com')).toBe(false);
    expect(mediaDart.includes('fetchAllPlantMedia')).toBe(true);
    expect(apiDart.includes('/plants/media/all')).toBe(true);
    expect(apiDart.includes('resolveMediaUrl')).toBe(true);
  });

  it('53.3 [WEBVIEW-GIS-GUARD] InteractiveGisMapWidget guards WebViewController behind kIsWeb', () => {
    const gisDart = fs.readFileSync(path.join(mobileDir, 'lib/components/interactive_gis_map_widget.dart'), 'utf8');
    expect(gisDart.includes('if (kIsWeb)') || gisDart.includes('!kIsWeb')).toBe(true);
    expect(gisDart.includes('WebViewController')).toBe(true);
  });

  it('53.4 [IOT-AND-USERS-PARITY] AdminDrawer & AdminDevicePage use "Gắn thiết bị IoT" + /admin/iot-modules, AdminUserPage builds parent-sub tree', () => {
    const drawerDart = fs.readFileSync(path.join(mobileDir, 'lib/components/admin_drawer.dart'), 'utf8');
    const deviceDart = fs.readFileSync(path.join(mobileDir, 'lib/pages/admin/admin_device_page.dart'), 'utf8');
    const userDart = fs.readFileSync(path.join(mobileDir, 'lib/pages/admin/admin_user_page.dart'), 'utf8');
    const apiDart = readMobileApiBundle();

    expect(drawerDart.includes('Gắn thiết bị IoT')).toBe(true);
    expect(deviceDart.includes('Gắn thiết bị IoT')).toBe(true);
    expect(deviceDart.includes('fetchIotModules') && deviceDart.includes('testIotModule')).toBe(true);
    expect(apiDart.includes('/admin/iot-modules')).toBe(true);
    expect(userDart.includes('buildUserHierarchyTree') && userDart.includes('Có Sub-user')).toBe(true);
  });
});
