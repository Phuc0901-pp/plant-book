(function (root) {
  function setText(id, val) {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  }

  function setValue(id, val) {
    const el = document.getElementById(id);
    if (el) el.value = val;
  }

  function switchUserTab(tab, callbacks) {
    const tabs = ['manage', 'pending', 'status', 'resets', 'admin-profile'];
    tabs.forEach((t) => {
      const tabEl = document.getElementById(`user-tab-${t}`);
      const paneEl = document.getElementById(`pane-user-${t}`);
      if (tabEl) tabEl.classList.toggle('active', t === tab);
      if (paneEl) paneEl.style.display = t === tab ? 'block' : 'none';
    });

    const cb = callbacks || {};
    if (tab === 'pending' && typeof cb.onPending === 'function') cb.onPending();
    if (tab === 'resets' && typeof cb.onResets === 'function') cb.onResets();
    if (tab === 'admin-profile' && typeof cb.onAdminProfile === 'function') cb.onAdminProfile();
    if (root.PBAdminUsersHelpers) root.PBAdminUsersHelpers.refreshIcons();
  }

  async function loadAdminProfileData(opts) {
    const cfg = opts || {};
    const apiFn = cfg.apiFn || root.api;
    const notify = cfg.notify || (root.PBAdminUsersHelpers && root.PBAdminUsersHelpers.notify);

    try {
      const me = await apiFn('/auth/me');
      if (!me) return;
      if (typeof cfg.syncCurrentUser === 'function') cfg.syncCurrentUser(me);

      const avatarChar = (me.full_name || me.name || 'Admin').charAt(0).toUpperCase();
      setText('adm-profile-avatar-char', avatarChar);
      setText('adm-profile-fullname', me.full_name || me.name || 'Quản Trị Viên');
      setText('adm-profile-email', me.email || 'admin@plantbook.vn');
      setText('adm-profile-public-id', me.public_id || ('adm-' + me.id));
      setText('adm-profile-created-at', me.created_at ? new Date(me.created_at).toLocaleDateString('vi-VN') : 'Mặc định hệ thống');

      setValue('adm-input-fullname', me.full_name || me.name || '');
      setValue('adm-input-phone', me.phone || '');
      setValue('adm-input-email', me.email || '');
      setValue('adm-input-city', me.city || '');
    } catch (err) {
      console.error('Lỗi tải thông tin admin:', err);
      notify('Không thể tải thông tin tài khoản: ' + err.message, 'error');
    }
  }

  async function saveAdminProfileInfo(e, opts) {
    if (e && e.preventDefault) e.preventDefault();
    const cfg = opts || {};
    const apiFn = cfg.apiFn || root.api;
    const helpers = root.PBAdminUsersHelpers;
    const notify = cfg.notify || helpers.notify;
    const btn = document.getElementById('btn-save-adm-profile');
    const full_name = (document.getElementById('adm-input-fullname')?.value || '').trim();
    const phone = (document.getElementById('adm-input-phone')?.value || '').trim();
    const city = (document.getElementById('adm-input-city')?.value || '').trim();

    if (!full_name) {
      notify('Họ và tên không được để trống.', 'warning');
      return;
    }

    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<i data-lucide="loader-2" class="lucide-spin lucide-sm"></i> Đang lưu...';
    }

    try {
      const res = await apiFn('/auth/me', {
        method: 'PUT',
        body: JSON.stringify({ full_name, phone, city })
      });
      notify('Cập nhật thông tin cá nhân thành công!', 'success');
      if (res && res.user) {
        if (typeof cfg.syncCurrentUser === 'function') cfg.syncCurrentUser(res.user);
        setText('sb-user-name', res.user.full_name || res.user.name);
      }
      await loadAdminProfileData(cfg);
    } catch (err) {
      notify('Lỗi khi cập nhật thông tin: ' + err.message, 'error');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = '<i data-lucide="check" class="lucide-sm"></i> Lưu Thay Đổi';
      }
      helpers.refreshIcons();
    }
  }

  async function changeAdminPassword(e, opts) {
    if (e && e.preventDefault) e.preventDefault();
    const cfg = opts || {};
    const apiFn = cfg.apiFn || root.api;
    const helpers = root.PBAdminUsersHelpers;
    const notify = cfg.notify || helpers.notify;
    const btn = document.getElementById('btn-change-adm-pwd');
    const oldPassword = document.getElementById('adm-pwd-old')?.value || '';
    const newPassword = document.getElementById('adm-pwd-new')?.value || '';
    const confirmPassword = document.getElementById('adm-pwd-confirm')?.value || '';

    if (!oldPassword || !newPassword) {
      notify('Vui lòng nhập đầy đủ mật khẩu cũ và mới.', 'warning');
      return;
    }
    if (newPassword.length < 6) {
      notify('Mật khẩu mới phải có tối thiểu 6 ký tự.', 'warning');
      return;
    }
    if (newPassword !== confirmPassword) {
      notify('Mật khẩu xác nhận không khớp.', 'warning');
      return;
    }

    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<i data-lucide="loader-2" class="lucide-spin lucide-sm"></i> Đang đổi...';
    }

    try {
      await apiFn('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ oldPassword, newPassword })
      });
      notify('Đổi mật khẩu thành công!', 'success');
      document.getElementById('adm-pwd-form')?.reset();
    } catch (err) {
      notify('Lỗi đổi mật khẩu: ' + err.message, 'error');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = '<i data-lucide="key" class="lucide-sm"></i> Cập Nhật Mật Khẩu';
      }
      helpers.refreshIcons();
    }
  }

  root.PBAdminUsersProfile = {
    switchUserTab,
    loadAdminProfileData,
    saveAdminProfileInfo,
    changeAdminPassword
  };
})(typeof window !== 'undefined' ? window : globalThis);
