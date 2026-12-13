(function (root) {
  function esc(s) {
    return root.PBPlantFormatters ? root.PBPlantFormatters.esc(s) : String(s || '');
  }

  function showPublicToast(msg, type = 'info') {
    let toast = document.getElementById('public-auth-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'public-auth-toast';
      toast.style.position = 'fixed';
      toast.style.bottom = '24px';
      toast.style.left = '50%';
      toast.style.transform = 'translateX(-50%)';
      toast.style.background = 'rgba(15, 23, 42, 0.94)';
      toast.style.color = '#fff';
      toast.style.padding = '10px 20px';
      toast.style.borderRadius = '30px';
      toast.style.fontSize = '13px';
      toast.style.fontWeight = '600';
      toast.style.zIndex = '99999';
      toast.style.boxShadow = '0 8px 24px rgba(0,0,0,0.3)';
      toast.style.display = 'flex';
      toast.style.alignItems = 'center';
      toast.style.gap = '8px';
      toast.style.backdropFilter = 'blur(8px)';
      toast.style.border = '1px solid rgba(255,255,255,0.18)';
      toast.style.transition = 'opacity 0.3s ease, transform 0.3s ease';
      document.body.appendChild(toast);
    }

    let iconName = 'info';
    let iconColor = '#34d399';
    if (type === 'error' || /lỗi|thất bại|không thể|chưa|hết hàng/i.test(msg)) {
      iconName = 'alert-circle';
      iconColor = '#f87171';
    } else if (type === 'warning' || /cảnh báo|chú ý/i.test(msg)) {
      iconName = 'alert-triangle';
      iconColor = '#fbbf24';
    } else if (type === 'success' || /thành công|đã lưu|đã phát hiện|hợp lệ/i.test(msg)) {
      iconName = 'check-circle-2';
      iconColor = '#34d399';
    } else if (/nfc|quét|chạm/i.test(msg)) {
      iconName = 'radio';
      iconColor = '#38bdf8';
    } else if (/giọng nói|ghi nhận|micro/i.test(msg)) {
      iconName = 'mic';
      iconColor = '#a78bfa';
    }

    const cleanMsg = msg.replace(/^[\uD83C-\uDBFF\uDC00-\uDFFF\u2600-\u27BF\s]+/g, '').trim();
    toast.innerHTML = `<i data-lucide="${iconName}" class="lucide-sm" style="color:${iconColor}; flex-shrink:0;"></i> <span>${cleanMsg}</span>`;
    toast.style.opacity = '1';
    toast.style.transform = 'translateX(-50%) translateY(0)';
    if (root.lucide) root.lucide.createIcons();

    clearTimeout(root._publicToastTimer);
    root._publicToastTimer = setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateX(-50%) translateY(10px)';
    }, 3500);
  }

  function openLightbox(url, type) {
    const content = document.getElementById('lightbox-content');
    if (!content) return;
    content.innerHTML = '';
    if (type === 'video') {
      const video = document.createElement('video');
      video.src = url;
      video.controls = true;
      video.playsInline = true;
      video.autoplay = true;
      content.appendChild(video);
      try {
        const p = video.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch (e) {}
    } else {
      content.innerHTML = `<img src="${esc(url)}">`;
    }
    document.getElementById('lightbox').classList.add('open');
  }

  function closeLightbox() {
    document.getElementById('lightbox').classList.remove('open');
    const video = document.querySelector('#lightbox-content video');
    if (video) {
      try { video.pause(); } catch (e) {}
    }
    setTimeout(() => {
      const content = document.getElementById('lightbox-content');
      if (content) content.innerHTML = '';
    }, 100);
  }

  function showNfcGpsToast(msg) {
    let toast = document.getElementById('nfc-gps-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'nfc-gps-toast';
      toast.style.cssText = 'position:fixed; top:24px; left:50%; transform:translateX(-50%); z-index:99999; background:linear-gradient(135deg, #064e3b, #047857); color:#ffffff; padding:12px 20px; border-radius:12px; box-shadow:0 10px 30px rgba(0,0,0,0.35); font-size:13px; font-weight:700; display:flex; align-items:center; gap:10px; border:1.5px solid #10b981; max-width:90%;';
      document.body.appendChild(toast);
    }
    toast.innerHTML = `<i data-lucide="crosshair" class="lucide-sm" style="color:#6ee7b7; font-size:18px;"></i> <span>${esc(msg)}</span>`;
    toast.style.display = 'flex';
    setTimeout(() => {
      if (toast) toast.style.display = 'none';
    }, 6000);
  }

  async function autoSyncNfcGpsLocation() {
    return false;
  }

  root.PBPlantToastLightbox = {
    showPublicToast: showPublicToast,
    openLightbox: openLightbox,
    closeLightbox: closeLightbox,
    showNfcGpsToast: showNfcGpsToast,
    autoSyncNfcGpsLocation: autoSyncNfcGpsLocation
  };
})(typeof window !== 'undefined' ? window : globalThis);
