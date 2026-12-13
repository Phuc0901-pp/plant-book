(function (root) {
  var AUDIT_FIELD_LABELS = {
    name: 'Tên / Tiêu đề', title: 'Tiêu đề bản ghi', category: 'Phân loại', type: 'Loại hạng mục',
    unit: 'Đơn vị tính', quantity: 'Số lượng', stock_quantity: 'Số lượng tồn kho',
    unit_price: 'Đơn giá (VNĐ)', package_price: 'Giá đóng gói', supplier: 'Nhà cung cấp / Nông hộ',
    note: 'Ghi chú / Mô tả', image_url: 'Đường dẫn ảnh', activity_type: 'Loại hoạt động',
    activity_date: 'Ngày thực hiện', description: 'Mô tả chi tiết', cost: 'Chi phí (VNĐ)',
    health_status: 'Tình trạng sức khỏe', tree_age_years: 'Tuổi cây (năm)', planting_date: 'Ngày trồng',
    location: 'Vị trí địa lý', farm_id: 'Mã Trang trại (ID)', farm_name: 'Tên Trang trại',
    user_id: 'Mã Khách hàng (ID)', creator_name: 'Người tạo', creator_phone: 'SĐT Người tạo',
    phone: 'Số điện thoại', email: 'Email', full_name: 'Họ và tên', address: 'Địa chỉ',
    area_m2: 'Diện tích (m²)', soil_type: 'Loại đất', water_source: 'Nguồn nước'
  };
  var TARGET_ICONS = {
    'Vật tư': { icon: 'boxes', bg: '#eff6ff', color: '#1d4ed8', border: '#bfdbfe' },
    'Nhật ký canh tác': { icon: 'book-open', bg: '#ecfdf5', color: '#047857', border: '#a7f3d0' },
    'Thư viện media': { icon: 'film', bg: '#f3e8ff', color: '#6b21a8', border: '#ddd6fe' },
    'Cây trồng': { icon: 'trees', bg: '#fef3c7', color: '#78350f', border: '#fde68a' },
    'Trang trại': { icon: 'home', bg: '#f0fdf4', color: '#15803d', border: '#bbf7d0' }
  };
  var ACTION_BADGES = {
    DELETE_SOFT: '<span class="badge" style="background:#fef3c7; color:#b45309; border:1.5px solid #fde68a; font-weight:800; padding:4px 10px; border-radius:20px; font-size:11.5px; display:inline-flex; align-items:center; gap:5px;"><i data-lucide="history" class="lucide-sm"></i> XÓA MỀM</span>',
    DELETE: '<span class="badge" style="background:#fee2e2; color:#dc2626; border:1.5px solid #fecaca; font-weight:800; padding:4px 10px; border-radius:20px; font-size:11.5px; display:inline-flex; align-items:center; gap:5px;"><i data-lucide="trash-2" class="lucide-sm"></i> XÓA VĨNH VIỄN</span>',
    UPDATE: '<span class="badge" style="background:#eff6ff; color:#1d4ed8; border:1.5px solid #bfdbfe; font-weight:800; padding:4px 10px; border-radius:20px; font-size:11.5px; display:inline-flex; align-items:center; gap:5px;"><i data-lucide="edit" class="lucide-sm"></i> CẬP NHẬT</span>'
  };
  var HISTORY_PAGE_SIZE = 20;

  function defaultEsc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function updateHistoryKPICards(list, fmtRelTime, escFn) {
    var esc = escFn || defaultEsc, items = list || [], recentItem = items[0];
    var set = function (id, txt) { var el = document.getElementById(id); if (el) { el.classList.add('tabular-nums'); el.textContent = txt; } };
    set('kpi-history-total-events', items.length);
    set('kpi-history-update-events', items.filter(function (h) { return h.action_type === 'UPDATE'; }).length);
    set('kpi-history-delete-events', items.filter(function (h) { return h.action_type === 'DELETE' || h.action_type === 'DELETE_SOFT'; }).length);
    var actorEl = document.getElementById('kpi-history-recent-actor');
    if (actorEl) {
      actorEl.innerHTML = recentItem
        ? '<strong>👤 ' + esc(recentItem.user_name || recentItem.current_user_name || 'Admin') + '</strong> <div class="tabular-nums" style="font-size:11px; color:#64748b; font-weight:600;">' + esc(fmtRelTime(recentItem.created_at)) + '</div>'
        : 'Chưa có dữ liệu';
    }
  }

  function renderHistoryChipsBar(container, list, activeChip, onSelect, escFn) {
    if (!container) return;
    var esc = escFn || defaultEsc, counts = { all: list.length, UPDATE: 0, DELETE_SOFT: 0, DELETE: 0 }, targetCounts = {};
    list.forEach(function (h) {
      if (counts[h.action_type] !== undefined) counts[h.action_type]++;
      var t = h.target_type || 'Khác';
      targetCounts[t] = (targetCounts[t] || 0) + 1;
    });
    var chips = [
      { id: 'all', label: 'Tất cả biến động', icon: 'layers', count: counts.all },
      { id: 'UPDATE', label: 'Chỉnh sửa (UPDATE)', icon: 'edit-3', count: counts.UPDATE, tone: 'update' },
      { id: 'DELETE_SOFT', label: 'Xóa mềm (DELETE_SOFT)', icon: 'history', count: counts.DELETE_SOFT, tone: 'soft' },
      { id: 'DELETE', label: 'Xóa vĩnh viễn (DELETE)', icon: 'trash-2', count: counts.DELETE, tone: 'del' }
    ];
    Object.keys(targetCounts).forEach(function (t) {
      var meta = TARGET_ICONS[t];
      chips.push({ id: 'target_' + t, label: t, icon: meta ? meta.icon : 'database', count: targetCounts[t] });
    });
    container.__pbHistChipSelect = onSelect;
    if (!container.dataset || container.dataset.dbHistChipsBound !== '1') {
      if (container.dataset) container.dataset.dbHistChipsBound = '1';
      container.addEventListener('click', function (e) {
        var btn = e.target && e.target.closest ? e.target.closest('[data-history-chip]') : null;
        if (btn && typeof container.__pbHistChipSelect === 'function') container.__pbHistChipSelect(btn.getAttribute('data-history-chip'));
      });
    }
    var stMap = {
      active: { update: 'background:#2563eb; color:#ffffff; border:1.5px solid #2563eb;', soft: 'background:#d97706; color:#ffffff; border:1.5px solid #d97706;', del: 'background:#dc2626; color:#ffffff; border:1.5px solid #dc2626;', def: 'background:#059669; color:#ffffff; border:1.5px solid #059669;' },
      idle: { update: 'background:#eff6ff; color:#1d4ed8; border:1.5px solid #bfdbfe;', soft: 'background:#fffdfa; color:#b45309; border:1.5px solid #fde68a;', del: 'background:#fffafb; color:#dc2626; border:1.5px solid #fecaca;', def: 'background:#ffffff; color:#475569; border:1.5px solid #cbd5e1;' }
    };
    container.innerHTML = chips.map(function (c) {
      var st = (activeChip === c.id ? stMap.active : stMap.idle)[c.tone || 'def'];
      return '<button type="button" data-history-chip="' + esc(c.id) + '" style="padding:6px 12px; border-radius:20px; font-size:12px; font-weight:700; cursor:pointer; transition:all 0.15s ease; ' + st + ' display:inline-flex; align-items:center; gap:6px;"><i data-lucide="' + c.icon + '" class="lucide-sm"></i> ' + esc(c.label) + ' <span class="tabular-nums" style="opacity:0.85; font-size:11px;">(' + c.count + ')</span></button>';
    }).join('');
    if (root.lucide && typeof root.lucide.createIcons === 'function') root.lucide.createIcons();
  }

  function ensureHistoryPagerHost(tbody) {
    var tbl = tbody && tbody.closest ? tbody.closest('table') : null;
    var scrollWrap = tbl ? tbl.parentElement : null;
    if (scrollWrap) scrollWrap.classList.add('pb-table-scroll');
    var card = scrollWrap ? scrollWrap.parentElement : null;
    if (!card) return null;
    var pagerBar = document.getElementById('db-history-pager-bar');
    if (!pagerBar) {
      pagerBar = document.createElement('div');
      pagerBar.id = 'db-history-pager-bar';
      pagerBar.style.cssText = 'padding:12px 16px; border-top:1px solid #e2e8f0; background:#f8fafc; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;';
      pagerBar.innerHTML = '<span id="db-history-pager-summary" class="tabular-nums" style="font-size:12px; font-weight:700; color:#64748b;"></span><div id="db-history-pager-mount"></div>';
      card.appendChild(pagerBar);
    }
    return pagerBar;
  }

  function renderHistoryTable(opts) {
    var tbody = document.getElementById('db-history-table-body');
    if (!tbody) return;
    var esc = opts.esc || defaultEsc, list = Array.isArray(opts.list) ? opts.list : [];
    var pagerBar = ensureHistoryPagerHost(tbody);
    tbody.__pbHistCtx = opts;
    if (!tbody.dataset || tbody.dataset.dbHistBound !== '1') {
      if (tbody.dataset) tbody.dataset.dbHistBound = '1';
      tbody.addEventListener('click', function (e) {
        if (e.target && e.target.closest && e.target.closest('[data-copy-text]')) return;
        var btn = e.target && e.target.closest ? e.target.closest('[data-history-action]') : null;
        if (!btn) return;
        var c = tbody.__pbHistCtx || {}, act = btn.getAttribute('data-history-action'), id = Number(btn.getAttribute('data-history-id')), tType = btn.getAttribute('data-target-type') || '';
        if (act === 'view' && typeof c.onView === 'function') c.onView(id);
        else if (act === 'restore' && typeof c.onRestore === 'function') c.onRestore(id, tType);
        else if (act === 'purge' && typeof c.onPurge === 'function') c.onPurge(id, tType);
        else if (act === 'delete-log' && typeof c.onDeleteLog === 'function') c.onDeleteLog(id);
      });
    }
    if (list.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" class="empty-state" style="padding:40px; text-align:center; color:#94a3b8;"><i data-lucide="history" class="lucide-sm" style="font-size:36px; margin-bottom:10px; display:block;"></i>Chưa có dữ liệu biến động nào phù hợp với bộ lọc đã chọn.</td></tr>';
      if (pagerBar) pagerBar.style.display = 'none';
      return;
    }
    var total = list.length, totalPages = Math.ceil(total / HISTORY_PAGE_SIZE) || 1;
    var curPage = Math.max(1, Math.min(totalPages, Number(opts.page) || 1));
    var startIdx = (curPage - 1) * HISTORY_PAGE_SIZE, endIdx = Math.min(startIdx + HISTORY_PAGE_SIZE, total);
    tbody.innerHTML = list.slice(startIdx, endIdx).map(function (h) {
      var isSoft = h.action_type === 'DELETE_SOFT';
      var tCfg = TARGET_ICONS[h.target_type] || { icon: 'database', bg: '#f1f5f9', color: '#334155', border: '#cbd5e1' };
      var absDate = h.created_at ? new Date(h.created_at).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
      var rowBtns = isSoft
        ? '<button type="button" class="btn btn-sm" data-history-action="restore" data-history-id="' + esc(h.id) + '" data-target-type="' + esc(h.target_type) + '" style="padding:5px 9px; font-size:11px; font-weight:800; background:#ecfdf5; color:#059669; border:1px solid #a7f3d0; border-radius:6px; cursor:pointer;" title="Khôi phục lại dữ liệu đã bị xóa mềm"><i data-lucide="rotate-ccw" class="lucide-sm"></i> Khôi phục</button>' +
          '<button type="button" class="btn btn-danger btn-sm" data-history-action="purge" data-history-id="' + esc(h.id) + '" data-target-type="' + esc(h.target_type) + '" style="padding:5px 9px; font-size:11px; font-weight:800; background:#dc2626; color:#ffffff; border:none; border-radius:6px; cursor:pointer;" title="Xóa vĩnh viễn khỏi CSDL"><i data-lucide="trash-2" class="lucide-sm"></i> Xóa CSDL</button>'
        : '<button type="button" class="btn btn-secondary btn-sm" data-history-action="delete-log" data-history-id="' + esc(h.id) + '" style="padding:5px 9px; font-size:11px; font-weight:700; color:#dc2626; border-color:#fca5a5; background:#fff1f2; border-radius:6px;" title="Xóa bản ghi nhật ký kiểm toán này"><i data-lucide="trash-2" class="lucide-sm"></i></button>';
      return '<tr style="border-bottom:1px solid #f1f5f9;">' +
        '<td class="tabular-nums" style="padding:12px 14px;"><div style="font-size:12.5px; font-weight:800; color:#0f172a;">' + esc(opts.fmtRelTime(h.created_at)) + '</div><div style="font-size:11px; color:#64748b; margin-top:2px;"><i data-lucide="clock" class="lucide-sm"></i> ' + esc(absDate) + '</div></td>' +
        '<td style="padding:12px 14px;">' + (ACTION_BADGES[h.action_type] || ACTION_BADGES.UPDATE) + '</td>' +
        '<td style="padding:12px 14px;"><span class="badge" style="background:' + tCfg.bg + '; color:' + tCfg.color + '; border:1px solid ' + tCfg.border + '; font-weight:800; padding:4px 10px; border-radius:8px; font-size:11.5px; display:inline-flex; align-items:center; gap:5px;"><i data-lucide="' + tCfg.icon + '" class="lucide-sm"></i> ' + esc(h.target_type) + '</span></td>' +
        '<td style="padding:12px 14px; font-weight:700; color:#0f172a; line-height:1.4;"><button type="button" data-history-action="view" data-history-id="' + esc(h.id) + '" style="background:none;border:none;padding:0;font:inherit;font-weight:700;color:#0f172a;cursor:pointer;text-align:left;">' + esc(h.title) + '</button>' +
        '<div style="display:flex;align-items:center;gap:6px;margin-top:2px;"><span class="tabular-nums" style="font-size:10.5px;color:#64748b;font-family:monospace;">LOG #' + esc(h.id) + '</span><button type="button" class="u008" data-copy-text="' + esc(h.id) + '" title="Sao chép ID nhật ký" style="border:1px solid #cbd5e1;background:#f8fafc;color:#475569;border-radius:4px;padding:1px 5px;font-size:10px;cursor:pointer;"><i data-lucide="copy" class="lucide-xs"></i></button></div>' +
        (h.note ? '<div style="font-size:11px; color:#64748b; font-weight:500; margin-top:2px;">ℹ️ ' + esc(h.note) + '</div>' : '') + '</td>' +
        '<td style="padding:12px 14px; font-size:12.5px; color:#475569; font-weight:600;">👤 <strong>' + esc(h.user_name || h.current_user_name || 'Admin') + '</strong></td>' +
        '<td style="padding:12px 14px; text-align:center;"><div style="display:inline-flex; gap:6px; align-items:center; flex-wrap:nowrap;">' +
        '<button type="button" class="btn btn-primary btn-sm" data-history-action="view" data-history-id="' + esc(h.id) + '" style="padding:5px 10px; font-size:11.5px; font-weight:700; background:linear-gradient(135deg, #059669, #047857); border:none; border-radius:6px;" title="Xem đối chiếu thay đổi dữ liệu"><i data-lucide="eye" class="lucide-sm"></i> Chi tiết</button>' + rowBtns + '</div></td></tr>';
    }).join('');
    if (pagerBar) {
      pagerBar.style.display = totalPages > 1 ? 'flex' : 'none';
      var sumEl = document.getElementById('db-history-pager-summary'), mountEl = document.getElementById('db-history-pager-mount');
      if (sumEl) sumEl.textContent = 'Hiển thị ' + (startIdx + 1) + ' - ' + endIdx + ' / ' + total + ' sự kiện';
      if (mountEl && totalPages > 1 && root.LucianPager449 && typeof root.LucianPager449.render === 'function') root.LucianPager449.render(mountEl, { page: curPage, totalPages: totalPages, onChange: opts.onPageChange });
    }
    if (root.LucianCopy008 && typeof root.LucianCopy008.bind === 'function') root.LucianCopy008.bind(tbody);
    if (root.lucide && typeof root.lucide.createIcons === 'function') root.lucide.createIcons();
  }

  root.PBAdminDbHistoryRender = { AUDIT_FIELD_LABELS: AUDIT_FIELD_LABELS, updateHistoryKPICards: updateHistoryKPICards, renderHistoryChipsBar: renderHistoryChipsBar, renderHistoryTable: renderHistoryTable };
})(typeof window !== 'undefined' ? window : globalThis);