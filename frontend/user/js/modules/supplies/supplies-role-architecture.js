(function (root) {
  function setDisplay(id, val) {
    var el = document.getElementById(id);
    if (el) el.style.display = val;
  }

  function setHtml(id, html) {
    var el = document.getElementById(id);
    if (el) el.innerHTML = html;
  }

  function setText(id, text) {
    var el = document.getElementById(id);
    if (el) el.textContent = text;
  }

  function applyBanner(cfg) {
    var banner = document.getElementById('supplies-role-architecture-banner');
    var icon = document.getElementById('supplies-role-banner-icon');
    if (banner) {
      banner.style.display = cfg ? 'block' : 'none';
      if (cfg) {
        banner.style.background = cfg.bg;
        banner.style.borderColor = cfg.border;
      }
    }
    if (!cfg) return;
    if (icon) {
      icon.style.background = cfg.iconBg;
      icon.style.color = cfg.iconColor;
      icon.innerHTML = '<i data-lucide="' + cfg.icon + '" class="lucide-sm"></i>';
    }
    setText('supplies-role-banner-title', cfg.title);
    setText('supplies-role-banner-desc', cfg.desc);
    setHtml('supplies-role-banner-tags', cfg.tags);
  }

  function applyFinanceColumns(hideFinance) {
    setDisplay('th-supply-unit-price', hideFinance ? 'none' : '');
    setDisplay('th-supply-valuation', hideFinance ? 'none' : '');
    setDisplay('supplies-tab-monitor', hideFinance ? 'none' : '');
    if (hideFinance) setDisplay('pane-supplies-monitor', 'none');
  }

  function applySuppliesRoleArchitecture(rbac) {
    if (!rbac) return;
    if (rbac.isCareWorker) {
      var scopeTag = rbac.viewPlantsScope === 'assigned' ? 'Cây được giao phụ trách' : 'Kỹ thuật trang trại';
      applyBanner({
        bg: '#f0fdf4', border: '#86efac', iconBg: '#dcfce7', iconColor: '#16a34a', icon: 'wrench',
        title: 'Kiến Trúc Giao Diện Kỹ Thuật Thực Địa — Nhân Công Chăm Sóc',
        desc: 'Đã ẩn hoàn toàn đơn giá mua, vốn lưu kho và doanh thu tài chính. Chỉ hiển thị định mức vật tư kỹ thuật, thời gian cách ly PHI và sản lượng thu hoạch (kg/quả).',
        tags: '<span class="badge" style="background:#dcfce7; color:#15803d; font-weight:700;"><i data-lucide="check-circle-2" class="lucide-xs"></i> ' + scopeTag + '</span>' +
          '<span class="badge" style="background:#fee2e2; color:#dc2626; font-weight:700;"><i data-lucide="eye-off" class="lucide-xs"></i> Bảo mật Doanh thu &amp; Giá vốn</span>'
      });
      setHtml('supplies-page-role-badge', '<i data-lucide="wrench" class="lucide-sm" style="color:#16a34a;"></i> Vật Tư Kỹ Thuật Thực Địa');
      setHtml('supplies-page-title', '<i data-lucide="package" class="lucide-sm" style="color:#16a34a;"></i> Danh Mục Vật Tư Kỹ Thuật &amp; Định Mức Canh Tác');
      setText('supplies-page-subtitle', 'Tra cứu tồn kho phân bón, thuốc BVTV, hướng dẫn an toàn cách ly PHI và ghi nhận tiêu hao chăm sóc cây trồng.');
      setText('supplies-manage-desc', 'Tra cứu quy cách đóng gói, mức dự trữ kỹ thuật và thời gian cách ly an toàn VietGAP.');
      setDisplay('supplies-header-stockin-btn', 'none');
      setDisplay('supplies-header-add-btn', 'none');
      setDisplay('btn-supplies-add-new', 'none');
      setDisplay('btn-supplies-record-usage', 'inline-flex');
      setText('supplies-cockpit-filter-title', 'BỘ LỌC ĐỊNH LƯỢNG KỸ THUẬT & SẢN LƯỢNG CANH TÁC');
      setText('supplies-cockpit-filter-desc', 'Thống kê số đợt bón phân/phun thuốc và sản lượng thu hoạch (kg/trái)');
      applyFinanceColumns(true);
      return;
    }

    if (rbac.isReadonlyAuditor) {
      applyBanner({
        bg: '#f8fafc', border: '#94a3b8', iconBg: '#e2e8f0', iconColor: '#475569', icon: 'clipboard-check',
        title: 'Kiến Trúc Kiểm Toán Chuẩn VietGAP — Chế Độ Chỉ Đọc (Read-Only)',
        desc: 'Tra cứu danh mục hoạt chất, thời gian cách ly PHI và sổ thẻ kho phục vụ thanh tra VietGAP. Toàn bộ dữ liệu tài chính và thao tác chỉnh sửa đã được khóa.',
        tags: '<span class="badge" style="background:#e0f2fe; color:#0369a1; font-weight:700;"><i data-lucide="shield-check" class="lucide-xs"></i> Kiểm định viên VietGAP</span>' +
          '<span class="badge" style="background:#f1f5f9; color:#475569; font-weight:700;"><i data-lucide="lock" class="lucide-xs"></i> Chỉ Đọc &amp; Bảo Mật Tài Chính</span>'
      });
      setHtml('supplies-page-role-badge', '<i data-lucide="clipboard-check" class="lucide-sm" style="color:#0284c7;"></i> Kiểm Toán Vật Tư VietGAP (Chỉ Đọc)');
      setHtml('supplies-page-title', '<i data-lucide="package-search" class="lucide-sm" style="color:#0284c7;"></i> Hồ Sơ Vật Tư &amp; Truy Xuất Nguồn Gốc VietGAP');
      setText('supplies-page-subtitle', 'Kiểm tra danh mục phân bón, hoạt chất thuốc BVTV, thời gian cách ly thu hoạch (PHI) và nhật ký xuất dùng.');
      setText('supplies-manage-desc', 'Hồ sơ kỹ thuật vật tư lưu kho và chứng nhận an toàn VietGAP (Chế độ kiểm định chỉ đọc).');
      setDisplay('supplies-header-stockin-btn', 'none');
      setDisplay('supplies-header-add-btn', 'none');
      setDisplay('btn-supplies-add-new', 'none');
      setDisplay('btn-supplies-record-usage', 'none');
      setText('supplies-cockpit-filter-title', 'BỘ LỌC KIỂM TOÁN ĐỊNH MỨC & SẢN LƯỢNG VIETGAP');
      setText('supplies-cockpit-filter-desc', 'Truy xuất lịch sử sử dụng vật tư và sản lượng theo niên vụ');
      applyFinanceColumns(true);
      return;
    }

    if (rbac.isManager) {
      var redacted = Boolean(rbac.isFinanceRedacted);
      applyBanner({
        bg: '#f8fafc', border: '#cbd5e1', iconBg: '#e0f2fe', iconColor: '#0284c7', icon: 'user-cog',
        title: 'Kiến Trúc Điều Hành Kỹ Thuật — Quản Đốc & Kỹ Sư Vườn',
        desc: redacted
          ? 'Điều phối tồn kho vật tư kỹ thuật toàn trang trại (Đã ẩn số liệu doanh thu và chi phí tài chính theo phân quyền của Chủ vườn).'
          : 'Điều phối tồn kho vật tư, phê duyệt xuất dùng và giám sát chi phí canh tác toàn trang trại.',
        tags: '<span class="badge" style="background:#e0f2fe; color:#0369a1; font-weight:700;"><i data-lucide="user-check" class="lucide-xs"></i> Quản đốc / Kỹ sư</span>' +
          (redacted
            ? '<span class="badge" style="background:#fee2e2; color:#dc2626; font-weight:700;"><i data-lucide="eye-off" class="lucide-xs"></i> Ẩn Doanh Thu</span>'
            : '<span class="badge" style="background:#dcfce7; color:#15803d; font-weight:700;"><i data-lucide="check" class="lucide-xs"></i> Xem Hạch Toán</span>')
      });
      setDisplay('supplies-header-stockin-btn', 'inline-flex');
      setDisplay('supplies-header-add-btn', 'inline-flex');
      setDisplay('btn-supplies-add-new', 'inline-flex');
      setDisplay('btn-supplies-record-usage', 'inline-flex');
      setText('supplies-cockpit-filter-title', redacted ? 'BỘ LỌC ĐỊNH LƯỢNG KỸ THUẬT & SẢN LƯỢNG CANH TÁC' : 'BỘ LỌC HẠCH TOÁN CHI PHÍ & DOANH THU');
      applyFinanceColumns(redacted);
      return;
    }

    applyBanner(null);
    setHtml('supplies-page-role-badge', '<i data-lucide="package" class="lucide-sm" style="color:#059669;"></i> Quản Trị Tồn Kho &amp; Chuỗi Cung Ứng');
    setHtml('supplies-page-title', '<i data-lucide="package" class="lucide-sm" style="color:#059669;"></i> Quản Trị Tồn Kho &amp; Chi Phí Vật Tư AgTech ERP');
    setText('supplies-page-subtitle', 'Hệ thống định lượng tồn kho thời gian thực, định giá tài sản lưu kho, thẻ kho minh bạch và kiểm soát chi phí VietGAP.');
    setText('supplies-manage-desc', 'Giám sát số lượng tồn, vốn hàng tồn và quy cách đóng gói chuẩn ERP.');
    setDisplay('supplies-header-stockin-btn', 'inline-flex');
    setDisplay('supplies-header-add-btn', 'inline-flex');
    setDisplay('btn-supplies-add-new', 'inline-flex');
    setDisplay('btn-supplies-record-usage', 'inline-flex');
    setText('supplies-cockpit-filter-title', 'BỘ LỌC HẠCH TOÁN CHI PHÍ & DOANH THU');
    setText('supplies-cockpit-filter-desc', 'Hạch toán theo trang trại sở hữu và niên vụ canh tác');
    applyFinanceColumns(false);
  }

  root.PBSuppliesRole = { applySuppliesRoleArchitecture: applySuppliesRoleArchitecture };
})(typeof window !== 'undefined' ? window : globalThis);
