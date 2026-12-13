(function (root) {
  function fmt() {
    return root.PBPlantsErpFormatters || {};
  }

  function resolveLogVisualStyle(typeStr) {
    if (typeStr.indexOf('tưới') !== -1 || typeStr.indexOf('tuoi') !== -1 || typeStr.indexOf('water') !== -1) {
      return { color: '#0284c7', bg: '#f0f9ff', icon: 'droplet' };
    }
    if (typeStr.indexOf('nhân công') !== -1 || typeStr.indexOf('nhan cong') !== -1 || typeStr.indexOf('labor') !== -1) {
      return { color: '#2563eb', bg: '#eff6ff', icon: 'users' };
    }
    if (typeStr.indexOf('phân') !== -1 || typeStr.indexOf('phan') !== -1 || typeStr.indexOf('fertil') !== -1) {
      return { color: '#16a34a', bg: '#f0fdf4', icon: 'sprout' };
    }
    if (typeStr.indexOf('thuốc') !== -1 || typeStr.indexOf('thuoc') !== -1 || typeStr.indexOf('pest') !== -1 || typeStr.indexOf('sâu') !== -1 || typeStr.indexOf('bệnh') !== -1) {
      return { color: '#d97706', bg: '#fffbeb', icon: 'shield-alert' };
    }
    if (typeStr.indexOf('kiểm toán quả') !== -1 || typeStr.indexOf('kiem toan qua') !== -1) {
      return { color: '#0f766e', bg: '#f0fdfa', icon: 'clipboard-check' };
    }
    if (typeStr.indexOf('thu hoạch') !== -1 || typeStr.indexOf('harvest') !== -1) {
      return { color: '#9333ea', bg: '#faf5ff', icon: 'package-check' };
    }
    if (typeStr.indexOf('tỉa') !== -1 || typeStr.indexOf('pruning') !== -1) {
      return { color: '#475569', bg: '#f8fafc', icon: 'scissors' };
    }
    return { color: '#059669', bg: '#ecfdf5', icon: 'clipboard-check' };
  }

  function renderModalLogsList(logsToRender, escFn) {
    var f = fmt();
    var esc = typeof escFn === 'function' ? escFn : f.defaultEsc;
    var special = root.PBPlantsErpLogsSpecial;
    var timelineContainer = document.getElementById('erp-plant-logs-timeline-container');
    var summaryEl = document.getElementById('erp-log-filter-summary');
    var totalCount = (root._currentErpEnrichedLogs || []).length;
    var shownCount = (logsToRender || []).length;

    if (summaryEl) {
      summaryEl.textContent = totalCount > 0 ? ('Hiển thị ' + shownCount + ' / ' + totalCount + ' nhật ký canh tác') : '';
    }
    if (!timelineContainer) return;

    if (!shownCount) {
      timelineContainer.innerHTML = '<div style="text-align:center;padding:28px 16px;background:#f8fafc;border:1px dashed #cbd5e1;border-radius:12px;color:#64748b;">' +
        '<i data-lucide="calendar-off" class="lucide-md" style="color:#94a3b8;margin-bottom:6px;"></i>' +
        '<div style="font-weight:700;font-size:13px;color:#334155;">' + (totalCount > 0 ? 'Không có nhật ký phù hợp với bộ lọc' : 'Chưa có dữ liệu nhật ký canh tác') + '</div>' +
        '<div style="font-size:12px;margin-top:2px;">' + (totalCount > 0 ? 'Thử thay đổi hạng mục, khoảng ngày hoặc vật tư để xem kết quả khác.' : 'Bấm nút "+ Thêm nhật ký mới" để ghi lại hoạt động tưới tiêu, bón phân, phun thuốc hoặc thu hoạch.') + '</div>' +
      '</div>';
    } else {
      timelineContainer.innerHTML = logsToRender.map(function (log) {
        var st = resolveLogVisualStyle(String(log.log_type || '').toLowerCase());
        var rawPhotos = Array.isArray(log.media_urls) ? log.media_urls : (log.media_urls ? [log.media_urls] : []);
        var photos = rawPhotos.map(function (p) { return (typeof p === 'object' && p !== null) ? p.url : p; }).filter(Boolean);
        var formattedTime = f.formatLogDateTime ? f.formatLogDateTime(log) : '—';
        var dObj = f.parseDetails(log.details);
        var operatorDisplay = log.operator_name || log.creator_name || dObj.operator_name || 'Kỹ thuật viên trang trại';
        var noteText = (log.note && String(log.note).trim()) ? log.note : (log.action && String(log.action).trim() ? log.action : 'Không có ghi chú chi tiết.');
        var specialHtml = special ? special.buildLogSpecialFieldsHtml(log, esc) : '';
        var photosHtml = photos.length
          ? '<div style="display:flex;gap:6px;margin-top:8px;overflow-x:auto;">' +
              photos.map(function (pUrl) {
                return '<img src="' + esc(pUrl) + '" style="width:48px;height:48px;object-fit:cover;border-radius:6px;border:1px solid #cbd5e1;cursor:pointer;" onclick="if(window.openLightbox) openLightbox(\'' + esc(pUrl) + '\')">';
              }).join('') +
            '</div>'
          : '';

        return '<div style="background:#ffffff;border:1px solid #e2e8f0;border-left:4px solid ' + st.color + ';border-radius:12px;padding:12px 14px;display:flex;gap:12px;align-items:flex-start;box-shadow:0 1px 3px rgba(0,0,0,0.02);">' +
          '<div style="width:36px;height:36px;border-radius:10px;background:' + st.bg + ';color:' + st.color + ';display:flex;align-items:center;justify-content:center;font-size:16px;flex-shrink:0;margin-top:2px;">' +
            '<i data-lucide="' + st.icon + '" class="lucide-sm"></i>' +
          '</div>' +
          '<div style="flex:1;min-width:0;">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:4px;">' +
              '<span style="font-size:13.5px;font-weight:800;color:#0f172a;">' + esc(log.log_type || 'Nhật ký chăm sóc') + '</span>' +
              '<span style="font-size:11.5px;color:#64748b;font-weight:700;display:inline-flex;align-items:center;gap:4px;"><i data-lucide="clock" class="lucide-xs"></i> ' + esc(formattedTime) + '</span>' +
            '</div>' +
            '<div style="font-size:12px;color:#334155;line-height:1.5;"><span style="color:#64748b;font-weight:700;">Ghi chú:</span> ' + esc(noteText) + '</div>' +
            specialHtml +
            '<div style="font-size:11px;color:#64748b;margin-top:7px;display:flex;gap:12px;flex-wrap:wrap;align-items:center;">' +
              '<span><i data-lucide="user" class="lucide-xs"></i> Nhân sự: <strong>' + esc(operatorDisplay) + '</strong></span>' +
              (log.equipment_used ? ('<span><i data-lucide="wrench" class="lucide-xs"></i> Thiết bị: <strong>' + esc(log.equipment_used) + '</strong></span>') : '') +
            '</div>' +
            photosHtml +
          '</div>' +
        '</div>';
      }).join('');
    }

    if (f.refreshIconsAndI18n) f.refreshIconsAndI18n(false);
  }

  root.PBPlantsErpLogsRenderer = {
    renderModalLogsList: renderModalLogsList
  };
})(typeof window !== 'undefined' ? window : globalThis);
