(function (root) {
  function getStyleBlock() {
    return (
      '<style>' +
        '.a4-edit-field{border:1px dashed #cbd5e1!important;background:#f8fafc!important;padding:1px 4px!important;border-radius:4px!important;font-family:inherit!important;color:inherit!important;box-sizing:border-box!important;transition:all 0.2s ease!important;}' +
        '.a4-edit-field:hover{border-color:#3b82f6!important;background:#fff!important;}' +
        '.a4-edit-field:focus{border-color:#2563eb!important;background:#fff!important;outline:none!important;box-shadow:0 0 0 2px rgba(37,99,235,0.25)!important;}' +
        '.a4-print-mode .a4-edit-field{border:none!important;background:transparent!important;padding:0!important;box-shadow:none!important;appearance:none!important;-webkit-appearance:none!important;}' +
        '@media print{@page{size:A4 landscape;margin:0;}body{margin:0;}#farm-a4-export-modal{position:static;background:none;padding:0;overflow:visible;}#a4-drawing-paper{box-shadow:none!important;}}' +
      '</style>'
    );
  }

  function getToolbarHtml() {
    return (
      '<div style="width:100%;max-width:1120px;display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;color:#fff;background:rgba(30,41,59,0.95);padding:10px 18px;border-radius:10px;border:1px solid rgba(255,255,255,0.15);box-shadow:0 4px 20px rgba(0,0,0,0.5);flex-wrap:wrap;gap:8px;">' +
        '<div style="display:flex;align-items:center;gap:10px;">' +
          '<i data-lucide="compass" class="lucide-sm" style="font-size:22px;color:#4ade80;"></i>' +
          '<div><h3 style="font-size:15px;font-weight:800;margin:0;color:#4ade80;">HỒ SƠ BẢN VẼ KỸ THUẬT A4 CHUẨN TỶ LỆ (CAD VECTOR HD)</h3>' +
            '<p style="font-size:11.5px;color:#94a3b8;margin:0;">Bản đồ vector &amp; vệ tinh sắc nét 100% khi zoom | Nhấp trực tiếp vào ô chữ/số để tùy chỉnh</p></div>' +
        '</div>' +
        '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">' +
          '<button id="btn-toggle-cutout-circle" type="button" data-ux-tooltip="Bật hoặc Tắt khung vòng tròn chi tiết mặt cắt A-A" style="background:#0284c7;color:#fff;border:none;padding:7px 14px;border-radius:6px;font-weight:700;font-size:12.5px;cursor:pointer;display:flex;align-items:center;gap:6px;box-shadow:0 2px 8px rgba(2,132,199,0.4);transition:all 0.2s ease;"><i data-lucide="circle-dot" class="lucide-sm"></i> Khung Chi Tiết A-A: BẬT</button>' +
          '<button id="btn-add-a4-point" type="button" data-ux-tooltip="Chấm điểm & Gõ chữ trực tiếp lên bản vẽ" style="background:#ea580c;color:#fff;border:none;padding:7px 14px;border-radius:6px;font-weight:700;font-size:12.5px;cursor:pointer;display:flex;align-items:center;gap:6px;box-shadow:0 2px 8px rgba(234,88,12,0.4);"><i data-lucide="map-pin" class="lucide-sm"></i> + Chấm điểm / Gõ Text</button>' +
          '<button id="btn-do-print-a4" type="button" data-ux-tooltip="Mở hộp thoại in bản vẽ A4 ngang" style="background:#3b82f6;color:#fff;border:none;padding:7px 15px;border-radius:6px;font-weight:700;font-size:12.5px;cursor:pointer;display:flex;align-items:center;gap:6px;box-shadow:0 2px 8px rgba(59,130,246,0.4);"><i data-lucide="printer" class="lucide-sm"></i> In bản vẽ (Print)</button>' +
          '<button id="btn-download-pdf-a4" type="button" data-ux-tooltip="Xuất file PDF chuẩn A4 nằm ngang" style="background:#16a34a;color:#fff;border:none;padding:7px 16px;border-radius:6px;font-weight:700;font-size:12.5px;cursor:pointer;display:flex;align-items:center;gap:6px;box-shadow:0 2px 8px rgba(22,163,74,0.4);"><i data-lucide="file-text" class="lucide-sm"></i> Tải PDF (A4 Nằm Ngang)</button>' +
          '<button id="btn-close-a4-modal" type="button" data-ux-tooltip="Đóng cửa sổ xuất bản vẽ" style="background:rgba(255,255,255,0.15);color:#fff;border:none;padding:7px 12px;border-radius:6px;font-weight:700;font-size:12.5px;cursor:pointer;">✕ Đóng</button>' +
        '</div>' +
      '</div>'
    );
  }

  function getHeaderHtml(ctx, esc) {
    return (
      '<div style="border-bottom:2px solid #000;padding-bottom:5px;margin-bottom:5px;">' +
        '<div style="display:flex;justify-content:space-between;align-items:flex-start;">' +
          '<div style="display:flex;align-items:center;gap:12px;flex:1;">' +
            '<img id="a4-company-logo" src="https://tanbaoagtech.com/wp-content/uploads/2021/04/logo-tanbao.png" style="height:38px;">' +
            '<div style="flex:1;">' +
              '<input type="text" id="a4-input-company-name" class="a4-edit-field" value="CÔNG TY TNHH CÔNG NGHỆ NÔNG NGHIỆP TÂN BẢO SÀI GÒN" style="font-size:15px;font-weight:900;color:#064e3b;width:100%;text-transform:uppercase;letter-spacing:0.3px;">' +
              '<input type="text" id="a4-input-doc-subtitle" class="a4-edit-field" value="HỒ SƠ BẢN VẼ KỸ THUẬT ĐỊA HÌNH, RANH GIỚI & KÍCH THƯỚC CHI TIẾT" style="font-size:10.5px;font-weight:800;color:#334155;width:100%;margin-top:2px;">' +
            '</div>' +
          '</div>' +
          '<div style="text-align:right;">' +
            '<input type="text" id="a4-input-doc-type" class="a4-edit-field" value="BẢN VẼ A4 CHUẨN TỶ LỆ" style="font-size:12.5px;font-weight:900;color:#0f172a;text-transform:uppercase;text-align:right;width:190px;">' +
            '<div style="font-size:10.5px;color:#475569;margin-top:2px;display:flex;align-items:center;justify-content:flex-end;gap:4px;">' +
              '<span>Mã Hồ Sơ:</span>' +
              '<input type="text" id="a4-input-doc-code" class="a4-edit-field tabular-nums" value="TBSGAgTech - KH2601002" style="font-size:10.5px;font-weight:800;color:#0f172a;width:180px;text-align:right;">' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div style="display:flex;justify-content:flex-start;gap:50px;font-size:11.5px;font-weight:700;margin-top:5px;padding:3px 8px;background:#f8fafc;border-radius:4px;border:1px solid #e2e8f0;">' +
          '<div style="display:flex;align-items:center;gap:6px;"><i data-lucide="home" class="lucide-sm" style="color:#15803d;"></i> Tên trang trại:<input type="text" id="a4-input-farm-name" class="a4-edit-field" value="' + esc(ctx.farmName) + '" style="font-size:11.5px;font-weight:800;color:#15803d;width:220px;"></div>' +
          '<div style="display:flex;align-items:center;gap:6px;"><i data-lucide="user-check" class="lucide-sm" style="color:#2563eb;"></i> Khách hàng:<input type="text" id="a4-input-owner-name" class="a4-edit-field" value="' + esc(ctx.ownerName) + '" style="font-size:11.5px;font-weight:800;color:#15803d;width:220px;"></div>' +
        '</div>' +
      '</div>'
    );
  }

  function getMapAreaHtml(ctx) {
    var midEle = Math.round((ctx.maxEle + ctx.minEle) / 2);
    return (
      '<div style="flex:1;display:flex;flex-direction:column;gap:5px;overflow:hidden;">' +
        '<div id="a4-map-frame" style="flex:1;border:1.5px solid #000;position:relative;overflow:hidden;border-radius:4px;background:#1e293b;">' +
          '<div id="a4-live-map-viewport" style="width:100%;height:100%;position:absolute;top:0;left:0;border-radius:4px;overflow:hidden;"></div>' +
          '<div id="a4-custom-points-layer" style="position:absolute;top:0;left:0;width:100%;height:100%;pointer-events:none;z-index:20;"></div>' +
          '<div style="position:absolute;top:8px;right:8px;display:flex;flex-direction:column;gap:4px;z-index:25;">' +
            '<button id="btn-a4-main-zoom-in" type="button" data-ux-tooltip="Phóng to Bản đồ chính" style="background:#fff;color:#0f172a;border:1.5px solid #000;border-radius:4px;width:28px;height:28px;font-size:15px;font-weight:900;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,0.3);cursor:pointer;">+</button>' +
            '<button id="btn-a4-main-zoom-out" type="button" data-ux-tooltip="Thu nhỏ Bản đồ chính" style="background:#fff;color:#0f172a;border:1.5px solid #000;border-radius:4px;width:28px;height:28px;font-size:15px;font-weight:900;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,0.3);cursor:pointer;">-</button>' +
            '<button id="btn-a4-main-zoom-reset" type="button" data-ux-tooltip="Đặt lại vị trí ban đầu" style="background:#fff;color:#0f172a;border:1.5px solid #000;border-radius:4px;width:28px;height:28px;font-size:12px;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,0.3);cursor:pointer;"><i data-lucide="rotate-ccw" class="lucide-sm"></i></button>' +
          '</div>' +
          '<div style="position:absolute;top:8px;left:8px;background:rgba(255,255,255,0.92);color:#0f172a;padding:3px 8px;border-radius:4px;border:1px solid #000;font-weight:800;font-size:9.5px;box-shadow:0 2px 6px rgba(0,0,0,0.2);display:flex;align-items:center;gap:4px;z-index:22;"><i data-lucide="compass" class="lucide-sm" style="color:#0f172a;font-size:11px;"></i> HƯỚNG BẮC (N)</div>' +
          '<div style="position:absolute;bottom:8px;right:8px;background:#fff;color:#0f172a;padding:5px 8px;border-radius:5px;border:1.5px solid #000;font-size:9.5px;display:flex;flex-direction:column;align-items:center;gap:3px;z-index:22;box-shadow:0 2px 8px rgba(0,0,0,0.35);">' +
            '<div style="font-size:8.5px;font-weight:800;color:#0f172a;">CAO ĐỘ (1M)</div>' +
            '<div style="display:flex;align-items:center;gap:6px;">' +
              '<div style="width:8px;height:65px;border-radius:2px;background:linear-gradient(to top,#000080,#0066ff,#00ff99,#ffff00,#ff6600,#800000);border:1px solid #000;"></div>' +
              '<div class="tabular-nums" style="display:flex;flex-direction:column;justify-content:space-between;height:65px;font-weight:800;font-size:9px;">' +
                '<input type="text" class="a4-edit-field tabular-nums" value="' + ctx.maxEle + ' m" style="font-size:8.5px;font-weight:900;color:#000;width:52px;text-align:right;">' +
                '<input type="text" class="a4-edit-field tabular-nums" value="' + midEle + ' m" style="font-size:8.5px;font-weight:900;color:#000;width:52px;text-align:right;">' +
                '<input type="text" class="a4-edit-field tabular-nums" value="' + ctx.minEle + ' m" style="font-size:8.5px;font-weight:900;color:#000;width:52px;text-align:right;">' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div id="a4-cutout-circle" style="position:absolute;bottom:12px;left:12px;width:125px;height:125px;border-radius:50%;border:3px solid #ef4444;box-shadow:0 6px 20px rgba(0,0,0,0.5);background:#0f172a;user-select:none;z-index:24;display:block;">' +
            '<div id="a4-cutout-frame-handle" data-ux-tooltip="Nhấp giữ để kéo di chuyển vị trí khung" style="position:absolute;top:-13px;left:50%;transform:translateX(-50%);background:#ef4444;color:#fff;font-size:8.5px;font-weight:800;padding:2px 8px;border-radius:12px;cursor:grab;z-index:30;box-shadow:0 2px 6px rgba(0,0,0,0.4);white-space:nowrap;display:flex;align-items:center;gap:4px;"><i data-lucide="move" class="lucide-sm"></i> Vị trí khung<span id="btn-close-cutout-x" data-ux-tooltip="Tắt khung chi tiết này" style="margin-left:4px;cursor:pointer;font-weight:900;background:rgba(0,0,0,0.3);width:13px;height:13px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-size:9.5px;">✕</span></div>' +
            '<div id="a4-cutout-viewport" style="width:100%;height:100%;border-radius:50%;overflow:hidden;position:relative;background:#022c22;">' +
              '<div id="a4-cutout-map-container" style="width:100%;height:100%;position:absolute;top:0;left:0;"></div>' +
              '<input type="text" id="a4-cutout-title-input" class="a4-edit-field" value="A-A" style="position:absolute;top:8px;left:50%;transform:translateX(-50%);background:rgba(255,255,255,0.95);color:#000;font-size:10px;font-weight:900;padding:1px 6px;border-radius:10px;border:1.5px solid #ef4444;width:44px;text-align:center;cursor:pointer;z-index:25;">' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div style="display:flex;justify-content:space-around;align-items:center;padding:4px 8px;background:#fff;border:1.5px solid #000;border-radius:4px;font-size:9.5px;font-weight:700;color:#1e293b;">' +
          '<span style="display:flex;align-items:center;gap:4px;"><span style="display:inline-block;width:11px;height:11px;border-radius:50%;background:#ef4444;border:1px solid #fff;"></span> <strong style="color:#ef4444;">A-' + ctx.lastVertexLabel + '</strong> Mốc ranh giới</span>' +
          '<span style="display:flex;align-items:center;gap:4px;"><i data-lucide="move-horizontal" class="lucide-sm" style="color:#0284c7;"></i> Chiều dài cạnh</span>' +
          '<span style="display:flex;align-items:center;gap:4px;"><span style="display:inline-block;width:11px;height:11px;border-radius:50%;background:#ef4444;color:#fff;text-align:center;font-size:7.5px;font-weight:900;line-height:11px;">1</span> Vị trí khu vực</span>' +
          '<span style="display:flex;align-items:center;gap:4px;"><span style="display:inline-block;width:11px;height:9px;background:rgba(16,185,129,0.35);border:1px solid #10b981;"></span> Diện tích trang trại</span>' +
        '</div>' +
      '</div>'
    );
  }

  function createA4ModalElement(ctx, alertItems) {
    var utils = root.PBAdminGisExportUtils || {};
    var sidebar = root.PBAdminGisExportA4Sidebar;
    var esc = utils.esc || function (s) { return String(s || ''); };
    var existing = document.getElementById('farm-a4-export-modal');
    if (existing) existing.remove();
    var modal = document.createElement('div');
    modal.id = 'farm-a4-export-modal';
    modal.style.cssText = 'position:fixed;top:0;left:0;width:100vw;height:100vh;background:rgba(15,23,42,0.85);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);z-index:99999;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;padding:20px;box-sizing:border-box;overflow-y:auto;';
    modal.innerHTML =
      getStyleBlock() +
      getToolbarHtml() +
      '<div id="a4-export-alert-host" style="width:100%;max-width:1120px;margin-bottom:10px;"></div>' +
      '<div id="a4-drawing-paper" style="width:297mm;min-height:210mm;background:#fff;color:#0f172a;box-shadow:0 10px 40px rgba(0,0,0,0.6);border-radius:4px;padding:7mm;box-sizing:border-box;display:flex;flex-direction:column;justify-content:space-between;border:2px solid #000;font-family:\'Segoe UI\',Roboto,Helvetica,Arial,sans-serif;">' +
        getHeaderHtml(ctx, esc) +
        '<div style="display:flex;gap:8px;flex:1;overflow:hidden;margin-bottom:5px;">' +
          getMapAreaHtml(ctx) +
          (sidebar ? sidebar.renderRightSidebarHtml(ctx) : '') +
        '</div>' +
        (sidebar ? sidebar.renderBottomTitleBlockHtml(ctx) : '') +
      '</div>';
    document.body.appendChild(modal);

    var logoImg = document.getElementById('a4-company-logo');
    if (logoImg) {
      logoImg.addEventListener('error', function () {
        if (logoImg.dataset.fallbackApplied === '1') return;
        logoImg.dataset.fallbackApplied = '1';
        logoImg.src = '/assets/logo.png';
      });
    }
    var alertHost = document.getElementById('a4-export-alert-host');
    if (alertHost && typeof utils.mountAlert === 'function') {
      utils.mountAlert(alertHost, alertItems || [], {
        title: 'Kiểm định hồ sơ bản vẽ A4',
        emptyTitle: 'Sẵn sàng xuất bản vẽ',
        showAgain: false
      });
    }
    if (typeof utils.initTooltips === 'function') utils.initTooltips(modal);
    if (typeof utils.refreshIcons === 'function') utils.refreshIcons();
    return modal;
  }

  root.PBAdminGisExportA4Template = {
    createA4ModalElement: createA4ModalElement
  };
})(typeof window !== 'undefined' ? window : globalThis);
