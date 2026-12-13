(function (root) {
  async function openLiveApiGuidelineModal(farmId, preloadedRes) {
    var utils = root.PBAdminGisExportUtils || {};
    var docs = root.PBAdminGisExportApiDocs;
    var esc = utils.esc || function (s) { return String(s || ''); };
    var farms = Array.isArray(root.currentFarms) ? root.currentFarms : [];
    var activeId = typeof root.activeFarmId !== 'undefined' ? root.activeFarmId : null;
    var targetId = farmId || activeId || (farms[0] ? farms[0].id : 1);
    var apiData = preloadedRes || null;
    if (!apiData && targetId && typeof root.api === 'function') {
      try { apiData = await root.api('/farms/' + targetId + '/api-link'); } catch (_) {}
    }

    var baseUrl = root.location.origin;
    var liveUrl = (apiData && apiData.live_dataset_url)
      ? apiData.live_dataset_url
      : (baseUrl + '/api/farms/' + targetId + '/full-dataset?api_key=tb_live_' + targetId + '_v1_...');
    var farmName = (apiData && apiData.farm_name) ? apiData.farm_name : ('Trang trại #' + targetId);
    var isEnabled = apiData ? (apiData.api_enabled !== false) : true;
    var keyVer = (apiData && apiData.api_key_version) ? apiData.api_key_version : 1;

    var modal = document.getElementById('live-api-guideline-modal');
    if (modal) modal.remove();
    modal = document.createElement('div');
    modal.id = 'live-api-guideline-modal';
    modal.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,0.68);backdrop-filter:blur(4px);z-index:99999;display:flex;align-items:center;justify-content:center;padding:16px;';

    var safeUrl = esc(liveUrl);
    modal.innerHTML =
      '<div style="background:#fff;width:100%;max-width:860px;max-height:90vh;border-radius:16px;border:1px solid #cbd5e1;box-shadow:0 24px 48px rgba(15,23,42,0.28);display:flex;flex-direction:column;overflow:hidden;font-family:Inter,system-ui,sans-serif;">' +
        '<div style="background:linear-gradient(135deg,#064e3b 0%,#0f172a 100%);color:#fff;padding:18px 22px;display:flex;align-items:center;justify-content:space-between;gap:12px;">' +
          '<div style="display:flex;align-items:center;gap:12px;">' +
            '<div style="width:42px;height:42px;border-radius:10px;background:rgba(16,185,129,0.2);border:1px solid rgba(52,211,153,0.4);display:flex;align-items:center;justify-content:center;color:#34d399;"><i data-lucide="webhook" style="width:22px;height:22px;"></i></div>' +
            '<div>' +
              '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
                '<h3 style="margin:0;font-size:16.5px;font-weight:800;color:#fff;">Cổng Live API &amp; Hướng Dẫn Tích Hợp Chuẩn Quốc Tế</h3>' +
                '<span style="background:rgba(16,185,129,0.2);color:#6ee7b7;border:1px solid rgba(52,211,153,0.35);font-size:10.5px;font-weight:700;padding:2px 8px;border-radius:20px;display:inline-flex;align-items:center;gap:4px;"><i data-lucide="shield-check" style="width:12px;height:12px;"></i> Gallagher 8.30 / ISO 27001 / Carbon MRV</span>' +
              '</div>' +
              '<div style="font-size:12px;color:#cbd5e1;margin-top:3px;display:flex;align-items:center;gap:8px;">' +
                '<span><i data-lucide="map-pin" style="width:12px;height:12px;vertical-align:-2px;"></i> ' + esc(farmName) + '</span><span>•</span>' +
                '<span class="tabular-nums">Phiên bản khóa: <strong>v' + esc(keyVer) + '</strong></span><span>•</span>' +
                '<span style="color:' + (isEnabled ? '#34d399' : '#f87171') + ';font-weight:700;"><i data-lucide="' + (isEnabled ? 'radio' : 'shield-ban') + '" style="width:12px;height:12px;vertical-align:-2px;"></i> ' + (isEnabled ? 'Đang hoạt động (Live Sync)' : 'Đang bị Admin ngắt kết nối') + '</span>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<button id="btn-close-api-guide-top" type="button" data-ux-tooltip="Đóng hướng dẫn Live API" style="background:rgba(255,255,255,0.1);border:1px solid rgba(255,255,255,0.18);color:#fff;width:34px;height:34px;border-radius:8px;cursor:pointer;display:flex;align-items:center;justify-content:center;"><i data-lucide="x" style="width:18px;height:18px;"></i></button>' +
        '</div>' +
        '<div style="padding:20px 22px;overflow-y:auto;display:flex;flex-direction:column;gap:18px;color:#1e293b;">' +
          '<div id="api-guide-alert-host"></div>' +
          '<div style="background:#f0fdf4;border:1.5px solid #86efac;border-radius:12px;padding:14px 16px;">' +
            '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;flex-wrap:wrap;">' +
              '<span style="font-size:12.5px;font-weight:800;color:#065f46;display:inline-flex;align-items:center;gap:6px;"><i data-lucide="link" style="width:15px;height:15px;color:#059669;"></i> ĐƯỜNG DẪN LIVE API DỮ LIỆU THỜI GIAN THỰC (FULL DATASET V2.0)</span>' +
              '<div style="display:flex;gap:6px;">' +
                '<button id="btn-copy-api-guide-url" type="button" data-ux-tooltip="Sao chép đường dẫn Live API" style="background:#059669;color:#fff;border:none;padding:5px 11px;border-radius:7px;font-size:11.5px;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:5px;"><i data-lucide="copy" style="width:13px;height:13px;"></i> Sao chép URL</button>' +
                '<a href="' + safeUrl + '" target="_blank" rel="noopener" data-ux-tooltip="Mở JSON trả về trong tab mới" style="background:#fff;color:#047857;border:1px solid #059669;padding:5px 11px;border-radius:7px;font-size:11.5px;font-weight:700;text-decoration:none;display:inline-flex;align-items:center;gap:5px;"><i data-lucide="external-link" style="width:13px;height:13px;"></i> Mở JSON trực tiếp</a>' +
              '</div>' +
            '</div>' +
            '<input id="api-guide-url-input" type="text" readonly value="' + safeUrl + '" style="width:100%;box-sizing:border-box;padding:9px 12px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;font-family:monospace;font-size:12px;color:#0f172a;font-weight:600;">' +
          '</div>' +
          (docs ? docs.renderApiDocsHtml(baseUrl, liveUrl, esc) : '') +
        '</div>' +
        '<div style="padding:12px 22px;background:#f8fafc;border-top:1px solid #e2e8f0;display:flex;align-items:center;justify-content:flex-end;gap:8px;">' +
          '<button id="btn-close-api-guide-bot" type="button" style="background:#0f172a;color:#fff;border:none;padding:8px 18px;border-radius:8px;font-size:12.5px;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:6px;"><i data-lucide="check" style="width:15px;height:15px;"></i> Đã hiểu &amp; Đóng</button>' +
        '</div>' +
      '</div>';

    document.body.appendChild(modal);
    var alertHost = document.getElementById('api-guide-alert-host');
    if (alertHost && typeof utils.mountAlert === 'function') {
      utils.mountAlert(alertHost, [{
        id: 'api-status-info',
        type: isEnabled ? 'mint' : 'danger',
        title: isEnabled ? 'Cổng Live API đang mở (v' + keyVer + ')' : 'Cổng Live API đang tạm ngắt',
        message: isEnabled ? 'Đối tác có thể truy vấn dữ liệu thời gian thực với khóa phiên bản v' + keyVer + '.' : 'Mọi truy cập bên ngoài hiện nhận mã 403 API_ACCESS_DISABLED.',
        details: 'Endpoint: ' + liveUrl
      }], { title: 'Trạng thái bảo mật API', showAgain: false });
    }
    var closeFn = function () { modal.remove(); };
    var btnTop = document.getElementById('btn-close-api-guide-top');
    var btnBot = document.getElementById('btn-close-api-guide-bot');
    var btnCopy = document.getElementById('btn-copy-api-guide-url');
    var urlInput = document.getElementById('api-guide-url-input');
    if (btnTop) btnTop.addEventListener('click', closeFn);
    if (btnBot) btnBot.addEventListener('click', closeFn);
    modal.addEventListener('click', function (e) { if (e.target === modal) closeFn(); });
    if (urlInput) urlInput.addEventListener('click', function () { urlInput.select(); });
    if (btnCopy) {
      btnCopy.addEventListener('click', async function () {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(liveUrl);
        }
        if (typeof root.toast === 'function') root.toast('Đã sao chép đường dẫn Live API!', 'success');
      });
    }
    if (typeof utils.initTooltips === 'function') utils.initTooltips(modal);
    if (typeof utils.refreshIcons === 'function') utils.refreshIcons();
  }

  root.PBAdminGisExportApiModal = {
    openLiveApiGuidelineModal: openLiveApiGuidelineModal
  };
})(typeof window !== 'undefined' ? window : globalThis);
