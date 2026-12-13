(function (root) {
  function bindPendingEvents(tbody, handlers) {
    if (!tbody) return;
    tbody.__pbPendingHandlers = handlers || {};
    if (tbody.dataset && tbody.dataset.pbPendingBound === '1') return;
    if (tbody.dataset) tbody.dataset.pbPendingBound = '1';
    tbody.addEventListener('click', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('[data-pending-action]') : null;
      if (!btn) return;
      const act = btn.getAttribute('data-pending-action');
      const id = Number(btn.getAttribute('data-pending-id'));
      const h = tbody.__pbPendingHandlers || {};
      if (act === 'approve' && typeof h.onApprove === 'function') h.onApprove(id);
      else if (act === 'delete' && typeof h.onDelete === 'function') h.onDelete(id);
    });
  }

  function buildPendingRowHtml(u, esc) {
    const uid = Number(u.id) || 0;
    const dateStr = new Date(u.created_at).toLocaleString('vi-VN');
    const areaStr = u.farm_area ? ` - ${u.farm_area} ha` : '';
    const cropInfo = u.plant_type
      ? `${u.plant_type} (${u.plant_variety || 'Giống địa phương'} - ${u.plant_age || 1} năm)${areaStr}`
      : 'Chưa khai báo';

    return `<tr data-pending-user-id="${uid}">` +
      `<td><strong>${esc(u.full_name)}</strong><br><span class="tabular-nums" style="font-size:12px; color:var(--text-muted);">${esc(u.phone)}</span></td>` +
      '<td><span class="badge" style="background:#fef3c7; color:#b45309; border:1px solid #fde68a;">Chờ Admin duyệt</span></td>' +
      `<td>${esc(cropInfo)}</td>` +
      `<td class="tabular-nums">${esc(u.gender || '—')} / ${esc(u.dob || '—')}</td>` +
      `<td class="tabular-nums" style="font-size:12px; color:var(--text-muted);">${esc(dateStr)}</td>` +
      '<td><div style="display:flex; gap:6px;">' +
      `<button type="button" class="btn btn-sm btn-primary" data-pending-action="approve" data-pending-id="${uid}" style="background:var(--green); font-size:12px; padding:5px 12px;"><i data-lucide="check" class="lucide-sm"></i> Phê duyệt &amp; Mở khóa</button>` +
      `<button type="button" class="btn btn-sm btn-danger" data-pending-action="delete" data-pending-id="${uid}" style="font-size:12px; padding:5px 10px;"><i data-lucide="x" class="lucide-sm"></i> Từ chối</button>` +
      '</div></td></tr>';
  }

  async function loadPendingFarmerUsers(opts) {
    const cfg = opts || {};
    const apiFn = cfg.apiFn || root.api;
    const helpers = root.PBAdminUsersHelpers;
    const esc = cfg.esc || helpers.escapeHtml;
    const tbody = document.getElementById('pending-users-table');
    const badge = document.getElementById('pending-users-count-badge');
    if (!tbody) return;

    try {
      const pendingUsers = await apiFn('/users/pending');
      const count = pendingUsers ? pendingUsers.length : 0;
      helpers.rollKpiDigit(document.getElementById('cnt-user-pending-kpi'), count);

      if (badge) {
        badge.textContent = count;
        badge.style.display = count > 0 ? 'inline-block' : 'none';
      }

      if (!pendingUsers || pendingUsers.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="empty-state"><i data-lucide="check-circle-2" class="lucide-sm" style="color:var(--green)"></i> Tất cả tài khoản nông hộ đã được phê duyệt.</td></tr>';
        helpers.refreshIcons();
        return;
      }

      bindPendingEvents(tbody, { onApprove: cfg.onApprove, onDelete: cfg.onDelete });
      tbody.innerHTML = pendingUsers.map((u) => buildPendingRowHtml(u, esc)).join('');
      helpers.refreshIcons();
    } catch (err) {
      console.warn('Lỗi tải danh sách chờ duyệt:', err);
    }
  }

  async function approveFarmerUser(userId, opts) {
    const cfg = opts || {};
    const apiFn = cfg.apiFn || root.api;
    const notify = cfg.notify || (root.PBAdminUsersHelpers && root.PBAdminUsersHelpers.notify);
    if (!root.confirm('Bạn có chắc chắn muốn PHÊ DUYỆT và MỞ KHÓA tài khoản Nông hộ này?')) return;
    try {
      const res = await apiFn(`/users/${userId}/approve`, { method: 'PUT' });
      notify(res.message || 'Đã phê duyệt tài khoản nông hộ thành công!');
      if (typeof cfg.onApproved === 'function') cfg.onApproved();
    } catch (e) {
      notify('Lỗi khi phê duyệt: ' + e.message, 'error');
    }
  }

  root.PBAdminUsersPending = {
    loadPendingFarmerUsers,
    approveFarmerUser
  };
})(typeof window !== 'undefined' ? window : globalThis);
