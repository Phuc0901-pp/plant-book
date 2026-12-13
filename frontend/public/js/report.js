let plantData = null;

const LEGACY_LABOR_ALIASES = (window.PBReportHelpers && window.PBReportHelpers.LEGACY_LABOR_ALIASES) || ['Nhân công', 'Cắt lá', 'Cắt tỉa', 'Cắt cành', 'Tỉa cành/lá', 'Tỉa hoa', 'Tỉa quả', 'Tỉa quả/hoa', 'Thụ phấn', 'Làm cỏ'];
const BASE_REPORT_CATEGORIES = (window.PBReportHelpers && window.PBReportHelpers.BASE_REPORT_CATEGORIES) || [];

let _activeReportConfig = {
  fromDate: '',
  toDate: '',
  checkedCats: BASE_REPORT_CATEGORIES.map(c => c.value),
  standard: 'vietgap_globalgap_iso',
  explicitCats: false
};

function csvSafeCell(val) {
  if (val === null || val === undefined) return '""';
  let raw = String(val);
  if (/^[=+\-@\t\r]/.test(raw)) raw = "'" + raw;
  return `"${raw.replace(/"/g, '""')}"`;
}

function resolveReportPhiBadgeHtml(log, plant) {
  const d = (log && typeof log.details === 'object' && log.details) ? log.details : {};
  const isPhiViol = Boolean(log && (log.is_phi_violation || d.is_phi_violation));
  const phiUntil = d.phi_until_date || (plant && plant.phi_until_date) || null;
  const logYmd = log && log.log_date ? String(log.log_date).slice(0, 10) : '';
  if (isPhiViol) return '<span class="compliance-pill" style="background:#fef2f2;color:#dc2626;border-color:#fca5a5;">Vi Phạm PHI</span>';
  if (phiUntil && logYmd && logYmd <= String(phiUntil).slice(0, 10)) return '<span class="compliance-pill" style="background:#fffbeb;color:#d97706;border-color:#fcd34d;">Đang Cách Ly PHI</span>';
  return '<span class="compliance-pill">Đạt Chuẩn</span>';
}

function isReportFruitAuditLog(logOrType) { return window.PBReportHelpers.isReportFruitAuditLog(logOrType); }
function toReportLocalYmd(dVal) { return window.PBReportHelpers.toReportLocalYmd(dVal); }
function matchesReportCategory(checkedCats, logOrType) { return window.PBReportHelpers.matchesReportCategory(checkedCats, logOrType); }
function trReportTerm(text) { return window.PBReportHelpers.trReportTerm(text); }
function enrichReportLogsWithFruitAuditChain(logs) { return window.PBReportAuditChain.enrichReportLogsWithFruitAuditChain(logs); }
function esc(s) { return window.PBReportHelpers.esc(s); }
function formatDate(d) { return window.PBReportHelpers.formatDate(d); }
function formatTime(d) { return window.PBReportHelpers.formatTime(d); }
function formatReportLogTime(log) { return window.PBReportHelpers.formatReportLogTime(log); }
function getReportOperatorName(log) { return window.PBReportHelpers.getReportOperatorName(log); }
function computeReportTreeAge(plant) { return window.PBReportHelpers.computeReportTreeAge(plant); }
function computeReportPhiStatus(logs, farmSupplies) { return window.PBReportAuditChain.computeReportPhiStatus(logs, farmSupplies); }
function getLogDetailsText(log) { return window.PBReportAuditChain.getLogDetailsText(log); }
function getReportStandardLabel(code) { return window.PBReportHelpers.getReportStandardLabel(code); }
function getReportTargetSlug() { return window.PBReportHelpers.getReportTargetSlug(); }
function filterReportLogsByConfig(logs, config) { return window.PBReportHelpers.filterReportLogsByConfig(logs, config || _activeReportConfig); }
function copyReportLink() { return window.PBReportActions.copyReportLink(); }
function buildReportCsvString(filteredLogs, config) { return window.PBReportCsv.buildReportCsvString(filteredLogs, config || _activeReportConfig, plantData, csvSafeCell); }
function exportReportCsv(overrideLogs, overrideConfig) { return window.PBReportCsv.exportReportCsv(plantData, _activeReportConfig, overrideLogs, overrideConfig, csvSafeCell); }
function getAllAvailableReportCategories() { return window.PBReportConfigModal.getAllAvailableReportCategories(plantData); }
function countLogsForCategory(catValue) { return window.PBReportConfigModal.countLogsForCategory(plantData, catValue); }
function openReportConfigModal(defaultMode) { return window.PBReportConfigModal.openReportConfigModal(plantData, _activeReportConfig, defaultMode); }
function closeReportConfigModal() { return window.PBReportConfigModal.closeReportConfigModal(); }
function readReportConfigFromModal() { return window.PBReportConfigModal.readReportConfigFromModal(); }
function updateReportConfigMatchCount() { return window.PBReportConfigModal.updateReportConfigMatchCount(plantData); }
function selectReportConfigCategoriesPreset(preset) { return window.PBReportConfigModal.selectReportConfigCategoriesPreset(preset, plantData); }
function setReportConfigDatePreset(preset) { return window.PBReportConfigModal.setReportConfigDatePreset(preset, plantData); }

function applyReportConfigPreview() {
  const cfg = readReportConfigFromModal();
  if (cfg.checkedCats.length === 0) {
    alert('Vui lòng chọn ít nhất một hạng mục canh tác cần xuất.');
    return false;
  }
  _activeReportConfig = cfg;
  renderReportView();
  closeReportConfigModal();
  return true;
}

function confirmExportReportCsv() {
  const cfg = readReportConfigFromModal();
  if (cfg.checkedCats.length === 0) {
    alert('Vui lòng chọn ít nhất một hạng mục canh tác cần xuất.');
    return false;
  }
  _activeReportConfig = cfg;
  renderReportView();
  const csvOut = exportReportCsv(null, cfg);
  if (csvOut) closeReportConfigModal();
  return Boolean(csvOut);
}

function confirmPrintReport() {
  const ok = applyReportConfigPreview();
  if (!ok) return false;
  setTimeout(() => { if (typeof window.print === 'function') window.print(); }, 180);
  return true;
}

function renderReportView() {
  return window.PBReportView.renderReportView(plantData, _activeReportConfig, resolveReportPhiBadgeHtml);
}

async function initReport() {
  try {
    const slug = getReportTargetSlug();
    if (!slug) throw new Error('Mã định danh cây trồng trống.');
    const urlParams = new URLSearchParams(window.location.search);
    const categoriesParam = urlParams.get('categories');
    _activeReportConfig = {
      fromDate: urlParams.get('from') || '',
      toDate: urlParams.get('to') || '',
      checkedCats: categoriesParam ? categoriesParam.split(',').filter(Boolean) : BASE_REPORT_CATEGORIES.map(c => c.value),
      standard: urlParams.get('standard') || 'vietgap_globalgap_iso',
      explicitCats: Boolean(categoriesParam)
    };
    plantData = await window.PBReportView.fetchReportPlantData(slug);
    renderReportView();
    document.getElementById('loader').style.display = 'none';
    document.getElementById('report-content').style.display = 'block';
    const hasCoords = plantData.latitude && plantData.longitude;
    const hasBoundary = plantData.farm_boundary && plantData.farm_boundary.coordinates;
    if (hasCoords || hasBoundary) {
      document.getElementById('map-section').style.display = 'block';
      await initReportMap(hasCoords, hasBoundary);
    }
  } catch (err) {
    console.error(err);
    document.getElementById('loader').style.display = 'none';
    const errView = document.getElementById('error-view');
    document.getElementById('error-msg').textContent = err.message;
    errView.style.display = 'block';
  }
}

async function initReportMap(hasCoords, hasBoundary) {
  return window.PBReportMap.initReportMap(plantData, hasCoords, hasBoundary, addContourLinesToMap);
}

function addContourLinesToMap(map, options = {}) {
  return window.PBReportContours.addContourLinesToMap(map, options, () => plantData);
}

function toggleReportTitleEdit(open) { return window.PBReportActions.toggleReportTitleEdit(open); }
async function saveReportTitleEdit() { return window.PBReportActions.saveReportTitleEdit(); }
async function savePublicReportAndPrintPdf() { return window.PBReportActions.savePublicReportAndPrintPdf(plantData, _activeReportConfig); }

Object.assign(window, {
  exportReportCsv,
  openReportConfigModal,
  closeReportConfigModal,
  updateReportConfigMatchCount,
  selectReportConfigCategoriesPreset,
  setReportConfigDatePreset,
  applyReportConfigPreview,
  confirmExportReportCsv,
  confirmPrintReport,
  renderReportView,
  addContourLinesToMap,
  toggleReportTitleEdit,
  saveReportTitleEdit,
  savePublicReportAndPrintPdf
});

window.onload = initReport;
