(function (root) {
  var _cachedTeamData = { farms: [], plants: [], members: [], can_manage_team: true };

  function getTeamData() { return _cachedTeamData; }
  function setTeamData(data) {
    _cachedTeamData = Object.assign({}, data || {}, {
      farms: (data && data.farms) || [],
      plants: (data && data.plants) || [],
      members: (data && data.members) || []
    });
  }

  function getPlantsForSelectedFarm(farmId) {
    var allPlants = Array.isArray(_cachedTeamData.plants) ? _cachedTeamData.plants : [];
    if (!farmId) return allPlants;
    return allPlants.filter(function (p) { return String(p.farm_id) === String(farmId); });
  }

  function _bindTeamEvents(container, deps) {
    if (!container || (container.dataset && container.dataset.pbTeamListBound === '1')) return;
    if (container.dataset) container.dataset.pbTeamListBound = '1';
    container.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('[data-team-action]') : null;
      if (!btn) return;
      var act = btn.getAttribute('data-team-action');
      if (act === 'open-create' && typeof root.openFarmerTeamMemberModal === 'function') {
        root.openFarmerTeamMemberModal();
      } else if (act === 'edit-member' && typeof root.openFarmerTeamMemberModal === 'function') {
        root.openFarmerTeamMemberModal(Number(btn.getAttribute('data-member-id')));
      } else if (act === 'copy-api') {
        copyTeamMemberRoleApiLink(btn.getAttribute('data-sub-role'), btn.getAttribute('data-farm-id'), deps);
      } else if (act === 'toggle-finance') {
        toggleTeamMemberFinance(Number(btn.getAttribute('data-member-id')), btn.getAttribute('data-next-val') === 'true', deps);
      } else if (act === 'delete-member') {
        deleteFarmerTeamMember(Number(btn.getAttribute('data-member-id')), btn.getAttribute('data-member-name') || '', deps);
      }
    });
  }

  function renderFarmerTeamListUI(data, deps) {
    var container = document.getElementById('farmer-team-members-list');
    if (!container) return;
    _bindTeamEvents(container, deps);
    if (root.PBSettingsTeamRenderer) {
      root.PBSettingsTeamRenderer.renderFarmerTeamListUI(container, data, deps);
    }
  }

  async function loadFarmerTeamRbac(deps) {
    var h = root.PBSettingsHelpers;
    var container = document.getElementById('farmer-team-members-list');
    if (container) {
      container.innerHTML = '<div style="text-align:center; padding:28px; color:#64748b; font-size:13px;"><i data-lucide="loader-2" class="lucide-spin lucide-sm"></i> Đang tải danh sách tài khoản nhân sự &amp; cây trồng trang trại...</div>';
      h.refreshIcons();
    }
    try {
      var data = await deps.api('/users/my-team');
      if (data && data.success) {
        setTeamData(data);
        renderFarmerTeamListUI(_cachedTeamData, deps);
      }
    } catch (err) {
      if (container) {
        container.innerHTML = '<div style="background:#fef2f2; border:1px solid #fecaca; border-radius:14px; padding:18px; color:#b91c1c; font-size:13px; text-align:center;"><i data-lucide="alert-triangle" class="lucide-sm"></i> Không thể tải danh sách nhân sự: ' + h.escHtml(err.message, deps.esc) + '</div>';
        h.refreshIcons();
      }
    }
  }

  async function toggleTeamMemberFinance(memberId, nextVal, deps) {
    var h = root.PBSettingsHelpers;
    try {
      var res = await deps.api('/users/my-team/' + memberId, { method: 'PUT', body: JSON.stringify({ allow_view_finance: Boolean(nextVal) }) });
      if (res && res.success) {
        h.notify(deps, nextVal ? 'Đã CHO PHÉP tài khoản này xem đơn giá vật tư & doanh thu.' : 'Đã ẨN TỰ ĐỘNG (redacted: true) đơn giá vật tư, chi phí & doanh thu đối với tài khoản này.', 'success');
        loadFarmerTeamRbac(deps);
      }
    } catch (err) { h.notify(deps, 'Lỗi cập nhật quyền tài chính: ' + err.message, 'error'); }
  }

  async function copyTeamMemberRoleApiLink(subRole, farmId, deps) {
    var h = root.PBSettingsHelpers;
    try {
      var targetFarmId = farmId || ((_cachedTeamData.farms && _cachedTeamData.farms[0]) ? _cachedTeamData.farms[0].id : 1);
      var keyRes = await deps.api('/farms/' + targetFarmId + '/live-api-key');
      var baseUrl = keyRes.live_api_url || (window.location.origin + '/api/farms/' + targetFarmId + '/live-stream?api_key=' + keyRes.api_key);
      await navigator.clipboard.writeText(baseUrl + '&role=' + encodeURIComponent(subRole || 'care_worker'));
      h.notify(deps, 'Đã sao chép Link Live API phân quyền (?role=' + subRole + ') — Tự động ẩn tài chính (redacted: true)!', 'success');
    } catch (err) { h.notify(deps, 'Không thể sao chép Link API: ' + err.message, 'error'); }
  }

  async function deleteFarmerTeamMember(memberId, memberName, deps) {
    var h = root.PBSettingsHelpers;
    if (!window.confirm('Bạn có chắc chắn muốn xóa tài khoản nhân sự "' + memberName + '" khỏi trang trại không?')) return;
    try {
      var res = await deps.api('/users/my-team/' + memberId, { method: 'DELETE' });
      if (res && res.success) { h.notify(deps, res.message || 'Đã xóa tài khoản nhân sự.', 'success'); loadFarmerTeamRbac(deps); }
    } catch (err) { h.notify(deps, 'Lỗi khi xóa nhân sự: ' + err.message, 'error'); }
  }

  root.PBSettingsTeamList = {
    getTeamData: getTeamData,
    setTeamData: setTeamData,
    extractPlotLabel: function (plant) { return root.PBSettingsTeamRenderer.extractPlotLabel(plant); },
    getPlantsForSelectedFarm: getPlantsForSelectedFarm,
    loadFarmerTeamRbac: loadFarmerTeamRbac,
    renderFarmerTeamListUI: renderFarmerTeamListUI,
    toggleTeamMemberFinance: toggleTeamMemberFinance,
    copyTeamMemberRoleApiLink: copyTeamMemberRoleApiLink,
    deleteFarmerTeamMember: deleteFarmerTeamMember
  };
})(typeof window !== 'undefined' ? window : globalThis);
