(function (root) {
  function fmt() {
    return root.PBPlantsErpFormatters || {};
  }

  function renderHealthBadge(plant, esc) {
    var badgeEl = document.getElementById('erp-plant-health-badge');
    if (!badgeEl) return;
    var st = String(plant.health_status || '').toLowerCase();
    if (st.indexOf('tốt') !== -1 || st.indexOf('khỏe') !== -1 || st.indexOf('khoe') !== -1 || st === 'good') {
      badgeEl.style.background = '#22c55e';
      badgeEl.innerHTML = '<i data-lucide="check-circle-2" class="lucide-xs"></i> Khỏe mạnh';
    } else if (st.indexOf('chú ý') !== -1 || st.indexOf('chu y') !== -1 || st.indexOf('warning') !== -1) {
      badgeEl.style.background = '#f59e0b';
      badgeEl.innerHTML = '<i data-lucide="alert-triangle" class="lucide-xs"></i> Cần chăm sóc';
    } else if (st.indexOf('bệnh') !== -1 || st.indexOf('benh') !== -1 || st.indexOf('sick') !== -1) {
      badgeEl.style.background = '#ef4444';
      badgeEl.innerHTML = '<i data-lucide="shield-alert" class="lucide-xs"></i> Nhiễm bệnh';
    } else {
      badgeEl.style.background = '#3b82f6';
      badgeEl.innerHTML = '<i data-lucide="activity" class="lucide-xs"></i> ' + esc(plant.health_status || 'Bình thường');
    }
  }

  function renderCropHero(plant, growthMedia, deps) {
    var esc = deps.esc;
    var getCropImageSrc = deps.getCropImageSrc;
    var cleanType = String(plant.plant_type || 'Cây').replace(/\s*\([^)]*\)\s*$/g, '').trim() || plant.plant_type || 'Cây';
    var varietyStr = plant.plant_variety ? (cleanType + ' (' + plant.plant_variety + ')') : (plant.plant_type || 'Cây trồng');
    var hasReal = growthMedia.length > 0 && growthMedia[0].url && growthMedia[0].url.indexOf('photo-1587293852726-70cdb56c2866') === -1;
    var cropImgSrc = hasReal ? esc(growthMedia[0].url) : getCropImageSrc(plant.plant_type, plant.plant_variety);
    var headerImg = document.getElementById('erp-plant-crop-header-img');
    var tabImg = document.getElementById('erp-plant-crop-tab-img');
    if (headerImg) headerImg.src = cropImgSrc;
    if (tabImg) tabImg.src = cropImgSrc;
    var cropTitleEl = document.getElementById('erp-plant-crop-variety-title');
    if (cropTitleEl) cropTitleEl.textContent = varietyStr;
    var tagEl = document.getElementById('erp-plant-crop-source-tag');
    var descEl = document.getElementById('erp-plant-crop-type-desc');
    if (tagEl) {
      if (hasReal) {
        tagEl.style.background = '#d1fae5';
        tagEl.style.color = '#047857';
        tagEl.innerHTML = '<i data-lucide="camera" class="lucide-xs"></i> <span>Ảnh Chụp Thực Tế</span>';
        if (descEl) descEl.textContent = 'Ảnh chụp hiện trường sinh trưởng gần nhất của cây';
      } else {
        tagEl.style.background = '#e0f2fe';
        tagEl.style.color = '#0369a1';
        tagEl.innerHTML = '<i data-lucide="sprout" class="lucide-xs"></i> <span>Ảnh Giống Cây Trồng</span>';
        if (descEl) descEl.textContent = 'Ảnh minh họa chuẩn định danh cho giống ' + esc(plant.plant_variety || plant.plant_type || 'cây');
      }
    }
    return varietyStr;
  }

  function renderPastDiseases(plant, diseaseMedia, esc) {
    var container = document.getElementById('erp-plant-past-diseases-container');
    if (!container) return;
    var raw = (plant.data && plant.data.past_diseases) || plant.past_diseases || (plant.schema_data && plant.schema_data.past_diseases);
    var list = [];
    if (Array.isArray(raw)) {
      list = raw.filter(Boolean);
    } else if (typeof raw === 'string' && raw.trim()) {
      try {
        var parsed = JSON.parse(raw);
        list = Array.isArray(parsed) ? parsed : raw.split(',').map(function (s) { return s.trim(); });
      } catch (_) {
        list = raw.split(',').map(function (s) { return s.trim(); });
      }
    }
    var badgesHtml = '';
    if (!list.length || list.indexOf('Chưa từng nhiễm bệnh') !== -1 || list.indexOf('Chưa từng nhiễm bệnh (Cây khỏe)') !== -1) {
      badgesHtml = '<span style="display:inline-flex;align-items:center;gap:5px;background:#ecfdf5;color:#047857;border:1px solid #a7f3d0;padding:4px 10px;border-radius:8px;font-size:12px;font-weight:700;"><i data-lucide="shield-check" class="lucide-xs"></i> Cây khỏe mạnh, chưa từng ghi nhận bệnh dịch trước đây</span>';
    } else {
      badgesHtml = list.map(function (d) {
        return '<span style="display:inline-flex;align-items:center;gap:5px;background:#fff7ed;color:#c2410c;border:1px solid #fed7aa;padding:4px 10px;border-radius:8px;font-size:12px;font-weight:700;"><i data-lucide="shield-alert" class="lucide-xs"></i> ' + esc(d) + '</span>';
      }).join('');
    }
    var mediaHtml = '';
    if (diseaseMedia.length > 0) {
      var cards = diseaseMedia.map(function (dm) {
        var isVid = dm.media_type === 'video' || (dm.url && /\.(mp4|mov|webm)$/i.test(dm.url));
        var cap = dm.caption || 'Bệnh cây';
        var inner = isVid
          ? '<video src="' + esc(dm.url) + '" style="width:100%;height:100%;object-fit:cover;"></video><span style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,0.45);color:#fff;"><i data-lucide="play" class="lucide-xs"></i></span>'
          : '<img src="' + esc(dm.url) + '" alt="' + esc(cap) + '" style="width:100%;height:100%;object-fit:cover;">';
        return '<div style="flex-shrink:0;width:76px;text-align:center;"><div style="width:76px;height:58px;border-radius:8px;overflow:hidden;border:1.5px solid #f87171;position:relative;background:#0f172a;cursor:pointer;" onclick="if(window.openLightbox) openLightbox(\'' + esc(dm.url) + '\', \'' + (isVid ? 'video' : 'image') + '\')">' + inner + '</div><div style="font-size:10px;color:#991b1b;font-weight:700;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="' + esc(cap) + '">' + esc(cap) + '</div></div>';
      }).join('');
      mediaHtml = '<div style="margin-top:10px;background:#fff5f5;border:1.5px solid #fecaca;border-radius:12px;padding:10px 12px;"><div style="font-size:11.5px;font-weight:800;color:#b91c1c;display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;"><span style="display:flex;align-items:center;gap:5px;"><i data-lucide="shield-alert" class="lucide-xs"></i> Ảnh &amp; Video Bệnh Cây Đã Ghi Nhận</span><span style="background:#fee2e2;color:#991b1b;padding:1px 6px;border-radius:6px;font-size:10.5px;font-weight:800;">' + diseaseMedia.length + ' tệp</span></div><div style="display:flex;gap:8px;overflow-x:auto;padding-bottom:4px;">' + cards + '</div></div>';
    }
    container.innerHTML = badgesHtml + mediaHtml;
  }

  function renderProfileOverview(plant, deps) {
    var f = fmt();
    var esc = (deps && deps.esc) || f.defaultEsc;
    var farms = typeof (deps && deps.getFarmsCache) === 'function' ? (deps.getFarmsCache() || []) : [];
    var farmName = plant.farm_name || (farms.find(function (x) { return x.id == plant.farm_id; }) || {}).name || 'Trang trại';
    var plotStr = plant.plot_code || plant.location || 'Chưa phân lô';
    var allMedia = Array.isArray(plant.media) ? plant.media : [];
    var growthMedia = allMedia.filter(deps.isGrowthMedia);
    var diseaseMedia = allMedia.filter(deps.isDiseaseMedia);

    var titleEl = document.getElementById('erp-plant-modal-title');
    if (titleEl) titleEl.textContent = 'Hồ Sơ Cây Trồng #' + (plant.tree_code || plant.id);
    renderHealthBadge(plant, esc);
    var varietyStr = renderCropHero(plant, growthMedia, { esc: esc, getCropImageSrc: deps.getCropImageSrc });
    var subEl = document.getElementById('erp-plant-modal-subtitle');
    if (subEl) subEl.textContent = 'Trang trại: ' + farmName + ' · Lô: ' + plotStr + ' · Giống: ' + varietyStr;

    if (typeof deps.renderGallery === 'function') deps.renderGallery(growthMedia, plant);

    var ageVal = plant.plant_age || (plant.planting_date ? f.resolvePlantAge(plant.planting_date) : '—');
    var nfcVal = plant.nfc_uid || (plant.tags && plant.tags.length > 0 ? plant.tags[0].nfc_uid : null);
    var yieldVal = (plant.data && plant.data.initial_yield) || plant.initial_yield || (plant.schema_data && plant.schema_data.initial_yield);
    var setText = function (id, val) { var el = document.getElementById(id); if (el) el.textContent = val; };
    setText('erp-stat-plant-age', ageVal + (plant.planting_date ? (' (' + plant.planting_date + ')') : ''));
    setText('erp-stat-location', plotStr + (plant.row_number ? (' · Hàng ' + plant.row_number) : ''));
    setText('erp-stat-initial-yield', yieldVal ? String(yieldVal) : 'Chưa ghi nhận');
    setText('erp-stat-nfc-uid', nfcVal || 'Chưa gán thẻ');
    setText('erp-plant-detail-treecode', plant.tree_code || plant.id);
    setText('erp-plant-detail-type', plant.plant_type || '—');
    setText('erp-plant-detail-variety', plant.plant_variety || 'Chưa phân loại');
    setText('erp-plant-detail-planting-date', plant.planting_date ? (plant.planting_date + ' (' + ageVal + ')') : 'Chưa cập nhật');
    setText('erp-plant-detail-plot', plant.plot_code || plant.location || '—');
    setText('erp-plant-detail-row', plant.row_number ? ('Hàng số ' + plant.row_number) : '—');

    renderPastDiseases(plant, diseaseMedia, esc);

    var lat = parseFloat(plant.latitude);
    var lng = parseFloat(plant.longitude);
    var gpsText = (!isNaN(lat) && !isNaN(lng) && lat !== 0 && lng !== 0) ? (lat.toFixed(6) + ', ' + lng.toFixed(6)) : 'Chưa xác định tọa độ GPS';
    setText('erp-plant-gps-text', gpsText);
    setText('erp-plant-nfc-val', nfcVal || 'Chưa gán thẻ RFID');

    if (root.PBPlantsTable && typeof root.PBPlantsTable.attachProfileCopyControls === 'function') {
      root.PBPlantsTable.attachProfileCopyControls(plant, plant.farm_id || 0, esc);
    } else if (root.LucianCopy008 && typeof root.LucianCopy008.bind === 'function') {
      root.LucianCopy008.bind(document.getElementById('internal-plant-profile-modal') || document);
    }
  }

  root.PBPlantsErpOverview = {
    renderProfileOverview: renderProfileOverview
  };
})(typeof window !== 'undefined' ? window : globalThis);
