function buildAdminPlantUrls(p) {
  const item = p || {};
  const origin = (window.location && window.location.origin) ? window.location.origin : '';
  const publicUrl = item.public_slug
    ? `/plant/${encodeURIComponent(item.public_slug)}`
    : (item.farm_id && item.id ? `/${item.farm_id}/${item.id}${item.nfc_uid ? '/' + encodeURIComponent(item.nfc_uid) : ''}` : '');
  const nfcKey = item.nfc_uid || item.public_slug || item.id || '';
  const nfcUrl = nfcKey ? `/nfc/${encodeURIComponent(nfcKey)}` : '';
  const gs1Path = item.gs1_path && String(item.gs1_path).startsWith('/01/') ? String(item.gs1_path) : '';
  const gs1CopyUrl = item.digital_link_url || (gs1Path ? `${origin}${gs1Path}` : (nfcUrl ? `${origin}${nfcUrl}` : ''));
  return { publicUrl, nfcUrl, gs1CopyUrl };
}

function buildAdminTagGs1Url(t) {
  if (!t) return '';
  const origin = (window.location && window.location.origin) ? window.location.origin : '';
  if (t.digital_link_url) return t.digital_link_url;
  if (t.gs1_path && String(t.gs1_path).startsWith('/01/')) return `${origin}${t.gs1_path}`;
  const key = t.nfc_uid || t.public_slug || t.plant_id;
  return key ? `${origin}/nfc/${encodeURIComponent(key)}` : '';
}

function populateAdminFarmSelect(el, emptyLabel, farms, includeOwner) {
  if (!el) return;
  const head = emptyLabel != null ? `<option value="">${emptyLabel}</option>` : '';
  el.innerHTML = head + (farms || []).map(f => `<option value="${f.id}">${esc(f.name)}${includeOwner && f.owner_name ? ` (${esc(f.owner_name)})` : ''}</option>`).join('');
}

async function batchDeleteAdminPlants(ids) {
  if (!ids || !ids.length) return;
  if (!confirm(`Xóa ${ids.length} cây đã chọn? Hành động này không thể hoàn tác.`)) return;
  let okCount = 0;
  for (const id of ids) {
    try { await api(`/plants/${id}`, { method: 'DELETE' }); okCount++; } catch (_) {}
  }
  const container = document.getElementById('plants-folder-container');
  if (window.PBAdminPlantsBulk) window.PBAdminPlantsBulk.clearSelection(container);
  toast(`Đã xóa ${okCount}/${ids.length} cây trồng.`, okCount > 0 ? 'success' : 'error');
  await loadPlants();
  if (typeof loadDashboard === 'function') loadDashboard();
}

async function loadPlants() {
  const search = document.getElementById('plant-search')?.value || '';
  const user = document.getElementById('plant-filter-user')?.value || 'all';
  const farm = document.getElementById('plant-filter-farm')?.value || 'all';
  const health = document.getElementById('plant-filter-health')?.value || '';
  const params = new URLSearchParams();
  if (search) params.append('search', search);
  if (user && user !== 'all') params.append('user_id', user);
  if (farm && farm !== 'all') params.append('farm_id', farm);
  if (health) params.append('health_status', health);

  try {
    const plants = await api(`/plants?${params}`);
    const container = document.getElementById('plants-folder-container');
    if (!container || !window.PBAdminPlantsFolder) return;
    window.PBAdminPlantsFolder.renderPlants(container, plants, {
      esc, healthBadge, buildPlantUrls: buildAdminPlantUrls,
      onAddPlant: (farmId) => openPlantModal(null, farmId),
      onEditPlant: (id) => openPlantModal(id),
      onDeletePlant: (id, name) => deletePlant(id, name),
      onBatchDelete: batchDeleteAdminPlants
    });
  } catch (err) {
    toast('Lỗi tải danh sách cây: ' + err.message, 'error');
  }
}
window.loadPlants = loadPlants;

function toggleFarmFolder(folderId) {
  if (window.PBAdminPlantsFolder) window.PBAdminPlantsFolder.toggleFolderDom(folderId);
}
window.toggleFarmFolder = toggleFarmFolder;

let _plantFiltersLoaded = false;
async function initPlantFilters() {
  if (_plantFiltersLoaded) return;
  try {
    const [users, farms] = await Promise.all([api('/users'), api('/farms')]);
    window._allFarmsCache = farms;
    const userSelect = document.getElementById('plant-filter-user');
    if (userSelect) {
      userSelect.innerHTML = '<option value="all">Tất cả khách hàng (nông hộ)</option>' +
        users.map(u => `<option value="${u.id}">${esc(u.full_name)} (${u.role === 'admin' ? 'Admin' : 'Nông hộ'})</option>`).join('');
    }
    updatePlantFarmFilterDropdown(farms);
    _plantFiltersLoaded = true;
  } catch (err) {
    console.error('Lỗi khởi tạo bộ lọc cây:', err);
  }
}

function updatePlantFarmFilterDropdown(farms) {
  const farmSelect = document.getElementById('plant-filter-farm');
  if (farmSelect) {
    farmSelect.innerHTML = '<option value="all">Tất cả trang trại</option>' +
      farms.map(f => `<option value="${f.id}">${esc(f.name)}</option>`).join('');
  }
}

function onPlantUserFilterChange() {
  const userId = document.getElementById('plant-filter-user').value;
  const farms = window._allFarmsCache || [];
  updatePlantFarmFilterDropdown(userId === 'all' ? farms : farms.filter(f => f.user_id == userId));
  loadPlants();
}

let _plantCreateMode = 'single';

function togglePlantCreateMode(mode) {
  _plantCreateMode = mode;
  if (window.PBAdminPlantsModal) window.PBAdminPlantsModal.toggleCreateModeUi(mode);
  if (mode === 'range') updateRangePreview();
}
window.togglePlantCreateMode = togglePlantCreateMode;

function updateRangePreview() {
  window.PBAdminPlantsHelpers.updateRangePreviewDom(_plantCreateMode, esc);
}
window.updateRangePreview = updateRangePreview;

function getCurrentDeviceGpsForPlant() {
  if (!navigator.geolocation) { toast('Trình duyệt không hỗ trợ Geolocation GPS!', 'error'); return; }
  toast('Đang lấy tọa độ GPS thực địa...');
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const lat = pos.coords.latitude.toFixed(6), lng = pos.coords.longitude.toFixed(6);
      const latInput = document.getElementById('f-latitude'), lngInput = document.getElementById('f-longitude');
      if (latInput) latInput.value = lat;
      if (lngInput) lngInput.value = lng;
      toast(`📍 Đã lấy GPS: ${lat}, ${lng} (±${Math.round(pos.coords.accuracy || 0)}m)`, 'success');
    },
    (err) => toast('Không thể lấy tọa độ GPS: ' + err.message, 'error'),
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
  );
}
window.getCurrentDeviceGpsForPlant = getCurrentDeviceGpsForPlant;

function syncGpsInputsToLocation() {
  if (window.PBAdminPlantsModal) window.PBAdminPlantsModal.syncGpsInputsToLocationDom();
}
window.syncGpsInputsToLocation = syncGpsInputsToLocation;

function syncLocationInputToGps() {
  if (window.PBAdminPlantsModal) window.PBAdminPlantsModal.syncLocationInputToGpsDom();
}
window.syncLocationInputToGps = syncLocationInputToGps;

async function openPlantModal(id = null, syncUrl = true) {
  editingPlantId = id;
  resetPlantForm();
  const titleEl = document.getElementById('plant-modal-title');
  const codeBadge = document.getElementById('plant-modal-code-badge');
  const healthPill = document.getElementById('plant-modal-health-pill');
  const subVariety = document.getElementById('plant-modal-sub-variety');
  const headerIcon = document.getElementById('plant-modal-header-icon');
  if (titleEl) {
    titleEl.innerHTML = id
      ? '<i data-lucide="edit" class="lucide-sm" style="color:#34d399"></i> Chỉnh sửa hồ sơ cây'
      : '<i data-lucide="sprout" class="lucide-sm" style="color:#34d399"></i> Thêm cây trồng mới';
  }
  if (headerIcon) {
    headerIcon.setAttribute('data-lucide', id ? 'trees' : 'sprout');
    if (window.lucide) lucide.createIcons({ targets: [headerIcon.parentElement || headerIcon] });
  }
  const pubSec = document.getElementById('public-url-section');
  if (pubSec) pubSec.style.display = 'none';
  const modeWrap = document.getElementById('plant-create-mode-wrap');
  if (modeWrap) modeWrap.style.display = id ? 'none' : 'flex';
  if (syncUrl && typeof window.syncAdminUrl === 'function') window.syncAdminUrl({ modal: 'plant', id: id || null });
  await loadFarmsDropdown();

  if (id) {
    try {
      const plant = await api(`/plants/${id}`);
      if (window.PBAdminPlantsModal) window.PBAdminPlantsModal.populatePlantFormDom(plant);
      if (plant.is_public && plant.public_slug) showPublicURL(plant.public_slug);
      const mediaCont = document.getElementById('plant-media-container');
      if (mediaCont) { mediaCont.innerHTML = renderMediaSection(plant.id); loadPlantMedia(plant.id); }
      const logsCont = document.getElementById('plant-logs-container');
      if (logsCont) { logsCont.innerHTML = renderLogsSection(plant.id); loadPlantLogs(plant.id); }
      window._currentPlantData = plant.data || {};
      window._currentSchemaFields = plant.schema_fields || [];
    } catch (err) {
      toast('Lỗi tải thông tin cây: ' + err.message, 'error');
    }
  } else {
    if (codeBadge) codeBadge.style.display = 'none';
    if (healthPill) healthPill.style.display = 'none';
    if (subVariety) subVariety.textContent = 'Điền thông tin và tọa độ thực địa để khởi tạo cây trồng mới';
  }
  const modal = document.getElementById('plant-modal');
  if (modal) modal.style.display = 'flex';
}

function closePlantModal(syncUrl = true) {
  const modal = document.getElementById('plant-modal');
  if (modal) modal.style.display = 'none';
  editingPlantId = null;
  window._currentPlantData = {};
  if (syncUrl && typeof window.syncAdminUrl === 'function') window.syncAdminUrl({ modal: null, id: null });
}

function resetPlantForm() {
  if (window.PBAdminPlantsModal) window.PBAdminPlantsModal.resetPlantFormDom();
  _plantCreateMode = 'single';
  const radioSingle = document.querySelector('input[name="plant-create-mode"][value="single"]');
  if (radioSingle) radioSingle.checked = true;
  togglePlantCreateMode('single');
  const tabs = document.querySelectorAll('.plant-modal-tabs .tab');
  if (tabs.length > 0) tabs.forEach((t, i) => t.classList.toggle('active', i === 0));
  else document.querySelectorAll('.tab').forEach((t, i) => t.classList.toggle('active', i === 0));
  document.querySelectorAll('#plant-modal .tab-pane').forEach((p, i) => p.classList.toggle('active', i === 0));
  window._currentPlantData = {};
}

function showPublicURL(slug) {
  const url = `${window.location.origin}/plant/${slug}`;
  const input = document.getElementById('public-url-input'), link = document.getElementById('public-url-link'), sec = document.getElementById('public-url-section');
  if (input) input.value = url;
  if (link) link.href = url;
  if (sec) sec.style.display = 'block';
}

function copyURL() {
  const input = document.getElementById('public-url-input');
  if (!input || !input.value) return;
  if (window.LucianCopy008 && typeof window.LucianCopy008.copy === 'function') window.LucianCopy008.copy(input.value, input);
  else if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(input.value).catch(() => {});
  else { input.select(); document.execCommand('copy'); }
  toast('Đã copy đường dẫn!');
}

async function savePlant() {
  const isRangeMode = !editingPlantId && _plantCreateMode === 'range';
  const plantTypeInput = isRangeMode ? document.getElementById('f-plant-type-range') : document.getElementById('f-plant-type');
  const plant_type = (plantTypeInput?.value || document.getElementById('f-plant-type')?.value || '').trim();
  if (!plant_type) { toast('Vui lòng chọn loại cây!', 'error'); return; }
  const schema_id = document.getElementById('f-schema-id')?.value || '';
  const extraData = collectExtraFields();
  const btn = document.getElementById('plant-save-btn');
  const flow = window.PBAdminPlantsSaveFlow;

  if (isRangeMode) {
    const built = flow.buildRangePayload(plant_type, schema_id, extraData);
    if (built.error) { toast(built.error, 'error'); return; }
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span> Đang tạo...';
    try {
      const res = await api('/plants/batch-range', { method: 'POST', body: JSON.stringify(built.payload) });
      toast(res.message || `🎉 Đã tạo thành công ${res.count} cây!`, 'success');
      closePlantModal();
      loadPlants();
      loadDashboard();
    } catch (err) {
      toast('Lỗi tạo hàng loạt: ' + err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.innerHTML = '<span id="plant-save-text"><i data-lucide="save" class="lucide-sm"></i> Lưu cây</span>';
    }
    return;
  }

  const body = flow.buildSinglePayload(plant_type, schema_id, extraData);
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span>';
  try {
    const plant = editingPlantId
      ? await api(`/plants/${editingPlantId}`, { method: 'PUT', body: JSON.stringify(body) })
      : await api('/plants', { method: 'POST', body: JSON.stringify(body) });
    if (!editingPlantId) editingPlantId = plant.id;
    if (plant.is_public && plant.public_slug) showPublicURL(plant.public_slug);
    const mediaCont = document.getElementById('plant-media-container');
    if (mediaCont) { mediaCont.innerHTML = renderMediaSection(plant.id); loadPlantMedia(plant.id); }
    const logsCont = document.getElementById('plant-logs-container');
    if (logsCont) { logsCont.innerHTML = renderLogsSection(plant.id); loadPlantLogs(plant.id); }
    toast(editingPlantId ? 'Đã cập nhật cây!' : 'Đã tạo cây mới!');
    const titleEl = document.getElementById('plant-modal-title');
    if (titleEl) titleEl.innerHTML = '<i data-lucide="edit" class="lucide-sm" style="color:#34d399"></i> Chỉnh sửa hồ sơ cây';
    if (window.PBAdminPlantsModal) window.PBAdminPlantsModal.populatePlantFormDom(plant);
    flow.syncSavedPlantCaches(plant);
    closePlantModal();
    const activeSec = document.querySelector('.page-section.active');
    if (activeSec && (activeSec.id === 'page-plants' || activeSec.id === 'page-database')) loadPlants();
  } catch (err) {
    toast('Lỗi lưu cây: ' + err.message, 'error');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<span id="plant-save-text"><i data-lucide="save" class="lucide-sm"></i> Lưu cây</span>';
  }
}

async function deletePlant(id, name) {
  if (!confirm(`Xóa cây "${name}"? Hành động này không thể hoàn tác.`)) return;
  const row = document.querySelector(`tr[data-plant-id="${id}"]`) || document.querySelector(`[data-id="${id}"]`);
  if (row) row.classList.add('row-deleting');
  try {
    await api(`/plants/${id}`, { method: 'DELETE' });
    toast('Đã xóa cây.');
    setTimeout(() => { loadPlants(); if (typeof loadDashboard === 'function') loadDashboard(); }, 280);
  } catch (err) {
    if (row) row.classList.remove('row-deleting');
    toast('Lỗi xóa: ' + err.message, 'error');
  }
}

async function renderExtraFields() {
  const schemaId = document.getElementById('f-schema-id')?.value;
  if (window.PBAdminPlantsModal) {
    window.PBAdminPlantsModal.renderExtraFieldsDom(schemaId, typeof schemasCache !== 'undefined' ? schemasCache : [], window._currentPlantData || {}, esc);
  }
}

function collectExtraFields() {
  return window.PBAdminPlantsModal ? window.PBAdminPlantsModal.collectExtraFieldsData() : {};
}

function getAdminAudioContext() { return window.PBAdminPlantsHelpers.getAdminAudioContext(); }
function playAdminSuccessDing() { return window.PBAdminPlantsHelpers.playAdminSuccessDing(); }
function playAdminDuplicateBeep() { return window.PBAdminPlantsHelpers.playAdminDuplicateBeep(); }

let _currentInvFarmId = null;
let _nfcInventoryCache = [];
let _isContinuousScanning = false;
let _isContinuousScanningPage = false;
let _ndefReaderInstance = null;
let _ndefReaderInstancePage = null;

function getActiveAdminFarmId() {
  if (typeof _currentInvFarmId !== 'undefined' && _currentInvFarmId) return _currentInvFarmId;
  if (typeof activeFarmId !== 'undefined' && activeFarmId) return activeFarmId;
  const dbFarmSel = document.getElementById('db-filter-farm');
  if (dbFarmSel && dbFarmSel.value) return parseInt(dbFarmSel.value, 10);
  const nfcFarmSel = document.getElementById('db-nfc-filter-farm');
  if (nfcFarmSel && nfcFarmSel.value) return parseInt(nfcFarmSel.value, 10);
  const plantFarmSel = document.getElementById('plant-filter-farm');
  if (plantFarmSel && plantFarmSel.value && plantFarmSel.value !== 'all') return parseInt(plantFarmSel.value, 10);
  if (window._allFarmsCache && window._allFarmsCache.length > 0) return window._allFarmsCache[0].id;
  return null;
}

async function openAdminNfcInventoryView(farmId = null) {
  const targetFarmId = farmId || getActiveAdminFarmId();
  if (typeof showPage === 'function') showPage('database');
  if (typeof switchDatabaseTab === 'function') switchDatabaseTab('nfc');
  await initAdminNfcPage(targetFarmId);
}
window.openAdminNfcInventoryView = openAdminNfcInventoryView;

async function initAdminNfcPage(farmId = null) {
  const sel = document.getElementById('db-nfc-filter-farm');
  let farms = window._allFarmsCache || (typeof dbFarmsCache !== 'undefined' ? dbFarmsCache : []);
  if (!farms || farms.length === 0) {
    try {
      farms = await api('/farms') || [];
      window._allFarmsCache = farms;
      if (typeof dbFarmsCache !== 'undefined') dbFarmsCache = farms;
    } catch (e) { console.error('Failed to load farms in initAdminNfcPage:', e); }
  }
  if (sel && farms && farms.length > 0) {
    const prevVal = sel.value;
    populateAdminFarmSelect(sel, '— Vui lòng chọn Trang trại —', farms, true);
    if (prevVal && farms.some(f => f.id == prevVal)) sel.value = prevVal;
  }
  let targetFarmId = farmId || _currentInvFarmId || (sel && sel.value ? parseInt(sel.value, 10) : null) || getActiveAdminFarmId();
  if (!targetFarmId && farms && farms.length > 0) targetFarmId = farms[0].id;
  if (targetFarmId) {
    if (sel) sel.value = targetFarmId;
    _currentInvFarmId = targetFarmId;
    await loadAdminNfcPageData(targetFarmId);
  } else {
    const tbody = document.getElementById('db-nfc-inventory-table-body');
    if (tbody) tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:46px 20px;color:#94a3b8;"><i data-lucide="alert-triangle" class="lucide-sm" style="font-size:36px;margin-bottom:12px;display:inline-block;color:#f59e0b;"></i><p style="margin:0 0 6px 0;font-weight:800;font-size:14.5px;color:#475569;">Chưa có trang trại nào trong hệ thống.</p><small style="color:#94a3b8;">Vui lòng tạo ít nhất một Trang trại trước khi sử dụng Kho thẻ NFC.</small></td></tr>';
  }
}
window.initAdminNfcPage = initAdminNfcPage;

async function onAdminNfcFarmChange(farmId) {
  if (!farmId) return;
  _currentInvFarmId = parseInt(farmId, 10);
  await loadAdminNfcPageData(_currentInvFarmId);
}
window.onAdminNfcFarmChange = onAdminNfcFarmChange;

async function onAdminNfcModalFarmSelect(farmId) {
  if (!farmId) return;
  _currentInvFarmId = parseInt(farmId, 10);
  await loadNfcInventoryData(_currentInvFarmId);
}
window.onAdminNfcModalFarmSelect = onAdminNfcModalFarmSelect;

async function refreshAdminNfcData() {
  if (_currentInvFarmId) { await loadAdminNfcPageData(_currentInvFarmId); toast('Đã làm mới dữ liệu kho thẻ NFC!'); }
}
window.refreshAdminNfcData = refreshAdminNfcData;

async function syncAdminNfcFromPlants(farmId = null) {
  const targetFarmId = farmId || _currentInvFarmId || getActiveAdminFarmId();
  if (!targetFarmId) { toast('Vui lòng chọn Trang trại trước khi đồng bộ!', 'error'); return; }
  try {
    const res = await api(`/plants/farms/${targetFarmId}/nfc-inventory/sync`, { method: 'POST' });
    playAdminSuccessDing();
    toast(res.message || 'Đã đồng bộ thẻ NFC từ danh sách cây trồng vào kho thẻ thành công!', 'success');
    await loadAdminNfcPageData(targetFarmId);
    const modal = document.getElementById('nfc-inventory-modal');
    if (modal && modal.style.display !== 'none') await loadNfcInventoryData(targetFarmId);
  } catch (err) {
    toast('Lỗi đồng bộ kho thẻ NFC: ' + err.message, 'error');
  }
}
window.syncAdminNfcFromPlants = syncAdminNfcFromPlants;

let _currentAdminNfcPage = 1;
const ADMIN_NFC_PAGE_SIZE = 10;
let _filteredAdminNfcTags = [];

async function loadAdminNfcPageData(farmId) {
  try {
    const farms = window._allFarmsCache || (typeof dbFarmsCache !== 'undefined' ? dbFarmsCache : []);
    const farmObj = (farms || []).find(f => f.id == farmId);
    const titleEl = document.getElementById('db-nfc-active-farm-title');
    if (titleEl) titleEl.textContent = farmObj ? `Kho Thẻ NFC: ${farmObj.name}` : `Kho Thẻ NFC: Trang trại #${farmId}`;
    const res = await api(`/plants/farms/${farmId}/nfc-inventory`);
    _nfcInventoryCache = res.tags || res.items || [];
    if (_nfcScanEngine) _nfcScanEngine.syncKnownUids(_nfcInventoryCache);
    _currentAdminNfcPage = 1;
    const total = res.stats?.total ?? _nfcInventoryCache.length;
    const assigned = res.stats?.assigned ?? _nfcInventoryCache.filter(t => t.status === 'assigned' || t.plant_id != null).length;
    const unassigned = res.stats?.unassigned ?? _nfcInventoryCache.filter(t => t.status !== 'assigned' && t.plant_id == null).length;
    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    setTxt('db-nfc-total-count', total); setTxt('db-nfc-assigned-count', assigned);
    setTxt('db-nfc-unassigned-count', unassigned); setTxt('db-nfc-table-count-badge', `${total} thẻ`);
    const origin = (window.location.origin && !window.location.origin.includes('localhost')) ? window.location.origin : 'https://plant-book.onrender.com';
    const templateUrl = `${origin}/${farmId}/public/`;
    const templateInput = document.getElementById('db-nfc-template-url-input');
    if (templateInput) templateInput.value = templateUrl;
    setTxt('guide-modal-sample-url', templateUrl);
    renderAdminNfcPageTable(_nfcInventoryCache);
  } catch (err) {
    toast('Lỗi tải danh sách kho thẻ: ' + err.message, 'error');
  }
}
window.loadAdminNfcPageData = loadAdminNfcPageData;

function copyNfcTemplateUrl() {
  const templateInput = document.getElementById('db-nfc-template-url-input');
  if (!templateInput || !templateInput.value) return;
  if (window.LucianCopy008 && typeof window.LucianCopy008.copy === 'function') {
    window.LucianCopy008.copy(templateInput.value, templateInput);
    toast('Đã sao chép link nạp thẻ mẫu NTAG213 của trang trại!');
    return;
  }
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(templateInput.value).then(() => toast('Đã sao chép link nạp thẻ mẫu NTAG213 của trang trại!')).catch(() => {
      templateInput.select(); document.execCommand('copy'); toast('Đã sao chép link nạp thẻ mẫu NTAG213!');
    });
  } else { templateInput.select(); document.execCommand('copy'); toast('Đã sao chép link nạp thẻ mẫu NTAG213!'); }
}
window.copyNfcTemplateUrl = copyNfcTemplateUrl;

function openTestFieldBindingUrl() {
  if (!_currentInvFarmId) { toast('Vui lòng chọn trang trại trước.', 'warning'); return; }
  window.open(`/${_currentInvFarmId}/public/`, '_blank');
}
window.openTestFieldBindingUrl = openTestFieldBindingUrl;

function openNtag213GuideModal() {
  const modal = document.getElementById('ntag213-guide-modal');
  if (modal) modal.style.display = 'flex';
  if (window.lucide) window.lucide.createIcons();
}
window.openNtag213GuideModal = openNtag213GuideModal;

function closeNtag213GuideModal() {
  const modal = document.getElementById('ntag213-guide-modal');
  if (modal) modal.style.display = 'none';
}
window.closeNtag213GuideModal = closeNtag213GuideModal;

function renderAdminNfcPageTable(tags) {
  _filteredAdminNfcTags = tags || [];
  if (!window.PBAdminPlantsNfcTable) return;
  window.PBAdminPlantsNfcTable.renderNfcTable({
    mode: 'page', tbodyId: 'db-nfc-inventory-table-body', pagInfoId: 'db-nfc-pagination-info', pagBtnsId: 'db-nfc-pagination-btns',
    tags: _filteredAdminNfcTags, page: _currentAdminNfcPage, pageSize: ADMIN_NFC_PAGE_SIZE, esc,
    emptyTitle: 'Kho thẻ NFC của trang trại này đang trống (0 thẻ).',
    emptySubtitle: 'Hãy bật "Quét thẻ liên tục", bấm "Đồng bộ từ Cây" hoặc nhập mã UID ở trên để nạp thẻ vào kho.',
    buildTagGs1Url: buildAdminTagGs1Url,
    onPageChange: changeAdminNfcPage, onDeleteTag: deleteAdminNfcTag, onUnassignTag: unassignAdminNfcTag
  });
}

function changeAdminNfcPage(page) { _currentAdminNfcPage = page; renderAdminNfcPageTable(_filteredAdminNfcTags); }
window.changeAdminNfcPage = changeAdminNfcPage;

let _adminNfcSortField = 'time';
let _adminNfcSortOrder = 'desc';

function onAdminNfcSortDropdownChange(val) {
  if (!val) return;
  const map = { time_desc: ['time', 'desc'], time_asc: ['time', 'asc'], tree_asc: ['tree', 'asc'], tree_desc: ['tree', 'desc'], uid_asc: ['uid', 'asc'], uid_desc: ['uid', 'desc'], assigned_first: ['status', 'desc'], unassigned_first: ['status', 'asc'] };
  if (map[val]) { _adminNfcSortField = map[val][0]; _adminNfcSortOrder = map[val][1]; }
  updateAdminNfcSortIcons();
  filterAdminNfcTable();
}
window.onAdminNfcSortDropdownChange = onAdminNfcSortDropdownChange;

function toggleAdminNfcSort(field) {
  if (_adminNfcSortField === field) _adminNfcSortOrder = _adminNfcSortOrder === 'asc' ? 'desc' : 'asc';
  else { _adminNfcSortField = field; _adminNfcSortOrder = (field === 'time' || field === 'status') ? 'desc' : 'asc'; }
  const sortSelect = document.getElementById('db-nfc-sort-select');
  if (sortSelect) {
    if (_adminNfcSortField === 'time') sortSelect.value = _adminNfcSortOrder === 'asc' ? 'time_asc' : 'time_desc';
    else if (_adminNfcSortField === 'tree') sortSelect.value = _adminNfcSortOrder === 'asc' ? 'tree_asc' : 'tree_desc';
    else if (_adminNfcSortField === 'uid') sortSelect.value = _adminNfcSortOrder === 'asc' ? 'uid_asc' : 'uid_desc';
    else if (_adminNfcSortField === 'status') sortSelect.value = _adminNfcSortOrder === 'asc' ? 'unassigned_first' : 'assigned_first';
  }
  updateAdminNfcSortIcons();
  filterAdminNfcTable();
}
window.toggleAdminNfcSort = toggleAdminNfcSort;

function updateAdminNfcSortIcons() {
  if (window.PBAdminPlantsNfcFilter) window.PBAdminPlantsNfcFilter.updateSortIconsDom(_adminNfcSortField, _adminNfcSortOrder);
}
window.updateAdminNfcSortIcons = updateAdminNfcSortIcons;

function filterAdminNfcTable() {
  const q = document.getElementById('db-nfc-table-search')?.value || '';
  const statusFilter = document.getElementById('db-nfc-status-filter')?.value || 'all';
  _currentAdminNfcPage = 1;
  const list = window.PBAdminPlantsNfcFilter
    ? window.PBAdminPlantsNfcFilter.filterAndSortTags(_nfcInventoryCache, { query: q, statusFilter, sortField: _adminNfcSortField, sortOrder: _adminNfcSortOrder })
    : (_nfcInventoryCache || []).slice();
  renderAdminNfcPageTable(list);
}
window.filterAdminNfcTable = filterAdminNfcTable;

const _nfcScanEngine = (typeof window !== 'undefined' && window.PBAdminPlantsNfcScanner)
  ? window.PBAdminPlantsNfcScanner.createScanEngine({
      getFarmId: () => _currentInvFarmId,
      onDuplicate: () => playAdminDuplicateBeep(),
      onSuccess: () => playAdminSuccessDing(),
      persistUid: (farmId, uid) => api(`/plants/farms/${farmId}/nfc-inventory/batch`, { method: 'POST', body: JSON.stringify({ uids: [uid] }) }),
      onReload: async (farmId, source) => { if (source === 'page') await loadAdminNfcPageData(farmId); else await loadNfcInventoryData(farmId); }
    })
  : { resetState() {}, syncKnownUids() {}, async processScan() {} };

async function handleAdminPageQuickNfcInput(event) { if (event) event.preventDefault(); handleAdminPageQuickNfcInputBtn(); }
window.handleAdminPageQuickNfcInput = handleAdminPageQuickNfcInput;

async function handleAdminPageQuickNfcInputBtn() {
  const inputEl = document.getElementById('db-nfc-quick-input');
  if (!inputEl || !inputEl.value.trim()) return;
  await _nfcScanEngine.processScan(inputEl.value.trim(), 'page');
  inputEl.value = '';
  inputEl.focus();
}
window.handleAdminPageQuickNfcInputBtn = handleAdminPageQuickNfcInputBtn;

async function toggleContinuousNfcScanPage() {
  if (_isContinuousScanningPage) stopContinuousNfcScanPage(); else await startContinuousNfcScanPage();
}
window.toggleContinuousNfcScanPage = toggleContinuousNfcScanPage;

async function startContinuousNfcScanPage() {
  if (!window.PBAdminPlantsNfcScanner) return;
  const reader = await window.PBAdminPlantsNfcScanner.startContinuousScan('page', _nfcScanEngine, stopContinuousNfcScanPage);
  if (reader) { _ndefReaderInstancePage = reader; _isContinuousScanningPage = true; }
}

function stopContinuousNfcScanPage() {
  _isContinuousScanningPage = false; _ndefReaderInstancePage = null; _nfcScanEngine.resetState();
  if (window.PBAdminPlantsNfcScanner) window.PBAdminPlantsNfcScanner.applyScanUi('page', false);
}

async function openNfcInventoryModal(farmId = null) {
  const targetFarmId = farmId || getActiveAdminFarmId();
  if (!targetFarmId) { toast('Vui lòng chọn hoặc tạo một Trang trại trước khi mở Kho Thẻ!', 'error'); return; }
  _currentInvFarmId = targetFarmId;
  const farms = window._allFarmsCache || (typeof dbFarmsCache !== 'undefined' ? dbFarmsCache : []);
  const modalFarmSelect = document.getElementById('nfc-inv-farm-select');
  if (modalFarmSelect && farms.length > 0) {
    populateAdminFarmSelect(modalFarmSelect, '— Vui lòng chọn Trang trại —', farms, true);
    modalFarmSelect.value = targetFarmId;
  }
  const modal = document.getElementById('nfc-inventory-modal');
  if (modal) modal.style.display = 'flex';
  await loadNfcInventoryData(targetFarmId);
  setTimeout(() => { document.getElementById('nfc-inv-quick-input')?.focus(); }, 200);
}
window.openNfcInventoryModal = openNfcInventoryModal;

function closeNfcInventoryModal() {
  if (_isContinuousScanning) stopContinuousNfcScan();
  const modal = document.getElementById('nfc-inventory-modal');
  if (modal) modal.style.display = 'none';
}
window.closeNfcInventoryModal = closeNfcInventoryModal;

let _currentModalNfcPage = 1;
const MODAL_NFC_PAGE_SIZE = 10;
let _filteredModalNfcTags = [];

async function loadNfcInventoryData(farmId) {
  try {
    const res = await api(`/plants/farms/${farmId}/nfc-inventory`);
    _nfcInventoryCache = res.tags || res.items || [];
    if (_nfcScanEngine) _nfcScanEngine.syncKnownUids(_nfcInventoryCache);
    _currentModalNfcPage = 1;
    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    setTxt('nfc-inv-total-count', res.stats?.total ?? _nfcInventoryCache.length);
    setTxt('nfc-inv-assigned-count', res.stats?.assigned ?? _nfcInventoryCache.filter(t => t.status === 'assigned').length);
    setTxt('nfc-inv-unassigned-count', res.stats?.unassigned ?? _nfcInventoryCache.filter(t => t.status !== 'assigned').length);
    renderNfcInventoryTable(_nfcInventoryCache);
  } catch (err) { toast('Lỗi tải danh sách kho thẻ: ' + err.message, 'error'); }
}

function renderNfcInventoryTable(tags) {
  _filteredModalNfcTags = tags || [];
  if (!window.PBAdminPlantsNfcTable) return;
  window.PBAdminPlantsNfcTable.renderNfcTable({
    mode: 'modal', tbodyId: 'nfc-inventory-table-body', pagInfoId: 'nfc-modal-pagination-info', pagBtnsId: 'nfc-modal-pagination-btns',
    tags: _filteredModalNfcTags, page: _currentModalNfcPage, pageSize: MODAL_NFC_PAGE_SIZE, esc,
    emptyTitle: 'Kho thẻ NFC của trang trại này chưa có thẻ nào.',
    emptySubtitle: 'Hãy bật chế độ quét liên tục hoặc quẹt thẻ USB để nạp cọc thẻ vào kho.',
    buildTagGs1Url: buildAdminTagGs1Url,
    onPageChange: changeModalNfcPage, onDeleteTag: deleteAdminNfcTag
  });
}

function changeModalNfcPage(page) { _currentModalNfcPage = page; renderNfcInventoryTable(_filteredModalNfcTags); }
window.changeModalNfcPage = changeModalNfcPage;

async function handleQuickNfcInput(event) { if (event) event.preventDefault(); handleQuickNfcInputBtn(); }
window.handleQuickNfcInput = handleQuickNfcInput;

async function handleQuickNfcInputBtn() {
  const inputEl = document.getElementById('nfc-inv-quick-input');
  if (!inputEl || !inputEl.value.trim()) return;
  await _nfcScanEngine.processScan(inputEl.value.trim(), 'modal');
  inputEl.value = '';
  inputEl.focus();
}
window.handleQuickNfcInputBtn = handleQuickNfcInputBtn;

async function toggleContinuousNfcScan() {
  if (_isContinuousScanning) stopContinuousNfcScan(); else await startContinuousNfcScan();
}
window.toggleContinuousNfcScan = toggleContinuousNfcScan;

async function startContinuousNfcScan() {
  if (!window.PBAdminPlantsNfcScanner) return;
  const reader = await window.PBAdminPlantsNfcScanner.startContinuousScan('modal', _nfcScanEngine, stopContinuousNfcScan);
  if (reader) { _ndefReaderInstance = reader; _isContinuousScanning = true; }
}

function stopContinuousNfcScan() {
  _isContinuousScanning = false; _ndefReaderInstance = null; _nfcScanEngine.resetState();
  if (window.PBAdminPlantsNfcScanner) window.PBAdminPlantsNfcScanner.applyScanUi('modal', false);
}

async function deleteAdminNfcTag(tagId, uid) {
  if (!confirm(`Xóa thẻ NFC "${uid}" khỏi kho trang trại?`)) return;
  try {
    await api(`/plants/farms/${_currentInvFarmId}/nfc-inventory/${tagId}`, { method: 'DELETE' });
    toast('Đã xóa thẻ khỏi kho thành công.');
    if (_currentInvFarmId) { await loadNfcInventoryData(_currentInvFarmId); await loadAdminNfcPageData(_currentInvFarmId); }
  } catch (err) { toast('Lỗi xóa thẻ: ' + err.message, 'error'); }
}
window.deleteAdminNfcTag = deleteAdminNfcTag;

async function unassignAdminNfcTag(tagId, uid, plantId) {
  if (!_currentInvFarmId) return;
  if (!confirm(`Bạn có chắc chắn muốn gỡ thẻ NFC "${uid}" khỏi cây trồng?\n\nThẻ sẽ được chuyển về trạng thái "Còn trống (Sẵn sàng)" trong kho, lịch sử canh tác của cây vẫn được giữ nguyên 100%.`)) return;
  try {
    const res = await api(`/plants/farms/${_currentInvFarmId}/nfc-inventory/${tagId}/unassign`, { method: 'POST' });
    toast(res.message || `Đã gỡ thẻ ${uid} khỏi cây thành công!`, 'success');
    await loadAdminNfcPageData(_currentInvFarmId);
    loadPlants();
  } catch (err) { toast('Lỗi gỡ thẻ: ' + err.message, 'error'); }
}
window.unassignAdminNfcTag = unassignAdminNfcTag;

async function unassignAllAdminNfcTags() {
  if (!_currentInvFarmId) { toast('Vui lòng chọn Trang trại trước!', 'error'); return; }
  const farms = window._allFarmsCache || (typeof dbFarmsCache !== 'undefined' ? dbFarmsCache : []);
  const farmObj = (farms || []).find(f => f.id == _currentInvFarmId);
  const farmName = farmObj ? farmObj.name : `Trang trại #${_currentInvFarmId}`;
  if (!confirm(`⚠️ XÁC NHẬN GỠ TOÀN BỘ THẺ NFC CỦA TRANG TRẠI "${farmName.toUpperCase()}"?\n\n- Toàn bộ cây đang gắn thẻ trong trang trại này sẽ được gỡ mã thẻ.\n- Toàn bộ thẻ trong kho sẽ chuyển về trạng thái "Còn trống (Sẵn sàng)".\n- 100% Nhật ký chăm sóc, phân bón, tưới tiêu và lịch sử canh tác của cây vẫn được bảo lưu nguyên vẹn trong hệ thống.`)) return;
  try {
    const res = await api(`/plants/farms/${_currentInvFarmId}/nfc-inventory/unassign-all`, { method: 'POST' });
    toast(`🎉 ${res.message}`, 'success');
    await loadAdminNfcPageData(_currentInvFarmId);
    loadPlants();
  } catch (err) { toast('Lỗi gỡ toàn bộ thẻ: ' + err.message, 'error'); }
}
window.unassignAllAdminNfcTags = unassignAllAdminNfcTags;

let _parsedNfcImportData = null;

async function exportAdminNfcInventoryCsv(farmId = null) {
  const targetFarmId = farmId || _currentInvFarmId || getActiveAdminFarmId();
  if (!targetFarmId) { toast('Vui lòng chọn Trang trại trước khi xuất dữ liệu!', 'error'); return; }
  try {
    const farms = window._allFarmsCache || (typeof dbFarmsCache !== 'undefined' ? dbFarmsCache : []);
    const farmObj = (farms || []).find(f => f.id == targetFarmId);
    const farmName = farmObj ? farmObj.name : `TrangTrai_${targetFarmId}`;
    let tags = _nfcInventoryCache;
    if (!tags || tags.length === 0 || _currentInvFarmId != targetFarmId) {
      const res = await api(`/plants/farms/${targetFarmId}/nfc-inventory`);
      tags = res.tags || res.items || [];
    }
    if (!tags || tags.length === 0) { toast('Kho thẻ NFC của trang trại này đang trống, không có dữ liệu để xuất!', 'error'); return; }
    if (window.PBAdminPlantsNfcCsv && window.PBAdminPlantsNfcCsv.exportNfcInventoryCsv(tags, farmName)) {
      toast(`📥 Đã xuất thành công ${tags.length} thẻ NFC ra file CSV / Excel!`, 'success');
    }
  } catch (err) {
    console.error('Error exporting NFC CSV:', err);
    toast('Lỗi khi xuất file CSV: ' + err.message, 'error');
  }
}
window.exportAdminNfcInventoryCsv = exportAdminNfcInventoryCsv;

function downloadNfcSampleCsv() {
  if (window.PBAdminPlantsNfcCsv) window.PBAdminPlantsNfcCsv.downloadNfcSampleCsv();
  toast('📄 Đã tải file CSV mẫu chuẩn về máy!', 'success');
}
window.downloadNfcSampleCsv = downloadNfcSampleCsv;

async function openAdminNfcImportModal(farmId = null) {
  const targetFarmId = farmId || _currentInvFarmId || getActiveAdminFarmId();
  if (!targetFarmId) { toast('Vui lòng chọn hoặc tạo Trang trại trước khi import thẻ!', 'error'); return; }
  const farms = window._allFarmsCache || (typeof dbFarmsCache !== 'undefined' ? dbFarmsCache : []);
  const selectEl = document.getElementById('nfc-import-farm-select');
  if (selectEl && farms && farms.length > 0) {
    populateAdminFarmSelect(selectEl, null, farms, true);
    selectEl.value = targetFarmId;
  }
  _parsedNfcImportData = null;
  const fileInput = document.getElementById('nfc-import-file-input');
  if (fileInput) fileInput.value = '';
  ['nfc-import-file-badge', 'nfc-import-preview-section', 'nfc-import-progress-box'].forEach(id => {
    const el = document.getElementById(id); if (el) el.style.display = 'none';
  });
  const submitBtn = document.getElementById('btn-submit-nfc-import');
  if (submitBtn) {
    submitBtn.disabled = true; submitBtn.style.background = '#cbd5e1'; submitBtn.style.color = '#64748b';
    submitBtn.style.cursor = 'not-allowed';
    submitBtn.innerHTML = '<i data-lucide="upload-cloud" class="lucide-sm"></i> Bắt Đầu Import Vào Kho';
  }
  const modal = document.getElementById('nfc-import-modal');
  if (modal) modal.style.display = 'flex';
}
window.openAdminNfcImportModal = openAdminNfcImportModal;

function closeAdminNfcImportModal() {
  const modal = document.getElementById('nfc-import-modal');
  if (modal) modal.style.display = 'none';
}
window.closeAdminNfcImportModal = closeAdminNfcImportModal;

function handleNfcImportDrop(event) {
  event.preventDefault();
  const dropzone = document.getElementById('nfc-import-dropzone');
  if (dropzone) { dropzone.style.borderColor = '#cbd5e1'; dropzone.style.background = '#f8fafc'; }
  if (event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files.length > 0) processNfcImportFile(event.dataTransfer.files[0]);
}
window.handleNfcImportDrop = handleNfcImportDrop;

function handleNfcImportFileSelect(event) {
  if (event.target && event.target.files && event.target.files.length > 0) processNfcImportFile(event.target.files[0]);
}
window.handleNfcImportFileSelect = handleNfcImportFileSelect;

function processNfcImportFile(file) {
  if (!file) return;
  const fileNameEl = document.getElementById('nfc-import-file-name'), fileBadge = document.getElementById('nfc-import-file-badge');
  if (fileNameEl) fileNameEl.textContent = `${file.name} (${(file.size / 1024).toFixed(1)} KB)`;
  if (fileBadge) fileBadge.style.display = 'inline-flex';
  const reader = new FileReader();
  reader.onload = (e) => {
    const parsed = parseNfcCsvContent(e.target.result);
    _parsedNfcImportData = parsed;
    renderNfcImportPreview(parsed);
  };
  reader.onerror = () => toast('Không thể đọc file đã chọn!', 'error');
  reader.readAsText(file, 'utf-8');
}

function parseNfcCsvContent(text) {
  return window.PBAdminPlantsNfcCsv
    ? window.PBAdminPlantsNfcCsv.parseNfcCsvContent(text)
    : { totalRows: 0, items: [], validTags: [], duplicates: [], treeCount: 0 };
}

function renderNfcImportPreview(parsed) {
  if (window.PBAdminPlantsNfcCsv) window.PBAdminPlantsNfcCsv.renderNfcImportPreviewDom(parsed, esc);
}

async function submitAdminNfcImport() {
  if (!_parsedNfcImportData || !_parsedNfcImportData.items || _parsedNfcImportData.items.length === 0) {
    toast('Chưa có dữ liệu thẻ hợp lệ để import!', 'error'); return;
  }
  const selectEl = document.getElementById('nfc-import-farm-select');
  const targetFarmId = selectEl && selectEl.value ? parseInt(selectEl.value, 10) : (_currentInvFarmId || getActiveAdminFarmId());
  if (!targetFarmId) { toast('Vui lòng chọn Trang trại đích trước!', 'error'); return; }
  const progressBox = document.getElementById('nfc-import-progress-box');
  const progressText = document.getElementById('nfc-import-progress-text');
  const submitBtn = document.getElementById('btn-submit-nfc-import');
  if (progressBox) progressBox.style.display = 'block';
  if (progressText) progressText.textContent = `Đang import ${_parsedNfcImportData.items.length} thẻ NFC vào kho...`;
  if (submitBtn) submitBtn.disabled = true;
  try {
    const res = await api(`/plants/farms/${targetFarmId}/nfc-inventory/import`, {
      method: 'POST',
      body: JSON.stringify({
        items: _parsedNfcImportData.items,
        auto_assign: document.getElementById('nfc-import-opt-assign')?.checked ?? true,
        update_gps: document.getElementById('nfc-import-opt-gps')?.checked ?? true,
        skip_duplicates: document.getElementById('nfc-import-opt-skip')?.checked ?? true
      })
    });
    playAdminSuccessDing();
    closeAdminNfcImportModal();
    toast(res.message || `Import thành công ${res.added_count || 0} thẻ NFC vào kho!`, 'success');
    _currentInvFarmId = targetFarmId;
    const pageFarmSelect = document.getElementById('db-nfc-filter-farm');
    if (pageFarmSelect) pageFarmSelect.value = targetFarmId;
    await loadAdminNfcPageData(targetFarmId);
    loadPlants();
  } catch (err) {
    console.error('Error importing NFC inventory:', err);
    playAdminDuplicateBeep();
    toast('Lỗi import kho thẻ: ' + err.message, 'error');
    if (progressBox) progressBox.style.display = 'none';
    if (submitBtn) submitBtn.disabled = false;
  }
}
window.submitAdminNfcImport = submitAdminNfcImport;

let _fieldTagFarmId = null;
let _fieldTagPlants = [];
let _fieldTagIndex = 0;
let _fieldCurrentGps = { lat: null, lng: null, accuracy: null };

async function openFieldTaggingModal(farmId = null) {
  const targetFarmId = farmId || getActiveAdminFarmId();
  if (!targetFarmId) { toast('Vui lòng chọn Trang trại trước khi đi vườn gán thẻ!', 'error'); return; }
  _fieldTagFarmId = targetFarmId;
  const farmObj = (window._allFarmsCache || []).find(f => f.id == targetFarmId);
  const farmNameEl = document.getElementById('field-tag-farm-name');
  if (farmNameEl) farmNameEl.textContent = farmObj ? farmObj.name : `Trang trại #${targetFarmId}`;
  try {
    const plants = await api(`/plants?farm_id=${targetFarmId}`);
    _fieldTagPlants = (plants || []).sort((a, b) => (parseInt(a.tree_code || a.id, 10) || a.id) - (parseInt(b.tree_code || b.id, 10) || b.id));
    _fieldTagIndex = 0;
  } catch (_) { _fieldTagPlants = []; }
  const modal = document.getElementById('field-tagging-modal');
  if (modal) modal.style.display = 'flex';
  renderCurrentFieldTree();
  refreshFieldGps();
}
window.openFieldTaggingModal = openFieldTaggingModal;

function closeFieldTaggingModal() {
  const modal = document.getElementById('field-tagging-modal');
  if (modal) modal.style.display = 'none';
  loadPlants();
  if (_fieldTagFarmId) loadAdminNfcPageData(_fieldTagFarmId);
}
window.closeFieldTaggingModal = closeFieldTaggingModal;

function renderCurrentFieldTree() {
  if (window.PBAdminPlantsFieldTag) {
    window.PBAdminPlantsFieldTag.renderFieldTreeDom({
      plants: _fieldTagPlants, index: _fieldTagIndex, esc,
      buildPlantUrls: (p) => buildAdminPlantUrls({ ...p, farm_id: p.farm_id || _fieldTagFarmId })
    });
  }
}

function prevFieldTree() { if (_fieldTagIndex > 0) { _fieldTagIndex--; renderCurrentFieldTree(); } }
window.prevFieldTree = prevFieldTree;

function nextFieldTree() { if (_fieldTagIndex < _fieldTagPlants.length - 1) { _fieldTagIndex++; renderCurrentFieldTree(); } }
window.nextFieldTree = nextFieldTree;

function jumpToFieldTreeByCode() {
  const jumpInput = document.getElementById('field-tag-jump-code');
  if (!jumpInput || !_fieldTagPlants || _fieldTagPlants.length === 0) return;
  const targetCode = parseInt(jumpInput.value.trim(), 10);
  if (isNaN(targetCode)) return;
  const idx = _fieldTagPlants.findIndex(p => parseInt(p.tree_code || p.id, 10) === targetCode || p.id === targetCode);
  if (idx !== -1) { _fieldTagIndex = idx; renderCurrentFieldTree(); refreshFieldGps(); jumpInput.value = ''; }
  else toast(`Không tìm thấy cây số #${targetCode} trong trang trại này!`, 'warning');
}
window.jumpToFieldTreeByCode = jumpToFieldTreeByCode;

function refreshFieldGps() {
  if (window.PBAdminPlantsFieldTag) window.PBAdminPlantsFieldTag.refreshFieldGpsDom((gps) => { _fieldCurrentGps = gps; });
}
window.refreshFieldGps = refreshFieldGps;

async function startFieldNfcTouch() {
  if (!_fieldTagPlants || _fieldTagPlants.length === 0) { toast('Chưa có cây trồng nào để gán thẻ!', 'error'); return; }
  const currentPlant = _fieldTagPlants[_fieldTagIndex];
  if (!currentPlant) return;
  if (!('NDEFReader' in window)) {
    alert('Trình duyệt này không hỗ trợ Web NFC trực tiếp.\n\nVui lòng nhập mã UID thủ công vào ô bên dưới!');
    document.getElementById('field-tag-manual-uid')?.focus();
    return;
  }
  try {
    const ndef = new NDEFReader();
    await ndef.scan();
    toast('Hãy chạm thẻ vào mặt sau điện thoại ngay...');
    ndef.addEventListener('reading', async ({ serialNumber }) => {
      if (!serialNumber) return;
      await executeFieldTagAssign(currentPlant, serialNumber.trim().toUpperCase(), ndef);
    }, { once: true });
  } catch (err) { alert('Lỗi kích hoạt NFC: ' + err.message); }
}
window.startFieldNfcTouch = startFieldNfcTouch;

async function submitFieldTagManual() {
  const input = document.getElementById('field-tag-manual-uid');
  if (!input || !input.value.trim()) { toast('Vui lòng nhập mã thẻ NFC!', 'error'); return; }
  const currentPlant = _fieldTagPlants[_fieldTagIndex];
  if (!currentPlant) return;
  await executeFieldTagAssign(currentPlant, input.value.trim(), null);
  input.value = '';
}
window.submitFieldTagManual = submitFieldTagManual;

let _isSubmittingAdminFieldTag = false;
async function executeFieldTagAssign(plant, uid, ndefInstance) {
  if (_isSubmittingAdminFieldTag) return;
  _isSubmittingAdminFieldTag = true;
  try {
    const lat = _fieldCurrentGps.lat ?? plant.latitude ?? null;
    const lng = _fieldCurrentGps.lng ?? plant.longitude ?? null;
    const res = await api(`/plants/farms/${_fieldTagFarmId}/tag-nfc-gps`, {
      method: 'POST', body: JSON.stringify({ plant_id: plant.id, nfc_uid: uid, latitude: lat, longitude: lng })
    });
    playAdminSuccessDing();
    toast(`Đã gán thẻ ${uid} và lưu GPS cho Cây #${plant.tree_code || plant.id}!`, 'success');
    if (ndefInstance && res.plant?.public_url) {
      try {
        await ndefInstance.write({ records: [{ recordType: 'url', data: res.plant.public_url }] });
        toast('Đã ghi đường dẫn Public vào chip NFC thành công!', 'success');
      } catch (writeErr) { console.warn('NDEF write skipped/failed:', writeErr); }
    }
    plant.nfc_uid = uid; plant.latitude = lat; plant.longitude = lng;
    plant.public_url = res.plant?.public_url || generatePublicPlantUrl(_fieldTagFarmId, plant.id, uid);
    renderCurrentFieldTree();
    if (_fieldTagFarmId) loadAdminNfcPageData(_fieldTagFarmId);
    if (document.getElementById('field-tag-auto-next')?.checked && _fieldTagIndex < _fieldTagPlants.length - 1) {
      setTimeout(() => { nextFieldTree(); refreshFieldGps(); }, 1000);
    }
  } catch (err) {
    playAdminDuplicateBeep();
    toast('Lỗi gán thẻ: ' + err.message, 'error');
  } finally { _isSubmittingAdminFieldTag = false; }
}

async function openAddPlantsManual() {
  if (!activeFarmId) { toast('Vui lòng chọn trang trại trước!', 'error'); return; }
  await openPlantModal();
  const select = document.getElementById('f-farm-id');
  if (select) select.value = activeFarmId;
}

async function openCsvImportModal() {
  if (window.PBAdminPlantsCsvImport) {
    window.PBAdminPlantsCsvImport.openCsvImportModalDom(typeof activeFarmId !== 'undefined' ? activeFarmId : null, typeof schemasCache !== 'undefined' ? schemasCache : [], esc);
  }
}

function closeCsvImportModal() {
  if (window.PBAdminPlantsCsvImport) window.PBAdminPlantsCsvImport.closeCsvImportModalDom();
}

function parseCsvContent(text) {
  return window.PBAdminPlantsHelpers.parseCsvContent(text);
}

async function submitCsvImport() {
  if (window.PBAdminPlantsCsvImport) {
    await window.PBAdminPlantsCsvImport.submitCsvImportFlow({
      activeFarmId: typeof activeFarmId !== 'undefined' ? activeFarmId : null,
      api,
      onImported: async (fid) => { await initGisPage(); selectFarm(fid); }
    });
  }
}

if (typeof document !== 'undefined' && typeof window !== 'undefined' && !window.__pbAdminPlantsEventsBound) {
  window.__pbAdminPlantsEventsBound = true;
  document.addEventListener('input', (e) => {
    const id = e.target && e.target.id;
    if (id === 'f-latitude' || id === 'f-longitude') syncGpsInputsToLocation();
  });
  document.addEventListener('change', (e) => {
    const id = e.target && e.target.id;
    if (id === 'f-location') syncLocationInputToGps();
    else if (id === 'f-schema-id') renderExtraFields();
    else if (id === 'csv-file-input' && window.PBAdminPlantsCsvImport) {
      window.PBAdminPlantsCsvImport.handleCsvFileChange(e, parseCsvContent, esc);
    }
  });
}

window.openPlantModal = openPlantModal;
window.closePlantModal = closePlantModal;
window.resetPlantForm = resetPlantForm;
window.showPublicURL = showPublicURL;
window.copyURL = copyURL;
window.savePlant = savePlant;
window.deletePlant = deletePlant;
window.renderExtraFields = renderExtraFields;
window.collectExtraFields = collectExtraFields;
window.initPlantFilters = initPlantFilters;
window.updatePlantFarmFilterDropdown = updatePlantFarmFilterDropdown;
window.onPlantUserFilterChange = onPlantUserFilterChange;
window.openAddPlantsManual = openAddPlantsManual;
window.openCsvImportModal = openCsvImportModal;
window.closeCsvImportModal = closeCsvImportModal;
window.parseCsvContent = parseCsvContent;
window.submitCsvImport = submitCsvImport;
window.getAdminAudioContext = getAdminAudioContext;
window.playAdminSuccessDing = playAdminSuccessDing;
window.playAdminDuplicateBeep = playAdminDuplicateBeep;
window.getActiveAdminFarmId = getActiveAdminFarmId;
window.renderAdminNfcPageTable = renderAdminNfcPageTable;
window.loadNfcInventoryData = loadNfcInventoryData;
window.renderNfcInventoryTable = renderNfcInventoryTable;
window.processNfcImportFile = processNfcImportFile;
window.parseNfcCsvContent = parseNfcCsvContent;
window.renderNfcImportPreview = renderNfcImportPreview;
window.renderCurrentFieldTree = renderCurrentFieldTree;
window.executeFieldTagAssign = executeFieldTagAssign;
