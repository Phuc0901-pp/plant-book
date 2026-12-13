(function (root) {
  function isBioProduct(name, activeIng) {
    var text = (String(name || '') + ' ' + String(activeIng || '')).toLowerCase();
    return /(trichoderma|bacillus|vi\s*sinh|sinh\s*h[oọ]c|ch[eế]\s*ph[aẩ]m|\bem\b|n[aấ]m\s*[dđ][oố]i\s*kh[aá]ng|\bbt\b)/.test(text);
  }

  function renderFallbackU072(host, items, esc) {
    var colorMap = { danger: 'var(--ux-danger, #dc2626)', warn: 'var(--ux-warn, #d97706)', mint: 'var(--ux-mint, #059669)', info: 'var(--ux-accent, #0284c7)' };
    host.innerHTML = '<div class="ux u072" style="padding:10px 12px; border-radius:12px;">' +
      '<div class="u072-head" style="padding:0 0 6px;"><b>Cảnh báo PHI &amp; An toàn sinh học</b></div>' +
      '<ul class="u072-list">' +
      items.map(function (it) {
        var c = colorMap[it.type] || colorMap.info;
        return '<li class="u072-it" data-alert-id="' + esc(it.id) + '"><div><div class="u072-a" role="status" style="--c:' + c + '; padding:10px 12px;">' +
          '<div class="u072-tx"><b>' + esc(it.title) + '</b><p>' + esc(it.message) + '</p>' +
          (it.details ? '<div style="margin-top:4px; font-size:11px; opacity:0.85;">' + esc(it.details) + '</div>' : '') +
          '</div></div></div></li>';
      }).join('') + '</ul></div>';
  }

  function updatePesticideNotice(selectEl) {
    if (!selectEl) return;
    var opt = selectEl.options && selectEl.options[selectEl.selectedIndex];
    if (!opt) return;
    var helpers = root.PBCareHelpers;
    var esc = helpers ? helpers.escFallback : function (v) { return String(v || ''); };

    var activeIng = opt.getAttribute('data-ing') || '';
    var ingEl = document.getElementById('c-pesticide-ing-val');
    if (ingEl) ingEl.textContent = activeIng || 'Chưa khai báo';

    var host = document.getElementById('c-pesticide-phi-u072-host');
    if (!host) return;

    var phiDays = parseInt(opt.getAttribute('data-phi'), 10) || 0;
    var prodName = opt.getAttribute('data-name') || opt.textContent || '';
    var safetyNote = opt.getAttribute('data-safety-note') || '';
    var isBio = isBioProduct(prodName, activeIng);

    var items = [];
    if (isBio) {
      items.push({
        id: 'bio-product-spacing-notice',
        type: 'mint',
        title: 'Chế phẩm sinh học — Giãn cách thuốc hóa học 10 - 15 ngày',
        message: 'Đảm bảo đã cách ly ít nhất 10 - 15 ngày kể từ lần phun thuốc BVTV hóa học gần nhất để bảo vệ hệ vi sinh có lợi.' + (phiDays > 0 ? ' Thời gian cách ly PHI: ' + phiDays + ' ngày.' : ''),
        details: safetyNote || (activeIng ? 'Thành phần: ' + activeIng : '')
      });
    } else {
      items.push({
        id: 'phi-quarantine-notice',
        type: phiDays > 0 ? 'warn' : 'info',
        title: phiDays > 0 ? 'Thời gian cách ly thu hoạch (PHI): ' + phiDays + ' ngày' : 'Lưu ý cách ly thuốc BVTV & chế phẩm vi sinh',
        message: (phiDays > 0 ? 'Không thu hoạch trong vòng ' + phiDays + ' ngày sau khi phun. ' : '') + 'Khi dùng thuốc BVTV hóa học, cần cách ly tối thiểu 10 - 15 ngày trước khi sử dụng chế phẩm vi sinh (Trichoderma, Bacillus, men EM).',
        details: safetyNote || (activeIng ? 'Hoạt chất: ' + activeIng : '')
      });
    }

    if (root.LucianAlert072 && typeof root.LucianAlert072.mount === 'function') {
      root.LucianAlert072.mount(host, items, {
        title: 'Cảnh báo PHI & An toàn sinh học',
        emptyTitle: 'Đã ghi nhận lưu ý an toàn',
        showAgain: false
      });
    } else {
      renderFallbackU072(host, items, esc);
    }
  }

  function onCareSupplySelected(selectEl, hiddenInputId) {
    if (!selectEl) return;
    var opt = selectEl.options && selectEl.options[selectEl.selectedIndex];
    if (opt && hiddenInputId) {
      var hiddenInput = document.getElementById(hiddenInputId);
      if (hiddenInput) hiddenInput.value = opt.getAttribute('data-name') || opt.text;
    }
    var imgUrl = opt && opt.getAttribute ? opt.getAttribute('data-img') : '';
    var imgPreviewWrap = document.getElementById('c-supply-img-wrap');
    var imgPreview = document.getElementById('c-supply-img-preview');
    if (imgPreviewWrap && imgPreview) {
      if (imgUrl) {
        imgPreview.src = imgUrl;
        imgPreviewWrap.style.display = 'flex';
      } else {
        imgPreviewWrap.style.display = 'none';
      }
    }
    if (typeof root.calculateCareSupplyCostPreview === 'function') {
      root.calculateCareSupplyCostPreview();
    }
  }

  async function refreshCareSuppliesDropdowns(forceFetch, deps) {
    var d = deps || {};
    var apiFn = d.api;
    var helpers = root.PBCareHelpers;
    var esc = d.esc || (helpers ? helpers.escFallback : function (v) { return String(v || ''); });
    var fmtOpt = helpers ? helpers.formatSupplyOptionText : function (s) { return esc(s.name); };
    try {
      if ((forceFetch || !root._declaredSuppliesCache) && typeof apiFn === 'function') {
        root._declaredSuppliesCache = await apiFn('/supplies');
      }
    } catch (_) {
      if (!root._declaredSuppliesCache) root._declaredSuppliesCache = [];
    }

    var supplies = root._declaredSuppliesCache || [];
    var careModal = document.getElementById('care-modal');
    if (!careModal || careModal.style.display === 'none') return;

    var logType = (document.getElementById('c-log-type') || {}).value;
    var supplySelect = document.getElementById('c-detail-supply-id');
    if (!supplySelect) return;

    if (logType === 'Tưới nước') {
      var waterSupplies = supplies.filter(function (s) { return s.category === 'Tiền nước'; });
      var curW = supplySelect.value;
      var wHtml = waterSupplies.map(function (s) { return '<option value="' + s.id + '">💧 ' + fmtOpt(s, esc) + '</option>'; }).join('');
      wHtml += '<option value="">Không hạch toán tiền nước</option>';
      supplySelect.innerHTML = wHtml;
      if (curW && waterSupplies.some(function (s) { return String(s.id) === String(curW); })) supplySelect.value = curW;
      if (typeof root.calculateWaterCostPreview === 'function') root.calculateWaterCostPreview();
    } else if (logType === 'Bón phân') {
      var ferts = supplies.filter(function (s) { return s.category === 'Bón phân'; });
      if (ferts.length > 0) {
        var curF = supplySelect.value;
        supplySelect.innerHTML = ferts.map(function (s) {
          var isOut = (parseFloat(s.stock_quantity) || 0) <= 0;
          return '<option value="' + s.id + '" data-name="' + esc(s.name) + '" data-img="' + esc(s.image_url || '') + '"' + (isOut ? ' disabled style="color:#dc2626;"' : '') + '>🧪 ' + fmtOpt(s, esc) + '</option>';
        }).join('');
        if (curF && ferts.some(function (s) { return String(s.id) === String(curF); })) supplySelect.value = curF;
        onCareSupplySelected(supplySelect, 'c-detail-fertilizer');
      }
    } else if (logType === 'Phun thuốc') {
      var pests = supplies.filter(function (s) { return s.category === 'Phun thuốc'; });
      if (pests.length > 0) {
        var curP = supplySelect.value;
        supplySelect.innerHTML = pests.map(function (s) {
          var isOut = (parseFloat(s.stock_quantity) || 0) <= 0;
          return '<option value="' + s.id + '" data-name="' + esc(s.name) + '" data-img="' + esc(s.image_url || '') + '" data-ing="' + esc(s.active_ingredient || '') + '" data-phi="' + (parseInt(s.phi_days, 10) || 0) + '" data-pests="' + esc(s.target_pests || '') + '" data-safety-note="' + esc(s.safety_interval_note || '') + '"' + (isOut ? ' disabled style="color:#dc2626;"' : '') + '>🛡️ ' + fmtOpt(s, esc) + '</option>';
        }).join('');
        if (curP && pests.some(function (s) { return String(s.id) === String(curP); })) supplySelect.value = curP;
        onCareSupplySelected(supplySelect, 'c-detail-pesticide');
        updatePesticideNotice(supplySelect);
      }
    }
  }

  root.PBCareSupplyNotices = {
    updatePesticideNotice: updatePesticideNotice,
    onCareSupplySelected: onCareSupplySelected,
    refreshCareSuppliesDropdowns: refreshCareSuppliesDropdowns
  };
})(typeof window !== 'undefined' ? window : globalThis);
