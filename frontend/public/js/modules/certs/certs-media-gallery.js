(function (root) {
  function ensureDelegatedMediaListeners() {
    if (typeof document === 'undefined' || root.__pbCertMediaListenersBound) return;
    root.__pbCertMediaListenersBound = true;
    document.addEventListener('click', (e) => {
      const card = e.target && e.target.closest ? e.target.closest('.media-card-item[data-media-url]') : null;
      if (!card) return;
      const url = card.getAttribute('data-media-url');
      const mediaType = card.getAttribute('data-media-type') || 'image';
      if (typeof openLightbox === 'function') openLightbox(url, mediaType);
      else if (typeof root.openLightbox === 'function') root.openLightbox(url, mediaType);
    });
    document.addEventListener('error', (e) => {
      const img = e.target;
      if (!img || img.tagName !== 'IMG') return;
      if (img.classList && img.classList.contains('pb-media-card-img') && img.getAttribute('src') !== '/assets/logo.png') {
        img.setAttribute('src', '/assets/logo.png');
      }
    }, true);
  }

  function renderMediaItemsHtml(list) {
    ensureDelegatedMediaListeners();
    const helpers = root.PBCertsHelpers;
    const esc = helpers.escHtml;
    if (!list || list.length === 0) {
      return `
        <div style="grid-column: 1 / -1; background: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 12px; padding: 32px 20px; text-align: center; color: #64748b; font-size: 13px;">
          <i data-lucide="image-off" class="lucide-sm" style="color: #94a3b8; font-size: 24px; margin-bottom: 6px;"></i>
          <div>Chưa có tư liệu hình ảnh hoặc video trong danh mục này.</div>
        </div>
      `;
    }

    return list.map(m => {
      const isVideo = m.type === 'video' || (m.url && /\.(mp4|webm|ogg|mov)$/i.test(m.url));
      let badgeClass = 'growth';
      let badgeText = 'Ảnh sinh trưởng';
      let badgeIcon = 'sprout';

      if (m.category === 'disease' || /bệnh/i.test(m.caption || '')) {
        badgeClass = 'disease';
        badgeText = 'Ảnh bệnh cây';
        badgeIcon = 'shield-alert';
      } else if (isVideo) {
        badgeClass = 'video';
        badgeText = 'Video thực địa';
        badgeIcon = 'video';
      }

      const dateStr = helpers.formatDateSafe(m.date);
      const mediaType = isVideo ? 'video' : 'image';

      return `
        <div class="media-card-item" data-media-url="${esc(m.url)}" data-media-type="${mediaType}">
          <div class="media-card-thumb-wrap">
            ${isVideo
              ? `<video src="${esc(m.url)}" muted preload="metadata"></video><div class="media-card-play-icon"><i data-lucide="play" class="lucide-sm" style="fill:currentColor; margin-left:2px;"></i></div>`
              : `<img class="pb-media-card-img" src="${esc(m.url)}" alt="${esc(m.caption || '')}" loading="lazy">`
            }
            <div class="media-card-badge ${badgeClass}">
              <i data-lucide="${badgeIcon}" class="lucide-xs"></i>
              <span>${badgeText}</span>
            </div>
          </div>
          <div class="media-card-info">
            <div class="media-card-caption" title="${esc(m.caption || '')}">${esc(m.caption || 'Minh chứng thực địa')}</div>
            <div class="media-card-date">
              <i data-lucide="calendar" class="lucide-xs"></i>
              <span>${dateStr}</span>
            </div>
          </div>
        </div>
      `;
    }).join('');
  }

  function filterPublicMedia(category, btnEl) {
    document.querySelectorAll('.media-filter-tab').forEach(b => b.classList.remove('active'));
    if (btnEl) btnEl.classList.add('active');

    const container = document.getElementById('public-media-cards-container');
    if (!container) return;

    const all = root._allPublicMedia || [];
    let filtered = all;

    if (category === 'growth') {
      filtered = all.filter(m => m.category === 'growth' && m.type !== 'video');
    } else if (category === 'disease') {
      filtered = all.filter(m => m.category === 'disease' && m.type !== 'video');
    } else if (category === 'video') {
      filtered = all.filter(m => m.type === 'video' || m.category === 'video');
    }

    container.innerHTML = (typeof root.renderMediaItemsHtml === 'function')
      ? root.renderMediaItemsHtml(filtered)
      : renderMediaItemsHtml(filtered);
    if (root.lucide) root.lucide.createIcons();
  }

  ensureDelegatedMediaListeners();

  root.PBCertsMediaGallery = {
    renderMediaItemsHtml: renderMediaItemsHtml,
    filterPublicMedia: filterPublicMedia
  };
})(typeof window !== 'undefined' ? window : globalThis);
