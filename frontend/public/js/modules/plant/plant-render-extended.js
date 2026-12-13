(function (root) {
  function renderMapCardHtml(plant) {
    const esc = root.PBPlantFormatters.esc;
    return `
      <div class="glass-panel glass-card">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px; flex-wrap: wrap; gap: 8px;">
          <h2 class="sec-title" style="margin: 0; font-size: 16px;">
            <i data-lucide="map" class="lucide-sm" style="color: var(--green-bright)"></i>
            <span>Vị Trí GPS Của Cây Trên Bản Đồ &amp; Ranh Giới Lô Canh Tác</span>
          </h2>
          <div style="display: flex; align-items: center; gap: 4px; background: #f1f5f9; padding: 3px; border-radius: 8px; border: 1px solid #e2e8f0;">
            <button type="button" id="btn-plant-sat-google" class="btn btn-xs active" onclick="switchPlantSatelliteSource('google')" style="padding: 4px 10px; font-size: 11px; font-weight: 700; border-radius: 6px; border: none; background: #059669; color: #ffffff; cursor: pointer; display: flex; align-items: center; gap: 4px; transition: all 0.15s ease;"><i data-lucide="globe" class="lucide-xs"></i> Google Satellite</button>
            <button type="button" id="btn-plant-sat-mapbox" class="btn btn-xs" onclick="switchPlantSatelliteSource('mapbox')" style="padding: 4px 10px; font-size: 11px; font-weight: 700; border-radius: 6px; border: none; background: transparent; color: #475569; cursor: pointer; display: flex; align-items: center; gap: 4px; transition: all 0.15s ease;"><i data-lucide="layers" class="lucide-xs"></i> Mapbox</button>
          </div>
        </div>
        <div class="plant-map-container" style="position:relative; width:100%; height:340px; border-radius:12px; overflow:hidden; border:1px solid #cbd5e1;">
          <div id="plant-location-map" style="width:100%;height:100%;"></div>
          ${plant.farm_name ? `<div class="map-farm-badge" style="position:absolute; bottom:12px; left:12px; z-index:5; background:rgba(15,23,42,0.85); backdrop-filter:blur(8px); padding:6px 12px; border-radius:8px; font-size:11.5px; color:#fff; border:1px solid rgba(255,255,255,0.15);"><i data-lucide="sprout" class="lucide-xs" style="color:#34d399"></i> Trang trại: ${esc(plant.farm_name)}</div>` : ''}
          ${(!plant.latitude || !plant.longitude) ? `<div class="map-no-gps-badge" style="position:absolute; top:12px; left:12px; z-index:5; background:rgba(15,23,42,0.88); backdrop-filter:blur(8px); padding:6px 12px; border-radius:8px; font-size:11.5px; color:#fde047; border:1px solid rgba(253,224,71,0.3);"><i data-lucide="info" class="lucide-xs"></i> Vị trí trang trại · Cây chưa có định vị GPS</div>` : ''}
        </div>
      </div>
    `;
  }

  function renderMediaGalleryCardHtml(ctx) {
    const { allMediaList, growthPhotos, diseasePhotos, fieldVideos } = ctx;
    const cardsHtml = root.renderMediaItemsHtml ? root.renderMediaItemsHtml(allMediaList) : '';
    return `
      <div class="glass-panel glass-card">
        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; margin-bottom: 16px;">
          <h2 class="sec-title" style="margin: 0; font-size: 16px;"><i data-lucide="camera" class="lucide-sm" style="color: var(--green-bright)"></i><span>Minh Chứng Hình Ảnh Thực Địa (Ảnh Sinh Trưởng, Bệnh Cây &amp; Video)</span></h2>
          <span class="badge badge-info" style="font-size: 11.5px;"><i data-lucide="images" class="lucide-xs"></i> Tổng ${allMediaList.length} tư liệu thực địa</span>
        </div>
        <div class="extended-media-filter-tabs">
          <button class="media-filter-tab active" onclick="filterPublicMedia('all', this)"><i data-lucide="layout-grid" class="lucide-xs"></i> Tất cả (${allMediaList.length})</button>
          <button class="media-filter-tab" onclick="filterPublicMedia('growth', this)"><i data-lucide="sprout" class="lucide-xs"></i> Ảnh sinh trưởng (${growthPhotos.length})</button>
          <button class="media-filter-tab" onclick="filterPublicMedia('disease', this)"><i data-lucide="shield-alert" class="lucide-xs"></i> Ảnh bệnh cây (${diseasePhotos.length})</button>
          <button class="media-filter-tab" onclick="filterPublicMedia('video', this)"><i data-lucide="video" class="lucide-xs"></i> Video thực địa (${fieldVideos.length})</button>
        </div>
        <div class="media-card-grid" id="public-media-cards-container">${cardsHtml}</div>
      </div>
    `;
  }

  function renderExtendedSectionHtml(plant, ctx) {
    const formatVnd = root.PBPlantFormatters.formatVnd;
    const { hasMap, hasRealCoords, plantLat, plantLng, allMediaList } = ctx;
    const ledgerHtml = root.PBPlantRenderLedger.renderLedgerCardHtml(plant);

    return `
      <section class="profile-section-block" id="section-plant-extended">
        <div class="section-block-header">
          <h2 class="section-block-title"><i data-lucide="layers"></i><span>II. Thông Tin Mở Rộng</span></h2>
          <div style="display:flex; align-items:center; gap:8px;">
            <span class="section-block-badge"><i data-lucide="database"></i> GPS · Chi phí ERP · Minh chứng thực địa</span>
            <button type="button" class="erp-section-toggle-btn" onclick="toggleExtendedSection()" id="btn-toggle-extended" title="Bấm để ẩn / hiện thông tin mở rộng">
              <i data-lucide="chevron-down" id="icon-toggle-extended" class="lucide-xs"></i><span id="text-toggle-extended">Xem chi tiết</span>
            </button>
          </div>
        </div>

        <div class="glass-panel glass-card erp-collapse-preview-card" id="extended-preview-box">
          <div class="erp-collapse-summary-grid">
            <div class="erp-collapse-summary-tile" onclick="toggleExtendedSection(true)">
              <div class="tile-icon map"><i data-lucide="map-pin" class="lucide-sm"></i></div>
              <div class="tile-info"><div class="tile-label">Vị Trí Bản Đồ GIS</div><div class="tile-val">${hasRealCoords ? `Tọa độ RTK: ${plantLat.toFixed(5)}, ${plantLng.toFixed(5)}` : (plant.farm_name || 'Đã định vị vùng trang trại')}</div></div>
            </div>
            <div class="erp-collapse-summary-tile" onclick="toggleExtendedSection(true)">
              <div class="tile-icon cost"><i data-lucide="receipt" class="lucide-sm"></i></div>
              <div class="tile-info"><div class="tile-label">Hạch Toán Đầu Tư Cây</div><div class="tile-val" style="color:#059669; font-weight:800; font-family:var(--font-mono);">${formatVnd(plant.total_cost || 0)} <span style="font-size:11px; font-weight:500; color:#64748b;">(${(plant.supply_usages || []).length} lần ghi nhận)</span></div></div>
            </div>
            <div class="erp-collapse-summary-tile" onclick="toggleExtendedSection(true)">
              <div class="tile-icon media"><i data-lucide="camera" class="lucide-sm"></i></div>
              <div class="tile-info"><div class="tile-label">Minh Chứng Thực Địa</div><div class="tile-val">${allMediaList.length} hình ảnh &amp; video giám sát</div></div>
            </div>
          </div>
          <div style="text-align:center; margin-top:16px;">
            <button type="button" class="erp-expand-main-btn" onclick="toggleExtendedSection(true)">
              <i data-lucide="layers" class="lucide-sm"></i>
              <span>Bấm để xem chi tiết thông tin mở rộng (Bản đồ vệ tinh, Chi phí vật tư &amp; Thư viện thực địa)</span>
              <i data-lucide="chevron-down" class="lucide-xs"></i>
            </button>
          </div>
        </div>

        <div id="extended-detail-content" class="erp-detail-collapsible" style="display:none;">
          <div class="extended-info-grid">
            ${hasMap ? renderMapCardHtml(plant) : ''}
            ${ledgerHtml}
            ${renderMediaGalleryCardHtml(ctx)}
          </div>
          <div style="text-align:center; margin-top:18px;">
            <button type="button" class="erp-collapse-bottom-btn" onclick="toggleExtendedSection(false)">
              <i data-lucide="chevron-up" class="lucide-xs"></i> Thu gọn thông tin mở rộng
            </button>
          </div>
        </div>
      </section>
    `;
  }

  root.PBPlantRenderExtended = {
    renderExtendedSectionHtml: renderExtendedSectionHtml
  };
})(typeof window !== 'undefined' ? window : globalThis);
