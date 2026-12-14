export async function processPlantPhotoFile(app, file) {
  try {
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxDim = 1200;
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w > h) { h = Math.round((h * maxDim) / w); w = maxDim; }
          else { w = Math.round((w * maxDim) / h); h = maxDim; }
        }
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);

        const nowStr = new Date().toLocaleString('vi-VN');
        const gpsStr = app.state.gpsLocked
          ? `GPS: ${app.state.gpsLocked.latitude.toFixed(6)}, ${app.state.gpsLocked.longitude.toFixed(6)}`
          : 'GPS: TBSG VIRTUAL FIELD';
        const watermarkText = `TBSG AGTECH · ${nowStr} · ${gpsStr}`;

        ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
        ctx.fillRect(0, h - 36, w, 36);
        ctx.fillStyle = '#34d399';
        ctx.font = 'bold 14px monospace';
        ctx.fillText(watermarkText, 12, h - 14);

        app.capturedPhotoBase64 = canvas.toDataURL('image/jpeg', 0.85);

        document.getElementById('photo-upload-placeholder').style.display = 'none';
        const previewWrap = document.getElementById('wrap-photo-preview');
        const previewImg = document.getElementById('img-photo-preview');
        const watermarkOverlay = document.getElementById('text-photo-watermark');
        if (previewWrap && previewImg) {
          previewWrap.style.display = 'block';
          previewImg.src = app.capturedPhotoBase64;
          if (watermarkOverlay) watermarkOverlay.innerText = watermarkText;
        }
        app.showToast('Đã tải và đóng dấu Watermark ảnh thực địa!', 'success');
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  } catch (err) {
    app.showToast('Lỗi xử lý ảnh: ' + err.message, 'error');
  }
}

export async function savePlantFlow(app) {
  if (!app.state.token) {
    app.showToast('Vui lòng đăng nhập trước!', 'error');
    return;
  }

  const treeCode = document.getElementById('input-tree-code')?.value.trim();
  const variety = document.getElementById('input-plant-variety')?.value.trim();
  const plantingDate = document.getElementById('input-planting-date')?.value;
  const plantAge = document.getElementById('input-plant-age')?.value.trim();
  const plotCode = document.getElementById('input-plot-code')?.value.trim();
  const rowNumber = document.getElementById('input-row-number')?.value;
  const tagUid = document.getElementById('input-tag-uid')?.value.trim() || app.state.tagUid;
  const initialYield = document.getElementById('input-initial-yield')?.value;
  const health = document.getElementById('input-health-status')?.value;
  const growthStage = document.getElementById('input-growth-stage')?.value;

  const passportPuc = document.getElementById('input-passport-puc')?.value.trim();
  const passportStandard = document.getElementById('input-passport-standard')?.value;
  const passportCertNumber = document.getElementById('input-passport-cert-number')?.value.trim();
  const passportCertOrg = document.getElementById('input-passport-cert-org')?.value.trim();
  const passportSeedOrigin = document.getElementById('input-passport-seed-origin')?.value.trim();
  const passportBatchCode = document.getElementById('input-passport-batch-code')?.value.trim();

  const pastDiseases = Array.from(app.selectedDiseases);
  const otherDiseaseInput = document.getElementById('input-other-disease')?.value.trim();
  if (otherDiseaseInput && !pastDiseases.includes(otherDiseaseInput)) {
    pastDiseases.push(otherDiseaseInput);
  }

  const manualLat = document.getElementById('manual-lat-input')?.value.trim();
  const manualLng = document.getElementById('manual-lng-input')?.value.trim();

  let lat = app.state.gpsLocked ? app.state.gpsLocked.latitude : null;
  let lng = app.state.gpsLocked ? app.state.gpsLocked.longitude : null;
  let acc = app.state.gpsLocked ? app.state.gpsLocked.accuracy : null;

  if (manualLat && manualLng && !isNaN(parseFloat(manualLat)) && !isNaN(parseFloat(manualLng))) {
    lat = parseFloat(manualLat);
    lng = parseFloat(manualLng);
    acc = 1.0;
  }

  try {
    const btn = document.getElementById('btn-submit-plant');
    if (btn) btn.innerText = 'Đang lưu cây...';

    const payload = {
      farm_id: app.state.selectedFarmId,
      tree_code: treeCode || null,
      plant_variety: variety || 'Sầu riêng Ri6',
      plant_type: variety || 'Sầu riêng',
      planting_date: plantingDate || null,
      plant_age: plantAge || null,
      plot_code: plotCode || 'A1',
      row_number: rowNumber ? parseInt(rowNumber) : 1,
      latitude: lat,
      longitude: lng,
      gps_accuracy: acc,
      nfc_uid: tagUid || null,
      initial_yield: initialYield ? parseFloat(initialYield) : 0,
      health_status: health || 'Tốt',
      initial_growth_stage: growthStage || 'Nuôi trái / Phát triển trái',
      photo_url: app.capturedPhotoBase64 || null,
      past_diseases: pastDiseases,
      puc_code: passportPuc || null,
      passport_standard: passportStandard || null,
      vietgap_cert_number: passportCertNumber || null,
      vietgap_cert_org: passportCertOrg || null,
      seed_origin: passportSeedOrigin || null,
      batch_code: passportBatchCode || null
    };

    const res = await fetch('/api/plants/single-provision', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${app.state.token}`
      },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Lưu cây thất bại.');

    app.state.createdPlant = data;
    app.updateActiveTagUid(data.nfc_uid || tagUid);

    const finalUrl = data.hierarchical_url || data.public_url;
    document.getElementById('text-public-plant-url').value = finalUrl;
    document.getElementById('link-view-public-profile').href = finalUrl;
    const displayCode = data.plant?.tree_code || data.plant?.id || data.id;
    const displayVariety = data.plant?.plant_variety || data.plant_variety || 'Cây trồng';
    document.getElementById('write-tree-info-text').innerText = `Cây #${displayCode} (${displayVariety})`;

    const successCard = document.getElementById('nfc-write-success-card');
    if (successCard) successCard.style.display = 'none';

    app.showToast('Đã lưu cây! Hãy chạm thẻ để nạp hồ sơ.', 'success');
    app.showView('view-nfc-write');
  } catch (err) {
    app.showToast(err.message, 'error');
  } finally {
    const btn = document.getElementById('btn-submit-plant');
    if (btn) btn.innerText = 'Lưu Cây & Chuẩn Bị Nạp Thẻ';
  }
}
