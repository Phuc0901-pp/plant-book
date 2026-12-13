(function (root) {
  function cfg() {
    return root.PBAdminIotConfig;
  }

  async function submitModuleForm(state, modulesEndpoint, onAfterSave) {
    const { el, notify, refreshLucideIcons } = cfg();
    if (state.isSubmitting) return;
    const payload = root.PBAdminIotFormState.buildModulePayload(state, false);
    if (!payload.customer_id) {
      notify('Vui lòng chọn Khách hàng ở bước (1).', 'error');
      return;
    }
    if (!payload.farm_id) {
      notify('Vui lòng chọn Trang trại khách hàng sở hữu ở bước (2).', 'error');
      return;
    }
    if (!payload.device_name) {
      notify('Vui lòng nhập Tên thiết bị ở bước (3).', 'error');
      return;
    }
    if (!payload.telemetry_api_url && !payload.api_page_url) {
      notify('Vui lòng nhập URL REST API (JSON) hoặc URL API Page ở bước (4).', 'error');
      return;
    }

    const base = modulesEndpoint || '/admin/iot-modules';
    const btn = el('iotm-btn-save');
    const origHtml = btn ? btn.innerHTML : '';
    let savedAndReset = false;
    state.isSubmitting = true;
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<i data-lucide="loader-2" class="lucide-spin lucide-sm"></i> Đang lưu...';
      refreshLucideIcons();
    }

    try {
      if (state.editingModuleId) {
        await root.api(base + '/' + state.editingModuleId, {
          method: 'PUT',
          body: JSON.stringify(payload)
        });
        notify('Đã cập nhật cấu hình Module IoT #' + state.editingModuleId + '!');
      } else {
        await root.api(base, {
          method: 'POST',
          body: JSON.stringify(payload)
        });
        notify('Đã tích hợp Module IoT mới thành công!');
      }
      root.PBAdminIotFormState.resetModuleForm(state, true);
      savedAndReset = true;
      if (typeof onAfterSave === 'function') await onAfterSave();
    } catch (err) {
      notify('Lỗi lưu cấu hình: ' + (err && err.message ? err.message : ''), 'error');
    } finally {
      state.isSubmitting = false;
      if (btn) {
        btn.disabled = false;
        if (!savedAndReset) btn.innerHTML = origHtml;
        refreshLucideIcons();
      }
    }
  }

  async function toggleModuleActive(state, modulesEndpoint, moduleId, nextActive, onAfterChange) {
    const { notify } = cfg();
    const base = modulesEndpoint || '/admin/iot-modules';
    try {
      await root.api(base + '/' + Number(moduleId), {
        method: 'PUT',
        body: JSON.stringify({ is_active: Boolean(nextActive) })
      });
      notify(nextActive ? 'Đã bật Module #' + moduleId + ' — Hiển thị trên giao diện User' : 'Đã vô hiệu hóa Module #' + moduleId + ' — Đã ẩn khỏi giao diện User');
      if (typeof onAfterChange === 'function') await onAfterChange();
    } catch (err) {
      notify('Lỗi cập nhật trạng thái: ' + (err && err.message ? err.message : ''), 'error');
      root.PBAdminIotTable.renderModulesTable(state);
    }
  }

  function openDeleteModal(state, moduleId) {
    const { el } = cfg();
    const mod = state.modules.find(function (m) { return Number(m.id) === Number(moduleId); });
    state.pendingDeleteId = Number(moduleId);
    const msgEl = el('iotm-delete-msg');
    if (msgEl) {
      const name = mod && mod.device_name ? mod.device_name : ('Module #' + moduleId);
      msgEl.textContent = 'Bạn có chắc chắn muốn xóa cấu hình "' + name + '" (#' + moduleId + ') khỏi trang trại không? Toàn bộ dữ liệu header đã mã hóa sẽ bị xóa.';
    }
    const modal = el('iotm-delete-modal');
    if (modal) modal.style.display = 'flex';
  }

  function closeDeleteModal(state) {
    state.pendingDeleteId = null;
    const modal = cfg().el('iotm-delete-modal');
    if (modal) modal.style.display = 'none';
  }

  async function confirmDeleteModule(state, modulesEndpoint, onAfterDelete) {
    const { el, notify } = cfg();
    if (!state.pendingDeleteId) return;
    const targetId = state.pendingDeleteId;
    const base = modulesEndpoint || '/admin/iot-modules';
    const btn = el('iotm-btn-confirm-delete');
    if (btn) btn.disabled = true;
    try {
      await root.api(base + '/' + targetId, { method: 'DELETE' });
      closeDeleteModal(state);
      if (state.editingModuleId === targetId) {
        root.PBAdminIotFormState.resetModuleForm(state, false);
      }
      notify('Đã xóa cấu hình Module IoT #' + targetId + '.');
      if (typeof onAfterDelete === 'function') await onAfterDelete();
    } catch (err) {
      notify('Lỗi xóa Module: ' + (err && err.message ? err.message : ''), 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  root.PBAdminIotCrud = {
    submitModuleForm,
    toggleModuleActive,
    openDeleteModal,
    closeDeleteModal,
    confirmDeleteModule
  };
})(typeof window !== 'undefined' ? window : globalThis);
