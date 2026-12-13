(function (root) {
  function defaultEsc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  var TOOL_CONTROL_TIPS = {
    '#gis-back-btn': ['Quay lại danh sách trang trại', 'Quay lại danh sách trang trại'],
    '#gis-header-actions button': ['Tạo trang trại mới trên bản đồ GIS', 'Thêm trang trại mới'],
    '#btn-sat-esri': ['Ảnh vệ tinh ESRI Clarity siêu nét cho vùng nông thôn', 'Chuyển ảnh vệ tinh ESRI Clarity'],
    '#btn-sat-google': ['Ảnh vệ tinh Google Satellite độ nét cao (Mặc định)', 'Chuyển ảnh vệ tinh Google Satellite'],
    '#btn-sat-mapbox': ['Ảnh vệ tinh Mapbox chuẩn quốc tế', 'Chuyển ảnh vệ tinh Mapbox'],
    '#btn-gis-import-mode': ['Click chọn vị trí cây mới trực tiếp trên bản đồ', 'Bật chế độ Import GIS'],
    '#btn-toggle-plant-markers': ['Hiện hoặc ẩn điểm đánh dấu cây trồng trên bản đồ', 'Hiện hoặc ẩn vị trí cây'],
    '#btn-clear-farm-gps': ['Gỡ toàn bộ tọa độ GPS của cây trong trang trại hiện tại', 'Xóa hết định vị GPS cây'],
    '#gis-sidebar-plant-search-clear': ['Xóa từ khóa tìm kiếm cây trồng', 'Xóa tìm kiếm'],
    '#btn-copy-farm-api-link': ['Sao chép đường dẫn Live API JSON của trang trại', 'Copy link Live API'],
    '#btn-toggle-farm-api-status': ['Bật hoặc tắt quyền truy cập Live API trang trại', 'Bật tắt Live API'],
    '#btn-rotate-farm-api-key': ['Tạo khóa API mới và thu hồi khóa cũ', 'Đổi API Key mới'],
    '#btn-open-api-guideline': ['Xem tài liệu hướng dẫn tích hợp Live API', 'Hướng dẫn Live API'],
    '.mapboxgl-ctrl-zoom-in': ['Phóng to bản đồ', 'Phóng to bản đồ'],
    '.mapboxgl-ctrl-zoom-out': ['Thu nhỏ bản đồ', 'Thu nhỏ bản đồ'],
    '.mapboxgl-ctrl-compass': ['Đưa bản đồ về hướng Bắc', 'Đưa về hướng Bắc'],
    '.mapboxgl-ctrl-fullscreen': ['Mở rộng hoặc thu nhỏ toàn màn hình', 'Toàn màn hình bản đồ'],
    '.mapbox-gl-draw_polygon': ['Vẽ đa giác ranh giới trang trại trên bản đồ', 'Vẽ đa giác ranh giới'],
    '.mapbox-gl-draw_trash': ['Xóa hình ranh giới đang chọn', 'Xóa ranh giới'],
    '.mapbox-ctrl-contour-btn': ['Bật hoặc tắt đường đồng mức cao độ 1m', 'Bật tắt đường đồng mức'],
    '.mapbox-ctrl-drawing-btn': ['Phủ bản vẽ thiết kế CAD hoặc ảnh quy hoạch lên bản đồ', 'Import bản vẽ CAD Overlay'],
    '.mapbox-ctrl-export-a4-btn': ['Xuất bản vẽ kỹ thuật trang trại khổ A4 ngang', 'Xuất bản vẽ A4']
  };

  var TELEMETRY_IDS = [
    'farm-area-display', 'farm-area-ha', 'farm-details-area',
    'farm-details-plant-count', 'farm-gps-lat', 'farm-gps-lng', 'farm-gps-smart-input'
  ];

  function applyTelemetryTabularNums() {
    if (typeof document === 'undefined' || !document.getElementById) return;
    TELEMETRY_IDS.forEach(function (id) {
      var el = document.getElementById(id);
      if (el && el.classList) el.classList.add('tabular-nums');
    });
  }

  function enhanceGisToolbarTooltips(scope) {
    if (typeof document === 'undefined') return;
    var host = scope && scope.querySelectorAll ? scope : document;
    Object.keys(TOOL_CONTROL_TIPS).forEach(function (sel) {
      var pair = TOOL_CONTROL_TIPS[sel];
      var nodes = host.querySelectorAll ? host.querySelectorAll(sel) : [];
      Array.prototype.forEach.call(nodes, function (el) {
        if (!el) return;
        if (!el.getAttribute('data-ux-tooltip')) el.setAttribute('data-ux-tooltip', pair[0]);
        if (!el.getAttribute('aria-label')) el.setAttribute('aria-label', pair[1]);
        if (el.hasAttribute('title')) el.removeAttribute('title');
      });
    });
    if (host.querySelectorAll) {
      var titleBtns = host.querySelectorAll('#gis-view-form button[title], #gis-view-details button[title], #gis-detail-footer button');
      Array.prototype.forEach.call(titleBtns, function (btn) {
        var rawTitle = btn.getAttribute('title');
        var label = rawTitle || (btn.textContent || '').replace(/\s+/g, ' ').trim();
        if (label && !btn.getAttribute('data-ux-tooltip')) btn.setAttribute('data-ux-tooltip', label);
        if (label && !btn.getAttribute('aria-label')) btn.setAttribute('aria-label', label);
        if (rawTitle) btn.removeAttribute('title');
      });
    }
    applyTelemetryTabularNums();
    if (root.LucianTooltip076 && typeof root.LucianTooltip076.init === 'function') {
      root.LucianTooltip076.init(host);
    }
  }

  function registerGisCommands(farms, callbacks) {
    if (!root.LucianCmd046 || typeof root.LucianCmd046.register !== 'function') return;
    var cb = callbacks || {};
    var goPage = function (page) {
      if (typeof cb.showPage === 'function') cb.showPage(page);
      else if (typeof root.showPage === 'function') root.showPage(page);
    };
    var cmds = [
      { id: 'admin-nav:dashboard', group: 'Điều hướng Admin', label: 'Tổng quan & Bản đồ GIS', icon: 'nav', color: 'linear-gradient(140deg,#059669,#10b981)', keywords: 'dashboard gis map tong quan ban do', action: function () { goPage('dashboard'); } },
      { id: 'admin-nav:database', group: 'Điều hướng Admin', label: 'Cơ sở dữ liệu & Vận hành', icon: 'doc', color: 'linear-gradient(140deg,#0284c7,#0ea5e9)', keywords: 'database csdl cay trong nfc thiet bi vat tu', action: function () { goPage('database'); } },
      { id: 'admin-nav:ai-training', group: 'Điều hướng Admin', label: 'Huấn luyện AI Bé Mầm', icon: 'doc', color: 'linear-gradient(140deg,#7c3aed,#8b5cf6)', keywords: 'ai training huan luyen tri tue nhan tao', action: function () { goPage('ai-training'); } },
      { id: 'admin-nav:iot-modules', group: 'Điều hướng Admin', label: 'Tích hợp Module IoT', icon: 'out', color: 'linear-gradient(140deg,#0d9488,#14b8a6)', keywords: 'iot modules cam bien tich hop', action: function () { goPage('iot-modules'); } },
      { id: 'admin-nav:gs1-console', group: 'Điều hướng Admin', label: 'Định danh GS1 & VNUID Outbox', icon: 'doc', color: 'linear-gradient(140deg,#d97706,#f59e0b)', keywords: 'gs1 vnuid outbox qr', action: function () { goPage('gs1-console'); } },
      { id: 'admin-nav:users', group: 'Điều hướng Admin', label: 'Quản lý Người dùng & Nông hộ', icon: 'user', color: 'linear-gradient(140deg,#2563eb,#3b82f6)', keywords: 'users nguoi dung nong ho', action: function () { goPage('users'); } },
      { id: 'gis-action:new-farm', group: 'Thao tác GIS', label: 'Tạo trang trại mới trên bản đồ', icon: 'plus', color: 'linear-gradient(140deg,#059669,#10b981)', keywords: 'tao trang trai moi them gis polygon', action: function () { goPage('dashboard'); if (typeof cb.openFarmForm === 'function') cb.openFarmForm(); } },
      { id: 'gis-action:list-farms', group: 'Thao tác GIS', label: 'Danh sách tất cả trang trại GIS', icon: 'nav', color: 'linear-gradient(140deg,#047857,#059669)', keywords: 'danh sach trang trai quay lai gis', action: function () { goPage('dashboard'); if (typeof cb.backToFarmsList === 'function') cb.backToFarmsList(); } }
    ];

    var seen = {};
    (farms || []).forEach(function (f) {
      if (!f || !f.id || seen[f.id]) return;
      seen[f.id] = true;
      var farmLabel = String(f.name || ('Trang trại #' + f.id)).trim();
      var kw = [farmLabel, f.user_name, f.owner_name, f.puc_code, f.vietgap_cert_number].filter(Boolean).join(' ');
      cmds.push({
        id: 'gis-farm:' + f.id,
        group: 'Trang trại GIS',
        label: 'Trang trại: ' + farmLabel,
        icon: 'nav',
        color: 'linear-gradient(140deg,#059669,#10b981)',
        keywords: kw,
        action: function () {
          root._pendingSelectFarmId = f.id;
          var dashEl = typeof document !== 'undefined' ? document.getElementById('page-dashboard') : null;
          if (!dashEl || !dashEl.classList.contains('active')) {
            goPage('dashboard');
          }
          if (typeof cb.selectFarm === 'function') cb.selectFarm(f.id);
          else if (typeof root.selectFarm === 'function') root.selectFarm(f.id);
        }
      });
    });

    root.LucianCmd046.register(cmds);
  }

  root.PBAdminGisUx = {
    defaultEsc: defaultEsc,
    applyTelemetryTabularNums: applyTelemetryTabularNums,
    enhanceGisToolbarTooltips: enhanceGisToolbarTooltips,
    registerGisCommands: registerGisCommands
  };
})(typeof window !== 'undefined' ? window : globalThis);
