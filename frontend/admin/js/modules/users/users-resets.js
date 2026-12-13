(function (root) {
  function bindResetEvents(tbody, handlers) {
    if (!tbody) return;
    tbody.__pbResetHandlers = handlers || {};
    if (tbody.dataset && tbody.dataset.pbResetsBound === '1') return;
    if (tbody.dataset) tbody.dataset.pbResetsBound = '1';
    tbody.addEventListener('click', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('[data-reset-action]') : null;
      if (!btn) return;
      const act = btn.getAttribute('data-reset-action');
      const h = tbody.__pbResetHandlers || {};
      if (act === 'approve' && typeof h.onApprove === 'function') {
        h.onApprove(btn.getAttribute('data-reset-token') || '');
      } else if (act === 'delete' && typeof h.onDelete === 'function') {
        h.onDelete(Number(btn.getAttribute('data-reset-id')) || 0);
      }
    });
  }

  function buildResetRowHtml(r, esc, formatActorCell) {
    const isPending = r.status === 'pending';
    const statusBadge = isPending
      ? '<span class="badge" style="background:#fffbeb; color:#b45309; border:1px solid #fef3c7;">Đang chờ duyệt</span>'
      : r.status === 'approved'
        ? '<span class="badge" style="background:#f0fdf4; color:#16a34a; border:1px solid #bbf7d0;">Đã phê duyệt</span>'
        : '<span class="badge" style="background:#fef2f2; color:#dc2626; border:1px solid #fee2e2;">Đã từ chối</span>';

    const dateStr = new Date(r.created_at).toLocaleString('vi-VN');
    const actorHtml = typeof formatActorCell === 'function'
      ? formatActorCell(r)
      : `<strong>${esc(r.full_name || r.email)}</strong><br><span style="font-size:12px; color:var(--text-muted);">${esc(r.email)}</span>`;
    const approveBtn = isPending
      ? `<button type="button" class="btn btn-sm btn-primary" data-reset-action="approve" data-reset-token="${esc(r.token)}" style="background:var(--green); font-size:11.5px; padding:4px 8px; font-weight:700; border-radius:6px; display:inline-flex; align-items:center; gap:4px; white-space:nowrap;" title="Phê duyệt cấp mật khẩu mới"><i data-lucide="check" class="lucide-sm"></i> Duyệt &amp; Cấp MK</button>`
      : '';

    return '<tr>' +
      `<td>${actorHtml}</td>` +
      `<td>${esc(r.identity)} ${r.note ? `<br><small style="color:var(--gray-500)">Ghi chú: "${esc(r.note)}"</small>` : ''}</td>` +
      `<td class="tabular-nums">${esc(dateStr)}</td>` +
      `<td>${statusBadge}</td>` +
      '<td style="text-align:center;"><div style="display:flex; gap:6px; justify-content:center; align-items:center; flex-wrap:nowrap;">' +
      approveBtn +
      `<button type="button" class="btn btn-sm" data-reset-action="delete" data-reset-id="${Number(r.id) || 0}" style="background:#fee2e2; color:#dc2626; border:1px solid #fecdd3; font-size:11.5px; padding:4px 8px; font-weight:700; border-radius:6px; cursor:pointer; display:inline-flex; align-items:center; gap:4px; white-space:nowrap; transition:all 0.15s ease;" title="Xóa vĩnh viễn yêu cầu này khỏi hệ thống"><i data-lucide="trash-2" class="lucide-sm"></i> Xóa</button>` +
      '</div></td></tr>';
  }

  async function loadResetRequests(opts) {
    const cfg = opts || {};
    const apiFn = cfg.apiFn || root.api;
    const helpers = root.PBAdminUsersHelpers;
    const esc = cfg.esc || helpers.escapeHtml;
    const tbody = document.getElementById('reset-requests-table');
    const badge = document.getElementById('reset-badge');

    try {
      const requests = await apiFn('/auth/reset-requests');
      const pendingCount = (requests || []).filter((r) => r.status === 'pending').length;
      helpers.rollKpiDigit(document.getElementById('cnt-user-resets-kpi'), pendingCount);

      if (badge) {
        if (pendingCount > 0) {
          badge.textContent = pendingCount;
          badge.style.display = 'inline-block';
        } else {
          badge.style.display = 'none';
        }
      }

      if (!tbody) return;
      if (!requests || requests.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="empty-state">Không có yêu cầu cấp lại mật khẩu nào.</td></tr>';
        return;
      }

      bindResetEvents(tbody, { onApprove: cfg.onApprove, onDelete: cfg.onDelete });
      tbody.innerHTML = requests.map((r) => buildResetRowHtml(r, esc, cfg.formatActorCell)).join('');
      helpers.refreshIcons();
    } catch (err) {
      console.warn('Lỗi tải yêu cầu cấp mật khẩu:', err);
    }
  }

  async function approveResetRequestFromAdmin(token, opts) {
    const cfg = opts || {};
    const notify = cfg.notify || (root.PBAdminUsersHelpers && root.PBAdminUsersHelpers.notify);
    if (!root.confirm('Bạn có chắc chắn muốn phê duyệt cấp mật khẩu mới cho tài khoản này?')) return;
    try {
      const res = await root.fetch(`/api/auth/approve-reset-password?token=${encodeURIComponent(token)}`);
      if (res.ok) {
        notify('Đã phê duyệt và gửi mật khẩu mới về email khách hàng!', 'success');
        if (typeof cfg.onReload === 'function') cfg.onReload();
      } else {
        notify('Thao tác không thành công', 'error');
      }
    } catch (e) {
      notify('Lỗi: ' + e.message, 'error');
    }
  }

  async function deleteResetRequest(id, opts) {
    const cfg = opts || {};
    const apiFn = cfg.apiFn || root.api;
    const notify = cfg.notify || (root.PBAdminUsersHelpers && root.PBAdminUsersHelpers.notify);
    if (!root.confirm('Bạn có chắc chắn muốn xóa vĩnh viễn yêu cầu cấp lại mật khẩu này khỏi hệ thống?')) return;
    try {
      const res = await apiFn(`/auth/reset-requests/${id}`, { method: 'DELETE' });
      notify(res.message || 'Đã xóa vĩnh viễn yêu cầu cấp lại mật khẩu!', 'success');
      if (typeof cfg.onReload === 'function') cfg.onReload();
    } catch (err) {
      notify('Lỗi xóa yêu cầu: ' + err.message, 'error');
    }
  }

  async function clearHandledResetRequests(opts) {
    const cfg = opts || {};
    const apiFn = cfg.apiFn || root.api;
    const notify = cfg.notify || (root.PBAdminUsersHelpers && root.PBAdminUsersHelpers.notify);
    if (!root.confirm('Bạn có chắc chắn muốn xóa tất cả các yêu cầu cấp mật khẩu ĐÃ XỬ LÝ (Đã duyệt / Đã từ chối)?')) return;
    try {
      const res = await apiFn('/auth/reset-requests?scope=handled', { method: 'DELETE' });
      notify(res.message || 'Đã xóa các yêu cầu đã xử lý!', 'success');
      if (typeof cfg.onReload === 'function') cfg.onReload();
    } catch (err) {
      notify('Lỗi xóa: ' + err.message, 'error');
    }
  }

  async function clearAllResetRequests(opts) {
    const cfg = opts || {};
    const apiFn = cfg.apiFn || root.api;
    const notify = cfg.notify || (root.PBAdminUsersHelpers && root.PBAdminUsersHelpers.notify);
    if (!root.confirm('⚠️ CẢNH BÁO NGUY HIỂM:\n\nBạn có chắc chắn muốn XÓA VĨNH VIỄN TOÀN BỘ danh sách yêu cầu cấp lại mật khẩu trong hệ thống?')) return;
    try {
      const res = await apiFn('/auth/reset-requests?scope=all', { method: 'DELETE' });
      notify(res.message || 'Đã xóa toàn bộ yêu cầu cấp lại mật khẩu!', 'success');
      if (typeof cfg.onReload === 'function') cfg.onReload();
    } catch (err) {
      notify('Lỗi xóa toàn bộ: ' + err.message, 'error');
    }
  }

  root.PBAdminUsersResets = {
    loadResetRequests,
    approveResetRequestFromAdmin,
    deleteResetRequest,
    clearHandledResetRequests,
    clearAllResetRequests
  };
})(typeof window !== 'undefined' ? window : globalThis);
