(function (root) {
  var ROLE_CARD_MAP = {
    manager: { name: 'Quản đốc / Kỹ sư Nông nghiệp', icon: 'user-check', color: '#16a34a', bg: '#f0fdf4', border: '#bbf7d0' },
    care_worker: { name: 'Nhân công chăm sóc thực địa', icon: 'sprout', color: '#0284c7', bg: '#f0f9ff', border: '#bae6fd' },
    auditor_readonly: { name: 'Kiểm định viên / Thanh tra VietGAP', icon: 'shield-check', color: '#d97706', bg: '#fffbeb', border: '#fde68a' }
  };

  var FINANCE_KPI_IDS = [
    'erp-harvest-total-revenue',
    'erp-harvest-net-profit',
    'erp-cost-total-amount',
    'erp-cost-fertilizer-amount',
    'erp-cost-pesticide-amount',
    'erp-cost-water-amount'
  ];

  function _renderSubaccountPrivilegeCard(subAccountCard, user, subRole, hideFinance) {
    var rInfo = ROLE_CARD_MAP[subRole] || { name: subRole, icon: 'user', color: '#475569', bg: '#f8fafc', border: '#e2e8f0' };
    var plantCount = Array.isArray(user.assigned_plant_ids) ? user.assigned_plant_ids.length : 0;
    var scopeText = user.view_plants_scope === 'assigned'
      ? 'Được phân quyền phụ trách cụ thể <strong>' + plantCount + ' cây trồng</strong>'
      : 'Được phân quyền theo dõi toàn bộ trang trại';
    var financeText = hideFinance
      ? '<span style="color:#d97706; font-weight:700;"><i data-lucide="eye-off" class="lucide-xs"></i> Bảo mật tài chính (Không hiển thị đơn giá & doanh thu)</span>'
      : '<span style="color:#059669; font-weight:700;"><i data-lucide="check" class="lucide-xs"></i> Được cấp quyền xem số liệu tài chính</span>';

    subAccountCard.style.display = 'block';
    subAccountCard.innerHTML =
      '<div style="background:' + rInfo.bg + '; border:1.5px solid ' + rInfo.border + '; border-radius:16px; padding:18px 20px; margin-bottom:20px; box-shadow:0 2px 8px rgba(0,0,0,0.03);">' +
      '<div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:10px;">' +
      '<div>' +
      '<span style="background:' + rInfo.color + '; color:#fff; font-size:11px; font-weight:800; padding:3px 10px; border-radius:12px; display:inline-flex; align-items:center; gap:5px; text-transform:uppercase;">' +
      '<i data-lucide="' + rInfo.icon + '" class="lucide-xs"></i> ' + rInfo.name +
      '</span>' +
      '<h4 style="margin:8px 0 4px 0; font-size:16px; font-weight:800; color:#0f172a;">Thông Tin Phân Quyền Tài Khoản Của Bạn</h4>' +
      '<p style="margin:0; font-size:13px; color:#475569; line-height:1.5;">Tài khoản này được cấp quyền và bảo mật theo chính sách của Chủ Nông Trại. Các tính năng cấu hình cấp cao (Ngưỡng cảnh báo tự động & Phân quyền nhân sự) được quản lý tập trung bởi Chủ Vườn.</p>' +
      '</div></div>' +
      '<div style="margin-top:14px; padding-top:12px; border-top:1px dashed ' + rInfo.border + '; display:grid; grid-template-columns:repeat(auto-fit, minmax(240px, 1fr)); gap:12px; font-size:12.5px; color:#334155;">' +
      '<div style="display:flex; align-items:center; gap:8px;">' +
      '<i data-lucide="trees" class="lucide-sm" style="color:' + rInfo.color + ';"></i>' +
      '<span><strong>Phạm vi cây trồng:</strong> ' + scopeText + '</span>' +
      '</div>' +
      '<div style="display:flex; align-items:center; gap:8px;">' +
      '<i data-lucide="shield" class="lucide-sm" style="color:' + rInfo.color + ';"></i>' +
      '<span><strong>Dữ liệu tài chính:</strong> ' + financeText + '</span>' +
      '</div></div></div>';
  }

  function applySubRoleUiRestrictions(user) {
    if (!user) return;
    var h = root.PBSettingsHelpers;
    var subRole = user.sub_role || 'farm_owner';
    var isSubAccount = user.role !== 'admin' && (user.parent_user_id != null || subRole !== 'farm_owner');
    var hideFinance = user.role !== 'admin' && (
      user.allow_view_finance === false ||
      subRole === 'care_worker' ||
      subRole === 'auditor_readonly'
    );
    root._isFinanceRedactedForCurrentUser = hideFinance;

    var btnThresholds = document.getElementById('subtab-btn-thresholds');
    var btnTeamRbac = document.getElementById('subtab-btn-team-rbac');
    var paneThresholds = document.getElementById('subtab-pane-thresholds');
    var paneTeam = document.getElementById('subtab-pane-team');

    if (isSubAccount) {
      if (btnThresholds) btnThresholds.style.display = 'none';
      if (btnTeamRbac) btnTeamRbac.style.display = 'none';
      if (paneThresholds) paneThresholds.style.display = 'none';
      if (paneTeam) paneTeam.style.display = 'none';
    } else {
      if (btnThresholds) btnThresholds.style.display = 'inline-flex';
      if (btnTeamRbac) btnTeamRbac.style.display = 'inline-flex';
    }

    document.querySelectorAll('[data-owner-only="true"]').forEach(function (el) {
      if (!el.dataset.origDisplay) el.dataset.origDisplay = el.style.display || '';
      el.style.display = isSubAccount ? 'none' : el.dataset.origDisplay;
    });

    var subAccountCard = document.getElementById('settings-subaccount-privilege-card');
    if (subAccountCard) {
      if (isSubAccount) {
        _renderSubaccountPrivilegeCard(subAccountCard, user, subRole, hideFinance);
        h.refreshIcons();
      } else {
        subAccountCard.style.display = 'none';
      }
    }

    var ownerActions = document.getElementById('farmer-team-owner-actions');
    if (ownerActions) ownerActions.style.display = isSubAccount ? 'none' : 'flex';

    if (hideFinance) {
      FINANCE_KPI_IDS.forEach(function (id) {
        var el = document.getElementById(id);
        if (el) el.innerHTML = '<span style="font-size:12px; color:#b45309;"><i data-lucide="eye-off" class="lucide-xs"></i> Đã ẩn (Redacted)</span>';
      });
    }
    h.syncTabs(document);
  }

  root.PBSettingsRbacUi = { applySubRoleUiRestrictions: applySubRoleUiRestrictions };
})(typeof window !== 'undefined' ? window : globalThis);
