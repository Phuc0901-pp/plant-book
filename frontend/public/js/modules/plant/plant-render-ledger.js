(function (root) {
  function renderUsageRowsHtml(plant) {
    const { esc, fmtDate, formatVnd } = root.PBPlantFormatters;
    return (plant.supply_usages || []).map(u => {
      const dateStr = fmtDate(u.usage_date || u.used_date || u.log_date || u.created_at);
      const isWater = (u.supply_category === 'Tiền nước') || (u.supply_name && u.supply_name.toLowerCase().includes('nước'));
      const opName = u.operator_name || (plant.farm_name ? `Kỹ thuật viên (${plant.farm_name})` : 'Chủ trang trại');
      const equip = u.equipment_used || (isWater ? 'Hệ thống tưới tự động bù áp' : '');
      return `
        <tr style="border-bottom: 1px solid #f1f5f9; transition: background 0.15s ease;" onmouseover="this.style.background='#f8fafc'" onmouseout="this.style.background='#ffffff'">
          <td style="padding: 9px 12px; white-space: nowrap; font-weight: 600; color: #334155;">${dateStr}</td>
          <td style="padding: 9px 12px; white-space: nowrap;"><span class="badge" style="background: #f1f5f9; color: #334155; font-size: 10.5px; font-weight: 700;">${esc(u.log_type || u.supply_category || (isWater ? 'Tưới nước' : 'Chăm sóc'))}</span></td>
          <td style="padding: 9px 12px; font-weight: 700; color: #0f172a;">
            ${esc(u.supply_name || 'Vật tư')}
            ${u.active_ingredient ? `<div style="font-size: 10.5px; font-weight: 500; color: #059669;"><i data-lucide="leaf" class="lucide-xs" style="vertical-align:-1px;"></i> Hoạt chất: ${esc(u.active_ingredient)}</div>` : ''}
          </td>
          <td style="padding: 9px 12px; text-align: right; font-weight: 700; color: #0f172a; white-space: nowrap;">${u.quantity} ${esc(u.supply_unit || '')}</td>
          <td style="padding: 9px 12px; text-align: right; color: #64748b; white-space: nowrap; font-family:var(--font-mono);">${formatVnd(u.unit_price)}</td>
          <td style="padding: 9px 12px; text-align: right; font-weight: 800; color: #166534; white-space: nowrap; font-family:var(--font-mono);">${formatVnd(u.total_cost)}</td>
          <td style="padding: 9px 12px; color: #475569; font-size: 11.5px;">
            <span style="font-weight: 700; color: #1e293b;">${esc(opName)}</span>
            ${equip ? `<div style="color: #64748b; font-size: 10.5px; margin-top: 2px; display: flex; align-items: center; gap: 4px;"><i data-lucide="wrench" class="lucide-xs" style="vertical-align:-1px;"></i> <span>${esc(equip)}</span></div>` : ''}
          </td>
        </tr>
      `;
    }).join('');
  }

  function renderLedgerCardHtml(plant) {
    const formatVnd = root.PBPlantFormatters.formatVnd;
    const renderSuppliesTableHtml = root.PBPlantSupplies.renderSuppliesTableHtml;
    const usages = plant.supply_usages || [];
    const supplies = plant.farm_supplies || [];

    return `
      <div class="glass-panel glass-card">
        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; margin-bottom: 16px;">
          <h2 class="sec-title" style="margin: 0; display: flex; align-items: center; gap: 8px; font-size: 16px;">
            <i data-lucide="receipt" class="lucide-sm" style="color: var(--green-bright)"></i>
            <span>Chi Phí Đầu Tư (Vật Tư &amp; Hạch Toán Chi Phí Canh Tác)</span>
          </h2>
          <span class="badge" style="background: #ecfdf5; color: #047857; font-weight: 800; font-size: 12.5px; border: 1.5px solid #86efac; padding: 4px 12px; border-radius: 8px; font-family:var(--font-mono);">
            <i data-lucide="coins" class="lucide-xs" style="vertical-align: -1px;"></i> Tổng đầu tư: ${formatVnd(plant.total_cost || 0)}
          </span>
        </div>

        <div class="erp-ledger-kpi-grid">
          <div class="erp-ledger-kpi-card" style="background: #f0fdf4; border: 1px solid #bbf7d0;">
            <div class="kpi-label-block"><div style="font-size: 11px; font-weight: 700; color: #166534; text-transform: uppercase;">Chi Phí Đã Hạch Toán</div><div style="font-size: 10.5px; color: #15803d; margin-top: 2px;">Nước tưới, phân &amp; thuốc BVTV</div></div>
            <div class="kpi-val-block"><div class="kpi-main-val" style="font-size: 17px; font-weight: 800; color: #059669; margin-top: 3px; font-family:var(--font-mono);">${formatVnd(plant.total_cost || 0)}</div></div>
          </div>
          <div class="erp-ledger-kpi-card" style="background: #f8fafc; border: 1px solid #e2e8f0;">
            <div class="kpi-label-block"><div style="font-size: 11px; font-weight: 700; color: #475569; text-transform: uppercase;">Đợt Tiêu Hao Vật Tư</div><div style="font-size: 10.5px; color: #64748b; margin-top: 2px;">Ghi nhận thực tế trên cây</div></div>
            <div class="kpi-val-block"><div class="kpi-main-val" style="font-size: 17px; font-weight: 800; color: #0f172a; margin-top: 3px;">${usages.length} lần</div></div>
          </div>
          <div class="erp-ledger-kpi-card" style="background: #eff6ff; border: 1px solid #bfdbfe;">
            <div class="kpi-label-block"><div style="font-size: 11px; font-weight: 700; color: #1e40af; text-transform: uppercase;">Kho Vật Tư Trang Trại</div><div style="font-size: 10.5px; color: #3b82f6; margin-top: 2px;">Đã phân bổ cho trang trại</div></div>
            <div class="kpi-val-block"><div class="kpi-main-val" style="font-size: 17px; font-weight: 800; color: #2563eb; margin-top: 3px;">${supplies.length} loại</div></div>
          </div>
        </div>

        <div style="margin-bottom: 24px;">
          <h3 style="font-size: 13.5px; font-weight: 800; color: #0f172a; margin-bottom: 10px; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px;">
            <span style="display: flex; align-items: center; gap: 6px;"><i data-lucide="clipboard-list" class="lucide-xs" style="color: #059669;"></i><span>1. Lịch Sử Tiêu Hao Vật Tư Trực Tiếp Trên Cây</span></span>
            <span style="font-size: 11px; color: #64748b; font-weight: 600;">Hạch toán theo định mức và đơn giá kho</span>
          </h3>
          ${usages.length === 0 ? `
            <div style="background: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 10px; padding: 18px; text-align: center; color: #64748b; font-size: 12.5px;">
              <i data-lucide="info" class="lucide-sm" style="color: #94a3b8; margin-bottom: 4px;"></i>
              <div>Chưa có dữ liệu tiêu hao vật tư cho cây này. Các lần bón phân, phun thuốc, tưới nước được ghi nhận sẽ tự động hạch toán tại đây.</div>
            </div>
          ` : `
            <div class="erp-mobile-scroll-hint"><i data-lucide="chevrons-left-right" class="lucide-xs"></i> <span>Kéo vuốt ngang để xem đủ 7 cột hạch toán</span></div>
            <div class="erp-table-container">
              <table style="width: 100%; border-collapse: collapse; font-size: 12px; text-align: left; min-width: 580px;">
                <thead>
                  <tr style="background: #f8fafc; border-bottom: 1.5px solid #e2e8f0; color: #475569; font-weight: 700; text-transform: uppercase; font-size: 11px; letter-spacing: 0.2px;">
                    <th style="padding: 10px 12px;">Ngày dùng</th><th style="padding: 10px 12px;">Hoạt động</th><th style="padding: 10px 12px;">Tên vật tư / Hoạt chất</th>
                    <th style="padding: 10px 12px; text-align: right;">Số lượng</th><th style="padding: 10px 12px; text-align: right;">Đơn giá</th>
                    <th style="padding: 10px 12px; text-align: right;">Thành tiền</th><th style="padding: 10px 12px;">Người làm &amp; Thiết bị</th>
                  </tr>
                </thead>
                <tbody>${renderUsageRowsHtml(plant)}</tbody>
              </table>
            </div>
          `}
        </div>

        <div>
          <h3 style="font-size: 13.5px; font-weight: 800; color: #0f172a; margin-bottom: 10px; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px;">
            <span style="display: flex; align-items: center; gap: 6px;"><i data-lucide="boxes" class="lucide-xs" style="color: #059669;"></i><span>2. Danh Mục Vật Tư Tồn Kho Trang Trại (ERP Inventory)</span></span>
            <span style="font-size: 11.5px; color: #64748b; font-weight: 600;">Tổng ${supplies.length} loại vật tư khai báo</span>
          </h3>
          <div id="plant-supplies-table-container">${renderSuppliesTableHtml(supplies, 1, 10, 'changePlantSuppliesPage')}</div>
        </div>
      </div>
    `;
  }

  root.PBPlantRenderLedger = {
    renderLedgerCardHtml: renderLedgerCardHtml
  };
})(typeof window !== 'undefined' ? window : globalThis);
