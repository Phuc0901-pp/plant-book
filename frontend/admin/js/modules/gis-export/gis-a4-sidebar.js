(function (root) {
  function getEsc() {
    return (root.PBAdminGisExportUtils && root.PBAdminGisExportUtils.esc) || function (s) { return String(s || ''); };
  }

  function renderRightSidebarHtml(ctx) {
    var minEle = ctx.minEle;
    var maxEle = ctx.maxEle;
    var areaHa = (ctx.areaSqM / 10000).toFixed(2);
    var q25 = Math.round(minEle + (maxEle - minEle) * 0.25);
    var q50 = Math.round(minEle + (maxEle - minEle) * 0.5);
    var q75 = Math.round(minEle + (maxEle - minEle) * 0.75);

    return (
      '<div style="width:250px;flex:none;display:flex;flex-direction:column;gap:5px;">' +
        '<div style="border:1.5px solid #000;border-radius:4px;padding:5px 7px;background:#fff;">' +
          '<div style="font-weight:800;font-size:10px;color:#15803d;border-bottom:1px solid #cbd5e1;padding-bottom:2px;margin-bottom:4px;text-transform:uppercase;display:flex;align-items:center;gap:4px;">' +
            '<i data-lucide="leaf" class="lucide-sm"></i> THỐNG KÊ TRANG TRẠI' +
          '</div>' +
          '<table style="width:100%;font-size:9.5px;border-collapse:collapse;">' +
            '<tr><td style="padding:2px 0;color:#475569;width:45%;">Diện tích trang trại:</td>' +
              '<td style="padding:2px 0;text-align:right;"><input type="text" class="a4-edit-field tabular-nums" value="' + ctx.areaSqM.toLocaleString('vi-VN') + ' m² (' + areaHa + ' ha)" style="font-size:9.5px;font-weight:900;color:#15803d;width:100%;text-align:right;"></td></tr>' +
            '<tr><td style="padding:2px 0;color:#475569;width:45%;">Chu vi ranh giới:</td>' +
              '<td style="padding:2px 0;text-align:right;"><input type="text" class="a4-edit-field tabular-nums" value="' + ctx.perimeter.toLocaleString('vi-VN') + ' m" style="font-size:9.5px;font-weight:900;color:#0f172a;width:100%;text-align:right;"></td></tr>' +
          '</table>' +
        '</div>' +
        '<div style="border:1.5px solid #000;border-radius:4px;padding:5px 7px;background:#fff;">' +
          '<table style="width:100%;font-size:9.5px;border-collapse:collapse;">' +
            '<tr><td style="padding:2px 0;color:#475569;width:45%;">Chênh lệch cao độ:</td>' +
              '<td style="padding:2px 0;text-align:right;"><input type="text" class="a4-edit-field tabular-nums" value="' + minEle + ' m — ' + maxEle + ' m (Δ ' + (maxEle - minEle) + ' m)" style="font-size:9px;font-weight:800;color:#ea580c;width:100%;text-align:right;"></td></tr>' +
            '<tr><td style="padding:2px 0;color:#dc2626;font-weight:700;width:45%;"><i data-lucide="alert-triangle" class="lucide-sm"></i> Kích thước sai số:</td>' +
              '<td style="padding:2px 0;text-align:right;"><input type="text" class="a4-edit-field tabular-nums" value="± 3 %" style="font-size:9.5px;font-weight:900;color:#dc2626;width:100%;text-align:right;"></td></tr>' +
          '</table>' +
        '</div>' +
        '<div style="border:1.5px solid #000;border-radius:4px;padding:4px 6px;background:#fff;">' +
          '<div style="font-weight:800;font-size:9px;color:#0f172a;border-bottom:1px solid #cbd5e1;padding-bottom:2px;margin-bottom:3px;text-transform:uppercase;display:flex;align-items:center;gap:4px;">' +
            '<i data-lucide="layers" class="lucide-sm" style="color:#2563eb;"></i> CHÚ GIẢI CAO ĐỘ (TÌM/BẬC)' +
          '</div>' +
          '<div style="height:9px;width:100%;border-radius:2px;background:linear-gradient(to right,#000080,#0066ff,#00ff99,#ffff00,#ff6600,#800000);border:1px solid #94a3b8;margin-bottom:2px;"></div>' +
          '<div class="tabular-nums" style="display:flex;justify-content:space-between;align-items:center;font-size:8.5px;font-weight:700;gap:1px;">' +
            '<input type="text" class="a4-edit-field tabular-nums" value="' + minEle + 'm" style="font-size:8.5px;font-weight:900;color:#000;width:40px;text-align:center;">' +
            '<input type="text" class="a4-edit-field tabular-nums" value="' + q25 + 'm" style="font-size:8.5px;font-weight:900;color:#000;width:40px;text-align:center;">' +
            '<input type="text" class="a4-edit-field tabular-nums" value="' + q50 + 'm" style="font-size:8.5px;font-weight:900;color:#000;width:40px;text-align:center;">' +
            '<input type="text" class="a4-edit-field tabular-nums" value="' + q75 + 'm" style="font-size:8.5px;font-weight:900;color:#000;width:40px;text-align:center;">' +
            '<input type="text" class="a4-edit-field tabular-nums" value="' + maxEle + 'm" style="font-size:8.5px;font-weight:900;color:#000;width:40px;text-align:center;">' +
          '</div>' +
        '</div>' +
        '<div style="flex:1;border:1.5px solid #000;border-radius:4px;padding:5px 7px;background:#fff;overflow-y:auto;">' +
          '<div style="font-weight:800;font-size:9.5px;color:#1e293b;border-bottom:1px solid #cbd5e1;padding-bottom:2px;margin-bottom:3px;text-transform:uppercase;display:flex;align-items:center;gap:4px;">' +
            '<i data-lucide="ruler" class="lucide-sm"></i> CHIỀU DÀI CÁC CẠNH RANH GIỚI' +
          '</div>' +
          '<table style="width:100%;font-size:9px;border-collapse:collapse;">' +
            '<thead><tr style="background:#f1f5f9;text-align:left;border-bottom:1px solid #cbd5e1;">' +
              '<th style="padding:2.5px 3px;width:45%;">ĐOẠN CẠNH</th>' +
              '<th style="padding:2.5px 3px;text-align:right;width:55%;">CHIỀU DÀI (m)</th>' +
            '</tr></thead>' +
            '<tbody>' + ctx.edgeRowsHtml + '</tbody>' +
          '</table>' +
        '</div>' +
        '<div style="border:1.5px solid #000;border-radius:4px;padding:4px 6px;background:#fff;font-size:9px;">' +
          '<div style="font-weight:800;font-size:8.5px;color:#475569;border-bottom:1px solid #cbd5e1;padding-bottom:2px;margin-bottom:3px;text-transform:uppercase;display:flex;align-items:center;justify-content:space-between;">' +
            '<span><i data-lucide="clipboard-check" class="lucide-sm" style="color:#ea580c;"></i> CHÚ GIẢI VỊ TRÍ & CHẤM ĐIỂM</span>' +
            '<small style="color:#94a3b8;font-weight:600;text-transform:none;">(Đồng bộ)</small>' +
          '</div>' +
          '<table style="width:100%;border-collapse:collapse;" id="a4-legend-custom-table-body"></table>' +
        '</div>' +
      '</div>'
    );
  }

  function renderBottomTitleBlockHtml(ctx) {
    var esc = getEsc();
    return (
      '<div style="border:1.5px solid #000;background:#fff;">' +
        '<table style="width:100%;border-collapse:collapse;font-size:10px;">' +
          '<tr>' +
            '<td style="width:40%;border-right:1.5px solid #000;padding:6px 10px;vertical-align:middle;">' +
              '<div style="font-size:8.5px;color:#64748b;font-weight:700;text-transform:uppercase;display:flex;align-items:center;gap:5px;"><i data-lucide="user-check" class="lucide-sm" style="color:#15803d;"></i> NGƯỜI THỰC HIỆN</div>' +
              '<input type="text" id="a4-input-performer-name" class="a4-edit-field" value="' + esc(ctx.performerName || 'Phạm Hoàng Phúc') + '" style="font-size:11.5px;font-weight:900;color:#0f172a;width:95%;margin-top:2px;">' +
            '</td>' +
            '<td style="width:35%;border-right:1.5px solid #000;padding:6px 10px;vertical-align:middle;">' +
              '<div style="font-size:8.5px;color:#64748b;font-weight:700;text-transform:uppercase;display:flex;align-items:center;gap:5px;"><i data-lucide="calendar-days" class="lucide-sm" style="color:#2563eb;"></i> NGÀY XUẤT</div>' +
              '<input type="text" id="a4-input-export-date" class="a4-edit-field tabular-nums" value="' + esc(ctx.exportDate) + '" style="font-size:11.5px;font-weight:900;color:#0f172a;width:95%;margin-top:2px;">' +
            '</td>' +
            '<td style="width:25%;padding:6px 10px;vertical-align:middle;">' +
              '<div style="font-size:8.5px;color:#64748b;font-weight:700;text-transform:uppercase;display:flex;align-items:center;gap:5px;"><i data-lucide="ruler" class="lucide-sm" style="color:#d97706;"></i> TỶ LỆ</div>' +
              '<input type="text" id="a4-input-scale-val" class="a4-edit-field tabular-nums" value="1 : 1" style="font-size:11.5px;font-weight:900;color:#0f172a;width:95%;margin-top:2px;">' +
            '</td>' +
          '</tr>' +
        '</table>' +
      '</div>'
    );
  }

  root.PBAdminGisExportA4Sidebar = {
    renderRightSidebarHtml: renderRightSidebarHtml,
    renderBottomTitleBlockHtml: renderBottomTitleBlockHtml
  };
})(typeof window !== 'undefined' ? window : globalThis);
