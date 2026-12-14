import { SubGpsEngine } from '../../sub-gps-engine.js';
import { escHtml } from './sub-utils.js';

export function prepareNewPlantFormUI(app) {
  app.state.selectedPlant = null;
  app.selectedDiseases.clear();
  app.capturedPhotoBase64 = null;
  document.querySelectorAll('.disease-chip').forEach(c => c.classList.remove('active'));

  const codeEl = document.getElementById('input-tree-code');
  if (codeEl) codeEl.value = '';
  const tagEl = document.getElementById('input-tag-uid');
  if (tagEl && app.state.tagUid) tagEl.value = app.state.tagUid;
  document.getElementById('plant-form-title').innerText = 'Khai Báo Cây Trồng Chi Tiết';

  const currentFarm = (app.state.farms || []).find(f => f.id === app.state.selectedFarmId) || (app.state.farms && app.state.farms[0]);
  if (currentFarm) {
    const pucInput = document.getElementById('input-passport-puc');
    if (pucInput) pucInput.value = currentFarm.puc_code || 'VN-TB-PUC-001';

    const certNumInput = document.getElementById('input-passport-cert-number');
    if (certNumInput) certNumInput.value = currentFarm.vietgap_cert_number || 'VG-2026-TB-8899';

    const certOrgInput = document.getElementById('input-passport-cert-org');
    if (certOrgInput) certOrgInput.value = currentFarm.vietgap_cert_org || 'Trung tâm Giám định & Chứng nhận Nông nghiệp (AgriCert)';

    const seedInput = document.getElementById('input-passport-seed-origin');
    if (seedInput && !seedInput.value) seedInput.value = 'Viện Cây Ăn Quả Miền Nam (SOFRI) - F1';

    const batchInput = document.getElementById('input-passport-batch-code');
    if (batchInput) {
      const pucPrefix = currentFarm.puc_code || 'VN-TB';
      const year = new Date().getFullYear();
      batchInput.value = `${pucPrefix}-${year}-LOT-A1`;
    }
  }
  app.renderIcons();
}

export function prepareExistingPlantBindUI(app, plant) {
  app.state.selectedPlant = plant;
  const origin = window.location.origin;
  const nfcUid = plant.nfc_uid || app.state.tagUid || '';
  const publicUrl = `${origin}/${plant.farm_id}/${plant.id}${nfcUid ? `/${encodeURIComponent(nfcUid)}` : ''}`;

  app.state.createdPlant = {
    ...plant,
    public_url: publicUrl,
    nfc_uid: nfcUid
  };

  document.getElementById('text-public-plant-url').value = publicUrl;
  document.getElementById('link-view-public-profile').href = publicUrl;
  document.getElementById('write-tree-info-text').innerText = `Cây #${plant.tree_code || plant.id} (${plant.plant_variety || 'Cây trồng'})`;

  const successCard = document.getElementById('nfc-write-success-card');
  if (successCard) successCard.style.display = 'none';

  app.updateActiveTagUid(nfcUid);
  app.showView('view-nfc-write');
}

export function startGpsEngineFlow(app) {
  if (app.gpsEngine) {
    app.gpsEngine.stop();
  }

  const badge = document.getElementById('badge-gps-status');
  const coordsText = document.getElementById('text-gps-live-coords');
  const guidance = document.getElementById('text-gps-guidance');

  app.gpsEngine = new SubGpsEngine({
    targetAccuracy: 2.0,
    onUpdate: (data) => {
      if (data.error) {
        if (badge) {
          badge.className = 'gps-accuracy-badge acc-poor';
          badge.innerText = 'LỖI GPS';
        }
        if (coordsText) coordsText.innerText = data.error;
        return;
      }

      if (badge) {
        badge.className = `gps-accuracy-badge acc-${data.quality}`;
        badge.innerText = `±${data.accuracy}m (${data.sampleCount} mẫu)`;
      }

      if (coordsText) {
        coordsText.innerText = `Lat: ${data.latitude.toFixed(6)} | Lng: ${data.longitude.toFixed(6)}`;
      }

      if (guidance && data.statusText) {
        guidance.innerHTML = `<i data-lucide="satellite" class="lucide-xs"></i> <strong>Trạng thái:</strong> ${escHtml(data.statusText)}`;
        app.renderIcons();
      }
    },
    onLock: (locked) => {
      app.state.gpsLocked = locked;
    }
  });

  app.gpsEngine.start();
}
