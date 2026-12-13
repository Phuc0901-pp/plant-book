(function (root) {
  function showAuthGateView() {
    if (root.currentPlantData && root.populateGateInfo) {
      root.populateGateInfo(root.currentPlantData);
    }
    document.getElementById('plant-view').style.display = 'none';
    document.getElementById('auth-gate-view').style.display = 'block';
    const errBox = document.getElementById('gate-login-error');
    if (errBox) errBox.style.display = 'none';
    root.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function enterReadOnlyMode() {
    document.getElementById('auth-gate-view').style.display = 'none';
    document.getElementById('loader').style.display = 'none';
    await root.renderPlant(root.currentPlantData, false);
    root.showPublicToast('Đang ở chế độ xem chi tiết canh tác (Chỉ đọc).');
  }

  async function doGateLogin() {
    const emailInput = document.getElementById('gate-login-email');
    const passInput = document.getElementById('gate-login-pass');
    const btn = document.getElementById('btn-gate-login');
    const errBox = document.getElementById('gate-login-error');
    const errText = document.getElementById('gate-login-error-text');
    if (!emailInput || !passInput) return;

    const email = emailInput.value.trim();
    const password = passInput.value;
    if (!email || !password) return;

    const oldBtnText = btn.innerHTML;
    btn.innerHTML = '<i data-lucide="loader-2" class="lucide-spin lucide-sm"></i> Đang xác thực...';
    btn.disabled = true;
    errBox.style.display = 'none';

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Đăng nhập không thành công.');

      localStorage.setItem('pb_token', data.token);
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));

      if (root.pendingBindingFarm) {
        const pFarm = root.pendingBindingFarm;
        if (!root.userHasFarmAccess(data.user, pFarm.farmId, pFarm)) {
          errText.textContent = `Tài khoản "${data.user.full_name || data.user.email}" không thuộc nông trại này. Vui lòng đăng nhập tài khoản nông trại "${pFarm.farmName || 'này'}" hoặc Admin.`;
          errBox.style.display = 'flex';
          return;
        }

        if (pFarm.nfcUid) {
          try {
            const checkRes = await fetch(`/api/plants/public-by-farm-uid/${encodeURIComponent(pFarm.farmId)}/${encodeURIComponent(pFarm.nfcUid)}`);
            const checkData = await checkRes.json();
            if (checkRes.ok && checkData.assigned && checkData.plant) {
              root.pendingBindingFarm = null;
              root.currentPlantData = checkData.plant;
              history.replaceState({}, '', `/${pFarm.farmId}/public/${encodeURIComponent(checkData.plant.nfc_uid || pFarm.nfcUid)}`);
              document.getElementById('auth-gate-view').style.display = 'none';
              root.showPublicToast(`Chào mừng ${data.user.full_name || data.user.email}! Đang mở hồ sơ cây #${checkData.plant.tree_code || checkData.plant.id}.`);
              await root.renderPlant(checkData.plant, true);
              return;
            }
          } catch (_) {}

          root.pendingBindingFarm = null;
          document.getElementById('auth-gate-view').style.display = 'none';
          root.showPublicToast(`Chào mừng ${data.user.full_name || data.user.email}! Đang mở giao diện gán thẻ.`);
          root.initFieldBindingModule(pFarm.farmId, pFarm.farmName, pFarm.pucCode, pFarm.nfcUid, pFarm.inInventory, pFarm.inventoryWarning);
          return;
        }
        root.pendingBindingFarm = null;
        document.getElementById('auth-gate-view').style.display = 'none';
        root.showPublicToast(`Chào mừng ${data.user.full_name || data.user.email}!`);
        await root.loadFarmPortal(pFarm.farmId);
        return;
      }

      if (root.userHasPlantAccess(data.user, root.currentPlantData)) {
        document.getElementById('auth-gate-view').style.display = 'none';
        root.showPublicToast(`Chào mừng ${data.user.full_name || data.user.email}! Bạn đã mở quyền cập nhật canh tác.`);
        await root.renderPlant(root.currentPlantData, true);
      } else {
        errText.textContent = `Tài khoản "${data.user.full_name || data.user.email}" thuộc trang trại khác. Chỉ tài khoản nông hộ thuộc trang trại "${root.currentPlantData?.farm_name || 'này'}" hoặc Admin mới có quyền cập nhật cây này.`;
        errBox.style.display = 'flex';
      }
    } catch (err) {
      errText.textContent = err.message;
      errBox.style.display = 'flex';
    } finally {
      btn.innerHTML = oldBtnText;
      btn.disabled = false;
    }
  }

  function renderRevokedTagView(nfcUid, errorMsg) {
    const esc = root.PBPlantFormatters ? root.PBPlantFormatters.esc : String;
    document.getElementById('loader').style.display = 'none';
    const errorView = document.getElementById('error-view');
    if (errorView) {
      errorView.style.display = 'block';
      errorView.innerHTML = `
        <div style="text-align:center; padding:36px 20px; background:#fff; border-radius:18px; border:2px solid #ef4444; max-width:480px; margin:40px auto; box-shadow:0 12px 30px rgba(0,0,0,0.08);">
          <div style="width:68px; height:68px; background:#fee2e2; border-radius:50%; display:inline-flex; align-items:center; justify-content:center; font-size:30px; color:#dc2626; margin-bottom:16px; border:2px solid #fca5a5;">
            <i data-lucide="ban" class="lucide-sm"></i>
          </div>
          <h2 style="font-size:20px; font-weight:800; color:#991b1b; margin-bottom:10px;">Thẻ NFC Đã Bị Thu Hồi</h2>
          <p style="font-size:13.5px; color:#475569; line-height:1.6; margin-bottom:18px;">
            Mã thẻ <strong>${esc(nfcUid || 'NFC')}</strong> đã được thu hồi hoặc thay thế bằng thẻ định danh mới.<br>
            Đường dẫn công khai theo thẻ cũ này đã bị <strong>đóng băng truy cập</strong> theo quy chuẩn bảo mật 1 Cây - 1 Thẻ.
          </p>
          <div style="background:#f0fdf4; border:1px solid #86efac; border-radius:10px; padding:12px; font-size:12.5px; color:#166534; margin-bottom:20px; text-align:left; display:flex; gap:10px; align-items:center;">
            <i data-lucide="shield-check" class="lucide-sm" style="color:#16a34a; font-size:18px; flex-shrink:0;"></i>
            <span><strong>Lịch sử canh tác được bảo toàn:</strong> Toàn bộ nhật ký canh tác, phân thuốc, tưới tiêu và chứng nhận VietGAP của cây trồng vẫn được lưu trữ an toàn 100% trong hệ thống.</span>
          </div>
          <a href="/" style="display:inline-block; background:#0f172a; color:#fff; text-decoration:none; padding:10px 20px; border-radius:10px; font-size:13px; font-weight:700;">
            <i data-lucide="home" class="lucide-sm"></i> Về trang chủ
          </a>
        </div>
      `;
    }
  }

  root.PBPlantGateLogin = {
    showAuthGateView: showAuthGateView,
    enterReadOnlyMode: enterReadOnlyMode,
    doGateLogin: doGateLogin,
    renderRevokedTagView: renderRevokedTagView
  };
})(typeof window !== 'undefined' ? window : globalThis);
