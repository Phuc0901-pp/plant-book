(function (root) {
  var ROLE_CARD_CONFIGS = {
    care_worker: {
      activeBorder: '#f59e0b', activeBg: '#fffbeb', finChecked: false, descBg: '#fffbeb', descBorder: '#fde68a', descColor: '#b45309',
      descHtml: '<i data-lucide="eye-off" class="lucide-sm" style="flex-shrink:0;"></i><span><strong>Nhân công chăm sóc (care_worker):</strong> Chỉ xem thông số kỹ thuật &amp; ghi nhật ký thực địa. Tự động ẩn (<code>redacted: true</code>) đơn giá vật tư, tổng chi phí đầu tư và doanh thu thu hoạch.</span>'
    },
    auditor_readonly: {
      activeBorder: '#3b82f6', activeBg: '#eff6ff', finChecked: false, descBg: '#eff6ff', descBorder: '#bfdbfe', descColor: '#1e40af',
      descHtml: '<i data-lucide="shield" class="lucide-sm" style="flex-shrink:0;"></i><span><strong>Kiểm định viên VietGAP (auditor_readonly):</strong> Chỉ xem hồ sơ kỹ thuật, lịch sử canh tác, chuỗi băm SHA-256 và tín chỉ Carbon MRV. Tự động ẩn toàn bộ chi phí &amp; doanh thu nhạy cảm.</span>'
    },
    manager: {
      activeBorder: '#10b981', activeBg: '#ecfdf5', finChecked: true, descBg: '#f0fdf4', descBorder: '#86efac', descColor: '#065f46',
      descHtml: '<i data-lucide="user-check" class="lucide-sm" style="flex-shrink:0;"></i><span><strong>Quản đốc / Kỹ sư trưởng (manager):</strong> Hỗ trợ chủ vườn quản lý kỹ thuật, kho vật tư và theo dõi chi phí vận hành trang trại.</span>'
    }
  };

  function onTeamMemberSubRoleChange() {
    var roleSel = document.getElementById('team-member-subrole');
    var finChk = document.getElementById('team-member-allow-finance');
    var descBox = document.getElementById('team-member-role-desc');
    if (!roleSel) return;
    var val = roleSel.value || 'care_worker';
    ['care_worker', 'manager', 'auditor_readonly'].forEach(function (r) {
      var card = document.getElementById('role-card-' + r);
      if (!card) return;
      card.style.border = r === val ? '2px solid ' + ROLE_CARD_CONFIGS[r].activeBorder : '1.5px solid #e2e8f0';
      card.style.background = r === val ? ROLE_CARD_CONFIGS[r].activeBg : '#f8fafc';
      card.style.boxShadow = r === val ? '0 4px 12px rgba(15,23,42,0.06)' : 'none';
    });
    var cfg = ROLE_CARD_CONFIGS[val] || ROLE_CARD_CONFIGS.manager;
    if (finChk) finChk.checked = cfg.finChecked;
    if (descBox) {
      descBox.style.background = cfg.descBg; descBox.style.borderColor = cfg.descBorder;
      descBox.style.color = cfg.descColor; descBox.innerHTML = cfg.descHtml;
    }
    root.PBSettingsHelpers.refreshIcons();
  }

  function selectTeamMemberRoleCard(roleVal) {
    var roleSel = document.getElementById('team-member-subrole');
    if (roleSel) roleSel.value = roleVal;
    onTeamMemberSubRoleChange();
  }

  function setTeamMemberPlantScope(scopeVal, deps) {
    var scopeSel = document.getElementById('team-member-plant-scope');
    if (scopeSel) scopeSel.value = scopeVal === 'assigned' ? 'assigned' : 'all';
    if (root.PBSettingsTeamPlantPicker) root.PBSettingsTeamPlantPicker.onTeamMemberFarmOrScopeChange(deps);
  }

  function closeFarmerTeamMemberModal() {
    var modal = document.getElementById('farmer-team-member-modal');
    if (modal) modal.style.display = 'none';
  }

  function _populateMemberModalFields(member, farmSel, h, pickerMod) {
    var titleEl = document.getElementById('farmer-team-modal-title');
    var passInput = document.getElementById('team-member-password');
    var passLabel = document.getElementById('team-member-pass-label');
    var supChk = document.getElementById('team-member-allow-supplies');
    var finChk = document.getElementById('team-member-allow-finance');
    if (member) {
      h.setVal('team-member-edit-id', String(member.id));
      if (titleEl) titleEl.textContent = 'Cập Nhật Phân Quyền: ' + member.full_name;
      h.setVal('team-member-fullname', member.full_name || '');
      h.setVal('team-member-phone', member.phone || '');
      h.setVal('team-member-email', member.email || '');
      if (passInput) { passInput.value = ''; passInput.required = false; passInput.placeholder = 'Để trống nếu giữ nguyên mật khẩu cũ'; }
      if (passLabel) passLabel.innerHTML = '<i data-lucide="key-round" class="lucide-xs" style="color:#059669;"></i> Đổi mật khẩu (Tùy chọn)';
      h.setVal('team-member-subrole', member.sub_role || 'care_worker');
      if (farmSel && member.farm_id) farmSel.value = String(member.farm_id);
      h.setVal('team-member-plant-scope', member.view_plants_scope || 'all');
      if (supChk) supChk.checked = member.allow_view_supplies !== false;
      if (Array.isArray(member.assigned_plant_ids)) member.assigned_plant_ids.forEach(function (id) { pickerMod.addSelectedPlantId(id); });
      onTeamMemberSubRoleChange();
      if (finChk) finChk.checked = Boolean(member.allow_view_finance);
      return;
    }
    h.setVal('team-member-edit-id', '');
    if (titleEl) titleEl.textContent = 'Thêm Tài Khoản Nhân Sự Dưới Quyền';
    ['team-member-fullname', 'team-member-phone', 'team-member-email'].forEach(function (id) { h.setVal(id, ''); });
    if (passInput) { passInput.value = ''; passInput.required = true; passInput.placeholder = 'Nhập mật khẩu cấp cho nhân sự'; }
    if (passLabel) passLabel.innerHTML = '<i data-lucide="key-round" class="lucide-xs" style="color:#059669;"></i> Mật khẩu đăng nhập <span style="color:#ef4444">*</span>';
    h.setVal('team-member-subrole', 'care_worker');
    h.setVal('team-member-plant-scope', 'all');
    if (supChk) supChk.checked = true;
    onTeamMemberSubRoleChange();
  }

  async function openFarmerTeamMemberModal(memberId, deps) {
    var h = root.PBSettingsHelpers;
    var teamMod = root.PBSettingsTeamList;
    var pickerMod = root.PBSettingsTeamPlantPicker;
    var modal = document.getElementById('farmer-team-member-modal');
    if (!modal) return;
    var cached = teamMod.getTeamData();
    if (!cached.farms || cached.farms.length === 0 || !cached.plants || cached.plants.length === 0) {
      try {
        var data = await deps.api('/users/my-team');
        if (data && data.success) { teamMod.setTeamData(data); cached = teamMod.getTeamData(); }
      } catch (_) {}
    }
    var farmSel = document.getElementById('team-member-farm-id');
    var farms = (cached && cached.farms && cached.farms.length > 0) ? cached.farms : ((typeof root.getFarmsCache === 'function' ? root.getFarmsCache() : []) || []);
    if (farmSel) {
      farmSel.innerHTML = farms.map(function (f) { return '<option value="' + f.id + '">' + h.escHtml(f.name, deps.esc) + '</option>'; }).join('') || '<option value="">Trang trại mặc định</option>';
    }
    h.setVal('team-member-plant-search', '');
    pickerMod.resetSelectedPlantIds();
    var member = memberId ? (cached.members || []).find(function (m) { return Number(m.id) === Number(memberId); }) : null;
    if (memberId && !member) return;
    _populateMemberModalFields(member, farmSel, h, pickerMod);
    modal.style.display = 'flex';
    await pickerMod.onTeamMemberFarmOrScopeChange(deps);
    h.refreshIcons();
  }

  async function submitFarmerTeamMemberForm(deps) {
    var h = root.PBSettingsHelpers;
    var pickerMod = root.PBSettingsTeamPlantPicker;
    var editId = h.getVal('team-member-edit-id');
    var full_name = h.getVal('team-member-fullname');
    var passEl = document.getElementById('team-member-password');
    var password = passEl ? passEl.value : '';
    var view_plants_scope = h.getVal('team-member-plant-scope') || 'all';
    if (!full_name) { h.notify(deps, 'Vui lòng nhập họ và tên nhân sự.', 'error'); return; }
    if (!editId && (!password || !password.trim())) { h.notify(deps, 'Vui lòng nhập mật khẩu cấp cho tài khoản nhân sự.', 'error'); return; }
    var assigned_plant_ids = view_plants_scope === 'assigned' ? Array.from(pickerMod.getSelectedPlantIds()) : [];
    if (view_plants_scope === 'assigned' && assigned_plant_ids.length === 0) {
      h.notify(deps, 'Bạn đang chọn "Giao cây cụ thể" — Vui lòng tích chọn ít nhất 1 cây trồng hoặc chọn nhanh theo Lô bên dưới!', 'error');
      return;
    }
    var supEl = document.getElementById('team-member-allow-supplies');
    var finEl = document.getElementById('team-member-allow-finance');
    var btn = document.getElementById('btn-submit-team-member');
    var origHtml = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.innerHTML = '<i data-lucide="loader-2" class="lucide-spin lucide-sm"></i> Đang lưu...'; }
    try {
      var res = await deps.api(editId ? '/users/my-team/' + editId : '/users/my-team', {
        method: editId ? 'PUT' : 'POST',
        body: JSON.stringify({
          full_name: full_name, phone: h.getVal('team-member-phone'), email: h.getVal('team-member-email'),
          password: password, sub_role: h.getVal('team-member-subrole') || 'care_worker',
          farm_id: h.getVal('team-member-farm-id') || null, view_plants_scope: view_plants_scope,
          allow_view_supplies: supEl ? supEl.checked !== false : true,
          allow_view_finance: Boolean(finEl && finEl.checked), assigned_plant_ids: assigned_plant_ids
        })
      });
      if (res && res.success) {
        h.notify(deps, res.message || 'Đã lưu phân quyền nhân sự thành công!', 'success');
        closeFarmerTeamMemberModal();
        root.PBSettingsTeamList.loadFarmerTeamRbac(deps);
      }
    } catch (err) {
      h.notify(deps, err.message || 'Lỗi khi lưu tài khoản nhân sự.', 'error');
    } finally {
      if (btn) { btn.disabled = false; btn.innerHTML = origHtml; h.refreshIcons(); }
    }
  }

  root.PBSettingsTeamModal = {
    selectTeamMemberRoleCard: selectTeamMemberRoleCard, onTeamMemberSubRoleChange: onTeamMemberSubRoleChange,
    setTeamMemberPlantScope: setTeamMemberPlantScope, openFarmerTeamMemberModal: openFarmerTeamMemberModal,
    closeFarmerTeamMemberModal: closeFarmerTeamMemberModal, submitFarmerTeamMemberForm: submitFarmerTeamMemberForm
  };
})(typeof window !== 'undefined' ? window : globalThis);
