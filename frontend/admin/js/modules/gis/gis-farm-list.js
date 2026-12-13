(function (root) {
  function formatSmartArea(val) {
    var num = parseFloat(val);
    if (!num || isNaN(num) || num <= 0) return '0 m²';
    if (num >= 10000) {
      var ha = num / 10000;
      var haFormatted = ha.toLocaleString('vi-VN', {
        minimumFractionDigits: (ha % 1 === 0) ? 0 : (ha < 10 ? 2 : 1),
        maximumFractionDigits: 2
      });
      return haFormatted + ' ha';
    }
    return Math.round(num).toLocaleString('vi-VN') + ' m²';
  }

  function bindFarmListDelegation(container, deps) {
    if (!container || container._gisFarmListBound) return;
    container._gisFarmListBound = true;
    container.addEventListener('click', function (ev) {
      var apiBtn = ev.target && ev.target.closest ? ev.target.closest('[data-action="copy-api"]') : null;
      if (apiBtn) {
        ev.stopPropagation();
        var apiFarmId = parseInt(apiBtn.getAttribute('data-farm-id'), 10);
        if (typeof root.copyFarmLiveDatasetApiLink === 'function' && !isNaN(apiFarmId)) {
          root.copyFarmLiveDatasetApiLink(apiFarmId);
        }
        return;
      }
      var item = ev.target && ev.target.closest ? ev.target.closest('.farm-item[data-farm-id]') : null;
      if (item) {
        var farmId = parseInt(item.getAttribute('data-farm-id'), 10);
        var selectFn = deps && typeof deps.selectFarm === 'function' ? deps.selectFarm : root.selectFarm;
        if (typeof selectFn === 'function' && !isNaN(farmId)) selectFn(farmId);
      }
    });
  }

  function renderFarmsList(farms, deps) {
    var container = typeof document !== 'undefined' ? document.getElementById('farms-list-container') : null;
    if (!container) return;
    var esc = (deps && deps.esc) || (root.PBAdminGisUx ? root.PBAdminGisUx.defaultEsc : function (v) { return String(v || ''); });
    var uniqueFarms = Array.from(new Map((farms || []).map(function (f) { return [f.id, f]; })).values());
    if (!uniqueFarms.length) {
      container.innerHTML = '<div class="empty-state"><i data-lucide="map" class="lucide-sm"></i><p>Chưa có trang trại nào. Hãy thêm mới!</p></div>';
      return;
    }

    container.innerHTML = uniqueFarms.map(function (f) {
      var rawAreaFormatted = f.area ? Math.round(parseFloat(f.area)).toLocaleString('vi-VN') + ' m²' : '0 m²';
      var smartArea = formatSmartArea(f.area);
      var plantCountStr = (f.plant_count || 0).toLocaleString('vi-VN');
      var ownerName = esc(f.user_name || 'Chưa gán nông hộ');
      var apiOff = f.api_enabled === false;
      var apiTip = apiOff ? 'API đang bị ngắt - Bấm để xem link' : 'Bấm để lấy Link Live API dữ liệu của trang trại này';

      return '<div class="farm-item" id="farm-item-' + esc(f.id) + '" data-farm-id="' + esc(f.id) + '">' +
        '<div class="farm-item-header">' +
          '<div class="farm-item-title-wrap">' +
            '<div class="farm-item-avatar"><i data-lucide="map-pin" class="lucide-xs"></i></div>' +
            '<div class="farm-item-name" title="' + esc(f.name) + '">' + esc(f.name) + '</div>' +
          '</div>' +
          '<div class="farm-item-arrow"><i data-lucide="chevron-right" class="lucide-xs"></i></div>' +
        '</div>' +
        '<div class="farm-item-owner" title="Chủ thể quản lý: ' + ownerName + '">' +
          '<i data-lucide="building-2" class="lucide-xs" style="color:#64748b;"></i><span>' + ownerName + '</span>' +
        '</div>' +
        '<div class="farm-item-chips" style="display:flex; align-items:center; justify-content:space-between; gap:6px; flex-wrap:wrap;">' +
          '<div style="display:flex; align-items:center; gap:6px;">' +
            '<div class="farm-chip" data-ux-tooltip="Tổng diện tích: ' + rawAreaFormatted + '">' +
              '<i data-lucide="ruler" class="lucide-xs" style="color:#059669;"></i><span class="tabular-nums">' + smartArea + '</span>' +
            '</div>' +
            '<div class="farm-chip" data-ux-tooltip="Số lượng cây trồng thực tế">' +
              '<i data-lucide="sprout" class="lucide-xs" style="color:#10b981;"></i><span class="tabular-nums">' + plantCountStr + ' cây</span>' +
            '</div>' +
          '</div>' +
          '<button type="button" data-action="copy-api" data-farm-id="' + esc(f.id) + '" data-ux-tooltip="' + apiTip + '" aria-label="' + apiTip + '"' +
            ' style="display:inline-flex; align-items:center; gap:4px; padding:3px 8px; border-radius:6px; font-size:10.5px; font-weight:700; cursor:pointer; border:1px solid ' + (apiOff ? '#fecaca' : '#a7f3d0') + '; background:' + (apiOff ? '#fef2f2' : '#ecfdf5') + '; color:' + (apiOff ? '#dc2626' : '#047857') + '; transition:all 0.15s;">' +
            '<i data-lucide="' + (apiOff ? 'unplug' : 'webhook') + '" class="lucide-xs"></i>' +
            '<span>' + (apiOff ? 'API: Đã Ngắt' : 'Lấy API') + '</span>' +
          '</button>' +
        '</div>' +
        ((f.vietgap_cert_number || f.puc_code) ?
          '<div class="farm-item-badges">' +
            (f.vietgap_cert_number ? '<span class="farm-badge farm-badge-vietgap" title="Chứng nhận VietGAP: ' + esc(f.vietgap_cert_number) + '"><i data-lucide="shield-check" class="lucide-xs"></i><span>VietGAP: <strong>' + esc(f.vietgap_cert_number) + '</strong></span></span>' : '') +
            (f.puc_code ? '<span class="farm-badge farm-badge-puc" title="Mã số Vùng trồng (PUC): ' + esc(f.puc_code) + '"><i data-lucide="globe" class="lucide-xs"></i><span>PUC: <strong>' + esc(f.puc_code) + '</strong></span></span>' : '') +
          '</div>' : '') +
      '</div>';
    }).join('');

    bindFarmListDelegation(container, deps);
    if (typeof root.refreshIcons === 'function') root.refreshIcons();
    if (root.LucianTooltip076 && typeof root.LucianTooltip076.init === 'function') {
      root.LucianTooltip076.init(container);
    }
  }

  root.PBAdminGisFarmList = {
    formatSmartArea: formatSmartArea,
    renderFarmsList: renderFarmsList
  };
})(typeof window !== 'undefined' ? window : globalThis);
