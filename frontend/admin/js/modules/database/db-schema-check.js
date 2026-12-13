(function (root) {
  var FORBIDDEN_COLUMNS = ['id', 'password_hash', 'token_version', 'record_hash', 'prev_log_hash', 'is_locked', 'auth_config_enc'];

  function defaultEsc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function renderInfrastructureBanner(banner, infra, escFn) {
    if (!banner || !infra || !infra.deployment) return;
    var esc = escFn || defaultEsc;
    var d = infra.deployment;
    banner.style.display = 'block';
    banner.innerHTML = '<div style="background:linear-gradient(135deg, #0f172a 0%, #1e293b 100%); color:#ffffff; padding:18px 22px; border-radius:14px; border:1px solid #334155; box-shadow:0 4px 16px rgba(0,0,0,0.08);">' +
      '<div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-bottom:14px; border-bottom:1px solid #334155; padding-bottom:12px;">' +
      '<div style="display:flex; align-items:center; gap:10px;">' +
      '<span style="background:' + (d.is_nas ? '#059669' : '#0284c7') + '; color:#ffffff; padding:4px 10px; border-radius:6px; font-size:11px; font-weight:800; display:inline-flex; align-items:center; gap:5px;"><i data-lucide="' + (d.is_nas ? 'hard-drive' : 'cloud') + '" class="lucide-xs"></i> ' + esc(d.mode) + '</span>' +
      '<span style="font-size:12px; color:#94a3b8; font-weight:600;">Host: <strong style="color:#e2e8f0;">' + esc(d.host_masked) + '</strong></span></div>' +
      '<div style="display:flex; align-items:center; gap:8px;">' +
      '<span style="background:' + (d.ssl_enabled ? '#065f46' : '#7c2d12') + '; color:' + (d.ssl_enabled ? '#34d399' : '#fdba74') + '; padding:3px 8px; border-radius:6px; font-size:11px; font-weight:700; display:inline-flex; align-items:center; gap:4px;"><i data-lucide="' + (d.ssl_enabled ? 'shield-check' : 'shield-alert') + '" class="lucide-xs"></i> SSL: ' + (d.ssl_enabled ? 'Bật (Cloud)' : 'Tắt (NAS LAN)') + '</span>' +
      '<span class="tabular-nums" style="background:#1e3a8a; color:#93c5fd; padding:3px 8px; border-radius:6px; font-size:11px; font-weight:700; display:inline-flex; align-items:center; gap:4px;"><i data-lucide="database" class="lucide-xs"></i> Dung lượng: ' + esc(d.database_size) + '</span></div></div>' +
      '<div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(200px, 1fr)); gap:12px; font-size:12px;">' +
      '<div><span style="color:#94a3b8;">Hệ quản trị CSDL:</span><div style="color:#f8fafc; font-weight:700; margin-top:2px;">' + esc(d.pg_version) + '</div></div>' +
      '<div><span style="color:#94a3b8;">Bản đồ & GIS:</span><div style="color:#f8fafc; font-weight:700; margin-top:2px;">' + (d.postgis_enabled ? '✅ PostGIS ' + esc(d.postgis_version || 'Active') : '⚠️ Fallback Grid Cluster') + '</div></div>' +
      '<div><span style="color:#94a3b8;">Kho lưu ảnh cây trồng:</span><div style="color:#f8fafc; font-weight:700; margin-top:2px;">' + (d.storage_driver === 'local' ? '📁 Ổ cứng NAS (Local)' : '☁️ Cloud Storage') + '</div></div>' +
      '<div><span style="color:#94a3b8;">Gói Docker NAS v1.3.5:</span><div style="color:#10b981; font-weight:700; margin-top:2px;">✅ Sẵn sàng (docker-compose.nas.yml)</div></div></div></div>';
    if (root.lucide && typeof root.lucide.createIcons === 'function') root.lucide.createIcons();
  }

  function renderSchemaTablesGrid(grid, tables, onViewTable, escFn) {
    if (!grid) return;
    var esc = escFn || defaultEsc;
    if (!tables || tables.length === 0) {
      grid.innerHTML = '<div style="grid-column:1/-1; text-align:center; padding:40px; color:#64748b;">Không tìm thấy bảng CSDL nào.</div>';
      return;
    }
    grid.__pbOnViewTable = onViewTable;
    if (!grid.dataset || grid.dataset.dbSchemaGridBound !== '1') {
      if (grid.dataset) grid.dataset.dbSchemaGridBound = '1';
      grid.addEventListener('click', function (e) {
        var card = e.target && e.target.closest ? e.target.closest('[data-schema-table]') : null;
        if (card && typeof grid.__pbOnViewTable === 'function') grid.__pbOnViewTable(card.getAttribute('data-schema-table'));
      });
    }
    grid.innerHTML = tables.map(function (t) {
      var isSsot = t.table_name === 'farm_iot_modules';
      return '<div data-schema-table="' + esc(t.table_name) + '" style="background:#ffffff; border:1.5px solid ' + (isSsot ? '#6ee7b7' : '#e2e8f0') + '; border-radius:14px; padding:16px; cursor:pointer; transition:all 0.2s ease; box-shadow:0 4px 14px rgba(0,0,0,0.03);">' +
        '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">' +
        '<span style="font-size:15px; font-weight:800; color:#0f172a; display:flex; align-items:center; gap:8px;"><i data-lucide="table" class="lucide-sm" style="color:#059669;"></i> ' + esc(t.table_name) + '</span>' +
        '<span class="tabular-nums" style="background:#ecfdf5; color:#047857; border:1px solid #a7f3d0; font-size:11px; font-weight:800; padding:2px 8px; border-radius:12px;">' + Number(t.row_count || 0).toLocaleString('vi-VN') + ' dòng</span></div>' +
        '<div class="tabular-nums" style="font-size:12px; color:#64748b; margin-bottom:12px;">Số cột: <strong>' + Number(t.column_count || 0) + ' cột</strong> · ' + (isSsot ? 'IoT SSOT (Protected)' : 'Kiểu dữ liệu PostgreSQL') + '</div>' +
        '<div style="display:flex; justify-content:space-between; align-items:center; font-size:12px; font-weight:700; color:#059669; border-top:1px solid #f1f5f9; padding-top:10px;"><span><i data-lucide="eye" class="lucide-sm"></i> Xem & Thao tác Dữ liệu</span><i data-lucide="arrow-right" class="lucide-sm"></i></div></div>';
    }).join('');
    if (root.lucide && typeof root.lucide.createIcons === 'function') root.lucide.createIcons();
  }

  function hasForbiddenColumns(bodyData) {
    if (!bodyData || typeof bodyData !== 'object') return null;
    var keys = Object.keys(bodyData);
    for (var i = 0; i < keys.length; i++) {
      if (FORBIDDEN_COLUMNS.indexOf(keys[i]) >= 0) return keys[i];
    }
    return null;
  }

  root.PBAdminDbSchema = {
    FORBIDDEN_COLUMNS: FORBIDDEN_COLUMNS,
    hasForbiddenColumns: hasForbiddenColumns,
    renderInfrastructureBanner: renderInfrastructureBanner,
    renderSchemaTablesGrid: renderSchemaTablesGrid
  };
})(typeof window !== 'undefined' ? window : globalThis);
