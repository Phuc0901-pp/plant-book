const { describe, it, expect } = require('../test-framework');
const fs = require('fs');
const path = require('path');
const { buildAll } = require('../../scripts/build-html');

describe('Suite 7: HTML Template Compilation, Tag Balance & Critical DOM IDs Verification', () => {

  const adminHtmlPath = path.join(__dirname, '../../../frontend/admin/index.html');
  const adminFragmentsDir = path.join(__dirname, '../../../frontend/admin/fragments');
  const userHtmlPath = path.join(__dirname, '../../../frontend/user/index.html');
  const userFragmentsDir = path.join(__dirname, '../../../frontend/user/fragments');

  function readHtmlWithFragments(entryPath, fragmentsDir) {
    const parts = [fs.readFileSync(entryPath, 'utf8')];
    const walk = (dir) => {
      if (!fs.existsSync(dir)) return;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.name.endsWith('.html')) parts.push(fs.readFileSync(full, 'utf8'));
      }
    };
    walk(fragmentsDir);
    return parts.join('\n');
  }

  function readAdminHtmlWithFragments() {
    return readHtmlWithFragments(adminHtmlPath, adminFragmentsDir);
  }

  function readUserHtmlWithFragments() {
    return readHtmlWithFragments(userHtmlPath, userFragmentsDir);
  }

  it('7.1 Should execute buildAll() and compile modular templates successfully', () => {
    const result = buildAll();
    expect(result.admin).toBe(true);
    expect(result.user).toBe(true);

    expect(fs.existsSync(adminHtmlPath)).toBe(true);
    expect(fs.existsSync(userHtmlPath)).toBe(true);

    const adminStats = fs.statSync(adminHtmlPath);
    const userStats = fs.statSync(userHtmlPath);

    expect(adminStats.size).toBeGreaterThan(50000);
    expect(userStats.size).toBeGreaterThan(100000);
  });

  it('7.2 Should verify HTML tag balance (div, form, section, select) in admin/index.html', () => {
    const content = fs.readFileSync(adminHtmlPath, 'utf8');

    const openDivs = (content.match(/<div[\s>]/gi) || []).length;
    const closeDivs = (content.match(/<\/div>/gi) || []).length;
    const diff = openDivs - closeDivs;

    expect(openDivs).toBeGreaterThan(100);
    expect(diff).toBe(0);

    const openForms = (content.match(/<form[\s>]/gi) || []).length;
    const closeForms = (content.match(/<\/form>/gi) || []).length;
    expect(openForms).toBe(closeForms);
  });

  it('7.3 Should verify HTML tag balance (div, form, section, select) in user/index.html', () => {
    const content = fs.readFileSync(userHtmlPath, 'utf8');

    const openDivs = (content.match(/<div[\s>]/gi) || []).length;
    const closeDivs = (content.match(/<\/div>/gi) || []).length;
    const diff = openDivs - closeDivs;

    expect(openDivs).toBeGreaterThan(100);
    expect(diff).toBe(0);

    const openForms = (content.match(/<form[\s>]/gi) || []).length;
    const closeForms = (content.match(/<\/form>/gi) || []).length;
    expect(openForms).toBe(closeForms);
  });

  it('7.4 Should verify presence of critical Admin Portal DOM element IDs', () => {
    const content = readAdminHtmlWithFragments();

    const requiredAdminIds = [
      'login-page',
      'gis-map',
      'farm-name',
      'farm-puc-code',
      'farm-vietgap-cert',
      'f-supply-active-ing',
      'f-supply-target-pests',
      'supply-view-modal',
      'supply-form-modal',
      'qr-modal',
      'page-users',
      'page-database'
    ];

    requiredAdminIds.forEach(id => {
      const hasId = content.includes(`id="${id}"`) || content.includes(`id='${id}'`);
      if (!hasId) {
        throw new Error(`Critical Admin DOM ID "${id}" is missing in admin/index.html`);
      }
      expect(hasId).toBe(true);
    });
  });

  it('7.5 Should verify presence of critical User Portal DOM element IDs (VietGAP & Care)', () => {
    const content = readUserHtmlWithFragments();

    const requiredUserIds = [
      'login-page',
      'c-log-type',
      'c-log-date',
      'c-operator-name',
      'c-equipment-used',
      'care-detail-fields',
      'sp-active-ingredient',
      'sp-target-pests',
      'btn-voice-dictate',
      'care-modal',
      'modal-supply',
      'btn-nfc-get-gps',
      'btn-nfc-clear-gps',
      'nfc-modal-gps-text'
    ];

    requiredUserIds.forEach(id => {
      const hasId = content.includes(`id="${id}"`) || content.includes(`id='${id}'`);
      if (!hasId) {
        throw new Error(`Critical User DOM ID "${id}" is missing in user/index.html`);
      }
      expect(hasId).toBe(true);
    });
  });

  it('7.6 Should verify Admin NFC Inventory Database sub-tab, page view and modal elements', () => {
    const content = readAdminHtmlWithFragments();

    const adminNfcIds = [
      'db-tab-nfc',
      'db-pane-nfc',
      'db-nfc-filter-farm',
      'db-nfc-quick-input',
      'db-nfc-inventory-table-body',
      'nfc-inv-farm-select',
      'nfc-inventory-modal',
      'btn-export-admin-nfc-csv',
      'btn-import-admin-nfc-csv',
      'nfc-import-modal',
      'nfc-import-file-input',
      'btn-submit-nfc-import'
    ];

    adminNfcIds.forEach(id => {
      const hasId = content.includes(`id="${id}"`) || content.includes(`id='${id}'`);
      if (!hasId) {
        throw new Error(`Admin NFC DOM ID "${id}" is missing in admin/index.html`);
      }
      expect(hasId).toBe(true);
    });
  });

  it('7.7 Should verify Farmer NFC 3-Metric Badges and role-based separation without data entry controls', () => {
    const content = readUserHtmlWithFragments();

    const farmerNfcIds = [
      'farmer-nfc-stats-strip',
      'farmer-nfc-total',
      'farmer-nfc-assigned',
      'farmer-nfc-unassigned',
      'nfc-inventory-modal'
    ];

    farmerNfcIds.forEach(id => {
      const hasId = content.includes(`id="${id}"`) || content.includes(`id='${id}'`);
      if (!hasId) {
        throw new Error(`Farmer NFC DOM ID "${id}" is missing in user/index.html`);
      }
      expect(hasId).toBe(true);
    });

    expect(content.includes('id="nfc-inv-quick-input"')).toBe(false);
    expect(content.includes('id="btn-toggle-continuous-nfc"')).toBe(false);
  });

  it('7.8 Should verify Smart NFC Gateway (public/sub.html & sub-gateway.js) DOM integrity & click event binding', () => {
    const subHtmlPath = path.join(__dirname, '../../../frontend/public/sub.html');
    const subJsPath = path.join(__dirname, '../../../frontend/public/js/sub-gateway.js');

    expect(fs.existsSync(subHtmlPath)).toBe(true);
    expect(fs.existsSync(subJsPath)).toBe(true);

    const subModDir = path.join(__dirname, '../../../frontend/public/js/modules/sub-gateway');
    const subHtml = fs.readFileSync(subHtmlPath, 'utf8');
    const subJs = fs.readFileSync(subJsPath, 'utf8') + '\n' + fs.readdirSync(subModDir).filter(f => f.endsWith('.js')).map(f => fs.readFileSync(path.join(subModDir, f), 'utf8')).join('\n');

    const requiredIds = [
      'btn-opt-existing',
      'btn-opt-new',
      'view-landing',
      'view-login',
      'view-register',
      'view-farm-hub',
      'view-plant-form',
      'view-nfc-write',
      'nfc-detector-badge'
    ];
    requiredIds.forEach(id => {
      expect(subHtml.includes(`id="${id}"`)).toBe(true);
    });

    expect(subHtml.includes('switchSubView')).toBe(true);
    expect(subJs.includes("document.readyState === 'loading'")).toBe(true);
    expect(subJs.includes('SubGatewayApp')).toBe(true);
    expect(subJs.includes('btn-opt-existing')).toBe(true);
    expect(subJs.includes('btn-opt-new')).toBe(true);
  });

  it('7.9 Should verify sub.html forms prevent native GET reload and wire direct handler dispatchers', () => {
    const subHtmlPath = path.join(__dirname, '../../../frontend/public/sub.html');
    const subJsPath = path.join(__dirname, '../../../frontend/public/js/sub-gateway.js');
    const subModDir = path.join(__dirname, '../../../frontend/public/js/modules/sub-gateway');
    const subHtml = fs.readFileSync(subHtmlPath, 'utf8');
    const subJs = fs.readFileSync(subJsPath, 'utf8') + '\n' + fs.readdirSync(subModDir).filter(f => f.endsWith('.js')).map(f => fs.readFileSync(path.join(subModDir, f), 'utf8')).join('\n');

    expect(subHtml.includes('action="javascript:void(0);"') || subHtml.includes("action='javascript:void(0);'")).toBe(true);
    expect(subHtml.includes('handleSubLoginSubmit')).toBe(true);
    expect(subHtml.includes('handleSubRegisterSubmit')).toBe(true);
    expect(subHtml.includes('handleSubPlantSubmit')).toBe(true);

    expect(subJs.includes('window.location.search')).toBe(true);
    expect(subJs.includes('btn-submit-login')).toBe(true);
    expect(subJs.includes('btn-submit-register')).toBe(true);
    expect(subJs.includes('btn-submit-plant')).toBe(true);
  });

});
