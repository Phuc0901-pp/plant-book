(function (root) {
  function bindPreviewEvents(previewEl) {
    if (!previewEl || (previewEl.dataset && previewEl.dataset.pbCareMediaBound === '1')) return;
    if (previewEl.dataset) previewEl.dataset.pbCareMediaBound = '1';
    previewEl.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('[data-care-action="remove-existing-photo"]') : null;
      if (!btn) return;
      var idx = parseInt(btn.getAttribute('data-index'), 10);
      if (!isNaN(idx) && typeof root.removeExistingPhoto === 'function') {
        root.removeExistingPhoto(idx);
      }
    });
  }

  function renderMediaPreviews(selectedCareFiles) {
    var preview = document.getElementById('c-media-preview');
    if (!preview) return;
    preview.innerHTML = '';
    bindPreviewEvents(preview);

    var existing = root._existingMediaUrls || [];
    existing.forEach(function (item, index) {
      var div = document.createElement('div');
      Object.assign(div.style, {
        position: 'relative', width: '64px', height: '64px',
        borderRadius: '8px', overflow: 'hidden',
        border: '1px solid var(--gray-200)',
        boxShadow: '0 2px 4px rgba(0,0,0,0.05)'
      });
      div.innerHTML = '<img src="' + item.url + '" style="width:100%;height:100%;object-fit:cover;">' +
        '<button type="button" data-care-action="remove-existing-photo" data-index="' + index + '" style="position:absolute; top:2px; right:2px; background:rgba(239,68,68,0.85); color:#fff; border:none; border-radius:50%; width:16px; height:16px; display:flex; align-items:center; justify-content:center; cursor:pointer; font-size:9px;"><i data-lucide="x" class="lucide-sm"></i></button>';
      preview.appendChild(div);
    });
    if (existing.length > 0 && root.lucide && typeof root.lucide.createIcons === 'function') {
      root.lucide.createIcons();
    }

    (selectedCareFiles || []).forEach(function (file) {
      var reader = new FileReader();
      reader.onload = function (e) {
        var div = document.createElement('div');
        Object.assign(div.style, {
          position: 'relative', width: '64px', height: '64px',
          borderRadius: '8px', overflow: 'hidden',
          border: '1px solid var(--gray-200)',
          boxShadow: '0 2px 4px rgba(0,0,0,0.05)'
        });
        if (file.type && file.type.indexOf('image/') === 0) {
          div.innerHTML = '<img src="' + e.target.result + '" style="width:100%;height:100%;object-fit:cover;">';
        } else {
          div.innerHTML = '<div style="width:100%;height:100%;background:var(--gray-100);display:flex;align-items:center;justify-content:center;"><i data-lucide="video" class="lucide-sm" style="color:var(--text-muted)"></i></div>';
        }
        preview.appendChild(div);
        if (root.lucide && typeof root.lucide.createIcons === 'function') {
          root.lucide.createIcons();
        }
      };
      reader.readAsDataURL(file);
    });
  }

  function removeExistingPhoto(index) {
    if (root._existingMediaUrls) {
      root._existingMediaUrls.splice(index, 1);
      if (typeof root.renderMediaPreviews === 'function') root.renderMediaPreviews();
    }
  }

  async function uploadCareMediaFiles(primaryPlantId, primaryTreeCode, caption, btn, deps) {
    var d = deps || {};
    var selectedCareFiles = typeof d.getSelectedFiles === 'function' ? d.getSelectedFiles() : (d.selectedCareFiles || []);
    var mediaUrls = (root._existingMediaUrls || []).slice();
    if (selectedCareFiles.length > 0 && primaryPlantId) {
      if (btn) btn.innerHTML = '<span class="spinner"></span> Đóng dấu ảnh...';
      var formData = new FormData();
      for (var i = 0; i < selectedCareFiles.length; i++) {
        var file = selectedCareFiles[i];
        var processed = (file.type && file.type.indexOf('image/') === 0 && typeof d.watermarkImage === 'function')
          ? await d.watermarkImage(file, primaryTreeCode, caption)
          : file;
        formData.append('files', processed, file.name);
      }
      var authToken = typeof d.getToken === 'function' ? d.getToken() : (d.token || '');
      var apiBase = d.API || '/api';
      var uploadRes = await fetch(apiBase + '/plants/' + primaryPlantId + '/media', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + authToken },
        body: formData
      });
      if (!uploadRes.ok) {
        var errData = await uploadRes.json().catch(function () { return {}; });
        throw new Error(errData.error || 'Lỗi tải ảnh/video lên máy chủ');
      }
      var uploaded = await uploadRes.json();
      var list = Array.isArray(uploaded) ? uploaded : (uploaded.uploaded || []);
      list.forEach(function (f) {
        mediaUrls.push({ url: f.url, type: f.media_type });
      });
    }
    return mediaUrls;
  }

  root.PBCareMedia = {
    renderMediaPreviews: renderMediaPreviews,
    removeExistingPhoto: removeExistingPhoto,
    uploadCareMediaFiles: uploadCareMediaFiles
  };
})(typeof window !== 'undefined' ? window : globalThis);
