(function() {
  const originalAddEventListener = EventTarget.prototype.addEventListener;
  EventTarget.prototype.addEventListener = function(type, listener, options) {
    if (['touchstart', 'touchmove', 'wheel', 'mousewheel'].includes(type)) {
      if (typeof options === 'boolean') {
        options = { capture: options, passive: true };
      } else if (typeof options === 'object' && options !== null && options.passive === undefined) {
        options = Object.assign({}, options, { passive: true });
      } else if (options === undefined) {
        options = { passive: true };
      }
    }
    return originalAddEventListener.call(this, type, listener, options);
  };
})();

var API = '/api';
var token = '';
var currentUser = null;

window.refreshIcons = function() {
  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    window.lucide.createIcons();
  }
};
var editingPlantId = null;
var editingSchemaId = null;
var schemaFields = [];
var schemasCache = [];

var dashboardMap = null;
var dashboardMarkers = [];
var allFarms = [];
var allPlants = [];
var allRecentLogs = [];
var currentDashboardFilter = 'all';

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const openModals = Array.from(document.querySelectorAll('.modal-overlay')).filter(
    el => el.style.display && el.style.display !== 'none'
  );
  if (openModals.length > 0) {
    const topModal = openModals[openModals.length - 1];
    topModal.style.display = 'none';
    if (typeof window.syncAdminUrl === 'function') window.syncAdminUrl({ modal: null, id: null });
  }
});

let _adminRefreshInFlight = null;
async function tryAdminRefreshJwtToken() {
  const hasCsrf = typeof window.getAdminCsrfToken === 'function' && Boolean(window.getAdminCsrfToken());
  if (!token && !hasCsrf) return false;
  if (_adminRefreshInFlight) return _adminRefreshInFlight;
  _adminRefreshInFlight = (async () => {
    try {
      const fetchOpts = typeof window.buildAdminFetchOptions === 'function'
        ? window.buildAdminFetchOptions({ method: 'POST' }, token)
        : {
            method: 'POST',
            credentials: 'include',
            headers: token ? { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' } : { 'Content-Type': 'application/json' }
          };
      const r = await fetch(`${API}/auth/refresh`, fetchOpts);
      if (!r.ok) return false;
      const d = await r.json().catch(() => ({}));
      if (d && d.token) {
        token = d.token;
        return true;
      }
      return false;
    } catch (_) {
      return false;
    } finally {
      _adminRefreshInFlight = null;
    }
  })();
  return _adminRefreshInFlight;
}

async function api(path, opts = {}) {
  const fetchOpts = typeof window.buildAdminFetchOptions === 'function'
    ? window.buildAdminFetchOptions(opts, token)
    : {
        ...opts,
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
          ...(opts.headers || {})
        }
      };
  const res = await fetch(API + path, fetchOpts);
  const hasCsrf = typeof window.getAdminCsrfToken === 'function' && Boolean(window.getAdminCsrfToken());
  if (res.status === 401 && !opts._retriedAfterRefresh && !path.includes('/auth/login') && !path.includes('/auth/refresh') && (token || hasCsrf)) {
    const refreshed = await tryAdminRefreshJwtToken();
    if (refreshed) {
      return api(path, { ...opts, _retriedAfterRefresh: true });
    }
  }
let data;
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    data = await res.json();
  } else {
    const textData = await res.text();
    try {
      data = JSON.parse(textData);
    } catch (_) {
      if (!res.ok) {
        if (res.status === 401 && typeof logout === 'function') logout();
        throw new Error(`Máy chủ phản hồi lỗi (${res.status}). Vui lòng thử lại.`);
      }
      return textData;
    }
  }
  if (!res.ok) {
    if (res.status === 401) {
      if (typeof logout === 'function') logout();
    }
    throw new Error(data.error || `Lỗi HTTP ${res.status}`);
  }
  return data;
}

function toast(msg, type = 'success') {
  if (typeof window !== 'undefined' && typeof window.__lucianToast === 'function') {
    return window.__lucianToast(msg, type);
  }
  const toastEl = document.getElementById('toast');
  const iconEl = document.getElementById('toast-icon');
  const msgEl = document.getElementById('toast-msg');

  if (!toastEl || !msgEl) {
    console.log(`[TOAST ${type.toUpperCase()}] ${msg}`);
    return;
  }

  if (iconEl) {
    iconEl.innerHTML = type === 'success'
      ? '<i data-lucide="check-circle-2" class="lucide-sm" style="color:#4ade80"></i>'
      : (type === 'error' ? '<i data-lucide="x-circle" class="lucide-sm" style="color:#f87171"></i>' : '<i data-lucide="info" class="lucide-sm" style="color:#60a5fa"></i>');
  }
  msgEl.textContent = msg;
  toastEl.style.display = 'block';
  setTimeout(() => { toastEl.style.display = 'none'; }, 3500);
}

function esc(s) {
  return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#039;');
}

function fmtDate(d) {
  if (!d) return '—';
  try {
    return new Date(d).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
  } catch(e) {
    return String(d);
  }
}

function generateIsoPublicId(role, numId) {
  const prefix = role === 'admin' ? 'adm' : 'usr';
  const id = parseInt(numId) || 0;
  const val = Math.abs(((id * 1664525 + 1013904223) ^ 0x5B9A4C21) % 90000000) + 10000000;
  return `${prefix}-${val}`;
}

function getAdminPublicId() {
  if (currentUser && currentUser.public_id) return currentUser.public_id;
  if (currentUser && currentUser.id) return generateIsoPublicId(currentUser.role || 'admin', currentUser.id);
  return 'adm-84729104';
}

const adminPageRouteMap = {
  dashboard: 'dashboard',
  database: 'database',
  'db-check': 'database-check',
  gis: 'farms',
  plants: 'plants',
  nfc: 'nfc-inventory',
  cost: 'costs',
  devices: 'iot-devices',
  users: 'users',
  'ai-training': 'ai-training',
  'iot-modules': 'iot-modules',
  'gs1-console': 'gs1-console',
  schemas: 'crop-schemas',
  media: 'media'
};

const adminRoutePageMap = {
  '': 'dashboard',
  'dashboard': 'dashboard',
  'database': 'database',
  'database-check': 'db-check',
  'db-check': 'db-check',
  'ai-training': 'ai-training',
  'training': 'ai-training',
  'iot-modules': 'iot-modules',
  'gs1-console': 'gs1-console',
  'gs1': 'gs1-console',
  'farms': 'gis',
  'gis': 'gis',
  'plants': 'plants',
  'nfc': 'nfc',
  'nfc-inventory': 'nfc',
  'costs': 'cost',
  'cost': 'cost',
  'iot-devices': 'devices',
  'devices': 'devices',
  'users': 'users',
  'crop-schemas': 'schemas',
  'schemas': 'schemas',
  'media': 'media'
};

function getAdminPageUrl(page) {
  const routeSlug = adminPageRouteMap[page] || page;
  return `/admin/${routeSlug}`;
}

function parseAdminPageFromPath(pathname) {
  const cleanPath = (pathname || '').replace(/^\/+|\/+$/g, '');
  if (!cleanPath) return 'dashboard';

  const parts = cleanPath.split('/');
  if (parts[0] === 'admin') parts.shift();
  if (parts[0] && parts[0].startsWith('adm-')) parts.shift();

  const routeSlug = parts[0] || 'dashboard';
  return adminRoutePageMap[routeSlug] || 'dashboard';
}

function syncAdminUrl(params = {}) {
  if (!window.history || !window.history.pushState) return;

  const matchedPage = params.page || parseAdminPageFromPath(window.location.pathname);
  const routeSlug = adminPageRouteMap[matchedPage] || matchedPage;
  const currentSearch = new URLSearchParams(window.location.search);

  ['tab', 'view', 'farm', 'table', 'modal', 'id', 'p', 'q'].forEach((k) => {
    if (k in params) {
      if (params[k] && !(k === 'p' && Number(params[k]) <= 1)) currentSearch.set(k, params[k]);
      else currentSearch.delete(k);
    }
  });

  const queryString = currentSearch.toString();
  const basePath = `/admin/${routeSlug}`;
  const finalUrl = queryString ? `${basePath}?${queryString}` : basePath;

  if (window.location.pathname + window.location.search !== finalUrl) {
    window.history[params.replace ? 'replaceState' : 'pushState']({ page: matchedPage }, '', finalUrl);
  }
}
window.syncAdminUrl = syncAdminUrl;

async function showPage(page, pushUrl = true) {
  if (page === 'gis' || page === 'farms') {
    page = 'dashboard';
  } else if (page === 'plants') {
    page = 'database';
    if (typeof switchDatabaseTab === 'function') {
      setTimeout(() => switchDatabaseTab('cultivation'), 50);
    }
  } else if (page === 'nfc') {
    page = 'database';
    if (typeof switchDatabaseTab === 'function') {
      setTimeout(() => switchDatabaseTab('nfc'), 50);
    }
  } else if (page === 'devices') {
    page = 'database';
    if (typeof switchDatabaseTab === 'function') {
      setTimeout(() => switchDatabaseTab('devices'), 50);
    }
  } else if (page === 'schemas') {
    page = 'database';
    if (typeof switchDatabaseTab === 'function') {
      setTimeout(() => switchDatabaseTab('schemas'), 50);
    }
  } else if (page === 'db-check' || page === 'check') {
    page = 'database';
    if (typeof switchDatabaseTab === 'function') {
      setTimeout(() => switchDatabaseTab('check'), 50);
    }
  }

  const targetSection = document.getElementById(`page-${page}`);
  if (!targetSection) {
    console.warn(`Page section #page-${page} not found.`);
    return;
  }

  document.querySelectorAll('.page-section, .page-content').forEach(s => {
    s.classList.remove('active');
    s.style.display = 'none';
  });
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));

  targetSection.classList.add('active');
  targetSection.style.display = 'block';

  if (typeof window.refreshIcons === 'function') {
    requestAnimationFrame(() => window.refreshIcons());
  }

  const navItem = document.querySelector(`.nav-item[onclick*="'${page}'"]`);
  if (navItem) navItem.classList.add('active');

  if (pushUrl) {
    syncAdminUrl({ page, tab: null, farm: null, table: null, modal: null, id: null, p: null, q: null });
  }

  const titles = {
    dashboard: 'Dashboard GIS',
    database: 'Cơ sở dữ liệu & Vận hành',
    'db-check': 'Kiểm tra CSDL Schema',
    plants: 'Danh sách cây trồng',
    schemas: 'Cấu hình loại cây',
    media: 'Thư viện Media',
    users: 'Người dùng & Nông hộ',
    'ai-training': 'Huấn luyện AI Bé Mầm',
    'iot-modules': 'Tích hợp Module',
    'gs1-console': 'Định danh GS1 & VNUID Outbox',
    devices: 'Quản lý thiết bị IoT',
    cost: 'Quản trị Chi phí'
  };
  const titleEl = document.getElementById('page-title');
  if (titleEl) titleEl.textContent = titles[page] || page;

  const sidebar = document.querySelector('.sidebar');
  if (sidebar && sidebar.classList.contains('open')) {
    sidebar.classList.remove('open');
    const overlay = document.querySelector('.sidebar-overlay');
    if (overlay) overlay.style.display = 'none';
  }

  try {
    if (page === 'dashboard' && typeof loadDashboard === 'function') loadDashboard();
    if (page === 'database' && typeof initDatabasePage === 'function') initDatabasePage();
    if (page === 'ai-training' && typeof initAiTrainingStudio === 'function') initAiTrainingStudio();
    if (page === 'iot-modules' && typeof initIotModulesPage === 'function') initIotModulesPage();
    if (page === 'gs1-console' && typeof initGs1ConsolePage === 'function') initGs1ConsolePage();
    if (page === 'db-check' && typeof loadDbSchemaCheck === 'function') loadDbSchemaCheck();
    if (page === 'plants') {
      if (typeof initPlantFilters === 'function') {
        initPlantFilters().then(() => { if (typeof loadPlants === 'function') loadPlants(); });
      } else if (typeof loadPlants === 'function') {
        loadPlants();
      }
    }
    if (page === 'schemas') {
      if (typeof loadSchemas === 'function') loadSchemas();
      if (typeof loadCareConfigs === 'function') loadCareConfigs();
    }
    if (page === 'gis' && typeof initGisPage === 'function') initGisPage();
    if (page === 'users' && typeof loadUsers === 'function') loadUsers();
    if (page === 'devices' && typeof loadDevices === 'function') loadDevices();
    if (page === 'media' && typeof initGlobalMediaLibrary === 'function') initGlobalMediaLibrary();
    if (page === 'cost') {
      showPage('database');
      setTimeout(() => {
        if (typeof switchDatabaseTab === 'function') switchDatabaseTab('supplies');
        if (typeof setSupplyGroupMode === 'function') setSupplyGroupMode('chart');
      }, 50);
      return;
    }
  } catch (err) {
    console.error(`Error loading page [${page}]:`, err);
  }

  setTimeout(() => {
    if (typeof triggerAdminPageCountUpAnimations === 'function') {
      triggerAdminPageCountUpAnimations(page);
    }
  }, 300);
}

function handleAdminUrlRouting() {
  const searchParams = new URLSearchParams(window.location.search);
  const queryPage = searchParams.get('page');
  const pathPage = parseAdminPageFromPath(window.location.pathname);
  const matchedPage = (queryPage && queryPage !== 'dashboard') ? queryPage : pathPage;
  const tab = searchParams.get('tab');
  const farm = searchParams.get('farm');
  const table = searchParams.get('table');
  const modal = searchParams.get('modal');
  const id = searchParams.get('id');

  showPage(matchedPage, false);

  syncAdminUrl({ page: matchedPage, tab, farm, table, modal, id, replace: true });

  if (tab) {
    if (matchedPage === 'database' && typeof window.switchDatabaseTab === 'function') {
      window.switchDatabaseTab(tab, false);
    }
    if (matchedPage === 'cost' && typeof window.switchCostTab === 'function') {
      window.switchCostTab(tab, false);
    }
  }

  if (matchedPage === 'gis' && farm && typeof window.selectFarm === 'function') {
    setTimeout(() => { window.selectFarm(parseInt(farm), false); }, 300);
  }
  if ((matchedPage === 'db-check' || (matchedPage === 'database' && tab === 'check')) && table && typeof window.viewTableRecords === 'function') {
    setTimeout(() => { window.viewTableRecords(table, false); }, 300);
  }

  if (!modal) {
    document.querySelectorAll('.modal-overlay').forEach(el => { el.style.display = 'none'; });
  } else {
    setTimeout(() => {
      if (modal === 'plant' && typeof window.openPlantModal === 'function') {
        window.openPlantModal(id ? parseInt(id) : null, false);
      } else if (modal === 'user' && typeof window.openUserModal === 'function') {
        window.openUserModal(id ? parseInt(id) : null, false);
      } else if (modal === 'user-tier' && typeof window.openUserTierModal === 'function') {
        window.openUserTierModal(id ? parseInt(id) : null, false);
      } else if (modal === 'schema' && typeof window.openSchemaModal === 'function') {
        window.openSchemaModal(id ? parseInt(id) : null, false);
      }
    }, 400);
  }
}

window.addEventListener('popstate', (e) => {
  handleAdminUrlRouting();
});

window.handleAdminUrlRouting = handleAdminUrlRouting;

function toggleMobileSidebar() {
  const sidebar = document.querySelector('.sidebar');
  const overlay = document.querySelector('.sidebar-overlay');
  if (!sidebar) return;
  sidebar.classList.toggle('open');
  if (sidebar.classList.contains('open')) {
    if (overlay) overlay.style.display = 'block';
  } else {
    if (overlay) overlay.style.display = 'none';
  }
}

function switchTab(el, tabId) {
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.tab-pane').forEach(p => p.classList.remove('active'));
  if (el) el.classList.add('active');
  const pane = document.getElementById(tabId);
  if (pane) pane.classList.add('active');

  if (tabId === 'tab-extra' && typeof renderExtraFields === 'function') renderExtraFields();
  if (tabId === 'tab-media' && editingPlantId && typeof loadPlantMedia === 'function') loadPlantMedia(editingPlantId);
  if (tabId === 'tab-logs' && editingPlantId && typeof loadPlantLogs === 'function') loadPlantLogs(editingPlantId);

  if (typeof window.refreshIcons === 'function') {
    window.refreshIcons();
  }
}

function switchConfigTab(tab) {
  document.getElementById('config-tab-schema')?.classList.toggle('active', tab === 'schema');
  document.getElementById('config-tab-care')?.classList.toggle('active', tab === 'care');
  const paneSchema = document.getElementById('pane-config-schema');
  const paneCare = document.getElementById('pane-config-care');
  if (paneSchema) paneSchema.style.display = tab === 'schema' ? 'block' : 'none';
  if (paneCare) paneCare.style.display = tab === 'care' ? 'block' : 'none';

  if (typeof window.refreshIcons === 'function') {
    window.refreshIcons();
  }
}

async function loadCareConfigs() {
  try {
    const configs = await api('/config');
    const wEl = document.getElementById('cfg-water-methods');
    const fEl = document.getElementById('cfg-fertilizers');
    const pEl = document.getElementById('cfg-pesticides');
    const lEl = document.getElementById('cfg-leaf-reasons');
    const flEl = document.getElementById('cfg-flower-reasons');

    if (wEl) wEl.value = (configs.water_methods || []).join('\n');
    if (fEl) fEl.value = (configs.fertilizers || []).join('\n');
    if (pEl) pEl.value = (configs.pesticides || []).join('\n');
    if (lEl) lEl.value = (configs.leaf_cut_reasons || []).join('\n');
    if (flEl) flEl.value = (configs.flower_prune_reasons || []).join('\n');
  } catch (err) {
    toast('Lỗi tải cấu hình quy trình: ' + err.message, 'error');
  }
}

async function saveCareConfigs() {
  const btn = document.getElementById('save-care-cfg-btn');
  if (!btn) return;
  const oldText = btn.innerHTML;
  btn.innerHTML = '<span class="spinner"></span> Đang lưu...';
  btn.disabled = true;

  const parseTextarea = (id) => {
    const el = document.getElementById(id);
    if (!el) return [];
    return el.value.split('\n').map(x => x.trim()).filter(x => x.length > 0);
  };

  const body = {
    water_methods: parseTextarea('cfg-water-methods'),
    fertilizers: parseTextarea('cfg-fertilizers'),
    pesticides: parseTextarea('cfg-pesticides'),
    leaf_cut_reasons: parseTextarea('cfg-leaf-reasons'),
    flower_prune_reasons: parseTextarea('cfg-flower-reasons')
  };

  try {
    await api('/config', {
      method: 'PUT',
      body: JSON.stringify(body)
    });
    toast('Lưu cấu hình quy trình thành công!');
  } catch (err) {
    toast('Lỗi lưu cấu hình: ' + err.message, 'error');
  } finally {
    btn.innerHTML = oldText;
    btn.disabled = false;
  }
}

window.api = api;
window.toast = toast;
window.esc = esc;
window.fmtDate = fmtDate;
window.showPage = showPage;

document.addEventListener('DOMContentLoaded', () => {
  try {
    if (typeof initAdminChibiMascot === 'function') {
      initAdminChibiMascot();
    }
  } catch (err) {
    console.warn('[Admin] Chibi Mascot init warning:', err);
  }
});

try {
  if (typeof initAdminChibiMascot === 'function') {
    initAdminChibiMascot();
  }
} catch (_) {}
