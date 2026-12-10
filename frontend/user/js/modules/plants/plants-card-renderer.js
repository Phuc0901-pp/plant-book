(function (root) {
  function defaultEsc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function formatSmartArea(val) {
    var num = parseFloat(val);
    if (!num || isNaN(num) || num <= 0) return '0 m²';
    if (num >= 10000) {
      var ha = num / 10000;
      var haStr = ha.toLocaleString('vi-VN', {
        minimumFractionDigits: (ha % 1 === 0) ? 0 : (ha < 10 ? 2 : 1),
        maximumFractionDigits: 2
      });
      return haStr + ' ha';
    }
    return Math.round(num).toLocaleString('vi-VN') + ' m²';
  }

  function renderUserFarmsList(farms, escFn) {
    var esc = escFn || defaultEsc;
    var container = document.getElementById('user-farms-container');
    var noFarmNotice = document.getElementById('no-farm-notice');
    if (!farms || !farms.length) {
      if (container) {
        container.innerHTML = '<div class="empty-state" style="padding:16px"><i data-lucide="crosshair" class="lucide-sm" style="color:var(--green)"></i><p>Bạn chưa khởi tạo trang trại nào. Mở tab <strong>Trang trại</strong> để tự định vị GPS và khởi tạo ngay!</p></div>';
      }
      if (noFarmNotice) noFarmNotice.style.display = 'block';
      return;
    }
    if (noFarmNotice) noFarmNotice.style.display = 'none';
    if (container) {
      container.innerHTML = farms.map(function (f) {
        var areaText = f.area ? Math.round(parseFloat(f.area)).toLocaleString('vi-VN') : 0;
        return '<div style="padding:12px;background:var(--gray-50);border:1px solid var(--gray-200);border-radius:8px;">' +
          '<h4 style="font-size:13px;font-weight:700;color:var(--green-dark);margin-bottom:4px;display:flex;align-items:center;gap:6px;"><i data-lucide="home" class="lucide-xs"></i> ' + esc(f.name) + '</h4>' +
          '<div style="font-size:11px;color:var(--text-muted);display:flex;gap:12px;flex-wrap:wrap;">' +
            '<span><i data-lucide="ruler" class="lucide-sm"></i> ' + areaText + ' m²</span>' +
            '<span><i data-lucide="sprout" class="lucide-sm"></i> ' + (f.plant_count || 0) + ' cây</span>' +
          '</div></div>';
      }).join('');
    }
    if (root.lucide && typeof root.lucide.createIcons === 'function') root.lucide.createIcons();
  }

  function renderUserFarmsGrid(farms, escFn) {
    var esc = escFn || defaultEsc;
    var gridContainer = document.getElementById('user-farms-grid');
    root.formatSmartArea = formatSmartArea;
    if (!farms || !farms.length) {
      if (gridContainer) {
        gridContainer.innerHTML = '<div onclick="openSelfInitFarmModal()" class="user-farm-card-create">' +
          '<div class="user-farm-create-icon"><i data-lucide="plus" class="lucide-md"></i></div>' +
          '<div style="font-size:16px; font-weight:800; color:#047857; margin-bottom:4px;">+ Khởi tạo Trang trại mới (GPS)</div>' +
          '<div style="font-size:13px; color:#166534; font-weight:500;">Bấm vào đây để lấy tọa độ thực tế từ GPS thiết bị</div></div>';
        if (root.lucide && typeof root.lucide.createIcons === 'function') root.lucide.createIcons();
      }
      return;
    }
    if (!gridContainer) return;
    var html = farms.map(function (f) {
      var totalPlants = f.plant_count || f.total_plants || 0;
      var rawArea = f.area ? Math.round(parseFloat(f.area)).toLocaleString('vi-VN') + ' m²' : '0 m²';
      var smartArea = formatSmartArea(f.area);
      var desc = f.description ? esc(f.description) : 'Chưa cập nhật địa chỉ thực địa';
      var locStyle = f.description ? '' : 'font-style:italic; opacity:0.8;';
      var vTag = f.vietgap_cert_number
        ? '<span class="user-farm-cert-tag vietgap-active" title="Mã chứng nhận VietGAP"><i data-lucide="shield-check" class="lucide-xs"></i> VietGAP: ' + esc(f.vietgap_cert_number) + '</span>'
        : '<span class="user-farm-cert-tag muted"><i data-lucide="shield" class="lucide-xs"></i> VietGAP: Chưa cấp</span>';
      var pTag = f.puc_code
        ? '<span class="user-farm-cert-tag puc-active" title="Mã số vùng trồng PUC"><i data-lucide="globe" class="lucide-xs"></i> PUC: ' + esc(f.puc_code) + '</span>'
        : '<span class="user-farm-cert-tag muted"><i data-lucide="globe" class="lucide-xs"></i> PUC: Chưa cấp</span>';
      return '<div class="user-farm-card" onclick="openFarmDetailView(' + f.id + ')"><div>' +
        '<div class="user-farm-card-head"><div class="user-farm-card-title-group"><div class="user-farm-card-icon"><i data-lucide="home" class="lucide-md"></i></div>' +
        '<div class="user-farm-card-title-wrap"><h4 class="user-farm-card-name" title="' + esc(f.name) + '">' + esc(f.name) + '</h4>' +
        '<div class="user-farm-card-type-tag"><i data-lucide="satellite" class="lucide-xs"></i><span>Trang trại số GIS</span></div></div></div>' +
        '<span class="user-farm-card-owner-badge">Trang trại của tôi</span></div>' +
        '<div class="user-farm-card-location" title="' + desc + '"><i data-lucide="map-pin" class="lucide-xs" style="color:#10b981; flex-shrink:0;"></i><span style="' + locStyle + '">' + desc + '</span></div>' +
        '<div class="user-farm-card-metrics">' +
          '<div class="user-farm-metric-item"><div class="user-farm-metric-label"><i data-lucide="sprout" class="lucide-xs" style="color:#059669;"></i> Tổng Cây</div>' +
          '<div class="user-farm-metric-val plants">' + totalPlants.toLocaleString('vi-VN') + ' <span style="font-size:12px; font-weight:600; color:#64748b;">cây</span></div></div>' +
          '<div class="user-farm-metric-item"><div class="user-farm-metric-label"><i data-lucide="maximize" class="lucide-xs" style="color:#0284c7;"></i> Diện Tích</div>' +
          '<div class="user-farm-metric-val area" title="Tổng diện tích: ' + rawArea + '">' + smartArea + '</div></div></div>' +
        '<div class="user-farm-card-certs">' + vTag + pTag + '</div></div>' +
        '<div class="user-farm-card-actions">' +
          '<button type="button" onclick="openFarmDetailView(' + f.id + ')" class="user-farm-btn-main" title="Mở buồng điều khiển bản đồ GIS và quản lý cây trồng"><i data-lucide="map" class="lucide-sm"></i> <span>Xem Bản đồ & Chi tiết</span></button>' +
          '<button type="button" onclick="event.stopPropagation(); openEditFarmModal(' + f.id + ')" class="user-farm-btn-sub" title="Chỉnh sửa thông tin trang trại"><i data-lucide="edit-3" class="lucide-sm" style="color:#059669;"></i> <span>Sửa</span></button>' +
          '<button type="button" onclick="event.stopPropagation(); deleteUserFarm(' + f.id + ', \'' + esc(f.name) + '\')" class="user-farm-btn-delete" title="Xóa hoặc ẩn trang trại này"><i data-lucide="trash-2" class="lucide-sm"></i> <span>Xóa</span></button>' +
        '</div></div>';
    }).join('');
    var user = root.currentUser || {};
    var isNormal = user.role !== 'admin' && user.account_tier !== 'pro';
    if (!isNormal || farms.length === 0) {
      html += '<div onclick="openSelfInitFarmModal()" class="user-farm-card-create">' +
        '<div class="user-farm-create-icon"><i data-lucide="plus" class="lucide-md"></i></div>' +
        '<div style="font-size:15px; font-weight:800; color:#047857; margin-bottom:4px;">+ Khởi tạo Trang trại mới (GPS)</div>' +
        '<div style="font-size:12.5px; color:#166534; font-weight:500;">Bấm để định vị GPS thêm trang trại</div></div>';
    }
    gridContainer.innerHTML = html;
    if (root.lucide && typeof root.lucide.createIcons === 'function') root.lucide.createIcons();
  }

  root.PBPlantsCard = {
    formatSmartArea: formatSmartArea,
    renderUserFarmsList: renderUserFarmsList,
    renderUserFarmsGrid: renderUserFarmsGrid
  };
})(typeof window !== 'undefined' ? window : globalThis);
