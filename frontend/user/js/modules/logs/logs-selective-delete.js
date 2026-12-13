(function (root) {
  var _previewTimer = null;

  function readPayload() {
    var val = function (id, fb) { var el = document.getElementById(id); return el && el.value ? el.value : (fb || ''); };
    var modeEl = document.querySelector('input[name="modal_del_date_mode"]:checked');
    var kwEl = document.getElementById('modal-del-keyword');
    return {
      farm_id: val('modal-del-farm', 'all'),
      plant_id: val('modal-del-plant', 'all'),
      log_type: val('modal-del-type', 'all'),
      date_mode: modeEl ? modeEl.value : 'single',
      date: val('modal-del-date-single', ''),
      from_date: val('modal-del-date-from', ''),
      to_date: val('modal-del-date-to', ''),
      keyword: kwEl && kwEl.value ? kwEl.value.trim() : ''
    };
  }

  function previewSelectiveDelete(apiFn) {
    clearTimeout(_previewTimer);
    _previewTimer = setTimeout(function () {
      var payload = readPayload();
      var statusEl = document.getElementById('modal-del-preview-status');
      var countEl = document.getElementById('modal-del-count-preview');
      var btnCountText = document.getElementById('btn-del-count-text');
      var confirmBtn = document.getElementById('btn-modal-confirm-selective-delete');
      if (statusEl) statusEl.textContent = 'Đang tính toán...';
      if (typeof apiFn !== 'function') return;
      apiFn('/plants/logs/batch-delete/preview', {
        method: 'POST',
        body: JSON.stringify(payload)
      }).then(function (res) {
        var count = (res && res.count) || 0;
        if (countEl) countEl.textContent = count;
        if (btnCountText) btnCountText.textContent = count;
        if (statusEl) {
          statusEl.textContent = count > 0 ? 'Sẵn sàng xóa ' + count + ' bản ghi' : 'Không có bản ghi phù hợp';
          statusEl.style.color = count > 0 ? '#15803d' : '#991b1b';
        }
        if (confirmBtn) {
          confirmBtn.disabled = count === 0;
          confirmBtn.style.opacity = count === 0 ? '0.5' : '1';
          confirmBtn.style.cursor = count === 0 ? 'not-allowed' : 'pointer';
        }
      }).catch(function (err) {
        if (statusEl) statusEl.textContent = 'Lỗi tính toán: ' + (err && err.message ? err.message : '');
      });
    }, 200);
  }

  function onModalDelFarmChange(escFn, apiFn) {
    var esc = escFn || function (v) { return String(v == null ? '' : v); };
    var farmEl = document.getElementById('modal-del-farm');
    var farmId = farmEl ? farmEl.value : 'all';
    var plantSel = document.getElementById('modal-del-plant');
    var allPlants = root._allPlantsCache || [];
    if (plantSel) {
      var plants = farmId !== 'all' ? allPlants.filter(function (p) { return String(p.farm_id) === farmId; }) : allPlants;
      plantSel.innerHTML = '<option value="all">Tất cả cây trồng</option>' + plants.map(function (p) {
        return '<option value="' + p.id + '">Cây #' + esc(p.tree_code || p.id) + ' (' + esc(p.plant_type || '') + ')</option>';
      }).join('');
    }
    previewSelectiveDelete(apiFn);
  }

  function onModalDelDateModeChange(apiFn) {
    var modeEl = document.querySelector('input[name="modal_del_date_mode"]:checked');
    var mode = modeEl ? modeEl.value : 'single';
    var singleBox = document.getElementById('modal-del-box-single');
    var rangeBox = document.getElementById('modal-del-box-range');
    if (singleBox) singleBox.style.display = mode === 'single' ? 'block' : 'none';
    if (rangeBox) rangeBox.style.display = mode === 'range' ? 'grid' : 'none';
    previewSelectiveDelete(apiFn);
  }

  function openSelectiveDeleteModal(escFn, apiFn) {
    var esc = escFn || function (v) { return String(v == null ? '' : v); };
    var modal = document.getElementById('selective-log-delete-modal');
    if (!modal) return;
    var farmSel = document.getElementById('modal-del-farm');
    var allFarms = root._allFarmsCache || [];
    if (farmSel) {
      farmSel.innerHTML = '<option value="all">Tất cả trang trại</option>' + allFarms.map(function (f) {
        return '<option value="' + f.id + '">' + esc(f.name) + '</option>';
      }).join('');
    }
    onModalDelFarmChange(esc, apiFn);
    var singleDateInput = document.getElementById('modal-del-date-single');
    if (singleDateInput && !singleDateInput.value) singleDateInput.value = new Date().toISOString().slice(0, 10);
    modal.style.display = 'flex';
    previewSelectiveDelete(apiFn);
  }

  function closeSelectiveDeleteModal() {
    var modal = document.getElementById('selective-log-delete-modal');
    if (modal) modal.style.display = 'none';
  }

  async function executeSelectiveDelete(deps) {
    var d = deps || {};
    var payload = readPayload();
    var countEl = document.getElementById('modal-del-count-preview');
    var countText = countEl ? countEl.textContent : '0';
    var confirmed = confirm('XÁC NHẬN: Bạn có chắc chắn muốn xóa mềm ' + countText + ' bản ghi nhật ký canh tác thỏa mãn các điều kiện đã chọn?\n(Dữ liệu có thể được xem và khôi phục lại tại mục Lịch sử biến động)');
    if (!confirmed) return;
    var confirmBtn = document.getElementById('btn-modal-confirm-selective-delete');
    if (confirmBtn) {
      confirmBtn.disabled = true;
      confirmBtn.innerHTML = '<i data-lucide="loader-2" class="lucide-spin lucide-sm"></i> Đang xóa mềm...';
    }
    try {
      var res = await d.api('/plants/logs/batch-delete', { method: 'POST', body: JSON.stringify(payload) });
      if (typeof d.toast === 'function') d.toast((res && res.message) || 'Đã xóa mềm nhật ký canh tác thành công.', 'success');
      closeSelectiveDeleteModal();
      if (typeof d.reloadUserLogs === 'function') await d.reloadUserLogs();
    } catch (err) {
      alert('Lỗi khi thực hiện xóa chọn lọc: ' + (err && err.message ? err.message : err));
    } finally {
      if (confirmBtn) {
        confirmBtn.disabled = false;
        confirmBtn.innerHTML = '<i data-lucide="trash-2" class="lucide-sm"></i> Xác nhận xóa mềm (<span id="btn-del-count-text">' + countText + '</span> mục)';
      }
    }
  }

  root.PBLogsSelectiveDelete = {
    openSelectiveDeleteModal: openSelectiveDeleteModal,
    closeSelectiveDeleteModal: closeSelectiveDeleteModal,
    onModalDelFarmChange: onModalDelFarmChange,
    onModalDelDateModeChange: onModalDelDateModeChange,
    previewSelectiveDelete: previewSelectiveDelete,
    executeSelectiveDelete: executeSelectiveDelete
  };
})(typeof window !== 'undefined' ? window : globalThis);
