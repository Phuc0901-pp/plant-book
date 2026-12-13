(function (root) {
  function getCategoryIconHtml(category) {
    let bg = '#f1f5f9', color = '#64748b', icon = 'boxes';
    if (category === 'Bón phân') { bg = '#ecfdf5'; color = '#059669'; icon = 'leaf'; }
    else if (category === 'Phun thuốc') { bg = '#fef2f2'; color = '#dc2626'; icon = 'flask-conical'; }
    else if (category === 'Tiền nước') { bg = '#e0f2fe'; color = '#0284c7'; icon = 'droplet'; }
    else if (category === 'Nhân công') { bg = '#fef3c7'; color = '#d97706'; icon = 'user-check'; }
    return `<div style="width: 44px; height: 44px; border-radius: 8px; background: ${bg}; color: ${color}; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; border: 1px solid rgba(0,0,0,0.06);"><i data-lucide="${icon}" class="lucide-sm"></i></div>`;
  }

  function getSupplyThumbnailHtml(s) {
    const esc = root.PBPlantFormatters.esc;
    if (s && s.image_url && s.image_url.trim()) {
      const safeUrl = esc(s.image_url.trim());
      return `<img src="${safeUrl}" alt="${esc(s.name)}" style="width: 44px; height: 44px; border-radius: 8px; object-fit: cover; border: 1px solid #e2e8f0; cursor: pointer; flex-shrink: 0;" onerror="this.style.display='none'; if (this.nextElementSibling) this.nextElementSibling.style.display='inline-flex';" onclick="openLightbox('${safeUrl}', 'image')"><div style="display:none;">${getCategoryIconHtml(s.category)}</div>`;
    }
    return getCategoryIconHtml(s?.category);
  }

  function buildSupplyRowHtml(s) {
    const { esc, formatVnd } = root.PBPlantFormatters;
    const stock = parseFloat(s.stock_quantity) || 0;
    const unitPrice = parseFloat(s.unit_price) || 0;
    const isPermanent = s.category === 'Tiền nước' || s.category === 'Nhân công';
    const isLow = !isPermanent && stock <= 5 && stock > 0;
    const isOut = !isPermanent && stock <= 0;

    let stockBadge = `<span style="background:#ecfdf5; color:#047857; border:1px solid #a7f3d0; font-size:11px; font-weight:700; padding:3px 8px; border-radius:100px; display:inline-block;">Còn: <strong>${stock} ${esc(s.unit)}</strong></span>`;
    if (isPermanent) {
      stockBadge = `<span style="background:#eff6ff; color:#1d4ed8; border:1px solid #bfdbfe; font-size:11px; font-weight:700; padding:3px 8px; border-radius:100px; display:inline-block;">Cung ứng liên tục (Vô hạn)</span>`;
    } else if (isOut) {
      stockBadge = `<span style="background:#fef2f2; color:#dc2626; border:1px solid #fca5a5; font-size:11px; font-weight:800; padding:3px 8px; border-radius:100px; display:inline-block;">⚠️ HẾT HÀNG (0 ${esc(s.unit)})</span>`;
    } else if (isLow) {
      stockBadge = `<span style="background:#fffbeb; color:#b45309; border:1px solid #fde68a; font-size:11px; font-weight:700; padding:3px 8px; border-radius:100px; display:inline-block;">Sắp hết: ${stock} ${esc(s.unit)}</span>`;
    }

    let catBg = '#f1f5f9', catColor = '#334155';
    if (s.category === 'Bón phân') { catBg = '#ecfdf5'; catColor = '#166534'; }
    else if (s.category === 'Phun thuốc') { catBg = '#fef2f2'; catColor = '#991b1b'; }
    else if (s.category === 'Tiền nước') { catBg = '#f0f9ff'; catColor = '#0369a1'; }
    else if (s.category === 'Nhân công') { catBg = '#fef3c7'; catColor = '#92400e'; }

    const totalStockVal = (!isPermanent && stock > 0 && unitPrice > 0) ? formatVnd(stock * unitPrice) : '—';
    return `
      <tr style="border-bottom: 1px solid #f1f5f9; transition: background 0.15s ease;" onmouseover="this.style.background='#f8fafc'" onmouseout="this.style.background='#ffffff'">
        <td style="padding: 10px 12px; text-align: center; vertical-align: middle;">${getSupplyThumbnailHtml(s)}</td>
        <td style="padding: 10px 12px; vertical-align: middle;">
          <div style="font-weight: 800; font-size: 13px; color: #0f172a; line-height: 1.35;">${esc(s.name)}</div>
          ${s.active_ingredient ? `<div style="font-size: 11px; color: #059669; font-weight: 600; margin-top: 2px;"><i data-lucide="leaf" class="lucide-xs" style="vertical-align: -1px;"></i> Hoạt chất: ${esc(s.active_ingredient)}</div>` : ''}
          ${s.package_size ? `<div style="font-size: 11px; color: #64748b; margin-top: 1px;">Quy cách: ${esc(s.package_size)}</div>` : ''}
          ${s.phi_days && Number(s.phi_days) > 0 ? `<div style="font-size: 10.5px; color: #d97706; font-weight: 700; margin-top: 1px;">⏱️ Cách ly PHI: ${s.phi_days} ngày</div>` : ''}
        </td>
        <td style="padding: 10px 12px; vertical-align: middle; white-space: nowrap;">
          <span style="background: ${catBg}; color: ${catColor}; font-size: 11px; font-weight: 700; padding: 3px 8px; border-radius: 6px; display: inline-block;">${esc(s.category)}</span>
        </td>
        <td style="padding: 10px 12px; vertical-align: middle; white-space: nowrap;">${stockBadge}</td>
        <td style="padding: 10px 12px; vertical-align: middle; text-align: right; white-space: nowrap; font-weight: 700; color: #047857; font-family:var(--font-mono);">${formatVnd(s.unit_price)} <span style="font-size: 11px; color: #64748b; font-weight: 500;">/ ${esc(s.unit)}</span></td>
        <td style="padding: 10px 12px; vertical-align: middle; text-align: right; white-space: nowrap; font-weight: 800; color: #0f172a; font-family:var(--font-mono);">${totalStockVal}</td>
      </tr>
    `;
  }

  function buildPaginationHtml(totalItems, pageSize, page, totalPages, startIdx, onPageChangeFnName) {
    if (totalItems <= pageSize) {
      return `
        <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 10px; font-size: 12px; color: #64748b; padding: 8px 12px; background: #f8fafc; border-radius: 8px; border: 1px solid #e2e8f0;">
          <span>Tổng số: <strong>${totalItems}</strong> mặt hàng vật tư trong kho</span>
          <span style="font-weight: 700; color: #059669;">Trang 1 / 1 (10 bản ghi / trang)</span>
        </div>
      `;
    }
    let pageButtonsHtml = '';
    for (let p = 1; p <= totalPages; p++) {
      if (p === 1 || p === totalPages || (p >= page - 1 && p <= page + 1)) {
        const isActive = p === page;
        pageButtonsHtml += `<button type="button" class="btn btn-xs ${isActive ? 'btn-primary' : 'btn-secondary'}" onclick="${onPageChangeFnName}(${p})" style="padding: 4px 10px; font-size: 11.5px; font-weight: 700; border-radius: 6px; border: 1px solid ${isActive ? '#059669' : '#cbd5e1'}; background: ${isActive ? '#059669' : '#ffffff'}; color: ${isActive ? '#ffffff' : '#334155'}; cursor: ${isActive ? 'default' : 'pointer'}; min-width: 30px; height: 28px;">${p}</button>`;
      } else if (p === page - 2 || p === page + 2) {
        pageButtonsHtml += `<span style="padding: 2px 4px; color: #94a3b8; font-size: 12px; font-weight: 700;">…</span>`;
      }
    }
    return `
      <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; margin-top: 12px; padding: 10px 14px; background: #f8fafc; border-radius: 10px; border: 1px solid #e2e8f0;">
        <div style="font-size: 12px; color: #64748b; font-weight: 600;">Hiển thị <strong>${startIdx + 1} - ${Math.min(startIdx + pageSize, totalItems)}</strong> trên <strong>${totalItems}</strong> vật tư (10 bản ghi / trang)</div>
        <div style="display: flex; align-items: center; gap: 5px;">
          <button type="button" class="btn btn-secondary btn-xs" ${page <= 1 ? 'disabled style="opacity:0.4; cursor:not-allowed;"' : `onclick="${onPageChangeFnName}(${page - 1})"`} style="padding: 4px 10px; font-size: 11.5px; font-weight: 700; cursor: pointer; border-radius: 6px; height: 28px; display: flex; align-items: center; gap: 4px;"><i data-lucide="chevron-left" class="lucide-xs"></i> Trước</button>
          ${pageButtonsHtml}
          <button type="button" class="btn btn-secondary btn-xs" ${page >= totalPages ? 'disabled style="opacity:0.4; cursor:not-allowed;"' : `onclick="${onPageChangeFnName}(${page + 1})"`} style="padding: 4px 10px; font-size: 11.5px; font-weight: 700; cursor: pointer; border-radius: 6px; height: 28px; display: flex; align-items: center; gap: 4px;">Tiếp <i data-lucide="chevron-right" class="lucide-xs"></i></button>
        </div>
      </div>
    `;
  }

  function renderSuppliesTableHtml(supplies = [], currentPage = 1, pageSize = 10, onPageChangeFnName = 'changePlantSuppliesPage') {
    if (!supplies || supplies.length === 0) {
      return `
        <div style="background: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 12px; padding: 24px; text-align: center; color: #64748b; font-size: 13px;">
          <i data-lucide="boxes" class="lucide-sm" style="color: #94a3b8; font-size: 24px; margin-bottom: 6px;"></i>
          <div>Trang trại chưa khai báo danh mục vật tư trong kho.</div>
        </div>
      `;
    }
    const totalItems = supplies.length;
    const totalPages = Math.ceil(totalItems / pageSize) || 1;
    let page = parseInt(currentPage) || 1;
    if (page < 1) page = 1;
    if (page > totalPages) page = totalPages;
    const startIdx = (page - 1) * pageSize;
    const currentSlice = supplies.slice(startIdx, startIdx + pageSize);

    return `
      <div class="erp-mobile-scroll-hint"><i data-lucide="chevrons-left-right" class="lucide-xs"></i> <span>Kéo vuốt ngang để xem đủ 6 cột kho</span></div>
      <div class="erp-table-container">
        <table style="width: 100%; border-collapse: collapse; font-size: 12.5px; text-align: left; min-width: 580px;">
          <thead>
            <tr style="background: #f8fafc; border-bottom: 1.5px solid #e2e8f0; color: #475569; font-weight: 700; text-transform: uppercase; font-size: 11px; letter-spacing: 0.3px;">
              <th style="padding: 10px 12px; width: 64px; text-align: center;">Ảnh</th>
              <th style="padding: 10px 12px; min-width: 200px;">Tên vật tư / Sản phẩm</th>
              <th style="padding: 10px 12px; width: 110px;">Phân loại</th>
              <th style="padding: 10px 12px; width: 155px;">Mức tồn kho &amp; Trạng thái</th>
              <th style="padding: 10px 12px; text-align: right; width: 130px;">Đơn giá</th>
              <th style="padding: 10px 12px; text-align: right; width: 130px;">Tổng giá trị tồn</th>
            </tr>
          </thead>
          <tbody>${currentSlice.map(buildSupplyRowHtml).join('')}</tbody>
        </table>
      </div>
      ${buildPaginationHtml(totalItems, pageSize, page, totalPages, startIdx, onPageChangeFnName)}
    `;
  }

  function changePlantSuppliesPage(page) {
    root._plantSuppliesCurrentPage = page;
    const container = document.getElementById('plant-supplies-table-container');
    if (container) {
      container.innerHTML = renderSuppliesTableHtml(root._plantSuppliesData || [], page, 10, 'changePlantSuppliesPage');
      if (root.lucide) root.lucide.createIcons();
    }
  }

  function changeGatewaySuppliesPage(page) {
    root._gatewaySuppliesCurrentPage = page;
    const container = document.getElementById('gateway-supplies-container');
    if (container) {
      container.innerHTML = renderSuppliesTableHtml(root._gatewaySuppliesData || [], page, 10, 'changeGatewaySuppliesPage');
      if (root.lucide) root.lucide.createIcons();
    }
  }

  root.PBPlantSupplies = {
    getSupplyThumbnailHtml: getSupplyThumbnailHtml,
    renderSuppliesTableHtml: renderSuppliesTableHtml,
    changePlantSuppliesPage: changePlantSuppliesPage,
    changeGatewaySuppliesPage: changeGatewaySuppliesPage
  };
})(typeof window !== 'undefined' ? window : globalThis);
