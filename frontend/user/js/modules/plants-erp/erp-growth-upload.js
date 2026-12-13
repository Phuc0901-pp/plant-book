(function (root) {
  var _erpGrowthModalFile = null;

  function refreshIconsOnly() {
    if (root.lucide && typeof root.lucide.createIcons === 'function') root.lucide.createIcons();
    if (typeof root.refreshIcons === 'function') root.refreshIcons();
  }

  function openUploadModal(plant) {
    if (!plant) {
      if (root.toast) root.toast('Vui lòng mở hồ sơ cây trồng trước!', 'warning');
      return;
    }
    _erpGrowthModalFile = null;
    var modal = document.getElementById('erp-upload-growth-photo-modal');
    var fileInp = document.getElementById('erp-growth-modal-file');
    var previewWrap = document.getElementById('erp-growth-modal-preview-wrap');
    var placeholder = document.getElementById('erp-growth-modal-placeholder');
    var captionInp = document.getElementById('erp-growth-modal-caption');
    if (fileInp) fileInp.value = '';
    if (previewWrap) previewWrap.style.display = 'none';
    if (placeholder) placeholder.style.display = 'block';
    if (captionInp) captionInp.value = '';
    if (modal) modal.style.display = 'flex';
    refreshIconsOnly();
  }

  function closeUploadModal() {
    var modal = document.getElementById('erp-upload-growth-photo-modal');
    if (modal) modal.style.display = 'none';
    _erpGrowthModalFile = null;
  }

  function onFileChange(input) {
    if (!input || !input.files || !input.files[0]) return;
    var file = input.files[0];
    _erpGrowthModalFile = file;
    var previewWrap = document.getElementById('erp-growth-modal-preview-wrap');
    var imgPreview = document.getElementById('erp-growth-modal-img-preview');
    var placeholder = document.getElementById('erp-growth-modal-placeholder');
    var reader = new FileReader();
    reader.onload = function (e) {
      if (imgPreview) imgPreview.src = e.target.result;
      if (previewWrap) previewWrap.style.display = 'block';
      if (placeholder) placeholder.style.display = 'none';
      refreshIconsOnly();
    };
    reader.readAsDataURL(file);
  }

  async function submitUpload(plant, deps) {
    if (!plant) return;
    if (!_erpGrowthModalFile) {
      if (root.toast) root.toast('Vui lòng chụp hoặc chọn tệp tin ảnh!', 'warning');
      else alert('Vui lòng chụp hoặc chọn tệp tin ảnh!');
      return;
    }
    var stage = (document.getElementById('erp-growth-modal-stage') || {}).value || 'Nuôi trái / Phát triển quả';
    var caption = String((document.getElementById('erp-growth-modal-caption') || {}).value || '').trim();
    var fullCaption = caption ? (stage + ' · ' + caption) : stage;
    var btn = document.getElementById('btn-submit-erp-growth-photo');
    var origBtn = btn ? btn.innerHTML : '';
    if (btn) {
      btn.innerHTML = '<i data-lucide="loader-2" class="lucide-spin lucide-xs"></i> Đang tải lên...';
      btn.disabled = true;
    }

    try {
      var token = localStorage.getItem('token') || localStorage.getItem('pb_token');
      var formData = new FormData();
      formData.append('files', _erpGrowthModalFile);
      formData.append('growth_stage', fullCaption);
      var headers = token ? { Authorization: 'Bearer ' + token } : {};
      var resp = await fetch('/api/plants/' + plant.id + '/growth-photo', {
        method: 'POST',
        headers: headers,
        body: formData
      });
      var res = await resp.json();
      if (!resp.ok) throw new Error(res.error || 'Lỗi khi tải ảnh sinh trưởng.');

      plant.cover_image = res.cover_image || plant.cover_image;
      plant.media = res.all_media || (plant.media || []);
      var isGrowth = deps && typeof deps.isGrowthMedia === 'function' ? deps.isGrowthMedia : function () { return true; };
      var growthMedia = (plant.media || []).filter(isGrowth);

      var headerImgEl = document.getElementById('erp-plant-crop-header-img');
      var tabImgEl = document.getElementById('erp-plant-crop-tab-img');
      if (headerImgEl && res.cover_image) headerImgEl.src = res.cover_image;
      if (tabImgEl && res.cover_image) tabImgEl.src = res.cover_image;

      var sourceTagEl = document.getElementById('erp-plant-crop-source-tag');
      var descEl = document.getElementById('erp-plant-crop-type-desc');
      if (sourceTagEl) {
        sourceTagEl.style.background = '#d1fae5';
        sourceTagEl.style.color = '#047857';
        sourceTagEl.innerHTML = '<i data-lucide="camera" class="lucide-xs"></i> <span>Ảnh Chụp Thực Tế</span>';
        if (descEl) descEl.textContent = 'Ảnh chụp hiện trường sinh trưởng gần nhất của cây';
      }

      if (deps && typeof deps.renderGallery === 'function') deps.renderGallery(growthMedia, plant);
      closeUploadModal();
      if (root.toast) root.toast('✅ Đã lưu ảnh sinh trưởng (' + stage + ') thành công!', 'success');
    } catch (err) {
      console.error('Lỗi khi tải ảnh sinh trưởng:', err);
      var msg = 'Lỗi tải ảnh: ' + err.message;
      if (root.toast) root.toast(msg, 'error');
      else alert(msg);
    } finally {
      if (btn) {
        btn.innerHTML = origBtn || '<i data-lucide="check" class="lucide-xs"></i> <span>Lưu Ảnh Sinh Trưởng</span>';
        btn.disabled = false;
      }
    }
  }

  root.PBPlantsErpGrowthUpload = {
    openUploadModal: openUploadModal,
    closeUploadModal: closeUploadModal,
    onFileChange: onFileChange,
    submitUpload: submitUpload
  };
})(typeof window !== 'undefined' ? window : globalThis);
