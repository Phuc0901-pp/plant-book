import { esc, healthBadge, sanitizeCoordinates, toast, getCropImageSrc } from '../core/utils.js';
import { api } from '../core/api.js';
import { animateValue } from './countup.js';
import { renderIoTDemoData, stopIoTAutoRefresh } from './plants-iot-weather.js';
import { openPlantProfileModal as _erpOpenPlantProfileModal } from './plants-profile-erp.js';

let _plantsCache = [];
let _farmsCache = [];
let _activeFarmId = null;
let _lastFilterFarmId = '';

function _dedupeById(items) {
  if (window.PBPlantsFarm && typeof window.PBPlantsFarm.dedupeById === 'function') {
    return window.PBPlantsFarm.dedupeById(items);
  }
  if (!Array.isArray(items)) return [];
  const seen = new Map();
  items.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const key = item.id != null ? String(item.id) : `idx_${idx}`;
    if (!seen.has(key)) seen.set(key, item);
  });
  return Array.from(seen.values());
}

function _clearBulkSelection() {
  if (window.PBPlantsBulk && typeof window.PBPlantsBulk.clearSelection === 'function') {
    window.PBPlantsBulk.clearSelection();
  } else if (window.LucianBulk178 && typeof window.LucianBulk178.clear === 'function') {
    window.LucianBulk178.clear();
  }
}

export function setPlantsCache(plants) {
  _plantsCache = _dedupeById(plants);
}

export function getPlantsCache() {
  return _plantsCache;
}

export function setFarmsCache(farms) {
  const deduped = _dedupeById(farms);
  _farmsCache = deduped;
  window._allFarmsCache = deduped;
  _populateFarmFilter(deduped);
  renderUserFarmsGrid(deduped);
}

export function getFarmsCache() {
  return _farmsCache;
}

export function getActiveFarm() {
  if (_activeFarmId && _farmsCache && _farmsCache.length) {
    const found = _farmsCache.find(f => f.id == _activeFarmId);
    if (found) return found;
  }
  return _farmsCache && _farmsCache.length > 0 ? _farmsCache[0] : null;
}

function _populateFarmFilter(farms) {
  const sel = document.getElementById('user-plant-filter-farm');
  if (window.PBPlantsFarm) {
    window.PBPlantsFarm.populateFarmFilter(sel, farms, esc);
  } else if (sel) {
    sel.innerHTML = '<option value="">Tất cả trang trại</option>' +
      _dedupeById(farms).map(f => `<option value="${esc(f.id)}">${esc(f.name)}</option>`).join('');
  }
}

export function renderUserFarmsList(farms) {
  return window.PBPlantsCard.renderUserFarmsList(_dedupeById(farms), esc);
}

export function openSelfInitFarmModal() {
  const user = window.currentUser || {};
  const isNormal = user.role !== 'admin' && user.account_tier !== 'pro';
  if (isNormal && _farmsCache && _farmsCache.length >= 1) {
    alert('🔒 Tài khoản Nông hộ NORMAL chỉ được tạo tối đa 1 Trang trại. Bạn có thể bấm nút "Sửa" để thay đổi thông tin trang trại và số lượng cây của mình!');
    return;
  }
  const modal = document.getElementById('self-init-farm-modal');
  if (!modal) return;
  modal.style.display = 'flex';
  const nameInput = document.getElementById('self-farm-name');
  if (nameInput && !nameInput.value) {
    nameInput.value = user.full_name || user.name ? `Trang trại ${user.full_name || user.name}` : 'Trang trại Nông hộ';
  }
  const areaInput = document.getElementById('self-farm-area');
  if (areaInput && !areaInput.value && user.farm_area) areaInput.value = user.farm_area;
  getDeviceGPSPosition();
}

export function closeSelfInitFarmModal() {
  const modal = document.getElementById('self-init-farm-modal');
  if (modal) modal.style.display = 'none';
}

export function getDeviceGPSPosition() {
  window.PBPlantsFarm.readDeviceGps('self-farm-lat', 'self-farm-lng', window.toast);
}

export async function submitSelfInitFarm() {
  const name = document.getElementById('self-farm-name')?.value?.trim();
  const lat = document.getElementById('self-farm-lat')?.value;
  const lng = document.getElementById('self-farm-lng')?.value;
  const area = document.getElementById('self-farm-area')?.value;
  const totalPlants = document.getElementById('self-farm-total-plants')?.value;
  const desc = document.getElementById('self-farm-desc')?.value;
  if (!name) {
    if (window.toast) window.toast('Vui lòng nhập Tên Trang trại.', 'warning');
    return;
  }
  try {
    const btn = document.getElementById('btn-submit-self-farm');
    if (btn) btn.disabled = true;
    const data = await api('/farms/self-init', {
      method: 'POST',
      body: JSON.stringify({ name, description: desc, latitude: lat, longitude: lng, area, total_plants: totalPlants })
    });
    alert(data.message || 'Khởi tạo trang trại bằng GPS thành công!');
    closeSelfInitFarmModal();
    if (window.loadUserDashboard) await window.loadUserDashboard();
    else window.location.reload();
    if (window.userMap && lat && lng) {
      try { window.userMap.flyTo({ center: [parseFloat(lng), parseFloat(lat)], zoom: 16, essential: true }); } catch (_) {}
    }
  } catch (err) {
    alert('Lỗi khi tạo trang trại: ' + err.message);
  } finally {
    const btn = document.getElementById('btn-submit-self-farm');
    if (btn) btn.disabled = false;
  }
}

export function sortPlantsByHealthThenId(plants) {
  return window.PBPlantsFilter.sortPlantsByHealthThenId(plants);
}

export function renderUserPlantsSummaryTable(plants) {
  const tbody = document.getElementById('user-plants-summary-table');
  if (!tbody) return;
  if (window.PBPlantsTable) window.PBPlantsTable.ensureTableChrome(tbody);
  if (!plants.length) {
    tbody.innerHTML = '<tr><td colspan="7" class="empty-state"><i data-lucide="sprout" class="lucide-sm"></i><p>Không có cây trồng nào được giao</p></td></tr>';
    if (window.lucide && typeof window.lucide.createIcons === 'function') window.lucide.createIcons();
    return;
  }
  const sorted = sortPlantsByHealthThenId(plants);
  tbody.innerHTML = sorted.slice(0, 3).map(p => _plantRow(p, { selectable: false })).join('');
  if (window.PBPlantsTable) window.PBPlantsTable.bindCopyControls(tbody);
  if (window.lucide && typeof window.lucide.createIcons === 'function') window.lucide.createIcons();
}

export const USER_PLANTS_PAGE_SIZE = 10;
let _userPlantsCurrentPage = 1;
let _currentFilteredUserPlants = [];

export function renderUserPlantsTable(plants, page = 1) {
  _currentFilteredUserPlants = _dedupeById(plants);
  _userPlantsCurrentPage = page || 1;
  renderUserPlantsTablePage();
}

export function goToUserPlantsPage(page) {
  const totalPages = Math.ceil(_currentFilteredUserPlants.length / USER_PLANTS_PAGE_SIZE) || 1;
  let targetPage = parseInt(page, 10) || 1;
  if (targetPage < 1) targetPage = 1;
  if (targetPage > totalPages) targetPage = totalPages;
  _userPlantsCurrentPage = targetPage;
  renderUserPlantsTablePage();
}
window.goToUserPlantsPage = goToUserPlantsPage;

export function renderUserPlantsTablePage() {
  const tbody = document.getElementById('user-plants-table');
  const pagInfo = document.getElementById('user-plants-pagination-info');
  const pagBtns = document.getElementById('user-plants-pagination-btns');
  const paginationContainer = document.getElementById('user-plants-pagination');
  if (!tbody) return;

  if (window.PBPlantsTable) {
    window.PBPlantsTable.ensureTableChrome(tbody, (checked) => {
      const pageIds = Array.from(tbody.querySelectorAll('.pb-plant-bulk-cb')).map(cb => cb.getAttribute('data-plant-id'));
      if (window.PBPlantsBulk) window.PBPlantsBulk.selectPage(pageIds, checked, _plantsCache, _activeFarmId);
    });
  }
  if (window.PBPlantsBulk) {
    window.PBPlantsBulk.bindTableCheckboxes(tbody, () => ({ plantsCache: _plantsCache, activeFarmId: _activeFarmId }));
  }

  const total = _currentFilteredUserPlants.length;
  if (!total) {
    tbody.innerHTML = '<tr><td colspan="7" class="empty-state"><i data-lucide="sprout" class="lucide-sm"></i><p>Không tìm thấy cây trồng phù hợp</p></td></tr>';
    if (pagInfo) pagInfo.textContent = 'Không có cây trồng nào';
    if (pagBtns) pagBtns.innerHTML = '';
    if (paginationContainer) paginationContainer.style.display = 'none';
    if (window.PBPlantsBulk) window.PBPlantsBulk.syncMasterCheckbox([]);
    if (window.lucide && typeof window.lucide.createIcons === 'function') window.lucide.createIcons();
    return;
  }

  if (paginationContainer) paginationContainer.style.display = 'flex';
  const sorted = sortPlantsByHealthThenId(_currentFilteredUserPlants);
  const totalPages = Math.ceil(total / USER_PLANTS_PAGE_SIZE) || 1;
  if (_userPlantsCurrentPage > totalPages) _userPlantsCurrentPage = totalPages;
  if (_userPlantsCurrentPage < 1) _userPlantsCurrentPage = 1;

  const startIndex = (_userPlantsCurrentPage - 1) * USER_PLANTS_PAGE_SIZE;
  const endIndex = Math.min(startIndex + USER_PLANTS_PAGE_SIZE, total);
  const pageItems = sorted.slice(startIndex, endIndex);

  tbody.innerHTML = pageItems.map(p => _plantRow(p, { selectable: true })).join('');
  if (window.PBPlantsBulk) window.PBPlantsBulk.syncDock(_plantsCache, _activeFarmId);
  if (window.PBPlantsTable) {
    window.PBPlantsTable.bindCopyControls(tbody);
    window.PBPlantsTable.renderPagination(pagBtns, _userPlantsCurrentPage, totalPages, goToUserPlantsPage);
  }
  if (pagInfo) {
    pagInfo.classList.add('tabular-nums');
    pagInfo.innerHTML = `Hiển thị <strong>${startIndex + 1} - ${endIndex}</strong> trên tổng số <strong>${total}</strong> cây (${totalPages} trang)`;
  }
  if (window.lucide && typeof window.lucide.createIcons === 'function') window.lucide.createIcons();
}

function _resolvePlantUrls(p) {
  if (window.PBPlantsTable && typeof window.PBPlantsTable.resolvePlantUrls === 'function') {
    return window.PBPlantsTable.resolvePlantUrls(p, _activeFarmId);
  }
  const farmIdVal = p.farm_id || (_activeFarmId || 0);
  const originBase = (typeof window !== 'undefined' && window.location && window.location.origin) ? window.location.origin : '';
  const urlRe = new RegExp('^(https?:\\x2f\\x2f|\\x2f)', 'i');
  const rawPubUrl = p.public_url || (farmIdVal && p.id ? `${originBase}/${farmIdVal}/${p.id}${p.nfc_uid ? '/' + encodeURIComponent(p.nfc_uid) : ''}` : '');
  const pubUrl = urlRe.test(String(rawPubUrl || '')) ? String(rawPubUrl) : '';
  const gs1Path = p.gs1_path && String(p.gs1_path).startsWith('/01/') ? String(p.gs1_path) : '';
  const gs1Url = p.digital_link_url || (gs1Path ? `${originBase}${gs1Path}` : '');
  const shortUrlText = farmIdVal && p.id ? `/${farmIdVal}/${p.id}${p.nfc_uid ? '/...' : ''}` : 'Chưa có';
  return { pubUrl, gs1Path, gs1Url, copyUrl: gs1Url || pubUrl, shortUrlText };
}

function _plantRow(p, opts = {}) {
  return window.PBPlantsRow.renderPlantRow(p, {
    selectable: opts.selectable,
    activeFarmId: _activeFarmId,
    urls: _resolvePlantUrls(p),
    esc,
    healthBadge,
    getCropImageSrc,
    careActionAttr: 'data-action="open-plant-care"',
    linkRel: 'rel="noopener noreferrer"'
  });
}

let _activeRangeFilter = 'all';
let _gpsNearbyPlants = null;

if (typeof document !== 'undefined' && typeof window !== 'undefined' && !window.__plantRowActionsBound) {
  window.__plantRowActionsBound = true;
  document.addEventListener('click', (ev) => {
    const btn = ev.target && ev.target.closest ? ev.target.closest('[data-action]') : null;
    if (!btn) return;
    const action = btn.getAttribute('data-action');
    if (action === 'copy-plant-url') {
      const url = btn.getAttribute('data-copy-text') || btn.getAttribute('data-url') || '';
      if (url && !btn.hasAttribute('data-copy-text')) {
        if (window.LucianCopy008 && typeof window.LucianCopy008.copy === 'function') window.LucianCopy008.copy(url, btn);
        else if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url);
      }
      if (window.toast) window.toast('📋 Đã copy Public URL!', 'success');
    } else if (action === 'open-plant-profile') {
      const id = Number(btn.getAttribute('data-plant-id'));
      if (id && typeof window.openPlantProfileModal === 'function') window.openPlantProfileModal(id);
    } else if (action === 'open-plant-care') {
      const id = Number(btn.getAttribute('data-plant-id'));
      const code = btn.getAttribute('data-tree-code') || '';
      const ptype = btn.getAttribute('data-plant-type') || '';
      if (id && typeof window.openCareModal === 'function') window.openCareModal(id, code, ptype);
    } else if (action === 'open-plant-nfc') {
      const id = Number(btn.getAttribute('data-plant-id'));
      const code = btn.getAttribute('data-tree-code') || '';
      const slug = btn.getAttribute('data-slug') || '';
      const uid = btn.getAttribute('data-nfc-uid') || null;
      if (id && typeof window.openNfcModal === 'function') window.openNfcModal(id, code, slug, uid);
    }
  });
}

export function setPlantRangeFilter(range, btn) {
  _activeRangeFilter = range || 'all';
  _gpsNearbyPlants = null;
  window.PBPlantsNfcOps.syncRangePillsUi(range, btn);
  filterUserPlants();
}
window.setPlantRangeFilter = setPlantRangeFilter;

export async function locateNearbyPlantsFromGPS() {
  if (!navigator.geolocation) {
    if (window.toast) window.toast('Trình duyệt không hỗ trợ định vị GPS.', 'error');
    return;
  }
  const btn = document.getElementById('btn-gps-nearby-radar');
  const originalHtml = window.PBPlantsNfcOps.applyNearbyButtonState(btn, true);
  navigator.geolocation.getCurrentPosition(
    async (position) => {
      const lat = position.coords.latitude, lng = position.coords.longitude;
      const farmId = document.getElementById('user-plant-filter-farm')?.value || (_activeFarmId || '');
      try {
        const nearbyPlants = await api(`/plants/nearby-gps?lat=${lat}&lng=${lng}&radius=2000${farmId ? `&farm_id=${farmId}` : ''}`);
        if (!nearbyPlants || !nearbyPlants.length) {
          if (window.toast) window.toast(`Không tìm thấy cây nào quanh tọa độ (${lat.toFixed(4)}, ${lng.toFixed(4)}).`, 'warning');
          _gpsNearbyPlants = null;
        } else {
          _gpsNearbyPlants = nearbyPlants;
          if (window.toast) window.toast(`🛰️ Đã tìm thấy ${nearbyPlants.length} cây gần vị trí bạn nhất!`, 'success');
        }
        filterUserPlants();
      } catch (err) {
        if (window.toast) window.toast('Lỗi truy vấn GPS: ' + err.message, 'error');
      } finally {
        window.PBPlantsNfcOps.applyNearbyButtonState(btn, false, originalHtml);
      }
    },
    (err) => {
      window.PBPlantsNfcOps.applyNearbyButtonState(btn, false, originalHtml);
      const msg = err.code === 1 ? 'Vui lòng cấp quyền truy cập Vị trí (GPS) trên trình duyệt.' : 'Không thể lấy tọa độ GPS.';
      if (window.toast) window.toast(msg, 'warning');
    },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
  );
}
window.locateNearbyPlantsFromGPS = locateNearbyPlantsFromGPS;

export function filterUserPlants() {
  const query = (document.getElementById('user-plant-search')?.value || '').trim().toLowerCase();
  const farmId = document.getElementById('user-plant-filter-farm')?.value || '';
  if (String(farmId) !== String(_lastFilterFarmId)) {
    _lastFilterFarmId = String(farmId);
    _clearBulkSelection();
  }
  const filtered = window.PBPlantsFilter.filterPlantsList(
    _gpsNearbyPlants ? _gpsNearbyPlants : _plantsCache,
    { farmId, rangeFilter: _activeRangeFilter, query, useGpsNearby: Boolean(_gpsNearbyPlants) }
  );
  const countFullEl = document.getElementById('user-plant-count-full');
  if (countFullEl) countFullEl.textContent = filtered.length;
  renderUserPlantsTable(filtered, 1);
  if (typeof window.updateUserMapMarkers === 'function') window.updateUserMapMarkers(filtered, false);
}

export function togglePlantMenu(elOrId, event) { window.PBPlantsRow.togglePlantMenuDom(elOrId, event); }

export function closePlantMenu(elOrId) { window.PBPlantsRow.closePlantMenuDom(elOrId); }

document.addEventListener('click', e => {
  if (!e.target.closest('.plant-action-menu')) {
    document.querySelectorAll('.plant-action-dropdown.open').forEach(d => d.classList.remove('open'));
  }
});

export function openFarmDetailView(farmId, updateHash = true) {
  _activeFarmId = farmId;
  _lastFilterFarmId = String(farmId || '');
  _clearBulkSelection();
  const masterView = document.getElementById('farm-master-view');
  const detailView = document.getElementById('farm-detail-view');
  if (masterView) masterView.style.display = 'none';
  if (detailView) detailView.style.display = 'block';
  if (updateHash && !window.UserRouter && typeof window.encodeId === 'function' && typeof window.getUserHash === 'function') {
    window.location.hash = `#/u/${window.getUserHash()}/farms/${window.encodeId('farm', farmId)}`;
  }
  switchFarmSubtab('map');
  renderIoTDemoData(farmId);
  const farm = (_farmsCache || []).find(f => String(f.id) === String(farmId));
  if (farm) {
    if (window.PBPlantsFarm) window.PBPlantsFarm.syncFarmDetailBadges(farm, animateValue);
    fetchFarmerNfcStats(farm.id);
    const filterSel = document.getElementById('user-plant-filter-farm');
    if (filterSel) { filterSel.value = farm.id; filterUserPlants(); }
    const zoomToFarm = () => {
      const targetMap = (typeof userMap !== 'undefined' ? userMap : null) || window.userMap;
      window.PBPlantsRow.fitFarmBoundsOnMap(targetMap, farm, _plantsCache, sanitizeCoordinates);
    };
    zoomToFarm();
    setTimeout(zoomToFarm, 80);
  }
}
window.openFarmDetailView = openFarmDetailView;

export function closeFarmDetailView(updateHash = true) {
  stopIoTAutoRefresh();
  _clearBulkSelection();
  const masterView = document.getElementById('farm-master-view');
  const detailView = document.getElementById('farm-detail-view');
  if (detailView) detailView.style.display = 'none';
  if (masterView) masterView.style.display = 'block';
  if (updateHash && !window.UserRouter && typeof window.getUserHash === 'function') {
    window.location.hash = `#/u/${window.getUserHash()}/farms`;
  }
}
window.closeFarmDetailView = closeFarmDetailView;

export function renderUserFarmsGrid(farms) {
  return window.PBPlantsCard.renderUserFarmsGrid(_dedupeById(farms), esc);
}

export function selectUserFarm(farmId) {
  if (String(_activeFarmId || '') !== String(farmId || '')) _clearBulkSelection();
  _activeFarmId = farmId;
  if (_farmsCache && _farmsCache.length) {
    renderUserFarmsGrid(_farmsCache);
    const farm = _farmsCache.find(f => String(f.id) === String(farmId));
    if (farm && window.userMap && farm.polygon_coordinates) {
      const validCoords = sanitizeCoordinates(farm.polygon_coordinates);
      if (validCoords && validCoords.length > 0) {
        const bounds = new mapboxgl.LngLatBounds();
        validCoords.forEach(pt => bounds.extend(pt));
        window.userMap.fitBounds(bounds, { padding: 60, maxZoom: 19.5, duration: 800 });
      }
    }
  }
}

export function openEditFarmModal(farmId = null) {
  const targetId = farmId || _activeFarmId;
  const farm = (_farmsCache || []).find(f => String(f.id) === String(targetId));
  if (!farm) { alert('Không tìm thấy trang trại để chỉnh sửa.'); return; }
  const modal = document.getElementById('edit-farm-modal');
  if (!modal) return;
  window.PBPlantsFarm.populateEditFarmForm(farm, sanitizeCoordinates);
  modal.style.display = 'flex';
}

export function closeEditFarmModal() {
  const modal = document.getElementById('edit-farm-modal');
  if (modal) modal.style.display = 'none';
}

export function getEditDeviceGPSPosition() {
  window.PBPlantsFarm.readDeviceGps('edit-farm-lat', 'edit-farm-lng', window.toast);
}

export async function submitEditFarm() {
  const form = window.PBPlantsFarm.collectEditFarmPayload();
  if (!form.name) {
    if (window.toast) window.toast('Vui lòng nhập Tên Trang trại.', 'warning');
    return;
  }
  try {
    const btn = document.getElementById('btn-submit-edit-farm');
    if (btn) btn.disabled = true;
    const data = await api(`/farms/${form.farmId}`, {
      method: 'PUT',
      body: JSON.stringify({
        name: form.name, description: form.description, area: form.area,
        total_plants: form.total_plants, latitude: form.latitude, longitude: form.longitude,
        vietgap_cert_number: form.vietgap_cert_number, vietgap_cert_org: form.vietgap_cert_org, puc_code: form.puc_code
      })
    });
    if (window.toast) window.toast(data.message || 'Cập nhật trang trại thành công!', 'success');
    closeEditFarmModal();
    if (window.loadUserDashboard) await window.loadUserDashboard();
    else window.location.reload();
  } catch (err) {
    if (window.toast) window.toast('Lỗi khi cập nhật trang trại: ' + err.message, 'error');
  } finally {
    const btn = document.getElementById('btn-submit-edit-farm');
    if (btn) btn.disabled = false;
  }
}

export async function deleteUserFarm(farmId, farmName) {
  if (!confirm(`Bạn có chắc chắn muốn xóa đệm (ẩn) Trang trại "${farmName}" khỏi danh sách?`)) return;
  try {
    const res = await api(`/farms/${farmId}`, { method: 'DELETE' });
    if (res && (res.success || res.message)) {
      if (window.toast) window.toast('🗑️ Đã xóa đệm (ẩn) trang trại thành công!', 'success');
      if (typeof window.loadUserDashboard === 'function') window.loadUserDashboard();
    }
  } catch (err) {
    if (window.toast) window.toast(err.message || 'Lỗi khi xóa trang trại.', 'error');
  }
}
window.deleteUserFarm = deleteUserFarm;

export function switchFarmSubtab(tab) {
  if (window.PBPlantsFarm) window.PBPlantsFarm.applyFarmSubtabUi(tab);
  if (tab === 'map') {
    setTimeout(() => {
      if (window.userMap) { try { window.userMap.resize(); } catch (_) {} }
      if (typeof window.updateUserMapMarkers === 'function') {
        const farmPlants = _activeFarmId ? (_plantsCache || []).filter(p => String(p.farm_id) === String(_activeFarmId)) : _plantsCache;
        window.updateUserMapMarkers(farmPlants, false);
      }
    }, 100);
  } else {
    renderIoTDemoData(_activeFarmId);
    setTimeout(() => { if (window.lucide) { try { lucide.createIcons(); } catch (_) {} } }, 50);
  }
}
window.switchFarmSubtab = switchFarmSubtab;

export function getActiveFarmId() { return _activeFarmId; }
export { selectSoilDepth, refreshIoTDemoData, fetchLiveOpenMeteoForecast, renderUser24HourHourlySection, selectUserHourlyForecastDay, renderIoTDemoData, stopIoTAutoRefresh } from './plants-iot-weather.js';

export function playUserSuccessDing() { return window.PBPlantsProfile.playUserSuccessDing(); }
window.playUserSuccessDing = playUserSuccessDing;

export function playUserDuplicateBeep() { return window.PBPlantsProfile.playUserDuplicateBeep(); }
window.playUserDuplicateBeep = playUserDuplicateBeep;

let _userInvFarmId = null;
let _userNfcInventoryCache = [];

function getActiveUserFarmId() {
  if (_activeFarmId) return _activeFarmId;
  if (_farmsCache && _farmsCache.length > 0) return _farmsCache[0].id;
  const sel = document.getElementById('user-plant-filter-farm');
  return sel && sel.value ? parseInt(sel.value, 10) : null;
}

export async function fetchFarmerNfcStats(farmId) {
  if (!farmId) return;
  try {
    const res = await api(`/plants/farms/${farmId}/nfc-inventory`);
    const totalEl = document.getElementById('farmer-nfc-total');
    const assignedEl = document.getElementById('farmer-nfc-assigned');
    const unassignedEl = document.getElementById('farmer-nfc-unassigned');
    if (totalEl) animateValue(totalEl, 0, res.stats?.total || 0, 600);
    if (assignedEl) animateValue(assignedEl, 0, res.stats?.assigned || 0, 600);
    if (unassignedEl) animateValue(unassignedEl, 0, res.stats?.unassigned || 0, 600);
  } catch (err) {
    console.warn('[NFC] Error fetching farmer NFC stats:', err.message);
  }
}
window.fetchFarmerNfcStats = fetchFarmerNfcStats;

export async function openFarmerNfcListModal(farmId = null) {
  const targetFarmId = farmId || getActiveUserFarmId();
  if (!targetFarmId) { alert('Vui lòng chọn một Trang trại để xem danh sách thẻ NFC!'); return; }
  _userInvFarmId = targetFarmId;
  const farmObj = (_farmsCache || []).find(f => f.id == targetFarmId);
  const farmNameEl = document.getElementById('nfc-inv-farm-name');
  if (farmNameEl) farmNameEl.textContent = farmObj ? farmObj.name : `Trang trại #${targetFarmId}`;
  const modal = document.getElementById('nfc-inventory-modal');
  if (modal) modal.style.display = 'flex';
  await loadUserNfcInventoryData(targetFarmId);
}
window.openFarmerNfcListModal = openFarmerNfcListModal;
window.openNfcInventoryModal = openFarmerNfcListModal;

export function closeNfcInventoryModal() {
  const modal = document.getElementById('nfc-inventory-modal');
  if (modal) modal.style.display = 'none';
}
window.closeNfcInventoryModal = closeNfcInventoryModal;

export async function loadUserNfcInventoryData(farmId) {
  try {
    const res = await api(`/plants/farms/${farmId}/nfc-inventory`);
    _userNfcInventoryCache = res.tags || res.items || [];
    window.PBPlantsNfcOps.syncNfcInventoryStatsDom(res, _userNfcInventoryCache);
    const tbody = document.getElementById('nfc-inventory-table-body');
    if (tbody) {
      if (window.PBPlantsTable) window.PBPlantsTable.ensureTableChrome(tbody);
      tbody.innerHTML = window.PBPlantsProfile.buildNfcInventoryRowsHtml(_userNfcInventoryCache, esc);
    }
  } catch (err) {
    if (window.toast) window.toast('Lỗi tải danh sách thẻ: ' + err.message, 'error');
  }
}
window.loadUserNfcInventoryData = loadUserNfcInventoryData;

export async function exportFarmerNfcCsv() {
  try {
    const farmId = _userInvFarmId || getActiveUserFarmId();
    if (!farmId) { if (window.toast) window.toast('Chưa xác định trang trại!', 'error'); return; }
    let tags = _userNfcInventoryCache;
    if (!tags || !tags.length) {
      const res = await api(`/plants/farms/${farmId}/nfc-inventory`);
      tags = res.tags || res.items || [];
    }
    if (!tags || !tags.length) { if (window.toast) window.toast('Trang trại hiện chưa có thẻ NFC nào để xuất!', 'error'); return; }
    const farmObj = (_farmsCache || []).find(f => f.id == farmId);
    window.PBPlantsFieldNfc.exportNfcInventoryCsv(tags, farmObj ? farmObj.name : `TrangTrai_${farmId}`);
    if (window.toast) window.toast(`📥 Đã xuất danh sách ${tags.length} thẻ NFC thành công!`, 'success');
  } catch (err) {
    console.error('Error exporting farmer NFC CSV:', err);
    if (window.toast) window.toast('Lỗi xuất file: ' + err.message, 'error');
  }
}
window.exportFarmerNfcCsv = exportFarmerNfcCsv;

let _userFieldTagFarmId = null;
let _userFieldTagPlants = [];
let _userFieldTagIndex = 0;
let _userFieldCurrentGps = { lat: null, lng: null, accuracy: null };

export async function openFieldTaggingModal(farmId = null) {
  const targetFarmId = farmId || getActiveUserFarmId();
  if (!targetFarmId) { alert('Vui lòng chọn hoặc tạo Trang trại trước khi đi vườn gán thẻ!'); return; }
  _userFieldTagFarmId = targetFarmId;
  const farmObj = (_farmsCache || []).find(f => f.id == targetFarmId);
  const farmNameEl = document.getElementById('field-tag-farm-name');
  if (farmNameEl) farmNameEl.textContent = farmObj ? farmObj.name : `Trang trại #${targetFarmId}`;
  const farmPlants = (_plantsCache || []).filter(p => String(p.farm_id) === String(targetFarmId));
  _userFieldTagPlants = [...farmPlants].sort((a, b) => (parseInt(a.tree_code || a.id, 10) || a.id) - (parseInt(b.tree_code || b.id, 10) || b.id));
  _userFieldTagIndex = 0;
  const modal = document.getElementById('field-tagging-modal');
  if (modal) modal.style.display = 'flex';
  renderUserCurrentFieldTree();
  refreshFieldGps();
}
window.openFieldTaggingModal = openFieldTaggingModal;

export function closeFieldTaggingModal() {
  const modal = document.getElementById('field-tagging-modal');
  if (modal) modal.style.display = 'none';
  if (typeof filterUserPlants === 'function') filterUserPlants();
}
window.closeFieldTaggingModal = closeFieldTaggingModal;

function renderUserCurrentFieldTree() {
  window.PBPlantsFieldNfc.renderFieldTreeDom(_userFieldTagPlants, _userFieldTagIndex, _userFieldTagFarmId, esc);
}

export function prevFieldTree() {
  if (_userFieldTagIndex > 0) { _userFieldTagIndex--; renderUserCurrentFieldTree(); }
}
window.prevFieldTree = prevFieldTree;

export function nextFieldTree() {
  if (_userFieldTagIndex < _userFieldTagPlants.length - 1) { _userFieldTagIndex++; renderUserCurrentFieldTree(); }
}
window.nextFieldTree = nextFieldTree;

export function jumpToFieldTreeByCode() {
  const jumpInput = document.getElementById('field-tag-jump-code');
  if (!jumpInput || !_userFieldTagPlants || !_userFieldTagPlants.length) return;
  const targetCode = parseInt(jumpInput.value.trim(), 10);
  if (isNaN(targetCode)) return;
  const idx = _userFieldTagPlants.findIndex(p => parseInt(p.tree_code || p.id, 10) === targetCode || p.id === targetCode);
  if (idx !== -1) {
    _userFieldTagIndex = idx;
    renderUserCurrentFieldTree();
    refreshFieldGps();
    jumpInput.value = '';
  } else {
    if (window.toast) toast(`Không tìm thấy cây số #${targetCode} trong trang trại này!`, 'warning');
    else alert(`Không tìm thấy cây số #${targetCode} trong trang trại này!`);
  }
}
window.jumpToFieldTreeByCode = jumpToFieldTreeByCode;

export function refreshFieldGps() {
  window.PBPlantsNfcOps.requestFieldGps((gps) => { _userFieldCurrentGps = gps; });
}
window.refreshFieldGps = refreshFieldGps;

export async function startFieldNfcTouch() {
  if (!_userFieldTagPlants || !_userFieldTagPlants.length) {
    if (window.toast) window.toast('Chưa có cây trồng nào để gán thẻ!', 'error');
    return;
  }
  const currentPlant = _userFieldTagPlants[_userFieldTagIndex];
  if (!currentPlant) return;
  if (!('NDEFReader' in window)) {
    alert('Trình duyệt này không hỗ trợ Web NFC trực tiếp.\n\n Vui lòng nhập mã UID thủ công vào ô bên dưới!');
    document.getElementById('field-tag-manual-uid')?.focus();
    return;
  }
  try {
    const ndef = new NDEFReader();
    await ndef.scan();
    if (window.toast) window.toast('📡 Hãy chạm thẻ vào mặt sau điện thoại ngay...');
    ndef.addEventListener('reading', async ({ serialNumber }) => {
      if (!serialNumber) return;
      await executeUserFieldTagAssign(currentPlant, serialNumber.trim().toUpperCase(), ndef);
    }, { once: true });
  } catch (err) {
    alert('Lỗi kích hoạt NFC: ' + err.message);
  }
}
window.startFieldNfcTouch = startFieldNfcTouch;

export async function submitFieldTagManual() {
  const input = document.getElementById('field-tag-manual-uid');
  if (!input) return;
  const uid = input.value.trim();
  if (!uid) { if (window.toast) window.toast('Vui lòng nhập mã thẻ NFC!', 'error'); return; }
  const currentPlant = _userFieldTagPlants[_userFieldTagIndex];
  if (!currentPlant) return;
  await executeUserFieldTagAssign(currentPlant, uid, null);
  input.value = '';
}
window.submitFieldTagManual = submitFieldTagManual;

let _isSubmittingUserFieldTag = false;
async function executeUserFieldTagAssign(plant, uid, ndefInstance) {
  if (_isSubmittingUserFieldTag) return;
  _isSubmittingUserFieldTag = true;
  try {
    const lat = _userFieldCurrentGps.lat ?? plant.latitude ?? null;
    const lng = _userFieldCurrentGps.lng ?? plant.longitude ?? null;
    const res = await api(`/plants/farms/${_userFieldTagFarmId}/tag-nfc-gps`, {
      method: 'POST',
      body: JSON.stringify({ plant_id: plant.id, nfc_uid: uid, latitude: lat, longitude: lng })
    });
    playUserSuccessDing();
    if (window.toast) window.toast(`🎉 Đã gán thẻ ${uid} và lưu GPS cho Cây #${plant.tree_code || plant.id}!`, 'success');
    if (ndefInstance && res.plant?.public_url) {
      try {
        await ndefInstance.write({ records: [{ recordType: 'url', data: res.plant.public_url }] });
        if (window.toast) window.toast('📝 Đã ghi đường dẫn Public vào chip NFC thành công!', 'success');
      } catch (writeErr) {
        console.warn('NDEF write skipped/failed:', writeErr);
      }
    }
    plant.nfc_uid = uid;
    plant.latitude = lat;
    plant.longitude = lng;
    const originBase = (typeof window !== 'undefined' && window.location && window.location.origin) ? window.location.origin : '';
    plant.public_url = res.plant?.public_url || `${originBase}/${_userFieldTagFarmId}/${plant.id}/${encodeURIComponent(uid)}`;
    renderUserCurrentFieldTree();
    filterUserPlants();
    if (document.getElementById('field-tag-auto-next')?.checked && _userFieldTagIndex < _userFieldTagPlants.length - 1) {
      setTimeout(() => { nextFieldTree(); refreshFieldGps(); }, 1000);
    }
  } catch (err) {
    playUserDuplicateBeep();
    if (window.toast) window.toast('Lỗi gán thẻ: ' + err.message, 'error');
  } finally {
    _isSubmittingUserFieldTag = false;
  }
}

let _reorderGpsPreviewData = null;

export function openReorderGpsModal(farmId) {
  const modal = document.getElementById('reorder-gps-modal');
  if (!modal) return;
  if (!window.PBPlantsNfcOps.populateReorderModalFarms(_farmsCache, getActiveFarm(), farmId, esc)) return;
  modal.classList.add('open');
  modal.style.display = 'flex';
  document.body.style.overflow = 'hidden';
  previewReorderGps();
}
window.openReorderGpsModal = openReorderGpsModal;

export function closeReorderGpsModal() {
  const modal = document.getElementById('reorder-gps-modal');
  if (modal) { modal.classList.remove('open'); modal.style.display = 'none'; }
  document.body.style.overflow = '';
}
window.closeReorderGpsModal = closeReorderGpsModal;

export async function previewReorderGps() {
  const params = window.PBPlantsNfcOps.readReorderParams();
  if (!params.farmId) return;
  const tbody = document.getElementById('reorder-gps-preview-tbody');
  const countEl = document.getElementById('reorder-gps-preview-count');
  if (tbody) tbody.innerHTML = '<tr><td colspan="4" style="text-align:center; padding:18px; color:#64748b;"><i data-lucide="loader-2" class="lucide-spin lucide-sm"></i> Đang tính toán không gian và hướng tọa độ...</td></tr>';
  try {
    const res = await api(`/plants/farms/${params.farmId}/reorder-by-gps`, {
      method: 'POST',
      body: JSON.stringify({ order_mode: params.order_mode, prefix: params.prefix, start_number: params.start_number, pad_digits: params.pad_digits, dry_run: true })
    });
    _reorderGpsPreviewData = res;
    if (countEl) countEl.textContent = `${res.reordered_count} / ${res.total_plants} cây`;
    if (tbody) {
      tbody.innerHTML = (!res.reordered_list || !res.reordered_list.length)
        ? '<tr><td colspan="4" style="text-align:center; padding:18px; color:#ef4444;">Không tìm thấy cây có tọa độ GPS để sắp xếp.</td></tr>'
        : window.PBPlantsFieldNfc.renderReorderPreviewRows(res.reordered_list, esc);
    }
  } catch (err) {
    if (tbody) tbody.innerHTML = `<tr><td colspan="4" style="text-align:center; padding:18px; color:#dc2626;">Lỗi tải xem trước: ${esc(err.message)}</td></tr>`;
  }
}
window.previewReorderGps = previewReorderGps;

export async function executeReorderGps() {
  const params = window.PBPlantsNfcOps.readReorderParams();
  if (!params.farmId) return;
  const count = _reorderGpsPreviewData ? _reorderGpsPreviewData.reordered_count : 'tất cả';
  if (!confirm(`Bạn có chắc chắn muốn đánh lại toàn bộ mã số cho ${count} cây theo tọa độ GPS?\n\n Lưu ý: Mã cây (tree_code) và đường dẫn công khai sẽ được cập nhật thẳng hàng theo thứ tự vị trí mới.`)) return;
  const btn = document.getElementById('btn-execute-reorder-gps');
  if (btn) { btn.innerHTML = '<i data-lucide="loader-2" class="lucide-spin lucide-sm"></i> Đang sắp xếp & cập nhật CSDL...'; btn.disabled = true; }
  try {
    const res = await api(`/plants/farms/${params.farmId}/reorder-by-gps`, {
      method: 'POST',
      body: JSON.stringify({ order_mode: params.order_mode, prefix: params.prefix, start_number: params.start_number, pad_digits: params.pad_digits, dry_run: false })
    });
    if (window.toast) window.toast(res.message || 'Đã sắp xếp lại mã số cây thành công!', 'success');
    closeReorderGpsModal();
    if (window.loadUserDashboard) await window.loadUserDashboard();
  } catch (err) {
    if (window.toast) window.toast('Lỗi sắp xếp mã cây: ' + err.message, 'error');
  } finally {
    if (btn) { btn.innerHTML = '<i data-lucide="sparkles" class="lucide-sm"></i> Áp dụng &amp; Đánh số lại ngay'; btn.disabled = false; }
  }
}
window.executeReorderGps = executeReorderGps;

let _userPlantCreateMode = 'single';
let _userPlantMatrix = [];
let _singlePlantPhotoFile = null;

export function onSinglePlantPhotoSelected(input) {
  window.PBPlantsMatrixOps.onSinglePhoto(input, (f) => { _singlePlantPhotoFile = f; });
}
window.onSinglePlantPhotoSelected = onSinglePlantPhotoSelected;

export function removeSinglePlantPhoto() {
  window.PBPlantsMatrixOps.removeSinglePhoto((f) => { _singlePlantPhotoFile = f; });
}
window.removeSinglePlantPhoto = removeSinglePlantPhoto;

export function onMatrixRowPhotoSelected(idx, input) {
  if (!_userPlantMatrix[idx] || !input || !input.files || !input.files[0]) return;
  const file = input.files[0];
  const stage = document.getElementById('user-matrix-bulk-growth-stage')?.value || 'Xuống giống / Cây con';
  window.PBPlantsNfcOps.readPhotoFile(file, (dataUrl) => {
    _userPlantMatrix[idx].photo_file = file;
    _userPlantMatrix[idx].photo_preview = dataUrl;
    _userPlantMatrix[idx].growth_stage = stage;
    renderUserPlantMatrix();
  });
}
window.onMatrixRowPhotoSelected = onMatrixRowPhotoSelected;

export function removeMatrixRowPhoto(idx) {
  if (!_userPlantMatrix[idx]) return;
  _userPlantMatrix[idx].photo_file = null;
  _userPlantMatrix[idx].photo_preview = null;
  renderUserPlantMatrix();
}
window.removeMatrixRowPhoto = removeMatrixRowPhoto;

export function onMatrixBulkPhotoSelected(input) {
  if (!input || !input.files || !input.files[0]) return;
  const file = input.files[0];
  const nameLabel = document.getElementById('user-matrix-bulk-photo-name');
  if (nameLabel) nameLabel.textContent = file.name;
  const stage = document.getElementById('user-matrix-bulk-growth-stage')?.value || 'Xuống giống / Cây con';
  window.PBPlantsNfcOps.readPhotoFile(file, (dataUrl) => {
    _userPlantMatrix.forEach(item => { item.photo_file = file; item.photo_preview = dataUrl; item.growth_stage = stage; });
    renderUserPlantMatrix();
    if (window.toast) window.toast(`📸 Đã áp dụng ảnh "${file.name}" cho toàn bộ ${_userPlantMatrix.length} cây trong ma trận!`, 'success');
  });
}
window.onMatrixBulkPhotoSelected = onMatrixBulkPhotoSelected;

export function calculatePlantAge(plantingDateStr) { return window.PBPlantsFilter.calculatePlantAge(plantingDateStr); }
window.calculatePlantAge = calculatePlantAge;

export function onUserPlantingDateChange() {
  const dateInput = document.getElementById('user-plant-planting-date');
  const ageInput = document.getElementById('user-plant-age');
  if (dateInput && ageInput && dateInput.value) {
    const age = calculatePlantAge(dateInput.value);
    if (age) ageInput.value = age;
  }
}
window.onUserPlantingDateChange = onUserPlantingDateChange;

export function onUserBatchPlantingDateChange() {
  const dateInput = document.getElementById('user-batch-planting-date');
  const ageInput = document.getElementById('user-batch-plant-age');
  if (dateInput && ageInput && dateInput.value) {
    const age = calculatePlantAge(dateInput.value);
    if (age) ageInput.value = age;
  }
}
window.onUserBatchPlantingDateChange = onUserBatchPlantingDateChange;

export function autoCalcMatrixAge(idx) {
  if (!_userPlantMatrix[idx] || !_userPlantMatrix[idx].planting_date) return;
  const age = calculatePlantAge(_userPlantMatrix[idx].planting_date);
  if (age) {
    _userPlantMatrix[idx].plant_age = age;
    const inp = document.getElementById(`matrix-age-${idx}`);
    if (inp) inp.value = age;
  }
}
window.autoCalcMatrixAge = autoCalcMatrixAge;

export function normalizePlotName(val) { return window.PBPlantsFilter.normalizePlotName(val); }
window.normalizePlotName = normalizePlotName;

export function autoSequenceRowsInPlot(matrix) { return window.PBPlantsFilter.autoSequenceRowsInPlot(matrix); }
window.autoSequenceRowsInPlot = autoSequenceRowsInPlot;

export function onUserSinglePlotChange() {
  const plotInput = document.getElementById('user-plant-plot');
  const rowInput = document.getElementById('user-plant-row');
  const locInput = document.getElementById('user-plant-location');
  const plotVal = plotInput && plotInput.value.trim() ? normalizePlotName(plotInput.value.trim()) : '';
  let rowVal = rowInput ? parseInt(rowInput.value, 10) : 1;
  if (isNaN(rowVal) || rowVal < 1) rowVal = 1;
  if (rowVal > 99) rowVal = 99;
  if (locInput) locInput.value = plotVal ? `${plotVal} - Hàng ${rowVal}` : '';
}
window.onUserSinglePlotChange = onUserSinglePlotChange;

export function toggleUserPlantCreateMode(mode) {
  _userPlantCreateMode = mode;
  window.PBPlantsCreateFlow.applyCreateModeUi(mode, updateUserRangePreview);
}
window.toggleUserPlantCreateMode = toggleUserPlantCreateMode;

export function updateUserRangePreview() {
  window.PBPlantsCreate.updateUserRangePreviewDom(_userPlantCreateMode, esc);
}
window.updateUserRangePreview = updateUserRangePreview;

export function generateUserPlantMatrix() {
  const prefix = (document.getElementById('user-plant-range-prefix')?.value || '').trim();
  const rawStart = document.getElementById('user-plant-range-start')?.value;
  const rawEnd = document.getElementById('user-plant-range-end')?.value;
  const padZeros = document.getElementById('user-plant-range-pad-zeros')?.checked;
  const bulkPlotRaw = (document.getElementById('user-matrix-bulk-plot')?.value || document.getElementById('user-plant-plot')?.value || '').trim();
  const bulkPlot = bulkPlotRaw ? normalizePlotName(bulkPlotRaw) : '';
  const start = parseInt(rawStart, 10), end = parseInt(rawEnd, 10);
  if (isNaN(start) || isNaN(end)) {
    if (window.toast) window.toast('Vui lòng nhập đầy đủ Số bắt đầu và Số kết thúc!', 'warning');
    else alert('Vui lòng nhập đầy đủ Số bắt đầu và Số kết thúc!');
    return;
  }
  if (start > end) {
    if (window.toast) window.toast('Số bắt đầu phải nhỏ hơn hoặc bằng số kết thúc!', 'warning');
    else alert('Số bắt đầu phải nhỏ hơn hoặc bằng số kết thúc!');
    return;
  }
  const count = end - start + 1;
  if (count > 500) {
    if (window.toast) window.toast(`Số lượng ${count} cây vượt quá giới hạn 500 cây mỗi lần!`, 'error');
    else alert(`Số lượng ${count} cây vượt quá giới hạn 500 cây mỗi lần!`);
    return;
  }
  const d = window.PBPlantsCreateFlow.readMatrixDefaults(getSelectedBatchPastDiseases, getSelectedPastDiseases);
  _userPlantMatrix = window.PBPlantsMatrix.buildMatrixItems({
    start, end, rawStart, rawEnd, prefix, padZeros, bulkPlot,
    latitude: d.latitude, longitude: d.longitude, plantingDate: d.plantingDate,
    plantAge: d.plantAge, healthStatus: d.healthStatus, initialYield: d.initialYield,
    pastDiseases: d.pastDiseases, growthStage: d.growthStage
  });
  renderUserPlantMatrix();
  const card = document.getElementById('user-plant-matrix-card');
  if (card) { card.style.display = 'block'; card.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
}
window.generateUserPlantMatrix = generateUserPlantMatrix;

export function renderUserPlantMatrix() {
  window.PBPlantsMatrix.renderMatrixTable(_userPlantMatrix, esc, {
    onPhoto: onMatrixRowPhotoSelected,
    removePhoto: removeMatrixRowPhoto,
    deleteRow: deleteMatrixRow,
    updatePlot: updateMatrixPlot,
    updateRow: updateMatrixRow,
    updatePastDiseases: updateMatrixPastDiseases,
    updateItem: updateMatrixItem,
    autoCalcAge: autoCalcMatrixAge
  });
}
window.renderUserPlantMatrix = renderUserPlantMatrix;

export function updateMatrixPlot(idx, value) {
  window.PBPlantsMatrixOps.updateMatrixPlotItem(_userPlantMatrix, idx, value, normalizePlotName, renderUserPlantMatrix);
}
window.updateMatrixPlot = updateMatrixPlot;

export function updateMatrixRow(idx, value) {
  window.PBPlantsMatrixOps.updateMatrixRowNum(_userPlantMatrix, idx, value);
}
window.updateMatrixRow = updateMatrixRow;

export function updateMatrixItem(idx, field, value) {
  if (!_userPlantMatrix[idx]) return;
  if (field === 'latitude' || field === 'longitude') {
    const num = parseFloat(value);
    _userPlantMatrix[idx][field] = !isNaN(num) ? num : null;
  } else {
    _userPlantMatrix[idx][field] = value;
  }
}
window.updateMatrixItem = updateMatrixItem;

export function updateMatrixPastDiseases(idx, val) {
  if (!_userPlantMatrix[idx]) return;
  _userPlantMatrix[idx].past_diseases = (val || '').split(',').map(s => s.trim()).filter(Boolean);
}
window.updateMatrixPastDiseases = updateMatrixPastDiseases;

export function deleteMatrixRow(idx) {
  if (idx >= 0 && idx < _userPlantMatrix.length) {
    const removed = _userPlantMatrix.splice(idx, 1);
    renderUserPlantMatrix();
    if (window.toast) window.toast(`Đã xóa cây ${removed[0]?.tree_code || ''} khỏi ma trận`, 'info');
  }
}
window.deleteMatrixRow = deleteMatrixRow;

export function applyBulkPlotToMatrix() {
  window.PBPlantsMatrixOps.applyBulkPlot(_userPlantMatrix, normalizePlotName, renderUserPlantMatrix);
}
window.applyBulkPlotToMatrix = applyBulkPlotToMatrix;
export const applyBulkLocationToMatrix = applyBulkPlotToMatrix;
window.applyBulkLocationToMatrix = applyBulkPlotToMatrix;

export function applyBulkGpsToMatrix() {
  window.PBPlantsMatrixOps.applyBulkGps(_userPlantMatrix, renderUserPlantMatrix);
}
window.applyBulkGpsToMatrix = applyBulkGpsToMatrix;

export function applyBulkAgronomyToMatrix() {
  window.PBPlantsMatrixOps.applyBulkAgronomy(_userPlantMatrix, getSelectedBatchPastDiseases(), renderUserPlantMatrix);
}
window.applyBulkAgronomyToMatrix = applyBulkAgronomyToMatrix;

export function addCustomMatrixRow() {
  const defaults = window.PBPlantsCreateFlow.readMatrixDefaults(getSelectedBatchPastDiseases, getSelectedPastDiseases);
  window.PBPlantsMatrixOps.addCustomRow(_userPlantMatrix, defaults, normalizePlotName, renderUserPlantMatrix);
}
window.addCustomMatrixRow = addCustomMatrixRow;

export function getUserPlantGPS() {
  window.PBPlantsCreateFlow.getSinglePlantGps(typeof toast === 'function' ? toast : window.toast);
}
window.getUserPlantGPS = getUserPlantGPS;

export function onUserPlantNfcSelectChange() {
  const sel = document.getElementById('user-plant-nfc-select');
  const uidInput = document.getElementById('user-plant-nfc-uid');
  if (sel && uidInput && sel.value) uidInput.value = sel.value;
}
window.onUserPlantNfcSelectChange = onUserPlantNfcSelectChange;

export async function onUserPlantFarmChange() {
  const farmId = document.getElementById('user-plant-farm-id')?.value;
  if (!farmId) return;
  const nfcSelect = document.getElementById('user-plant-nfc-select');
  if (!nfcSelect) return;
  try {
    const res = await api(`/nfc/farm/${farmId}/tags`);
    const tags = Array.isArray(res) ? res : (res?.tags || res?.items || []);
    const unassigned = tags.filter(t => !t.plant_id && !t.is_assigned && t.status !== 'assigned');
    nfcSelect.innerHTML = '<option value="">— Chọn từ kho thẻ chưa gán —</option>' +
      unassigned.map(t => `<option value="${esc(t.nfc_uid || t.tag_uid)}">${esc(t.nfc_uid || t.tag_uid)} ${t.note ? `(${esc(t.note)})` : ''}</option>`).join('');
  } catch (_) {
    nfcSelect.innerHTML = '<option value="">— Nhập thủ công UID —</option>';
  }
}
window.onUserPlantFarmChange = onUserPlantFarmChange;

export async function openUserCreatePlantModal() {
  const modal = document.getElementById('user-create-plant-modal');
  if (!modal) return;
  if (!window.PBPlantsCreateFlow.resetCreateModalDom(_farmsCache || [], _activeFarmId, getActiveFarm(), esc)) return;
  resetPastDiseaseChips();
  resetBatchPastDiseaseChips();
  removeSinglePlantPhoto();
  _userPlantMatrix = [];
  toggleUserPlantCreateMode('single');
  onUserPlantFarmChange();
  modal.style.display = 'flex';
  if (window.lucide) { try { lucide.createIcons(); } catch (_) {} }
}
window.openUserCreatePlantModal = openUserCreatePlantModal;

export function closeUserCreatePlantModal() {
  const modal = document.getElementById('user-create-plant-modal');
  if (modal) modal.style.display = 'none';
  resetPastDiseaseChips();
  resetBatchPastDiseaseChips();
  removeSinglePlantPhoto();
  const bulkPhotoInput = document.getElementById('user-matrix-bulk-photo-file');
  if (bulkPhotoInput) bulkPhotoInput.value = '';
  const bulkPhotoLbl = document.getElementById('user-matrix-bulk-photo-name');
  if (bulkPhotoLbl) bulkPhotoLbl.textContent = '';
}
window.closeUserCreatePlantModal = closeUserCreatePlantModal;

export function togglePastDiseaseChip(btn, diseaseName) { window.PBPlantsCreate.togglePastDiseaseChip(btn, diseaseName); }
window.togglePastDiseaseChip = togglePastDiseaseChip;

export function getSelectedPastDiseases() { return window.PBPlantsCreate.getSelectedPastDiseases(); }
window.getSelectedPastDiseases = getSelectedPastDiseases;

export function getSelectedBatchPastDiseases() { return window.PBPlantsCreate.getSelectedBatchPastDiseases(); }
window.getSelectedBatchPastDiseases = getSelectedBatchPastDiseases;

export function resetPastDiseaseChips() { window.PBPlantsCreate.resetPastDiseaseChips(); }
window.resetPastDiseaseChips = resetPastDiseaseChips;

export function resetBatchPastDiseaseChips() { window.PBPlantsCreate.resetBatchPastDiseaseChips(); }
window.resetBatchPastDiseaseChips = resetBatchPastDiseaseChips;

export async function submitUserCreatePlant() {
  const farmId = document.getElementById('user-plant-farm-id')?.value;
  if (!farmId) {
    if (typeof toast === 'function') toast('Vui lòng chọn trang trại!', 'error');
    else alert('Vui lòng chọn trang trại!');
    return;
  }
  const plantType = (document.getElementById('user-plant-type')?.value || '').trim();
  if (!plantType) {
    if (typeof toast === 'function') toast('Vui lòng nhập loại cây trồng!', 'error');
    else alert('Vui lòng nhập loại cây trồng!');
    return;
  }
  const btn = document.getElementById('btn-submit-user-create-plant');
  const originalBtnText = btn ? btn.innerHTML : '';
  if (btn) { btn.innerHTML = '<i data-lucide="loader-2" class="lucide-spin lucide-sm"></i> Đang lưu...'; btn.disabled = true; }

  try {
    const base = window.PBPlantsCreateFlow.readBaseCreatePayload(farmId, plantType, getSelectedPastDiseases);
    const payload = window.PBPlantsCreateFlow.buildRangeOrSinglePayload(_userPlantCreateMode, base, _userPlantMatrix, normalizePlotName);
    if (_userPlantCreateMode === 'range') {
      const res = await api('/plants/batch-range', { method: 'POST', body: JSON.stringify(payload) });
      if (_userPlantMatrix && _userPlantMatrix.length > 0 && res && res.inserted_ids) {
        const uploads = _userPlantMatrix
          .map((item, idx) => (item.photo_file && res.inserted_ids[idx])
            ? window.PBPlantsCreateFlow.uploadGrowthPhoto(res.inserted_ids[idx], item.photo_file, item.growth_stage)
                .catch(err => console.warn(`[Batch Matrix] Error uploading photo for tree #${res.inserted_ids[idx]}:`, err))
            : null)
          .filter(Boolean);
        if (uploads.length > 0) await Promise.allSettled(uploads);
      }
      const msg = res.message || `Đã tạo thành công ${res.count || (_userPlantMatrix.length || 'hàng loạt')} cây!`;
      if (typeof toast === 'function') toast(msg, 'success');
      else if (window.toast) window.toast(msg, 'success');
    } else {
      const res = await api('/plants', { method: 'POST', body: JSON.stringify(payload) });
      if (_singlePlantPhotoFile && res && res.id) {
        try {
          await window.PBPlantsCreateFlow.uploadGrowthPhoto(res.id, _singlePlantPhotoFile, document.getElementById('user-single-photo-growth-stage')?.value);
        } catch (uploadErr) {
          console.warn('[Single Plant] Error uploading initial growth photo:', uploadErr);
        }
      }
      const msg = `Đã tạo cây ${res.tree_code || ''} thành công!`;
      if (typeof toast === 'function') toast(msg, 'success');
      else if (window.toast) window.toast(msg, 'success');
    }
    closeUserCreatePlantModal();
    if (window.loadUserDashboard) await window.loadUserDashboard();
    if (_activeFarmId && window.openFarmDetailView) window.openFarmDetailView(_activeFarmId, false);
  } catch (err) {
    console.error('Lỗi khi thêm cây:', err);
    const errMsg = 'Lỗi khi thêm cây: ' + err.message;
    if (typeof toast === 'function') toast(errMsg, 'error');
    else if (window.toast) window.toast(errMsg, 'error');
    else alert(errMsg);
  } finally {
    if (btn) {
      btn.innerHTML = originalBtnText || '<i data-lucide="plus-circle" class="lucide-sm"></i> <span>Lưu Cây Trồng</span>';
      btn.disabled = false;
    }
  }
}
window.submitUserCreatePlant = submitUserCreatePlant;

export async function openPlantProfileModal(plantId) {
  await _erpOpenPlantProfileModal(plantId);
  const plant = (_plantsCache || []).find(p => String(p.id) === String(plantId))
    || (window._allPlantsCache || []).find(p => String(p.id) === String(plantId));
  if (plant && window.PBPlantsTable && typeof window.PBPlantsTable.attachProfileCopyControls === 'function') {
    window.PBPlantsTable.attachProfileCopyControls(plant, _activeFarmId, esc);
  }
}
window.openPlantProfileModal = openPlantProfileModal;

export { closePlantProfileModal, switchErpProfileTab, onErpProfileCareClick, onErpProfileNfcClick, _renderGrowthPhotoGallery, openErpUploadGrowthPhotoModal, closeErpUploadGrowthPhotoModal, onErpGrowthModalFileChange, submitErpGrowthPhoto } from './plants-profile-erp.js';
