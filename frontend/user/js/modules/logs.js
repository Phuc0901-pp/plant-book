import { esc, toast } from '../core/utils.js';
import { api, getCurrentUserRbac } from '../core/api.js';
import { buildMediaThumbnailsHtml } from './media.js';
import { getPlantsCache, getFarmsCache } from './plants.js';

let _logsCache = [];
let _diseaseOnlyFilterActive = false;
let _currentLogPage = 1;
const _logPageSize = 20;
let _currentFilteredLogs = [];
let _batchSelectMode = false;
const _selectedLogIds = new Set();

const dayOfWeekArr = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
const LEGACY_LABOR_ALIASES = (window.PBLogsHash && window.PBLogsHash.LEGACY_LABOR_ALIASES) || ['Nhân công', 'Cắt lá', 'Cắt tỉa', 'Cắt cành', 'Tỉa cành/lá', 'Tỉa hoa', 'Tỉa quả', 'Tỉa quả/hoa', 'Thụ phấn', 'Làm cỏ'];

function isFruitAuditLog(logOrType) { return window.PBLogsHash.isFruitAuditLog(logOrType); }
function toLocalYmd(dVal) { return window.PBLogsHash.toLocalYmd(dVal); }
function matchesUserLogCategory(selectedList, logOrType) { return window.PBLogsHash.matchesUserLogCategory(selectedList, logOrType); }
export function enrichLogsWithFruitAuditChain(logs) { return window.PBLogsHash.enrichLogsWithFruitAuditChain(logs); }

function _redactFinanceText(detailsStr, isFinanceRedacted) {
  if (isFinanceRedacted && detailsStr) {
    return detailsStr.replace(/,?\s*(?:Doanh thu|Chi phí|Đơn giá):\s*[\d\.,\s]+(?:đ|VNĐ|vnd)/gi, '');
  }
  return detailsStr;
}

function _formatFarmLabel(farmName) {
  return farmName ? `${esc(farmName)}` : '';
}

function _formatLaborSummary(d) {
  if (!d) return '';
  const parts = [];
  if (d.work_content) parts.push(`Nội dung: ${d.work_content}`);
  if (d.worker_count) parts.push(`Số người: ${d.worker_count} người`);
  if (d.time_range) parts.push(`Giờ làm: ${d.time_range}`);
  return parts.join(' | ');
}

export function setLogsCache(logs) {
  _logsCache = enrichLogsWithFruitAuditChain(logs || []);
  window._allLogsCache = _logsCache;
}

export function getLogsCache() {
  return _logsCache;
}
window.getLogsCache = getLogsCache;

export function populateLogFarmFilter(farms) {
  const sel = document.getElementById('user-log-filter-farm');
  if (!sel) return;
  sel.innerHTML = `<option value="all">Tất cả trang trại</option>`
    + (farms || []).map(f => `<option value="${f.id}">${esc(f.name)}</option>`).join('');
}

export function toggleDiseaseOnlyFilter() {
  _diseaseOnlyFilterActive = !_diseaseOnlyFilterActive;
  const btn = document.getElementById('user-log-disease-toggle');
  if (btn) {
    if (_diseaseOnlyFilterActive) {
      btn.style.background = '#dc2626';
      btn.style.color = '#ffffff';
      btn.style.borderColor = '#b91c1c';
      btn.style.boxShadow = '0 2px 8px rgba(220,38,38,0.3)';
    } else {
      btn.style.background = '#fff1f2';
      btn.style.color = '#dc2626';
      btn.style.borderColor = '#fca5a5';
      btn.style.boxShadow = 'none';
    }
  }
  filterUserLogs();
}
window.toggleDiseaseOnlyFilter = toggleDiseaseOnlyFilter;

export function groupCareLogs(logs) {
  return window.PBLogsGrouping.groupCareLogs(logs);
}

export function groupCareLogsByDay(logs) {
  return window.PBLogsDayTable.groupCareLogsByDay(logs, { esc, buildMediaThumbnailsHtml });
}

export function renderUserLogsTable(logs) {
  const rbac = typeof getCurrentUserRbac === 'function' ? getCurrentUserRbac() : { isFinanceRedacted: false };
  return window.PBLogsDayTable.renderUserLogsTable(logs, {
    esc,
    dayOfWeekArr,
    buildMediaThumbnailsHtml,
    isFinanceRedacted: rbac.isFinanceRedacted,
    formatFarmLabel: _formatFarmLabel,
    redactFinanceText: _redactFinanceText
  });
}

export function changeLogPage(direction) {
  const totalPages = Math.ceil(_currentFilteredLogs.length / _logPageSize) || 1;
  const newPage = _currentLogPage + direction;
  if (newPage >= 1 && newPage <= totalPages) {
    _currentLogPage = newPage;
    _renderLogPage();
  }
}
window.changeLogPage = changeLogPage;

function _renderLogPage() {
  const rbac = typeof getCurrentUserRbac === 'function' ? getCurrentUserRbac() : { isFinanceRedacted: false };
  const isFinanceRedacted = rbac.isFinanceRedacted;
  const canDelete = rbac.isOwner || rbac.isManager;
  const canEdit = !rbac.isReadonlyAuditor;
  if (!window.PBLogsPageRenderer) return;
  _currentLogPage = window.PBLogsPageRenderer.renderLogPage(
    {
      filteredLogs: _currentFilteredLogs,
      currentPage: _currentLogPage,
      pageSize: _logPageSize,
      batchSelectMode: _batchSelectMode,
      selectedLogIds: _selectedLogIds
    },
    {
      esc,
      rbac: { ...rbac, isFinanceRedacted, canDelete, canEdit },
      buildMediaThumbnailsHtml,
      dayOfWeekArr,
      redactFinanceText: _redactFinanceText,
      onPageChange: (nextPage) => {
        _currentLogPage = nextPage;
        _renderLogPage();
      },
      onEditLog: (pid, treeCode, plantType, logId) => {
        if (typeof window.openCareModal === 'function') window.openCareModal(pid, treeCode, plantType, logId);
      },
      onDeleteLog: (logId, plantId) => deleteCareLog(logId, plantId),
      onDeleteDay: (dateStr) => deleteDayLogs(dateStr),
      onToggleDayAll: (dateStr, checked) => toggleSelectAllDay(dateStr, checked),
      onToggleItem: (logId, checked) => toggleLogSelection(logId, checked)
    }
  );
}

export function renderUserLogsTableFull(logs) {
  _currentFilteredLogs = logs || [];
  _currentLogPage = 1;
  _renderLogPage();
}

export function applyLogsRoleArchitecture() {
  const rbac = typeof getCurrentUserRbac === 'function' ? getCurrentUserRbac() : { isFinanceRedacted: false };
  const btnSelectiveDelete = document.getElementById('btn-open-selective-log-delete');
  const btnBatchSelect = document.getElementById('btn-toggle-batch-log-mode');
  const bannerEl = document.getElementById('logs-role-scope-banner');
  const canManage = rbac.isOwner || rbac.isManager;
  if (btnSelectiveDelete) btnSelectiveDelete.style.display = canManage ? 'inline-flex' : 'none';
  if (btnBatchSelect) btnBatchSelect.style.display = canManage ? 'inline-flex' : 'none';

  if (bannerEl) {
    if (rbac.viewPlantsScope === 'assigned') {
      const plantCount = (rbac.assignedPlantIds || []).length;
      bannerEl.style.display = 'flex';
      bannerEl.innerHTML = `
        <div style="display:flex; align-items:center; gap:8px;">
          <i data-lucide="shield-check" class="lucide-sm" style="color:#0284c7;"></i>
          <span><strong>Phạm vi phụ trách:</strong> Hiển thị nhật ký canh tác của <strong class="tabular-nums">${plantCount} cây trồng</strong> được giao cho bạn (${esc(rbac.roleName || 'Nhân sự phụ trách')}).</span>
        </div>
      `;
      if (window.lucide && typeof window.lucide.createIcons === 'function') window.lucide.createIcons();
    } else {
      bannerEl.style.display = 'none';
    }
  }
  if (window.PBLogsPageRenderer && typeof window.PBLogsPageRenderer.enhanceToolbarTooltips === 'function') {
    window.PBLogsPageRenderer.enhanceToolbarTooltips();
  }
}
window.applyLogsRoleArchitecture = applyLogsRoleArchitecture;

export function filterUserLogs() {
  applyLogsRoleArchitecture();
  const rbac = typeof getCurrentUserRbac === 'function' ? getCurrentUserRbac() : { isFinanceRedacted: false };
  const query = (document.getElementById('user-log-search')?.value || '').trim().toLowerCase();
  const farmId = document.getElementById('user-log-filter-farm')?.value || 'all';
  const filterType = document.getElementById('user-log-filter-type')?.value || 'all';
  const sortBy = document.getElementById('user-log-sort-by')?.value || 'date_desc';

  const resultList = window.PBLogsGrouping.filterAndSortLogs(_logsCache, {
    rbac,
    query,
    farmId,
    filterType,
    sortBy,
    diseaseOnly: _diseaseOnlyFilterActive
  });
  renderUserLogsTableFull(resultList);
}

export async function reloadUserLogs() {
  try {
    const freshLogs = await api('/plants/logs/recent?days=30');
    setLogsCache(freshLogs || []);
    filterUserLogs();
    refreshReportLibraryBadge().catch(() => {});
  } catch (err) {
    console.warn('Could not reload logs cache:', err);
  }
}
window.reloadUserLogs = reloadUserLogs;

export async function deleteCareLog(logId, plantId) {
  if (!logId) return;
  const rbac = typeof getCurrentUserRbac === 'function' ? getCurrentUserRbac() : { isFinanceRedacted: false };
  const canDelete = rbac.isOwner || rbac.isManager;
  if (!canDelete) {
    toast('Bạn không có quyền xóa nhật ký canh tác.', 'error');
    return;
  }
  const confirmed = confirm('Bạn có chắc chắn muốn xóa mềm nhật ký canh tác này?\n(Dữ liệu sẽ được ẩn và có thể được xem/khôi phục lại tại mục Lịch sử biến động)');
  if (!confirmed) return;

  try {
    const res = await api(`/plants/logs/${logId}`, { method: 'DELETE' });
    toast(res.message || 'Đã xóa mềm nhật ký canh tác thành công.', 'success');
    _selectedLogIds.delete(logId);
    updateBatchSelectionUI();
    await reloadUserLogs();
  } catch (err) {
    alert('Lỗi khi xóa nhật ký: ' + err.message);
  }
}
window.deleteCareLog = deleteCareLog;

export async function deleteDayLogs(dateFormatted) {
  if (!dateFormatted) return;
  const confirmed = confirm(`Bạn có chắc chắn muốn xóa mềm toàn bộ nhật ký canh tác trong ngày ${dateFormatted}?\n(Dữ liệu có thể được xem và khôi phục lại tại mục Lịch sử biến động)`);
  if (!confirmed) return;

  const parts = dateFormatted.split('/');
  const dateIso = parts.length === 3 ? `${parts[2]}-${parts[1]}-${parts[0]}` : dateFormatted;

  try {
    const res = await api('/plants/logs/batch-delete', {
      method: 'POST',
      body: JSON.stringify({ date: dateIso })
    });
    toast(res.message || `Đã xóa mềm toàn bộ nhật ký ngày ${dateFormatted}.`, 'success');
    await reloadUserLogs();
  } catch (err) {
    alert('Lỗi khi xóa nhật ký theo ngày: ' + err.message);
  }
}
window.deleteDayLogs = deleteDayLogs;

export function toggleBatchSelectMode(forceState) {
  _batchSelectMode = typeof forceState === 'boolean' ? forceState : !_batchSelectMode;
  const btn = document.getElementById('btn-toggle-batch-log-mode');
  const bar = document.getElementById('user-logs-batch-action-bar');
  if (btn) {
    if (_batchSelectMode) {
      btn.style.background = '#0284c7';
      btn.style.color = '#ffffff';
      btn.style.borderColor = '#0284c7';
      btn.innerHTML = `<i data-lucide="check-square" class="lucide-sm"></i> Đang chọn (${_selectedLogIds.size})`;
    } else {
      btn.style.background = '#f8fafc';
      btn.style.color = '#334155';
      btn.style.borderColor = '#cbd5e1';
      btn.innerHTML = `<i data-lucide="check-square" class="lucide-sm" style="color:#0284c7;"></i> Chọn nhiều`;
    }
  }
  if (bar) bar.style.display = _batchSelectMode ? 'flex' : 'none';
  updateBatchSelectionUI();
  _renderLogPage();
}
window.toggleBatchSelectMode = toggleBatchSelectMode;

export function toggleLogSelection(logId, isChecked) {
  if (isChecked) _selectedLogIds.add(logId);
  else _selectedLogIds.delete(logId);
  updateBatchSelectionUI();
}
window.toggleLogSelection = toggleLogSelection;

export function toggleSelectAllDay(dateStr, isChecked) {
  document.querySelectorAll(`.log-cb-day-${CSS.escape(dateStr)}`).forEach(cb => {
    cb.checked = isChecked;
    const id = parseInt(cb.value, 10);
    if (id) {
      if (isChecked) _selectedLogIds.add(id);
      else _selectedLogIds.delete(id);
    }
  });
  updateBatchSelectionUI();
}
window.toggleSelectAllDay = toggleSelectAllDay;

export function clearAllLogSelection() {
  _selectedLogIds.clear();
  document.querySelectorAll('.log-item-checkbox').forEach(cb => { cb.checked = false; });
  document.querySelectorAll('.log-day-select-all').forEach(cb => { cb.checked = false; });
  updateBatchSelectionUI();
}
window.clearAllLogSelection = clearAllLogSelection;

function updateBatchSelectionUI() {
  const count = _selectedLogIds.size;
  const countEl = document.getElementById('user-logs-selected-count');
  const btnDelCount = document.getElementById('user-logs-btn-del-count');
  const delBtn = document.getElementById('btn-delete-batch-selected');
  const toggleBtn = document.getElementById('btn-toggle-batch-log-mode');
  if (countEl) countEl.textContent = count;
  if (btnDelCount) btnDelCount.textContent = count;
  if (toggleBtn && _batchSelectMode) {
    toggleBtn.innerHTML = `<i data-lucide="check-square" class="lucide-sm"></i> Đang chọn (${count})`;
  }
  if (delBtn) {
    delBtn.disabled = count === 0;
    delBtn.style.opacity = count === 0 ? '0.5' : '1';
    delBtn.style.cursor = count === 0 ? 'not-allowed' : 'pointer';
  }
}

export async function deleteSelectedBatchLogs() {
  const count = _selectedLogIds.size;
  if (count === 0) {
    toast('Vui lòng chọn ít nhất 1 nhật ký để xóa.', 'info');
    return;
  }
  const confirmed = confirm(`Bạn có chắc chắn muốn xóa mềm ${count} nhật ký đã chọn?\n(Dữ liệu có thể được xem và khôi phục lại tại mục Lịch sử biến động)`);
  if (!confirmed) return;

  try {
    const res = await api('/plants/logs/batch-delete', {
      method: 'POST',
      body: JSON.stringify({ log_ids: Array.from(_selectedLogIds) })
    });
    toast(res.message || `Đã xóa mềm ${count} nhật ký thành công.`, 'success');
    _selectedLogIds.clear();
    toggleBatchSelectMode(false);
    await reloadUserLogs();
  } catch (err) {
    alert('Lỗi khi xóa hàng loạt: ' + err.message);
  }
}
window.deleteSelectedBatchLogs = deleteSelectedBatchLogs;

export function openSelectiveDeleteModal() {
  window.PBLogsSelectiveDelete.openSelectiveDeleteModal(esc, api);
}
window.openSelectiveDeleteModal = openSelectiveDeleteModal;

export function closeSelectiveDeleteModal() {
  window.PBLogsSelectiveDelete.closeSelectiveDeleteModal();
}
window.closeSelectiveDeleteModal = closeSelectiveDeleteModal;

export function onModalDelFarmChange() {
  window.PBLogsSelectiveDelete.onModalDelFarmChange(esc, api);
}
window.onModalDelFarmChange = onModalDelFarmChange;

export function onModalDelDateModeChange() {
  window.PBLogsSelectiveDelete.onModalDelDateModeChange(api);
}
window.onModalDelDateModeChange = onModalDelDateModeChange;

export function previewSelectiveDelete() {
  window.PBLogsSelectiveDelete.previewSelectiveDelete(api);
}
window.previewSelectiveDelete = previewSelectiveDelete;

export async function executeSelectiveDelete() {
  await window.PBLogsSelectiveDelete.executeSelectiveDelete({ api, toast, reloadUserLogs });
}
window.executeSelectiveDelete = executeSelectiveDelete;

function mergeLogsIntoCache(incomingLogs) {
  const existing = Array.isArray(_logsCache) ? _logsCache : [];
  const byKey = new Map();
  const keyOf = (l) => (l && l.id != null) ? `id_${l.id}` : `tmp_${l?.plant_id}_${l?.log_date}_${l?.log_type}_${l?.created_at}`;
  existing.forEach(l => { if (l) byKey.set(keyOf(l), l); });
  (incomingLogs || []).forEach(l => {
    if (!l) return;
    const k = keyOf(l);
    const prev = byKey.get(k);
    byKey.set(k, prev ? { ...prev, ...l } : l);
  });
  setLogsCache(enrichLogsWithFruitAuditChain(Array.from(byKey.values())));
}

export function updateUserExportMatchSummary() {
  return window.PBLogsExportModal.updateUserExportMatchSummary(_logsCache);
}
window.updateUserExportMatchSummary = updateUserExportMatchSummary;

export async function openUserExportLogsModal(defaultMode, presetFarmId, presetPlantId, presetPlantObj) {
  return window.PBLogsExportModal.openUserExportLogsModal({
    defaultMode,
    presetFarmId,
    presetPlantId,
    presetPlantObj,
    getLogsCache,
    getFarmsCache,
    getPlantsCache,
    mergeLogsIntoCache,
    api,
    esc,
    rbac: typeof getCurrentUserRbac === 'function' ? getCurrentUserRbac() : { isFinanceRedacted: false }
  });
}
window.openUserExportLogsModal = openUserExportLogsModal;

export function closeUserExportLogsModal() {
  const modal = document.getElementById('user-export-logs-modal');
  if (modal) modal.style.display = 'none';
}
window.closeUserExportLogsModal = closeUserExportLogsModal;

export function onModalExportFarmChange() {
  const rbac = typeof getCurrentUserRbac === 'function' ? getCurrentUserRbac() : { isFinanceRedacted: false };
  window.PBLogsExportModal.onModalExportFarmChange({ esc, getPlantsCache, rbac });
}
window.onModalExportFarmChange = onModalExportFarmChange;

export function applyUserExportPeriodPreset(preset) {
  const fromEl = document.getElementById('modal-export-date-from');
  const toEl = document.getElementById('modal-export-date-to');
  if (!fromEl || !toEl) return;
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const pad = n => String(n).padStart(2, '0');
  if (preset === 'month') {
    const last = new Date(y, m + 1, 0).getDate();
    fromEl.value = `${y}-${pad(m + 1)}-01`;
    toEl.value = `${y}-${pad(m + 1)}-${pad(last)}`;
  } else if (preset === 'quarter') {
    const qStart = Math.floor(m / 3) * 3;
    const qEnd = qStart + 2;
    const last = new Date(y, qEnd + 1, 0).getDate();
    fromEl.value = `${y}-${pad(qStart + 1)}-01`;
    toEl.value = `${y}-${pad(qEnd + 1)}-${pad(last)}`;
  } else if (preset === 'year') {
    fromEl.value = `${y}-01-01`;
    toEl.value = `${y}-12-31`;
  }
  if (typeof window.updateUserExportMatchSummary === 'function') window.updateUserExportMatchSummary();
}
window.applyUserExportPeriodPreset = applyUserExportPeriodPreset;

export function toggleAllUserExportCats(select) {
  document.querySelectorAll('input[name="user_export_cat"]').forEach(cb => { cb.checked = select; });
  updateUserExportMatchSummary();
}
window.toggleAllUserExportCats = toggleAllUserExportCats;

export function selectUserExportPreset(preset) {
  document.querySelectorAll('input[name="user_export_cat"]').forEach(cb => {
    if (preset === 'all') cb.checked = true;
    else if (preset === 'none') cb.checked = false;
    else if (preset === 'fruit_audit') cb.checked = (cb.value === 'Kiểm toán quả' || cb.value === 'Thu hoạch');
    else if (preset === 'phi_safety') cb.checked = (cb.value === 'Phun thuốc' || cb.value === 'Bón phân' || cb.value === 'Bệnh cây');
  });
  updateUserExportMatchSummary();
}
window.selectUserExportPreset = selectUserExportPreset;

function formatLogDetailsText(log) {
  if (window.PBLogsFmt && typeof window.PBLogsFmt.formatLogDetailsText === 'function') {
    return window.PBLogsFmt.formatLogDetailsText(log);
  }
  return _formatLaborSummary(log && log.details);
}

export function exportLogsToCsv(logs, filename = 'NhatKyCanhTac.csv', meta = {}) {
  if (!Array.isArray(logs) || logs.length === 0) {
    toast('Không có nhật ký canh tác nào để xuất file.', 'warning');
    return;
  }
  const tr = (txt) => {
    if (window.PlantBookI18n && typeof window.PlantBookI18n.translateDynamicTerm === 'function') {
      const lang = window.PlantBookI18n.getLanguage ? window.PlantBookI18n.getLanguage() : 'vi';
      if (lang && lang !== 'vi') return window.PlantBookI18n.translateDynamicTerm(String(txt), lang);
    }
    return String(txt);
  };
  const stdLabel = meta.standardLabel || 'VietGAP (TCVN 11892-1:2017) · GlobalG.A.P. (IFA v6.0) · ISO 22005:2007';
  const rbac = typeof getCurrentUserRbac === 'function' ? getCurrentUserRbac() : { isFinanceRedacted: false };
  const showFinance = !rbac.isFinanceRedacted && meta.includeFinance !== false;

  const headers = [
    'STT', 'Tiêu Chuẩn Hồ Sơ', 'Ngày Canh Tác', 'Mã PUC / Lô Trồng', 'Mã Cây',
    'Loại Cây', 'Giống Cây', 'Trang Trại', 'Hoạt Động Canh Tác',
    'Chi Tiết Kỹ Thuật (Vật tư, Hoạt chất, PHI, Kiểm toán quả)',
    'Trạng Thái Tuân Thủ PHI', 'Thiết Bị & Mã Lô Thu Hoạch',
    ...(showFinance ? ['Đơn Giá (VNĐ)', 'Thành Tiền (VNĐ)'] : []),
    'Người Thực Hiện', 'Chữ Ký SHA-256', 'Ghi Chú Bổ Sung', 'Hình Ảnh / Video Bằng Chứng'
  ].map(tr);

  function escapeCsvCell(val) {
    if (val === null || val === undefined) return '""';
    let raw = String(val);
    if (/^[=+\-@\t\r]/.test(raw)) raw = "'" + raw;
    return `"${raw.replace(/"/g, '""')}"`;
  }

  const rows = [headers.map(escapeCsvCell).join(',')];
  logs.forEach((log, index) => {
    const detailsStr = tr(formatLogDetailsText(log));
    const mediaUrls = (log.media_urls && Array.isArray(log.media_urls)) ? log.media_urls.map(m => m.url || m).join('; ') : '';
    const d = log.details || {};
    const unitPrice = d.unit_price || d.package_price || '';
    const totalCost = d.total_cost || d.cost || log.cost || '';
    const equipBatch = [log.equipment_used, log.batch_code].filter(Boolean).join(' · ');
    const operatorStr = log.operator_name || log.creator_name || d.operator_name || 'Kỹ thuật viên trang trại';
    const pucPlotStr = [log.puc_code || log.farm_puc_code, log.plot_code || log.plot_name].filter(Boolean).join(' / ');
    const isPhiViol = Boolean(log.is_phi_violation || d.is_phi_violation);
    const phiUntil = d.phi_until_date || log.phi_until_date || null;
    const logYmd = toLocalYmd(log.log_date || log.created_at);
    const phiStatus = isPhiViol ? 'VI PHẠM PHI' : (phiUntil && logYmd && logYmd <= String(phiUntil).slice(0, 10) ? 'Đang cách ly PHI' : 'An toàn PHI');
    const dateStr = log.log_date ? new Date(log.log_date).toLocaleDateString('vi-VN') : '';

    const row = [
      index + 1, stdLabel, dateStr, pucPlotStr,
      log.tree_code || log.plant_id || 'Toàn vườn',
      tr(log.plant_type || ''), log.plant_variety || '', log.farm_name || '',
      tr(log.log_type || ''), detailsStr, phiStatus, equipBatch,
      ...(showFinance ? [unitPrice, totalCost] : []),
      operatorStr, log.record_hash || '', log.note || '', mediaUrls
    ];
    rows.push(row.map(escapeCsvCell).join(','));
  });

  const csvContent = '\uFEFF' + rows.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  toast(`Đã xuất ${logs.length} dòng nhật ký ra file Excel thành công!`, 'success');
}
window.exportLogsToCsv = exportLogsToCsv;

export function exportUserFilteredLogsCsv() {
  openUserExportLogsModal('csv');
}
window.exportUserFilteredLogsCsv = exportUserFilteredLogsCsv;

export async function executeUserExport(mode = 'csv') {
  const farmId = document.getElementById('modal-export-farm')?.value || 'all';
  const plantId = document.getElementById('modal-export-plant')?.value || 'all';
  const plotId = document.getElementById('modal-export-plot-id')?.value || 'all';
  const plantTypeFilter = document.getElementById('modal-export-plant-type')?.value || 'all';
  const treeCodeFrom = (document.getElementById('modal-export-tree-from')?.value || '').trim();
  const treeCodeTo = (document.getElementById('modal-export-tree-to')?.value || '').trim();
  const includeFinanceEl = document.getElementById('modal-export-include-finance');
  const includeFinance = includeFinanceEl ? includeFinanceEl.checked : true;
  const fromDate = document.getElementById('modal-export-date-from')?.value || '';
  const toDate = document.getElementById('modal-export-date-to')?.value || '';
  const stdCode = document.getElementById('modal-export-standard')?.value || 'vietgap_globalgap_iso';
  const stdMap = {
    vietgap: 'VietGAP (TCVN 11892-1:2017)',
    globalgap_gacc: 'GlobalG.A.P. IFA v6.0 · Nghị định thư GACC',
    vietgap_globalgap_iso: 'VietGAP (TCVN 11892-1:2017) · GlobalG.A.P. (IFA v6.0) · ISO 22005:2007'
  };
  const standardLabel = stdMap[stdCode] || stdMap.vietgap_globalgap_iso;

  const checkedCats = [];
  document.querySelectorAll('input[name="user_export_cat"]:checked').forEach(cb => checkedCats.push(cb.value));
  if (checkedCats.length === 0) {
    alert('Vui lòng chọn ít nhất một hạng mục hoạt động để xuất.');
    return;
  }

  const preOpenedWin = (mode === 'print' || mode === 'save_pdf') ? window.open('', '_blank') : null;

  let allLogs = enrichLogsWithFruitAuditChain([..._logsCache]);
  try {
    const qParts = [];
    if (farmId !== 'all') qParts.push(`farm_id=${encodeURIComponent(farmId)}`);
    if (plantId !== 'all') qParts.push(`plant_id=${encodeURIComponent(plantId)}`);
    if (plotId !== 'all') qParts.push(`plot_id=${encodeURIComponent(plotId)}`);
    if (plantTypeFilter !== 'all') qParts.push(`plant_type=${encodeURIComponent(plantTypeFilter)}`);
    if (treeCodeFrom) qParts.push(`tree_code_from=${encodeURIComponent(treeCodeFrom)}`);
    if (treeCodeTo) qParts.push(`tree_code_to=${encodeURIComponent(treeCodeTo)}`);
    if (fromDate) qParts.push(`date_from=${encodeURIComponent(fromDate)}`);
    if (toDate) qParts.push(`date_to=${encodeURIComponent(toDate)}`);
    qParts.push(`include_finance=${includeFinance ? 'true' : 'false'}`);
    const reportRes = await api(`/plants/reports/query?${qParts.join('&')}`).catch(() => null);
    if (reportRes && Array.isArray(reportRes.rows)) {
      allLogs = enrichLogsWithFruitAuditChain(reportRes.rows);
    } else {
      const freshRes = await api('/plants/logs/recent?days=all');
      if (Array.isArray(freshRes) && freshRes.length > 0) {
        mergeLogsIntoCache(freshRes);
        allLogs = [..._logsCache];
      }
    }
  } catch (err) {
    console.warn('Fallback to local logs cache:', err);
  }

  let filtered = [...allLogs];
  if (farmId !== 'all') filtered = filtered.filter(l => String(l.farm_id) === String(farmId));
  if (plantId !== 'all') filtered = filtered.filter(l => String(l.plant_id) === String(plantId));
  if (plotId !== 'all') filtered = filtered.filter(l => String(l.plot_id) === String(plotId));
  if (plantTypeFilter !== 'all') filtered = filtered.filter(l => String(l.plant_type || '').toLowerCase() === String(plantTypeFilter).toLowerCase());
  if (fromDate) filtered = filtered.filter(l => { const d = toLocalYmd(l.log_date || l.created_at); return d && d >= fromDate; });
  if (toDate) filtered = filtered.filter(l => { const d = toLocalYmd(l.log_date || l.created_at); return d && d <= toDate; });
  if (checkedCats.length > 0) filtered = filtered.filter(l => matchesUserLogCategory(checkedCats, l));
  filtered.sort((a, b) => new Date(a.log_date) - new Date(b.log_date));

  if (filtered.length === 0) {
    if (preOpenedWin && !preOpenedWin.closed) preOpenedWin.close();
    alert('Không tìm thấy nhật ký canh tác nào khớp với các tiêu chí lọc đã chọn.');
    return;
  }

  const customTitle = (document.getElementById('modal-export-report-title')?.value || '').trim()
    || 'SỔ NHẬT KÝ CANH TÁC & KIỂM ĐỊNH CHẤT LƯỢNG CÂY TRỒNG';
  closeUserExportLogsModal();

  const farmSel = document.getElementById('modal-export-farm');
  const selectedFarmOpt = (farmSel && farmSel.options && farmSel.selectedIndex >= 0) ? farmSel.options[farmSel.selectedIndex] : null;
  const farmName = selectedFarmOpt ? selectedFarmOpt.text : 'NongTrang';
  const cleanFarmName = farmName.replace(/[^a-zA-Z0-9_\u00C0-\u024F\u1E00-\u1EFF]/g, '_');
  const dateSuffix = toLocalYmd(new Date());

  if (mode === 'csv') {
    exportLogsToCsv(filtered, `So_Nhat_Ky_VietGAP_GlobalGAP_${cleanFarmName}_${dateSuffix}.csv`, { standardLabel, includeFinance });
    return;
  }

  const metaPayload = {
    title: customTitle,
    farmId,
    plantId,
    plotId,
    plantType: plantTypeFilter,
    farmName: farmName === 'Tất cả trang trại' ? 'Toàn bộ trang trại' : farmName,
    fromDate,
    toDate,
    totalLogs: filtered.length,
    standardCode: stdCode,
    standardLabel,
    includeFinance,
    categories: checkedCats,
    categoriesLabel: checkedCats.map(c => c === 'Nhân công' ? 'Thuê nhân công' : c).join(', ')
  };
  if (mode === 'save_pdf') {
    const htmlDoc = window.PBLogsPrint.buildPrintableVietGapReportHtml(filtered, metaPayload, { esc, formatLogDetailsText });
    const saved = await saveReportToAppLibrary({
      title: customTitle,
      farm_id: farmId,
      plant_id: plantId,
      standard_code: stdCode,
      standard_label: standardLabel,
      categories: checkedCats,
      from_date: fromDate,
      to_date: toDate,
      total_logs: filtered.length,
      report_html: htmlDoc,
      report_meta: metaPayload
    });
    metaPayload.savedReportId = saved?.id || null;
    metaPayload.autoPrint = true;
  }
  openPrintableVietGapReport(filtered, { ...metaPayload, preOpenedWin });
}
window.executeUserExport = executeUserExport;

export function openPrintableVietGapReport(logs, meta = {}) {
  const printWindow = (meta && meta.preOpenedWin && !meta.preOpenedWin.closed)
    ? meta.preOpenedWin
    : window.open('', '_blank');
  if (!printWindow) {
    alert('Trình duyệt đang chặn cửa sổ pop-up. Vui lòng cho phép mở pop-up để xem bản in báo cáo.');
    return;
  }
  const htmlDoc = window.PBLogsPrint.buildPrintableVietGapReportHtml(logs, meta, { esc, formatLogDetailsText });
  printWindow.document.open();
  printWindow.document.write(htmlDoc);
  printWindow.document.close();
  if (meta.autoPrint) {
    setTimeout(() => { try { printWindow.print(); } catch (_) {} }, 300);
  }
}
window.openPrintableVietGapReport = openPrintableVietGapReport;

export async function refreshReportLibraryBadge() {
  return window.PBLogsReportLib.refreshReportLibraryBadge(api);
}
window.refreshReportLibraryBadge = refreshReportLibraryBadge;

export async function saveReportToAppLibrary(payload) {
  return window.PBLogsReportLib.saveReportToAppLibrary(payload, { api, toast });
}
window.saveReportToAppLibrary = saveReportToAppLibrary;

export async function renameReportInAppLibrary(id, newTitle) {
  return window.PBLogsReportLib.renameReportInAppLibrary(id, newTitle, { api, toast });
}
window.renameReportInAppLibrary = renameReportInAppLibrary;

export function renderUserReportLibraryList() {
  return window.PBLogsReportLib.renderUserReportLibraryList({ api, toast, esc });
}
window.renderUserReportLibraryList = renderUserReportLibraryList;

export async function openUserReportLibraryModal() {
  return window.PBLogsReportLib.openUserReportLibraryModal({ api, toast, esc });
}
window.openUserReportLibraryModal = openUserReportLibraryModal;

export function closeUserReportLibraryModal() {
  return window.PBLogsReportLib.closeUserReportLibraryModal();
}
window.closeUserReportLibraryModal = closeUserReportLibraryModal;

export async function promptRenameSavedReport(id) {
  return window.PBLogsReportLib.promptRenameSavedReport(id, { api, toast, esc });
}
window.promptRenameSavedReport = promptRenameSavedReport;

export async function openSavedReportFromLibrary(id, autoPrint = false) {
  return window.PBLogsReportLib.openSavedReportFromLibrary(id, autoPrint, { api, toast, esc });
}
window.openSavedReportFromLibrary = openSavedReportFromLibrary;

export async function deleteSavedReportFromLibrary(id) {
  return window.PBLogsReportLib.deleteSavedReportFromLibrary(id, { api, toast, esc });
}
window.deleteSavedReportFromLibrary = deleteSavedReportFromLibrary;
