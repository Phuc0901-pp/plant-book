import { api, getCurrentUserRbac } from './core/api.js';
import { toast, esc } from './core/utils.js';

let currentCategoryFilter = 'all';
let currentStockStatusFilter = 'all';
let currentSearchQuery = '';
let currentPeriodFilter = 'day';
let cachedSupplies = [];
let currentSuppliesPage = 1;
const suppliesPageSize = 20;

let currentCockpitFarmId = 'all';
let currentCockpitYear = 'all';

let currentUsageLogPage = 1;
const usageLogPageSize = 20;
let cachedUsageLogs = [];
let pendingBatchDeleteTimer = null;

function isRedactedUser() {
  try {
    const rbac = getCurrentUserRbac();
    return Boolean(window._isFinanceRedactedForCurrentUser || (rbac && rbac.isFinanceRedacted));
  } catch (_) {
    return false;
  }
}

function formatVND(amount) {
  return window.PBSuppliesFmt.formatVND(amount, isRedactedUser());
}

function getCategoryBadge(category) {
  return window.PBSuppliesFmt.getCategoryBadge(category);
}

export function normalizeSupplyCategory(cat, name = '') {
  return window.PBSuppliesFmt.normalizeSupplyCategory(cat, name);
}

export function normalizePackageUnit(rawUnit) {
  return window.PBSuppliesFmt.normalizePackageUnit(rawUnit);
}

export async function populateCockpitFarms() {
  const farmSelect = document.getElementById('supplies-cockpit-farm');
  const yearSelect = document.getElementById('supplies-cockpit-year');
  if (yearSelect && yearSelect.value) currentCockpitYear = yearSelect.value;
  if (!farmSelect) return;

  let farms = (typeof window.getFarmsCache === 'function' ? window.getFarmsCache() : window._allFarmsCache) || [];
  if (farms.length === 0) {
    try {
      farms = await api('/farms');
      window._allFarmsCache = farms;
    } catch (_) {}
  }

  if (farms && farms.length > 0 && farmSelect.options.length <= 1) {
    const curVal = farmSelect.value || currentCockpitFarmId;
    farmSelect.innerHTML = '<option value="all">Tất cả trang trại</option>' +
      farms.map(f => `<option value="${f.id}" ${String(f.id) === String(curVal) ? 'selected' : ''}>${esc(f.name)}</option>`).join('');
    if (curVal && curVal !== 'all') farmSelect.value = curVal;
  }

  const farmName = farmSelect.selectedIndex > 0 ? farmSelect.options[farmSelect.selectedIndex].text : 'Tất cả trang trại';
  const yearText = yearSelect && yearSelect.value !== 'all' ? `Năm ${yearSelect.value}` : 'Tất cả các năm';
  const scopeStock = document.getElementById('erp-scope-text-stock');
  if (scopeStock) scopeStock.textContent = `Phân bổ: ${farmName} · ${yearText}`;
}
window.populateCockpitFarms = populateCockpitFarms;

export function onSuppliesCockpitFilterChange() {
  const farmSelect = document.getElementById('supplies-cockpit-farm');
  const yearSelect = document.getElementById('supplies-cockpit-year');
  if (farmSelect) currentCockpitFarmId = farmSelect.value;
  if (yearSelect) currentCockpitYear = yearSelect.value;

  const farmName = farmSelect && farmSelect.selectedIndex > 0 ? farmSelect.options[farmSelect.selectedIndex].text : 'Tất cả trang trại';
  const yearText = yearSelect && yearSelect.value !== 'all' ? `Năm ${yearSelect.value}` : 'Tất cả các năm';
  const scopeStock = document.getElementById('erp-scope-text-stock');
  if (scopeStock) scopeStock.textContent = `Phân bổ: ${farmName} · ${yearText}`;

  loadSupplies();
}
window.onSuppliesCockpitFilterChange = onSuppliesCockpitFilterChange;

export function applySuppliesRoleArchitecture() {
  const rbac = getCurrentUserRbac();
  if (rbac && window.PBSuppliesRole) {
    window.PBSuppliesRole.applySuppliesRoleArchitecture(rbac);
  }
}
window.applySuppliesRoleArchitecture = applySuppliesRoleArchitecture;

export function autoCalculateSupplyUnits() {
  if (window.PBSuppliesForm) {
    window.PBSuppliesForm.autoCalculateSupplyUnits(formatVND);
  }
}

export async function uploadSupplyImage(fileInput) {
  const file = fileInput?.files[0];
  if (!file) return;
  const btnText = document.getElementById('sp-upload-btn-text');
  if (btnText) btnText.textContent = 'Đang tải...';
  try {
    const formData = new FormData();
    formData.append('file', file);
    const data = await api('/supplies/upload-image', { method: 'POST', body: formData, isFormData: true });
    setSupplyImagePreview(data.url);
    toast('Đã tải ảnh bao bì thành công!');
  } catch (err) {
    toast('Lỗi tải ảnh: ' + err.message, 'error');
  } finally {
    if (btnText) btnText.textContent = 'Tải ảnh bao bì...';
  }
}
window.uploadSupplyImage = uploadSupplyImage;

export function setSupplyImagePreview(url) {
  if (window.PBSuppliesForm) window.PBSuppliesForm.setSupplyImagePreview(url);
}

export function removeSupplyImage() {
  setSupplyImagePreview('');
  const fileInput = document.getElementById('sp-image-file');
  if (fileInput) fileInput.value = '';
}
window.removeSupplyImage = removeSupplyImage;

function applySuppliesFilters(supplies) {
  if (!supplies || !Array.isArray(supplies)) return [];
  return supplies.filter(sp => {
    const isPermanent = sp.category === 'Tiền nước' || sp.category === 'Nhân công';
    const stock = parseFloat(sp.stock_quantity) || 0;
    const pkgQty = parseFloat(sp.package_qty) || 1;
    if (currentStockStatusFilter === 'in_stock' && (isPermanent || stock < 0.2 * pkgQty)) return false;
    if (currentStockStatusFilter === 'low_stock' && (isPermanent || stock <= 0 || stock >= 0.2 * pkgQty)) return false;
    if (currentStockStatusFilter === 'out_of_stock' && (isPermanent || stock > 0)) return false;
    if (currentStockStatusFilter === 'infinite' && !isPermanent) return false;

    if (currentSearchQuery) {
      const q = currentSearchQuery.toLowerCase().trim();
      const sku = `VT-${String(sp.id).padStart(3, '0')}`.toLowerCase();
      const hay = [sku, sp.name, sp.category, sp.active_ingredient, sp.note].map(v => (v || '').toLowerCase());
      if (!hay.some(v => v.includes(q))) return false;
    }
    return true;
  });
}

function handleBatchExport(selectedIds) {
  const idSet = new Set(selectedIds.map(String));
  const rows = (cachedSupplies || []).filter(s => idSet.has(String(s.id)));
  if (!rows.length || !window.PBSuppliesBatch) return;
  window.PBSuppliesBatch.exportSuppliesCsv(rows, isRedactedUser());
  toast(`Đã xuất ${rows.length} vật tư ra tệp CSV!`);
}

async function commitBatchDeleteIds(ids) {
  for (const id of ids) {
    await api(`/supplies/${id}`, { method: 'DELETE' });
  }
  toast(`Đã xóa ${ids.length} vật tư thành công!`);
  loadSupplies();
  loadSuppliesAnalytics();
  if (typeof window.refreshCareSuppliesDropdowns === 'function') {
    window.refreshCareSuppliesDropdowns(true);
  }
}

async function handleBatchDelete(selectedIds) {
  if (!selectedIds || !selectedIds.length) return;
  if (!confirm(`Bạn có chắc chắn muốn xóa ${selectedIds.length} vật tư đã chọn?`)) return;

  const idSet = new Set(selectedIds.map(String));
  const previousSupplies = cachedSupplies.slice();
  cachedSupplies = cachedSupplies.filter(s => !idSet.has(String(s.id)));
  if (window.PBSuppliesBatch) window.PBSuppliesBatch.clearSupplySelection();
  renderSuppliesTable(applySuppliesFilters(cachedSupplies));

  if (window.LucianBulk178 && typeof window.LucianBulk178.showUndo === 'function' && window.PBSuppliesBatch) {
    if (pendingBatchDeleteTimer) {
      clearTimeout(pendingBatchDeleteTimer);
      pendingBatchDeleteTimer = null;
    }
    pendingBatchDeleteTimer = setTimeout(async () => {
      pendingBatchDeleteTimer = null;
      try {
        await commitBatchDeleteIds(selectedIds);
      } catch (err) {
        toast('Lỗi xóa hàng loạt: ' + err.message, 'error');
        loadSupplies();
      }
    }, 5500);
    window.PBSuppliesBatch.showBatchUndo(`Đã xóa ${selectedIds.length} vật tư`, () => {
      if (pendingBatchDeleteTimer) {
        clearTimeout(pendingBatchDeleteTimer);
        pendingBatchDeleteTimer = null;
      }
      cachedSupplies = previousSupplies;
      renderSuppliesTable(applySuppliesFilters(cachedSupplies));
      toast('Đã hoàn tác thao tác xóa vật tư!', 'info');
    });
    return;
  }

  try {
    await commitBatchDeleteIds(selectedIds);
  } catch (err) {
    cachedSupplies = previousSupplies;
    renderSuppliesTable(applySuppliesFilters(cachedSupplies));
    toast('Lỗi xóa hàng loạt: ' + err.message, 'error');
  }
}

export function renderSuppliesTable(supplies) {
  const rbac = getCurrentUserRbac();
  if (window.PBSuppliesTable) {
    window.PBSuppliesTable.renderSuppliesTable(supplies, {
      rbac,
      isFinanceRedacted: isRedactedUser(),
      formatVND,
      esc,
      page: currentSuppliesPage,
      pageSize: suppliesPageSize,
      onPageChange: (nextPage) => {
        currentSuppliesPage = nextPage;
        renderSuppliesTable(applySuppliesFilters(cachedSupplies));
      },
      onOpenSupplyModal: (id) => openSupplyModal(id || null),
      onOpenRestockModal: (id) => openRestockModal(id || null),
      onOpenLedgerModal: (id) => openStockLedgerModal(id),
      onDeleteSupply: (id) => deleteSupply(id),
      onOpenLightbox: (url, type) => {
        if (typeof window.openLightbox === 'function') window.openLightbox(url, type);
      },
      onExportSelected: handleBatchExport,
      onBatchDelete: handleBatchDelete
    });
  }
}

export async function loadSupplies() {
  const tbody = document.getElementById('supplies-table-body');
  if (!tbody) return;
  applySuppliesRoleArchitecture();
  await populateCockpitFarms();

  try {
    const params = new URLSearchParams();
    if (currentCategoryFilter !== 'all') params.append('category', currentCategoryFilter);
    if (currentCockpitFarmId && currentCockpitFarmId !== 'all') params.append('farm_id', currentCockpitFarmId);

    cachedSupplies = await api(`/supplies?${params.toString()}`);
    if (window.PBSuppliesBatch) window.PBSuppliesBatch.pruneSelection(cachedSupplies);
    currentSuppliesPage = 1;
    renderSuppliesTable(applySuppliesFilters(cachedSupplies));

    await updateSuppliesProfitCockpit();
    if (typeof window.loadExecutiveBiAnalytics === 'function') {
      window.loadExecutiveBiAnalytics(currentCockpitFarmId, currentCockpitYear);
    }
  } catch (err) {
    console.error('Error loading supplies:', err);
    tbody.innerHTML = `<tr><td colspan="7" class="empty-state" style="color:red;">Lỗi tải dữ liệu vật tư: ${esc(err.message)}</td></tr>`;
  }
}

export function filterSupplyCategory(cat) {
  currentCategoryFilter = cat;
  currentSuppliesPage = 1;
  document.querySelectorAll('.cat-filter-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.cat === cat);
  });
  loadSupplies();
}

export function filterSupplyStockStatus(status) {
  currentStockStatusFilter = status;
  currentSuppliesPage = 1;
  renderSuppliesTable(applySuppliesFilters(cachedSupplies));
}

export function onSupplySearchInput(query) {
  currentSearchQuery = query;
  currentSuppliesPage = 1;
  renderSuppliesTable(applySuppliesFilters(cachedSupplies));
}

export async function updateSuppliesProfitCockpit() {
  const rbac = getCurrentUserRbac();
  const isFinanceRedacted = isRedactedUser();
  const farmSelect = document.getElementById('supplies-cockpit-farm');
  const yearSelect = document.getElementById('supplies-cockpit-year');
  if (farmSelect && farmSelect.value) currentCockpitFarmId = farmSelect.value;
  if (yearSelect && yearSelect.value) currentCockpitYear = yearSelect.value;

  try {
    const params = new URLSearchParams();
    if (currentCockpitFarmId && currentCockpitFarmId !== 'all') params.append('farm_id', currentCockpitFarmId);
    if (currentCockpitYear && currentCockpitYear !== 'all') params.append('year', currentCockpitYear);

    let data = null;
    try {
      data = await api(`/supplies/profit-overview?${params.toString()}`);
    } catch (apiErr) {
      console.warn('API profit-overview error, switching to client fallback:', apiErr);
    }

    if (!data && window.PBSuppliesCockpit) {
      data = window.PBSuppliesCockpit.buildEmptyOverview(isFinanceRedacted, cachedSupplies);
    }
    if (data && !isFinanceRedacted && (!data.total_spent || data.total_spent === 0)) {
      if (!Array.isArray(cachedUsageLogs) || cachedUsageLogs.length === 0) {
        try {
          const uLogs = await api('/supplies/usages');
          if (Array.isArray(uLogs)) cachedUsageLogs = uLogs;
        } catch (_) {}
      }
      if (window.PBSuppliesCockpit) {
        data = window.PBSuppliesCockpit.applyFallbackUsageSpent(data, cachedUsageLogs, currentCockpitFarmId, currentCockpitYear);
      }
    }

    if (window.PBSuppliesCockpit && data) {
      window.PBSuppliesCockpit.renderCockpit({
        data,
        cachedSupplies,
        rbac,
        isFinanceRedacted,
        formatVND,
        esc
      });
    }
  } catch (err) {
    console.warn('Lỗi cập nhật ERP Cockpit:', err);
  }

  if (typeof window.refreshIcons === 'function') window.refreshIcons();
  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    try { window.lucide.createIcons(); } catch (_) {}
  }
  if (window.PlantBookI18n && typeof window.PlantBookI18n.applyDomTranslations === 'function') {
    window.PlantBookI18n.applyDomTranslations();
  }
}
window.updateSuppliesProfitCockpit = updateSuppliesProfitCockpit;
window.renderSuppliesCockpitKpi = updateSuppliesProfitCockpit;

export function openSupplyModal(id = null) {
  const modal = document.getElementById('modal-supply');
  const title = document.getElementById('modal-supply-title');
  if (!modal) return;

  const farmSelect = document.getElementById('sp-farm-id');
  if (farmSelect) {
    const farms = (typeof window.getFarmsCache === 'function' ? window.getFarmsCache() : window._allFarmsCache) || [];
    farmSelect.innerHTML = farms.map(f => `<option value="${f.id}">${esc(f.name)}</option>`).join('');
    if (currentCockpitFarmId && currentCockpitFarmId !== 'all') farmSelect.value = currentCockpitFarmId;
  }

  document.getElementById('sp-id').value = id || '';
  document.getElementById('sp-category').value = 'Bón phân';
  document.getElementById('sp-name').value = '';
  document.getElementById('sp-package-qty').value = '1';
  if (document.getElementById('sp-stock-count')) document.getElementById('sp-stock-count').value = '1';
  document.getElementById('sp-package-unit').value = 'kg';
  document.getElementById('sp-package-price').value = '';
  document.getElementById('sp-note').value = '';
  ['sp-fertilizer-composition', 'sp-phi-days', 'sp-active-ingredient', 'sp-target-pests', 'sp-ai-scan-file'].forEach(fid => {
    const el = document.getElementById(fid);
    if (el) el.value = '';
  });
  setSupplyImagePreview('');
  const saveBtn = document.getElementById('supply-save-btn');
  if (saveBtn) saveBtn.disabled = false;

  if (id) {
    const sp = cachedSupplies.find(item => item.id == id);
    if (sp) {
      if (title) title.innerHTML = '<i data-lucide="edit-3" class="lucide-sm" style="color:var(--green)"></i> Chỉnh sửa vật tư';
      if (farmSelect && sp.farm_id) farmSelect.value = sp.farm_id;
      document.getElementById('sp-category').value = sp.category;
      document.getElementById('sp-name').value = sp.name;
      document.getElementById('sp-package-qty').value = sp.package_qty || 1;
      if (document.getElementById('sp-stock-count')) {
        const pkgQty = parseFloat(sp.package_qty) || 1;
        const currentStock = parseFloat(sp.stock_quantity) || pkgQty;
        document.getElementById('sp-stock-count').value = Math.max(1, Math.round(currentStock / pkgQty));
      }
      document.getElementById('sp-package-unit').value = sp.package_unit || sp.unit || 'kg';
      document.getElementById('sp-package-price').value = sp.package_price || (sp.unit_price * (sp.package_qty || 1));
      document.getElementById('sp-note').value = sp.note || '';
      if (document.getElementById('sp-fertilizer-type')) document.getElementById('sp-fertilizer-type').value = sp.fertilizer_type || 'Phân vô cơ (NPK / Hóa học)';
      if (document.getElementById('sp-fertilizer-composition')) document.getElementById('sp-fertilizer-composition').value = sp.fertilizer_composition || '';
      if (document.getElementById('sp-phi-days')) document.getElementById('sp-phi-days').value = sp.phi_days || '';
      if (document.getElementById('sp-active-ingredient')) document.getElementById('sp-active-ingredient').value = sp.active_ingredient || '';
      if (document.getElementById('sp-target-pests')) document.getElementById('sp-target-pests').value = sp.target_pests || '';
      setSupplyImagePreview(sp.image_url || '');
    }
  } else {
    if (title) title.innerHTML = '<i data-lucide="package" class="lucide-sm" style="color:var(--green)"></i> Khai báo vật tư mới';
    if (document.getElementById('sp-fertilizer-type')) document.getElementById('sp-fertilizer-type').value = 'Phân vô cơ (NPK / Hóa học)';
  }

  autoCalculateSupplyUnits();
  modal.style.display = 'flex';
  if (window.lucide && typeof window.lucide.createIcons === 'function') window.lucide.createIcons();
}

export function closeSupplyModal() {
  const modal = document.getElementById('modal-supply');
  if (modal) modal.style.display = 'none';
}

export async function saveSupply() {
  autoCalculateSupplyUnits();
  const id = document.getElementById('sp-id').value;
  const farm_id = document.getElementById('sp-farm-id')?.value || null;
  const category = document.getElementById('sp-category').value;
  const name = document.getElementById('sp-name').value.trim();
  const package_qty = parseFloat(document.getElementById('sp-package-qty').value) || 1;
  const stock_count = parseFloat(document.getElementById('sp-stock-count')?.value) || 1;
  const package_unit = document.getElementById('sp-package-unit').value;
  const package_price = parseFloat(document.getElementById('sp-package-price').value) || 0;
  const package_size = document.getElementById('sp-package-size').value;
  const unit = document.getElementById('sp-unit').value;
  const unit_price = parseFloat(document.getElementById('sp-unit-price').value) || 0;
  const unit_price_small = parseFloat(document.getElementById('sp-unit-price-small').value) || 0;
  const note = document.getElementById('sp-note').value.trim();
  const image_url = document.getElementById('sp-image-url')?.value || '';
  const fertilizer_type = category === 'Bón phân' ? (document.getElementById('sp-fertilizer-type')?.value || 'Phân vô cơ (NPK / Hóa học)') : null;
  const fertilizer_composition = category === 'Bón phân' ? (document.getElementById('sp-fertilizer-composition')?.value.trim() || null) : null;
  const phi_days = parseInt(document.getElementById('sp-phi-days')?.value, 10) || 0;
  const active_ingredient = document.getElementById('sp-active-ingredient')?.value.trim() || null;
  const target_pests = document.getElementById('sp-target-pests')?.value.trim() || null;

  const isWaterOrLabor = category === 'Tiền nước' || category === 'Nhân công';
  let stock_quantity = isWaterOrLabor ? 999999 : (package_qty * stock_count);
  if (id) {
    const existingSp = cachedSupplies.find(s => s.id == id);
    if (existingSp && existingSp.stock_quantity !== undefined && existingSp.stock_quantity !== null) {
      const origPkgQty = parseFloat(existingSp.package_qty) || 1;
      const origStock = parseFloat(existingSp.stock_quantity) || 0;
      const origStockCount = Math.max(1, Math.round(origStock / origPkgQty));
      if (stock_count === origStockCount && origStock > 0) stock_quantity = origStock;
    }
  }

  if (!name || (!isWaterOrLabor && !package_price)) {
    toast('Vui lòng điền đầy đủ Tên vật tư và Đơn giá!', 'warning');
    return;
  }

  const btn = document.getElementById('supply-save-btn');
  if (btn) btn.disabled = true;

  const payload = {
    farm_id: farm_id ? parseInt(farm_id, 10) : null,
    category, name, package_qty, package_unit, package_price, package_size,
    unit, unit_price, unit_price_small, stock_quantity, note, image_url,
    fertilizer_type, fertilizer_composition, phi_days, active_ingredient, target_pests
  };

  try {
    if (id) {
      await api(`/supplies/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
      toast('Đã cập nhật thông tin vật tư thành công!');
    } else {
      await api('/supplies', { method: 'POST', body: JSON.stringify(payload) });
      toast('Đã khai báo vật tư mới thành công!');
    }
    closeSupplyModal();
    loadSupplies();
    loadSuppliesAnalytics();
    if (typeof window.refreshCareSuppliesDropdowns === 'function') window.refreshCareSuppliesDropdowns(true);
  } catch (err) {
    toast('Lỗi lưu vật tư: ' + err.message, 'error');
  } finally {
    if (btn) btn.disabled = false;
  }
}

export async function deleteSupply(id) {
  if (!confirm('Bạn có chắc chắn muốn xóa vật tư này? Lịch sử tiêu hao liên quan cũng sẽ bị xóa.')) return;
  try {
    await api(`/supplies/${id}`, { method: 'DELETE' });
    toast('Đã xóa vật tư thành công!');
    loadSupplies();
    loadSuppliesAnalytics();
    if (typeof window.refreshCareSuppliesDropdowns === 'function') window.refreshCareSuppliesDropdowns(true);
  } catch (err) {
    toast('Lỗi xóa vật tư: ' + err.message, 'error');
  }
}

export function openRestockModal(id = null) {
  const modal = document.getElementById('modal-restock-supply');
  if (!modal) return;
  if (id === '__NEW__') {
    closeRestockModal();
    openSupplyModal();
    return;
  }
  if (!cachedSupplies || cachedSupplies.length === 0) {
    toast('Chưa có vật tư nào trong kho. Đang mở form khai báo mặt hàng mới...', 'info');
    openSupplyModal();
    return;
  }
  const targetId = id || cachedSupplies[0]?.id;
  const sp = cachedSupplies.find(item => item.id == targetId);
  if (!sp) {
    openSupplyModal();
    return;
  }

  const supplySelect = document.getElementById('restock-supply-select');
  if (supplySelect) {
    supplySelect.innerHTML = cachedSupplies.map(item => `
      <option value="${item.id}" ${item.id == targetId ? 'selected' : ''}>
        ${esc(item.name)} (${esc(item.category)}) — Tồn: ${item.stock_quantity || 0} ${esc(item.unit)}
      </option>
    `).join('') + '<option value="__NEW__">+ Khai báo mặt hàng mới...</option>';
  }

  const farmSelect = document.getElementById('restock-farm-id');
  if (farmSelect) {
    const farms = (typeof window.getFarmsCache === 'function' ? window.getFarmsCache() : window._allFarmsCache) || [];
    farmSelect.innerHTML = farms.map(f => `<option value="${f.id}">${esc(f.name)}</option>`).join('');
    if (sp.farm_id) farmSelect.value = sp.farm_id;
    else if (currentCockpitFarmId && currentCockpitFarmId !== 'all') farmSelect.value = currentCockpitFarmId;
  }

  document.getElementById('restock-supply-id').value = targetId;
  const nameEl = document.getElementById('restock-supply-name');
  if (nameEl) nameEl.textContent = sp.name;
  const specEl = document.getElementById('restock-supply-spec');
  if (specEl) specEl.textContent = `Hạng mục: ${sp.category} • Quy cách: ${sp.package_qty} ${sp.package_unit || sp.unit}`;
  const stockEl = document.getElementById('restock-current-stock');
  if (stockEl) stockEl.textContent = `${sp.stock_quantity || 0} ${sp.unit}`;
  const unitLabel = document.getElementById('restock-unit-label');
  if (unitLabel) unitLabel.textContent = `${sp.package_unit || sp.unit}`;

  document.getElementById('restock-added-qty').value = '10';
  document.getElementById('restock-package-price').value = sp.package_price || '';
  document.getElementById('restock-batch-no').value = '';
  document.getElementById('restock-note').value = '';

  calculateRestockPreview();
  modal.style.display = 'flex';
  if (typeof window.refreshIcons === 'function') window.refreshIcons();
}

export function openStockInModal(id = null) {
  openRestockModal(id);
}
window.openStockInModal = openStockInModal;

export function openAddSupplyModal() {
  openSupplyModal();
}
window.openAddSupplyModal = openAddSupplyModal;

export function closeRestockModal() {
  const modal = document.getElementById('modal-restock-supply');
  if (modal) modal.style.display = 'none';
}

export function calculateRestockPreview() {
  if (window.PBSuppliesForm) {
    window.PBSuppliesForm.calculateRestockPreview(cachedSupplies, formatVND);
  }
}

export async function submitRestockSupply() {
  const id = document.getElementById('restock-supply-id')?.value;
  const farm_id = document.getElementById('restock-farm-id')?.value;
  const addedQty = parseFloat(document.getElementById('restock-added-qty')?.value);
  const newPackagePrice = document.getElementById('restock-package-price')?.value;
  const batchNo = document.getElementById('restock-batch-no')?.value.trim();
  const note = document.getElementById('restock-note')?.value.trim();

  if (!id || isNaN(addedQty) || addedQty <= 0) {
    toast('Vui lòng nhập số lượng nhập thêm hợp lệ (> 0)!', 'warning');
    return;
  }

  const btn = document.getElementById('restock-save-btn');
  if (btn) btn.disabled = true;

  try {
    const res = await api(`/supplies/${id}/restock`, {
      method: 'POST',
      body: JSON.stringify({
        added_qty: addedQty,
        farm_id: farm_id ? parseInt(farm_id, 10) : null,
        new_package_price: newPackagePrice ? parseFloat(newPackagePrice) : null,
        batch_no: batchNo || null,
        note: note || null
      })
    });
    toast(res.message || 'Đã nhập thêm hàng vào kho thành công!');
    closeRestockModal();
    loadSupplies();
    loadSuppliesAnalytics();
    if (typeof window.refreshCareSuppliesDropdowns === 'function') window.refreshCareSuppliesDropdowns(true);
  } catch (err) {
    toast('Lỗi nhập kho: ' + err.message, 'error');
  } finally {
    if (btn) btn.disabled = false;
  }
}

export async function openStockLedgerModal(id) {
  const modal = document.getElementById('modal-stock-ledger');
  const container = document.getElementById('ledger-timeline-container');
  if (!modal) return;
  const sp = cachedSupplies.find(item => item.id == id);
  if (!sp) return;

  const isFinanceRedacted = isRedactedUser();
  if (window.PBSuppliesLedgerModal) {
    window.PBSuppliesLedgerModal.populateLedgerModalHeader(sp, isFinanceRedacted, formatVND, esc);
  }

  modal.style.display = 'flex';
  if (container) {
    container.innerHTML = '<div style="text-align:center; padding:30px; color:#64748b;"><i data-lucide="loader-2" class="lucide-spin lucide-sm"></i> Đang tải dữ liệu biến động thẻ kho...</div>';
    if (window.lucide && typeof window.lucide.createIcons === 'function') window.lucide.createIcons();
  }

  try {
    const usages = await api('/supplies/usages?limit=100');
    const supplyUsages = (usages || []).filter(u => u.supply_id == id);
    if (container && window.PBSuppliesLedgerModal) {
      container.innerHTML = window.PBSuppliesLedgerModal.buildLedgerTimelineHtml(sp, supplyUsages, isFinanceRedacted, formatVND, esc);
      if (window.lucide && typeof window.lucide.createIcons === 'function') window.lucide.createIcons();
    }
  } catch (err) {
    if (container) container.innerHTML = `<div style="color:red; text-align:center; padding:20px;">Lỗi tải dữ liệu thẻ kho: ${esc(err.message)}</div>`;
  }
}

export function closeStockLedgerModal() {
  const modal = document.getElementById('modal-stock-ledger');
  if (modal) modal.style.display = 'none';
}

export function switchSuppliesTab(tab) {
  const map = { manage: 'manage', ledger: 'ledger', monitor: 'monitor' };
  Object.keys(map).forEach(k => {
    const tEl = document.getElementById(`supplies-tab-${k}`);
    const pEl = document.getElementById(`pane-supplies-${k}`);
    if (tEl) tEl.classList.toggle('active', tab === k);
    if (pEl) pEl.style.display = tab === k ? 'block' : 'none';
  });

  if (tab === 'manage') loadSupplies();
  if (tab === 'ledger') loadSupplyUsagesLog();
  if (tab === 'monitor') {
    loadSuppliesAnalytics();
    if (typeof window.loadExecutiveBiAnalytics === 'function') {
      window.loadExecutiveBiAnalytics(currentCockpitFarmId, currentCockpitYear);
    }
  }
  if (window.PlantBookI18n && typeof window.PlantBookI18n.applyDomTranslations === 'function') {
    window.PlantBookI18n.applyDomTranslations();
  }
}

export function switchSuppliesMonitorSubTab(mode) {
  const paneBi = document.getElementById('monitor-subpane-bi');
  const panePeriod = document.getElementById('monitor-subpane-period');
  if (paneBi) paneBi.style.display = (mode === 'bi' || mode === 'both') ? 'block' : 'none';
  if (panePeriod) panePeriod.style.display = (mode === 'period' || mode === 'both') ? 'block' : 'none';

  const setBtnStyle = (id, isActive) => {
    const btn = document.getElementById(id);
    if (!btn) return;
    btn.style.background = isActive ? '#059669' : '#f8fafc';
    btn.style.color = isActive ? '#ffffff' : '#334155';
    btn.style.border = isActive ? 'none' : '1px solid #cbd5e1';
  };
  setBtnStyle('btn-monitor-sub-bi', mode === 'bi');
  setBtnStyle('btn-monitor-sub-period', mode === 'period');
  setBtnStyle('btn-monitor-sub-both', mode === 'both');

  if (mode === 'period' || mode === 'both') loadSuppliesAnalytics();
  if ((mode === 'bi' || mode === 'both') && typeof window.loadExecutiveBiAnalytics === 'function') {
    window.loadExecutiveBiAnalytics(currentCockpitFarmId, currentCockpitYear);
  }
  if (window.PlantBookI18n && typeof window.PlantBookI18n.applyDomTranslations === 'function') {
    window.PlantBookI18n.applyDomTranslations();
  }
}
window.switchSuppliesMonitorSubTab = switchSuppliesMonitorSubTab;

function toIsoDateStr(date) {
  return window.PBSuppliesFmt.toIsoDateStr(date);
}

export function switchSupplyPeriod(period) {
  currentPeriodFilter = period;
  document.querySelectorAll('.period-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.period === period);
  });
  ['day', 'month', 'quarter', 'year'].forEach(p => {
    const el = document.getElementById(`supplies-filter-${p}-wrap`);
    if (el) el.style.display = period === p ? 'flex' : 'none';
  });
  if (period === 'day') {
    const fromInput = document.getElementById('supplies-filter-from-date');
    const toInput = document.getElementById('supplies-filter-to-date');
    if (fromInput && !fromInput.value) {
      const d = new Date();
      d.setDate(d.getDate() - 30);
      fromInput.value = toIsoDateStr(d);
    }
    if (toInput && !toInput.value) toInput.value = toIsoDateStr(new Date());
  }
  loadSuppliesAnalytics();
}

export function setSupplyDatePreset(preset) {
  const fromInput = document.getElementById('supplies-filter-from-date');
  const toInput = document.getElementById('supplies-filter-to-date');
  if (!fromInput || !toInput) return;
  const now = new Date();
  toInput.value = toIsoDateStr(now);
  if (preset === '7d' || preset === '30d') {
    const d = new Date();
    d.setDate(d.getDate() - (preset === '7d' ? 7 : 30));
    fromInput.value = toIsoDateStr(d);
  } else if (preset === 'this_month') {
    fromInput.value = toIsoDateStr(new Date(now.getFullYear(), now.getMonth(), 1));
  } else if (preset === 'this_year') {
    fromInput.value = toIsoDateStr(new Date(now.getFullYear(), 0, 1));
  }
  loadSuppliesAnalytics();
}
window.setSupplyDatePreset = setSupplyDatePreset;

export function populateSuppliesFilterFarms() {
  const farmSelect = document.getElementById('supplies-filter-farm');
  if (!farmSelect) return;
  const currentVal = farmSelect.value || 'all';
  const farms = (typeof window.getFarmsCache === 'function' ? window.getFarmsCache() : window._allFarmsCache) || [];
  if (farms.length > 0 && farmSelect.options.length <= 1) {
    farmSelect.innerHTML = '<option value="all">Tất cả trang trại</option>' +
      farms.map(f => `<option value="${f.id}" ${String(f.id) === String(currentVal) ? 'selected' : ''}>${esc(f.name)}</option>`).join('');
  }
}
window.populateSuppliesFilterFarms = populateSuppliesFilterFarms;

export async function loadSuppliesAnalytics() {
  populateSuppliesFilterFarms();
  const farmSelect = document.getElementById('supplies-filter-farm');
  const farm_id = farmSelect ? farmSelect.value : 'all';
  const params = new URLSearchParams();
  params.append('period', currentPeriodFilter);
  if (farm_id && farm_id !== 'all') params.append('farm_id', farm_id);

  const curY = new Date().getFullYear();
  if (currentPeriodFilter === 'day') {
    const f = document.getElementById('supplies-filter-from-date');
    const t = document.getElementById('supplies-filter-to-date');
    if (f && f.value) params.append('from_date', f.value);
    if (t && t.value) params.append('to_date', t.value);
  } else if (currentPeriodFilter === 'month') {
    params.append('from_month', document.getElementById('supplies-from-month')?.value || '1');
    params.append('from_year', document.getElementById('supplies-from-year-month')?.value || curY);
    params.append('to_month', document.getElementById('supplies-to-month')?.value || (new Date().getMonth() + 1));
    params.append('to_year', document.getElementById('supplies-to-year-month')?.value || curY);
  } else if (currentPeriodFilter === 'quarter') {
    params.append('from_quarter', document.getElementById('supplies-from-quarter')?.value || '1');
    params.append('from_year', document.getElementById('supplies-from-year-quarter')?.value || curY);
    params.append('to_quarter', document.getElementById('supplies-to-quarter')?.value || Math.ceil((new Date().getMonth() + 1) / 3));
    params.append('to_year', document.getElementById('supplies-to-year-quarter')?.value || curY);
  } else if (currentPeriodFilter === 'year') {
    params.append('from_year', document.getElementById('supplies-from-year')?.value || (curY - 2));
    params.append('to_year', document.getElementById('supplies-to-year')?.value || curY);
  }

  try {
    const data = await api(`/supplies/analytics?${params.toString()}`);
    const totalEl = document.getElementById('cost-stat-total');
    const fertEl = document.getElementById('cost-stat-fertilizer');
    const waterEl = document.getElementById('cost-stat-water');
    const pestLaborEl = document.getElementById('cost-stat-pesticide-labor');
    const cats = data.summary.categories || {};
    const combinedPestLabor = (cats['Phun thuốc'] || 0) + (cats['Nhân công'] || 0);

    if (typeof window.animateValue === 'function') {
      if (totalEl) window.animateValue(totalEl, 0, data.summary.total_expenditure || 0, 1000, 0, ' ₫');
      if (fertEl) window.animateValue(fertEl, 0, cats['Bón phân'] || 0, 1000, 0, ' ₫');
      if (waterEl) window.animateValue(waterEl, 0, cats['Tiền nước'] || 0, 1000, 0, ' ₫');
      if (pestLaborEl) window.animateValue(pestLaborEl, 0, combinedPestLabor, 1000, 0, ' ₫');
    } else {
      if (totalEl) totalEl.textContent = formatVND(data.summary.total_expenditure);
      if (fertEl) fertEl.textContent = formatVND(cats['Bón phân']);
      if (waterEl) waterEl.textContent = formatVND(cats['Tiền nước']);
      if (pestLaborEl) pestLaborEl.textContent = formatVND(combinedPestLabor);
    }

    if (window.PBSuppliesCharts) {
      window.PBSuppliesCharts.renderCostHeatmap(data.time_breakdown, data.summary.total_expenditure, formatVND, esc);
      window.PBSuppliesCharts.renderBreakdownTable(data.time_breakdown, data.summary.total_expenditure, currentPeriodFilter, formatVND, getCategoryBadge, esc);
    }
    loadSupplyUsagesLog();
  } catch (err) {
    console.error('Error loading supplies analytics:', err);
  }
}

export async function openRecordUsageModal() {
  const modal = document.getElementById('modal-supply-usage');
  const select = document.getElementById('su-supply-id');
  const dateInput = document.getElementById('su-usage-date');
  const farmSelect = document.getElementById('su-farm-id');
  if (!modal) return;

  if (dateInput) dateInput.value = new Date().toISOString().slice(0, 10);
  document.getElementById('su-quantity').value = '1';
  document.getElementById('su-note').value = '';

  try {
    cachedSupplies = await api('/supplies');
    if (!cachedSupplies || cachedSupplies.length === 0) {
      toast('Vui lòng Khai báo ít nhất 1 Vật tư trước khi ghi nhận tiêu hao!', 'warning');
      switchSuppliesTab('manage');
      return;
    }

    const isFinanceRedacted = isRedactedUser();
    if (select) {
      select.innerHTML = cachedSupplies.map(s => {
        const stock = parseFloat(s.stock_quantity) || 0;
        const isPermanent = s.category === 'Tiền nước' || s.category === 'Nhân công';
        const isOut = !isPermanent && stock <= 0;
        const stockText = isPermanent ? '' : (isOut ? ' [HẾT HÀNG]' : ` (Tồn: ${stock} ${s.unit})`);
        const pricePart = isFinanceRedacted ? '' : ` — ${formatVND(s.unit_price)} / ${s.unit}`;
        return `<option value="${s.id}" data-price="${s.unit_price}" data-unit="${esc(s.unit)}" ${isOut ? 'disabled style="color:#dc2626;"' : ''}>` +
          `[${esc(s.category)}] ${esc(s.name)} ${s.package_size ? `(${esc(s.package_size)})` : ''}${pricePart}${stockText}</option>`;
      }).join('');
    }

    const farms = await api('/farms');
    if (farmSelect) {
      farmSelect.innerHTML = '<option value="">Toàn bộ trang trại (Không chọn)</option>' +
        (farms || []).map(f => `<option value="${f.id}">${esc(f.name)}</option>`).join('');
    }
    onSupplySelectionChange();
    modal.style.display = 'flex';
  } catch (err) {
    toast('Lỗi mở form ghi nhận: ' + err.message, 'error');
  }
}

export function closeRecordUsageModal() {
  const modal = document.getElementById('modal-supply-usage');
  if (modal) modal.style.display = 'none';
}

export function onSupplySelectionChange() {
  const select = document.getElementById('su-supply-id');
  const unitLabel = document.getElementById('su-unit-label');
  if (!select) return;
  const opt = select.options[select.selectedIndex];
  if (opt && unitLabel) unitLabel.textContent = opt.dataset.unit || 'đơn vị';
  calculateUsageCostPreview();
}

export function calculateUsageCostPreview() {
  if (window.PBSuppliesForm) {
    window.PBSuppliesForm.calculateUsageCostPreview(isRedactedUser(), formatVND);
  }
}

export async function saveSupplyUsage() {
  const supply_id = document.getElementById('su-supply-id').value;
  const usage_date = document.getElementById('su-usage-date').value;
  const quantity = document.getElementById('su-quantity').value;
  const farm_id = document.getElementById('su-farm-id').value;
  const note = document.getElementById('su-note').value.trim();

  if (!supply_id || !quantity) {
    toast('Vui lòng chọn vật tư và nhập số lượng tiêu hao!', 'warning');
    return;
  }

  const btn = document.getElementById('su-save-btn');
  if (btn) btn.disabled = true;

  try {
    await api('/supplies/usages', {
      method: 'POST',
      body: JSON.stringify({ supply_id, usage_date, quantity, farm_id: farm_id || null, note })
    });
    toast('Đã ghi nhận tiêu hao vật tư thành công!');
    closeRecordUsageModal();
    loadSuppliesAnalytics();
  } catch (err) {
    toast('Lỗi ghi nhận tiêu hao: ' + err.message, 'error');
  } finally {
    if (btn) btn.disabled = false;
  }
}

export function changeSupplyUsagePage(direction) {
  const totalPages = Math.ceil(cachedUsageLogs.length / usageLogPageSize) || 1;
  const newPage = currentUsageLogPage + direction;
  if (newPage >= 1 && newPage <= totalPages) {
    currentUsageLogPage = newPage;
    renderSupplyUsagesPage();
  }
}
window.changeSupplyUsagePage = changeSupplyUsagePage;

function renderSupplyUsagesPage() {
  if (!window.PBSuppliesUsages) return;
  currentUsageLogPage = window.PBSuppliesUsages.renderSupplyUsagesPage({
    logs: cachedUsageLogs,
    page: currentUsageLogPage,
    pageSize: usageLogPageSize,
    rbac: getCurrentUserRbac(),
    formatVND,
    getCategoryBadge,
    esc,
    onPageChange: (nextPage) => {
      currentUsageLogPage = nextPage;
      renderSupplyUsagesPage();
    },
    onDeleteGroup: (ids) => deleteSupplyUsagesGroup(ids)
  });
}

export async function loadSupplyUsagesLog() {
  const container = document.getElementById('supplies-usages-grouped-container');
  if (!container) return;
  try {
    const farmSelect = document.getElementById('supplies-filter-farm');
    const farm_id = farmSelect ? farmSelect.value : 'all';
    const params = new URLSearchParams();
    if (farm_id && farm_id !== 'all') params.append('farm_id', farm_id);
    params.append('limit', '200');
    const logs = await api(`/supplies/usages?${params.toString()}`);
    cachedUsageLogs = logs || [];
    currentUsageLogPage = 1;
    renderSupplyUsagesPage();
  } catch (err) {
    console.error('Error loading supply usages log:', err);
    container.innerHTML = `<div class="empty-state" style="color:red; padding:20px;">Lỗi tải lịch sử: ${esc(err.message)}</div>`;
  }
}

export async function deleteSupplyUsage(id) {
  if (!confirm('Bạn có chắc chắn muốn xóa lịch sử tiêu hao này?')) return;
  try {
    await api(`/supplies/usages/${id}`, { method: 'DELETE' });
    toast('Đã xóa đợt tiêu hao vật tư thành công!');
    loadSuppliesAnalytics();
  } catch (err) {
    toast('Lỗi xóa lịch sử: ' + err.message, 'error');
  }
}

export async function deleteSupplyUsagesGroup(ids) {
  if (!ids || !ids.length) return;
  const countStr = ids.length > 1 ? `${ids.length} đợt tiêu hao` : 'đợt tiêu hao này';
  if (!confirm(`Bạn có chắc chắn muốn xóa ${countStr}?`)) return;
  try {
    for (const id of ids) {
      await api(`/supplies/usages/${id}`, { method: 'DELETE' });
    }
    toast(`Đã xóa ${countStr} thành công!`);
    loadSuppliesAnalytics();
  } catch (err) {
    toast('Lỗi xóa lịch sử tiêu hao: ' + err.message, 'error');
  }
}

export function parseAgriculturalProductText(rawText) {
  return window.PBSuppliesOcr.parseAgriculturalProductText(rawText);
}

export async function handleAiScanImageUpload(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  const btn = document.getElementById('sp-ai-scan-btn');
  const textEl = document.getElementById('sp-ai-scan-text');
  if (btn) btn.disabled = true;
  if (textEl) textEl.innerHTML = '<i data-lucide="loader-2" class="lucide-spin lucide-sm"></i> AI đang nén ảnh & quét chữ bao bì...';

  try {
    let d = null, isGeminiUsed = false, isCached = false;
    const compressedFile = await window.PBSuppliesOcr.compressImageForAi(file);
    try {
      const formData = new FormData();
      formData.append('file', compressedFile);
      const res = await api('/supplies/scan-image', { method: 'POST', body: formData, isFormData: true });
      if (res && res.success && res.data) {
        d = res.data;
        isGeminiUsed = res.used_ai === 'gemini' || res.used_ai === 'gemini_cache';
        isCached = res.used_ai === 'gemini_cache';
      }
    } catch (err) {
      console.warn('Backend Gemini Vision call failed, switching to client-side OCR fallback:', err);
    }

    if (!d && typeof Tesseract !== 'undefined') {
      if (textEl) textEl.innerHTML = '<i data-lucide="loader-2" class="lucide-spin lucide-sm"></i> Đang quét bằng OCR thiết bị...';
      try {
        const ocrResult = await Tesseract.recognize(compressedFile, 'vie+eng');
        d = parseAgriculturalProductText(ocrResult?.data?.text || '');
      } catch (ocrErr) {
        console.warn('Tesseract OCR error:', ocrErr);
      }
    }

    try {
      const uploadFormData = new FormData();
      uploadFormData.append('file', compressedFile);
      const uploadRes = await api('/supplies/upload-image', { method: 'POST', body: uploadFormData, isFormData: true });
      if (uploadRes && uploadRes.url) setSupplyImagePreview(uploadRes.url);
    } catch (upErr) {
      console.warn('Auto-upload scanned packaging image failed:', upErr);
    }

    if (d) {
      const cat = normalizeSupplyCategory(d.category, d.name);
      const unit = normalizePackageUnit(d.package_unit);
      if (document.getElementById('sp-category')) document.getElementById('sp-category').value = cat;
      if (document.getElementById('sp-package-unit')) document.getElementById('sp-package-unit').value = unit;
      if (cat === 'Bón phân') {
        if (d.fertilizer_type && document.getElementById('sp-fertilizer-type')) document.getElementById('sp-fertilizer-type').value = d.fertilizer_type;
        if (d.fertilizer_composition && document.getElementById('sp-fertilizer-composition')) document.getElementById('sp-fertilizer-composition').value = d.fertilizer_composition;
      } else if (document.getElementById('sp-fertilizer-composition')) {
        document.getElementById('sp-fertilizer-composition').value = '';
      }
      if (d.name && document.getElementById('sp-name')) document.getElementById('sp-name').value = d.name;
      if (document.getElementById('sp-package-qty')) document.getElementById('sp-package-qty').value = d.package_qty || (cat === 'Phun thuốc' ? 1 : 50);
      if (d.active_ingredient && document.getElementById('sp-active-ingredient')) document.getElementById('sp-active-ingredient').value = d.active_ingredient;
      if (d.target_pests && document.getElementById('sp-target-pests')) document.getElementById('sp-target-pests').value = d.target_pests;
      if (d.phi_days && document.getElementById('sp-phi-days')) document.getElementById('sp-phi-days').value = d.phi_days;
      autoCalculateSupplyUnits();
      if (isCached) toast('Đã bóc tách & tự đính kèm ảnh bao bì từ bộ nhớ đệm!', 'success');
      else if (isGeminiUsed) toast('AI đã bóc tách & tự đính kèm ảnh bao bì thành công!', 'success');
      else toast('Đã quét OCR & tự đính kèm ảnh bao bì! Vui lòng kiểm tra lại thông tin.', 'warning');
    } else {
      toast('Không thể quét được chữ trên bao bì. Vui lòng chụp rõ nét hơn hoặc nhập tay.', 'warning');
    }
  } catch (err) {
    console.error('Lỗi AI Scan bao bì:', err);
    toast('Lỗi AI quét bao bì: ' + err.message, 'error');
  } finally {
    if (btn) btn.disabled = false;
    if (textEl) textEl.innerHTML = '<i data-lucide="camera" class="lucide-sm"></i> Chụp / Chọn ảnh bao bì';
    if (event.target) event.target.value = '';
    const fileInp = document.getElementById('sp-ai-scan-file');
    if (fileInp) fileInp.value = '';
    if (window.lucide && typeof window.lucide.createIcons === 'function') window.lucide.createIcons();
  }
}

window.autoCalculateSupplyUnits = autoCalculateSupplyUnits;
window.loadSupplies = loadSupplies;
window.filterSupplyCategory = filterSupplyCategory;
window.openSupplyModal = openSupplyModal;
window.closeSupplyModal = closeSupplyModal;
window.saveSupply = saveSupply;
window.deleteSupply = deleteSupply;
window.switchSuppliesTab = switchSuppliesTab;
window.switchSupplyPeriod = switchSupplyPeriod;
window.loadSuppliesAnalytics = loadSuppliesAnalytics;
window.openRecordUsageModal = openRecordUsageModal;
window.closeRecordUsageModal = closeRecordUsageModal;
window.onSupplySelectionChange = onSupplySelectionChange;
window.calculateUsageCostPreview = calculateUsageCostPreview;
window.saveSupplyUsage = saveSupplyUsage;
window.loadSupplyUsagesLog = loadSupplyUsagesLog;
window.deleteSupplyUsage = deleteSupplyUsage;
window.deleteSupplyUsagesGroup = deleteSupplyUsagesGroup;
window.handleAiScanImageUpload = handleAiScanImageUpload;
window.parseAgriculturalProductText = parseAgriculturalProductText;
window.filterSupplyStockStatus = filterSupplyStockStatus;
window.onSupplySearchInput = onSupplySearchInput;
window.openRestockModal = openRestockModal;
window.openStockInModal = openStockInModal;
window.openAddSupplyModal = openAddSupplyModal;
window.closeRestockModal = closeRestockModal;
window.calculateRestockPreview = calculateRestockPreview;
window.submitRestockSupply = submitRestockSupply;
window.openStockLedgerModal = openStockLedgerModal;
window.closeStockLedgerModal = closeStockLedgerModal;
window.renderSuppliesCockpitKpi = updateSuppliesProfitCockpit;
window.renderSuppliesTable = renderSuppliesTable;
