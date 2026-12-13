(function (root) {
  function defaultEsc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function setVals(pairs) {
    pairs.forEach(function (p) { var el = document.getElementById(p[0]); if (el) el.value = p[1]; });
  }

  function openViewSupplyModal(supply, getCatCfg, onEdit, escFn) {
    if (!supply) return;
    var esc = escFn || defaultEsc, cfg = getCatCfg(supply.category), modalBody = document.getElementById('supply-view-modal-body'), btnEdit = document.getElementById('btn-edit-from-view');
    var isEndless = ['Nhân công', 'Tiền nước'].indexOf(supply.category) >= 0;
    if (btnEdit) {
      btnEdit.__pbSupplyEdit = function () { closeViewSupplyModal(); if (typeof onEdit === 'function') onEdit(supply.id); };
      if (!btnEdit.dataset || btnEdit.dataset.dbEditBound !== '1') {
        if (btnEdit.dataset) btnEdit.dataset.dbEditBound = '1';
        btnEdit.addEventListener('click', function () { if (typeof btnEdit.__pbSupplyEdit === 'function') btnEdit.__pbSupplyEdit(); });
      }
    }
    if (modalBody) {
      var imgBlock = supply.image_url
        ? '<img src="' + esc(supply.image_url) + '" alt="' + esc(supply.name) + '" style="width:110px; height:110px; object-fit:cover; border-radius:12px; border:2px solid #cbd5e1; box-shadow:0 4px 12px rgba(0,0,0,0.1);">'
        : '<div style="width:110px; height:110px; border-radius:12px; background:' + cfg.bg + '; color:' + cfg.iconColor + '; border:2px solid ' + cfg.border + '; display:flex; align-items:center; justify-content:center; font-size:42px;"><i data-lucide="' + cfg.icon + '" class="lucide-sm"></i></div>';
      modalBody.innerHTML = '<div style="display:flex; gap:16px; align-items:flex-start; margin-bottom:20px;">' + imgBlock +
        '<div style="flex:1;"><span class="badge" style="background:' + cfg.bg + '; color:' + cfg.color + '; border:1px solid ' + cfg.border + '; font-weight:800; padding:4px 12px; border-radius:20px; font-size:12px; display:inline-flex; align-items:center; gap:6px; margin-bottom:6px;"><i data-lucide="' + cfg.icon + '" class="lucide-sm" style="color:' + cfg.iconColor + '"></i> ' + esc(supply.category) + '</span>' +
        '<h3 style="font-size:18px; font-weight:800; color:#0f172a; margin:0 0 6px 0; line-height:1.3;">' + esc(supply.name) + '</h3>' +
        '<div style="font-size:13px; color:#475569;">Sở hữu / Nông hộ: <strong>' + esc(supply.creator_name || supply.supplier || 'Admin') + '</strong></div></div></div>' +
        '<div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; padding:14px; margin-bottom:16px;"><div style="display:grid; grid-template-columns:1fr 1fr; gap:12px;">' +
        '<div><div style="font-size:11px; font-weight:700; color:#64748b; text-transform:uppercase;">Số lượng tồn kho</div><div class="tabular-nums" style="font-size:18px; font-weight:800; color:#047857; margin-top:2px;">' + (isEndless ? 'Vô hạn ∞' : esc(supply.stock_quantity || 0) + ' ' + esc(supply.unit || '')) + '</div></div>' +
        '<div><div style="font-size:11px; font-weight:700; color:#64748b; text-transform:uppercase;">Đơn giá hiện tại</div><div class="tabular-nums" style="font-size:18px; font-weight:800; color:#059669; margin-top:2px;">' + (supply.unit_price ? parseFloat(supply.unit_price).toLocaleString('vi-VN') + ' đ' : '—') + '</div></div></div></div>' +
        '<div style="background:#ecfdf5; border:1.5px solid #a7f3d0; border-radius:12px; padding:14px; margin-bottom:16px;"><div style="font-size:12px; font-weight:800; color:#047857; margin-bottom:8px; display:flex; align-items:center; gap:6px;"><i data-lucide="shield-check" class="lucide-sm" style="color:#059669;"></i> Tiêu Chuẩn Nông Nghiệp VietGAP:</div>' +
        '<div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; font-size:12.5px;"><div><span style="color:#64748b; font-size:11px; display:block;">Hoạt chất chính:</span><strong style="color:#0f172a;">' + esc(supply.active_ingredient || 'Chưa khai báo') + '</strong></div>' +
        '<div><span style="color:#64748b; font-size:11px; display:block;">Đối tượng sâu bệnh hại phòng trừ:</span><strong style="color:#047857;">' + esc(supply.target_pests || 'Chung cho cây trồng') + '</strong></div></div></div>' +
        (supply.note ? '<div style="margin-bottom:14px;"><div style="font-size:12px; font-weight:800; color:#334155; margin-bottom:4px;"><i data-lucide="sticky-note" class="lucide-sm"></i> Ghi chú sản phẩm & Nhà sản xuất:</div><div style="font-size:13px; color:#1e293b; background:#fff; border:1px solid #cbd5e1; border-radius:8px; padding:10px; line-height:1.5;">' + esc(supply.note) + '</div></div>' : '');
    }
    var modal = document.getElementById('supply-view-modal');
    if (modal) modal.style.display = 'flex';
    if (root.lucide && typeof root.lucide.createIcons === 'function') root.lucide.createIcons();
  }

  function closeViewSupplyModal() {
    var modal = document.getElementById('supply-view-modal');
    if (modal) modal.style.display = 'none';
  }

  function openSupplyModal(supplyId, cache) {
    setVals([
      ['f-supply-id', supplyId || ''], ['f-supply-category', 'Bón phân'], ['f-supply-name', ''],
      ['f-supply-unit', ''], ['f-supply-stock', ''], ['f-supply-price', ''], ['f-supply-user', ''],
      ['f-supply-note', ''], ['f-supply-image-url', ''], ['f-supply-phi-days', ''],
      ['f-supply-active-ing', ''], ['f-supply-target-pests', '']
    ]);
    var prev = document.getElementById('f-supply-img-preview');
    if (prev) prev.style.display = 'none';
    var titleEl = document.getElementById('supply-modal-title');
    if (titleEl) titleEl.innerHTML = supplyId ? '<i data-lucide="edit-3" class="lucide-sm"></i> Chỉnh sửa sản phẩm vật tư' : '<i data-lucide="archive" class="lucide-sm"></i> Khai báo Vật tư & Phân bón mới';
    if (supplyId) {
      var s = (cache || []).find(function (it) { return it.id == supplyId; });
      if (s) {
        setVals([
          ['f-supply-category', s.category || 'Bón phân'], ['f-supply-name', s.name || ''],
          ['f-supply-unit', s.unit || ''], ['f-supply-stock', s.stock_quantity || 0],
          ['f-supply-price', s.unit_price || s.package_price || ''], ['f-supply-user', s.user_id || ''],
          ['f-supply-note', s.note || ''], ['f-supply-phi-days', s.phi_days || ''],
          ['f-supply-active-ing', s.active_ingredient || ''], ['f-supply-target-pests', s.target_pests || '']
        ]);
        if (s.image_url) {
          setVals([['f-supply-image-url', s.image_url]]);
          var imgSrc = document.getElementById('f-supply-img-src');
          if (imgSrc) imgSrc.src = s.image_url;
          if (prev) prev.style.display = 'block';
        }
      }
    }
    var formModal = document.getElementById('supply-form-modal');
    if (formModal) formModal.style.display = 'flex';
  }

  function closeSupplyFormModal() {
    var formModal = document.getElementById('supply-form-modal');
    if (formModal) formModal.style.display = 'none';
  }

  function uploadSupplyPhoto(input, apiFormFn, toastFn) {
    if (!input || !input.files || input.files.length === 0) return Promise.resolve();
    var fd = new FormData();
    fd.append('file', input.files[0]);
    if (typeof toastFn === 'function') toastFn('Đang tải ảnh sản phẩm...');
    return apiFormFn('/supplies/upload-image', fd).then(function (res) {
      if (res && res.url) {
        setVals([['f-supply-image-url', res.url]]);
        var srcEl = document.getElementById('f-supply-img-src'), prev = document.getElementById('f-supply-img-preview');
        if (srcEl) srcEl.src = res.url;
        if (prev) prev.style.display = 'block';
        if (typeof toastFn === 'function') toastFn('Đã tải ảnh vật tư lên thành công!');
      }
    }).catch(function (err) {
      if (typeof toastFn === 'function') toastFn('Lỗi tải ảnh: ' + err.message, 'error');
    });
  }

  function saveSupplySubmit(apiFn, toastFn, onSaved) {
    var getVal = function (id) { var el = document.getElementById(id); return el ? el.value : ''; };
    var id = getVal('f-supply-id'), category = getVal('f-supply-category'), name = getVal('f-supply-name').trim(), unit = getVal('f-supply-unit').trim();
    var stock_quantity = ['Nhân công', 'Tiền nước'].indexOf(category) >= 0 ? 999999 : parseFloat(getVal('f-supply-stock'));
    if (isNaN(stock_quantity)) stock_quantity = 0;
    if (!name || !unit) {
      if (typeof toastFn === 'function') toastFn('Vui lòng điền Tên sản phẩm và Đơn vị tính!', 'error');
      return Promise.resolve();
    }
    var user_id = getVal('f-supply-user');
    var payload = {
      category: category, name: name, unit: unit, stock_quantity: stock_quantity,
      unit_price: parseFloat(getVal('f-supply-price')) || 0,
      user_id: user_id ? parseInt(user_id, 10) : null,
      note: getVal('f-supply-note').trim(), image_url: getVal('f-supply-image-url'),
      phi_days: parseInt(getVal('f-supply-phi-days'), 10) || 0,
      active_ingredient: getVal('f-supply-active-ing').trim() || null,
      target_pests: getVal('f-supply-target-pests').trim() || null
    };
    var btn = document.getElementById('btn-save-supply');
    if (btn) { btn.disabled = true; btn.innerHTML = '<i data-lucide="loader-2" class="lucide-spin lucide-sm"></i> Đang lưu...'; }
    var req = id ? apiFn('/supplies/' + id, { method: 'PUT', body: JSON.stringify(payload) }) : apiFn('/supplies', { method: 'POST', body: JSON.stringify(payload) });
    return req.then(function () {
      if (typeof toastFn === 'function') toastFn(id ? 'Đã cập nhật thông tin vật tư thành công!' : 'Đã thêm sản phẩm vật tư mới thành công!');
      closeSupplyFormModal();
      if (typeof onSaved === 'function') onSaved();
    }).catch(function (err) {
      if (typeof toastFn === 'function') toastFn('Lỗi lưu vật tư: ' + err.message, 'error');
    }).finally(function () {
      if (btn) { btn.disabled = false; btn.innerHTML = '<i data-lucide="save" class="lucide-sm"></i> Lưu thông tin vật tư'; }
    });
  }

  root.PBAdminDbSuppliesModal = {
    openViewSupplyModal: openViewSupplyModal, closeViewSupplyModal: closeViewSupplyModal,
    openSupplyModal: openSupplyModal, closeSupplyFormModal: closeSupplyFormModal,
    uploadSupplyPhoto: uploadSupplyPhoto, saveSupplySubmit: saveSupplySubmit
  };
})(typeof window !== 'undefined' ? window : globalThis);