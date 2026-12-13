(function (root) {
  function defaultEsc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function computeInvestmentCosts(logs) {
    var totalConsumable = 0;
    var totalFixed = 0;
    (Array.isArray(logs) ? logs : []).forEach(function (l) {
      var details = {};
      try {
        details = typeof l.details === 'string' ? JSON.parse(l.details) : (l.details || {});
      } catch (_) { details = {}; }
      var cost = parseFloat(details.cost || details.supply_cost || l.cost || 0);
      if (!isNaN(cost) && cost > 0) {
        if (['Bón phân', 'Phun thuốc'].indexOf(l.log_type) >= 0) totalConsumable += cost;
        else totalFixed += cost;
      }
    });
    return {
      totalConsumableCost: totalConsumable,
      totalFixedCost: totalFixed,
      totalInvestmentCost: totalConsumable + totalFixed
    };
  }

  function bindSummaryActions(box, handlers) {
    box.__pbSummaryHandlers = handlers;
    if (box.dataset && box.dataset.dbSummaryBound === '1') return;
    if (box.dataset) box.dataset.dbSummaryBound = '1';
    box.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('[data-action]') : null;
      if (!btn) return;
      var h = box.__pbSummaryHandlers || {};
      var act = btn.getAttribute('data-action');
      if (act === 'export-csv' && typeof h.onExportCsv === 'function') h.onExportCsv();
      else if (act === 'add-plant' && typeof h.onAddPlant === 'function') h.onAddPlant();
      else if (act === 'qr' && typeof h.onQr === 'function') h.onQr(Number(btn.getAttribute('data-plant-id')));
      else if (act === 'edit-plant' && typeof h.onEdit === 'function') h.onEdit(Number(btn.getAttribute('data-plant-id')));
      else if (act === 'delete-plant' && typeof h.onDelete === 'function') h.onDelete(Number(btn.getAttribute('data-plant-id')), btn.getAttribute('data-plant-name') || '');
    });
  }

  function makeCopyChip(text, title, esc) {
    return '<button type="button" class="u008" data-copy-text="' + esc(text) + '" title="' + esc(title) + '" style="margin-left:4px; border:1px solid rgba(255,255,255,0.3); background:rgba(255,255,255,0.16); color:#ffffff; border-radius:5px; padding:1px 6px; font-size:10px; font-weight:700; cursor:pointer; display:inline-flex; align-items:center; gap:3px;"><i data-lucide="copy" class="lucide-xs"></i><span>Copy</span></button>';
  }

  function renderFarmSummaryBox(opts) {
    var box = opts && opts.summaryBox;
    if (!box) return;
    var farm = opts.farm || null;
    var count = Number(opts.plantsCount) || 0;
    var totalCost = Number(opts.totalInvestmentCost) || 0;
    var esc = opts.esc || defaultEsc;
    bindSummaryActions(box, opts);
    box.style.display = 'block';
    box.innerHTML = '<div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:16px;">' +
      '<div>' +
      '<div style="font-size:11px; font-weight:800; text-transform:uppercase; letter-spacing:0.8px; opacity:0.85;"><i data-lucide="map" class="lucide-sm"></i> TỔNG HỢP CANH TÁC TOÀN TRANG TRẠI · ' + esc(farm ? farm.name : '') + '</div>' +
      '<div class="tabular-nums" style="font-size:20px; font-weight:800; margin-top:2px;">' + count + ' Cây Trồng Đang Hoạt Động</div>' +
      '<div style="font-size:12.5px; opacity:0.9; margin-top:2px;">Chủ hộ: <strong>' + esc(farm && farm.owner_name ? farm.owner_name : '—') + '</strong> · Diện tích: <strong class="tabular-nums">' + (farm && farm.area ? Math.round(farm.area).toLocaleString('vi-VN') + ' m²' : '—') + '</strong></div>' +
      '</div>' +
      '<div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center;">' +
      '<button type="button" data-action="export-csv" class="btn" style="background:#ecfdf5; color:#065f46; border:1px solid #86efac; border-radius:8px; font-weight:700; font-size:12px; padding:8px 14px; cursor:pointer;"><i data-lucide="file-spreadsheet" class="lucide-sm"></i> Xuất CSV ISO</button>' +
      '<button type="button" data-action="add-plant" class="btn" style="background:#ffffff; color:#064e3b; border:none; border-radius:8px; font-weight:700; font-size:12px; padding:8px 14px; cursor:pointer;"><i data-lucide="plus" class="lucide-sm"></i> Thêm cây mới</button>' +
      '<div style="background:rgba(255,255,255,0.15); backdrop-filter:blur(4px); padding:10px 16px; border-radius:12px; border:1px solid rgba(255,255,255,0.25); text-align:right;">' +
      '<div style="font-size:10.5px; text-transform:uppercase; opacity:0.85; font-weight:700;">TỔNG CHI PHÍ</div>' +
      '<div class="tabular-nums" style="font-size:18px; font-weight:800; color:#fde047; margin-top:2px;">' + (totalCost > 0 ? totalCost.toLocaleString('vi-VN') + ' đ' : '0 đ') + '</div>' +
      '</div></div></div>';
    if (root.lucide && typeof root.lucide.createIcons === 'function') root.lucide.createIcons();
  }

  function renderPlantSummaryBox(opts) {
    var box = opts && opts.summaryBox;
    var plant = opts && opts.plant;
    if (!box || !plant) return;
    var esc = opts.esc || defaultEsc;
    var totalCost = Number(opts.totalInvestmentCost) || 0;
    var pucCode = plant.farm_puc_code || 'VN-TB';
    var displayName = esc(plant.plant_type || 'Cây trồng');
    if (plant.plant_variety) {
      var cleanVar = esc(plant.plant_variety).replace(/^\((.*)\)$/, '$1');
      if (displayName.toLowerCase().indexOf(cleanVar.toLowerCase()) === -1) displayName += ' (' + cleanVar + ')';
    }
    var lotCode = pucCode + '-' + new Date().toISOString().slice(0, 10).replace(/-/g, '') + '-' + String(plant.tree_code || plant.id).replace(/[^a-zA-Z0-9]/g, '');
    var nfcBadge = plant.nfc_uid ? '<span style="background:rgba(0,0,0,0.18); border:1px solid rgba(255,255,255,0.15); padding:3px 9px; border-radius:6px; display:inline-flex; align-items:center; gap:5px; color:#ffffff;"><i data-lucide="nfc" class="lucide-xs" style="color:#a7f3d0;"></i> NFC: <strong class="tabular-nums" style="font-family:monospace;">' + esc(plant.nfc_uid) + '</strong>' + makeCopyChip(plant.nfc_uid, 'Sao chép NFC UID', esc) + '</span>' : '';
    bindSummaryActions(box, opts);
    box.style.display = 'block';
    box.innerHTML = '<div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:16px;">' +
      '<div style="flex:1; min-width:280px;">' +
      '<div style="display:flex; align-items:center; gap:8px; margin-bottom:6px;">' +
      '<span class="tabular-nums" style="background:rgba(255,255,255,0.18); border:1px solid rgba(255,255,255,0.3); border-radius:6px; padding:2px 8px; font-size:11px; font-weight:800; letter-spacing:0.6px; text-transform:uppercase; color:#d1fae5; display:inline-flex; align-items:center; gap:5px;"><i data-lucide="trees" class="lucide-xs"></i> HỒ SƠ CÂY #' + esc(plant.tree_code || plant.id) + '</span>' +
      '<span style="font-size:12px; color:#a7f3d0; font-weight:600;">· ' + esc(plant.farm_name || 'Trang trại') + '</span></div>' +
      '<h1 style="font-size:22px; font-weight:900; margin:0 0 8px 0; color:#ffffff; letter-spacing:-0.3px; line-height:1.25;">' + displayName + '</h1>' +
      '<div style="display:flex; flex-wrap:wrap; gap:8px; align-items:center; font-size:12px;">' +
      '<span style="background:rgba(0,0,0,0.18); border:1px solid rgba(255,255,255,0.15); padding:3px 9px; border-radius:6px; display:inline-flex; align-items:center; gap:5px; color:#ffffff;"><i data-lucide="map-pin" class="lucide-xs" style="color:#34d399;"></i> Vị trí: <strong>' + esc(plant.location || 'Chưa gán') + '</strong></span>' +
      '<span style="background:rgba(0,0,0,0.18); border:1px solid rgba(255,255,255,0.15); padding:3px 9px; border-radius:6px; display:inline-flex; align-items:center; gap:5px; color:#ffffff;"><i data-lucide="activity" class="lucide-xs" style="color:#6ee7b7;"></i> Sức khỏe: <strong style="color:#86efac;">' + esc(plant.health_status || 'Tốt') + '</strong></span>' +
      '<span style="background:rgba(0,0,0,0.18); border:1px solid rgba(255,255,255,0.15); padding:3px 9px; border-radius:6px; display:inline-flex; align-items:center; gap:5px; color:#ffffff;"><i data-lucide="calendar" class="lucide-xs" style="color:#fde047;"></i> Tuổi: <strong>' + esc(plant.plant_age || 'Chưa rõ') + '</strong></span>' +
      '<span style="background:rgba(0,0,0,0.18); border:1px solid rgba(255,255,255,0.15); padding:3px 9px; border-radius:6px; display:inline-flex; align-items:center; gap:5px; color:#ffffff;"><i data-lucide="qr-code" class="lucide-xs" style="color:#93c5fd;"></i> PUC: <strong style="font-family:monospace; color:#bfdbfe;">' + esc(pucCode) + '</strong>' + makeCopyChip(pucCode, 'Sao chép mã PUC', esc) + '</span>' +
      nfcBadge + '</div></div>' +
      '<div style="display:flex; flex-direction:column; align-items:flex-end; gap:10px;"><div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">' +
      '<button type="button" data-action="qr" data-plant-id="' + esc(plant.id) + '" class="btn" style="background:#ffffff; color:#064e3b; border:none; border-radius:8px; font-weight:800; font-size:12px; padding:7px 12px; display:inline-flex; align-items:center; gap:6px; cursor:pointer; box-shadow:0 2px 6px rgba(0,0,0,0.08);" title="In mã QR"><i data-lucide="qr-code" class="lucide-sm" style="color:#059669;"></i> In QR</button>' +
      '<button type="button" data-action="edit-plant" data-plant-id="' + esc(plant.id) + '" class="btn" style="background:#ffffff; color:#064e3b; border:none; border-radius:8px; font-weight:800; font-size:12px; padding:7px 12px; display:inline-flex; align-items:center; gap:6px; cursor:pointer; box-shadow:0 2px 6px rgba(0,0,0,0.08);" title="Chỉnh sửa cây"><i data-lucide="edit-3" class="lucide-sm" style="color:#059669;"></i> Sửa cây</button>' +
      '<button type="button" data-action="delete-plant" data-plant-id="' + esc(plant.id) + '" data-plant-name="' + esc(plant.plant_type || '') + '" class="btn" style="background:#fee2e2; color:#dc2626; border:1px solid #fecdd3; border-radius:8px; font-weight:800; font-size:12px; padding:7px 12px; display:inline-flex; align-items:center; gap:6px; cursor:pointer;" title="Xóa cây"><i data-lucide="trash-2" class="lucide-sm"></i> Xóa</button>' +
      '<div style="background:rgba(255,255,255,0.18); border:1.5px solid rgba(255,255,255,0.3); border-radius:10px; padding:6px 14px; text-align:right; display:flex; align-items:center; gap:8px; backdrop-filter:blur(6px);">' +
      '<div style="width:28px; height:28px; border-radius:6px; background:rgba(253,224,71,0.25); color:#fde047; display:flex; align-items:center; justify-content:center; font-size:14px;"><i data-lucide="coins" class="lucide-xs"></i></div>' +
      '<div><div style="font-size:9.5px; text-transform:uppercase; color:#d1fae5; font-weight:800; letter-spacing:0.5px;">TỔNG ĐẦU TƯ</div>' +
      '<div class="tabular-nums" style="font-size:15px; font-weight:900; color:#fef08a; line-height:1.1;">' + (totalCost > 0 ? totalCost.toLocaleString('vi-VN') + ' đ' : '0 đ') + '</div></div></div></div></div></div>' +
      '<div style="margin-top:14px; border-top:1px solid rgba(255,255,255,0.15); padding-top:12px; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px;">' +
      '<div style="background:rgba(16,185,129,0.25); border:1px solid rgba(110,231,183,0.4); padding:5px 12px; border-radius:20px; font-size:11.5px; font-weight:800; color:#ffffff; display:inline-flex; align-items:center; gap:7px;"><i data-lucide="shield-check" class="lucide-sm" style="color:#6ee7b7;"></i> TIÊU CHUẨN VIETGAP 100% · NHẬT KÝ TRUY XUẤT MINH BẠCH</div>' +
      '<div style="font-size:12px; color:#d1fae5; display:inline-flex; align-items:center; gap:6px;"><i data-lucide="scan" class="lucide-xs" style="color:#34d399;"></i> Mã Lô VietGAP thu hoạch: <strong class="tabular-nums" style="font-family:monospace; background:rgba(0,0,0,0.25); padding:2px 8px; border-radius:6px; border:1px solid rgba(255,255,255,0.12); color:#fde047; font-size:12px;">' + esc(lotCode) + '</strong>' + makeCopyChip(lotCode, 'Sao chép Mã lô VietGAP', esc) + '</div></div>';
    if (root.LucianCopy008 && typeof root.LucianCopy008.bind === 'function') root.LucianCopy008.bind(box);
    if (root.lucide && typeof root.lucide.createIcons === 'function') root.lucide.createIcons();
  }

  root.PBAdminDbCultivationSummary = {
    computeInvestmentCosts: computeInvestmentCosts,
    renderFarmSummaryBox: renderFarmSummaryBox,
    renderPlantSummaryBox: renderPlantSummaryBox
  };
})(typeof window !== 'undefined' ? window : globalThis);
