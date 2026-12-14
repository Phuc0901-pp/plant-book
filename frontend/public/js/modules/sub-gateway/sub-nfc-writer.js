export async function writeNfcTagFlow(app) {
  let url = document.getElementById('text-public-plant-url')?.value;
  if (!url) {
    app.showToast('Không tìm thấy đường dẫn hồ sơ!', 'error');
    return;
  }
  if (!app.nfcBridge.isSupported()) {
    app.showToast('Trình duyệt không hỗ trợ Web NFC. Bạn có thể sao chép URL hoặc quét QR!', 'error');
    return;
  }

  const btn = document.getElementById('btn-write-nfc-tag');
  try {
    if (btn) btn.innerText = 'Đang chờ chạm thẻ...';
    app.showToast('Áp lưng điện thoại vào thẻ NFC để ghi dữ liệu...', 'info');

    let finalUid = document.getElementById('input-write-tag-uid')?.value.trim()
      || app.state.tagUid
      || app.nfcBridge.getLastScannedUid()
      || '';
    finalUid = finalUid ? finalUid.replace(/:/g, '').toUpperCase() : '';

    const targetPlant = app.state.createdPlant?.plant || app.state.createdPlant || app.state.selectedPlant;
    if (finalUid && targetPlant) {
      const plantId = targetPlant.id;
      const farmId = targetPlant.farm_id || app.state.selectedFarmId;
      url = `${window.location.origin}/${farmId}/${plantId}/${encodeURIComponent(finalUid)}`;
      const textUrl = document.getElementById('text-public-plant-url');
      if (textUrl) textUrl.value = url;
    }

    await app.nfcBridge.writeTagUrl(url);

    if (!finalUid && app.nfcBridge.getLastScannedUid()) {
      finalUid = app.nfcBridge.getLastScannedUid();
      app.updateActiveTagUid(finalUid);
    }

    if (targetPlant && targetPlant.id && app.state.token) {
      const plantId = targetPlant.id;
      try {
        const verifyRes = await fetch('/api/nfc/verify-write', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${app.state.token}`
          },
          body: JSON.stringify({ plant_id: plantId, nfc_uid: finalUid || null, written_url: url })
        });
        const verifyData = await verifyRes.json();
        if (verifyRes.ok && verifyData.message) {
          console.log('NFC write verified:', verifyData);
        }
      } catch (e) {
        console.warn('Verify-write error:', e);
      }

      if (finalUid) {
        try {
          await fetch(`/api/plants/${plantId}/nfc`, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${app.state.token}`
            },
            body: JSON.stringify({ nfc_uid: finalUid })
          });
        } catch (_) {}
      }
    }

    app.showToast('ĐÃ NẠP HỒ SƠ VÀO THẺ THÀNH CÔNG 100%!', 'success');
    if (btn) {
      btn.innerHTML = '<i data-lucide="check-circle" class="lucide-sm"></i> Đã Nạp Thẻ Thành Công';
      app.renderIcons();
    }

    const successCard = document.getElementById('nfc-write-success-card');
    if (successCard) {
      successCard.style.display = 'block';
      successCard.scrollIntoView({ behavior: 'smooth' });
    }
    app.renderIcons();
  } catch (err) {
    app.showToast('Lỗi khi ghi thẻ: ' + err.message, 'error');
    if (btn) {
      btn.innerHTML = '<i data-lucide="refresh-cw" class="lucide-sm"></i> Thử Lại Chạm Thẻ';
      app.renderIcons();
    }
  }
}
