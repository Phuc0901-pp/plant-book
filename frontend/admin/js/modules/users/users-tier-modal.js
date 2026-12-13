(function (root) {
  function onTierOptionChange(tier) {
    const durSec = document.getElementById('pro-duration-section');
    if (durSec) {
      durSec.style.display = tier === 'pro' ? 'block' : 'none';
    }
  }

  function toggleUnlimitedTierDate(isUnlimited) {
    const dateInput = document.getElementById('tier-expires-date');
    if (!dateInput) return;
    if (isUnlimited) {
      dateInput.value = '';
      dateInput.disabled = true;
    } else {
      dateInput.disabled = false;
      if (!dateInput.value) {
        const d = new Date();
        d.setFullYear(d.getFullYear() + 1);
        dateInput.value = d.toISOString().slice(0, 10);
      }
    }
  }

  function setQuickTierDuration(preset) {
    const chkUnlimited = document.getElementById('chk-tier-unlimited');
    const dateInput = document.getElementById('tier-expires-date');
    if (!dateInput || !chkUnlimited) return;

    if (preset === 'unlimited') {
      chkUnlimited.checked = true;
      dateInput.value = '';
      dateInput.disabled = true;
      return;
    }

    chkUnlimited.checked = false;
    dateInput.disabled = false;
    const now = new Date();
    if (preset === '14days') now.setDate(now.getDate() + 14);
    else if (preset === '6months') now.setMonth(now.getMonth() + 6);
    else if (preset === '1year') now.setFullYear(now.getFullYear() + 1);
    else if (preset === '2years') now.setFullYear(now.getFullYear() + 2);
    dateInput.value = now.toISOString().slice(0, 10);
  }

  function openUserTierModal(userId, syncUrl, usersList) {
    const user = (Array.isArray(usersList) ? usersList : []).find((u) => u.id === userId);
    if (!user) return;

    if (syncUrl !== false && typeof root.syncAdminUrl === 'function') {
      root.syncAdminUrl({ modal: 'user-tier', id: userId || null });
    }

    const idEl = document.getElementById('tier-edit-user-id');
    const nameEl = document.getElementById('tier-edit-user-name');
    const emailEl = document.getElementById('tier-edit-user-email');
    const noteEl = document.getElementById('tier-admin-note');
    if (idEl) idEl.value = user.id;
    if (nameEl) nameEl.textContent = user.full_name || 'Nông hộ';
    if (emailEl) emailEl.textContent = user.phone || user.email || '';
    if (noteEl) noteEl.value = user.tier_admin_note || '';

    const tier = user.account_tier || 'normal';
    const rads = document.getElementsByName('opt-account-tier');
    for (const r of rads) {
      r.checked = r.value === tier;
    }
    onTierOptionChange(tier);

    const dateInput = document.getElementById('tier-expires-date');
    const chkUnlimited = document.getElementById('chk-tier-unlimited');
    if (dateInput && chkUnlimited) {
      if (user.tier_expires_at) {
        dateInput.value = new Date(user.tier_expires_at).toISOString().slice(0, 10);
        chkUnlimited.checked = false;
        dateInput.disabled = false;
      } else {
        dateInput.value = '';
        chkUnlimited.checked = true;
        dateInput.disabled = true;
      }
    }

    const modal = document.getElementById('modal-edit-user-tier');
    if (modal) modal.style.display = 'flex';
  }

  function closeUserTierModal(syncUrl) {
    const modal = document.getElementById('modal-edit-user-tier');
    if (modal) modal.style.display = 'none';
    if (syncUrl !== false && typeof root.syncAdminUrl === 'function') {
      root.syncAdminUrl({ modal: null, id: null });
    }
  }

  async function submitUserTierUpdate(opts) {
    const cfg = opts || {};
    const apiFn = cfg.apiFn || root.api;
    const notify = cfg.notify || (root.PBAdminUsersHelpers && root.PBAdminUsersHelpers.notify);
    const userId = document.getElementById('tier-edit-user-id')?.value;
    const rads = document.getElementsByName('opt-account-tier');
    let selectedTier = 'normal';
    for (const r of rads) {
      if (r.checked) selectedTier = r.value;
    }

    const isUnlimited = document.getElementById('chk-tier-unlimited')?.checked;
    const expiresDate = document.getElementById('tier-expires-date')?.value;
    const adminNote = document.getElementById('tier-admin-note')?.value || '';

    let tier_expires_at = null;
    if (selectedTier === 'pro' && !isUnlimited && expiresDate) {
      tier_expires_at = new Date(expiresDate).toISOString();
    }

    const btn = document.getElementById('btn-submit-user-tier');
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<i data-lucide="loader-2" class="lucide-spin lucide-sm"></i> Đang lưu...';
    }

    try {
      await apiFn(`/users/${userId}/tier`, {
        method: 'PUT',
        body: JSON.stringify({
          account_tier: selectedTier,
          tier_expires_at,
          tier_admin_note: adminNote
        })
      });
      notify('Đã cập nhật gói cước tài khoản thành công!');
      closeUserTierModal(true);
      if (typeof cfg.onSaved === 'function') cfg.onSaved();
    } catch (err) {
      notify('Lỗi cập nhật gói cước: ' + err.message, 'error');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = '<i data-lucide="save" class="lucide-sm"></i> Lưu Kích Hoạt PRO';
      }
    }
  }

  root.PBAdminUsersTierModal = {
    openUserTierModal,
    closeUserTierModal,
    onTierOptionChange,
    toggleUnlimitedTierDate,
    setQuickTierDuration,
    submitUserTierUpdate
  };
})(typeof window !== 'undefined' ? window : globalThis);
