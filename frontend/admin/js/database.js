let dbUsersCache = [];
let dbFarmsCache = [];
let dbPlantsCache = [];
let activeDbTab = 'cultivation';

const supplyCategoryConfigs = window.PBAdminDbFmt.supplyCategoryConfigs;
function getSupplyCatConfig(catName) { return window.PBAdminDbFmt.getSupplyCatConfig(catName); }
function isVideoUrl(url) { return window.PBAdminDbFmt.isVideoUrl(url); }
function renderMediaThumbnail(m) { return window.PBAdminDbFmt.renderMediaThumbnail(m, esc); }

function fillDbSelect(id, emptyLabel, html) {
  const el = document.getElementById(id);
  if (el) el.innerHTML = emptyLabel + html;
}

async function initDatabasePage() {
  try {
    dbUsersCache = await api('/users') || [];
    dbFarmsCache = await api('/farms') || [];
    dbPlantsCache = await api('/plants') || [];

    const normalUsers = dbUsersCache.filter(u => u.role === 'user');
    const farmWithOwnerOpts = dbFarmsCache.map(f => `<option value="${f.id}">${esc(f.name)} ${f.owner_name ? `(${esc(f.owner_name)})` : ''}</option>`).join('');
    const farmPlainOpts = dbFarmsCache.map(f => `<option value="${f.id}">${esc(f.name)}</option>`).join('');

    fillDbSelect('db-filter-farm', '<option value="">— Vui lòng chọn Trang trại trước —</option>', farmWithOwnerOpts);
    fillDbSelect('db-nfc-filter-farm', '<option value="">— Vui lòng chọn Trang trại —</option>', farmWithOwnerOpts);
    fillDbSelect('nfc-inv-farm-select', '<option value="">— Vui lòng chọn Trang trại —</option>', farmWithOwnerOpts);
    fillDbSelect('db-iot-filter-farm', '<option value="all">Tất cả Trang trại (Toàn bộ IoT)</option>', farmPlainOpts);
    fillDbSelect('db-supply-filter-user', '<option value="">— Tất cả Khách hàng —</option>', normalUsers.map(u => `<option value="${u.id}">${esc(u.full_name)} (${esc(u.phone || u.email)})</option>`).join(''));
    fillDbSelect('db-supply-filter-farm', '<option value="">— Tất cả Trang trại —</option>', farmPlainOpts);
    fillDbSelect('f-supply-user', '<option value="">— Mặc định (Admin) —</option>', normalUsers.map(u => `<option value="${u.id}">${esc(u.full_name)}</option>`).join(''));

    window._allFarmsCache = dbFarmsCache;
    const urlParams = new URLSearchParams(window.location.search);
    const targetTab = urlParams.get('tab') || (activeDbTab && activeDbTab !== 'cultivation' ? activeDbTab : 'cultivation');
    switchDatabaseTab(targetTab, false);
  } catch (err) {
    console.error('Error initializing database page:', err);
  }
}

function switchDatabaseTab(tab, syncUrl = true) {
  activeDbTab = tab;
  ['cultivation', 'nfc', 'devices', 'schemas', 'supplies', 'media', 'history', 'check', 'version'].forEach(t => {
    const tabEl = document.getElementById(`db-tab-${t}`);
    const paneEl = document.getElementById(`db-pane-${t}`);
    if (tabEl) tabEl.classList.toggle('active', t === tab);
    if (paneEl) paneEl.style.display = (t === tab ? 'block' : 'none');
  });

  if (syncUrl && typeof window.syncAdminUrl === 'function') window.syncAdminUrl({ page: 'database', tab });

  const tabHandlers = {
    nfc: () => { if (typeof initAdminNfcPage === 'function') initAdminNfcPage(); },
    devices: () => { if (typeof initDevicesPage === 'function') initDevicesPage(); },
    schemas: () => { if (typeof loadSchemasTab === 'function') loadSchemasTab(); },
    media: () => { initGlobalMediaLibrary(); },
    supplies: () => { loadSuppliesTab(); },
    history: () => { loadHistoryTab(); },
    check: () => { if (typeof loadDbSchemaCheck === 'function') loadDbSchemaCheck(); },
    version: () => { if (typeof loadVersionManagerData === 'function') loadVersionManagerData(); }
  };
  if (tabHandlers[tab]) tabHandlers[tab]();
  if (typeof window.refreshIcons === 'function') {
    window.refreshIcons();
    setTimeout(window.refreshIcons, 40);
    setTimeout(window.refreshIcons, 200);
  }
}

let currentDbSelectedFarmId = null;
let currentDbSelectedPlantId = null;
let currentDbPlantLogsCache = [];
let currentDbActiveActivityFilter = 'all';
let currentDbFarmPlantsCache = [];
let currentDbPlantProfileCache = null;
let currentDbTimelinePage = 1;
let currentDbTimelineWindowStart = 1;
const DB_TIMELINE_PAGE_SIZE = 5;

function resolveFarmPersonnel(farm, farmId) {
  const map = new Map();
  if (farm && farm.user_id) {
    const owner = dbUsersCache.find(u => u.id == farm.user_id);
    if (owner) {
      map.set(owner.id, { id: owner.id, name: owner.full_name || farm.owner_name || 'Chủ trang trại', phone: owner.phone || farm.phone || owner.email || 'Chưa có SĐT' });
    } else if (farm.owner_name) {
      map.set(`owner_${farm.id}`, { id: farm.user_id, name: farm.owner_name, phone: farm.phone || 'Chưa có SĐT' });
    }
  } else if (farm && farm.owner_name) {
    map.set(`owner_${farm.id}`, { id: null, name: farm.owner_name, phone: farm.phone || 'Chưa có SĐT' });
  }
  dbUsersCache.forEach(u => {
    if (u.farm_id == farmId && !map.has(u.id)) {
      map.set(u.id, { id: u.id, name: u.full_name || 'Nông hộ', phone: u.phone || u.email || 'Chưa có SĐT' });
    }
  });
  return Array.from(map.values());
}

async function onDbFarmChange() {
  const farmId = document.getElementById('db-filter-farm')?.value;
  const heroBar = document.getElementById('db-farm-hero-bar');
  const splitView = document.getElementById('db-cultivation-split-view');
  const emptyPlaceholder = document.getElementById('db-farm-empty-placeholder');
  const farmTitle = document.getElementById('db-active-farm-title');
  const personnelList = document.getElementById('db-farm-personnel-list');
  const heroPlantsCount = document.getElementById('db-hero-plants-count');
  const masterPlantBadge = document.getElementById('db-master-plant-count-badge');

  currentDbSelectedFarmId = farmId ? parseInt(farmId) : null;
  currentDbSelectedPlantId = null;
  currentDbPlantLogsCache = [];
  window.PBAdminDbCultivationMaster.clearSelection();

  if (!farmId) {
    if (farmTitle) farmTitle.textContent = 'Vui lòng chọn Trang trại';
    if (heroBar) heroBar.style.display = 'none';
    if (splitView) splitView.style.display = 'none';
    if (emptyPlaceholder) emptyPlaceholder.style.display = 'block';
    return;
  }

  const farm = dbFarmsCache.find(f => f.id == farmId);
  if (farmTitle) farmTitle.textContent = `${farm ? farm.name : 'Trang trại'} ${farm && farm.owner_name ? `· Nông hộ: ${farm.owner_name}` : ''}`;

  const farmPersonnel = resolveFarmPersonnel(farm, farmId);
  if (personnelList) {
    personnelList.innerHTML = farmPersonnel.length === 0
      ? '<span style="font-size:12px; color:#64748b; font-style:italic;">Chưa có người tham gia</span>'
      : farmPersonnel.map(p => `<div style="display:inline-flex; align-items:center; gap:6px; background:#ffffff; border:1.5px solid #a7f3d0; border-radius:20px; padding:4px 12px; font-size:12px; font-weight:700; color:#064e3b; box-shadow:0 2px 4px rgba(0,0,0,0.02);"><i data-lucide="user-check" class="lucide-sm" style="color:#059669; font-size:11px;"></i> ${esc(p.name)} <span style="color:#64748b; font-weight:500;">(${esc(p.phone)})</span></div>`).join('');
  }

  currentDbFarmPlantsCache = dbPlantsCache.filter(p => p.farm_id == farmId);
  if (heroPlantsCount) { heroPlantsCount.classList.add('tabular-nums'); heroPlantsCount.textContent = currentDbFarmPlantsCache.length; }
  if (masterPlantBadge) { masterPlantBadge.classList.add('tabular-nums'); masterPlantBadge.textContent = `${currentDbFarmPlantsCache.length} cây`; }
  if (heroBar) heroBar.style.display = 'flex';
  if (splitView) splitView.style.display = 'grid';
  if (emptyPlaceholder) emptyPlaceholder.style.display = 'none';

  renderMasterPlantsList(currentDbFarmPlantsCache);
  if (currentDbFarmPlantsCache.length > 0) selectTreeForDetail(currentDbFarmPlantsCache[0].id);
  else renderEmptyDetailView('Trang trại này chưa có cây trồng nào được khởi tạo.');
}
window.onDbFarmChange = onDbFarmChange;
window.onDbFilterChange = onDbFarmChange;

function openPlantModalForActiveDbFarm() {
  if (typeof openPlantModal === 'function') openPlantModal(null, currentDbSelectedFarmId);
}
window.openPlantModalForActiveDbFarm = openPlantModalForActiveDbFarm;

async function deletePlantFromDb(id, name) {
  if (!confirm(`Xóa cây "${name}"? Hành động này không thể hoàn tác.`)) return;
  const card = document.getElementById(`db-tree-card-${id}`);
  if (card) card.classList.add('row-deleting');
  try {
    await api(`/plants/${id}`, { method: 'DELETE' });
    toast('Đã xóa cây thành công.');
    setTimeout(async () => {
      dbPlantsCache = await api('/plants') || [];
      onDbFarmChange();
      if (typeof loadDashboard === 'function') loadDashboard();
    }, 280);
  } catch (err) {
    if (card) card.classList.remove('row-deleting');
    toast('Lỗi xóa: ' + err.message, 'error');
  }
}
window.deletePlantFromDb = deletePlantFromDb;

window.onPlantSavedHook = async (savedPlant) => {
  try {
    dbPlantsCache = await api('/plants') || [];
    if (currentDbSelectedFarmId) {
      currentDbFarmPlantsCache = dbPlantsCache.filter(p => p.farm_id == currentDbSelectedFarmId);
      const heroPlantsCount = document.getElementById('db-hero-plants-count');
      const masterPlantBadge = document.getElementById('db-master-plant-count-badge');
      if (heroPlantsCount) heroPlantsCount.textContent = currentDbFarmPlantsCache.length;
      if (masterPlantBadge) masterPlantBadge.textContent = `${currentDbFarmPlantsCache.length} cây`;
      renderMasterPlantsList(currentDbFarmPlantsCache);
      if (savedPlant && savedPlant.id) selectTreeForDetail(savedPlant.id);
    }
  } catch (e) { console.warn('Hook error:', e); }
};

function renderMasterPlantsList(plants) {
  const container = document.getElementById('db-master-plants-list');
  if (!container) return;
  window.PBAdminDbCultivationMaster.renderMasterPlantsList({
    container,
    plants,
    selectedPlantId: currentDbSelectedPlantId,
    esc,
    toast,
    getPlants: () => currentDbFarmPlantsCache,
    onSelect: (id) => selectTreeForDetail(id),
    onQr: (id) => openQrModal(id),
    onEdit: (id) => { if (typeof openPlantModal === 'function') openPlantModal(id, currentDbSelectedFarmId); },
    onDelete: (id, name) => deletePlantFromDb(id, name),
    onBatchDelete: (ids) => {
      const prevAll = dbPlantsCache.slice();
      const prevFarm = currentDbFarmPlantsCache.slice();
      const idSet = new Set(ids.map(String));
      window.PBAdminDbCultivationMaster.scheduleBatchDeleteWithUndo(ids, {
        confirmFn: (msg) => confirm(msg),
        onOptimisticRemove: () => {
          currentDbFarmPlantsCache = currentDbFarmPlantsCache.filter(p => !idSet.has(String(p.id)));
          filterMasterPlantList();
        },
        onUndo: () => {
          dbPlantsCache = prevAll;
          currentDbFarmPlantsCache = prevFarm;
          filterMasterPlantList();
          toast('Đã hoàn tác xóa cây trồng!', 'info');
        },
        onCommit: async (delIds) => {
          try {
            for (const pid of delIds) await api(`/plants/${pid}`, { method: 'DELETE' });
            toast(`Đã xóa ${delIds.length} cây trồng thành công!`);
            dbPlantsCache = await api('/plants') || [];
            onDbFarmChange();
            if (typeof loadDashboard === 'function') loadDashboard();
          } catch (err) {
            toast('Lỗi xóa hàng loạt: ' + err.message, 'error');
            onDbFarmChange();
          }
        }
      });
    }
  });
}

function filterMasterPlantList() {
  const query = (document.getElementById('db-plant-search-input')?.value || '').toLowerCase().trim();
  const health = (document.getElementById('db-plant-filter-health')?.value || '').trim();
  let filtered = currentDbFarmPlantsCache;
  if (query) {
    filtered = filtered.filter(p =>
      String(p.tree_code || p.id).toLowerCase().includes(query) ||
      String(p.plant_type || '').toLowerCase().includes(query) ||
      String(p.plant_variety || '').toLowerCase().includes(query) ||
      String(p.location || '').toLowerCase().includes(query)
    );
  }
  if (health) filtered = filtered.filter(p => (p.health_status || 'Tốt') === health);
  renderMasterPlantsList(filtered);
}
window.filterMasterPlantList = filterMasterPlantList;

async function selectTreeForDetail(plantId) {
  currentDbSelectedPlantId = plantId;
  currentDbActiveActivityFilter = 'all';
  document.querySelectorAll('.db-tree-card').forEach(card => {
    card.style.border = '1px solid #e2e8f0';
    card.style.background = '#ffffff';
    card.style.boxShadow = '0 1px 2px rgba(0,0,0,0.02)';
  });
  const activeCard = document.getElementById(`db-tree-card-${plantId}`);
  if (activeCard) {
    activeCard.style.border = '2px solid #059669';
    activeCard.style.background = '#f0fdf4';
    activeCard.style.boxShadow = '0 2px 8px rgba(5,150,105,0.12)';
  }

  const summaryBox = document.getElementById('db-plant-cost-summary');
  const filterBar = document.getElementById('db-activity-filter-bar');
  const container = document.getElementById('db-cultivation-timeline-container');
  if (summaryBox) summaryBox.style.display = 'none';
  if (filterBar) filterBar.style.display = 'none';
  if (container) {
    container.innerHTML = '<div style="text-align:center; padding:40px; color:#64748b;"><i data-lucide="loader-2" class="lucide-spin lucide-sm" style="font-size:24px; margin-bottom:8px;"></i> Đang tải dữ liệu canh tác & chi phí đầu tư...</div>';
  }

  try {
    if (plantId === 'all') {
      const farm = dbFarmsCache.find(f => f.id == currentDbSelectedFarmId);
      const allLogs = await api(`/plants/logs/farm/${currentDbSelectedFarmId}`).catch(() => []);
      currentDbPlantLogsCache = enrichDbLogsWithFruitAuditChain(allLogs || []);
      currentDbPlantProfileCache = {
        id: 'all', tree_code: 'ALL', plant_type: `Toàn bộ ${currentDbFarmPlantsCache.length} Cây Trồng`,
        plant_variety: 'Đa dạng', farm_name: farm ? farm.name : 'Trang trại', health_status: 'Tổng hợp', location: 'Khuôn viên trang trại'
      };
      const costs = window.PBAdminDbCultivationSummary.computeInvestmentCosts(currentDbPlantLogsCache);
      window.PBAdminDbCultivationSummary.renderFarmSummaryBox({
        summaryBox, farm, plantsCount: currentDbFarmPlantsCache.length,
        totalInvestmentCost: costs.totalInvestmentCost, esc,
        onExportCsv: exportDbFarmReportCsv, onAddPlant: openPlantModalForActiveDbFarm
      });
    } else {
      const plant = await api(`/plants/${plantId}`);
      currentDbPlantProfileCache = plant;
      currentDbPlantLogsCache = enrichDbLogsWithFruitAuditChain(plant.logs || []);
      const costs = window.PBAdminDbCultivationSummary.computeInvestmentCosts(currentDbPlantLogsCache);
      window.PBAdminDbCultivationSummary.renderPlantSummaryBox({
        summaryBox, plant, totalInvestmentCost: costs.totalInvestmentCost, esc,
        onQr: openQrModal,
        onEdit: (id) => { if (typeof openPlantModal === 'function') openPlantModal(id, currentDbSelectedFarmId); },
        onDelete: deletePlantFromDb
      });
    }

    if (filterBar) {
      filterBar.style.display = 'flex';
      renderActivityFilterChips(currentDbPlantLogsCache || []);
    }
    currentDbTimelinePage = 1;
    currentDbTimelineWindowStart = 1;
    renderDetailTimeline();
  } catch (err) {
    if (container) container.innerHTML = `<div style="text-align:center; padding:30px; color:var(--red);"><i data-lucide="x-circle" class="lucide-sm"></i> Lỗi: ${esc(err.message)}</div>`;
  }
}
window.selectTreeForDetail = selectTreeForDetail;

function openQrModal(plantId) { return window.PBAdminDbQr.openQrModal(plantId, { plantsCache: dbPlantsCache, farmsCache: dbFarmsCache, api, toast }); }
window.openQrModal = openQrModal;
function closeQrModal() { window.PBAdminDbQr.closeQrModal(); }
window.closeQrModal = closeQrModal;
function copyQrUrl() { window.PBAdminDbQr.copyQrUrl(toast); }
window.copyQrUrl = copyQrUrl;
function printQrModalCode() { window.PBAdminDbQr.printQrModalCode(); }
window.printQrModalCode = printQrModalCode;

const LEGACY_LABOR_ALIASES = ['Nhân công', 'Cắt lá', 'Cắt tỉa', 'Cắt cành', 'Tỉa cành/lá', 'Tỉa hoa', 'Tỉa quả', 'Tỉa quả/hoa', 'Thụ phấn', 'Làm cỏ'];
function enrichDbLogsWithFruitAuditChain(logs) { return window.PBAdminDbQuery.enrichDbLogsWithFruitAuditChain(logs); }
function getCanonicalActivityCategory(logType) { return window.PBAdminDbFmt.getCanonicalActivityCategory(logType, LEGACY_LABOR_ALIASES); }

function renderActivityFilterChips(logs) {
  window.PBAdminDbCultivationTimeline.renderActivityFilterChips(
    document.getElementById('db-activity-chips-container'), logs, currentDbActiveActivityFilter,
    getCanonicalActivityCategory, filterTimelineByActivity, esc
  );
}

function filterTimelineByActivity(type) {
  currentDbActiveActivityFilter = type;
  currentDbTimelinePage = 1;
  currentDbTimelineWindowStart = 1;
  renderActivityFilterChips(currentDbPlantLogsCache);
  renderDetailTimeline();
}
window.filterTimelineByActivity = filterTimelineByActivity;

function changeDbTimelinePage(page) {
  let logs = currentDbPlantLogsCache || [];
  if (currentDbActiveActivityFilter !== 'all') logs = logs.filter(l => getCanonicalActivityCategory(l.log_type) === currentDbActiveActivityFilter);
  const totalPages = Math.ceil(logs.length / DB_TIMELINE_PAGE_SIZE) || 1;
  const next = Math.max(1, Math.min(totalPages, page));
  if (next === currentDbTimelinePage) return;
  currentDbTimelinePage = next;
  renderDetailTimeline();
}
window.changeDbTimelinePage = changeDbTimelinePage;

function renderDetailTimeline() {
  let logs = enrichDbLogsWithFruitAuditChain(currentDbPlantLogsCache || []);
  if (currentDbActiveActivityFilter !== 'all') logs = logs.filter(l => getCanonicalActivityCategory(l.log_type) === currentDbActiveActivityFilter);
  window.PBAdminDbCultivationTimeline.renderDetailTimeline({
    container: document.getElementById('db-cultivation-timeline-container'),
    plant: currentDbPlantProfileCache,
    logs,
    page: currentDbTimelinePage,
    pageSize: DB_TIMELINE_PAGE_SIZE,
    emptyText: currentDbActiveActivityFilter === 'all' ? 'Cây này chưa có nhật ký canh tác nào.' : `Không có hoạt động "${currentDbActiveActivityFilter}" nào được ghi nhận.`,
    renderMediaThumbnail,
    fmtDate,
    esc,
    onPageChange: (p) => changeDbTimelinePage(p)
  });
}

function renderEmptyDetailView(msg) {
  const container = document.getElementById('db-cultivation-timeline-container');
  const summaryBox = document.getElementById('db-plant-cost-summary');
  const filterBar = document.getElementById('db-activity-filter-bar');
  if (summaryBox) summaryBox.style.display = 'none';
  if (filterBar) filterBar.style.display = 'none';
  if (container) container.innerHTML = `<div class="empty-state" style="padding:50px 20px; background:#ffffff; border-radius:16px; border:1.5px solid #e2e8f0; text-align:center;"><i data-lucide="trees" class="lucide-sm" style="font-size:42px; color:#94a3b8; margin-bottom:12px;"></i><p style="font-size:13.5px; font-weight:700; color:#475569;">${esc(msg)}</p></div>`;
}

function exportCultivationPDF() { if (currentDbPlantProfileCache) window.print(); }
window.exportCultivationPDF = exportCultivationPDF;

let allSuppliesCache = [];
let supplyGroupMode = 'flat';
let currentDbActiveSupplyChip = 'all';
let currentDbSuppliesPage = 1;
let dbSupplyCostChartInstance = null;
let dbSupplyConsumablesCache = [];

function onSupplyFilterChange() {
  const userId = document.getElementById('db-supply-filter-user')?.value;
  const farmSelect = document.getElementById('db-supply-filter-farm');
  let filteredFarms = dbFarmsCache;
  if (userId) {
    filteredFarms = dbFarmsCache.filter(f => f.user_id == userId);
    if (farmSelect && farmSelect.value && !filteredFarms.some(f => f.id == farmSelect.value)) farmSelect.value = '';
  }
  if (farmSelect) farmSelect.innerHTML = '<option value="">— Tất cả Trang trại —</option>' + filteredFarms.map(f => `<option value="${f.id}">${esc(f.name)}</option>`).join('');
  loadSuppliesTab();
}

async function loadSuppliesTab() {
  const tbody = document.getElementById('supplies-table-body');
  if (!tbody) return;
  const queryParams = new URLSearchParams();
  const userId = document.getElementById('db-supply-filter-user')?.value;
  const farmId = document.getElementById('db-supply-filter-farm')?.value;
  if (userId) queryParams.set('user_id', userId);
  if (farmId) queryParams.set('farm_id', farmId);
  tbody.innerHTML = '<tr><td colspan="8" class="empty-state"><i data-lucide="loader-2" class="lucide-spin lucide-sm"></i> Đang tải kho vật tư...</td></tr>';
  try {
    allSuppliesCache = await api(`/supplies?${queryParams.toString()}`) || [];
    currentDbSuppliesPage = 1;
    updateSuppliesKPICards(allSuppliesCache);
    renderSupplyChipsBar(allSuppliesCache);
    filterSupplies();
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="8" class="empty-state text-danger"><i data-lucide="alert-triangle" class="lucide-sm"></i> Lỗi: ${esc(err.message)}</td></tr>`;
  }
}

function updateSuppliesKPICards(supplies) { window.PBAdminDbSuppliesChart.updateSuppliesKPICards(supplies); }
function renderSupplyChipsBar(supplies) {
  window.PBAdminDbSuppliesChart.renderSupplyChipsBar(document.getElementById('db-supply-chips-bar'), supplies, currentDbActiveSupplyChip, getSupplyCatConfig, filterSuppliesByChip, esc);
}
function filterSuppliesByChip(chipType) {
  currentDbActiveSupplyChip = chipType;
  currentDbSuppliesPage = 1;
  renderSupplyChipsBar(allSuppliesCache);
  filterSupplies();
}
window.filterSuppliesByChip = filterSuppliesByChip;
function renderStockGauge(stockQty, unit, isEndless) { return window.PBAdminDbFmt.renderStockGauge(stockQty, unit, isEndless, esc); }

async function loadSupplyCostData() {
  try {
    const userId = document.getElementById('db-supply-filter-user')?.value;
    const farmId = document.getElementById('db-supply-filter-farm')?.value;
    let query = '/costs/consumables?';
    if (userId) query += `user_id=${userId}&`;
    if (farmId) query += `farm_id=${farmId}&`;
    dbSupplyConsumablesCache = await api(query) || [];
    renderSupplyCostChart();
  } catch (err) { console.error('loadSupplyCostData error:', err); }
}
window.loadSupplyCostData = loadSupplyCostData;

function renderSupplyCostChart() {
  dbSupplyCostChartInstance = window.PBAdminDbSuppliesChart.renderSupplyCostChart(dbSupplyConsumablesCache, esc);
}
window.renderSupplyCostChart = renderSupplyCostChart;

function setSupplyGroupMode(mode) {
  supplyGroupMode = mode;
  currentDbSuppliesPage = 1;
  const ids = { flat: 'btn-supply-group-flat', grid: 'btn-supply-group-grid', chart: 'btn-supply-group-chart', category: 'btn-supply-group-cat', farm: 'btn-supply-group-farm' };
  Object.keys(ids).forEach(k => {
    const b = document.getElementById(ids[k]);
    if (!b) return;
    b.style.background = k === mode ? '#059669' : 'transparent';
    b.style.color = k === mode ? '#ffffff' : '#475569';
    b.style.fontWeight = k === mode ? '800' : '700';
  });
  if (mode === 'chart') {
    const t = document.getElementById('supplies-table-container'), g = document.getElementById('supplies-grid-container'), c = document.getElementById('supplies-chart-container');
    if (t) t.style.display = 'none';
    if (g) g.style.display = 'none';
    if (c) c.style.display = 'block';
    loadSupplyCostData();
    return;
  }
  filterSupplies();
}
window.setSupplyGroupMode = setSupplyGroupMode;

function renderSuppliesTable(supplies) {
  window.PBAdminDbSuppliesTable.renderSuppliesTable({
    supplies, mode: supplyGroupMode, page: currentDbSuppliesPage,
    getCatCfg: getSupplyCatConfig, renderStockGauge, esc,
    onView: openViewSupplyModal, onEdit: editSupply,
    onPageChange: (p) => { currentDbSuppliesPage = p; filterSupplies(); }
  });
}

function filterSupplies() {
  const q = (document.getElementById('supply-search')?.value || '').toLowerCase().trim();
  let filtered = allSuppliesCache;
  if (currentDbActiveSupplyChip !== 'all') {
    if (currentDbActiveSupplyChip === 'low_stock') {
      filtered = filtered.filter(s => !['Nhân công', 'Tiền nước'].includes(s.category || s.type) && parseFloat(s.stock_quantity || s.quantity || 0) <= 5);
    } else if (currentDbActiveSupplyChip === 'endless') {
      filtered = filtered.filter(s => ['Nhân công', 'Tiền nước'].includes(s.category || s.type));
    } else {
      filtered = filtered.filter(s => (s.category || s.type) === currentDbActiveSupplyChip);
    }
  }
  if (q) {
    filtered = filtered.filter(s => (s.name || '').toLowerCase().includes(q) || (s.category || s.type || '').toLowerCase().includes(q) || (s.creator_name || s.supplier || s.note || '').toLowerCase().includes(q));
  }
  renderSuppliesTable(filtered);
}
window.filterSupplies = filterSupplies;

function exportSuppliesPDF() { window.print(); }
window.exportSuppliesPDF = exportSuppliesPDF;
function openViewSupplyModal(supplyId) { window.PBAdminDbSuppliesModal.openViewSupplyModal(allSuppliesCache.find(s => s.id == supplyId), getSupplyCatConfig, editSupply, esc); }
function closeViewSupplyModal() { window.PBAdminDbSuppliesModal.closeViewSupplyModal(); }
function openSupplyModal(supplyId = null) { window.PBAdminDbSuppliesModal.openSupplyModal(supplyId, allSuppliesCache); }
function closeSupplyFormModal() { window.PBAdminDbSuppliesModal.closeSupplyFormModal(); }
function editSupply(supplyId) { openSupplyModal(supplyId); }
function uploadSupplyPhoto(input) { return window.PBAdminDbSuppliesModal.uploadSupplyPhoto(input, apiForm, toast); }
function saveSupplySubmit() { return window.PBAdminDbSuppliesModal.saveSupplySubmit(api, toast, loadSuppliesTab); }

let allHistoryCache = [];
let currentDbActiveHistoryChip = 'all';
let currentDbHistoryPage = 1;
const AUDIT_FIELD_LABELS = window.PBAdminDbHistoryRender.AUDIT_FIELD_LABELS;
function formatRelativeTime(dateInput) { return window.PBAdminDbFmt.formatRelativeTime(dateInput); }

async function loadHistoryTab() {
  const tbody = document.getElementById('db-history-table-body');
  if (!tbody) return;
  const params = new URLSearchParams();
  const actionType = document.getElementById('db-history-filter-action')?.value || '';
  const targetType = document.getElementById('db-history-filter-target')?.value || '';
  const search = document.getElementById('db-history-search')?.value?.trim() || '';
  if (actionType) params.set('action_type', actionType);
  if (targetType) params.set('target_type', targetType);
  if (search) params.set('search', search);
  tbody.innerHTML = '<tr><td colspan="6" class="empty-state"><i data-lucide="loader-2" class="lucide-spin lucide-sm"></i> Đang tải nhật ký kiểm toán CSDL...</td></tr>';
  try {
    allHistoryCache = await api(`/history?${params.toString()}`) || [];
    currentDbHistoryPage = 1;
    updateHistoryKPICards(allHistoryCache);
    renderHistoryChipsBar(allHistoryCache);
    filterHistoryTab();
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="6" class="empty-state text-danger"><i data-lucide="alert-triangle" class="lucide-sm"></i> Lỗi: ${esc(err.message)}</td></tr>`;
  }
}

function updateHistoryKPICards(list) { window.PBAdminDbHistoryRender.updateHistoryKPICards(list, formatRelativeTime, esc); }
function renderHistoryChipsBar(list) {
  window.PBAdminDbHistoryRender.renderHistoryChipsBar(document.getElementById('db-history-chips-bar'), list, currentDbActiveHistoryChip, filterHistoryByChip, esc);
}
function filterHistoryByChip(chipType) {
  currentDbActiveHistoryChip = chipType;
  currentDbHistoryPage = 1;
  renderHistoryChipsBar(allHistoryCache);
  filterHistoryTab();
}
window.filterHistoryByChip = filterHistoryByChip;

function renderHistoryTable(list) {
  window.PBAdminDbHistoryRender.renderHistoryTable({
    list, page: currentDbHistoryPage, fmtRelTime: formatRelativeTime, esc,
    onView: openViewHistoryModal, onRestore: adminRestoreAuditItem,
    onPurge: adminPurgeAuditItem, onDeleteLog: deleteAuditLogItem,
    onPageChange: (p) => { currentDbHistoryPage = p; filterHistoryTab(); }
  });
}

async function adminRestoreAuditItem(auditId, targetType) {
  if (!auditId || !confirm(`Bạn có chắc chắn muốn KHÔI PHỤC dữ liệu "${targetType}" này trở lại trạng thái hoạt động bình thường?`)) return;
  try {
    const res = await api(`/history/${auditId}/restore`, { method: 'POST' });
    toast(res.message || 'Đã khôi phục dữ liệu thành công!');
    loadHistoryTab();
  } catch (err) { alert('Lỗi khi khôi phục: ' + err.message); }
}
window.adminRestoreAuditItem = adminRestoreAuditItem;

async function adminPurgeAuditItem(auditId, targetType) {
  if (!auditId || !confirm(`CẢNH BÁO NGUY HIỂM:\nThao tác này sẽ XÓA VĨNH VIỄN dữ liệu "${targetType}" khỏi cơ sở dữ liệu và không thể khôi phục lại được nữa!\nBạn có chắc chắn muốn tiếp tục?`)) return;
  try {
    const res = await api(`/history/${auditId}/purge`, { method: 'DELETE' });
    toast(res.message || 'Đã xóa vĩnh viễn dữ liệu khỏi CSDL.');
    loadHistoryTab();
  } catch (err) { alert('Lỗi khi xóa vĩnh viễn: ' + err.message); }
}
window.adminPurgeAuditItem = adminPurgeAuditItem;

function filterHistoryTab() {
  const q = (document.getElementById('db-history-search')?.value || '').toLowerCase().trim();
  let filtered = allHistoryCache;
  if (currentDbActiveHistoryChip !== 'all') {
    if (currentDbActiveHistoryChip === 'UPDATE') filtered = filtered.filter(h => h.action_type === 'UPDATE');
    else if (currentDbActiveHistoryChip === 'DELETE_SOFT') filtered = filtered.filter(h => h.action_type === 'DELETE_SOFT');
    else if (currentDbActiveHistoryChip === 'DELETE') filtered = filtered.filter(h => h.action_type === 'DELETE');
    else if (currentDbActiveHistoryChip.startsWith('target_')) {
      const targetName = currentDbActiveHistoryChip.replace('target_', '');
      filtered = filtered.filter(h => h.target_type === targetName);
    }
  }
  if (q) {
    filtered = filtered.filter(h => (h.title || '').toLowerCase().includes(q) || (h.user_name || h.current_user_name || '').toLowerCase().includes(q) || (h.target_type || '').toLowerCase().includes(q) || (h.action_type || '').toLowerCase().includes(q));
  }
  renderHistoryTable(filtered);
}
window.filterHistoryTab = filterHistoryTab;

function exportAuditPDF() { window.print(); }
window.exportAuditPDF = exportAuditPDF;

async function adminHardDeleteFarm(farmId, farmTitle, auditId = null) {
  if (!confirm(`⚠️ CẢNH BÁO QUẢN TRỊ VIÊN:\n\nBạn có chắc chắn muốn XÓA VĨNH VIỄN Trang trại "${farmTitle}" (ID: #${farmId}) khỏi CSDL PostgreSQL?\n\nThao tác này sẽ xóa triệt để dữ liệu và KHÔNG THỂ KHÔI PHỤC!`)) return;
  try {
    const res = await api(`/farms/${farmId}`, { method: 'DELETE' });
    if (res && (res.success || res.message)) {
      toast(res.message || '🗑️ Admin đã xóa vĩnh viễn trang trại khỏi CSDL PostgreSQL thành công!');
      if (auditId) try { await api(`/history/${auditId}`, { method: 'DELETE' }); } catch (_) {}
      loadHistoryTab();
    }
  } catch (err) { alert(err.message || 'Lỗi khi xóa vĩnh viễn trang trại.'); }
}
window.adminHardDeleteFarm = adminHardDeleteFarm;

async function deleteAuditLogItem(id) {
  if (!confirm('Bạn có chắc chắn muốn XÓA bản ghi nhật ký kiểm toán này khỏi CSDL?')) return;
  try {
    const res = await api(`/history/${id}`, { method: 'DELETE' });
    if (res && (res.success || res.message)) { toast('Đã xóa bản ghi nhật ký kiểm toán thành công!'); loadHistoryTab(); }
  } catch (err) { alert(err.message || 'Lỗi khi xóa bản ghi nhật ký.'); }
}
window.deleteAuditLogItem = deleteAuditLogItem;

async function clearAllAuditLogs() {
  if (!confirm('⚠️ CẢNH BÁO QUẢN TRỊ VIÊN:\n\nBạn có chắc chắn muốn DỌN DẸP SẠCH TOÀN BỘ NHẬT KÝ KIỂM TOÁN CSDL PostgreSQL?\n\nThao tác này sẽ xóa toàn bộ các dòng nhật ký ghi nhận sửa/xóa trước đây!')) return;
  try {
    const res = await api('/history', { method: 'DELETE' });
    if (res && (res.success || res.message)) { toast('Đã dọn dẹp sạch toàn bộ nhật ký kiểm toán thành công!'); loadHistoryTab(); }
  } catch (err) { alert(err.message || 'Lỗi khi dọn dẹp nhật ký.'); }
}
window.clearAllAuditLogs = clearAllAuditLogs;

function openViewHistoryModal(id) {
  const item = allHistoryCache.find(h => h.id == id);
  window.PBAdminDbHistoryModal.openViewHistoryModal(item, {
    labels: AUDIT_FIELD_LABELS, fmtRelTime: formatRelativeTime, esc,
    onRestore: adminRestoreAuditItem, onPurge: adminPurgeAuditItem
  });
}
window.openViewHistoryModal = openViewHistoryModal;

function closeViewHistoryModal() { window.PBAdminDbHistoryModal.closeViewHistoryModal(); }
window.closeViewHistoryModal = closeViewHistoryModal;

let schemaTelemetryCache = null;

async function loadDbSchemaCheck() {
  const grid = document.getElementById('db-schema-tables-grid');
  if (!grid) return;
  const banner = document.getElementById('db-infrastructure-banner');
  if (banner) {
    try {
      const infra = await api('/database/infrastructure');
      window.PBAdminDbSchema.renderInfrastructureBanner(banner, infra, esc);
    } catch (_) {}
  }
  grid.innerHTML = '<div style="grid-column:1/-1; text-align:center; padding:40px; color:#64748b;"><i data-lucide="loader-2" class="lucide-spin lucide-lg"></i><br><br>Đang thanh tra Schema & Telemetry CSDL PostgreSQL...</div>';
  try {
    const data = await api('/database/check');
    schemaTelemetryCache = data;
    window.PBAdminDbSchema.renderSchemaTablesGrid(grid, data.tables, viewTableRecords, esc);
  } catch (err) {
    grid.innerHTML = `<div style="grid-column:1/-1; text-align:center; padding:40px; color:#dc2626;">⚠️ Lỗi thanh tra CSDL: ${esc(err.message)}</div>`;
  }
}

async function viewTableRecords(tableName, syncUrl = true, page = 1) {
  const container = document.getElementById('db-table-records-container');
  if (!container) return;
  if (syncUrl && typeof window.syncAdminUrl === 'function') window.syncAdminUrl({ page: 'db-check', table: tableName });
  container.style.display = 'block';
  container.innerHTML = `<div style="text-align:center; padding:30px; color:#64748b;"><i data-lucide="loader-2" class="lucide-spin lucide-lg"></i><br><br>Đang nạp dữ liệu trực tiếp từ bảng <strong>${esc(tableName)}</strong>...</div>`;
  try {
    const data = await api(`/database/tables/${tableName}/records?limit=50&page=${page}`);
    let records = data.records || [];
    if (tableName === 'users' && records.length > 0) {
      records = records.map(r => ({
        id: r.id,
        public_id: (typeof generateIsoPublicId === 'function' ? generateIsoPublicId(r.role, r.id) : (r.role === 'admin' ? `adm-${r.id}` : `usr-${r.id}`)),
        ...r
      }));
    }
    window.PBAdminDbSchemaRecords.renderTableRecordsView({
      container, tableName, records, totalRecords: data.total_records || records.length,
      page, limit: 50, esc, toast,
      onAdd: adminAddRecord, onEdit: adminEditRecord, onDelete: adminDeleteRecord,
      onPageChange: (nextPage) => viewTableRecords(tableName, false, nextPage),
      onBulkDelete: (tbl, ids) => {
        window.PBAdminDbSchemaRecords.scheduleBulkDeleteRecords(tbl, ids, {
          container, tableName: tbl, toast, confirmFn: (m) => confirm(m),
          onCommit: async (t, delIds) => {
            try {
              for (const rid of delIds) await api(`/database/tables/${t}/records/${rid}`, { method: 'DELETE' });
              toast(`🗑️ Đã xóa ${delIds.length} bản ghi khỏi bảng "${t}" thành công!`);
              viewTableRecords(t, false, page);
              loadDbSchemaCheck();
            } catch (err) {
              toast('Lỗi xóa hàng loạt: ' + err.message, 'error');
              viewTableRecords(t, false, page);
            }
          }
        });
      }
    });
  } catch (err) {
    container.innerHTML = `<div style="color:#dc2626; padding:20px;">Lỗi nạp dữ liệu: ${esc(err.message)}</div>`;
  }
}

async function adminDeleteRecord(tableName, recordId) {
  if (!confirm(`⚠️ CẢNH BÁO QUẢN TRỊ VIÊN:\n\nBạn có chắc chắn muốn XÓA bản ghi #${recordId} khỏi bảng "${tableName}"?`)) return;
  try {
    const res = await api(`/database/tables/${tableName}/records/${recordId}`, { method: 'DELETE' });
    if (res && res.success) {
      toast(`🗑️ Đã xóa bản ghi #${recordId} khỏi bảng "${tableName}" thành công!`);
      viewTableRecords(tableName);
      loadDbSchemaCheck();
    }
  } catch (err) { alert(err.message || 'Lỗi khi xóa bản ghi.'); }
}

async function adminEditRecord(tableName, recordId) {
  const jsonStr = prompt(`Chỉnh sửa bản ghi #${recordId} thuộc bảng "${tableName}" (định dạng JSON):`, '{}');
  if (!jsonStr) return;
  try {
    const bodyData = JSON.parse(jsonStr);
    const badCol = window.PBAdminDbSchema.hasForbiddenColumns(bodyData);
    if (badCol) { alert(`Cột "${badCol}" được bảo vệ và không được phép chỉnh sửa trực tiếp.`); return; }
    const res = await api(`/database/tables/${tableName}/records/${recordId}`, { method: 'PUT', body: JSON.stringify(bodyData) });
    if (res && res.success) { toast(`✏️ Cập nhật bản ghi #${recordId} thành công!`); viewTableRecords(tableName); }
  } catch (err) { alert('Lỗi định dạng JSON hoặc server: ' + err.message); }
}

async function adminAddRecord(tableName) {
  const jsonStr = prompt(`Thêm bản ghi mới vào bảng "${tableName}" (định dạng JSON):`, '{}');
  if (!jsonStr) return;
  try {
    const bodyData = JSON.parse(jsonStr);
    const badCol = window.PBAdminDbSchema.hasForbiddenColumns(bodyData);
    if (badCol) { alert(`Cột "${badCol}" được bảo vệ và không được phép gán trực tiếp.`); return; }
    const res = await api(`/database/tables/${tableName}/records`, { method: 'POST', body: JSON.stringify(bodyData) });
    if (res && res.success) { toast(`➕ Thêm bản ghi mới vào bảng "${tableName}" thành công!`); viewTableRecords(tableName); loadDbSchemaCheck(); }
  } catch (err) { alert('Lỗi định dạng JSON hoặc server: ' + err.message); }
}

async function openAdminDbCheckView() {
  if (typeof showPage === 'function') showPage('database');
  if (typeof switchDatabaseTab === 'function') switchDatabaseTab('check');
  if (typeof loadDbSchemaCheck === 'function') loadDbSchemaCheck();
}

function loadVersionManagerData() { return window.PBAdminDbVersion.loadVersionManagerData(api, toast, activateVersionInDB, esc); }
function handlePushVersionToDB(e) { return window.PBAdminDbVersion.handlePushVersionToDB(e, api, toast, loadVersionManagerData); }
function activateVersionInDB(id) { return window.PBAdminDbVersion.activateVersionInDB(id, api, toast, loadVersionManagerData); }

async function exportDbFarmReportCsv() {
  if (!currentDbSelectedFarmId) {
    toast('Vui lòng chọn trang trại trước khi xuất báo cáo.', 'warning');
    return;
  }
  try {
    const res = await api(`/plants/logs/farm/${currentDbSelectedFarmId}`);
    const rows = Array.isArray(res && res.logs) ? res.logs : (currentDbPlantLogsCache || []);
    if (!rows.length) { toast('Không có nhật ký nào để xuất.', 'warning'); return; }
    const escCsv = (val) => {
      if (val === null || val === undefined) return '""';
      let raw = String(val);
      if (/^[=+\-@\t\r]/.test(raw)) raw = "'" + raw;
      return `"${raw.replace(/"/g, '""')}"`;
    };
    const headers = ['STT', 'Ngày', 'Mã PUC', 'Mã Lô', 'Mã Cây', 'Hạng Mục', 'Vật Tư / Hoạt Chất', 'Trạng Thái PHI', 'Người Thực Hiện', 'SHA-256', 'Ghi Chú'];
    const csvLines = [headers.map(escCsv).join(',')];
    rows.forEach((r, idx) => {
      csvLines.push([
        idx + 1, r.log_date ? String(r.log_date).slice(0, 10) : '', r.puc_code || '',
        r.plot_code || r.plot_name || '', r.tree_code || r.plant_id || '', r.log_type || '',
        r.active_ingredient ? `${r.material_name || ''} (${r.active_ingredient})` : (r.material_name || ''),
        r.phi_status_label || (r.is_phi_violation ? 'VI PHẠM PHI' : 'An toàn PHI'),
        r.operator_name || '', r.record_hash || '', r.note || ''
      ].map(escCsv).join(','));
    });
    const blob = new Blob(['\uFEFF' + csvLines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `BaoCao_ISO_Farm_${currentDbSelectedFarmId}_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast('Đã xuất báo cáo ISO chuẩn VietGAP thành công!', 'success');
  } catch (err) {
    toast('Lỗi xuất báo cáo ISO: ' + err.message, 'error');
  }
}
window.exportDbFarmReportCsv = exportDbFarmReportCsv;

window.initDatabasePage = initDatabasePage;
window.switchDatabaseTab = switchDatabaseTab;
window.setSupplyGroupMode = setSupplyGroupMode;
window.filterSuppliesByChip = filterSuppliesByChip;
window.exportSuppliesPDF = exportSuppliesPDF;
window.selectTreeForDetail = selectTreeForDetail;
window.filterMasterPlantList = filterMasterPlantList;
window.filterTimelineByActivity = filterTimelineByActivity;
window.exportCultivationPDF = exportCultivationPDF;
window.loadPlantCultivationTimeline = selectTreeForDetail;
window.loadSuppliesTab = loadSuppliesTab;
window.filterSupplies = filterSupplies;
window.openViewSupplyModal = openViewSupplyModal;
window.closeViewSupplyModal = closeViewSupplyModal;
window.openSupplyModal = openSupplyModal;
window.closeSupplyFormModal = closeSupplyFormModal;
window.editSupply = editSupply;
window.uploadSupplyPhoto = uploadSupplyPhoto;
window.saveSupplySubmit = saveSupplySubmit;
window.loadHistoryTab = loadHistoryTab;
window.filterHistoryTab = filterHistoryTab;
window.filterHistoryByChip = filterHistoryByChip;
window.exportAuditPDF = exportAuditPDF;
window.openViewHistoryModal = openViewHistoryModal;
window.closeViewHistoryModal = closeViewHistoryModal;
window.loadDbSchemaCheck = loadDbSchemaCheck;
window.viewTableRecords = viewTableRecords;
window.adminDeleteRecord = adminDeleteRecord;
window.adminEditRecord = adminEditRecord;
window.adminAddRecord = adminAddRecord;
window.openAdminDbCheckView = openAdminDbCheckView;
window.loadVersionManagerData = loadVersionManagerData;
window.handlePushVersionToDB = handlePushVersionToDB;
window.activateVersionInDB = activateVersionInDB;
