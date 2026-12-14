export function bindPlantFormEvents(app) {
  document.getElementById('input-planting-date')?.addEventListener('change', (e) => {
    const calculated = app.calculatePlantAge(e.target.value);
    const ageInput = document.getElementById('input-plant-age');
    if (ageInput && calculated) {
      ageInput.value = calculated;
    }
  });

  document.querySelectorAll('.disease-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      const diseaseName = chip.dataset.disease;
      if (diseaseName === 'other') {
        const inp = document.getElementById('input-other-disease');
        if (inp) {
          const isShown = inp.style.display !== 'none';
          inp.style.display = isShown ? 'none' : 'block';
          chip.classList.toggle('active', !isShown);
          if (!isShown) inp.focus();
        }
        return;
      }

      if (diseaseName.includes('Chưa từng')) {
        app.selectedDiseases.clear();
        document.querySelectorAll('.disease-chip').forEach(c => c.classList.remove('active'));
        chip.classList.add('active');
        app.selectedDiseases.add(diseaseName);
        const inp = document.getElementById('input-other-disease');
        if (inp) inp.style.display = 'none';
      } else {
        const healthyChip = document.querySelector('.disease-chip.healthy');
        if (healthyChip) {
          healthyChip.classList.remove('active');
          app.selectedDiseases.delete(healthyChip.dataset.disease);
        }

        if (app.selectedDiseases.has(diseaseName)) {
          app.selectedDiseases.delete(diseaseName);
          chip.classList.remove('active');
        } else {
          app.selectedDiseases.add(diseaseName);
          chip.classList.add('active');
        }
      }
    });
  });

  const photoBox = document.getElementById('btn-trigger-photo');
  const photoInput = document.getElementById('input-plant-photo');
  photoBox?.addEventListener('click', (e) => {
    if (e.target.tagName !== 'INPUT') {
      photoInput?.click();
    }
  });

  photoInput?.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (file) {
      await app.processPlantPhoto(file);
    }
  });

  document.getElementById('btn-lock-gps')?.addEventListener('click', () => {
    const manualLat = document.getElementById('manual-lat-input')?.value.trim();
    const manualLng = document.getElementById('manual-lng-input')?.value.trim();

    if (manualLat && manualLng && !isNaN(parseFloat(manualLat)) && !isNaN(parseFloat(manualLng))) {
      if (app.gpsEngine) {
        const locked = app.gpsEngine.setManualCoord(manualLat, manualLng);
        app.state.gpsLocked = locked;
        app.showToast(`Đã khóa tọa độ thủ công: ${manualLat}, ${manualLng}`, 'success');
        document.getElementById('badge-gps-status').className = 'gps-accuracy-badge acc-excellent';
        document.getElementById('badge-gps-status').innerText = `ĐÃ KHÓA THỦ CÔNG (±1m)`;
        return;
      }
    }

    if (app.gpsEngine) {
      const locked = app.gpsEngine.lock();
      app.state.gpsLocked = locked;
      app.showToast(`Đã khóa tọa độ GPS! (Sai số: ±${locked.accuracy}m)`, 'success');
      document.getElementById('badge-gps-status').className = 'gps-accuracy-badge acc-excellent';
      document.getElementById('badge-gps-status').innerText = `ĐÃ KHÓA (±${locked.accuracy}m)`;
    }
  });

  document.getElementById('btn-toggle-manual-gps')?.addEventListener('click', () => {
    const wrap = document.getElementById('wrap-manual-gps');
    if (wrap) {
      const isHidden = wrap.style.display === 'none';
      wrap.style.display = isHidden ? 'block' : 'none';
      if (isHidden && app.state.gpsLocked) {
        document.getElementById('manual-lat-input').value = app.state.gpsLocked.latitude.toFixed(6);
        document.getElementById('manual-lng-input').value = app.state.gpsLocked.longitude.toFixed(6);
      }
    }
  });

  const submitPlant = async (e) => {
    e.preventDefault();
    await app.handleSavePlant();
  };
  document.getElementById('form-plant-detail')?.addEventListener('submit', submitPlant);
  document.getElementById('btn-submit-plant')?.addEventListener('click', submitPlant);
}
