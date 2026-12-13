(function (root) {
  function renderQuickActionsSectionHtml(isEditable) {
    const careBtn = (cls, modal, chibiKey, icon, iconStyle, label, labelStyle) => {
      const iconHtml = root.ChibiIcons
        ? root.ChibiIcons.get(chibiKey, 32)
        : `<i data-lucide="${icon}" class="lucide-sm" style="${iconStyle}"></i>`;
      return `<button class="care-btn ${cls}" onclick="openModal('${modal}')" ${cls.includes('labor') ? 'style="border-color:#bae6fd; background:#f0f9ff;"' : (cls.includes('audit') ? 'style="border-color:#99f6e4; background:#f0fdfa;"' : '')}>${iconHtml}<span ${labelStyle ? `style="${labelStyle}"` : ''}>${label}</span></button>`;
    };

    return `
      <section class="profile-section-block" id="section-plant-quick-actions">
        <div class="section-block-header">
          <h2 class="section-block-title"><i data-lucide="zap"></i><span>IV. Thao Tác Canh Tác Nhanh</span></h2>
          <span class="section-block-badge">${isEditable ? '<i data-lucide="edit-3"></i> Quyền ghi nhận thực địa' : '<i data-lucide="shield-check"></i> Cổng minh bạch công khai'}</span>
        </div>
        ${isEditable ? `
          <div class="glass-panel glass-card">
            <p style="font-size: 12.5px; color: var(--text-secondary); margin-bottom: 16px; line-height: 1.4;">Chọn quy trình chăm sóc bên dưới để hạch toán vật tư và ghi nhật ký tức thời vào hồ sơ cây:</p>
            <div class="care-actions-grid">
              ${careBtn('care-btn-water', 'modal-water', 'chibi-water', 'droplet', 'color: var(--color-water)', 'Tưới nước', '')}
              ${careBtn('care-btn-fertilize', 'modal-fertilize', 'chibi-fertilize', 'leaf', 'color: var(--color-fertilize)', 'Bón phân', '')}
              ${careBtn('care-btn-pesticide', 'modal-pesticide', 'chibi-pesticide', 'flask-conical', 'color: var(--color-pesticide)', 'Phun thuốc', '')}
              ${careBtn('care-btn-labor', 'modal-labor', 'chibi-labor', 'users', 'color: #0284c7', 'Thuê nhân công', 'color: #0369a1; font-weight: 700;')}
              ${careBtn('care-btn-audit', 'modal-fruit-audit', 'chibi-fruit-audit', 'apple', 'color: #0d9488', 'Kiểm toán quả', 'color: #0f766e; font-weight: 700;')}
              ${careBtn('care-btn-disease', 'modal-disease', 'chibi-disease', 'shield-alert', 'color: var(--color-disease)', 'Bệnh cây', '')}
              ${careBtn('care-btn-harvest', 'modal-harvest', 'chibi-harvest', 'wheat', 'color: #d97706', 'Thu hoạch', 'color: #92400e; font-weight: 700;')}
            </div>
          </div>
        ` : `
          <div class="glass-panel glass-card">
            <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px 16px; font-size: 12.5px; color: #475569; line-height: 1.5; margin-bottom: 14px;">
              <i data-lucide="info" class="lucide-sm" style="color: #059669; margin-right: 4px;"></i>
              Bạn đang truy cập ở <strong>Chế độ Xem Minh Bạch (Public Traceability)</strong>. Toàn bộ thông tin vùng trồng, vật tư tiêu hao, cách ly PHI và nhật ký thực địa được bảo chứng toàn vẹn.
            </div>
            <button onclick="showAuthGateView()" style="width: 100%; background: #ffffff; border: 1.5px dashed #059669; color: #059669; padding: 12px 16px; border-radius: 10px; font-size: 13px; font-weight: 700; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 8px; transition: all 0.2s;" onmouseover="this.style.background='#f0fdf4';" onmouseout="this.style.background='#ffffff';">
              <i data-lucide="lock" class="lucide-sm"></i> Đăng nhập nông hộ để ghi nhận canh tác
            </button>
          </div>
        `}
      </section>
    `;
  }

  function renderFooterHtml(plant) {
    const fmtDateTime = root.PBPlantFormatters.fmtDateTime;
    return `
      <footer class="erp-main-footer">
        <div class="erp-footer-container">
          <div class="footer-nav-grid">
            <a href="/" class="footer-nav-card app-card" title="Về Trang chủ Quản trị & Sổ Nông Tân Bảo AgTech">
              <div class="nav-card-icon-box green"><i data-lucide="layout-dashboard" class="lucide-md"></i></div>
              <div class="nav-card-content">
                <div class="nav-card-badge green"><span class="badge-dot green"></span><span>HỆ THỐNG QUẢN TRỊ</span></div>
                <div class="nav-card-title">VỀ ỨNG DỤNG CHÍNH</div>
                <div class="nav-card-desc">Truy cập hệ thống quản trị và sổ nông số hóa</div>
                <div class="nav-card-link-text"><span>Truy cập hệ thống</span> <i data-lucide="arrow-right" class="lucide-xs"></i></div>
              </div>
            </a>
            <a href="https://tanbaocorp-agritech.vn" target="_blank" rel="noopener noreferrer" class="footer-nav-card web-card" title="Truy cập Website Doanh nghiệp Tân Bảo">
              <div class="nav-card-icon-box blue"><i data-lucide="globe" class="lucide-md"></i></div>
              <div class="nav-card-content">
                <div class="nav-card-badge blue"><span class="badge-dot blue"></span><span>CỔNG THÔNG TIN DOANH NGHIỆP</span></div>
                <div class="nav-card-title">WEBSITE DOANH NGHIỆP</div>
                <div class="nav-card-desc">Truy cập cổng thông tin doanh nghiệp TBSG Agtech</div>
                <div class="nav-card-link-text"><span>Xem website công ty</span> <i data-lucide="external-link" class="lucide-xs"></i></div>
              </div>
            </a>
          </div>
          <div class="footer-bottom-bar">
            <div class="footer-brand-centered">
              <div class="footer-logo-box"><img src="/assets/logo.png" alt="TANBAO AgTech" class="footer-logo-img"></div>
              <div class="footer-company-info">
                <div class="footer-company-name">CÔNG TY TNHH CÔNG NGHỆ NÔNG NGHIỆP TÂN BẢO SÀI GÒN – TBSG AGTECH</div>
                <div class="footer-company-sub">SỔ NÔNG NHÀN – TBSG AGTECH</div>
              </div>
            </div>
            <div class="footer-trust-badges">
              <div class="footer-trust-item"><i data-lucide="shield-check" class="lucide-sm" style="color:#059669;"></i><span>Bảo chứng VietGAP TCVN 11892-1:2017</span></div>
              <div class="footer-trust-item"><i data-lucide="cpu" class="lucide-sm" style="color:#0284c7;"></i><span>Thẻ định danh Cây trồng</span></div>
              <div class="footer-trust-item"><i data-lucide="clock" class="lucide-sm" style="color:#64748b;"></i><span>Cập nhật: ${fmtDateTime(plant.updated_at || plant.created_at)}</span></div>
            </div>
            <div class="footer-copyright">&copy; ${new Date().getFullYear()} Tân Bảo AgTech. Bản quyền hệ thống số hóa nông nghiệp được bảo lưu toàn diện.</div>
          </div>
        </div>
      </footer>
    `;
  }

  root.PBPlantRenderActionsFooter = {
    renderQuickActionsSectionHtml: renderQuickActionsSectionHtml,
    renderFooterHtml: renderFooterHtml
  };
})(typeof window !== 'undefined' ? window : globalThis);
