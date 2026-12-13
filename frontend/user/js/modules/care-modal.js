import { api, token, API } from '../core/api.js';
import { toast, esc } from '../core/utils.js';
import { selectedCareFiles, clearSelectedFiles, watermarkImage } from './media.js';
import { getLogsCache } from './logs.js';
import { getPlantsCache } from './plants.js';

export function openCareModal(plantId, treeCode, plantType, logId = null) {
  if (window.PBCareModalInit) {
    window.PBCareModalInit.openCareModal(plantId, treeCode, plantType, logId, {
      esc, toast, getLogsCache, getPlantsCache, clearSelectedFiles,
      onCareLogTypeChange, refreshCareSuppliesDropdowns
    });
  }
}

export function closeCareModal() {
  if (window.PBCareModalInit) {
    window.PBCareModalInit.closeCareModal(stopVoiceInput);
  }
}

export async function onCareLogTypeChange() {
  const logType = document.getElementById('c-log-type')?.value;
  const container = document.getElementById('care-detail-fields');
  if (!container || !logType) return;
  if (!window._declaredSuppliesCache) {
    try { window._declaredSuppliesCache = await api('/supplies'); } catch (_) { window._declaredSuppliesCache = []; }
  }
  const configs = window._allConfigsCache || {};
  const supplies = window._declaredSuppliesCache || [];
  const plants = window.PBCareHelpers ? window.PBCareHelpers.getPlants(getPlantsCache) : [];
  if (window.PBCareFieldsBinder) {
    container.innerHTML = window.PBCareFieldsBinder.buildDetailFields(logType, configs, supplies, plants, esc);
    window.PBCareFieldsBinder.bindDetailFieldsEvents(container);
  }
  if (logType === 'Tưới nước') calculateWaterCostPreview();
  else if (logType === 'Bón phân' || logType === 'Phun thuốc') {
    calculateCareSupplyCostPreview();
    if (logType === 'Phun thuốc') updatePesticideNotice(document.getElementById('c-detail-supply-id'));
  } else if (logType === 'Nhân công') calculateLaborCostPreview();
  else if (logType === 'Kiểm toán quả') calculateFruitAuditPreview();
  else if (logType === 'Thu hoạch') calculateHarvestEconomicsPreview();
  if (window.lucide && typeof window.lucide.createIcons === 'function') window.lucide.createIcons();
}

export function onCareSupplySelected(selectEl, hiddenInputId) {
  if (window.PBCareSupplyNotices) window.PBCareSupplyNotices.onCareSupplySelected(selectEl, hiddenInputId);
}

export function updatePesticideNotice(selectEl) {
  if (window.PBCareSupplyNotices) window.PBCareSupplyNotices.updatePesticideNotice(selectEl);
}

export async function refreshCareSuppliesDropdowns(forceFetch = true) {
  if (window.PBCareSupplyNotices) return window.PBCareSupplyNotices.refreshCareSuppliesDropdowns(forceFetch, { api, esc });
}

export function calculateWaterCostPreview() {
  if (window.PBCareCostPreviews) window.PBCareCostPreviews.calculateWaterCostPreview();
}

export function calculateCareSupplyCostPreview() {
  if (window.PBCareCostPreviews) window.PBCareCostPreviews.calculateCareSupplyCostPreview();
}

export function calculateLaborCostPreview() {
  if (window.PBCareCostPreviews) window.PBCareCostPreviews.calculateLaborCostPreview();
}

export function selectLaborWorkContent(val, btnEl) {
  if (window.PBCareCostPreviews) window.PBCareCostPreviews.selectLaborWorkContent(val, btnEl);
}

export function selectFruitAuditStage(stage, btnEl) {
  if (window.PBCareFruitHarvest) window.PBCareFruitHarvest.selectFruitAuditStage(stage, btnEl);
}

export function selectFruitAuditReason(val, btnEl) {
  if (window.PBCareFruitHarvest) window.PBCareFruitHarvest.selectFruitAuditReason(val, btnEl);
}

export function calculateFruitAuditPreview() {
  if (window.PBCareFruitHarvest) window.PBCareFruitHarvest.calculateFruitAuditPreview(getLogsCache(), esc);
}

export function calculateHarvestEconomicsPreview() {
  if (window.PBCareFruitHarvest) window.PBCareFruitHarvest.calculateHarvestEconomicsPreview(getLogsCache(), esc);
}

export function renderMediaPreviews() {
  if (window.PBCareMedia) window.PBCareMedia.renderMediaPreviews(selectedCareFiles);
}

export function removeExistingPhoto(index) {
  if (window.PBCareMedia) window.PBCareMedia.removeExistingPhoto(index);
}

export async function saveCareLog() {
  if (window.PBCareSubmit) {
    return window.PBCareSubmit.saveCareLog({
      api, toast, getLogsCache, getPlantsCache,
      uploadDeps: { getSelectedFiles: () => selectedCareFiles, watermarkImage, getToken: () => token, API }
    });
  }
}

export function stopVoiceInput(silent = false) {
  if (window.PBCareVoice) window.PBCareVoice.stopVoiceInput(silent, toast);
}

export function startVoiceInput() {
  if (window.PBCareVoice) window.PBCareVoice.startVoiceInput(toast);
}

Object.assign(window, {
  openCareModal, closeCareModal, saveCareLog, onCareLogTypeChange,
  onCareSupplySelected, updatePesticideNotice, updatePesticidePhiNotice: updatePesticideNotice,
  refreshCareSuppliesDropdowns, calculateWaterCostPreview, calculateCareSupplyCostPreview,
  calculateLaborCostPreview, selectLaborWorkContent, selectFruitAuditStage, selectFruitAuditReason,
  calculateFruitAuditPreview, calculateHarvestEconomicsPreview, renderMediaPreviews,
  removeExistingPhoto, stopVoiceInput, startVoiceInput
});
