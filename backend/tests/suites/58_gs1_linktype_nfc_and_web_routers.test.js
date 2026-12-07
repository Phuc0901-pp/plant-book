const fs = require('fs');
const path = require('path');
const { describe, it, expect } = require('../test-framework');
const { suggestCompleteGs1Code } = require('../../modules/gs1/gs1.checkdigit');
const { normalizeLinkType, GS1_LINK_TYPES, renderGs1LinkTypeHtml } = require('../../modules/gs1/gs1.linktype');
const UserRouter = require('../../../frontend/user/js/router');

describe('Suite 58: GS1 LinkType, NFC-to-GS1 Redirect & RFC 3986 Web Routers', () => {
  it('58.1 [GS1-LINKTYPE-NFC] resolves certificationInfo and locationInfo SSR & JSON linkTypes', async () => {
    expect(normalizeLinkType('gs1:certificationInfo')).toBe(GS1_LINK_TYPES.CERTIFICATION);
    expect(normalizeLinkType('locationInfo')).toBe(GS1_LINK_TYPES.LOCATION);
    expect(normalizeLinkType('unknown')).toBe(null);

    const gtin = suggestCompleteGs1Code('0893999900029');
    const htmlCert = renderGs1LinkTypeHtml({
      linkType: GS1_LINK_TYPES.CERTIFICATION,
      identity: { entity_type: 'plant', entity_id: 228, gtin, gln: '8939999000291', gs1_path: `/01/${gtin}/21/P001-228`, vnuid_hash: '0xabc123' },
      entity: { plant_type: 'Sầu riêng', health_status: 'Tốt' },
      farm: { name: 'Vườn A', vietgap_cert_code: 'VG-2026', latitude: 10.77, longitude: 106.66 },
      logs: [{ log_type: 'Bón phân', log_date: '2026-12-01' }],
      lang: 'vi',
      origin: 'https://dev.plant-book.onrender.com',
    });
    expect(htmlCert.includes('VG-2026')).toBe(true);
    expect(htmlCert.includes('0xabc123')).toBe(true);

    const htmlLoc = renderGs1LinkTypeHtml({
      linkType: GS1_LINK_TYPES.LOCATION,
      identity: { entity_type: 'plant', entity_id: 228, gtin, gln: '8939999000291', gs1_path: `/01/${gtin}/21/P001-228` },
      entity: { tree_code: 'P001-228' },
      farm: { name: 'Vườn A', puc_code: 'PUC-01', latitude: 10.771234, longitude: 106.661234 },
      lang: 'vi',
      origin: 'https://dev.plant-book.onrender.com',
    });
    expect(htmlLoc.includes('10.771234, 106.661234')).toBe(true);
    expect(htmlLoc.includes('PUC-01')).toBe(true);
  });

  it('58.2 [USER-RFC3986-ROUTER] parses and builds canonical /user/<page> URLs with tabs, modals, and pagination', () => {
    const built = UserRouter.buildUrl({ page: 'myplants', tab: 'care', modal: 'plant', id: '42', p: '3' });
    expect(built).toBe('/user/myplants?tab=care&modal=plant&id=42&p=3');

    const parsedCanonical = UserRouter.parseUrl('/user/myplants', '?tab=care&modal=plant&id=42&p=3');
    expect(parsedCanonical.page).toBe('myplants');
    expect(parsedCanonical.tab).toBe('care');
    expect(parsedCanonical.modal).toBe('plant');
    expect(parsedCanonical.id).toBe('42');
    expect(parsedCanonical.p).toBe('3');

    const parsedLegacy = UserRouter.parseUrl('/usr-12345678/supplies', '');
    expect(parsedLegacy.page).toBe('supplies');

    const userScripts = fs.readFileSync(path.join(__dirname, '../../../frontend/user/src/layout/scripts.html'), 'utf8');
    expect(userScripts.includes('/user/js/router.js')).toBe(true);
  });

  it('58.3 [ADMIN-DEEPLINK-GS1] standardizes /admin/... URLs, retains /adm-* compat, and exposes GS1 direct links', () => {
    const adminApp = fs.readFileSync(path.join(__dirname, '../../../frontend/admin/js/app.js'), 'utf8');
    const adminPlants = fs.readFileSync(path.join(__dirname, '../../../frontend/admin/js/plants.js'), 'utf8');
    const serverSrc = fs.readFileSync(path.join(__dirname, '../../server.js'), 'utf8');

    expect(adminApp.includes('const basePath = `/admin/${routeSlug}`;')).toBe(true);
    expect(adminApp.includes("parts[0].startsWith('adm-')")).toBe(true);
    expect(adminApp.includes("['tab', 'view', 'farm', 'table', 'modal', 'id', 'p', 'q']")).toBe(true);
    expect(adminPlants.includes('/nfc/')).toBe(true);
    expect(serverSrc.includes('LEFT JOIN public.gs1_identities g')).toBe(true);
  });
});
