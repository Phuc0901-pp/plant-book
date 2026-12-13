(function (root) {
  function setVal(id, val) {
    const el = document.getElementById(id);
    if (el) el.value = val;
  }

  function setChecked(id, val) {
    const el = document.getElementById(id);
    if (el) el.checked = Boolean(val);
  }

  async function openUserModal(opts) {
    const cfg = opts || {};
    const userId = cfg.userId != null ? cfg.userId : null;
    const syncUrl = cfg.syncUrl !== false;
    const apiFn = cfg.apiFn || root.api;
    const esc = cfg.esc || (root.PBAdminUsersHelpers && root.PBAdminUsersHelpers.escapeHtml);
    const modal = document.getElementById('user-modal');
    const title = document.getElementById('user-modal-title');
    const passLabel = document.getElementById('f-user-pass-label');
    const passHelp = document.getElementById('f-user-pass-help');
    const passInput = document.getElementById('f-user-pass');
    const farmSelect = document.getElementById('f-user-farm-id');
    if (!modal) return;

    if (syncUrl && typeof root.syncAdminUrl === 'function') {
      root.syncAdminUrl({ modal: 'user', id: userId || null });
    }

    ['f-user-id', 'f-user-name', 'f-user-phone', 'f-user-email', 'f-user-address'].forEach((id) => setVal(id, ''));
    setVal('f-user-role', 'user');
    if (passInput) passInput.value = '';

    try {
      const farms = await apiFn('/farms');
      if (farmSelect) {
        farmSelect.innerHTML = '<option value="">— Chưa gán trang trại nào —</option>' +
          (farms || []).map((f) => `<option value="${f.id}">${esc(f.name)} (${f.area ? f.area + ' ha' : 'Chưa nhập diện tích'})</option>`).join('');
      }
    } catch (e) {
      console.warn('Lỗi tải danh sách trang trại:', e);
    }

    const usersList = Array.isArray(cfg.users) ? cfg.users : [];
    const picker = root.PBAdminUsersPicker;
    if (userId) {
      const u = usersList.find((x) => x.id === userId);
      if (!u) return;
      if (title) title.innerHTML = '<i data-lucide="user-check" class="lucide-sm" style="color:var(--green)"></i> Gán Trang trại & Chỉnh sửa Nông hộ';
      setVal('f-user-id', u.id);
      setVal('f-user-name', u.full_name || '');
      setVal('f-user-phone', u.phone || '');
      setVal('f-user-email', u.email || '');
      setVal('f-user-address', u.address || '');
      setVal('f-user-role', u.role || 'user');
      if (farmSelect) farmSelect.value = u.farm_id || '';
      setVal('f-user-plants-scope', u.view_plants_scope || 'all');
      setVal('f-user-history-date', u.view_history_from_date ? u.view_history_from_date.split('T')[0] : '');
      setChecked('f-user-shared-history', u.allow_shared_history !== false);
      setChecked('f-user-view-supplies', u.allow_view_supplies !== false);
      if (picker) await picker.toggleAssignedPlantsPicker({ userObj: u, apiFn, esc, setPlantsCache: cfg.setPlantsCache });
      if (passLabel) passLabel.textContent = 'Mật khẩu mới (Tùy chọn)';
      if (passHelp) passHelp.style.display = 'block';
      if (passInput) passInput.placeholder = 'Để trống nếu giữ nguyên';
    } else {
      if (title) title.innerHTML = '<i data-lucide="user-plus" class="lucide-sm" style="color:var(--green)"></i> Thêm người dùng mới';
      if (passLabel) passLabel.textContent = 'Mật khẩu *';
      if (passHelp) passHelp.style.display = 'none';
      if (passInput) passInput.placeholder = '••••••••';
      if (farmSelect) farmSelect.value = '';
      setVal('f-user-plants-scope', 'all');
      setVal('f-user-history-date', '');
      setChecked('f-user-shared-history', true);
      setChecked('f-user-view-supplies', true);
      if (picker) await picker.toggleAssignedPlantsPicker({ userObj: null, apiFn, esc, setPlantsCache: cfg.setPlantsCache });
    }
    modal.style.display = 'flex';
  }

  function closeUserModal(syncUrl) {
    const modal = document.getElementById('user-modal');
    if (modal) modal.style.display = 'none';
    if (syncUrl !== false && typeof root.syncAdminUrl === 'function') {
      root.syncAdminUrl({ modal: null, id: null });
    }
  }

  async function saveUser(opts) {
    const cfg = opts || {};
    const apiFn = cfg.apiFn || root.api;
    const notify = cfg.notify || (root.PBAdminUsersHelpers && root.PBAdminUsersHelpers.notify);
    const id = document.getElementById('f-user-id')?.value || '';
    const full_name = (document.getElementById('f-user-name')?.value || '').trim();
    const phone = (document.getElementById('f-user-phone')?.value || '').trim();
    const email = (document.getElementById('f-user-email')?.value || '').trim();
    const address = (document.getElementById('f-user-address')?.value || '').trim();
    const password = document.getElementById('f-user-pass')?.value || '';
    const role = document.getElementById('f-user-role')?.value || 'user';
    const farm_id = document.getElementById('f-user-farm-id')?.value;
    const view_plants_scope = document.getElementById('f-user-plants-scope')?.value || 'all';
    const view_history_from_date = document.getElementById('f-user-history-date')?.value || null;
    const allow_shared_history = document.getElementById('f-user-shared-history')?.checked;
    const allow_view_supplies = document.getElementById('f-user-view-supplies')?.checked;
    const assigned_plant_ids = Array.from(document.querySelectorAll('.user-assigned-plant-cb:checked')).map((cb) => parseInt(cb.value, 10));

    if (!full_name) { notify('Họ và tên là bắt buộc!', 'error'); return; }
    if (!phone && !email) { notify('Vui lòng nhập ít nhất Số điện thoại hoặc Email để làm tài khoản đăng nhập!', 'error'); return; }
    if (!id && !password) { notify('Mật khẩu là bắt buộc khi tạo tài khoản mới!', 'error'); return; }

    const btn = document.getElementById('user-save-btn');
    const oldText = btn ? btn.innerHTML : '';
    if (btn) { btn.innerHTML = '<span class="spinner"></span> Đang lưu...'; btn.disabled = true; }

    const payload = {
      full_name, phone: phone || null, email: email || null, address: address || null,
      role, farm_id: farm_id ? parseInt(farm_id, 10) : null,
      view_plants_scope, view_history_from_date, allow_shared_history, allow_view_supplies, assigned_plant_ids
    };
    if (password) payload.password = password;

    try {
      await apiFn(id ? `/users/${id}` : '/users', { method: id ? 'PUT' : 'POST', body: JSON.stringify(payload) });
      notify(id ? 'Cập nhật & gán trang trại thành công!' : 'Tạo người dùng mới thành công!');
      root._plantFiltersLoaded = false;
      closeUserModal(true);
      if (typeof cfg.onSaved === 'function') cfg.onSaved();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      if (btn) { btn.innerHTML = oldText; btn.disabled = false; }
    }
  }

  async function deleteUser(id, opts) {
    const cfg = opts || {};
    const apiFn = cfg.apiFn || root.api;
    const notify = cfg.notify || (root.PBAdminUsersHelpers && root.PBAdminUsersHelpers.notify);
    const list = typeof cfg.getUsers === 'function' ? cfg.getUsers() : [];
    const u = list.find((x) => x.id === id);
    const name = u ? u.full_name : 'người dùng này';
    if (!root.confirm(`Bạn có chắc chắn muốn xóa tài khoản của "${name}" không?\nThao tác này không thể khôi phục!`)) return;

    const row = document.querySelector(`tr[data-user-id="${id}"]`) || document.querySelector(`tr[data-pending-user-id="${id}"]`);
    if (row) row.classList.add('row-deleting');
    const prevUsers = [...list];

    setTimeout(() => {
      if (typeof cfg.setUsers === 'function') cfg.setUsers(list.filter((x) => x.id !== id));
      if (typeof cfg.onRefreshView === 'function') cfg.onRefreshView();
    }, 280);

    try {
      await apiFn(`/users/${id}`, { method: 'DELETE' });
      notify('Đã xóa người dùng thành công.');
      root._plantFiltersLoaded = false;
      if (typeof cfg.onDeleted === 'function') cfg.onDeleted();
    } catch (err) {
      notify('Lỗi xóa người dùng: ' + err.message, 'error');
      if (row) row.classList.remove('row-deleting');
      if (typeof cfg.setUsers === 'function') cfg.setUsers(prevUsers);
      if (typeof cfg.onRefreshView === 'function') cfg.onRefreshView();
    }
  }

  root.PBAdminUsersModal = { openUserModal, closeUserModal, saveUser, deleteUser };
})(typeof window !== 'undefined' ? window : globalThis);
