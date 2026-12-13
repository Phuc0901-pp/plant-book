(function (root) {
  function bindTableEvents(tbody, handlers) {
    if (!tbody) return;
    tbody.__pbUserHandlers = handlers || {};
    if (tbody.dataset && tbody.dataset.pbUsersBound === '1') return;
    if (tbody.dataset) tbody.dataset.pbUsersBound = '1';
    tbody.addEventListener('click', (e) => {
      if (e.target && e.target.closest && e.target.closest('[data-copy-text]')) return;
      const btn = e.target && e.target.closest ? e.target.closest('[data-user-action]') : null;
      if (!btn) return;
      const act = btn.getAttribute('data-user-action');
      const id = Number(btn.getAttribute('data-user-id'));
      const h = tbody.__pbUserHandlers || {};
      if (act === 'tier' && typeof h.onTier === 'function') h.onTier(id);
      else if (act === 'edit' && typeof h.onEdit === 'function') h.onEdit(id);
      else if (act === 'delete' && typeof h.onDelete === 'function') h.onDelete(id);
    });
  }

  function renderFallbackButtons(pagBtns, page, totalPages, windowStart, onPageChange) {
    pagBtns.textContent = '';
    const mkBtn = (label, target, disabled, active, html) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn btn-sm ' + (active ? '' : 'btn-secondary');
      b.disabled = !!disabled;
      if (html) b.innerHTML = html;
      else b.textContent = String(label);
      b.style.cssText = active
        ? 'min-width:34px; height:34px; padding:0 8px; font-size:12.5px; font-weight:800; border-radius:8px; border:2px solid #059669; background:#059669; color:#ffffff; cursor:pointer;'
        : 'min-width:34px; height:34px; padding:6px 12px; font-size:12px; font-weight:700; border-radius:8px;' + (disabled ? 'opacity:0.4; cursor:not-allowed;' : 'cursor:pointer;');
      b.addEventListener('click', () => { if (!disabled && typeof onPageChange === 'function') onPageChange(target); });
      return b;
    };
    pagBtns.appendChild(mkBtn('', page - 1, page === 1, false, '<i data-lucide="chevron-left" class="lucide-xs"></i> Trước'));
    for (let i = 0; i < 3; i++) {
      const p = windowStart + i;
      if (p <= totalPages) pagBtns.appendChild(mkBtn(p, p, false, p === page, ''));
    }
    pagBtns.appendChild(mkBtn('', page + 1, page === totalPages, false, 'Sau <i data-lucide="chevron-right" class="lucide-xs"></i>'));
  }

  function renderUsersPagination(pagInfo, pagBtns, currentPage, totalItems, pageSize, windowStart, onPageChange) {
    const totalPages = Math.ceil(totalItems / pageSize) || 1;
    const startIdx = (currentPage - 1) * pageSize;
    const endIdx = Math.min(startIdx + pageSize, totalItems);
    if (pagInfo) {
      pagInfo.classList.add('tabular-nums');
      pagInfo.textContent = `Hiển thị ${startIdx + 1} - ${endIdx} trong tổng số ${totalItems} người dùng (Trang ${currentPage}/${totalPages})`;
    }
    if (!pagBtns) return;
    pagBtns.classList.add('tabular-nums');
    if (root.LucianPager449 && typeof root.LucianPager449.render === 'function') {
      root.LucianPager449.render(pagBtns, { page: currentPage, totalPages, onChange: (p) => { if (typeof onPageChange === 'function') onPageChange(p); } });
      return;
    }
    renderFallbackButtons(pagBtns, currentPage, totalPages, windowStart, onPageChange);
  }

  function buildUserRowHtml(u, ctx) {
    const esc = ctx.esc;
    const badges = root.PBAdminUsersBadges;
    const isSelf = Boolean(ctx.currentUser && ctx.currentUser.id === u.id);
    const selfBadge = isSelf ? ' <span style="font-size: 10px; background: #dbeafe; color: #1e40af; padding: 2px 6px; border-radius: 4px; font-weight: 700; margin-left: 4px;">Bạn</span>' : '';
    const publicId = u.public_id || (typeof ctx.genPublicId === 'function' ? ctx.genPublicId(u.role, u.id) : (u.role === 'admin' ? `adm-${u.id}` : `usr-${u.id}`));
    const childCount = ctx.hierarchicalUsers.filter((x) => x.parent_user_id === u.id).length;
    const dateStr = u.created_at ? new Date(u.created_at).toLocaleDateString('vi-VN', { year: 'numeric', month: '2-digit', day: '2-digit' }) : '—';
    const initialLetter = esc((u.full_name || 'U').charAt(0).toUpperCase());
    const isChild = Boolean(u._depth && u._depth > 0);
    const parentName = u.parent_user_name || (u._parentObj ? u._parentObj.full_name : '');
    const treeConnectorHtml = isChild
      ? `<div style="display:inline-flex; align-items:center; gap:5px; margin-top:4px; background:#f1f5f9; padding:2px 7px; border-radius:6px; font-size:11px; color:#475569; border-left:3px solid #059669;"><i data-lucide="corner-down-right" class="lucide-sm" style="color:#059669;"></i><span>Trực thuộc: <strong style="color:#0f172a;">${esc(parentName || `Nông hộ #${u.parent_user_id}`)}</strong></span></div>`
      : '';
    const avatarBg = isChild ? '#f8fafc' : (u.role === 'admin' ? '#fef2f2' : '#ecfdf5');
    const avatarColor = isChild ? '#475569' : (u.role === 'admin' ? '#b91c1c' : '#059669');
    const avatarBorder = isChild ? '1.5px solid #cbd5e1' : (u.role === 'admin' ? '1.5px solid #fca5a5' : '1.5px solid #a7f3d0');
    const uid = Number(u.id) || 0;
    const deleteBtn = isSelf
      ? '<button type="button" class="btn btn-secondary btn-sm" disabled style="opacity:0.4; cursor:not-allowed; padding:4px 8px; font-size:11px;" title="Bạn không thể tự xóa tài khoản của mình"><i data-lucide="trash-2" class="lucide-sm"></i></button>'
      : `<button type="button" class="btn btn-sm" data-user-action="delete" data-user-id="${uid}" style="background:#fef2f2; border:1px solid #fca5a5; border-radius:6px; color:#dc2626; padding:4px 8px; font-size:11px; cursor:pointer;" title="Xóa tài khoản"><i data-lucide="trash-2" class="lucide-sm"></i></button>`;

    return `<tr data-user-id="${uid}" style="border-bottom:1px solid #f1f5f9; font-size:13px; ${isChild ? 'background:#fafcff;' : ''}">` +
      `<td style="padding:12px 16px; ${isChild ? 'padding-left:36px;' : ''}"><div style="display:flex; align-items:flex-start; gap:10px;">` +
      `<div style="width:34px; height:34px; border-radius:50%; background:${avatarBg}; color:${avatarColor}; font-weight:800; display:flex; align-items:center; justify-content:center; font-size:14px; flex-shrink:0; border:${avatarBorder}; margin-top:2px;">${initialLetter}</div>` +
      `<div><div style="font-weight:800; color:#0f172a; font-size:13.5px;">${esc(u.full_name)}${selfBadge}</div>` +
      `<div style="margin-top:2px; display:flex; align-items:center; gap:6px; flex-wrap:wrap;"><span class="u008" style="display:inline-flex; align-items:center; gap:4px;"><span style="background:#f1f5f9; color:#475569; border:1px solid #cbd5e1; font-size:10px; font-weight:700; font-family:monospace; padding:1px 6px; border-radius:6px;" title="Mã ID định danh">ID: ${esc(publicId)}</span>` +
      `<button type="button" class="u008" data-copy-text="${esc(publicId)}" title="Sao chép mã ID" style="border:1px solid #cbd5e1; background:#ffffff; color:#475569; border-radius:5px; padding:1px 5px; font-size:10px; cursor:pointer;"><i data-lucide="copy" class="lucide-xs"></i></button></span>` +
      `${isChild ? '<span style="font-size:10px; background:#e0e7ff; color:#3730a3; padding:1px 6px; border-radius:4px; font-weight:700;">Nhân sự cấp dưới</span>' : ''}</div>${treeConnectorHtml}</div></div></td>` +
      `<td style="color:#334155;"><div class="tabular-nums" style="font-weight:600;"><i data-lucide="phone" class="lucide-sm" style="font-size:10.5px; color:#059669;"></i> ${esc(u.phone || '—')}</div>` +
      `<div style="font-size:11.5px; color:#64748b; margin-top:2px;"><i data-lucide="mail" class="lucide-sm" style="font-size:10px;"></i> ${esc(u.email || '—')}</div>` +
      `${u.address ? `<div style="font-size:11px; color:#475569; margin-top:2px;"><i data-lucide="map-pin" class="lucide-sm" style="font-size:10px; color:#ea580c;"></i> ${esc(u.address)}</div>` : ''}</td>` +
      `<td>${badges.buildFarmBadge(u, esc)}</td><td>${badges.buildTierBadge(u)}</td><td>${badges.buildRoleBadge(u, childCount)}</td>` +
      `<td class="tabular-nums" style="color:#64748b; font-size:12px;">${dateStr}</td>` +
      `<td style="text-align:center;"><div style="display:inline-flex; gap:6px;">` +
      `<button type="button" class="btn btn-sm" data-user-action="tier" data-user-id="${uid}" style="background:#ecfdf5; border:1px solid #a7f3d0; color:#047857; font-weight:700; padding:4px 8px; font-size:11px; border-radius:6px; cursor:pointer;" title="Quản lý gói cước PRO"><i data-lucide="crown" class="lucide-sm" style="color:#059669"></i> PRO</button>` +
      `<button type="button" class="btn btn-sm" data-user-action="edit" data-user-id="${uid}" style="background:#f8fafc; border:1px solid #cbd5e1; color:#0284c7; font-weight:700; padding:4px 8px; font-size:11px; border-radius:6px; cursor:pointer;" title="Chỉnh sửa hồ sơ &amp; gán trại"><i data-lucide="edit-3" class="lucide-sm"></i></button>` +
      `${deleteBtn}</div></td></tr>`;
  }

  function applyFilterGroupButtonStyles(group) {
    const colors = { admin: '#b91c1c', pro: '#047857', normal: '#64748b' };
    document.querySelectorAll('.user-filter-btn').forEach((btn) => {
      const isAct = btn.dataset.filter === group;
      btn.classList.toggle('active', isAct);
      btn.style.background = isAct ? '#059669' : '#ffffff';
      btn.style.color = isAct ? '#ffffff' : (colors[btn.dataset.filter] || '#334155');
      btn.style.borderColor = isAct ? '#059669' : '#cbd5e1';
      btn.style.fontWeight = isAct ? '800' : '700';
    });
  }

  function renderUsersTable(opts) {
    const tbody = document.getElementById('users-table');
    const pagInfo = document.getElementById('users-pagination-info');
    const pagBtns = document.getElementById('users-pagination-btns');
    if (!tbody) return;
    const users = Array.isArray(opts.users) ? opts.users : [];
    const helpers = root.PBAdminUsersHelpers;
    const esc = opts.esc || helpers.escapeHtml;

    if (users.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" class="empty-state">Không tìm thấy tài khoản người dùng nào phù hợp với bộ lọc.</td></tr>';
      if (pagInfo) pagInfo.textContent = 'Hiển thị 0 người dùng';
      if (pagBtns) pagBtns.innerHTML = '';
      return;
    }

    const hierarchicalUsers = root.PBAdminUsersTree.buildUserHierarchyTree(users);
    const pageSize = opts.pageSize || 10;
    const totalItems = hierarchicalUsers.length;
    const totalPages = Math.ceil(totalItems / pageSize) || 1;
    const curPage = Math.max(1, Math.min(totalPages, Number(opts.page) || 1));
    if (typeof opts.syncPage === 'function') opts.syncPage(curPage);

    const startIdx = (curPage - 1) * pageSize;
    const pageUsers = hierarchicalUsers.slice(startIdx, Math.min(startIdx + pageSize, totalItems));
    bindTableEvents(tbody, { onTier: opts.onTier, onEdit: opts.onEdit, onDelete: opts.onDelete });
    tbody.innerHTML = pageUsers.map((u) => buildUserRowHtml(u, { esc, currentUser: opts.currentUser, genPublicId: opts.genPublicId, hierarchicalUsers })).join('');

    renderUsersPagination(pagInfo, pagBtns, curPage, totalItems, pageSize, opts.windowStart || 1, opts.onPageChange);
    if (root.LucianCopy008 && typeof root.LucianCopy008.bind === 'function') root.LucianCopy008.bind(tbody);
    helpers.refreshIcons();
  }

  root.PBAdminUsersTable = { renderUsersTable, applyFilterGroupButtonStyles };
})(typeof window !== 'undefined' ? window : globalThis);
