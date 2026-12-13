(function (root) {
  function extractPlotLabel(plant) {
    if (!plant) return 'Chưa phân lô';
    if (plant.plot_code && String(plant.plot_code).trim()) {
      var pc = String(plant.plot_code).trim();
      return /^lô\s+/i.test(pc) ? pc : 'Lô ' + pc;
    }
    if (plant.location && String(plant.location).trim()) {
      var firstPart = String(plant.location).split(',')[0].trim();
      if (firstPart) return firstPart;
    }
    return 'Chưa phân lô';
  }

  function renderEmptyTeam(container, canManage) {
    container.innerHTML =
      '<div style="background:#ffffff; border:1.5px dashed #cbd5e1; border-radius:18px; padding:34px 22px; text-align:center;">' +
      '<div style="width:54px; height:54px; border-radius:15px; background:#ecfdf5; color:#059669; display:flex; align-items:center; justify-content:center; margin:0 auto 12px auto; border:1px solid #a7f3d0;"><i data-lucide="users" class="lucide-md"></i></div>' +
      '<h4 style="margin:0 0 6px 0; font-size:16px; font-weight:800; color:#0f172a;">Chưa có tài khoản nhân sự dưới quyền nào</h4>' +
      '<p style="margin:0 auto 18px auto; max-width:540px; font-size:13px; color:#64748b; line-height:1.55;">Hãy tạo tài khoản riêng cho <strong>Nhân công chăm sóc (<code>care_worker</code>)</strong> hoặc <strong>Kiểm định viên (<code>auditor_readonly</code>)</strong>, giao phụ trách từng lô/cây cụ thể để họ ghi nhật ký thực địa mà không nhìn thấy đơn giá vật tư, chi phí đầu tư và doanh thu của trang trại.</p>' +
      (canManage ? '<button type="button" data-team-action="open-create" style="background:linear-gradient(135deg, #10b981, #047857); color:#ffffff; border:none; padding:11px 22px; font-size:13px; font-weight:800; border-radius:11px; cursor:pointer; display:inline-flex; align-items:center; gap:8px; box-shadow:0 4px 14px rgba(5,150,105,0.28);"><i data-lucide="user-plus" class="lucide-sm"></i> Tạo Tài Khoản Nhân Công Đầu Tiên</button>' : '') +
      '</div>';
    root.PBSettingsHelpers.refreshIcons();
  }

  function _buildAssignedBadges(m, plantMap, escFn) {
    if (m.view_plants_scope !== 'assigned') return '';
    var h = root.PBSettingsHelpers;
    var assignedIds = Array.isArray(m.assigned_plant_ids) ? m.assigned_plant_ids.map(Number).filter(Boolean) : [];
    var assignedPlants = assignedIds.map(function (id) { return plantMap.get(id); }).filter(Boolean);
    if (assignedPlants.length === 0) {
      return '<div style="margin-top:8px; padding:6px 10px; background:#fff7ed; border:1px solid #fed7aa; border-radius:8px; font-size:11.5px; color:#c2410c; font-weight:700; display:inline-flex; align-items:center; gap:6px;"><i data-lucide="alert-circle" class="lucide-xs"></i> Chưa chọn cây phụ trách cụ thể — Bấm "Sửa quyền" để giao cây</div>';
    }
    var preview = assignedPlants.slice(0, 8);
    var rem = assignedPlants.length - preview.length;
    return '<div style="margin-top:8px; padding:8px 10px; background:#f0fdf4; border:1px solid #bbf7d0; border-radius:10px; display:flex; align-items:center; gap:6px; flex-wrap:wrap;">' +
      '<span style="font-size:11px; font-weight:800; color:#065f46; display:inline-flex; align-items:center; gap:4px;"><i data-lucide="trees" class="lucide-xs" style="color:#059669;"></i> Cây phụ trách:</span>' +
      preview.map(function (p) {
        var code = p.tree_code ? '#' + p.tree_code : '#ID-' + p.id;
        return '<span style="font-size:11px; font-weight:700; background:#ffffff; color:#047857; border:1px solid #86efac; padding:2px 8px; border-radius:6px;">' + h.escHtml(code, escFn) + ' · ' + h.escHtml(extractPlotLabel(p), escFn) + '</span>';
      }).join('') +
      (rem > 0 ? '<span style="font-size:11px; font-weight:800; color:#047857; background:#dcfce7; padding:2px 8px; border-radius:6px;">+' + rem + ' cây khác</span>' : '') +
      '</div>';
  }

  function _buildMemberCardHtml(m, plantMap, canManage, primaryFarmId, h, escFn) {
    var roleMeta = h.SUB_ROLE_META[m.sub_role] || h.SUB_ROLE_META.care_worker;
    var isFinHidden = !m.allow_view_finance;
    var assignedIds = Array.isArray(m.assigned_plant_ids) ? m.assigned_plant_ids.map(Number).filter(Boolean) : [];
    var scopeLabel = m.view_plants_scope === 'assigned' ? 'Giao phụ trách riêng (' + assignedIds.length + ' cây)' : 'Toàn bộ cây trong vườn';
    var farmIdForLink = m.farm_id || primaryFarmId || 1;
    var manageBtns = canManage ? (
      '<button type="button" data-team-action="toggle-finance" data-member-id="' + m.id + '" data-next-val="' + String(!m.allow_view_finance) + '" data-ux-tooltip="Bật/Tắt nhanh quyền xem giá & doanh thu" style="background:' + (isFinHidden ? '#fffbeb' : '#f0fdf4') + '; color:' + (isFinHidden ? '#b45309' : '#047857') + '; border:1px solid ' + (isFinHidden ? '#fde68a' : '#a7f3d0') + '; padding:7px 12px; border-radius:9px; font-size:12px; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; gap:5px;"><i data-lucide="' + (isFinHidden ? 'eye-off' : 'eye') + '" class="lucide-xs"></i> ' + (isFinHidden ? 'Đang ẩn giá' : 'Đang hiện giá') + '</button>' +
      '<button type="button" data-team-action="edit-member" data-member-id="' + m.id + '" style="background:#ecfdf5; color:#065f46; border:1px solid #6ee7b7; padding:7px 12px; border-radius:9px; font-size:12px; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; gap:5px;"><i data-lucide="edit-3" class="lucide-xs"></i> Sửa quyền / Giao cây</button>' +
      '<button type="button" data-team-action="delete-member" data-member-id="' + m.id + '" data-member-name="' + h.escHtml(m.full_name, escFn) + '" data-ux-tooltip="Xóa tài khoản nhân sự" aria-label="Xóa tài khoản nhân sự" style="background:#fef2f2; color:#dc2626; border:1px solid #fecaca; padding:7px 10px; border-radius:9px; font-size:12px; font-weight:700; cursor:pointer; display:inline-flex; align-items:center; gap:4px;"><i data-lucide="trash-2" class="lucide-xs"></i></button>'
    ) : '';

    return '<div style="background:#ffffff; border:1.5px solid #e2e8f0; border-radius:16px; padding:18px 20px; display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:14px; box-shadow:0 4px 12px rgba(15,23,42,0.03); transition:all 0.15s;">' +
      '<div style="display:flex; align-items:flex-start; gap:14px; min-width:260px; flex:1;">' +
      '<div style="width:46px; height:46px; border-radius:13px; background:' + roleMeta.bg + '; border:1.5px solid ' + roleMeta.border + '; color:' + roleMeta.color + '; display:flex; align-items:center; justify-content:center; flex-shrink:0;"><i data-lucide="' + roleMeta.icon + '" class="lucide-sm"></i></div>' +
      '<div style="min-width:0; flex:1;">' +
      '<div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;"><strong style="font-size:15.5px; font-weight:800; color:#0f172a;">' + h.escHtml(m.full_name, escFn) + '</strong>' +
      '<span style="font-size:11px; font-weight:800; background:' + roleMeta.bg + '; color:' + roleMeta.color + '; border:1px solid ' + roleMeta.border + '; padding:2px 9px; border-radius:999px; display:inline-flex; align-items:center; gap:4px;"><i data-lucide="' + roleMeta.icon + '" class="lucide-xs"></i> ' + h.escHtml(roleMeta.label, escFn) + '</span>' +
      '<span style="font-size:11px; font-family:monospace; color:#64748b; background:#f1f5f9; padding:2px 7px; border-radius:6px;">' + h.escHtml(m.public_id || ('usr-' + m.id), escFn) + '</span></div>' +
      '<div style="display:flex; align-items:center; gap:14px; flex-wrap:wrap; margin-top:6px; font-size:12.5px; color:#475569;">' +
      '<span style="display:inline-flex; align-items:center; gap:5px;"><i data-lucide="phone" class="lucide-xs" style="color:#059669;"></i><strong>' + h.escHtml(m.phone || m.email || '—', escFn) + '</strong></span>' +
      '<span style="display:inline-flex; align-items:center; gap:5px;"><i data-lucide="map-pin" class="lucide-xs" style="color:#0284c7;"></i>' + h.escHtml(m.farm_name || 'Trang trại nông hộ', escFn) + '</span>' +
      '<span style="display:inline-flex; align-items:center; gap:5px; font-weight:700; color:' + (m.view_plants_scope === 'assigned' ? '#047857' : '#334155') + ';"><i data-lucide="sprout" class="lucide-xs" style="color:#16a34a;"></i>' + h.escHtml(scopeLabel, escFn) + '</span></div>' +
      _buildAssignedBadges(m, plantMap, escFn) +
      '<div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-top:8px;">' +
      (isFinHidden ? '<span style="font-size:11.5px; font-weight:800; background:#fef3c7; color:#b45309; border:1px solid #fde68a; padding:3px 10px; border-radius:8px; display:inline-flex; align-items:center; gap:5px;"><i data-lucide="eye-off" class="lucide-xs"></i> Tự động ẩn Đơn giá, Chi phí &amp; Doanh thu (redacted: true)</span>' : '<span style="font-size:11.5px; font-weight:700; background:#ecfdf5; color:#047857; border:1px solid #a7f3d0; padding:3px 10px; border-radius:8px; display:inline-flex; align-items:center; gap:5px;"><i data-lucide="eye" class="lucide-xs"></i> Được phép xem Chi phí &amp; Doanh thu</span>') +
      '<span style="font-size:11.5px; font-weight:700; background:#f8fafc; color:#334155; border:1px solid #cbd5e1; padding:3px 10px; border-radius:8px; display:inline-flex; align-items:center; gap:5px;"><i data-lucide="package" class="lucide-xs"></i> Kho vật tư kỹ thuật: ' + (m.allow_view_supplies !== false ? 'Cho phép' : 'Hạn chế') + '</span>' +
      '</div></div></div>' +
      '<div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">' +
      '<button type="button" data-team-action="copy-api" data-sub-role="' + h.escHtml(m.sub_role, escFn) + '" data-farm-id="' + h.escHtml(String(farmIdForLink), escFn) + '" data-ux-tooltip="Sao chép Link Live API phân quyền theo vai trò của nhân sự này" style="background:#eff6ff; color:#1d4ed8; border:1px solid #bfdbfe; padding:7px 12px; border-radius:9px; font-size:12px; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; gap:5px;"><i data-lucide="webhook" class="lucide-xs"></i> Link API (?role=' + h.escHtml(m.sub_role, escFn) + ')</button>' +
      manageBtns + '</div></div>';
  }

  function renderFarmerTeamListUI(container, data, deps) {
    var h = root.PBSettingsHelpers;
    var members = (data && data.members) || [];
    var allPlants = (data && data.plants) || [];
    var plantMap = new Map(allPlants.map(function (p) { return [Number(p.id), p]; }));
    var canManage = data && data.can_manage_team !== false;
    var primaryFarmId = (data && data.farms && data.farms[0]) ? data.farms[0].id : '';
    var escFn = deps && deps.esc;
    if (members.length === 0) { renderEmptyTeam(container, canManage); return; }
    container.innerHTML = members.map(function (m) {
      return _buildMemberCardHtml(m, plantMap, canManage, primaryFarmId, h, escFn);
    }).join('');
    h.initTooltips(container);
    h.refreshIcons();
  }

  root.PBSettingsTeamRenderer = {
    extractPlotLabel: extractPlotLabel,
    renderFarmerTeamListUI: renderFarmerTeamListUI
  };
})(typeof window !== 'undefined' ? window : globalThis);
