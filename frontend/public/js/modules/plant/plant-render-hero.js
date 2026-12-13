(function (root) {
  function renderHeroCardHtml(plant, ctx, isEditable) {
    const { esc, formatVnd } = root.PBPlantFormatters;
    const getCropImageSrc = root.PBPlantCropImages.getCropImageSrc;
    const { phiStatus, healthClass, treeAgeFormatted, plantDateFormatted, hasRealCoords, plantLat, plantLng, certStandard, pucCode, batchCode } = ctx;

    return `
      <div class="glass-panel hero-card" style="margin-bottom:0;">
        <div class="cover-image-container">
          <div class="cover-erp-badges">
            <span class="cover-erp-pill puc"><i data-lucide="award" class="lucide-xs"></i> MÃ PUC: ${esc(pucCode)}</span>
            <span class="cover-erp-pill vietgap"><i data-lucide="shield-check" class="lucide-xs"></i> ${esc(certStandard)}</span>
          </div>
          <img src="${getCropImageSrc(plant)}" alt="${esc(plant.plant_type)}" class="${plant.cover_image ? 'cover-image-photo' : 'cover-image-fallback'}" onerror="tryNextCropExt(this, '${esc(plant.plant_type || '')}')">
          <div class="cover-overlay"></div>
        </div>

        <div class="hero-details">
          <div class="plant-title-row">
            <div>
              <h1 class="plant-name">${esc(plant.plant_type)} — Cây #${esc(plant.tree_code || plant.id)}</h1>
              <p class="plant-variety">
                Giống: <strong>${esc(plant.plant_variety || 'Tiêu chuẩn')}</strong> &nbsp;•&nbsp;
                Trang trại: <strong>${esc(plant.farm_name || 'Trang trại Tân Bảo')}</strong>
                ${plant.location ? ` &nbsp;•&nbsp; Vị trí: <strong>${esc(plant.location)}</strong>` : ''}
              </p>
            </div>
          </div>

          <div class="badges-row">
            <span class="badge ${phiStatus.badgeClass}">
              <i data-lucide="${phiStatus.isSafe ? 'check-circle-2' : 'alert-triangle'}" class="lucide-xs"></i>
              ${phiStatus.text}
            </span>
            ${isEditable
              ? `<span class="badge ${healthClass} badge-health-interactive" onclick="toggleHealthStatus()" style="cursor:pointer;" title="Bấm để chuyển trạng thái sức khỏe"><i data-lucide="activity" class="lucide-xs"></i> Tình trạng: ${esc(plant.health_status || 'Bình thường')}</span>`
              : `<span class="badge ${healthClass}" style="cursor:default;" title="Chế độ chỉ xem — Không thể can thiệp"><i data-lucide="activity" class="lucide-xs"></i> Tình trạng: ${esc(plant.health_status || 'Bình thường')}</span>`}
            ${plant.nfc_uid ? `<span class="badge badge-info" style="font-family:var(--font-mono); font-size:11px;"><i data-lucide="radio" class="lucide-xs"></i> NFC: ${esc(plant.nfc_uid)}</span>` : ''}
            ${isEditable && plant.nfc_uid ? `<span class="badge" onclick="writePlantUrlToNfcChip(currentPlantData)" style="background:#ecfdf5; border:1px solid #10b981; color:#047857; cursor:pointer; font-weight:700; display:inline-flex; align-items:center; gap:4px;" title="Chạm máy vào thẻ NFC để nạp link trực tiếp vào chip"><i data-lucide="smartphone-nfc" class="lucide-xs"></i> Nạp link thẻ NFC</span>` : ''}
            <span class="badge badge-info" style="font-size:11px;"><i data-lucide="calendar" class="lucide-xs"></i> ${treeAgeFormatted}</span>
          </div>

          <div class="erp-telemetry-grid">
            <div class="erp-kpi-tile">
              <div class="erp-kpi-header">
                <span class="erp-kpi-label"><i data-lucide="sprout" class="lucide-xs" style="color:#059669;"></i> Giống &amp; Độ Tuổi</span>
                <span style="font-size:9.5px; color:#059669; font-weight:700; background:#ecfdf5; padding:1px 5px; border-radius:4px;">Gốc</span>
              </div>
              <div class="erp-kpi-value">${esc(plant.plant_variety || plant.plant_type)}</div>
              <div class="erp-kpi-subtext"><i data-lucide="clock" class="lucide-xs"></i> ${plantDateFormatted} (${treeAgeFormatted})</div>
            </div>

            <div class="erp-kpi-tile">
              <div class="erp-kpi-header">
                <span class="erp-kpi-label"><i data-lucide="crosshair" class="lucide-xs" style="color:#0284c7;"></i> Tọa Độ Vệ Tinh RTK</span>
                <span style="font-size:9.5px; color:#0284c7; font-weight:700; background:#f0f9ff; padding:1px 5px; border-radius:4px;">${hasRealCoords ? 'Đã khóa GPS' : 'Vùng'}</span>
              </div>
              <div class="erp-kpi-value" style="font-family:var(--font-mono); font-size:12px; font-weight:700; color:#0f172a;">${hasRealCoords ? `${plantLat.toFixed(5)}, ${plantLng.toFixed(5)}` : 'Vùng canh tác trang trại'}</div>
              <div class="erp-kpi-subtext"><i data-lucide="map-pin" class="lucide-xs"></i> ${hasRealCoords ? 'Độ chính xác: ±1.2m' : 'Vị trí theo ranh giới'}</div>
            </div>

            <div class="erp-kpi-tile">
              <div class="erp-kpi-header">
                <span class="erp-kpi-label"><i data-lucide="award" class="lucide-xs" style="color:#d97706;"></i> Tiêu Chuẩn Canh Tác</span>
                <span style="font-size:9.5px; color:#d97706; font-weight:700; background:#fffbeb; padding:1px 5px; border-radius:4px;">PUC</span>
              </div>
              <div class="erp-kpi-value" style="font-size:12.5px;">${esc(certStandard)}</div>
              <div class="erp-kpi-subtext"><i data-lucide="shield-check" class="lucide-xs"></i> Mã PUC: <strong>${esc(pucCode)}</strong></div>
            </div>

            <div class="erp-kpi-tile">
              <div class="erp-kpi-header">
                <span class="erp-kpi-label"><i data-lucide="shield-alert" class="lucide-xs" style="color:#ea580c;"></i> An Toàn Cách Ly PHI</span>
                <span style="font-size:9.5px; color:${phiStatus.isSafe ? '#059669' : '#b45309'}; font-weight:700; background:${phiStatus.isSafe ? '#ecfdf5' : '#fffbeb'}; padding:1px 5px; border-radius:4px;">${phiStatus.isSafe ? 'Đạt' : 'Cách ly'}</span>
              </div>
              <div class="erp-kpi-value" style="font-size:13px; color:${phiStatus.isSafe ? '#047857' : '#b45309'};">${phiStatus.text}</div>
              <div class="erp-kpi-subtext"><i data-lucide="info" class="lucide-xs"></i> ${phiStatus.subtext}</div>
            </div>

            <div class="erp-kpi-tile">
              <div class="erp-kpi-header">
                <span class="erp-kpi-label"><i data-lucide="coins" class="lucide-xs" style="color:#059669;"></i> Tổng Đầu Tư Cây</span>
                <span style="font-size:9.5px; color:#059669; font-weight:700; background:#ecfdf5; padding:1px 5px; border-radius:4px;">Ledger</span>
              </div>
              <div class="erp-kpi-value" style="color:#059669; font-family:var(--font-mono); font-size:13px;">${formatVnd(plant.total_cost || 0)}</div>
              <div class="erp-kpi-subtext"><i data-lucide="receipt" class="lucide-xs"></i> ${(plant.supply_usages || []).length} đợt dùng &nbsp;•&nbsp; ${(plant.farm_supplies || []).length} loại kho</div>
            </div>

            <div class="erp-kpi-tile">
              <div class="erp-kpi-header">
                <span class="erp-kpi-label"><i data-lucide="boxes" class="lucide-xs" style="color:#0284c7;"></i> Mã Lô VietGAP</span>
                <span style="font-size:9.5px; color:#0284c7; font-weight:700; background:#f0f9ff; padding:1px 5px; border-radius:4px;">Batch</span>
              </div>
              <div class="erp-kpi-value" style="font-family:var(--font-mono); font-size:12px; font-weight:700; color:#0369a1; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${esc(batchCode)}</div>
              <div class="erp-kpi-subtext"><i data-lucide="scan" class="lucide-xs"></i> Truy xuất nguồn gốc</div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  root.PBPlantRenderHero = {
    renderHeroCardHtml: renderHeroCardHtml
  };
})(typeof window !== 'undefined' ? window : globalThis);
