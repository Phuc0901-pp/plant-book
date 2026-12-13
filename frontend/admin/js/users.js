(function (root) {
  var allUsers = [];
  var currentFilterGroup = 'all';
  var currentPage = 1;
  var currentUsersWindowStart = 1;
  var USERS_PAGE_SIZE = 10;
  var allPlantsForPicker = [];
  root.allUsers = allUsers;

  var uHelpers = function () { return root.PBAdminUsersHelpers; };
  var escapeHtml = function (str) { return uHelpers().escapeHtml(str); };
  var fmtRel = function (dateStr) { return uHelpers().formatRelativeTime(dateStr); };
  var buildUserHierarchyTree = function (users) { return root.PBAdminUsersTree.buildUserHierarchyTree(users); };
  var updateUserCounters = function () { return uHelpers().updateUserCounters(allUsers); };

  function formatResetActorCell(r) {
    return '<strong>' + escapeHtml(r.full_name || r.email) + '</strong><br><span style="font-size:12px; color:var(--text-muted);">' + escapeHtml(r.email) + '</span>';
  }

  function getFilteredUsersList() {
    return root.PBAdminUsersTree.filterUsersList(allUsers, {
      group: currentFilterGroup,
      roleFilter: document.getElementById('user-filter-role')?.value || 'all',
      farmFilter: document.getElementById('user-filter-farm')?.value || 'all',
      query: document.getElementById('user-search')?.value || ''
    });
  }

  function renderUsersTable(users) {
    root.PBAdminUsersTable.renderUsersTable({
      users,
      page: currentPage,
      pageSize: USERS_PAGE_SIZE,
      windowStart: currentUsersWindowStart,
      currentUser: typeof currentUser !== 'undefined' ? currentUser : null,
      genPublicId: typeof generateIsoPublicId === 'function' ? generateIsoPublicId : null,
      esc: escapeHtml,
      syncPage: function (p) { currentPage = p; },
      onTier: function (id) { root.openUserTierModal(id); },
      onEdit: function (id) { root.openUserModal(id); },
      onDelete: function (id) { deleteUser(id); },
      onPageChange: function (p) { changeUsersPage(p); }
    });
  }

  function filterUsers() { renderUsersTable(getFilteredUsersList()); }

  function setUserFilterGroup(group) {
    currentFilterGroup = group;
    currentPage = 1;
    currentUsersWindowStart = 1;
    root.PBAdminUsersTable.applyFilterGroupButtonStyles(group);
    filterUsers();
  }

  function changeUsersPage(page) {
    var totalPages = Math.ceil(buildUserHierarchyTree(getFilteredUsersList()).length / USERS_PAGE_SIZE) || 1;
    page = Math.max(1, Math.min(totalPages, page));
    if (page === currentPage) return;
    if (page >= currentUsersWindowStart + 2 && page < totalPages) currentUsersWindowStart = page;
    else if (page < currentUsersWindowStart) currentUsersWindowStart = Math.max(1, page - 1);
    if (currentUsersWindowStart + 2 > totalPages && totalPages > 3) currentUsersWindowStart = Math.max(1, totalPages - 2);
    currentPage = page;
    var tbody = document.getElementById('users-table');
    if (tbody) {
      tbody.style.transition = 'opacity 0.12s ease';
      tbody.style.opacity = '0.1';
      setTimeout(function () { filterUsers(); tbody.style.opacity = '1'; }, 120);
    } else filterUsers();
  }

  async function loadUsers(silent) {
    var tbody = document.getElementById('users-table');
    var tbodyStatus = document.getElementById('users-status-table');
    if (!tbody) return;
    if (!silent) {
      tbody.innerHTML = '<tr><td colspan="7" class="empty-state"><i data-lucide="loader-2" class="lucide-spin lucide-sm"></i> Đang tải danh sách tài khoản...</td></tr>';
      if (tbodyStatus) tbodyStatus.innerHTML = '<tr><td colspan="5" class="empty-state"><i data-lucide="loader-2" class="lucide-spin lucide-sm"></i> Đang tải...</td></tr>';
    }
    try {
      var res = await Promise.all([api('/users'), api('/farms').catch(function () { return []; })]);
      allUsers = res[0] || [];
      root.allUsers = allUsers;
      var farms = res[1] || [];
      var farmSelect = document.getElementById('user-filter-farm');
      if (farmSelect) {
        var curVal = farmSelect.value;
        farmSelect.innerHTML = '<option value="all">Tất cả Trang trại</option>' +
          farms.map(function (f) { return '<option value="' + f.id + '">' + escapeHtml(f.name) + '</option>'; }).join('');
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
        tbody.innerHTML = '<tr><td colspan="7" class="empty-state text-danger"><i data-lucide="alert-triangle" class="lucide-sm"></i> Lỗi: ' + escapeHtml(err.message) + '</td></tr>';
      }
    }
  }

  var toggleAssignedPlantsPicker = function (userObj) { return root.PBAdminUsersPicker.toggleAssignedPlantsPicker({ userObj: userObj || null, apiFn: api, esc: escapeHtml, setPlantsCache: function (v) { allPlantsForPicker = v; } }); };
  var openUserModal = function (userId, syncUrl) { return root.PBAdminUsersModal.openUserModal({ userId: userId == null ? null : userId, syncUrl: syncUrl !== false, users: allUsers, apiFn: api, esc: escapeHtml, setPlantsCache: function (v) { allPlantsForPicker = v; } }); };
  var openAddUserModal = function () { return root.openUserModal(null); };
  var closeUserModal = function (syncUrl) { return root.PBAdminUsersModal.closeUserModal(syncUrl !== false); };
  var saveUser = function () { return root.PBAdminUsersModal.saveUser({ apiFn: api, notify: uHelpers().notify, onSaved: loadUsers }); };
  var deleteUser = function (id) {
    return root.PBAdminUsersModal.deleteUser(id, {
      apiFn: api, notify: uHelpers().notify, getUsers: function () { return allUsers; }, setUsers: function (v) { allUsers = v; root.allUsers = v; },
      onRefreshView: function () { updateUserCounters(); filterUsers(); }, onDeleted: function () { return loadUsers(true); }
    });
  };
  var openUserTierModal = function (userId, syncUrl) { return root.PBAdminUsersTierModal.openUserTierModal(userId, syncUrl !== false, allUsers); };
  var closeUserTierModal = function (syncUrl) { return root.PBAdminUsersTierModal.closeUserTierModal(syncUrl !== false); };
  var onTierOptionChange = function (tier) { return root.PBAdminUsersTierModal.onTierOptionChange(tier); };
  var toggleUnlimitedTierDate = function (isUnlimited) { return root.PBAdminUsersTierModal.toggleUnlimitedTierDate(isUnlimited); };
  var setQuickTierDuration = function (preset) { return root.PBAdminUsersTierModal.setQuickTierDuration(preset); };
  var submitUserTierUpdate = function () { return root.PBAdminUsersTierModal.submitUserTierUpdate({ apiFn: api, notify: uHelpers().notify, onSaved: loadUsers }); };
  var renderUserStatusTable = function (users) { return root.PBAdminUsersActivity.renderUserStatusTable(users, { esc: escapeHtml, formatRelativeTime: fmtRel, onOpenActivity: function (uid, name) { return root.openUserActivityModal(uid, name); } }); };
  var filterUserStatuses = function () { return root.PBAdminUsersActivity.filterUserStatuses(allUsers, { esc: escapeHtml, formatRelativeTime: fmtRel, onOpenActivity: function (uid, name) { return root.openUserActivityModal(uid, name); } }); };
  var openUserActivityModal = function (userId, userName) { return root.PBAdminUsersActivity.openUserActivityModal(userId, userName, { apiFn: api, esc: escapeHtml, notify: uHelpers().notify }); };
  var closeUserActivityModal = function () { return root.PBAdminUsersActivity.closeUserActivityModal(); };
  var loadResetRequests = function () { return root.PBAdminUsersResets.loadResetRequests({ apiFn: api, esc: escapeHtml, formatActorCell: formatResetActorCell, onApprove: approveResetRequestFromAdmin, onDelete: deleteResetRequest }); };
  var approveResetRequestFromAdmin = function (token) { return root.PBAdminUsersResets.approveResetRequestFromAdmin(token, { notify: uHelpers().notify, onReload: loadResetRequests }); };
  var deleteResetRequest = function (id) { return root.PBAdminUsersResets.deleteResetRequest(id, { apiFn: api, notify: uHelpers().notify, onReload: loadResetRequests }); };
  var clearHandledResetRequests = function () { return root.PBAdminUsersResets.clearHandledResetRequests({ apiFn: api, notify: uHelpers().notify, onReload: loadResetRequests }); };
  var clearAllResetRequests = function () { return root.PBAdminUsersResets.clearAllResetRequests({ apiFn: api, notify: uHelpers().notify, onReload: loadResetRequests }); };
  var loadPendingFarmerUsers = function () { return root.PBAdminUsersPending.loadPendingFarmerUsers({ apiFn: api, esc: escapeHtml, onApprove: approveFarmerUser, onDelete: deleteUser }); };
  var approveFarmerUser = function (userId) { return root.PBAdminUsersPending.approveFarmerUser(userId, { apiFn: api, notify: uHelpers().notify, onApproved: function () { loadUsers(); loadPendingFarmerUsers(); } }); };
  var syncMe = function (u) { if (typeof currentUser !== 'undefined') currentUser = Object.assign(currentUser || {}, u); };
  var switchUserTab = function (tab) { return root.PBAdminUsersProfile.switchUserTab(tab, { onPending: loadPendingFarmerUsers, onResets: loadResetRequests, onAdminProfile: loadAdminProfileData }); };
  var loadAdminProfileData = function () { return root.PBAdminUsersProfile.loadAdminProfileData({ apiFn: api, notify: uHelpers().notify, syncCurrentUser: syncMe }); };
  var saveAdminProfileInfo = function (e) { return root.PBAdminUsersProfile.saveAdminProfileInfo(e, { apiFn: api, notify: uHelpers().notify, syncCurrentUser: syncMe }); };
  var changeAdminPassword = function (e) { return root.PBAdminUsersProfile.changeAdminPassword(e, { apiFn: api, notify: uHelpers().notify }); };

  Object.assign(root, {
    loadUsers: loadUsers, updateUserCounters: updateUserCounters, setUserFilterGroup: setUserFilterGroup, filterUsers: filterUsers,
    buildUserHierarchyTree: buildUserHierarchyTree, renderUsersTable: renderUsersTable, changeUsersPage: changeUsersPage,
    openUserModal: openUserModal, openAddUserModal: openAddUserModal, toggleAssignedPlantsPicker: toggleAssignedPlantsPicker,
    closeUserModal: closeUserModal, saveUser: saveUser, deleteUser: deleteUser, openUserTierModal: openUserTierModal,
    closeUserTierModal: closeUserTierModal, onTierOptionChange: onTierOptionChange, toggleUnlimitedTierDate: toggleUnlimitedTierDate,
    setQuickTierDuration: setQuickTierDuration, submitUserTierUpdate: submitUserTierUpdate, escapeHtml: escapeHtml,
    formatRelativeTime: fmtRel, renderUserStatusTable: renderUserStatusTable, filterUserStatuses: filterUserStatuses,
    openUserActivityModal: openUserActivityModal, closeUserActivityModal: closeUserActivityModal, loadResetRequests: loadResetRequests,
    approveResetRequestFromAdmin: approveResetRequestFromAdmin, deleteResetRequest: deleteResetRequest,
    clearHandledResetRequests: clearHandledResetRequests, clearAllResetRequests: clearAllResetRequests,
    loadPendingFarmerUsers: loadPendingFarmerUsers, loadPendingUsers: loadPendingFarmerUsers, approveFarmerUser: approveFarmerUser,
    switchUserTab: switchUserTab, loadAdminProfileData: loadAdminProfileData, saveAdminProfileInfo: saveAdminProfileInfo,
    changeAdminPassword: changeAdminPassword
  });
})(typeof window !== 'undefined' ? window : globalThis);
