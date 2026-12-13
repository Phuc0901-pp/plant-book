(function (root) {
  function getRecentDateMap(logs) {
    var daysMap = new Map();
    logs.forEach(function (log) {
      var dateStr = log.log_date ? new Date(log.log_date).toISOString().slice(0, 10) : '';
      if (!dateStr) return;
      if (!daysMap.has(dateStr)) daysMap.set(dateStr, []);
      daysMap.get(dateStr).push(log);
    });
    var sortedDates = Array.from(daysMap.keys()).sort(function (a, b) {
      return new Date(b).getTime() - new Date(a).getTime();
    }).slice(0, 3);
    var todayStr = new Date().toISOString().slice(0, 10);
    var yObj = new Date();
    yObj.setDate(yObj.getDate() - 1);
    return { daysMap: daysMap, sortedDates: sortedDates, todayStr: todayStr, yesterdayStr: yObj.toISOString().slice(0, 10) };
  }

  function groupCareLogsByDay(logs, deps) {
    if (!Array.isArray(logs) || logs.length === 0) return [];
    var d = deps || {};
    var esc = d.esc || function (v) { return String(v == null ? '' : v); };
    var fmt = root.PBLogsFmt;
    var grp = root.PBLogsGrouping;
    var ref = getRecentDateMap(logs);
    var summaries = [];

    ref.sortedDates.forEach(function (dateStr) {
      var dayLogs = ref.daysMap.get(dateStr) || [];
      var dObj = new Date(dateStr);
      var dateFormatted = String(dObj.getDate()).padStart(2, '0') + '/' + String(dObj.getMonth() + 1).padStart(2, '0') + '/' + dObj.getFullYear();
      var dateTag = dateStr === ref.todayStr ? 'Hôm nay' : (dateStr === ref.yesterdayStr ? 'Hôm qua' : dateFormatted);
      var grouped = grp ? grp.groupCareLogs(dayLogs) : dayLogs;
      var items = grouped.map(function (l) {
        var det = fmt ? fmt.buildLogDetailsHtml(l, { esc: esc, mode: 'day' }) : { detailsStr: esc(l.note || '') };
        var mediaHtml = (l.log_type === 'Bệnh cây' || l.log_type === 'Nhân công') && fmt ? fmt.extractMediaHtml(l, d.buildMediaThumbnailsHtml, 36) : '';
        var meta = fmt ? fmt.getBadgeMeta(l.log_type) : { tblBadgeClass: 'badge-gray' };
        return {
          id: l.id,
          plantId: l.plant_id,
          treeCode: l.tree_code || l.plant_id,
          plantType: l.plant_type,
          type: l.log_type,
          isDiseaseLog: l.isDiseaseLog || l.log_type === 'Bệnh cây',
          badgeClass: meta.tblBadgeClass,
          targetDisplay: l.targetDisplay || ('Cây #' + (l.tree_code || l.plant_id)),
          detailsStr: det.detailsStr,
          mediaHtml: mediaHtml,
          creatorName: l.creator_name || 'Nông hộ'
        };
      });
      summaries.push({ dateStr: dateFormatted, dateTag: dateTag, items: items, totalActivities: dayLogs.length });
    });
    return summaries;
  }

  function bindTableEvents(tbody) {
    if (!tbody || (tbody.dataset && tbody.dataset.pbLogsTblBound === '1')) return;
    if (tbody.dataset) tbody.dataset.pbLogsTblBound = '1';
    tbody.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('[data-log-action]') : null;
      if (!btn) return;
      var act = btn.getAttribute('data-log-action');
      var logId = Number(btn.getAttribute('data-log-id'));
      if (act === 'edit' && typeof root.openCareModal === 'function') {
        var pidRaw = btn.getAttribute('data-plant-id');
        var pid = pidRaw && pidRaw !== 'null' ? Number(pidRaw) : null;
        root.openCareModal(pid, btn.getAttribute('data-tree-code') || '', btn.getAttribute('data-plant-type') || '', logId);
      } else if (act === 'delete' && typeof root.deleteCareLog === 'function') {
        root.deleteCareLog(logId);
      }
    });
  }

  function renderUserLogsTable(logs, deps) {
    var d = deps || {};
    var esc = d.esc || function (v) { return String(v == null ? '' : v); };
    var dayOfWeekArr = d.dayOfWeekArr || ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
    var tbody = document.getElementById('user-logs-table');
    var moreWrap = document.getElementById('user-logs-more-btn-wrap');
    if (!tbody) return;
    var scrollHost = tbody.closest ? tbody.closest('div') : null;
    if (scrollHost && scrollHost.classList) scrollHost.classList.add('pb-table-scroll');

    if (!logs || !logs.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="empty-state"><i data-lucide="clipboard-list" class="lucide-sm"></i><p>Không có hoạt động canh tác nào trong 3 ngày qua</p></td></tr>';
      if (moreWrap) moreWrap.style.display = 'none';
      return;
    }

    if (root.PBLogsHash && typeof root.PBLogsHash.enrichLogsWithFruitAuditChain === 'function') {
      root.PBLogsHash.enrichLogsWithFruitAuditChain(logs);
    }
    if (moreWrap) moreWrap.style.display = 'block';
    var fmt = root.PBLogsFmt;
    var grp = root.PBLogsGrouping;
    var ref = getRecentDateMap(logs);
    var html = '';

    ref.sortedDates.forEach(function (dateStr) {
      var dayLogs = ref.daysMap.get(dateStr) || [];
      var dObj = new Date(dateStr);
      var dateFormatted = String(dObj.getDate()).padStart(2, '0') + '/' + String(dObj.getMonth() + 1).padStart(2, '0') + '/' + dObj.getFullYear();
      var dayName = !isNaN(dObj) ? dayOfWeekArr[dObj.getDay()] : '';
      var headerTitle = dayName ? dayName + ', Ngày ' + dateFormatted : 'Ngày ' + dateFormatted;
      var dateTag = dateStr === ref.todayStr
        ? '<span style="background:#dcfce7; color:#15803d; font-size:11px; font-weight:800; padding:2px 8px; border-radius:10px; margin-left:6px; border:1px solid #86efac;">Hôm nay</span>'
        : (dateStr === ref.yesterdayStr ? '<span style="background:#e0f2fe; color:#0369a1; font-size:11px; font-weight:800; padding:2px 8px; border-radius:10px; margin-left:6px; border:1px solid #7dd3fc;">Hôm qua</span>' : '');
      var dayGrouped = grp ? grp.groupCareLogs(dayLogs) : dayLogs;

      html += '<tr class="date-group-header-row" style="background: linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%); border-top: 2px solid #cbd5e1; border-bottom: 1.5px solid #e2e8f0;">' +
        '<td colspan="6" style="padding: 10px 16px; font-weight: 800; font-size: 13px; color: #0f172a;">' +
        '<div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px;">' +
        '<div style="display: flex; align-items: center; gap: 8px;"><i data-lucide="calendar-days" class="lucide-sm" style="color: #059669; font-size: 15px;"></i><span class="tabular-nums" style="font-size: 13.5px; font-weight: 900; color: #0f172a;">' + headerTitle + '</span>' + dateTag + '</div>' +
        '<div style="font-size: 12px; color: #64748b; font-weight: 700;"><span class="badge tabular-nums" style="background: #ffffff; border: 1px solid #cbd5e1; color: #334155; font-size: 11.5px; padding: 2px 8px; border-radius: 12px;">' + dayGrouped.length + ' nhóm hoạt động (' + dayLogs.length + ' lượt ghi)</span></div>' +
        '</div></td></tr>';

      dayGrouped.forEach(function (l) {
        var times = Array.isArray(l.timesList) && l.timesList.length ? l.timesList : (l.details && l.details.time ? String(l.details.time).split(',').map(function (t) { return t.trim(); }).filter(Boolean) : []);
        if (!times.length) {
          var td = new Date(l.log_date || l.created_at);
          if (!isNaN(td)) times.push(td.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }));
        }
        var timeChips = times.length ? times.map(function (t) {
          return '<span class="log-time-chip tabular-nums" style="display:inline-flex; align-items:center; gap:3px; background:#ffffff; color:#0f172a; border:1px solid #cbd5e1; border-radius:6px; padding:2px 6px; font-family:monospace; font-size:11.5px; font-weight:700;"><i data-lucide="clock" class="lucide-sm" style="color:#059669; font-size:10px;"></i>' + esc(t) + '</span>';
        }).join(' ') : '<span style="color:#94a3b8; font-size:12px;">Trong ngày</span>';
        var targetDisplay = l.targetDisplay || (l.plant_id ? 'Cây #' + (l.tree_code || l.plant_id) : 'Toàn vườn');
        var farmName = l.farm_name ? ' (' + esc(l.farm_name) + ')' : '';
        var meta = fmt ? fmt.getBadgeMeta(l.log_type) : { tblBadgeClass: 'badge-green', tblIcon: 'leaf' };
        var det = fmt ? fmt.buildLogDetailsHtml(l, { esc: esc, mode: 'table', isFinanceRedacted: !!d.isFinanceRedacted }) : { detailsStr: esc(l.note || ''), auditDeltaHtml: '' };
        var mediaHtml = fmt ? fmt.extractMediaHtml(l, d.buildMediaThumbnailsHtml, 32) : '';
        var isDis = l.log_type === 'Bệnh cây' || l.isDiseaseLog;

        html += '<tr style="border-bottom: 1px solid var(--gray-200); ' + (isDis ? 'background: #fff5f5;' : 'background: #ffffff;') + '">' +
          '<td data-label="Thời gian" style="vertical-align: middle; padding: 12px 14px;"><div style="display: flex; flex-wrap: wrap; gap: 4px; align-items: center;">' + timeChips + '</div></td>' +
          '<td data-label="Cây trồng" style="vertical-align: middle; padding: 12px 14px; white-space: nowrap;"><strong style="color: ' + (isDis ? '#dc2626' : '#0f172a') + '; font-size: 13.5px; display: flex; align-items: center; gap: 6px;"><i data-lucide="trees" class="lucide-sm" style="color: ' + (isDis ? '#ef4444' : '#10b981') + '; font-size: 12px;"></i><span>' + esc(targetDisplay) + '</span></strong>' + (farmName ? '<span style="font-size: 11px; color: #64748b; display: block; margin-top: 2px;">' + esc(farmName) + '</span>' : '') + '</td>' +
          '<td data-label="Hoạt động" style="vertical-align: middle; padding: 12px 14px; white-space: nowrap;"><span class="badge ' + meta.tblBadgeClass + '" style="font-size: 11px; font-weight: 700; display: inline-flex; align-items: center; gap: 5px; padding: 4px 10px; border-radius: 20px;"><i data-lucide="' + meta.tblIcon + '" class="lucide-xs"></i> ' + esc(l.log_type) + '</span>' + (l.occurrenceCount > 1 ? '<span class="badge tabular-nums" data-ux-tooltip="Gom nhóm ' + l.occurrenceCount + ' lượt trong cùng ngày" style="font-size: 10px; font-weight: 800; background: #e0f2fe; color: #0284c7; border: 1px solid #bae6fd; padding: 2px 6px; border-radius: 10px; margin-left: 4px;"><i data-lucide="layers" class="lucide-sm" style="font-size: 9px;"></i> ' + l.occurrenceCount + ' lượt</span>' : '') + '</td>' +
          '<td data-label="Chi tiết / Ghi chú" style="vertical-align: middle; padding: 12px 14px; font-size: 13px; color: #334155; line-height: 1.5;"><div>' + (det.detailsStr || 'Đã hoàn thành công việc theo quy trình chuẩn.') + '</div>' + (det.auditDeltaHtml || '') + (mediaHtml ? '<div style="margin-top: 4px;">' + mediaHtml + '</div>' : '') + '</td>' +
          '<td data-label="Người thực hiện" style="vertical-align: middle; padding: 12px 14px; white-space: nowrap; font-size: 12.5px; color: #475569;"><div style="display: flex; align-items: center; gap: 6px;"><i data-lucide="user" class="lucide-sm" style="color: #94a3b8; font-size: 11px;"></i><span style="font-weight: 600; color: #334155;">' + esc(l.creator_name || 'Nông hộ') + '</span></div></td>' +
          '<td data-label="Thao tác" style="vertical-align: middle; padding: 12px 14px; text-align: right; white-space: nowrap;"><div class="log-action-btns" style="display: inline-flex; align-items: center; gap: 6px; justify-content: flex-end;">' +
            '<button type="button" class="btn btn-secondary btn-xs" data-log-action="edit" data-log-id="' + l.id + '" data-plant-id="' + (l.plant_id || '') + '" data-tree-code="' + esc(l.tree_code || '') + '" data-plant-type="' + esc(l.plant_type || '') + '" data-ux-tooltip="Chỉnh sửa nhật ký" style="padding: 4px 10px; font-size: 11.5px; font-weight: 700; border-radius: 6px;"><i data-lucide="edit-3" class="lucide-sm"></i> Sửa</button>' +
            '<button type="button" class="btn btn-danger btn-xs" data-log-action="delete" data-log-id="' + l.id + '" data-ux-tooltip="Xóa mềm nhật ký" style="padding: 4px 10px; font-size: 11.5px; font-weight: 700; border-radius: 6px;"><i data-lucide="trash-2" class="lucide-sm"></i> Xóa</button>' +
          '</div></td></tr>';
      });
    });

    tbody.innerHTML = html;
    bindTableEvents(tbody);
    if (root.LucianTooltip076 && typeof root.LucianTooltip076.init === 'function') root.LucianTooltip076.init(tbody);
    if (root.lucide && typeof root.lucide.createIcons === 'function') root.lucide.createIcons();
  }

  root.PBLogsDayTable = { groupCareLogsByDay: groupCareLogsByDay, renderUserLogsTable: renderUserLogsTable };
})(typeof window !== 'undefined' ? window : globalThis);
