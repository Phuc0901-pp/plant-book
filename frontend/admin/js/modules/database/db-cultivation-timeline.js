(function (root) {
  var CHIP_TYPES = ['all', 'Tưới nước', 'Bón phân', 'Phun thuốc', 'Nhân công', 'Kiểm toán quả', 'Bệnh cây', 'Thu hoạch'];
  var CHIP_STYLES = {
    all: { icon: 'list', inactBorder: '#cbd5e1', inactBg: '#f8fafc', inactColor: '#334155' },
    'Tưới nước': { icon: 'droplets', inactBorder: '#bfdbfe', inactBg: '#eff6ff', inactColor: '#1d4ed8' },
    'Bón phân': { icon: 'sprout', inactBorder: '#fde68a', inactBg: '#fef3c7', inactColor: '#92400e' },
    'Phun thuốc': { icon: 'spray-can', inactBorder: '#ddd6fe', inactBg: '#f3e8ff', inactColor: '#6b21a8' },
    'Nhân công': { icon: 'users', inactBorder: '#bae6fd', inactBg: '#f0f9ff', inactColor: '#0369a1' },
    'Kiểm toán quả': { icon: 'apple', inactBorder: '#99f6e4', inactBg: '#f0fdfa', inactColor: '#0f766e' },
    'Bệnh cây': { icon: 'bug', inactBorder: '#fca5a5', inactBg: '#fef2f2', inactColor: '#b91c1c' },
    'Thu hoạch': { icon: 'shopping-bag', inactBorder: '#fef08a', inactBg: '#fefce8', inactColor: '#a16207' }
  };
  var TYPE_CONFIGS = {
    'Tưới nước': { bg: '#eff6ff', color: '#1d4ed8', border: '#bfdbfe', icon: 'droplets', iconColor: '#3b82f6' },
    'Bón phân': { bg: '#fef3c7', color: '#78350f', border: '#fde68a', icon: 'sprout', iconColor: '#92400e' },
    'Phun thuốc': { bg: '#f3e8ff', color: '#6b21a8', border: '#ddd6fe', icon: 'spray-can', iconColor: '#8b5cf6' },
    'Nhân công': { bg: '#f0f9ff', color: '#0369a1', border: '#bae6fd', icon: 'users', iconColor: '#0284c7' },
    'Kiểm toán quả': { bg: '#f0fdfa', color: '#0f766e', border: '#99f6e4', icon: 'apple', iconColor: '#0d9488' },
    'Cắt lá': { bg: '#ecfdf5', color: '#047857', border: '#a7f3d0', icon: 'scissors', iconColor: '#10b981' },
    'Tỉa hoa': { bg: '#fff7ed', color: '#c2410c', border: '#ffedd5', icon: 'scissors', iconColor: '#ea580c' },
    'Bệnh cây': { bg: '#fef2f2', color: '#b91c1c', border: '#fca5a5', icon: 'bug', iconColor: '#ef4444' },
    'Thu hoạch': { bg: '#fefce8', color: '#a16207', border: '#fef08a', icon: 'shopping-bag', iconColor: '#f59e0b' }
  };

  function defaultEsc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function renderActivityFilterChips(container, logs, activeFilter, getCat, onSelect, escFn) {
    if (!container) return;
    var esc = escFn || defaultEsc;
    var counts = { all: logs.length };
    logs.forEach(function (l) {
      var c = getCat(l.log_type);
      counts[c] = (counts[c] || 0) + 1;
    });
    container.__pbChipSelect = onSelect;
    if (!container.dataset || container.dataset.dbChipsBound !== '1') {
      if (container.dataset) container.dataset.dbChipsBound = '1';
      container.addEventListener('click', function (e) {
        var btn = e.target && e.target.closest ? e.target.closest('[data-activity-chip]') : null;
        if (btn && typeof container.__pbChipSelect === 'function') container.__pbChipSelect(btn.getAttribute('data-activity-chip'));
      });
    }
    container.innerHTML = CHIP_TYPES.filter(function (t) { return t === 'all' || counts[t] > 0; }).map(function (t) {
      var act = activeFilter === t;
      var label = t === 'all' ? 'Tất cả hoạt động' : (t === 'Nhân công' ? 'Thuê nhân công' : t);
      var st = CHIP_STYLES[t] || { icon: 'tag', inactBorder: '#cbd5e1', inactBg: '#f8fafc', inactColor: '#475569' };
      return '<button type="button" data-activity-chip="' + esc(t) + '" style="padding:6px 14px; border-radius:20px; font-size:12px; font-weight:' + (act ? '800' : '700') + '; cursor:pointer; transition:all 0.18s cubic-bezier(0.16, 1, 0.3, 1); border:1.5px solid ' + (act ? '#059669' : st.inactBorder) + '; background:' + (act ? '#059669' : st.inactBg) + '; color:' + (act ? '#ffffff' : st.inactColor) + '; display:inline-flex; align-items:center; gap:6px;">' +
        '<i data-lucide="' + st.icon + '" class="lucide-xs"></i> <span>' + esc(label) + '</span>' +
        '<span class="tabular-nums" style="opacity:' + (act ? '0.9' : '0.8') + '; font-size:11px; font-weight:800; background:' + (act ? 'rgba(255,255,255,0.25)' : 'rgba(0,0,0,0.06)') + '; padding:1px 6px; border-radius:10px;">' + (counts[t] || 0) + '</span></button>';
    }).join('');
    if (root.lucide && typeof root.lucide.createIcons === 'function') root.lucide.createIcons();
  }

  function buildLogCardHtml(l, renderMediaFn, esc) {
    var cfg = TYPE_CONFIGS[l.log_type] || { bg: '#f8fafc', color: '#334155', border: '#e2e8f0', icon: 'clipboard-check', iconColor: '#059669' };
    var d = {};
    try { d = typeof l.details === 'string' ? JSON.parse(l.details) : (l.details || {}); } catch (_) { d = {}; }
    var timeStr = l.log_date ? new Date(l.log_date).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : '';
    var supplyName = d.supply_name || d.product_name || d.fertilizer_name || d.pesticide_name || '';
    var supplyImg = d.supply_image || d.product_image || d.image_url || '';
    var qty = d.quantity || d.dosage || d.amount || d.yield_kg || '';
    var unit = d.unit || d.dosage_unit || '';
    var batchCode = l.batch_code || d.batch_code || '';
    var auditCmp = l.log_type === 'Kiểm toán quả' ? (d.comparison_text || '') : (l.log_type === 'Thu hoạch' ? (d.harvest_comparison_text || '') : '');
    var deltaVal = l.log_type === 'Kiểm toán quả' ? d.delta_count : d.harvest_delta_count;
    var cost = parseFloat(d.cost || d.supply_cost || l.cost || 0);
    var mediaList = [];
    if (l.media_urls) {
      try { var raw = typeof l.media_urls === 'string' ? JSON.parse(l.media_urls) : l.media_urls; if (Array.isArray(raw)) mediaList = raw; } catch (_) {}
    }
    var boxHtml = '';
    if (supplyName || cost > 0 || qty || d.method || d.water_method || d.reason || d.work_content || d.worker_count || d.fruit_count || batchCode || d.audit_stage || auditCmp) {
      var neg = typeof deltaVal === 'number' && deltaVal < 0;
      boxHtml = '<div style="margin-top:10px; background:#f8fafc; border:1px solid ' + cfg.border + '; border-radius:10px; padding:8px 12px; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">' +
        '<div style="display:flex; align-items:center; gap:10px;">' +
        (supplyImg ? '<img src="' + esc(supplyImg) + '" alt="' + esc(supplyName) + '" style="width:42px; height:42px; object-fit:cover; border-radius:8px; border:1px solid #cbd5e1;">' : '<div style="width:40px; height:40px; border-radius:8px; background:' + cfg.bg + '; color:' + cfg.iconColor + '; display:flex; align-items:center; justify-content:center; font-size:18px;"><i data-lucide="' + cfg.icon + '" class="lucide-sm"></i></div>') +
        '<div><div style="font-size:13px; font-weight:800; color:#0f172a;">' + esc(d.audit_stage ? 'Kiểm toán: ' + d.audit_stage : (d.work_content || supplyName || l.log_type)) + '</div>' +
        (d.worker_count ? '<div class="tabular-nums" style="font-size:11.5px; color:#475569; font-weight:600;">Số công: <strong>' + esc(d.worker_count) + ' người</strong></div>' : '') +
        (l.log_type !== 'Kiểm toán quả' && qty ? '<div class="tabular-nums" style="font-size:11.5px; color:#475569; font-weight:600;">' + (l.log_type === 'Thu hoạch' ? 'Sản lượng' : 'Liều lượng') + ': <strong>' + esc(qty) + ' ' + esc(unit) + '</strong></div>' : '') +
        (d.fruit_count ? '<div class="tabular-nums" style="font-size:11.5px; color:#475569; font-weight:600;">Số lượng trái: <strong>' + esc(d.fruit_count) + ' quả</strong></div>' : '') +
        (auditCmp ? '<div style="margin-top:4px; padding:3px 8px; border-radius:6px; background:' + (neg ? '#fef2f2' : '#f0fdfa') + '; color:' + (neg ? '#dc2626' : '#0f766e') + '; border:1px solid ' + (neg ? '#fecaca' : '#99f6e4') + '; font-size:11.5px; font-weight:700;">' + esc(auditCmp) + '</div>' : '') +
        (batchCode ? '<div style="font-size:11.5px; color:#475569; font-weight:600;">Mã lô VietGAP: <strong class="tabular-nums" style="font-family:monospace;">' + esc(batchCode) + '</strong> <button type="button" class="u008" data-copy-text="' + esc(batchCode) + '" title="Sao chép mã lô" style="border:1px solid #cbd5e1;background:#fff;color:#475569;border-radius:4px;padding:1px 5px;font-size:10px;cursor:pointer;"><i data-lucide="copy" class="lucide-xs"></i></button></div>' : '') +
        ((d.method || d.water_method) ? '<div style="font-size:11.5px; color:#475569; font-weight:600;">Phương thức: <strong>' + esc(d.method || d.water_method) + '</strong></div>' : '') +
        (d.reason ? '<div style="font-size:11.5px; color:#475569; font-weight:600;">Ghi nhận: <strong>' + esc(d.reason) + '</strong></div>' : '') +
        '</div></div>' + (cost > 0 ? '<div class="tabular-nums" style="font-size:13px; font-weight:800; color:#047857; background:#ecfdf5; padding:5px 12px; border-radius:8px; border:1px solid #a7f3d0; display:inline-flex; align-items:center; gap:4px;"><i data-lucide="coins" class="lucide-xs"></i> ' + cost.toLocaleString('vi-VN') + ' đ</div>' : '') + '</div>';
    }
    var mediaHtml = mediaList.length > 0 ? '<div style="margin-top:10px; display:flex; gap:8px; flex-wrap:wrap; align-items:center;">' + mediaList.map(renderMediaFn).join('') + '</div>' : '';
    var creatorHtml = (l.creator_name || l.creator_phone) ? '<div style="display:inline-flex; align-items:center; gap:6px; background:#f0fdf4; border:1px solid #bbf7d0; color:#064e3b; padding:3px 10px; border-radius:8px; font-size:11.5px; font-weight:700;"><i data-lucide="user-check" class="lucide-xs" style="color:#059669;"></i><span>Thực hiện bởi: <strong>' + esc(l.creator_name || 'Nông hộ') + '</strong></span>' + (l.creator_phone ? '· <i data-lucide="phone" class="lucide-xs" style="color:#059669;"></i> <strong class="tabular-nums">' + esc(l.creator_phone) + '</strong>' : '') + '</div>' : '';
    return '<div style="background:#ffffff; border:1px solid ' + cfg.border + '; border-radius:12px; padding:12px 14px; box-shadow:0 2px 6px rgba(0,0,0,0.02);">' +
      '<div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;"><div style="display:flex; align-items:center; gap:8px;">' +
      '<span class="badge" style="background:' + cfg.bg + '; color:' + cfg.color + '; border:1px solid ' + cfg.border + '; padding:3px 10px; border-radius:20px; font-size:11.5px; font-weight:800; display:inline-flex; align-items:center; gap:5px;"><i data-lucide="' + cfg.icon + '" class="lucide-sm" style="color:' + cfg.iconColor + '"></i> ' + esc(l.log_type) + '</span>' +
      (timeStr ? '<span class="tabular-nums" style="font-size:11.5px; font-weight:700; color:#64748b; display:inline-flex; align-items:center; gap:3px;"><i data-lucide="clock" class="lucide-xs"></i> ' + esc(timeStr) + '</span>' : '') + '</div>' + creatorHtml + '</div>' +
      (l.note ? '<div style="font-size:13px; color:#1e293b; margin-top:8px; line-height:1.5; font-weight:500;">' + esc(l.note) + '</div>' : '') + boxHtml + mediaHtml + '</div>';
  }

  function renderDetailTimeline(opts) {
    var container = opts && opts.container;
    if (!container) return;
    var esc = opts.esc || defaultEsc;
    var logs = Array.isArray(opts.logs) ? opts.logs : [];
    if (logs.length === 0) {
      container.innerHTML = '<div class="empty-state" style="padding:40px; background:#ffffff; border-radius:16px; border:1px solid #e2e8f0; text-align:center;"><i data-lucide="clipboard-list" class="lucide-sm" style="font-size:36px; color:#94a3b8; margin-bottom:12px;"></i><p style="font-size:13.5px; font-weight:700; color:#475569;">' + esc(opts.emptyText || 'Chưa có nhật ký canh tác.') + '</p></div>';
      if (root.lucide && typeof root.lucide.createIcons === 'function') root.lucide.createIcons();
      return;
    }
    var pageSize = opts.pageSize || 5;
    var totalLogs = logs.length;
    var totalPages = Math.ceil(totalLogs / pageSize) || 1;
    var curPage = Math.max(1, Math.min(totalPages, Number(opts.page) || 1));
    var startIdx = (curPage - 1) * pageSize;
    var endIdx = Math.min(startIdx + pageSize, totalLogs);
    var grouped = {};
    logs.slice(startIdx, endIdx).forEach(function (l) {
      var dObj = new Date(l.log_date || l.created_at);
      var key = !isNaN(dObj) ? dObj.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }) : 'Không rõ ngày';
      if (!grouped[key]) grouped[key] = [];
      grouped[key].push(l);
    });
    var plant = opts.plant || {};
    var fmtDateFn = typeof opts.fmtDate === 'function' ? opts.fmtDate : function (v) { return String(v || ''); };
    var html = '<div style="background:#ecfdf5; border:1.5px solid #a7f3d0; border-radius:14px; padding:14px 16px; color:#064e3b; margin-bottom:20px; display:flex; align-items:center; gap:12px;"><div style="width:38px; height:38px; border-radius:10px; background:#059669; color:#fff; display:flex; align-items:center; justify-content:center; font-size:18px;"><i data-lucide="sprout" class="lucide-sm"></i></div><div><div style="font-size:11px; font-weight:800; text-transform:uppercase; color:#047857; display:flex; align-items:center; gap:6px;"><i data-lucide="shield-check" class="lucide-xs"></i> THÔNG TIN KHỞI TẠO VĨNH VIỄN CÂY TRỒNG</div><div class="tabular-nums" style="font-size:13.5px; font-weight:800; color:#064e3b; margin-top:2px;">Cây #' + esc(plant.tree_code || plant.id) + ' (' + esc(plant.plant_type) + ') · Ngày tạo: ' + esc(fmtDateFn(plant.created_at)) + '</div></div></div>';
    html += '<div id="db-timeline-feed-page" style="display:flex; flex-direction:column; gap:20px; min-height:300px;">';
    Object.keys(grouped).forEach(function (dateStr) {
      var dayLogs = grouped[dateStr].sort(function (a, b) { return new Date(a.log_date || a.created_at) - new Date(b.log_date || b.created_at); });
      html += '<div style="margin-bottom:20px; background:#ffffff; border:1.5px solid #e2e8f0; border-radius:16px; overflow:hidden;"><div style="background:linear-gradient(135deg, #f8fafc, #f1f5f9); padding:10px 16px; border-bottom:1.5px solid #e2e8f0; display:flex; justify-content:space-between; align-items:center;"><div class="tabular-nums" style="font-size:13px; font-weight:800; color:#0f172a; display:flex; align-items:center; gap:8px;"><i data-lucide="calendar" class="lucide-sm" style="color:#059669;"></i> Ngày ' + esc(dateStr) + '</div><span class="badge tabular-nums" style="background:#059669; color:#ffffff; font-weight:800; font-size:11px; padding:2px 10px; border-radius:20px;">' + dayLogs.length + ' hoạt động</span></div><div style="padding:14px 16px; display:flex; flex-direction:column; gap:14px;">' + dayLogs.map(function (l) { return buildLogCardHtml(l, opts.renderMediaThumbnail, esc); }).join('') + '</div></div>';
    });
    html += '</div>';
    if (totalPages > 1) {
      html += '<div id="db-timeline-pager-wrap" style="margin-top:20px; padding:12px 16px; background:#ffffff; border:1.5px solid #e2e8f0; border-radius:14px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;"><div class="tabular-nums" style="font-size:12px; font-weight:700; color:#64748b; display:flex; align-items:center; gap:6px;"><i data-lucide="layers" class="lucide-xs" style="color:#059669;"></i> Hiển thị <strong>' + (startIdx + 1) + ' - ' + endIdx + '</strong> / <strong>' + totalLogs + '</strong> hoạt động (Trang ' + curPage + '/' + totalPages + ')</div><div id="db-timeline-pager-mount"></div></div>';
    }
    container.innerHTML = html;
    var mount = document.getElementById('db-timeline-pager-mount');
    if (mount && totalPages > 1 && root.LucianPager449 && typeof root.LucianPager449.render === 'function') {
      root.LucianPager449.render(mount, { page: curPage, totalPages: totalPages, onChange: opts.onPageChange });
    }
    if (root.LucianCopy008 && typeof root.LucianCopy008.bind === 'function') root.LucianCopy008.bind(container);
    if (root.lucide && typeof root.lucide.createIcons === 'function') root.lucide.createIcons();
  }

  root.PBAdminDbCultivationTimeline = {
    renderActivityFilterChips: renderActivityFilterChips,
    renderDetailTimeline: renderDetailTimeline
  };
})(typeof window !== 'undefined' ? window : globalThis);
