export async function performSubLogin(app) {
  const email = document.getElementById('login-email')?.value.trim();
  const password = document.getElementById('login-password')?.value.trim();
  if (!email || !password) {
    app.showToast('Vui lòng nhập đầy đủ thông tin!', 'error');
    return;
  }

  const btn = document.getElementById('btn-submit-login');
  try {
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<i data-lucide="loader-2" class="lucide-spin" style="width:16px;height:16px;"></i> Đang đăng nhập...';
      app.renderIcons();
    }

    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify({ email, password })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Đăng nhập thất bại.');

    app.state.token = data.token;
    app.state.user = data.user;
    const encId = data.encrypted_user_id || data.user?.encrypted_user_id;
    if (encId) {
      app.state.encryptedUserId = encId;
      app.updateEncryptedUrl(encId);
    }
    localStorage.setItem('pb_token', data.token);
    localStorage.removeItem('token');
    localStorage.setItem('user', JSON.stringify(data.user));

    if (data.user?.role === 'admin') {
      app.showToast('Đăng nhập thành công với quyền QUẢN TRỊ VIÊN!', 'success');
    } else {
      app.showToast('Đăng nhập thành công!', 'success');
    }

    if (window.location.search) {
      window.history.replaceState({}, '', window.location.pathname);
    }

    try {
      await app.loadUserFarms();
    } catch (e) {
      console.warn('loadUserFarms error:', e);
    }
    app.showView('view-farm-hub');
  } catch (err) {
    app.showToast(err.message, 'error');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<i data-lucide="log-in"></i> Đăng Nhập';
      app.renderIcons();
    }
  }
}

export async function captureFarmGps() {
  if (!('geolocation' in navigator)) return;
  const txt = document.getElementById('text-farm-gps-status');
  if (txt) txt.innerText = 'Đang lấy GPS vị trí vườn...';

  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const lat = pos.coords.latitude.toFixed(6);
      const lng = pos.coords.longitude.toFixed(6);
      const acc = pos.coords.accuracy ? ` (±${Math.round(pos.coords.accuracy)}m)` : '';
      document.getElementById('reg-farm-lat').value = lat;
      document.getElementById('reg-farm-lng').value = lng;
      if (txt) txt.innerHTML = `<strong>Tọa độ:</strong> ${lat}, ${lng} <span style="color:#059669; font-weight:700;">${acc}</span>`;
    },
    () => {
      if (txt) txt.innerText = 'Không thể lấy GPS (Có thể nhập thủ công sau)';
    },
    { enableHighAccuracy: true, timeout: 10000 }
  );
}

export async function performSubRegister(app) {
  const fullName = document.getElementById('reg-fullname')?.value.trim();
  const phone = document.getElementById('reg-phone')?.value.trim();
  const password = document.getElementById('reg-password')?.value.trim();
  const farmName = document.getElementById('reg-farm-name')?.value.trim();
  const farmLat = document.getElementById('reg-farm-lat')?.value;
  const farmLng = document.getElementById('reg-farm-lng')?.value;

  if (!phone || !password) {
    app.showToast('Số điện thoại và mật khẩu là bắt buộc!', 'error');
    return;
  }

  try {
    const btn = document.getElementById('btn-submit-register');
    if (btn) btn.innerText = 'Đang thiết lập...';

    const res = await fetch('/api/auth/onboard-lead', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        full_name: fullName,
        phone,
        password,
        farm_name: farmName,
        farm_latitude: farmLat || null,
        farm_longitude: farmLng || null,
        source_tag_uid: app.state.tagUid
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Đăng ký thất bại.');

    app.state.token = data.token;
    app.state.user = data.user;
    app.state.selectedFarmId = data.farm ? data.farm.id : data.user.farm_id;
    const encId = data.encrypted_user_id || data.user?.encrypted_user_id;
    if (encId) {
      app.state.encryptedUserId = encId;
      app.updateEncryptedUrl(encId);
    }
    localStorage.setItem('pb_token', data.token);
    localStorage.removeItem('token');
    localStorage.setItem('user', JSON.stringify(data.user));

    app.showToast('Khởi tạo tài khoản & Nông trại thành công!', 'success');
    await app.loadUserFarms();

    app.prepareNewPlantForm();
    app.showView('view-plant-form');
    app.startGpsEngine();
  } catch (err) {
    app.showToast(err.message, 'error');
  } finally {
    const btn = document.getElementById('btn-submit-register');
    if (btn) btn.innerText = 'Kích Hoạt Tài Khoản & Tạo Vườn';
  }
}

export function performSubLogout(app) {
  localStorage.removeItem('pb_token');
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  app.state.token = null;
  app.state.user = null;
  app.state.farms = [];
  app.state.selectedFarmId = null;
  app.state.encryptedUserId = null;
  window.history.pushState({}, '', '/sub');
  app.showToast('Đã đăng xuất tài khoản.', 'info');
}
