(function (root) {
  function renderPassportCardHtml(plant, ctx) {
    const esc = root.PBPlantFormatters.esc;
    const { pucCode, vietgapNumber, traceCode, batchCode, seedOrigin, farmerOwnerName, farmerOwnerPhone, plotInfo, hasRealCoords, plantLat, plantLng, phiStatus, securityHash } = ctx;

    return `
      <div class="erp-passport-card">
        <div class="erp-passport-inner">
          <div class="passport-header-bar">
            <div class="passport-title-group">
              <div class="passport-emblem"><i data-lucide="shield-check" class="lucide-sm"></i></div>
              <div>
                <div class="passport-main-title">HỘ CHIẾU CÂY TRỒNG SỐ</div>
                <div class="passport-sub-title">DIGITAL PLANT PASSPORT · VIETGAP CERTIFIED</div>
              </div>
            </div>
            <div class="passport-status-pill"><span class="live-dot"></span> ĐÃ XÁC THỰC</div>
          </div>

          <div class="passport-certs-row">
            <div class="passport-cert-card puc" title="Mã Vùng Trồng (PUC) Cấp Bởi Cục Bảo Vệ Thực Vật">
              <div class="cert-card-icon"><i data-lucide="map-pinned" class="lucide-xs"></i></div>
              <div class="cert-card-body">
                <div class="cert-card-label">MÃ VÙNG TRỒNG (PUC)</div>
                <div class="cert-card-val">${esc(pucCode)}</div>
              </div>
            </div>
            <div class="passport-cert-card vietgap" title="Tiêu Chuẩn Canh Tác VietGAP Quốc Gia">
              <div class="cert-card-icon"><i data-lucide="award" class="lucide-xs"></i></div>
              <div class="cert-card-body">
                <div class="cert-card-label">CHỨNG NHẬN VIETGAP</div>
                <div class="cert-card-val">${esc(vietgapNumber)}</div>
              </div>
            </div>
          </div>

          <div class="passport-spec-table">
            <div class="passport-spec-row">
              <span class="spec-label"><i data-lucide="qr-code" class="lucide-xs"></i> Trace ID</span>
              <span class="spec-value mono">${traceCode}<button type="button" class="spec-copy-btn" onclick="copyPassportText('${traceCode}', this)" title="Sao chép"><i data-lucide="copy" class="lucide-xs"></i></button></span>
            </div>
            <div class="passport-spec-row">
              <span class="spec-label"><i data-lucide="boxes" class="lucide-xs"></i> Mã Lô VietGAP</span>
              <span class="spec-value mono highlight-blue">${esc(batchCode)}</span>
            </div>
            <div class="passport-spec-row">
              <span class="spec-label"><i data-lucide="sprout" class="lucide-xs"></i> Giống &amp; Cấp giống</span>
              <span class="spec-value">${esc(plant.plant_type)} (${esc(plant.plant_variety || 'Tiêu chuẩn')}) · <strong style="color:#047857;">${esc(seedOrigin)}</strong></span>
            </div>
            <div class="passport-spec-row">
              <span class="spec-label"><i data-lucide="user-check" class="lucide-xs"></i> Nông hộ &amp; Liên hệ</span>
              <span class="spec-value">${esc(farmerOwnerName)} &nbsp;•&nbsp; <a href="tel:${esc(farmerOwnerPhone)}" class="spec-phone-link">${esc(farmerOwnerPhone)}</a></span>
            </div>
            <div class="passport-spec-row">
              <span class="spec-label"><i data-lucide="map-pin" class="lucide-xs"></i> Phân lô &amp; GIS RTK</span>
              <span class="spec-value">${esc(plotInfo)} &nbsp;•&nbsp; <span class="mono">${hasRealCoords ? `${plantLat.toFixed(5)}, ${plantLng.toFixed(5)}` : 'Vùng trang trại'}</span></span>
            </div>
            <div class="passport-spec-row">
              <span class="spec-label"><i data-lucide="shield-alert" class="lucide-xs"></i> An toàn PHI</span>
              <span class="spec-value"><strong style="color:${phiStatus.isSafe ? '#059669' : '#d97706'}">${phiStatus.text}</strong> <span style="font-size:11px; font-weight:normal; color:#64748b;">(${phiStatus.subtext})</span></span>
            </div>
            <div class="passport-spec-row">
              <span class="spec-label"><i data-lucide="radio" class="lucide-xs"></i> Thẻ chip NFC</span>
              <span class="spec-value mono highlight-green"><i data-lucide="cpu" class="lucide-xs"></i> ${esc(plant.nfc_uid || 'NTAG213')}</span>
            </div>
          </div>

          <div class="passport-security-hash">
            <i data-lucide="lock" class="lucide-xs" style="color:#059669;"></i>
            <span class="hash-title">Mã băm bảo chứng SHA-256:</span>
            <span class="hash-code mono">${securityHash}</span>
          </div>
        </div>

        <div class="passport-bottom-actions">
          <div class="passport-seal-badge full">
            <i data-lucide="shield-check" class="lucide-xs" style="color:#059669;"></i>
            <span>Chuẩn Quốc Gia VietGAP &amp; Cấp Mã Vùng Trồng PUC Xuất Khẩu</span>
          </div>
        </div>
      </div>
    `;
  }

  function renderCoreSectionHtml(plant, ctx, isEditable) {
    const heroHtml = root.PBPlantRenderHero.renderHeroCardHtml(plant, ctx, isEditable);
    const passportHtml = renderPassportCardHtml(plant, ctx);
    return `
      <section class="profile-section-block" id="section-plant-core">
        <div class="section-block-header">
          <h2 class="section-block-title"><i data-lucide="sprout"></i><span>I. Thông Tin Chi Tiết Cây Trồng &amp; Hộ Chiếu Số</span></h2>
          <span class="section-block-badge"><i data-lucide="shield-check"></i> Hồ sơ gốc &amp; Hộ chiếu số</span>
        </div>
        <div class="core-profile-layout">${heroHtml}${passportHtml}</div>
      </section>
    `;
  }

  root.PBPlantRenderPassport = {
    renderPassportCardHtml: renderPassportCardHtml,
    renderCoreSectionHtml: renderCoreSectionHtml
  };
})(typeof window !== 'undefined' ? window : globalThis);
