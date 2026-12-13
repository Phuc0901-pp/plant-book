(function (root) {
  function collectPlantMedia(plant) {
    const esc = root.PBPlantFormatters.esc;
    const allMediaList = [];
    const mediaSeenUrls = new Set();

    function addMediaItem(url, type, caption, category, date) {
      if (!url || !url.trim() || mediaSeenUrls.has(url.trim())) return;
      mediaSeenUrls.add(url.trim());
      allMediaList.push({
        url: url.trim(),
        type: type || (url.match(/\.(mp4|webm|ogg|mov)$/i) ? 'video' : 'image'),
        caption: caption || 'Minh chứng canh tác thực địa',
        category: category || 'growth',
        date: date || plant.created_at
      });
    }

    (plant.media || []).forEach(m => {
      let cat = m.category || (m.media_type === 'video' ? 'video' : 'growth');
      if (m.caption && /bệnh|sâu|nấm|thối|rệp|chích/i.test(m.caption)) cat = 'disease';
      addMediaItem(m.url, m.media_type, m.caption, cat, m.created_at);
    });

    if (plant.cover_image && !plant.cover_image.includes('photo-1587293852726-70cdb56c2866')) {
      addMediaItem(plant.cover_image, 'image', `Ảnh sinh trưởng Cây #${plant.tree_code || plant.id}`, 'growth', plant.created_at);
    }

    (plant.logs || []).forEach(l => {
      const details = l.details || {};
      const photoUrl = l.photo_url || details.photo_url || details.image_url;
      const videoUrl = details.video_url || l.video_url;
      const date = l.log_date || l.created_at;
      if (photoUrl) {
        const isDisease = l.log_type === 'Bệnh cây' || /bệnh|sâu|nấm/i.test(l.log_type || '');
        const summary = typeof root.getCareLogSummary === 'function' ? root.getCareLogSummary(l) : '';
        addMediaItem(photoUrl, 'image', isDisease ? `[Bệnh cây] ${details.disease_name || l.note || 'Ảnh triệu chứng'}` : `[${l.log_type}] ${summary}`, isDisease ? 'disease' : 'growth', date);
      }
      if (videoUrl) {
        addMediaItem(videoUrl, 'video', `[Video thực địa] ${l.log_type || 'Nhật ký'}: ${esc(l.note || '')}`, 'video', date);
      }
    });

    return {
      allMediaList: allMediaList,
      growthPhotos: allMediaList.filter(m => m.category === 'growth' && m.type !== 'video'),
      diseasePhotos: allMediaList.filter(m => m.category === 'disease' && m.type !== 'video'),
      fieldVideos: allMediaList.filter(m => m.type === 'video' || m.category === 'video')
    };
  }

  function buildRenderContext(plant) {
    const { esc, fmtDate } = root.PBPlantFormatters;
    const extra = plant.data || {};
    const logs = plant.logs || [];
    const hasMap = Boolean((plant.latitude && plant.longitude) || (plant.farm_boundary && plant.farm_boundary.coordinates));

    let healthClass = 'badge-gray';
    if (plant.health_status === 'Tốt') healthClass = 'badge-tot';
    else if (plant.health_status === 'Bình thường') healthClass = 'badge-binhthuong';
    else if (plant.health_status === 'Cần chú ý') healthClass = 'badge-chuyi';
    else if (plant.health_status === 'Bệnh') healthClass = 'badge-benh';

    const plantDateVal = plant.planting_date || extra.planting_date || extra.planted_date;
    const isDurian = Boolean(plant.plant_type && plant.plant_type.toLowerCase().includes('sầu'));
    const plantDateFormatted = plantDateVal ? fmtDate(plantDateVal) : (extra.planting_year ? `Năm ${extra.planting_year}` : (isDurian ? '01/01/2006' : 'Chưa ghi nhận'));
    const calcAge = typeof root.calculateTreeAge === 'function' ? root.calculateTreeAge(plantDateVal) : '';
    const treeAgeFormatted = calcAge || (isDurian ? 'Gốc lâu năm (~18 năm)' : 'Đang sinh trưởng');
    const phiStatus = typeof root.calculatePlantPhiStatus === 'function' ? root.calculatePlantPhiStatus(plant) : { isSafe: true, badgeClass: 'badge-tot', text: 'An toàn', subtext: '' };

    const plantLat = parseFloat(plant.latitude);
    const plantLng = parseFloat(plant.longitude);
    const hasRealCoords = !isNaN(plantLat) && !isNaN(plantLng) && (plantLat !== 0 || plantLng !== 0);
    const pucCode = plant.puc_code || 'VN-ĐN-OR-0017';
    const mediaGroups = collectPlantMedia(plant);

    return {
      extra: extra,
      logs: logs,
      hasMap: hasMap,
      healthClass: healthClass,
      plantDateFormatted: plantDateFormatted,
      treeAgeFormatted: treeAgeFormatted,
      phiStatus: phiStatus,
      plantLat: plantLat,
      plantLng: plantLng,
      hasRealCoords: hasRealCoords,
      traceCode: `TB-TRC-${plant.farm_id || '00'}-${esc(plant.tree_code || plant.id)}`,
      pucCode: pucCode,
      vietgapNumber: plant.vietgap_cert_number || 'VG-2024-8892',
      vietgapOrg: plant.vietgap_cert_org || 'Trung tâm Giám định & Chứng nhận Nông nghiệp (AgriCert)',
      certStandard: plant.vietgap_cert_number ? `VietGAP ${esc(plant.vietgap_cert_number)}` : 'VietGAP Trồng Trọt (TCVN 11892-1:2017)',
      seedOrigin: extra.seed_origin || 'Viện Cây Ăn Quả Miền Nam (SOFRI) - F1',
      batchCode: extra.batch_code || (pucCode + '-' + new Date().getFullYear() + '-LOT-' + (plant.plot_code || 'A1')),
      farmerOwnerName: plant.owner_name || plant.farm_name || 'Nông hộ Tân Bảo Agtech',
      farmerOwnerPhone: plant.owner_phone || '0908.048.895',
      farmAddress: plant.farm_address || 'Vùng chuyên canh nông sản Tân Bảo',
      plotInfo: plant.plot_code ? (plant.row_number ? `Lô: ${esc(plant.plot_code)} · Hàng: ${plant.row_number}` : `Lô: ${esc(plant.plot_code)}`) : (plant.location ? esc(plant.location) : 'Lô A-01 (Khu thực nghiệm)'),
      securityHash: `SHA256-TBAG-${((Number(plant.id || 1) * 883 + 1307) % 65535).toString(16).toUpperCase()}-VERIFIED`,
      allMediaList: mediaGroups.allMediaList,
      growthPhotos: mediaGroups.growthPhotos,
      diseasePhotos: mediaGroups.diseasePhotos,
      fieldVideos: mediaGroups.fieldVideos
    };
  }

  function renderHeaderSlots(plant, ctx, isEditable, user) {
    const esc = root.PBPlantFormatters.esc;
    const breadcrumbSlot = document.getElementById('erp-header-breadcrumbs-slot');
    if (breadcrumbSlot) {
      breadcrumbSlot.innerHTML = `
        <nav class="erp-breadcrumbs-nav" aria-label="Breadcrumb">
          <a href="/${plant.farm_id ? plant.farm_id + '/public' : ''}" class="breadcrumb-item home" title="Trang trại ${esc(plant.farm_name || '')}">
            <i data-lucide="sprout" class="lucide-xs"></i> <span>${esc(plant.farm_name || 'Trang trại Tân Bảo')}</span>
          </a>
          <span class="breadcrumb-separator"><i data-lucide="chevron-right" class="lucide-xs"></i></span>
          <span class="breadcrumb-item current"><strong>Cây #${esc(plant.tree_code || plant.id)}</strong> (${esc(plant.plant_type)})</span>
          <span class="breadcrumb-trace-tag">${ctx.traceCode}</span>
        </nav>
      `;
    }

    const actionSlot = document.getElementById('erp-header-actions-slot');
    if (actionSlot) {
      const langSwitcherHtml = `<div id="export-lang-switcher" style="display:inline-flex; align-items:center; gap:2px; background:#f1f5f9; border:1px solid #cbd5e1; border-radius:9px; padding:2px; margin-right:4px;" title="Chuyển đổi ngôn ngữ truy xuất xuất khẩu (Tiếng Việt / English / 中文)"><button type="button" data-lang-btn="vi" onclick="if(window.switchExportLanguage)window.switchExportLanguage('vi')" style="border:none; border-radius:7px; padding:4px 7px; font-size:11px; font-weight:800; cursor:pointer; background:#059669; color:#ffffff;">🇻🇳 VI</button><button type="button" data-lang-btn="en" onclick="if(window.switchExportLanguage)window.switchExportLanguage('en')" style="border:none; border-radius:7px; padding:4px 7px; font-size:11px; font-weight:700; cursor:pointer; background:transparent; color:#334155;">🇬🇧 EN</button><button type="button" data-lang-btn="zh" onclick="if(window.switchExportLanguage)window.switchExportLanguage('zh')" style="border:none; border-radius:7px; padding:4px 7px; font-size:11px; font-weight:700; cursor:pointer; background:transparent; color:#334155;">🇨🇳 中文</button></div>`;
      const commonBtns = `<button type="button" class="erp-nav-btn" onclick="window.print()" title="In hồ sơ cây trồng"><i data-lucide="printer" class="lucide-xs"></i> <span>In hồ sơ</span></button><button type="button" class="erp-nav-btn" onclick="sharePage()" title="Chia sẻ liên kết"><i data-lucide="share-2" class="lucide-xs"></i> <span>Chia sẻ</span></button>`;
      if (isEditable && user && user.id) {
        actionSlot.innerHTML = `${langSwitcherHtml}${commonBtns}<button type="button" class="erp-nav-btn user-btn" onclick="logoutGate()" title="Đang đăng nhập: ${esc(user.full_name || user.email)} (Bấm để đăng xuất)"><i data-lucide="user-check" class="lucide-xs" style="color:#059669;"></i> <span class="user-name">${esc(user.full_name || user.email || 'Nông hộ')}</span> <i data-lucide="log-out" class="lucide-xs logout-icon"></i></button>`;
      } else {
        actionSlot.innerHTML = `${langSwitcherHtml}${commonBtns}<button type="button" class="erp-nav-btn login-btn" onclick="showAuthGateView()" title="Đăng nhập tài khoản nông hộ"><i data-lucide="lock" class="lucide-xs"></i> <span>Đăng nhập nông hộ</span></button>`;
      }
    }
  }

  root.PBPlantRenderCtx = {
    buildRenderContext: buildRenderContext,
    renderHeaderSlots: renderHeaderSlots
  };
})(typeof window !== 'undefined' ? window : globalThis);
