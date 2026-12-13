(function (root) {
  function renderTimelineSectionHtml(plant, logs) {
    const { esc, fmtDate } = root.PBPlantFormatters;
    const logDates = root._publicLogDates || [];
    const latestActivity = logs.length > 0
      ? `${fmtDate(logs[0].log_date || logs[0].created_at)} — ${esc(logs[0].log_type || 'Chăm sóc')}`
      : 'Chưa có ghi chép';

    return `
      <section class="profile-section-block" id="section-plant-timeline">
        <div class="section-block-header">
          <h2 class="section-block-title"><i data-lucide="history"></i><span>III. Nhật Ký Canh Tác</span></h2>
          <div style="display:flex; align-items:center; gap:8px;">
            <span class="section-block-badge"><i data-lucide="clock"></i> Chuẩn VietGAP · Tổng ${logDates.length} ngày canh tác</span>
            <button type="button" class="erp-section-toggle-btn" onclick="toggleTimelineSection()" id="btn-toggle-timeline" title="Bấm để ẩn / hiện nhật ký canh tác">
              <i data-lucide="chevron-down" id="icon-toggle-timeline" class="lucide-xs"></i><span id="text-toggle-timeline">Xem chi tiết</span>
            </button>
          </div>
        </div>

        <div class="glass-panel glass-card erp-collapse-preview-card" id="timeline-preview-box">
          <div class="erp-collapse-summary-grid" style="grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));">
            <div class="erp-collapse-summary-tile" onclick="toggleTimelineSection(true)">
              <div class="tile-icon history"><i data-lucide="calendar-check" class="lucide-sm"></i></div>
              <div class="tile-info"><div class="tile-label">Tổng Nhật Ký Canh Tác</div><div class="tile-val">${logs.length} sự kiện (${logDates.length} ngày canh tác VietGAP)</div></div>
            </div>
            <div class="erp-collapse-summary-tile" onclick="toggleTimelineSection(true)">
              <div class="tile-icon clock"><i data-lucide="clock" class="lucide-sm"></i></div>
              <div class="tile-info"><div class="tile-label">Hoạt Động Gần Nhất</div><div class="tile-val">${latestActivity}</div></div>
            </div>
          </div>
          <div style="text-align:center; margin-top:16px;">
            <button type="button" class="erp-expand-main-btn" onclick="toggleTimelineSection(true)">
              <i data-lucide="history" class="lucide-sm"></i>
              <span>Bấm để xem chi tiết nhật ký canh tác (Dòng thời gian VietGAP đầy đủ)</span>
              <i data-lucide="chevron-down" class="lucide-xs"></i>
            </button>
          </div>
        </div>

        <div id="timeline-detail-content" class="erp-detail-collapsible" style="display:none;">
          <div class="glass-panel glass-card">
            <div id="public-timeline-filter-bar" class="public-timeline-filter-bar">
              <div class="pub-filter-chips-row" id="pub-log-filter-chips">
                <button type="button" class="pub-filter-chip active" data-log-type="all" onclick="selectPublicTimelineCategoryChip('all')">Tất cả</button>
                <button type="button" class="pub-filter-chip" data-log-type="Tưới nước" onclick="selectPublicTimelineCategoryChip('Tưới nước')">Tưới nước</button>
                <button type="button" class="pub-filter-chip" data-log-type="Bón phân" onclick="selectPublicTimelineCategoryChip('Bón phân')">Bón phân</button>
                <button type="button" class="pub-filter-chip" data-log-type="Phun thuốc" onclick="selectPublicTimelineCategoryChip('Phun thuốc')">Phun thuốc</button>
                <button type="button" class="pub-filter-chip" data-log-type="Nhân công" onclick="selectPublicTimelineCategoryChip('Nhân công')">Nhân công</button>
                <button type="button" class="pub-filter-chip" data-log-type="Kiểm toán quả" onclick="selectPublicTimelineCategoryChip('Kiểm toán quả')">Kiểm toán quả</button>
                <button type="button" class="pub-filter-chip" data-log-type="Bệnh cây" onclick="selectPublicTimelineCategoryChip('Bệnh cây')">Bệnh cây</button>
                <button type="button" class="pub-filter-chip" data-log-type="Thu hoạch" onclick="selectPublicTimelineCategoryChip('Thu hoạch')">Thu hoạch</button>
              </div>
              <div class="pub-filter-controls-grid">
                <div class="pub-filter-field">
                  <label for="pub-log-filter-type">Hạng mục canh tác</label>
                  <select id="pub-log-filter-type" onchange="if(window.applyPublicTimelineFilters)window.applyPublicTimelineFilters()">
                    <option value="all">Tất cả hạng mục</option>
                    <option value="Tưới nước">Tưới nước</option>
                    <option value="Bón phân">Bón phân</option>
                    <option value="Phun thuốc">Phun thuốc</option>
                    <option value="Nhân công">Nhân công</option>
                    <option value="Kiểm toán quả">Kiểm toán quả</option>
                    <option value="Bệnh cây">Bệnh cây</option>
                    <option value="Thu hoạch">Thu hoạch</option>
                  </select>
                </div>
                <div class="pub-filter-field">
                  <label for="pub-log-filter-supply">Vật tư sử dụng</label>
                  <select id="pub-log-filter-supply" onchange="if(window.applyPublicTimelineFilters)window.applyPublicTimelineFilters()"><option value="all">Tất cả vật tư</option></select>
                </div>
                <div class="pub-filter-field"><label for="pub-log-filter-from">Từ ngày</label><input type="date" id="pub-log-filter-from" onchange="if(window.applyPublicTimelineFilters)window.applyPublicTimelineFilters()"></div>
                <div class="pub-filter-field"><label for="pub-log-filter-to">Đến ngày</label><input type="date" id="pub-log-filter-to" onchange="if(window.applyPublicTimelineFilters)window.applyPublicTimelineFilters()"></div>
                <div class="pub-filter-field"><label for="pub-log-filter-search">Tìm kiếm từ khóa</label><input type="text" id="pub-log-filter-search" placeholder="Vật tư, ghi chú, người nhập..." oninput="if(window.applyPublicTimelineFilters)window.applyPublicTimelineFilters()"></div>
                <div class="pub-filter-actions">
                  <button type="button" class="pub-filter-reset-btn" onclick="if(window.resetPublicTimelineFilters)window.resetPublicTimelineFilters()"><i data-lucide="rotate-ccw" class="lucide-xs"></i> <span>Đặt lại</span></button>
                </div>
              </div>
              <div id="pub-log-filter-status" class="pub-filter-status-bar"></div>
            </div>
            <div id="public-timeline-container"></div>
            <div id="public-timeline-pagination"></div>
          </div>
          <div style="text-align:center; margin-top:18px;">
            <button type="button" class="erp-collapse-bottom-btn" onclick="toggleTimelineSection(false)"><i data-lucide="chevron-up" class="lucide-xs"></i> Thu gọn nhật ký canh tác</button>
          </div>
        </div>
      </section>
    `;
  }

  root.PBPlantRenderTimeline = {
    renderTimelineSectionHtml: renderTimelineSectionHtml
  };
})(typeof window !== 'undefined' ? window : globalThis);
