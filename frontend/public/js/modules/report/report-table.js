(function (root) {
  function buildLogMediaHtml(log, esc) {
    var mediaUrls = (log.media_urls && Array.isArray(log.media_urls)) ? log.media_urls : [];
    if (mediaUrls.length === 0) return '';
    var imgHtmls = [];
    var videoHtmls = [];
    mediaUrls.forEach(function (m) {
      var url = m.url || m;
      var isVideo = (m.type === 'video') || /\.(mp4|mov|avi|mkv|webm)/i.test(url);
      if (isVideo) {
        videoHtmls.push('<div class="video-link-item"><span style="color: #e53e3e;">▶</span><a href="' + esc(url) + '" target="_blank">Xem video thực địa</a></div>');
      } else {
        imgHtmls.push('<img src="' + esc(url) + '" class="media-thumb" onclick="window.open(\'' + esc(url) + '\', \'_blank\')">');
      }
    });
    if (imgHtmls.length === 0 && videoHtmls.length === 0) return '';
    return '<div class="media-container">' + (imgHtmls.length > 0 ? '<div class="media-gallery">' + imgHtmls.join('') + '</div>' : '') + videoHtmls.join('') + '</div>';
  }

  function renderReportLogsTable(tableContainer, filteredLogs, plantData, resolvePhiBadgeHtml) {
    if (!tableContainer) return;
    if (!filteredLogs || filteredLogs.length === 0) {
      tableContainer.innerHTML = '<div class="no-data">Không có hoạt động canh tác nào khớp với khoảng thời gian và hạng mục đã chọn.</div>';
      return;
    }
    var h = root.PBReportHelpers || {};
    var ac = root.PBReportAuditChain || {};
    var esc = h.esc || function (v) { return String(v == null ? '' : v); };
    var formatDate = h.formatDate || function (d) { return String(d || '—'); };
    var formatTime = h.formatReportLogTime || function () { return ''; };
    var getOp = h.getReportOperatorName || function () { return 'Kỹ thuật viên trang trại'; };
    var getDet = ac.getLogDetailsText || function () { return ''; };

    var tableHtml = '<table><thead><tr>' +
      '<th style="width: 12%">Ngày / Giờ</th>' +
      '<th style="width: 14%">Hạng mục</th>' +
      '<th style="width: 34%">Chi tiết kỹ thuật / Vật tư / Kiểm toán</th>' +
      '<th style="width: 14%">Thiết bị &amp; Tuân thủ</th>' +
      '<th style="width: 14%">Ghi chú &amp; Minh chứng</th>' +
      '<th style="width: 12%">Người thực hiện</th>' +
      '</tr></thead><tbody>';

    filteredLogs.forEach(function (l, idx) {
      var detailsText = getDet(l);
      var timePart = formatTime(l);
      var mediaHtml = buildLogMediaHtml(l, esc);
      var equipParts = [];
      if (l.equipment_used) equipParts.push('<div>Thiết bị: <strong>' + esc(l.equipment_used) + '</strong></div>');
      if (l.batch_code) equipParts.push('<div class="font-mono">Lô: <strong>' + esc(l.batch_code) + '</strong></div>');
      if (typeof resolvePhiBadgeHtml === 'function') {
        equipParts.push(resolvePhiBadgeHtml(l, plantData));
      } else {
        equipParts.push('<span class="compliance-pill">Đạt Chuẩn</span>');
      }

      tableHtml += '<tr>' +
        '<td><div style="font-weight:700; color:#64748b; font-size:11px;">#' + (idx + 1) + '</div><strong>' + formatDate(l.log_date || l.created_at) + '</strong>' + (timePart ? '<div style="font-size:11px; color:#64748b;">' + esc(timePart) + '</div>' : '') + '</td>' +
        '<td><span class="log-type">' + esc(l.log_type) + '</span></td>' +
        '<td>' + (detailsText ? '<div style="font-weight: 500;">' + detailsText + '</div>' : '<span style="color:#94a3b8;">Theo quy trình chuẩn</span>') + '</td>' +
        '<td>' + equipParts.join('') + '</td>' +
        '<td>' + (l.note ? '<div class="log-note">' + esc(l.note) + '</div>' : '<span style="color:#94a3b8; font-size:11.5px;">Không có ghi chú</span>') + mediaHtml + '</td>' +
        '<td><strong>' + esc(getOp(l)) + '</strong></td>' +
        '</tr>';
    });

    tableHtml += '</tbody></table>';
    tableContainer.innerHTML = tableHtml;
  }

  root.PBReportTable = {
    buildLogMediaHtml: buildLogMediaHtml,
    renderReportLogsTable: renderReportLogsTable
  };
})(typeof window !== 'undefined' ? window : globalThis);
