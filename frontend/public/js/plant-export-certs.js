const LEGACY_LABOR_ALIASES = (window.PBCertsHelpers && window.PBCertsHelpers.LEGACY_LABOR_ALIASES) || ['Nhân công', 'Cắt lá', 'Cắt tỉa', 'Cắt cành', 'Tỉa cành/lá', 'Tỉa hoa', 'Tỉa quả', 'Tỉa quả/hoa', 'Thụ phấn', 'Làm cỏ'];

function isPublicFruitAuditLog(logOrType) {
  return window.PBCertsHelpers.isPublicFruitAuditLog(logOrType);
}

function toPublicLocalYmd(dVal) {
  return window.PBCertsHelpers.toPublicLocalYmd(dVal);
}

function matchesExportCategory(checkedCats, logOrType) {
  return window.PBCertsHelpers.matchesExportCategory(checkedCats, logOrType);
}

function updateExportModalMatchSummary() {
  return window.PBCertsExportModal.updateExportModalMatchSummary();
}

function openExportModal() {
  return window.PBCertsExportModal.openExportModal();
}

function closeExportModal() {
  return window.PBCertsExportModal.closeExportModal();
}

function toggleAllExportCategories(select) {
  return window.PBCertsExportModal.toggleAllExportCategories(select);
}

function selectExportCategoriesPreset(preset) {
  return window.PBCertsExportModal.selectExportCategoriesPreset(preset);
}

function generateExportReport() {
  return window.PBCertsExportModal.generateExportReport();
}

function exportPublicLogsCsv() {
  return window.PBCertsCsvExport.exportPublicLogsCsv();
}

function toggleExtendedSection(forceOpen) {
  return window.PBCertsPassportUi.toggleExtendedSection(forceOpen);
}

function toggleTimelineSection(forceOpen) {
  return window.PBCertsPassportUi.toggleTimelineSection(forceOpen);
}

function copyPassportText(text, btnEl) {
  return window.PBCertsPassportUi.copyPassportText(text, btnEl);
}

function openCertificateModal(certType) {
  return window.PBCertsViewerModal.openCertificateModal(certType);
}

function closeCertificateModal() {
  return window.PBCertsViewerModal.closeCertificateModal();
}

function renderMediaItemsHtml(list) {
  return window.PBCertsMediaGallery.renderMediaItemsHtml(list);
}

function filterPublicMedia(category, btnEl) {
  return window.PBCertsMediaGallery.filterPublicMedia(category, btnEl);
}

function addContourLinesToMap(map, options) {
  return window.PBCertsContourControl.addContourLinesToMap(map, options);
}

function openPublicFarmA4ExportModal(map) {
  return window.PBCertsA4Export.openPublicFarmA4ExportModal(map);
}

window.isPublicFruitAuditLog = isPublicFruitAuditLog;
window.toPublicLocalYmd = toPublicLocalYmd;
window.matchesExportCategory = matchesExportCategory;
window.updateExportModalMatchSummary = updateExportModalMatchSummary;
window.openExportModal = openExportModal;
window.closeExportModal = closeExportModal;
window.toggleAllExportCategories = toggleAllExportCategories;
window.selectExportCategoriesPreset = selectExportCategoriesPreset;
window.generateExportReport = generateExportReport;
window.exportPublicLogsCsv = exportPublicLogsCsv;
window.toggleExtendedSection = toggleExtendedSection;
window.toggleTimelineSection = toggleTimelineSection;
window.copyPassportText = copyPassportText;
window.openCertificateModal = openCertificateModal;
window.closeCertificateModal = closeCertificateModal;
window.renderMediaItemsHtml = renderMediaItemsHtml;
window.filterPublicMedia = filterPublicMedia;
window.addContourLinesToMap = addContourLinesToMap;
window.openPublicFarmA4ExportModal = openPublicFarmA4ExportModal;

if (window.PBCertsI18nBootstrap && typeof window.PBCertsI18nBootstrap.init === 'function') {
  window.PBCertsI18nBootstrap.init();
}
