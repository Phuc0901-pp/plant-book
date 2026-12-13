(function (root) {
  function pickerHtml(label) {
    var inp = root.PBCareFieldsInputs;
    return inp ? inp.renderCareMediaPickerHtml(label) : '';
  }

  function buildLaborFields() {
    var chips = [
      { v: 'Cắt cành / tỉa lá', i: 'scissors', c: '#059669', t: 'Cắt cành / tỉa lá' },
      { v: 'Tỉa hoa / tỉa nụ', i: 'flower-2', c: '#ec4899', t: 'Tỉa hoa / nụ' },
      { v: 'Làm cỏ / xới gốc', i: 'sprout', c: '#16a34a', t: 'Làm cỏ / xới gốc' },
      { v: 'Bón phân gốc / rải phân', i: 'flask-conical', c: '#8b5cf6', t: 'Bón phân' },
      { v: 'Đào rãnh / thoát nước', i: 'shovel', c: '#d97706', t: 'Đào rãnh' },
      { v: 'Bọc trái / bao buồng', i: 'package', c: '#2563eb', t: 'Bọc trái' }
    ];
    var chipHtml = chips.map(function (ch) {
      return '<button type="button" data-care-action="labor-work" data-val="' + ch.v + '" style="font-size:11.5px; padding:4px 9px; border-radius:6px; border:1px solid #cbd5e1; background:#f8fafc; color:#1e293b; cursor:pointer; font-weight:600; display:inline-flex; align-items:center; gap:5px; transition:all 0.15s ease;"><i data-lucide="' + ch.i + '" class="lucide-xs" style="color:' + ch.c + ';"></i> ' + ch.t + '</button>';
    }).join('');
    return '<div class="field" style="margin-bottom:12px;">' +
      '<label><i data-lucide="clipboard-list" class="lucide-sm" style="color:#2563eb;"></i> Nội dung thuê nhân công là gì *</label>' +
      '<input type="text" id="c-detail-labor-content" value="" placeholder="Nhập hoặc bấm chọn gợi ý bên dưới (Cắt cành, tỉa hoa, làm cỏ...)" style="width:100%; padding:10px 12px; border:1.5px solid var(--gray-200); border-radius:8px; font-weight:600;">' +
      '<div style="display:flex; flex-wrap:wrap; gap:6px; margin-top:6px; align-items:center;"><span style="font-size:11px; color:#64748b; font-weight:700; margin-right:2px; display:inline-flex; align-items:center; gap:4px;"><i data-lucide="sparkles" class="lucide-xs" style="color:#f59e0b;"></i> Gợi ý nhanh:</span>' + chipHtml + '</div></div>' +
      '<div style="display:grid; grid-template-columns: 1fr 1.35fr; gap:10px; margin-bottom:12px; align-items:start;">' +
      '<div><label style="height:20px; display:flex; align-items:center; gap:5px; font-size:12px; font-weight:700; color:#1e293b; margin-bottom:6px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;"><i data-lucide="users" class="lucide-sm" style="color:#0284c7; flex-shrink:0;"></i> Số người làm *</label>' +
      '<div style="position:relative;"><input type="number" id="c-detail-labor-workers" data-care-input="labor-cost" min="1" step="1" value="" placeholder="Ví dụ: 3" style="width:100%; padding:10px 48px 10px 10px; border:1.5px solid var(--gray-200); border-radius:8px; font-weight:700;"><span style="position:absolute; right:10px; top:50%; transform:translateY(-50%); font-size:11.5px; font-weight:700; color:#475569; pointer-events:none;">người</span></div></div>' +
      '<div><label style="height:20px; display:flex; align-items:center; gap:5px; font-size:12px; font-weight:700; color:#1e293b; margin-bottom:6px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;"><i data-lucide="banknote" class="lucide-sm" style="color:#059669; flex-shrink:0;"></i> Chi phí thuê nhân công *</label>' +
      '<div style="display:flex; gap:6px;"><input type="number" id="c-detail-labor-cost" data-care-input="labor-cost" min="0" step="1000" value="" placeholder="Nhập số tiền" style="flex:1.2; min-width:0; padding:10px 8px; border:1.5px solid #a7f3d0; border-radius:8px; font-weight:700; color:#065f46; background:#f0fdf4;">' +
      '<select id="c-detail-labor-cost-mode" data-care-change="labor-cost" style="flex:1; min-width:105px; padding:9px 4px; border:1.5px solid var(--gray-200); border-radius:8px; font-size:11.5px; font-weight:700; color:#1e293b; text-align:center;"><option value="total" selected>Tổng cả đoàn</option><option value="per_person">1 người</option></select></div></div></div>' +
      '<div class="field" style="display:flex; gap:10px; margin-bottom:12px;"><div style="flex:1;"><label><i data-lucide="clock" class="lucide-sm" style="color:#d97706;"></i> Làm từ mấy giờ</label><input type="time" id="c-detail-labor-start-time" data-care-input="labor-cost" value="" style="width:100%; padding:9px 10px; border:1.5px solid var(--gray-200); border-radius:8px; font-weight:600;"></div>' +
      '<div style="flex:1;"><label><i data-lucide="clock-4" class="lucide-sm" style="color:#d97706;"></i> Đến mấy giờ</label><input type="time" id="c-detail-labor-end-time" data-care-input="labor-cost" value="" style="width:100%; padding:9px 10px; border:1.5px solid var(--gray-200); border-radius:8px; font-weight:600;"></div></div>' +
      '<div id="labor-economics-preview-box" class="calc-breakdown-card" style="margin-bottom:14px; padding:12px 16px; background:linear-gradient(135deg, #eff6ff 0%, #f0fdf4 100%); border:1.5px solid #bfdbfe; border-radius:12px;">' +
      '<div style="font-size:11px; font-weight:800; color:#1d4ed8; text-transform:uppercase; letter-spacing:0.5px; display:flex; align-items:center; justify-content:space-between;"><span style="display:flex; align-items:center; gap:6px;"><i data-lucide="calculator" class="lucide-sm" style="color:#2563eb;"></i> HẠCH TOÁN CHI PHÍ NHÂN CÔNG CANH TÁC</span><span style="background:#dbeafe; color:#1e40af; padding:2px 6px; border-radius:4px; font-size:10px; font-weight:700; border:1px solid #93c5fd;">Tự động đồng bộ BI</span></div>' +
      '<div style="display:grid; grid-template-columns: 1fr 1fr; gap:10px; margin-top:8px; padding-top:8px; border-top:1px dashed #93c5fd;">' +
      '<div><div style="font-size:11px; color:#1e3a8a; font-weight:700;">Quy mô &amp; Thời gian làm:</div><div id="labor-calc-workers-time" style="font-size:13px; font-weight:800; color:#1e40af; margin-top:2px;">Chưa nhập số người / giờ làm</div><div id="labor-calc-avg-worker" style="font-size:11px; color:#475569; margin-top:2px;">Đơn giá: — VNĐ / người</div></div>' +
      '<div style="text-align:right;"><div style="font-size:11px; color:#065f46; font-weight:700;">Tổng chi phí đợt thuê:</div><div id="labor-calc-total-cost" style="font-size:17px; font-weight:900; color:#047857; margin-top:2px;">0 VNĐ</div><div id="labor-calc-tree-note" style="font-size:11px; color:#065f46; margin-top:2px;">Phân bổ: 0 VNĐ/cây</div></div></div></div>' +
      pickerHtml('Chụp ảnh đoàn người tham gia (Nếu có)');
  }

  function buildFruitAuditFields() {
    var nowTime = new Date().toTimeString().slice(0, 5);
    var stages = [
      { v: 'Đậu quả', t: '🌼 Đậu quả', active: true },
      { v: 'Quả non', t: '🍏 Quả non', active: false },
      { v: 'Quả chín', t: '🍈 Quả chín', active: false }
    ];
    var reasons = [
      { v: 'Rụng sinh lý tự nhiên', t: 'Rụng sinh lý' },
      { v: 'Tỉa bỏ trái còi / méo', t: 'Tỉa bỏ trái còi' },
      { v: 'Côn trùng / Sâu bệnh gây rụng', t: 'Sâu bệnh hại quả' },
      { v: 'Sinh trưởng khỏe, giữ trái tốt', t: 'Giữ trái tốt' }
    ];
    return '<div class="field" style="margin-bottom:12px;"><label><i data-lucide="layers" class="lucide-sm" style="color:#0d9488;"></i> Giai đoạn kiểm toán quả (3 mục con) *</label>' +
      '<input type="hidden" id="c-detail-audit-stage" value="Đậu quả"><div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:8px;">' +
      stages.map(function (st) {
        var style = st.active
          ? 'padding:10px 8px; border-radius:10px; border:1.5px solid #0d9488; background:#ccfbf1; color:#0f766e; font-size:12.5px; font-weight:800; cursor:pointer; box-shadow:0 2px 6px rgba(13,148,136,0.18);'
          : 'padding:10px 8px; border-radius:10px; border:1.5px solid #cbd5e1; background:#ffffff; color:#334155; font-size:12.5px; font-weight:600; cursor:pointer;';
        return '<button type="button" class="fruit-stage-pill" data-care-action="fruit-stage" data-val="' + st.v + '" style="' + style + '">' + st.t + '</button>';
      }).join('') + '</div></div>' +
      '<div style="display:grid; grid-template-columns:1.3fr 1fr; gap:10px; margin-bottom:12px;">' +
      '<div><label style="font-size:12px; font-weight:700; color:#1e293b; display:flex; align-items:center; gap:5px; margin-bottom:6px;"><i data-lucide="hash" class="lucide-sm" style="color:#0d9488;"></i> Số lượng quả đếm được *</label>' +
      '<div style="position:relative;"><input type="number" id="c-detail-audit-fruit-count" data-care-input="fruit-audit" min="0" step="1" placeholder="VD: 75" style="width:100%; padding:10px 44px 10px 12px; border:1.5px solid #5eead4; border-radius:8px; font-weight:800; font-size:15px; color:#0f766e; background:#f0fdfa;"><span style="position:absolute; right:12px; top:50%; transform:translateY(-50%); font-size:12px; font-weight:700; color:#0d9488;">quả</span></div></div>' +
      '<div><label style="font-size:12px; font-weight:700; color:#1e293b; display:flex; align-items:center; gap:5px; margin-bottom:6px;"><i data-lucide="clock" class="lucide-sm" style="color:#0d9488;"></i> Giờ kiểm đếm *</label><input type="time" id="c-detail-audit-time" value="' + nowTime + '" style="width:100%; padding:10px; border:1.5px solid var(--gray-200); border-radius:8px; font-weight:600;"></div></div>' +
      '<div id="fruit-audit-comparison-box" style="margin-bottom:12px; padding:12px 14px; background:linear-gradient(135deg, #f0fdfa 0%, #f8fafc 100%); border:1.5px solid #99f6e4; border-radius:12px;">' +
      '<div style="font-size:11px; font-weight:800; color:#0f766e; text-transform:uppercase; letter-spacing:0.4px; display:flex; align-items:center; gap:6px;"><i data-lucide="git-compare" class="lucide-sm"></i> ĐỐI CHIẾU BIẾN ĐỘNG SỐ QUẢ VỚI GIAI ĐOẠN TRƯỚC</div>' +
      '<div id="audit-calc-prev-summary" style="font-size:12.5px; color:#334155; margin-top:6px;">Đang tra cứu mốc kiểm toán trước...</div>' +
      '<div id="audit-calc-delta-badge" style="display:inline-block; margin-top:6px; padding:5px 10px; border-radius:8px; font-size:12.5px; font-weight:800; background:#ccfbf1; color:#0f766e;">Nhập số quả để tính biến động</div>' +
      '<div id="audit-calc-multi-note" style="font-size:11px; color:#64748b; margin-top:6px;"></div></div>' +
      '<div class="field" style="margin-bottom:12px;"><label><i data-lucide="clipboard-check" class="lucide-sm" style="color:#0d9488;"></i> Nguyên nhân suy giảm / Tình trạng trái</label>' +
      '<input type="text" id="c-detail-audit-reason" placeholder="VD: Rụng sinh lý, tỉa trái tạo phẩm cấp, thời tiết/nấm bệnh...">' +
      '<div style="display:flex; flex-wrap:wrap; gap:6px; margin-top:6px;">' +
      reasons.map(function (r) {
        return '<button type="button" data-care-action="fruit-reason" data-val="' + r.v + '" style="font-size:11px; padding:4px 8px; border-radius:6px; border:1px solid #cbd5e1; background:#f8fafc; cursor:pointer; font-weight:600;">' + r.t + '</button>';
      }).join('') + '</div></div>' +
      pickerHtml('Chụp ảnh kiểm đếm quả trên cây (Nếu có)');
  }

  function buildPruneFields(configs, logType, esc) {
    var isLeaf = logType === 'Cắt lá';
    var reasons = isLeaf ? (configs.leaf_cut_reasons || []) : (configs.flower_prune_reasons || []);
    var lbl1 = isLeaf ? 'Lý do cắt tỉa *' : 'Lý do tỉa hoa/quả *';
    var lbl2 = isLeaf ? 'Số lượng cành/lá đã cắt' : 'Số lượng hoa/quả đã tỉa';
    var defVal = isLeaf ? '5' : '3';
    return '<div class="field"><label>' + lbl1 + '</label><select id="c-detail-reason">' + reasons.map(function (r) { return '<option>' + esc(r) + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label>' + lbl2 + '</label><input type="number" id="c-detail-amount" value="' + defVal + '" min="1"></div>';
  }

  function buildHarvestFields(plants) {
    var currentPlantId = (document.getElementById('c-plant-id') || {}).value;
    var targetPlant = (plants || []).find(function (p) { return p.id == currentPlantId; });
    var pucCode = (targetPlant && targetPlant.farm_puc_code) ? targetPlant.farm_puc_code : 'VN-TB';
    var treeCodeClean = (targetPlant && targetPlant.tree_code ? targetPlant.tree_code : 'LOT').toString().replace(/[^a-zA-Z0-9]/g, '');
    var batchCodePreview = pucCode + '-' + new Date().toISOString().slice(0, 10).replace(/-/g, '') + '-' + treeCodeClean;
    return '<div style="background:#f8fafc; border:1px solid #cbd5e1; border-radius:8px; padding:8px 12px; margin-bottom:12px; font-size:12px;"><i data-lucide="scan" class="lucide-sm" style="color:#0284c7;"></i> Mã Lô Nông Sản VietGAP (Batch Code) Tự Sinh:<div style="font-family:monospace; font-weight:800; font-size:13px; color:#0369a1; margin-top:2px;">' + batchCodePreview + '</div></div>' +
      '<div class="field" style="display:flex; gap:10px; margin-bottom:12px;">' +
      '<div style="flex:1;"><label><i data-lucide="apple" class="lucide-sm" style="color:#ef4444;"></i> Số lượng trái (quả) *</label><input type="number" id="c-detail-harvest-fruit-count" data-care-input="harvest-econ" min="1" step="1" value="100" placeholder="VD: 100 quả" style="width:100%; padding:9px 10px; border:1.5px solid var(--gray-200); border-radius:8px; font-weight:700;"></div>' +
      '<div style="flex:1;"><label><i data-lucide="scale" class="lucide-sm" style="color:#d97706;"></i> Tổng sản lượng</label><div style="display:flex; gap:6px;"><input type="number" step="any" id="c-detail-harvest-amount" data-care-input="harvest-econ" value="50" placeholder="VD: 50" style="flex:2; padding:9px 8px; border:1.5px solid var(--gray-200); border-radius:8px; font-weight:600;"><select id="c-detail-harvest-unit" data-care-change="harvest-econ" style="flex:1.2; padding:9px 4px; border:1.5px solid var(--gray-200); border-radius:8px; font-size:12px;"><option value="kg" selected>kg</option><option value="tấn">tấn</option><option value="trái">trái</option><option value="thùng">thùng</option></select></div></div></div>' +
      '<div class="field" style="margin-bottom:12px;"><label><i data-lucide="badge-dollar-sign" class="lucide-sm" style="color:#059669;"></i> Tổng tiền thu hoạch của 1 cây (VNĐ) *</label><div style="position:relative;"><input type="number" id="c-detail-harvest-tree-revenue" data-care-input="harvest-econ" min="0" step="1000" value="3500000" placeholder="Nhập số tiền thu của 1 cây (VD: 3500000)" style="width:100%; padding:10px 48px 10px 12px; border:1.5px solid #a7f3d0; border-radius:8px; font-weight:700; font-size:14px; color:#065f46; background:#f0fdf4;"><span style="position:absolute; right:12px; top:50%; transform:translateY(-50%); font-size:12px; font-weight:700; color:#047857;">VNĐ</span></div><div id="harvest-multi-tree-hint" style="display:none; font-size:12px; color:#047857; margin-top:4px; font-weight:600;"></div><div id="harvest-audit-compare-line" style="display:none; font-size:12px; color:#0f766e; background:#f0fdfa; border:1px solid #99f6e4; border-radius:8px; padding:6px 10px; margin-top:6px;"></div></div>' +
      '<div id="harvest-economics-box" class="calc-breakdown-card" style="margin-bottom:14px; padding:12px 16px; background:linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%); border:1.5px solid #fde68a; border-radius:12px; box-shadow:0 2px 6px rgba(217,119,6,0.08);"><div style="font-size:11px; font-weight:800; color:#b45309; text-transform:uppercase; letter-spacing:0.5px; display:flex; align-items:center; justify-content:space-between;"><span style="display:flex; align-items:center; gap:6px;"><i data-lucide="calculator" class="lucide-sm" style="color:#d97706;"></i> TÍNH BÌNH QUÂN HIỆU QUẢ KINH TẾ / QUẢ</span><span style="background:#fef9c3; color:#854d0e; padding:2px 6px; border-radius:4px; font-size:10px; font-weight:700; border:1px solid #fef08a;">Tự động tính</span></div><div style="display:grid; grid-template-columns: 1fr 1fr; gap:12px; margin-top:10px; padding-top:8px; border-top:1px dashed #fcd34d;"><div><div style="font-size:11px; color:#92400e; font-weight:700;">Trung bình quân 1 quả:</div><div id="harvest-calc-avg-fruit" style="font-size:18px; font-weight:900; color:#b45309; margin-top:2px;">35.000 VNĐ / quả</div><div id="harvest-calc-weight-fruit" style="font-size:11px; color:#78350f; margin-top:2px;">~ 500 g / quả</div></div><div style="text-align:right;"><div style="font-size:11px; color:#92400e; font-weight:700;">Tổng doanh thu đợt thu:</div><div id="harvest-calc-total-rev" style="font-size:18px; font-weight:900; color:#047857; margin-top:2px;">3.500.000 VNĐ</div><div id="harvest-calc-tree-note" style="font-size:11px; color:#065f46; margin-top:2px;">1 cây thu hoạch</div></div></div></div>' +
      '<div class="field"><label>Chất lượng nông sản / Độ đường (Brix)</label><input type="text" id="c-detail-harvest-quality" placeholder="Ví dụ: Loại A (Brix 18%), Hàng xuất khẩu..." value="Loại A (Phân loại xuất khẩu)"></div>';
  }

  function buildDiseaseFields() {
    return '<div class="field"><label>Tên bệnh / Triệu chứng *</label><input type="text" id="c-detail-disease-name" placeholder="Ví dụ: Vàng lá thối rễ, Sâu đục thân..."></div>' +
      '<div class="field"><label>Mức độ nghiêm trọng *</label><select id="c-detail-severity"><option value="Nhẹ">Nhẹ</option><option value="Trung bình" selected>Trung bình</option><option value="Nghiêm trọng">Nghiêm trọng</option></select></div>' +
      '<div class="field"><label>Mô tả dấu hiệu / Triệu chứng</label><textarea id="c-detail-description" rows="2" placeholder="Nhập thêm chi tiết quan sát được..."></textarea></div>' +
      pickerHtml('Hình ảnh / Video thực tế (Tự động đóng dấu ảnh) *');
  }

  root.PBCareFieldsActivities = {
    buildLaborFields: buildLaborFields,
    buildFruitAuditFields: buildFruitAuditFields,
    buildPruneFields: buildPruneFields,
    buildHarvestFields: buildHarvestFields,
    buildDiseaseFields: buildDiseaseFields
  };
})(typeof window !== 'undefined' ? window : globalThis);
