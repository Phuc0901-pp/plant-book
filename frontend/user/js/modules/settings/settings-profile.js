(function (root) {
  var _bound = false;

  function _populateProfileForm(user) {
    var h = root.PBSettingsHelpers;
    h.setVal('settings-fullname', user.full_name || '');
    h.setVal('settings-email', user.email || '');
    h.setVal('settings-phone', user.phone || '');
    h.setVal('settings-city', user.city || '');
    h.setVal('settings-country', user.country || '');
    var genderSel = document.getElementById('settings-gender');
    if (genderSel) genderSel.value = user.gender || '';
    var joinEl = document.getElementById('settings-joined');
    if (joinEl && user.created_at) {
      joinEl.textContent = new Date(user.created_at).toLocaleDateString('vi-VN', { year: 'numeric', month: 'long', day: 'numeric' });
    }
  }

  function _renderAvatar(url, name) {
    var img = document.getElementById('settings-avatar-img');
    var init = document.getElementById('settings-avatar-initials');
    if (!img || !init) return;
    if (url) {
      img.src = url;
      img.classList.remove('hidden');
      init.classList.add('hidden');
    } else {
      img.classList.add('hidden');
      init.classList.remove('hidden');
      init.textContent = (name || 'N').charAt(0).toUpperCase();
    }
  }

  function _bindEvents(deps) {
    if (_bound) return;
    _bound = true;
    var avatarWrap = document.getElementById('settings-avatar-wrap');
    var avatarInput = document.getElementById('settings-avatar-input');
    if (avatarWrap && avatarInput) {
      avatarWrap.addEventListener('click', function () { avatarInput.click(); });
      avatarInput.addEventListener('change', function (e) {
        if (e.target.files && e.target.files[0]) uploadUserAvatar(e.target.files[0], deps);
      });
    }
    var saveBtn = document.getElementById('settings-save-profile');
    if (saveBtn) saveBtn.addEventListener('click', function () { saveUserProfile(deps); });
    var pwBtn = document.getElementById('settings-change-password');
    if (pwBtn) pwBtn.addEventListener('click', function () { changeUserPassword(deps); });
  }

  async function loadUserSettings(deps) {
    var h = root.PBSettingsHelpers;
    try {
      var user = await deps.api('/auth/me');
      root._currentUserProfile = user;
      var isSubAccount = h.isSubAccountUser(user);
      if (root.PBSettingsRbacUi) root.PBSettingsRbacUi.applySubRoleUiRestrictions(user);
      _populateProfileForm(user);
      _renderAvatar(user.avatar_url, user.full_name);
      _bindEvents(deps);
      if (isSubAccount) {
        root.PBSettingsSubtabs.switchSettingsSubtab('profile', deps);
      } else {
        root.PBSettingsSubtabs.switchSettingsSubtab('thresholds', deps);
        if (deps && typeof deps.loadThresholdRules === 'function') deps.loadThresholdRules();
      }
    } catch (err) {
      h.notify(deps, 'Không thể tải thông tin tài khoản.', 'error');
    }
  }

  async function uploadUserAvatar(file, deps) {
    var h = root.PBSettingsHelpers;
    var preview = document.getElementById('settings-avatar-img');
    var wrap = document.getElementById('settings-avatar-wrap');
    var reader = new FileReader();
    reader.onload = function (e) {
      if (preview) { preview.src = e.target.result; preview.classList.remove('hidden'); }
      var init = document.getElementById('settings-avatar-initials');
      if (init) init.classList.add('hidden');
    };
    reader.readAsDataURL(file);
    if (wrap) wrap.classList.add('uploading');
    try {
      var form = new FormData();
      form.append('avatar', file);
      var apiBase = (deps && deps.API) || '/api';
      var res = await fetch(apiBase + '/auth/avatar', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + (localStorage.getItem('pb_token') || '') },
        body: form
      });
      var data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Lỗi tải ảnh');
      h.notify(deps, 'Đã cập nhật ảnh đại diện!', 'success');
    } catch (err) {
      h.notify(deps, 'Lỗi: ' + err.message, 'error');
    } finally {
      if (wrap) wrap.classList.remove('uploading');
    }
  }

  function _resetBtnSaved(btn, orig, label) {
    if (!btn) return;
    btn.innerHTML = '<i data-lucide="check" class="lucide-sm"></i> ' + label;
    btn.classList.add('saved');
    setTimeout(function () { btn.innerHTML = orig; btn.classList.remove('saved'); btn.disabled = false; }, 2500);
  }

  async function saveUserProfile(deps) {
    var h = root.PBSettingsHelpers;
    var btn = document.getElementById('settings-save-profile');
    var orig = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.innerHTML = '<i data-lucide="loader-2" class="lucide-spin lucide-sm"></i> Đang lưu...'; }
    try {
      var payload = {
        full_name: h.getVal('settings-fullname'),
        phone: h.getVal('settings-phone'),
        city: h.getVal('settings-city'),
        country: h.getVal('settings-country'),
        gender: h.getVal('settings-gender')
      };
      if (!payload.full_name.trim()) { h.notify(deps, 'Họ và tên không được bỏ trống.', 'error'); return; }
      var data = await deps.api('/auth/me', { method: 'PUT', body: JSON.stringify(payload) });
      if (data.success) {
        h.notify(deps, 'Đã cập nhật thông tin cá nhân!', 'success');
        _resetBtnSaved(btn, orig, 'Đã lưu');
      }
    } catch (err) {
      h.notify(deps, 'Lỗi: ' + err.message, 'error');
      if (btn) { btn.disabled = false; btn.innerHTML = orig; }
    }
  }

  async function changeUserPassword(deps) {
    var h = root.PBSettingsHelpers;
    var btn = document.getElementById('settings-change-password');
    var orig = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.innerHTML = '<i data-lucide="loader-2" class="lucide-spin lucide-sm"></i> Đang xử lý...'; }
    var oldPw = h.getVal('settings-old-password');
    var newPw = h.getVal('settings-new-password');
    var confPw = h.getVal('settings-confirm-password');
    if (!oldPw || !newPw || !confPw) { h.notify(deps, 'Vui lòng điền đầy đủ các trường mật khẩu.', 'error'); if (btn) { btn.disabled = false; btn.innerHTML = orig; } return; }
    if (newPw !== confPw) { h.notify(deps, 'Mật khẩu mới và xác nhận không khớp.', 'error'); if (btn) { btn.disabled = false; btn.innerHTML = orig; } return; }
    if (newPw.length < 6) { h.notify(deps, 'Mật khẩu mới phải có ít nhất 6 ký tự.', 'error'); if (btn) { btn.disabled = false; btn.innerHTML = orig; } return; }
    try {
      var data = await deps.api('/auth/change-password', { method: 'POST', body: JSON.stringify({ oldPassword: oldPw, newPassword: newPw }) });
      if (data.success) {
        h.notify(deps, 'Đổi mật khẩu thành công!', 'success');
        ['settings-old-password', 'settings-new-password', 'settings-confirm-password'].forEach(function (id) { h.setVal(id, ''); });
        _resetBtnSaved(btn, orig, 'Thành công');
      }
    } catch (err) {
      h.notify(deps, 'Lỗi: ' + err.message, 'error');
      if (btn) { btn.disabled = false; btn.innerHTML = orig; }
    }
  }

  root.PBSettingsProfile = {
    loadUserSettings: loadUserSettings,
    uploadUserAvatar: uploadUserAvatar,
    saveUserProfile: saveUserProfile,
    changeUserPassword: changeUserPassword
  };
})(typeof window !== 'undefined' ? window : globalThis);
