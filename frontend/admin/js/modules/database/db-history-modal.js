(function (root) {
  function defaultEsc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function parseJsonSafe(raw) {
    try {
      return typeof raw === 'string' ? JSON.parse(raw) : (raw || {});
    } catch (_) {
      return { raw_data: String(raw) };
    }
  }

  function openViewHistoryModal(item, opts) {
    if (!item) return;
    var modalBody = document.getElementById('history-view-modal-body');
    if (!modalBody) return;
    var esc = (opts && opts.esc) || defaultEsc;
    var labels = (opts && opts.labels) || {};
    var fmtRelTime = (opts && opts.fmtRelTime) || function () { return '—'; };
    var isDelete = item.action_type === 'DELETE' || item.action_type === 'DELETE_SOFT';
    var actionText = isDelete ? '🗑️ XÓA DỮ LIỆU (DELETE)' : '✏️ CHỈNH SỬA DỮ LIỆU (UPDATE)';
    var dateStr = item.created_at ? new Date(item.created_at).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
    var relTime = fmtRelTime(item.created_at);
    var oldData = parseJsonSafe(item.old_data);
    var newData = parseJsonSafe(item.new_data);
    var diffHtml = '';

    if (isDelete) {
      var keys = Object.keys(oldData);
      var rowsHtml = keys.length > 0 ? keys.map(function (k) {
        var val = oldData[k];
        if (typeof val === 'object' && val !== null) val = JSON.stringify(val);
        return '<tr style="border-bottom:1px solid #ffe4e6; font-size:12px;"><td style="padding:8px 12px; font-weight:700; color:#475569;">' + esc(labels[k] || k) + ' <span style="font-size:10px; color:#94a3b8;">(' + esc(k) + ')</span></td><td style="padding:8px 12px; font-weight:700; color:#0f172a;">' + esc(String(val == null ? '—' : val)) + '</td></tr>';
      }).join('') : '<tr><td colspan="2" style="padding:12px; text-align:center; color:#94a3b8;">Không có dữ liệu chi tiết.</td></tr>';
      diffHtml = '<div style="background:#fff1f2; border:1.5px solid #fecdd3; border-radius:12px; padding:16px; margin-bottom:16px;"><div style="font-size:13px; font-weight:800; color:#dc2626; margin-bottom:12px; display:flex; align-items:center; gap:8px;"><i data-lucide="alert-triangle" class="lucide-sm"></i> Bản ghi đã bị xóa khỏi hệ thống:</div><div class="pb-table-scroll"><table style="width:100%; border-collapse:collapse; background:#ffffff; border-radius:8px; overflow:hidden; border:1px solid #fecdd3;"><thead><tr style="background:#ffe4e6; text-align:left; font-size:11.5px; text-transform:uppercase; color:#9f1239;"><th style="padding:8px 12px; width:40%;">Trường dữ liệu</th><th style="padding:8px 12px;">Giá trị tại thời điểm xóa</th></tr></thead><tbody>' + rowsHtml + '</tbody></table></div></div>';
    } else {
      var seen = {};
      var allKeys = Object.keys(oldData).concat(Object.keys(newData)).filter(function (k) {
        if (seen[k] || k === 'updated_at') return false;
        seen[k] = true;
        return true;
      });
      var changedCount = 0;
      var diffRows = allKeys.map(function (k) {
        var oldVal = oldData[k];
        var newVal = newData[k];
        var oldStr = (typeof oldVal === 'object' && oldVal !== null) ? JSON.stringify(oldVal) : String(oldVal == null ? '—' : oldVal);
        var newStr = (typeof newVal === 'object' && newVal !== null) ? JSON.stringify(newVal) : String(newVal == null ? '—' : newVal);
        var changed = (oldStr !== newStr && oldVal !== undefined && newVal !== undefined) || (oldVal === undefined && newVal !== undefined) || (oldVal !== undefined && newVal === undefined);
        if (changed) changedCount++;
        return '<tr style="border-bottom:1px solid #e2e8f0; font-size:12.5px; ' + (changed ? 'background:#fffdfa;' : '') + '">' +
          '<td style="padding:10px 14px; font-weight:700; color:#334155; width:30%;">' + esc(labels[k] || k) + '<div style="font-size:10.5px; color:#94a3b8; font-family:monospace;">' + esc(k) + '</div></td>' +
          '<td style="padding:10px 14px; width:35%; ' + (changed ? 'background:#fff1f2; color:#be123c; font-weight:700;' : 'color:#64748b;') + '">' + (changed ? '<span style="font-size:10px; background:#fecdd3; color:#9f1239; padding:1px 5px; border-radius:4px; margin-right:4px;">Cũ</span>' : '') + esc(oldStr) + '</td>' +
          '<td style="padding:10px 14px; width:35%; ' + (changed ? 'background:#f0fdf4; color:#15803d; font-weight:800;' : 'color:#334155;') + '">' + (changed ? '<span style="font-size:10px; background:#bbf7d0; color:#166534; padding:1px 5px; border-radius:4px; margin-right:4px;"><i data-lucide="arrow-right" class="lucide-sm"></i> Mới</span>' : '') + esc(newStr) + '</td></tr>';
      }).join('');
      diffHtml = '<div style="margin-bottom:14px; display:flex; justify-content:space-between; align-items:center;"><span style="font-size:13px; font-weight:800; color:#0f172a;"><i data-lucide="sliders" class="lucide-sm" style="color:#059669;"></i> Ma trận đối chiếu chi tiết:</span><span class="badge tabular-nums" style="background:#fef3c7; color:#b45309; border:1px solid #fde68a; font-weight:800; padding:3px 10px; border-radius:12px; font-size:11.5px;">' + changedCount + ' trường có sự thay đổi</span></div>' +
        '<div class="pb-table-scroll" style="border:1px solid #e2e8f0; border-radius:12px; overflow:hidden;"><table style="width:100%; border-collapse:collapse; text-align:left;"><thead><tr style="background:#f8fafc; border-bottom:2px solid #e2e8f0; font-size:11.5px; text-transform:uppercase; color:#475569;"><th style="padding:10px 14px;">Trường Dữ Liệu</th><th style="padding:10px 14px; color:#be123c;">Giá Trị Ban Đầu (Before)</th><th style="padding:10px 14px; color:#15803d;">Giá Trị Sau Khi Sửa (After)</th></tr></thead><tbody>' + (diffRows || '<tr><td colspan="3" style="padding:20px; text-align:center; color:#94a3b8;">Không có dữ liệu đối chiếu.</td></tr>') + '</tbody></table></div>';
    }

    var footerHtml = isDelete
      ? '<div style="margin-top:16px; padding-top:14px; border-top:1px solid #e2e8f0; display:flex; justify-content:flex-end; gap:10px; flex-wrap:wrap;">' +
        (item.action_type === 'DELETE_SOFT' ? '<button type="button" class="btn" data-hist-modal-action="restore" data-hist-id="' + esc(item.id) + '" data-target-type="' + esc(item.target_type) + '" style="background:#059669; color:#ffffff; font-weight:800; font-size:12.5px; padding:8px 16px; border-radius:8px; border:none; display:inline-flex; align-items:center; gap:6px; cursor:pointer;"><i data-lucide="rotate-ccw" class="lucide-sm"></i> Khôi phục lại dữ liệu</button>' : '') +
        '<button type="button" class="btn btn-danger" data-hist-modal-action="purge" data-hist-id="' + esc(item.id) + '" data-target-type="' + esc(item.target_type) + '" style="font-weight:800; font-size:12.5px; padding:8px 16px; border-radius:8px; display:inline-flex; align-items:center; gap:6px; cursor:pointer;"><i data-lucide="trash-2" class="lucide-sm"></i> Xóa vĩnh viễn khỏi CSDL</button></div>'
      : '';

    modalBody.__pbHistModalOpts = opts;
    if (!modalBody.dataset || modalBody.dataset.dbHistModalBound !== '1') {
      if (modalBody.dataset) modalBody.dataset.dbHistModalBound = '1';
      modalBody.addEventListener('click', function (e) {
        var btn = e.target && e.target.closest ? e.target.closest('[data-hist-modal-action]') : null;
        if (!btn) return;
        var o = modalBody.__pbHistModalOpts || {};
        var act = btn.getAttribute('data-hist-modal-action');
        var id = Number(btn.getAttribute('data-hist-id'));
        var tType = btn.getAttribute('data-target-type') || '';
        if (act === 'restore' && typeof o.onRestore === 'function') { o.onRestore(id, tType); closeViewHistoryModal(); }
        else if (act === 'purge' && typeof o.onPurge === 'function') { o.onPurge(id, tType); closeViewHistoryModal(); }
      });
    }

    modalBody.innerHTML = '<div style="background:#f8fafc; border:1.5px solid #e2e8f0; border-radius:12px; padding:16px; margin-bottom:18px;">' +
      '<div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; margin-bottom:10px;">' +
      '<div><span class="badge" style="background:#e2e8f0; color:#334155; font-weight:800; padding:3px 10px; border-radius:12px; font-size:11px; margin-bottom:6px; display:inline-block;">' + esc(item.target_type || 'Dữ liệu') + '</span><h3 style="font-size:16px; font-weight:800; color:#0f172a; margin:0; line-height:1.3;">' + esc(item.title) + '</h3></div>' +
      '<div style="text-align:right;"><span class="badge" style="background:' + (isDelete ? '#fee2e2' : '#fef3c7') + '; color:' + (isDelete ? '#dc2626' : '#b45309') + '; border:1px solid ' + (isDelete ? '#fecaca' : '#fde68a') + '; font-weight:800; padding:4px 10px; border-radius:20px; font-size:12px;">' + actionText + '</span></div></div>' +
      '<div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(200px, 1fr)); gap:10px; border-top:1px solid #e2e8f0; padding-top:10px; font-size:12px; color:#64748b;">' +
      '<div class="tabular-nums"><i data-lucide="clock" class="lucide-sm"></i> Thời gian: <strong style="color:#0f172a;">' + esc(dateStr) + '</strong> <span style="color:#059669;">(' + esc(relTime) + ')</span></div>' +
      '<div><i data-lucide="user" class="lucide-sm"></i> Người thực hiện: <strong style="color:#0f172a;">' + esc(item.user_name || item.current_user_name || 'Admin') + '</strong></div></div></div>' +
      diffHtml + footerHtml;

    var modal = document.getElementById('history-view-modal');
    if (modal) modal.style.display = 'flex';
    if (root.lucide && typeof root.lucide.createIcons === 'function') root.lucide.createIcons();
  }

  function closeViewHistoryModal() {
    var modal = document.getElementById('history-view-modal');
    if (modal) modal.style.display = 'none';
  }

  root.PBAdminDbHistoryModal = {
    openViewHistoryModal: openViewHistoryModal,
    closeViewHistoryModal: closeViewHistoryModal
  };
})(typeof window !== 'undefined' ? window : globalThis);
