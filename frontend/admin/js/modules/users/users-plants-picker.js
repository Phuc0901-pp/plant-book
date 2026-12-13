(function (root) {
  async function toggleAssignedPlantsPicker(opts) {
    const cfg = opts || {};
    const userObj = cfg.userObj || null;
    const apiFn = cfg.apiFn || root.api;
    const esc = cfg.esc || (root.PBAdminUsersHelpers && root.PBAdminUsersHelpers.escapeHtml);
    const scope = document.getElementById('f-user-plants-scope')?.value;
    const container = document.getElementById('assigned-plants-picker-container');
    const checkboxesEl = document.getElementById('assigned-plants-checkboxes');
    if (!container || !checkboxesEl) return;

    if (scope !== 'assigned') {
      container.style.display = 'none';
      return;
    }

    container.style.display = 'block';
    checkboxesEl.innerHTML = '<div style="font-size:11px; color:#64748b;"><i data-lucide="loader-2" class="lucide-spin lucide-sm"></i> Đang tải danh sách cây...</div>';

    try {
      const farmId = document.getElementById('f-user-farm-id')?.value;
      const plants = await apiFn('/plants');
      if (typeof cfg.setPlantsCache === 'function') cfg.setPlantsCache(plants || []);

      const filteredPlants = farmId ? (plants || []).filter((p) => p.farm_id == farmId) : (plants || []);
      if (filteredPlants.length === 0) {
        checkboxesEl.innerHTML = '<div style="font-size:11px; color:#94a3b8; font-style:italic;">Chưa có cây nào trong trang trại này.</div>';
        return;
      }

      const idInputVal = document.getElementById('f-user-id')?.value;
      const currentUserId = userObj ? userObj.id : (idInputVal ? parseInt(idInputVal, 10) : null);
      const assignedIds = (userObj && Array.isArray(userObj.assigned_plant_ids))
        ? userObj.assigned_plant_ids.map((x) => parseInt(x, 10))
        : [];

      checkboxesEl.innerHTML = filteredPlants.map((p) => {
        const isChecked = assignedIds.includes(p.id) || (currentUserId && p.assigned_to_user_id == currentUserId);
        return '<label style="display:flex; align-items:center; gap:8px; cursor:pointer; background:#f8fafc; padding:4px 8px; border-radius:6px; border:1px solid #e2e8f0;">' +
          `<input type="checkbox" class="user-assigned-plant-cb" value="${p.id}" ${isChecked ? 'checked' : ''} style="accent-color:var(--green);">` +
          `<span><strong>Cây #${esc(p.tree_code || p.id)}:</strong> ${esc(p.plant_type)} (${esc(p.plant_variety || 'Giống địa phương')})</span></label>`;
      }).join('');
    } catch (err) {
      checkboxesEl.innerHTML = `<div style="font-size:11px; color:#ef4444;">Lỗi tải cây: ${esc(err.message)}</div>`;
    }
  }

  root.PBAdminUsersPicker = {
    toggleAssignedPlantsPicker
  };
})(typeof window !== 'undefined' ? window : globalThis);
