(function (root) {
  function renderCareMediaPickerHtml(labelText) {
    return '<div class="field">' +
      '<label><i data-lucide="camera" class="lucide-sm" style="color:#0284c7;"></i> ' + labelText + '</label>' +
      '<div style="display:flex;flex-direction:column;gap:8px;">' +
      '<input type="file" id="c-detail-media-capture" data-media-source="capture" accept="image/*" capture="environment" multiple style="display:none;">' +
      '<input type="file" id="c-detail-media-video" data-media-source="video" accept="video/*" capture="environment" style="display:none;">' +
      '<input type="file" id="c-detail-media-library" data-media-source="library" accept="image/*,video/*" multiple style="display:none;">' +
      '<div style="display:flex;gap:8px;">' +
      '<button class="btn btn-secondary btn-sm" type="button" data-care-action="trigger-file" data-target="c-detail-media-capture" style="flex:1;justify-content:center;gap:5px;padding:9px 4px;display:inline-flex;align-items:center;font-size:12px;font-weight:600;"><i data-lucide="camera" class="lucide-sm"></i> Chụp hình</button>' +
      '<button class="btn btn-secondary btn-sm" type="button" data-care-action="trigger-file" data-target="c-detail-media-video" style="flex:1;justify-content:center;gap:5px;padding:9px 4px;display:inline-flex;align-items:center;font-size:12px;font-weight:600;background:#fef2f2;color:#dc2626;border:1px solid #fca5a5;"><i data-lucide="video" class="lucide-sm"></i> Quay video</button>' +
      '<button class="btn btn-secondary btn-sm" type="button" data-care-action="trigger-file" data-target="c-detail-media-library" style="flex:1;justify-content:center;gap:5px;padding:9px 4px;background:#fff;display:inline-flex;align-items:center;font-size:12px;font-weight:600;"><i data-lucide="images" class="lucide-sm"></i> Thư viện</button>' +
      '</div><div id="c-media-preview" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px;"></div></div></div>';
  }

  function buildWaterFields(configs, supplies, esc) {
    var helpers = root.PBCareHelpers;
    var fmtOpt = helpers ? helpers.formatSupplyOptionText : function (s) { return esc(s.name); };
    var methods = configs.water_methods || [];
    var waterSupplies = supplies.filter(function (s) { return s.category === 'Tiền nước'; });
    var supplyHtml = waterSupplies.length > 0
      ? '<select id="c-detail-supply-id" data-care-change="water-cost">' + waterSupplies.map(function (s) { return '<option value="' + s.id + '">💧 ' + fmtOpt(s, esc) + '</option>'; }).join('') + '<option value="">Không hạch toán tiền nước</option></select>'
      : '<div style="padding:8px 12px; background:#f0fdf4; border:1px solid #bbf7d0; border-radius:8px; font-size:12px; color:#166534;"><i data-lucide="info" class="lucide-sm"></i> Chưa khai báo đơn giá m³ nước. <a href="#" data-care-action="goto-supplies" style="color:#2563eb; font-weight:700;"><i data-lucide="plus" class="lucide-sm"></i> Khai báo đơn giá 1m³ nước</a></div>';
    var previewHtml = waterSupplies.length > 0
      ? '<div id="water-conversion-preview-box" class="calc-breakdown-card" style="margin-top:10px; padding:12px 16px; background:linear-gradient(135deg, #f0fdf4 0%, #e0f2fe 100%); border:1px solid #7dd3fc; border-radius:12px;"><div style="font-size:11px; font-weight:700; color:#0369a1; text-transform:uppercase; letter-spacing:0.5px; display:flex; align-items:center; gap:6px;"><i data-lucide="calculator" class="lucide-sm"></i> TỰ ĐỘNG QUY ĐỔI LÍT ➔ M³ & QUY THÀNH TIỀN</div><div style="display:flex; justify-content:space-between; align-items:center; margin-top:6px;"><span style="font-size:13px; font-weight:600; color:#0c4a6e;" id="water-calc-vol">200 Lít = 0.2 m³</span><span style="font-size:15px; font-weight:700; color:var(--green-dark);" id="water-calc-cost">1.000 VNĐ</span></div></div>'
      : '';
    return '<div class="field"><label>Phương pháp tưới nước *</label><select id="c-detail-method">' + methods.map(function (m) { return '<option>' + esc(m) + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label><i data-lucide="droplet" class="lucide-sm" style="color:var(--green)"></i> Nguồn nước / Tiền nước (Từ Kho vật tư)</label>' + supplyHtml + '</div>' +
      '<div class="field"><label>Lượng nước tưới (Lít) *</label><input type="number" step="any" id="c-detail-amount" data-care-input="water-cost" value="200"></div>' + previewHtml;
  }

  function buildFertilizerFields(configs, supplies, esc) {
    var helpers = root.PBCareHelpers;
    var fmtOpt = helpers ? helpers.formatSupplyOptionText : function (s) { return esc(s.name); };
    var fertilizers = configs.fertilizers || [];
    var declared = supplies.filter(function (s) { return s.category === 'Bón phân'; });
    if (declared.length > 0) {
      var firstImg = declared[0].image_url || '';
      return '<div class="field"><label><i data-lucide="link" class="lucide-sm" style="color:var(--green)"></i> Chọn loại Phân bón (Từ Kho Vật tư) *</label>' +
        '<select id="c-detail-supply-id" data-care-change="fertilizer-select">' +
        declared.map(function (s) {
          var isOut = (s.category !== 'Tiền nước' && s.category !== 'Nhân công') && (parseFloat(s.stock_quantity) || 0) <= 0;
          return '<option value="' + s.id + '" data-name="' + esc(s.name) + '" data-img="' + esc(s.image_url || '') + '"' + (isOut ? ' disabled style="color:#dc2626;"' : '') + '>🧪 ' + fmtOpt(s, esc) + '</option>';
        }).join('') + '</select>' +
        '<input type="hidden" id="c-detail-fertilizer" value="' + esc(declared[0].name) + '">' +
        '<div id="c-supply-img-wrap" style="display:' + (firstImg ? 'flex' : 'none') + '; align-items:center; gap:8px; margin-top:8px; background:#f8fafc; padding:6px 10px; border-radius:8px; border:1px solid var(--gray-200);"><img id="c-supply-img-preview" src="' + esc(firstImg) + '" style="width:42px; height:42px; border-radius:6px; object-fit:cover; border:1px solid var(--gray-200);"><span style="font-size:12px; color:var(--text-muted); font-weight:500;">Ảnh bao bì / nhãn hiệu sản phẩm</span></div>' +
        '<small style="color:var(--green-dark); font-weight:600; margin-top:4px; display:block;"><i data-lucide="check-circle-2" class="lucide-sm"></i> Đã liên kết với Kho vật tư (Tự động hạch toán chi phí)</small></div>' +
        '<div class="field" style="display:flex;gap:10px;margin-bottom:0;"><div class="field" style="flex:2;"><label>Liều lượng *</label><input type="number" step="any" id="c-detail-amount" data-care-input="supply-cost" value="100"></div><div class="field" style="flex:1;"><label>Đơn vị</label><select id="c-detail-unit" data-care-change="supply-cost"><option value="gam">gam</option><option value="kg">kg</option><option value="ml">ml</option><option value="lít">lít</option></select></div></div>' +
        '<div id="supply-conversion-preview-box" class="calc-breakdown-card" style="margin-top:10px; padding:12px 16px; background:linear-gradient(135deg, #f0fdf4 0%, #ecfdf5 100%); border:1px solid #a7f3d0; border-radius:12px;"><div style="font-size:11px; font-weight:700; color:#065f46; text-transform:uppercase; letter-spacing:0.5px; display:flex; align-items:center; gap:6px;"><i data-lucide="calculator" class="lucide-sm"></i> TỰ ĐỘNG QUY ĐỔI ĐƠN VỊ &amp; HẠCH TOÁN CHI PHÍ KHO</div><div style="display:flex; justify-content:space-between; align-items:center; margin-top:6px;"><span style="font-size:13px; font-weight:600; color:#064e3b;" id="supply-calc-vol">100 gam = 0.1 kg</span><span style="font-size:15px; font-weight:700; color:var(--green-dark);" id="supply-calc-cost">3.060 VNĐ</span></div></div>';
    }
    return '<div class="field"><label>Loại phân bón *</label><select id="c-detail-fertilizer">' + fertilizers.map(function (f) { return '<option>' + esc(f) + '</option>'; }).join('') + '</select>' +
      '<small style="color:var(--text-muted); margin-top:4px; display:block;"><a href="#" data-care-action="goto-supplies" style="color:#2563eb; font-weight:600;"><i data-lucide="plus" class="lucide-sm"></i> Khai báo loại phân này vào Kho Vật tư để tự động tính tiền</a></small></div>' +
      '<div class="field" style="display:flex;gap:10px;margin-bottom:0;"><div class="field" style="flex:2;"><label>Liều lượng *</label><input type="number" step="any" id="c-detail-amount" value="100"></div><div class="field" style="flex:1;"><label>Đơn vị</label><select id="c-detail-unit"><option value="gam">gam</option><option value="kg">kg</option><option value="ml">ml</option><option value="lít">lít</option></select></div></div>';
  }

  function buildPesticideFields(configs, supplies, esc) {
    var helpers = root.PBCareHelpers;
    var fmtOpt = helpers ? helpers.formatSupplyOptionText : function (s) { return esc(s.name); };
    var pesticides = configs.pesticides || [];
    var declared = supplies.filter(function (s) { return s.category === 'Phun thuốc'; });
    if (declared.length > 0) {
      var firstPest = declared[0];
      var firstImg = firstPest.image_url || '';
      var activeIng = firstPest.active_ingredient || '';
      return '<div class="field"><label><i data-lucide="link" class="lucide-sm" style="color:var(--green)"></i> Chọn Thuốc BVTV (Từ Kho Vật tư) *</label>' +
        '<select id="c-detail-supply-id" data-care-change="pesticide-select">' +
        declared.map(function (s) {
          var isOut = (s.category !== 'Tiền nước' && s.category !== 'Nhân công') && (parseFloat(s.stock_quantity) || 0) <= 0;
          return '<option value="' + s.id + '" data-name="' + esc(s.name) + '" data-img="' + esc(s.image_url || '') + '" data-ing="' + esc(s.active_ingredient || '') + '" data-phi="' + (parseInt(s.phi_days, 10) || 0) + '" data-pests="' + esc(s.target_pests || '') + '" data-safety-note="' + esc(s.safety_interval_note || '') + '"' + (isOut ? ' disabled style="color:#dc2626;"' : '') + '>🛡️ ' + fmtOpt(s, esc) + '</option>';
        }).join('') + '</select>' +
        '<input type="hidden" id="c-detail-pesticide" value="' + esc(firstPest.name) + '">' +
        '<div id="c-pesticide-active-notice" style="margin-top:8px; padding:10px 12px; background:#ecfdf5; border:1.5px solid #a7f3d0; border-radius:10px; font-size:12px; color:#065f46;"><div style="font-weight:800; display:flex; align-items:center; gap:6px;"><i data-lucide="shield-check" class="lucide-sm" style="color:#059669;"></i> Tiêu Chuẩn VietGAP - Hoạt Chất &amp; Nguồn Gốc:</div><div style="margin-top:4px; font-size:11.5px; line-height:1.4;">Hoạt chất đăng ký: <strong id="c-pesticide-ing-val">' + (esc(activeIng) || 'Chưa khai báo') + '</strong>.</div></div>' +
        '<div id="c-pesticide-phi-u072-host" style="margin-top:8px;"></div>' +
        '<div id="c-supply-img-wrap" style="display:' + (firstImg ? 'flex' : 'none') + '; align-items:center; gap:8px; margin-top:8px; background:#f8fafc; padding:6px 10px; border-radius:8px; border:1px solid var(--gray-200);"><img id="c-supply-img-preview" src="' + esc(firstImg) + '" style="width:42px; height:42px; border-radius:6px; object-fit:cover; border:1px solid var(--gray-200);"><span style="font-size:12px; color:var(--text-muted); font-weight:500;">Ảnh bao bì / nhãn hiệu sản phẩm</span></div>' +
        '<small style="color:var(--green-dark); font-weight:600; margin-top:4px; display:block;"><i data-lucide="check-circle-2" class="lucide-sm"></i> Đã liên kết với Kho vật tư (Tự động hạch toán chi phí &amp; lưu vết VietGAP)</small></div>' +
        '<div class="field" style="display:flex;gap:10px;margin-bottom:0;"><div class="field" style="flex:2;"><label>Liều lượng *</label><input type="number" step="any" id="c-detail-amount" data-care-input="supply-cost" value="50"></div><div class="field" style="flex:1;"><label>Đơn vị</label><select id="c-detail-unit" data-care-change="supply-cost"><option value="ml">ml</option><option value="gam">gam</option><option value="lít">lít</option><option value="kg">kg</option></select></div></div>' +
        '<div id="supply-conversion-preview-box" class="calc-breakdown-card" style="margin-top:10px; padding:12px 16px; background:linear-gradient(135deg, #f0fdf4 0%, #ecfdf5 100%); border:1px solid #a7f3d0; border-radius:12px;"><div style="font-size:11px; font-weight:700; color:#065f46; text-transform:uppercase; letter-spacing:0.5px; display:flex; align-items:center; gap:6px;"><i data-lucide="calculator" class="lucide-sm"></i> TỰ ĐỘNG QUY ĐỔI ĐƠN VỊ &amp; HẠCH TOÁN CHI PHÍ KHO</div><div style="display:flex; justify-content:space-between; align-items:center; margin-top:6px;"><span style="font-size:13px; font-weight:600; color:#064e3b;" id="supply-calc-vol">50 ml = 0.05 lít</span><span style="font-size:15px; font-weight:700; color:var(--green-dark);" id="supply-calc-cost">0 VNĐ</span></div></div>';
    }
    return '<div class="field"><label>Loại thuốc bảo vệ thực vật *</label><select id="c-detail-pesticide">' + pesticides.map(function (p) { return '<option>' + esc(p) + '</option>'; }).join('') + '</select>' +
      '<small style="color:var(--text-muted); margin-top:4px; display:block;"><a href="#" data-care-action="goto-supplies" style="color:#2563eb; font-weight:600;"><i data-lucide="plus" class="lucide-sm"></i> Khai báo loại thuốc này vào Kho Vật tư để quản lý chi phí &amp; hoạt chất VietGAP</a></small></div>' +
      '<div class="field" style="display:flex;gap:10px;margin-bottom:0;"><div class="field" style="flex:2;"><label>Liều lượng *</label><input type="number" step="any" id="c-detail-amount" value="50"></div><div class="field" style="flex:1;"><label>Đơn vị</label><select id="c-detail-unit"><option value="ml">ml</option><option value="gam">gam</option><option value="lít">lít</option></select></div></div>';
  }

  root.PBCareFieldsInputs = {
    renderCareMediaPickerHtml: renderCareMediaPickerHtml,
    buildWaterFields: buildWaterFields,
    buildFertilizerFields: buildFertilizerFields,
    buildPesticideFields: buildPesticideFields
  };
})(typeof window !== 'undefined' ? window : globalThis);
