(function (root) {
  function escFallback(v) {
    return root.PBAdminUsersHelpers ? root.PBAdminUsersHelpers.escapeHtml(v) : String(v || '');
  }

  function buildRoleBadge(u, childCount) {
    const subRole = u.sub_role || 'farm_owner';
    const assignedCount = u.assigned_plants_count || (Array.isArray(u.assigned_plant_ids) ? u.assigned_plant_ids.length : 0);

    if (u.role === 'admin') {
      return '<span class="badge" style="background:#f5f3ff; color:#6d28d9; border:1.5px solid #ddd6fe; padding:4px 10px; border-radius:20px; font-size:11px; font-weight:800; display:inline-flex; align-items:center; gap:5px;">' +
        '<i data-lucide="shield-alert" class="lucide-xs" style="color:#7c3aed;"></i> Quản Trị Hệ Thống (Admin)</span>';
    }
    if (subRole === 'manager') {
      return '<div style="display:flex; flex-direction:column; gap:3px;">' +
        '<span class="badge" style="background:#eff6ff; color:#1d4ed8; border:1.5px solid #bfdbfe; padding:4px 10px; border-radius:20px; font-size:11px; font-weight:800; display:inline-flex; align-items:center; gap:5px; width:fit-content;">' +
        '<i data-lucide="briefcase" class="lucide-xs" style="color:#2563eb;"></i> Quản Đốc Vườn (Manager)</span>' +
        '<span style="font-size:10.5px; color:#475569;">Điều hành kho, vật tư &amp; kỹ thuật</span></div>';
    }
    if (subRole === 'care_worker') {
      const scopeLabel = assignedCount > 0 ? `Được giao: ${assignedCount} cây` : 'Toàn quyền cây trong trại';
      return '<div style="display:flex; flex-direction:column; gap:3px;">' +
        '<span class="badge" style="background:#fffbeb; color:#b45309; border:1.5px solid #fde68a; padding:4px 10px; border-radius:20px; font-size:11px; font-weight:800; display:inline-flex; align-items:center; gap:5px; width:fit-content;">' +
        '<i data-lucide="wrench" class="lucide-xs" style="color:#d97706;"></i> Công Nhân Ở Vườn (Worker)</span>' +
        `<span style="font-size:10.5px; color:#b45309; font-weight:700;">${scopeLabel}</span></div>`;
    }
    if (subRole === 'auditor_readonly') {
      return '<div style="display:flex; flex-direction:column; gap:3px;">' +
        '<span class="badge" style="background:#f8fafc; color:#334155; border:1.5px solid #cbd5e1; padding:4px 10px; border-radius:20px; font-size:11px; font-weight:800; display:inline-flex; align-items:center; gap:5px; width:fit-content;">' +
        '<i data-lucide="file-check-2" class="lucide-xs" style="color:#475569;"></i> Kiểm Định Viên (Auditor)</span>' +
        '<span style="font-size:10.5px; color:#475569; font-weight:600;">VietGAP / Chỉ xem</span></div>';
    }
    const subBadge = childCount > 0 ? `<span style="font-size:10.5px; color:#0284c7; font-weight:700;">↳ Quản lý ${childCount} nhân sự</span>` : '';
    return '<div style="display:flex; flex-direction:column; gap:3px;">' +
      '<span class="badge" style="background:#ecfdf5; color:#047857; border:1.5px solid #a7f3d0; padding:4px 10px; border-radius:20px; font-size:11px; font-weight:800; display:inline-flex; align-items:center; gap:5px; width:fit-content;">' +
      '<i data-lucide="crown" class="lucide-xs" style="color:#059669;"></i> Chủ Nông Hộ (Farm Owner)</span>' +
      `${subBadge}</div>`;
  }

  function buildTierBadge(u) {
    if (u.role === 'admin') {
      return '<span class="badge" style="background:#f5f3ff; color:#6d28d9; border:1.5px solid #ddd6fe; padding:4px 12px; border-radius:20px; font-size:11px; font-weight:800; display:inline-flex; align-items:center; gap:5px;"><i data-lucide="infinity" class="lucide-xs" style="color:#7c3aed;"></i> Bất tử (Vĩnh viễn)</span>';
    }
    if (u.account_tier !== 'pro') {
      return '<span class="badge" style="background:#f8fafc; color:#64748b; border:1px solid #cbd5e1; padding:3px 10px; border-radius:20px; font-size:11px; font-weight:700;"><i data-lucide="shield" class="lucide-xs"></i> Standard</span>';
    }
    if (!u.tier_expires_at) {
      return '<span class="badge" style="background:#ecfdf5; color:#047857; border:1px solid #a7f3d0; padding:3px 10px; border-radius:20px; font-size:11px; font-weight:800;"><i data-lucide="crown" class="lucide-xs" style="color:#059669;"></i> PRO (Vĩnh viễn)</span>';
    }
    const diffDays = Math.ceil((new Date(u.tier_expires_at) - new Date()) / (1000 * 60 * 60 * 24));
    if (diffDays <= 0) {
      return '<span class="badge" style="background:#fef2f2; color:#dc2626; border:1px solid #fca5a5; padding:3px 10px; border-radius:20px; font-size:11px; font-weight:800;"><i data-lucide="alert-triangle" class="lucide-xs"></i> PRO (Hết hạn)</span>';
    }
    const isWarning = diffDays <= 7;
    const bg = isWarning ? '#fffbeb' : '#ecfdf5';
    const color = isWarning ? '#b45309' : '#047857';
    const border = isWarning ? '#fde68a' : '#a7f3d0';
    return `<span class="badge tabular-nums" style="background:${bg}; color:${color}; border:1px solid ${border}; padding:3px 10px; border-radius:20px; font-size:11px; font-weight:800;"><i data-lucide="crown" class="lucide-xs" style="color:#059669;"></i> PRO (${diffDays}d)</span>`;
  }

  function buildFarmBadge(u, escFn) {
    const esc = escFn || escFallback;
    if (u.role === 'admin') {
      return '<span class="badge" style="background:#f1f5f9; color:#475569; border:1.5px solid #cbd5e1; padding:4px 12px; border-radius:12px; font-size:11.5px; font-weight:800; display:inline-flex; align-items:center; gap:5px;"><i data-lucide="globe" class="lucide-xs" style="color:#059669;"></i> ALL</span>';
    }
    const farmsList = (u.managed_farms && Array.isArray(u.managed_farms) && u.managed_farms.length > 0)
      ? u.managed_farms
      : (u.farm_name ? [{ name: u.farm_name }] : []);
    if (farmsList.length === 0) {
      return '<span style="color:#94a3b8; font-size:12px;">— Chưa gán —</span>';
    }
    if (farmsList.length === 1) {
      return `<span style="font-weight:700; color:#059669; font-size:12.5px; display:inline-flex; align-items:center; gap:5px;"><i data-lucide="home" class="lucide-xs"></i> ${esc(farmsList[0].name)}</span>`;
    }
    return '<div style="display:flex; flex-direction:column; gap:4px;">' +
      farmsList.map((f) =>
        `<span style="font-weight:700; color:#059669; font-size:11.5px; display:inline-flex; align-items:center; gap:4px; background:#ecfdf5; border:1px solid #a7f3d0; padding:2px 8px; border-radius:6px; width:fit-content;"><i data-lucide="home" style="width:11px; height:11px;"></i> ${esc(f.name)}</span>`
      ).join('') +
      '</div>';
  }

  root.PBAdminUsersBadges = {
    buildRoleBadge,
    buildTierBadge,
    buildFarmBadge
  };
})(typeof window !== 'undefined' ? window : globalThis);
