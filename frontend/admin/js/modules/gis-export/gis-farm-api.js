(function (root) {
  function getUtils() {
    return root.PBAdminGisExportUtils || {};
  }

  function notify(msg, type) {
    if (typeof root.toast === 'function') root.toast(msg, type);
  }

  function syncFarmApiStatusUI(farm) {
    if (!farm) return;
    var utils = getUtils();
    var isEnabled = farm.api_enabled !== false;
    var badgeEl = document.getElementById('farm-api-status-badge');
    var toggleBtn = document.getElementById('btn-toggle-farm-api-status');
    var copyBtn = document.getElementById('btn-copy-farm-api-link');
    var rotateBtn = document.getElementById('btn-rotate-farm-api-key');

    if (badgeEl) {
      badgeEl.style.background = isEnabled ? '#ecfdf5' : '#fef2f2';
      badgeEl.style.color = isEnabled ? '#059669' : '#dc2626';
      badgeEl.style.borderColor = isEnabled ? '#a7f3d0' : '#fecaca';
      badgeEl.innerHTML = isEnabled
        ? '<i data-lucide="radio" class="lucide-xs"></i> API: Đang Bật'
        : '<i data-lucide="shield-ban" class="lucide-xs"></i> API: Đã Ngắt';
    }
    if (toggleBtn) {
      toggleBtn.style.color = isEnabled ? '#dc2626' : '#059669';
      toggleBtn.style.borderColor = isEnabled ? '#fecaca' : '#a7f3d0';
      toggleBtn.style.background = isEnabled ? '#fef2f2' : '#ecfdf5';
      toggleBtn.setAttribute('data-ux-tooltip', isEnabled ? 'Ngắt quyền truy cập API trang trại' : 'Mở lại quyền truy cập API trang trại');
      toggleBtn.innerHTML = isEnabled
        ? '<i data-lucide="unplug" class="lucide-sm"></i> Ngắt Đường Dẫn API'
        : '<i data-lucide="plug-zap" class="lucide-sm"></i> Mở Lại Đường Dẫn API';
    }
    if (rotateBtn) rotateBtn.setAttribute('data-ux-tooltip', 'Đổi mã khóa API mới và thu hồi link cũ');
    if (copyBtn) {
      copyBtn.style.opacity = isEnabled ? '1' : '0.65';
      copyBtn.setAttribute('data-ux-tooltip', 'Sao chép đường dẫn Live API dữ liệu trang trại');
      if (copyBtn.parentElement && typeof utils.initTooltips === 'function') {
        utils.initTooltips(copyBtn.parentElement);
      }
    }
    if (typeof utils.refreshIcons === 'function') utils.refreshIcons();
  }

  async function writeClipboard(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }
    var ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
  }

  async function copyFarmLiveDatasetApiLink(farmId) {
    var targetId = farmId || (typeof root.activeFarmId !== 'undefined' ? root.activeFarmId : null);
    if (!targetId) {
      notify('Vui lòng chọn một trang trại để lấy Link API Dữ Liệu!', 'warning');
      return;
    }
    try {
      var res = await root.api('/farms/' + targetId + '/api-link');
      if (res && res.live_dataset_url) {
        syncFarmApiStatusUI({ api_enabled: res.api_enabled });
        await writeClipboard(res.live_dataset_url);
        if (res.api_enabled === false) {
          notify('Đường dẫn API của "' + res.farm_name + '" hiện đang bị ngắt. Hãy bấm "Mở Lại Đường Dẫn API" nếu muốn kích hoạt!', 'warning');
        } else {
          notify('Đã sao chép Link Live API của "' + res.farm_name + '" vào bộ nhớ tạm!', 'success');
        }
        if (typeof root.openLiveApiGuidelineModal === 'function') root.openLiveApiGuidelineModal(targetId, res);
      }
    } catch (err) {
      notify('Lỗi khi lấy Link API trang trại: ' + err.message, 'error');
    }
  }

  async function toggleFarmLiveApiAccess(farmId) {
    var targetId = farmId || (typeof root.activeFarmId !== 'undefined' ? root.activeFarmId : null);
    if (!targetId) {
      notify('Vui lòng chọn một trang trại!', 'warning');
      return;
    }
    var farms = Array.isArray(root.currentFarms) ? root.currentFarms : [];
    var cachedFarm = farms.find(function (f) { return String(f.id) === String(targetId); });
    var currentlyEnabled = cachedFarm ? (cachedFarm.api_enabled !== false) : true;
    var confirmMsg = currentlyEnabled
      ? 'Bạn có chắc chắn muốn NGẮT ĐƯỜNG DẪN API của trang trại này?\n\nKhi ngắt, khách hàng hoặc hệ thống bên ngoài gọi vào Link API sẽ bị chặn ngay lập tức (403 Forbidden).'
      : 'Bạn có muốn MỞ LẠI ĐƯỜNG DẪN API cho trang trại này để khách hàng tiếp tục truy cập dữ liệu thời gian thực?';
    if (!root.confirm(confirmMsg)) return;
    try {
      var res = await root.api('/farms/' + targetId + '/api-control', {
        method: 'POST',
        body: JSON.stringify({ action: 'toggle' })
      });
      if (res) {
        if (cachedFarm) {
          cachedFarm.api_enabled = res.api_enabled;
          cachedFarm.api_key_version = res.api_key_version;
        }
        if (typeof root.renderFarmsList === 'function' && Array.isArray(root.currentFarms)) {
          root.renderFarmsList(root.currentFarms);
        }
        syncFarmApiStatusUI({ api_enabled: res.api_enabled });
        notify(res.message || (res.api_enabled ? 'Đã mở lại đường dẫn API!' : 'Đã ngắt đường dẫn API!'), res.api_enabled ? 'success' : 'warning');
      }
    } catch (err) {
      notify('Lỗi khi điều khiển trạng thái API: ' + err.message, 'error');
    }
  }

  async function rotateFarmLiveApiKey(farmId) {
    var targetId = farmId || (typeof root.activeFarmId !== 'undefined' ? root.activeFarmId : null);
    if (!targetId) {
      notify('Vui lòng chọn một trang trại!', 'warning');
      return;
    }
    var confirmMsg = 'ĐỔI MÃ KHÓA API MỚI (THU HỒI LINK CŨ)?\n\nHành động này sẽ:\n1. Vô hiệu hóa VĨNH VIỄN đường dẫn API cũ đã gửi cho khách hàng trước đây.\n2. Tạo một đường dẫn API mới với mã khóa (api_key) hoàn toàn mới.\n\nBạn có chắc chắn muốn thực hiện?';
    if (!root.confirm(confirmMsg)) return;
    try {
      var res = await root.api('/farms/' + targetId + '/api-control', {
        method: 'POST',
        body: JSON.stringify({ action: 'rotate_key' })
      });
      if (res && res.live_dataset_url) {
        var farms = Array.isArray(root.currentFarms) ? root.currentFarms : [];
        var cachedFarm = farms.find(function (f) { return String(f.id) === String(targetId); });
        if (cachedFarm) {
          cachedFarm.api_enabled = res.api_enabled;
          cachedFarm.api_key_version = res.api_key_version;
        }
        syncFarmApiStatusUI({ api_enabled: res.api_enabled });
        await writeClipboard(res.live_dataset_url);
        notify(res.message || 'Đã cấp mã khóa API mới và vô hiệu hóa link cũ!', 'success');
        if (typeof root.openLiveApiGuidelineModal === 'function') root.openLiveApiGuidelineModal(targetId, res);
      }
    } catch (err) {
      notify('Lỗi khi đổi mã khóa API: ' + err.message, 'error');
    }
  }

  root.PBAdminGisExportFarmApi = {
    syncFarmApiStatusUI: syncFarmApiStatusUI,
    copyFarmLiveDatasetApiLink: copyFarmLiveDatasetApiLink,
    toggleFarmLiveApiAccess: toggleFarmLiveApiAccess,
    rotateFarmLiveApiKey: rotateFarmLiveApiKey
  };
})(typeof window !== 'undefined' ? window : globalThis);
