import { escHtml } from './sub-utils.js';

export function updateActiveTagUidUI(app, uid) {
  const cleanUid = uid && String(uid).trim() ? String(uid).replace(/:/g, '').trim().toUpperCase() : '';
  app.state.tagUid = cleanUid;

  const tagEl = document.getElementById('input-tag-uid');
  if (tagEl && tagEl.value !== cleanUid) tagEl.value = cleanUid;

  const writeTagEl = document.getElementById('input-write-tag-uid');
  if (writeTagEl && writeTagEl.value !== cleanUid) writeTagEl.value = cleanUid;

  const badge = document.getElementById('badge-write-uid-status');
  if (badge) {
    if (cleanUid) {
      badge.innerHTML = `<i data-lucide="check" style="width:11px; height:11px;"></i> Sẵn sàng: ${escHtml(cleanUid)}`;
      badge.style.background = '#dcfce7';
      badge.style.color = '#15803d';
    } else {
      badge.innerHTML = 'Chưa nhận diện';
      badge.style.background = '#e2e8f0';
      badge.style.color = '#475569';
    }
  }

  const plantObj = app.state.createdPlant?.plant || app.state.createdPlant || app.state.selectedPlant;
  if (plantObj && plantObj.id) {
    const plantId = plantObj.id;
    const farmId = plantObj.farm_id || app.state.selectedFarmId;
    const origin = window.location.origin;
    const updatedUrl = `${origin}/${farmId}/${plantId}${cleanUid ? `/${encodeURIComponent(cleanUid)}` : ''}`;

    const textUrl = document.getElementById('text-public-plant-url');
    if (textUrl) textUrl.value = updatedUrl;

    const linkPublic = document.getElementById('link-view-public-profile');
    if (linkPublic) linkPublic.href = updatedUrl;

    if (app.state.createdPlant) {
      app.state.createdPlant.public_url = updatedUrl;
      app.state.createdPlant.nfc_uid = cleanUid;
    }
  }

  app.renderIcons();
}

export function detectNfcSupportUI(app) {
  const badge = document.getElementById('nfc-detector-badge');
  if (!badge) return;
  if (app.nfcBridge.isSupported()) {
    badge.innerHTML = `<span class="pulse-dot"></span> <i data-lucide="radio" class="lucide-xs"></i> Web NFC Sẵn Sàng (Chạm thẻ để nạp)`;
    badge.className = 'nfc-badge-pill';
  } else {
    badge.innerHTML = `<span class="pulse-dot warning"></span> <i data-lucide="qr-code" class="lucide-xs"></i> Chế độ đường dẫn URL cấu hình công khai`;
    badge.className = 'nfc-badge-pill warning';
  }
  app.renderIcons();
}

export function startBackgroundNfcScan(app) {
  if (app.nfcBridge.isSupported()) {
    app.nfcBridge.scanTag(
      (data) => {
        const uid = data.cleanUid || data.serialNumber;
        app.updateActiveTagUid(uid);
        app.showToast(`Đã nhận diện Thẻ NFC: [${uid}]`, 'success');
      },
      () => {}
    );
  }
}

export async function scanWriteTagOnceFlow(app) {
  if (!app.nfcBridge.isSupported()) {
    app.showToast('Trình duyệt không hỗ trợ Web NFC. Vui lòng nhập mã UID thủ công.', 'warning');
    return;
  }
  const btn = document.getElementById('btn-scan-write-tag');
  try {
    if (btn) btn.innerHTML = '<i data-lucide="loader-2" class="lucide-spin lucide-xs"></i> Đang chạm...';
    app.renderIcons();
    app.showToast('Áp lưng điện thoại vào thẻ NFC để đọc UID...', 'info');
    const res = await app.nfcBridge.scanTagOnce(12000);
    if (res && res.cleanUid) {
      app.updateActiveTagUid(res.cleanUid);
      app.showToast(`Đã nhận diện UID thẻ: ${res.cleanUid}`, 'success');
    }
  } catch (err) {
    app.showToast(err.message, 'error');
  } finally {
    if (btn) btn.innerHTML = '<i data-lucide="radio"></i> Quét Thẻ';
    app.renderIcons();
  }
}
