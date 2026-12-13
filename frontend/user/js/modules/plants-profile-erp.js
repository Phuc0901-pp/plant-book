import { esc, toast, getCropImageSrc, isGrowthMedia, isDiseaseMedia, formatDate } from '../core/utils.js';
import { api } from '../core/api.js';
import { getPlantsCache, getFarmsCache } from './plants.js';

let _currentErpPlant = null;

function _fmt() {
  return window.PBPlantsErpFormatters || {};
}

export async function openPlantProfileModal(plantId) {
  const modal = document.getElementById('internal-plant-profile-modal');
  if (!modal) return;

  let plant = (getPlantsCache() || []).find(p => String(p.id) === String(plantId));
  if (!plant && window._allPlantsCache) {
    plant = window._allPlantsCache.find(p => String(p.id) === String(plantId));
  }
  try {
    const res = await api(`/plants/${plantId}`);
    if (res && res.id) plant = { ...plant, ...res };
  } catch (err) {
    console.warn('[ERP Profile] Fetching plant details fallback to cache:', err);
  }
  if (!plant) {
    if (typeof toast === 'function') toast('Không tìm thấy dữ liệu cây trồng!', 'warning');
    else if (window.toast) window.toast('Không tìm thấy dữ liệu cây trồng!', 'warning');
    return;
  }

  _currentErpPlant = plant;
  switchErpProfileTab('overview');
  if (window.PBPlantsErpOverview) {
    window.PBPlantsErpOverview.renderProfileOverview(plant, {
      esc,
      getFarmsCache,
      getCropImageSrc,
      isGrowthMedia,
      isDiseaseMedia,
      renderGallery: _renderGrowthPhotoGallery
    });
  }
  await _loadErpPlantLogsAndCosts(plant.id, plant);

  modal.style.display = 'flex';
  const f = _fmt();
  if (f.refreshIconsAndI18n) f.refreshIconsAndI18n(false);
  if (f.refreshLucianWidgets) {
    f.refreshLucianWidgets(modal);
    requestAnimationFrame(() => {
      if (_fmt().refreshLucianWidgets) _fmt().refreshLucianWidgets(modal);
    });
  }
}

export function closePlantProfileModal() {
  const modal = document.getElementById('internal-plant-profile-modal');
  if (modal) modal.style.display = 'none';
  _currentErpPlant = null;
}

export function switchErpProfileTab(tab) {
  if (_fmt().switchProfileTab) _fmt().switchProfileTab(tab);
}

export function onErpProfileCareClick() {
  if (!_currentErpPlant) return;
  const p = _currentErpPlant;
  if (window.openCareModal) window.openCareModal(p.id, p.tree_code || p.id, p.plant_type || '');
}

export function onErpProfileNfcClick() {
  if (!_currentErpPlant) return;
  const p = _currentErpPlant;
  if (window.openNfcModal) window.openNfcModal(p.id, p.tree_code || p.id, p.public_slug || '', p.nfc_uid || null);
}

async function _loadErpPlantLogsAndCosts(plantId, plant) {
  let logs = (plant && Array.isArray(plant.logs)) ? plant.logs : [];
  if (!logs.length) {
    try {
      const res = await api(`/plants/${plantId}/logs`);
      if (res && Array.isArray(res.logs)) logs = res.logs;
      else if (Array.isArray(res)) logs = res;
    } catch (err) {
      console.warn('[ERP Profile] Could not fetch logs from API, fallback to memory logs:', err);
      if (window._allLogsCache) logs = window._allLogsCache.filter(l => String(l.plant_id) === String(plantId));
    }
  }
  if (!window._declaredSuppliesCache || !window._declaredSuppliesCache.length) {
    try { window._declaredSuppliesCache = await api('/supplies'); } catch (_) {}
  }
  if (window.PBPlantsErpCostRenderer) {
    window.PBPlantsErpCostRenderer.applyLogsAndCosts(logs, window._declaredSuppliesCache || [], plant, {
      esc,
      resetFilters: resetErpModalLogFilters,
      renderLogsList: _renderErpModalLogsList
    });
  }
}

export function _formatErpLogDateTime(log) {
  return _fmt().formatLogDateTime ? _fmt().formatLogDateTime(log) : '—';
}

export function _renderErpModalLogsList(logsToRender) {
  if (window.PBPlantsErpLogsRenderer) window.PBPlantsErpLogsRenderer.renderModalLogsList(logsToRender, esc);
}

export function filterErpModalLogs() {
  if (window.PBPlantsErpLogsFilters) {
    return window.PBPlantsErpLogsFilters.filterLogs(window._currentErpEnrichedLogs || [], _renderErpModalLogsList);
  }
  return [];
}

export function resetErpModalLogFilters(silent) {
  if (window.PBPlantsErpLogsFilters) {
    window.PBPlantsErpLogsFilters.resetLogFilters(silent, filterErpModalLogs);
  }
}

export function openErpPlantExportModal() {
  if (!_currentErpPlant) return;
  const p = _currentErpPlant;
  if (typeof window.openUserExportLogsModal === 'function') {
    window.openUserExportLogsModal('print', p.farm_id || 'all', p.id || 'all', p);
  } else if (p.public_slug || p.nfc_uid || p.id) {
    window.open(`/plant/${encodeURIComponent(p.nfc_uid || p.public_slug || p.id)}/report`, '_blank');
  }
}

export function _renderGrowthPhotoGallery(mediaList, plant) {
  if (window.PBPlantsErpGrowthGallery) {
    window.PBPlantsErpGrowthGallery.renderGrowthPhotoGallery(mediaList, plant, { esc, isGrowthMedia, formatDate });
  }
}

export function openErpUploadGrowthPhotoModal() {
  if (window.PBPlantsErpGrowthUpload) window.PBPlantsErpGrowthUpload.openUploadModal(_currentErpPlant);
}

export function closeErpUploadGrowthPhotoModal() {
  if (window.PBPlantsErpGrowthUpload) window.PBPlantsErpGrowthUpload.closeUploadModal();
}

export function onErpGrowthModalFileChange(input) {
  if (window.PBPlantsErpGrowthUpload) window.PBPlantsErpGrowthUpload.onFileChange(input);
}

export async function submitErpGrowthPhoto() {
  if (window.PBPlantsErpGrowthUpload) {
    await window.PBPlantsErpGrowthUpload.submitUpload(_currentErpPlant, { isGrowthMedia, renderGallery: _renderGrowthPhotoGallery });
  }
}

window.openPlantProfileModal = openPlantProfileModal;
window.closePlantProfileModal = closePlantProfileModal;
window.switchErpProfileTab = switchErpProfileTab;
window.onErpProfileCareClick = onErpProfileCareClick;
window.onErpProfileNfcClick = onErpProfileNfcClick;
window.filterErpModalLogs = filterErpModalLogs;
window.resetErpModalLogFilters = resetErpModalLogFilters;
window.openErpPlantExportModal = openErpPlantExportModal;
window._renderGrowthPhotoGallery = _renderGrowthPhotoGallery;
window.openErpUploadGrowthPhotoModal = openErpUploadGrowthPhotoModal;
window.closeErpUploadGrowthPhotoModal = closeErpUploadGrowthPhotoModal;
window.onErpGrowthModalFileChange = onErpGrowthModalFileChange;
window.submitErpGrowthPhoto = submitErpGrowthPhoto;
window.onErpGrowthPhotoSelected = onErpGrowthModalFileChange;
window.triggerErpGrowthPhotoUpload = openErpUploadGrowthPhotoModal;
