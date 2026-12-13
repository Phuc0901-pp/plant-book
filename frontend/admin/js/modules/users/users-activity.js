(function (root) {
  function bindStatusEvents(tbody, onOpenActivity) {
    if (!tbody) return;
    tbody.__pbOpenActivity = onOpenActivity;
    if (tbody.dataset && tbody.dataset.pbActivityBound === '1') return;
    if (tbody.dataset) tbody.dataset.pbActivityBound = '1';
    tbody.addEventListener('click', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('[data-activity-user-id]') : null;
      if (!btn || typeof tbody.__pbOpenActivity !== 'function') return;
      const uid = Number(btn.getAttribute('data-activity-user-id'));
      const uname = btn.getAttribute('data-activity-user-name') || '';
      tbody.__pbOpenActivity(uid, uname);
    });
  }

  function renderUserStatusTable(users, opts) {
    const cfg = opts || {};
    const helpers = root.PBAdminUsersHelpers;
    const esc = cfg.esc || helpers.escapeHtml;
    const fmtRel = cfg.formatRelativeTime || helpers.formatRelativeTime;
    const tbody = document.getElementById('users-status-table');
    if (!tbody) return;

    const list = Array.isArray(users) ? users : [];
    if (list.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5" class="empty-state">Không có dữ liệu.</td></tr>';
      return;
    }

    bindStatusEvents(tbody, cfg.onOpenActivity);
    tbody.innerHTML = list.map((u) => {
      const uid = Number(u.id) || 0;
      const statusHtml = u.is_online
        ? '<span class="badge" style="background:#dcfce7; color:#15803d; border: 1px solid #bbf7d0; padding: 4px 10px; border-radius: 20px; font-size: 11px; font-weight: 600;"><span class="dot-live" style="background:#22c55e; margin-right:4px;"></span> Trực tuyến</span>'
        : '<span class="badge" style="background:#f3f4f6; color:#4b5563; border: 1px solid #e5e7eb; padding: 4px 10px; border-radius: 20px; font-size: 11px; font-weight: 600;"><i data-lucide="circle-off" class="lucide-sm"></i> Ngoại tuyến</span>';
      const lastActiveStr = fmtRel(u.last_active_at);

      return `<tr data-user-id="${uid}">` +
        `<td style="font-weight: 600; color: var(--text-main);">${esc(u.full_name)}</td>` +
        `<td>${esc(u.email)}</td>` +
        `<td>${statusHtml}</td>` +
        `<td class="tabular-nums" style="color: var(--text-muted); font-size: 13px;">${esc(lastActiveStr)}</td>` +
        `<td><button type="button" class="btn btn-secondary btn-sm" data-activity-user-id="${uid}" data-activity-user-name="${esc(u.full_name)}"><i data-lucide="history" class="lucide-sm"></i> Xem lịch sử</button></td>` +
        '</tr>';
    }).join('');

    helpers.refreshIcons();
  }

  function filterUserStatuses(allUsers, opts) {
    const q = (document.getElementById('user-status-search')?.value || '').toLowerCase().trim();
    if (!q) {
      renderUserStatusTable(allUsers, opts);
      return;
    }
    const filtered = (Array.isArray(allUsers) ? allUsers : []).filter((u) =>
      (u.full_name || '').toLowerCase().includes(q) ||
      (u.email || '').toLowerCase().includes(q)
    );
    renderUserStatusTable(filtered, opts);
  }

  async function openUserActivityModal(userId, userName, opts) {
    const cfg = opts || {};
    const apiFn = cfg.apiFn || root.api;
    const helpers = root.PBAdminUsersHelpers;
    const esc = cfg.esc || helpers.escapeHtml;
    const notify = cfg.notify || helpers.notify;
    const modal = document.getElementById('user-activity-modal');
    const titleName = document.getElementById('activity-modal-username');
    const timeline = document.getElementById('user-activity-timeline');
    if (!modal || !timeline) return;

    if (titleName) titleName.textContent = userName || '';
    timeline.innerHTML = '<div class="empty-state"><i data-lucide="loader-2" class="lucide-spin lucide-sm"></i> Đang tải lịch sử hoạt động...</div>';
    modal.style.display = 'flex';

    try {
      const activities = await apiFn(`/users/${userId}/activities`);
      if (!activities || activities.length === 0) {
        timeline.innerHTML = '<div class="empty-state"><i data-lucide="history" class="lucide-sm"></i> Không có lịch sử hoạt động nào gần đây.</div>';
        return;
      }

      timeline.innerHTML = activities.map((act) => {
        let iconClass = 'info';
        if (act.activity_type === 'Đăng nhập') iconClass = 'login';
        if (act.activity_type === 'Đăng xuất') iconClass = 'logout';

        const timeStr = new Date(act.created_at).toLocaleString('vi-VN', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit'
        });

        return `<div class="timeline-item ${iconClass}">` +
          '<div class="timeline-marker"></div>' +
          '<div class="timeline-content">' +
          `<div class="timeline-time tabular-nums">${esc(timeStr)}</div>` +
          `<div class="timeline-title">${esc(act.activity_type)}</div>` +
          `<div class="timeline-desc">${esc(act.description || '')}</div>` +
          '</div></div>';
      }).join('');
    } catch (err) {
      notify('Lỗi tải lịch sử hoạt động: ' + err.message, 'error');
    }
  }

  function closeUserActivityModal() {
    const modal = document.getElementById('user-activity-modal');
    if (modal) modal.style.display = 'none';
  }

  root.PBAdminUsersActivity = {
    renderUserStatusTable,
    filterUserStatuses,
    openUserActivityModal,
    closeUserActivityModal
  };
})(typeof window !== 'undefined' ? window : globalThis);
