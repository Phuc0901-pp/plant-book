window.addEventListener('unhandledrejection', function (event) {
  if (event.reason && (
    String(event.reason.message || event.reason).includes('Language detection') ||
    String(event.reason.message || event.reason).includes('not supported for this page')
  )) {
    event.preventDefault();
  }
});

function getPublicSlugInfoFromUrl() { return window.PBPlantFormatters.getPublicSlugInfoFromUrl(); }
function esc(s) { return window.PBPlantFormatters.esc(s); }
function fmtDate(d) { return window.PBPlantFormatters.fmtDate(d); }
function fmtDateTime(d) { return window.PBPlantFormatters.fmtDateTime(d); }
function formatVnd(amount) { return window.PBPlantFormatters.formatVnd(amount); }
function isFullNfcUid(uid) { return window.PBPlantFormatters.isFullNfcUid(uid); }
function sharePage() { return window.PBPlantFormatters.sharePage(); }

function showPublicToast(msg, type = 'info') { return window.PBPlantToastLightbox.showPublicToast(msg, type); }
function openLightbox(url, type) { return window.PBPlantToastLightbox.openLightbox(url, type); }
function closeLightbox() { return window.PBPlantToastLightbox.closeLightbox(); }
function showNfcGpsToast(msg) { return window.PBPlantToastLightbox.showNfcGpsToast(msg); }
function autoSyncNfcGpsLocation() { return window.PBPlantToastLightbox.autoSyncNfcGpsLocation(); }

function resolveCropEnglishName(term) { return window.PBPlantCropImages.resolveCropEnglishName(term); }
function getCropImageSrc(p) { return window.PBPlantCropImages.getCropImageSrc(p); }
function tryNextCropExt(img, cropType) { return window.PBPlantCropImages.tryNextCropExt(img, cropType); }
function handleCropImageError(img) { return window.PBPlantCropImages.handleCropImageError(img); }
function fallbackToTreeIcon(img) { return window.PBPlantCropImages.fallbackToTreeIcon(img); }
window.tryNextCropExt = tryNextCropExt;

function getStoredAuth() { return window.PBPlantAuth.getStoredAuth(); }
function userHasFarmAccess(user, farmId, farmObj = null) { return window.PBPlantAuth.userHasFarmAccess(user, farmId, farmObj); }
function userHasPlantAccess(user, plant) { return window.PBPlantAuth.userHasPlantAccess(user, plant); }
function populateGateInfo(plant) { return window.PBPlantAuth.populateGateInfo(plant); }
function logoutGate() { return window.PBPlantAuth.logoutGate(); }

function showAuthGateView() { return window.PBPlantGateLogin.showAuthGateView(); }
function enterReadOnlyMode() { return window.PBPlantGateLogin.enterReadOnlyMode(); }
function doGateLogin() { return window.PBPlantGateLogin.doGateLogin(); }
function renderRevokedTagView(nfcUid, errorMsg) { return window.PBPlantGateLogin.renderRevokedTagView(nfcUid, errorMsg); }

function getSupplyThumbnailHtml(s) { return window.PBPlantSupplies.getSupplyThumbnailHtml(s); }
function renderSuppliesTableHtml(supplies = [], currentPage = 1, pageSize = 10, onPageChangeFnName = 'changePlantSuppliesPage') {
  return window.PBPlantSupplies.renderSuppliesTableHtml(supplies, currentPage, pageSize, onPageChangeFnName);
}
function changePlantSuppliesPage(page) { return window.PBPlantSupplies.changePlantSuppliesPage(page); }
function changeGatewaySuppliesPage(page) { return window.PBPlantSupplies.changeGatewaySuppliesPage(page); }
window.changePlantSuppliesPage = changePlantSuppliesPage;
window.changeGatewaySuppliesPage = changeGatewaySuppliesPage;

function loadConfigurations() { return window.PBPlantConfigVoice.loadConfigurations(); }
function startPublicVoiceInput(textareaId, btnEl) { return window.PBPlantConfigVoice.startPublicVoiceInput(textareaId, btnEl); }

function populateCareSuppliesDropdowns(supplies = []) { return window.PBPlantDropdowns.populateCareSuppliesDropdowns(supplies); }
function onPublicFertilizerSelected(selectEl) { return window.PBPlantDropdowns.onPublicFertilizerSelected(selectEl); }
function onPublicPesticideSelected(selectEl) { return window.PBPlantDropdowns.onPublicPesticideSelected(selectEl); }

function calculatePublicWaterCost() { return window.PBPlantCostCalc.calculatePublicWaterCost(); }
function calculatePublicFertilizerCost() { return window.PBPlantCostCalc.calculatePublicFertilizerCost(); }
function calculatePublicPesticideCost() { return window.PBPlantCostCalc.calculatePublicPesticideCost(); }

function loadPlant() { return window.PBPlantLoader.loadPlant(); }
function renderPlant(plant, isEditable) { return window.PBPlantRenderer.renderPlant(plant, isEditable); }
function toggleTimelineItem(event, el) { return window.PBPlantRenderer.toggleTimelineItem(event, el); }
function toggleHealthStatus() { return window.PBPlantRenderer.toggleHealthStatus(); }

var slugInfo = getPublicSlugInfoFromUrl();
var slug = slugInfo.slug;
var currentPlantData = null;
var configData = Object.assign({}, window.PBPlantConfigVoice.DEFAULT_CONFIG);

window.currentBindingFarmId = null;
window.currentBindingFarmName = null;
window.currentBindingUid = null;
window.currentBindingGps = null;
window.currentUnassignedTrees = [];

async function init() {
  await loadConfigurations();
  await loadPlant();
  if (typeof restoreDiseaseDraft === 'function') {
    await restoreDiseaseDraft();
  }
}

init();
