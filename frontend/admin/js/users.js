let allUsers = [];
let currentFilterGroup = 'all';
let currentPage = 1;
let currentUsersWindowStart = 1;
const USERS_PAGE_SIZE = 10;
let allPlantsForPicker = [];

const uHelpers = () => window.PBAdminUsersHelpers;
const escapeHtml = (str) => uHelpers().escapeHtml(str);
const formatRelativeTime = (dateStr) => uHelpers().formatRelativeTime(dateStr);
const buildUserHierarchyTree = (users) => window.PBAdminUsersTree.buildUserHierarchyTree(users);
const updateUserCounters = () => uHelpers().updateUserCounters(allUsers);

function formatResetActorCell(r) {
  return `<strong>${escapeHtml(r.full_name || r.email)}</strong><br><span style="font-size:12px; color:var(--text-muted);">${escapeHtml(r.email)}</span>`;
}

function getFilteredUsersList() {
  return window.PBAdminUsersTree.filterUsersList(allUsers, {
    group: currentFilterGroup,
    roleFilter: document.getElementById('user-filter-role')?.value || 'all',
    farmFilter: document.getElementById('user-filter-farm')?.value || 'all',
    query: document.getElementById('user-search')?.value || ''
  });
}

function renderUsersTable(users) {
  window.PBAdminUsersTable.renderUsersTable({
    users,
    page: currentPage,
    pageSize: USERS_PAGE_SIZE,
    windowStart: currentUsersWindowStart,
    currentUser: typeof currentUser !== 'undefined' ? currentUser : null,
    genPublicId: typeof generateIsoPublicId === 'function' ? generateIsoPublicId : null,
    esc: escapeHtml,
    syncPage: (p) => { currentPage = p; },
    onTier: (id) => window.openUserTierModal(id),
    onEdit: (id) => window.openUserModal(id),
    onDelete: (id) => deleteUser(id),
    onPageChange: (p) => changeUsersPage(p)
  });
}

function filterUsers() { renderUsersTable(getFilteredUsersList()); }

function setUserFilterGroup(group) {
  currentFilterGroup = group;
  currentPage = 1;
  currentUsersWindowStart = 1;
  window.PBAdminUsersTable.applyFilterGroupButtonStyles(group);
  filterUsers();
}

function changeUsersPage(page) {
  const totalPages = Math.ceil(buildUserHierarchyTree(getFilteredUsersList()).length / USERS_PAGE_SIZE) || 1;
  page = Math.max(1, Math.min(totalPages, page));
  if (page === currentPage) return;
  if (page >= currentUsersWindowStart + 2 && page < totalPages) currentUsersWindowStart = page;
  else if (page < currentUsersWindowStart) currentUsersWindowStart = Math.max(1, page - 1);
  if (currentUsersWindowStart + 2 > totalPages && totalPages > 3) currentUsersWindowStart = Math.max(1, totalPages - 2);
  currentPage = page;
  const tbody = document.getElementById('users-table');
  if (tbody) {
    tbody.style.transition = 'opacity 0.12s ease';
    tbody.style.opacity = '0.1';
    setTimeout(() => { filterUsers(); tbody.style.opacity = '1'; }, 120);
  } else filterUsers();
}

async function loadUsers(silent = false) {
  const tbody = document.getElementById('users-table');
  const tbodyStatus = document.getElementById('users-status-table');
  if (!tbody) return;
  if (!silent) {
    tbody.innerHTML = '<tr><td colspan="7" class="empty-state"><i data-lucide="loader-2" class="lucide-spin lucide-sm"></i> Đang tải danh sách tài khoản...</td></tr>';
    if (tbodyStatus) tbodyStatus.innerHTML = '<tr><td colspan="5" class="empty-state"><i data-lucide="loader-2" class="lucide-spin lucide-sm"></i> Đang tải...</td></tr>';
  }
  try {
    const [users, farms] = await Promise.all([api('/users'), api('/farms').catch(() => [])]);
    allUsers = users || [];
    const farmSelect = document.getElementById('user-filter-farm');
    if (farmSelect) {
      const curVal = farmSelect.value;
      farmSelect.innerHTML = '<option value="all">Tất cả Trang trại</option>' +
        (farms || []).map((f) => `<option value="${f.id}">${escapeHtml(f.name)}</option>`).join('');
      if (curVal) farmSelect.value = curVal;
    }
    updateUserCounters();
    filterUsers();
    renderUserStatusTable(allUsers);
    loadPendingFarmerUsers();
    loadResetRequests();
    uHelpers().refreshIcons();
  } catch (err) {
    if (!silent) {
      uHelpers().notify('Lỗi tải danh sách người dùng: ' + err.message, 'error');
      tbody.innerHTML = `<tr><td colspan="7" class="empty-state text-danger"><i data-lucide="alert-triangle" class="lucide-sm"></i> Lỗi: ${escapeHtml(err.message)}</td></tr>`;
    }
  }
}

const toggleAssignedPlantsPicker = (userObj = null) => window.PBAdminUsersPicker.toggleAssignedPlantsPicker({ userObj, apiFn: api, esc: escapeHtml, setPlantsCache: (v) => { allPlantsForPicker = v; } });
const openUserModal = (userId = null, syncUrl = true) => window.PBAdminUsersModal.openUserModal({ userId, syncUrl, users: allUsers, apiFn: api, esc: escapeHtml, setPlantsCache: (v) => { allPlantsForPicker = v; } });
const openAddUserModal = () => window.openUserModal(null);
const closeUserModal = (syncUrl = true) => window.PBAdminUsersModal.closeUserModal(syncUrl);
const saveUser = () => window.PBAdminUsersModal.saveUser({ apiFn: api, notify: uHelpers().notify, onSaved: loadUsers });
const deleteUser = (id) => window.PBAdminUsersModal.deleteUser(id, {
  apiFn: api, notify: uHelpers().notify, getUsers: () => allUsers, setUsers: (v) => { allUsers = v; },
  onRefreshView: () => { updateUserCounters(); filterUsers(); }, onDeleted: () => loadUsers(true)
});

const openUserTierModal = (userId, syncUrl = true) => window.PBAdminUsersTierModal.openUserTierModal(userId, syncUrl, allUsers);
const closeUserTierModal = (syncUrl = true) => window.PBAdminUsersTierModal.closeUserTierModal(syncUrl);
const onTierOptionChange = (tier) => window.PBAdminUsersTierModal.onTierOptionChange(tier);
const toggleUnlimitedTierDate = (isUnlimited) => window.PBAdminUsersTierModal.toggleUnlimitedTierDate(isUnlimited);
const setQuickTierDuration = (preset) => window.PBAdminUsersTierModal.setQuickTierDuration(preset);
const submitUserTierUpdate = () => window.PBAdminUsersTierModal.submitUserTierUpdate({ apiFn: api, notify: uHelpers().notify, onSaved: loadUsers });

const renderUserStatusTable = (users) => window.PBAdminUsersActivity.renderUserStatusTable(users, { esc: escapeHtml, formatRelativeTime, onOpenActivity: (uid, name) => window.openUserActivityModal(uid, name) });
const filterUserStatuses = () => window.PBAdminUsersActivity.filterUserStatuses(allUsers, { esc: escapeHtml, formatRelativeTime, onOpenActivity: (uid, name) => window.openUserActivityModal(uid, name) });
const openUserActivityModal = (userId, userName) => window.PBAdminUsersActivity.openUserActivityModal(userId, userName, { apiFn: api, esc: escapeHtml, notify: uHelpers().notify });
const closeUserActivityModal = () => window.PBAdminUsersActivity.closeUserActivityModal();

const loadResetRequests = () => window.PBAdminUsersResets.loadResetRequests({ apiFn: api, esc: escapeHtml, formatActorCell: formatResetActorCell, onApprove: approveResetRequestFromAdmin, onDelete: deleteResetRequest });
const approveResetRequestFromAdmin = (token) => window.PBAdminUsersResets.approveResetRequestFromAdmin(token, { notify: uHelpers().notify, onReload: loadResetRequests });
const deleteResetRequest = (id) => window.PBAdminUsersResets.deleteResetRequest(id, { apiFn: api, notify: uHelpers().notify, onReload: loadResetRequests });
const clearHandledResetRequests = () => window.PBAdminUsersResets.clearHandledResetRequests({ apiFn: api, notify: uHelpers().notify, onReload: loadResetRequests });
const clearAllResetRequests = () => window.PBAdminUsersResets.clearAllResetRequests({ apiFn: api, notify: uHelpers().notify, onReload: loadResetRequests });

const loadPendingFarmerUsers = () => window.PBAdminUsersPending.loadPendingFarmerUsers({ apiFn: api, esc: escapeHtml, onApprove: approveFarmerUser, onDelete: deleteUser });
const approveFarmerUser = (userId) => window.PBAdminUsersPending.approveFarmerUser(userId, { apiFn: api, notify: uHelpers().notify, onApproved: () => { loadUsers(); loadPendingFarmerUsers(); } });

const syncMe = (u) => { if (typeof currentUser !== 'undefined') currentUser = Object.assign(currentUser || {}, u); };
const switchUserTab = (tab) => window.PBAdminUsersProfile.switchUserTab(tab, { onPending: loadPendingFarmerUsers, onResets: loadResetRequests, onAdminProfile: loadAdminProfileData });
const loadAdminProfileData = () => window.PBAdminUsersProfile.loadAdminProfileData({ apiFn: api, notify: uHelpers().notify, syncCurrentUser: syncMe });
const saveAdminProfileInfo = (e) => window.PBAdminUsersProfile.saveAdminProfileInfo(e, { apiFn: api, notify: uHelpers().notify, syncCurrentUser: syncMe });
const changeAdminPassword = (e) => window.PBAdminUsersProfile.changeAdminPassword(e, { apiFn: api, notify: uHelpers().notify });

Object.assign(window, {
  loadUsers, updateUserCounters, setUserFilterGroup, filterUsers, buildUserHierarchyTree, renderUsersTable, changeUsersPage,
  openUserModal, openAddUserModal, toggleAssignedPlantsPicker, closeUserModal, saveUser, deleteUser,
  openUserTierModal, closeUserTierModal, onTierOptionChange, toggleUnlimitedTierDate, setQuickTierDuration, submitUserTierUpdate,
  escapeHtml, formatRelativeTime, renderUserStatusTable, filterUserStatuses, openUserActivityModal, closeUserActivityModal,
  loadResetRequests, approveResetRequestFromAdmin, deleteResetRequest, clearHandledResetRequests, clearAllResetRequests,
  loadPendingFarmerUsers, loadPendingUsers: loadPendingFarmerUsers, approveFarmerUser,
  switchUserTab, loadAdminProfileData, saveAdminProfileInfo, changeAdminPassword
});
