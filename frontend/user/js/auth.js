import { API, api, token, setToken, clearToken, setCurrentUser, currentUser } from './core/api.js';
import { showPage } from './core/router.js';
import { connectWebSocket, closeWebSocket } from './core/websocket.js';

export function resetLoginBtnState() {
  const btn = document.getElementById('login-btn');
  if (btn) {
    btn.innerHTML = '<span id="login-btn-text"><i data-lucide="log-in" class="lucide-sm"></i> Đăng nhập</span>';
    btn.disabled = false;
  }
}
window.resetLoginBtnState = resetLoginBtnState;

async function doLogin() {
  const email = document.getElementById('login-email')?.value.trim();
  const pass  = document.getElementById('login-pass')?.value;
  const errEl = document.getElementById('login-error');
  const btn   = document.getElementById('login-btn');

  if (errEl) errEl.style.display = 'none';
  if (btn)   { btn.innerHTML = '<span class="spinner"></span> Đang đăng nhập...'; btn.disabled = true; }

  try {
    const res  = await fetch(`${API}/auth/login`, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ email, password: pass })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Đăng nhập thất bại');

    if (data.user.role === 'admin') {
      localStorage.setItem('pb_token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
      if (btn) btn.innerHTML = '<span class="spinner"></span> Đang chuyển hướng Quản trị...';
      window.location.href = '/admin';
      return;
    }

    setToken(data.token);
    setCurrentUser(data.user);
    localStorage.setItem('user', JSON.stringify(data.user));
    resetLoginBtnState();
    showApp();

  } catch (err) {
    if (errEl) {
      const errText = document.getElementById('login-error-text');
      if (errText) errText.textContent = err.message;
      else errEl.textContent = err.message;
      errEl.style.display = 'flex';
    }
    resetLoginBtnState();
  }
}

document.getElementById('login-pass')?.addEventListener('keydown', e => {
  if (e.key === 'Enter') doLogin();
});

window.doLogin = doLogin;

function togglePasswordVisibility() {
  const passInput = document.getElementById('login-pass');
  const icon = document.getElementById('toggle-pass-icon');
  if (!passInput || !icon) return;
  const isPass = passInput.type === 'password';
  passInput.type = isPass ? 'text' : 'password';
  icon.setAttribute('data-lucide', isPass ? 'eye-off' : 'eye');
  if (window.lucide) lucide.createIcons({ targets: [icon.parentElement || icon] });
}
window.togglePasswordVisibility = togglePasswordVisibility;

function openForgotPasswordModal() {
  const modal = document.getElementById('forgot-modal');
  const errEl = document.getElementById('forgot-error');
  const identity = document.getElementById('forgot-identity');
  const note = document.getElementById('forgot-note');
  if (errEl) errEl.style.display = 'none';
  if (identity) identity.value = '';
  if (note) note.value = '';
  if (modal) {
    modal.style.display = 'flex';
    if (typeof window.refreshIcons === 'function') window.refreshIcons();
  }
}
window.openForgotPasswordModal = openForgotPasswordModal;

function closeForgotPasswordModal() {
  const modal = document.getElementById('forgot-modal');
  if (modal) modal.style.display = 'none';
}
window.closeForgotPasswordModal = closeForgotPasswordModal;

async function submitForgotPasswordRequest() {
  const identity = document.getElementById('forgot-identity')?.value.trim();
  const note = document.getElementById('forgot-note')?.value.trim();
  const errEl = document.getElementById('forgot-error');
  const btn = document.getElementById('forgot-submit-btn');

  if (!identity) {
    if (errEl) {
      document.getElementById('forgot-error-text').textContent = 'Vui lòng nhập Email hoặc Số điện thoại.';
      errEl.style.display = 'flex';
    }
    return;
  }

  if (errEl) errEl.style.display = 'none';
  if (btn) { btn.innerHTML = '<span class="spinner"></span> Đang gửi...'; btn.disabled = true; }

  try {
    const res = await fetch(`${API}/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identity, note })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Gửi yêu cầu thất bại.');

    alert(data.message);
    closeForgotPasswordModal();
  } catch (err) {
    if (errEl) {
      document.getElementById('forgot-error-text').textContent = err.message;
      errEl.style.display = 'flex';
    }
  } finally {
    if (btn) { btn.innerHTML = '<span id="forgot-submit-text"><i data-lucide="send" class="lucide-sm"></i> Gửi yêu cầu</span>'; btn.disabled = false; }
  }
}
window.submitForgotPasswordRequest = submitForgotPasswordRequest;

export async function logout() {
  closeWebSocket();
  if (token) {
    try {
      await api('/auth/logout', { method: 'POST' });
    } catch (e) {
      console.warn('API logout skipped/offline:', e?.message || e);
    }
  }
  clearToken();
  setCurrentUser(null);

  resetLoginBtnState();

  const emailInput = document.getElementById('login-email');
  const passInput  = document.getElementById('login-pass');
  if (emailInput) emailInput.value = '';
  if (passInput)  passInput.value = '';

  const errEl = document.getElementById('login-error');
  if (errEl) errEl.style.display = 'none';

  window.history.replaceState({}, document.title, '/user');

  const app       = document.getElementById('app');
  const loginPage = document.getElementById('login-page');
  if (app)       app.style.display       = 'none';
  if (loginPage) loginPage.style.display = 'flex';
  if (window.LucianRouteLoader && typeof window.LucianRouteLoader.done === 'function') {
    window.LucianRouteLoader.done();
  }
  if (typeof window.renderMascot === 'function') {
    window.renderMascot();
  }
}

window.logout = logout;

function showApp() {
  resetLoginBtnState();
  const app       = document.getElementById('app');
  const loginPage = document.getElementById('login-page');
  if (loginPage) loginPage.style.display = 'none';
  if (app)       app.style.display       = 'flex';

  if (typeof window.refreshIcons === 'function') {
    window.refreshIcons();
  }
  if (window.LucianRouteLoader && typeof window.LucianRouteLoader.done === 'function') {
    window.LucianRouteLoader.done();
  }

  const user = currentUser;
  const nameEl  = document.getElementById('sb-user-name');
  const emailEl = document.getElementById('sb-user-email');
  if (nameEl)  nameEl.textContent  = user?.name || user?.full_name || '—';
  if (emailEl) emailEl.textContent = user?.phone || user?.email || '—';

  const rolePill = document.getElementById('sb-role-pill');
  if (rolePill) {
    if (user?.account_tier === 'pro') {
      rolePill.innerHTML = '<i data-lucide="crown" class="lucide-sm" style="font-size:10px; color:#fde047"></i> Nông hộ PRO';
      rolePill.style.background = 'linear-gradient(135deg, #064e3b, #047857)';
      rolePill.style.color = '#ffffff';
      rolePill.style.border = '1px solid #059669';
    } else {
      rolePill.innerHTML = '<i data-lucide="user" class="lucide-sm" style="font-size:9px"></i> Nông hộ NORMAL';
      rolePill.style.background = '#f1f5f9';
      rolePill.style.color = '#475569';
      rolePill.style.border = '1px solid #cbd5e1';
    }
  }

  const settingNameEl  = document.getElementById('setting-user-name');
  const settingEmailEl = document.getElementById('setting-user-email');
  if (settingNameEl)  settingNameEl.textContent  = user?.full_name || user?.name || '—';
  if (settingEmailEl) settingEmailEl.textContent = user?.phone || user?.email || '—';

  if (typeof window.applySubRoleUiRestrictions === 'function') {
    window.applySubRoleUiRestrictions(user);
  }

  if (typeof window.handleRouteFromHash === 'function') {
    window.handleRouteFromHash();
  } else {
    showPage('home');
  }
  connectWebSocket();
  if (typeof window.renderMascot === 'function') {
    window.renderMascot();
  }
}

window.addEventListener('load', async () => {
  resetLoginBtnState();
  if (!token) {
    if (window.LucianRouteLoader && typeof window.LucianRouteLoader.done === 'function') {
      window.LucianRouteLoader.done();
    }
    if (window.location.pathname.startsWith('/usr-') || window.location.pathname.startsWith('/user') || window.location.search || window.location.hash) {
      window.history.replaceState({}, document.title, '/user');
    }
    return;
  }

  try {
    const me = await api('/auth/me');

    if (me.role === 'admin') {
      window.location.replace('/admin');
      return;
    }

    setCurrentUser(me);
    showApp();
  } catch {
    logout();
  }
});

let currentRegStep = 1;

function openRegisterModal() {
  currentRegStep = 1;
  updateRegStepUI();
  const modal = document.getElementById('register-modal');
  const errEl = document.getElementById('reg-error');
  if (errEl) errEl.style.display = 'none';

  if (document.getElementById('reg-phone')) document.getElementById('reg-phone').value = '';
  if (document.getElementById('reg-pass')) document.getElementById('reg-pass').value = '';
  if (document.getElementById('reg-pass-confirm')) document.getElementById('reg-pass-confirm').value = '';
  if (document.getElementById('reg-name')) document.getElementById('reg-name').value = '';
  if (document.getElementById('reg-dob')) document.getElementById('reg-dob').value = '';
  if (document.getElementById('reg-plant-type')) document.getElementById('reg-plant-type').value = '';
  if (document.getElementById('reg-plant-variety')) document.getElementById('reg-plant-variety').value = '';
  if (document.getElementById('reg-plant-age')) document.getElementById('reg-plant-age').value = '';
  if (document.getElementById('reg-farm-area')) document.getElementById('reg-farm-area').value = '';
  if (document.getElementById('reg-consent-all')) { document.getElementById('reg-consent-all').checked = false; document.getElementById('reg-consent-all').indeterminate = false; }
  if (document.getElementById('reg-consent-privacy')) document.getElementById('reg-consent-privacy').checked = false;
  if (document.getElementById('reg-consent-terms')) document.getElementById('reg-consent-terms').checked = false;

  if (modal) {
    modal.style.display = 'flex';
    if (typeof window.initLucianConsent === 'function') window.initLucianConsent(modal);
    if (typeof window.refreshIcons === 'function') window.refreshIcons();
  }
}
window.openRegisterModal = openRegisterModal;

function closeRegisterModal() {
  const modal = document.getElementById('register-modal');
  if (modal) modal.style.display = 'none';
}
window.closeRegisterModal = closeRegisterModal;

function updateRegStepUI() {
  const errEl = document.getElementById('reg-error');
  if (errEl) errEl.style.display = 'none';

  const s1 = document.getElementById('reg-step-1');
  const s2 = document.getElementById('reg-step-2');
  const s3 = document.getElementById('reg-step-3');
  if (s1) s1.style.display = currentRegStep === 1 ? 'block' : 'none';
  if (s2) s2.style.display = currentRegStep === 2 ? 'block' : 'none';
  if (s3) s3.style.display = currentRegStep === 3 ? 'block' : 'none';

  const titleEl = document.getElementById('reg-modal-title');
  if (titleEl) titleEl.innerHTML = `<i data-lucide="user-plus" class="lucide-sm" style="color:var(--green)"></i> Đăng ký tài khoản Nông hộ (Bước ${currentRegStep}/3)`;

  const dot1 = document.getElementById('step-dot-1');
  const dot2 = document.getElementById('step-dot-2');
  const dot3 = document.getElementById('step-dot-3');

  if (dot1) {
    dot1.style.background = currentRegStep >= 1 ? 'var(--green)' : '#e2e8f0';
    dot1.style.color = currentRegStep >= 1 ? 'white' : '#64748b';
  }
  if (dot2) {
    dot2.style.background = currentRegStep >= 2 ? 'var(--green)' : '#e2e8f0';
    dot2.style.color = currentRegStep >= 2 ? 'white' : '#64748b';
  }
  if (dot3) {
    dot3.style.background = currentRegStep >= 3 ? 'var(--green)' : '#e2e8f0';
    dot3.style.color = currentRegStep >= 3 ? 'white' : '#64748b';
  }

  const prevBtn = document.getElementById('reg-prev-btn');
  const nextBtn = document.getElementById('reg-next-btn');
  const submitBtn = document.getElementById('reg-submit-btn');

  if (prevBtn) prevBtn.style.display = currentRegStep > 1 ? 'inline-flex' : 'none';
  if (nextBtn) {
    nextBtn.style.display = currentRegStep === 3 ? 'none' : 'inline-flex';
    nextBtn.innerHTML = 'Tiếp theo <i data-lucide="arrow-right" class="lucide-sm"></i>';
  }
  if (submitBtn) {
    submitBtn.style.display = currentRegStep === 3 ? 'inline-flex' : 'none';
  }
  if (currentRegStep === 3 && typeof window.initLucianConsent === 'function') {
    window.initLucianConsent(document.getElementById('register-modal'));
  }

  const modalBody = document.querySelector('#register-modal .modal-body');
  if (modalBody) modalBody.scrollTop = 0;

  if (typeof window.refreshIcons === 'function') {
    window.refreshIcons();
  }
}

async function nextRegStep() {
  const errEl = document.getElementById('reg-error');
  const errText = document.getElementById('reg-error-text');
  const nextBtn = document.getElementById('reg-next-btn');

  if (currentRegStep === 1) {
    const phone = document.getElementById('reg-phone')?.value.trim();
    const pass = document.getElementById('reg-pass')?.value;
    const confirm = document.getElementById('reg-pass-confirm')?.value;

    if (!phone) {
      if (errText) errText.textContent = 'Vui lòng nhập số điện thoại đăng ký.';
      if (errEl) errEl.style.display = 'flex';
      return;
    }
    if (!pass || pass.length < 6) {
      if (errText) errText.textContent = 'Mật khẩu phải chứa ít nhất 6 ký tự.';
      if (errEl) errEl.style.display = 'flex';
      return;
    }
    if (pass !== confirm) {
      if (errText) errText.textContent = 'Mật khẩu xác nhận không khớp.';
      if (errEl) errEl.style.display = 'flex';
      return;
    }

    if (nextBtn) { nextBtn.innerHTML = '<span class="spinner"></span> Đang kiểm tra...'; nextBtn.disabled = true; }
    try {
      const checkRes = await fetch(`${API}/auth/check-phone?phone=${encodeURIComponent(phone)}`);
      const checkData = await checkRes.json();

      if (checkData.exists) {
        if (errText) errText.textContent = checkData.message;
        if (errEl) errEl.style.display = 'flex';
        return;
      }
    } catch (e) {
      console.warn('Check phone error:', e);
    } finally {
      if (nextBtn) { nextBtn.innerHTML = 'Tiếp theo <i data-lucide="arrow-right" class="lucide-sm"></i>'; nextBtn.disabled = false; }
    }

    currentRegStep = 2;
    updateRegStepUI();
    return;
  }

  if (currentRegStep === 2) {
    currentRegStep = 3;
    const phone = document.getElementById('reg-phone')?.value.trim();
    const name = document.getElementById('reg-name')?.value.trim() || `Nông hộ ${phone}`;
    const plantType = document.getElementById('reg-plant-type')?.value.trim() || 'Chưa khai báo';
    const farmArea = document.getElementById('reg-farm-area')?.value.trim();

    document.getElementById('review-phone').textContent = phone;
    document.getElementById('review-name').textContent = name;
    document.getElementById('review-crop').textContent = plantType;
    document.getElementById('review-area').textContent = farmArea ? `${farmArea} ha` : 'Chưa khai báo';

    updateRegStepUI();
    return;
  }

  if (currentRegStep === 3) {
    submitRegister();
  }
}
window.nextRegStep = nextRegStep;

function prevRegStep() {
  if (currentRegStep > 1) {
    currentRegStep--;
    updateRegStepUI();
  }
}
window.prevRegStep = prevRegStep;

async function submitRegister() {
  const phone = document.getElementById('reg-phone')?.value.trim();
  const password = document.getElementById('reg-pass')?.value;
  const full_name = document.getElementById('reg-name')?.value.trim();
  const gender = document.getElementById('reg-gender')?.value;
  const dob = document.getElementById('reg-dob')?.value;
  const plant_type = document.getElementById('reg-plant-type')?.value.trim();
  const plant_variety = document.getElementById('reg-plant-variety')?.value.trim();
  const plant_age = document.getElementById('reg-plant-age')?.value.trim();
  const farm_area = document.getElementById('reg-farm-area')?.value.trim();

  const errEl = document.getElementById('reg-error');
  const errText = document.getElementById('reg-error-text');
  const submitBtn = document.getElementById('reg-submit-btn') || document.getElementById('reg-next-btn');

  const consentPrivacy = document.getElementById('reg-consent-privacy')?.checked;
  const consentTerms = document.getElementById('reg-consent-terms')?.checked;
  if (!consentPrivacy || !consentTerms) {
    if (errText) errText.textContent = 'Vui lòng đồng ý Chính sách Bảo mật và Điều khoản Sử dụng trước khi đăng ký.';
    if (errEl) errEl.style.display = 'flex';
    return;
  }

  if (errEl) errEl.style.display = 'none';
  if (submitBtn) { submitBtn.innerHTML = '<span class="spinner"></span> Đang gửi đăng ký...'; submitBtn.disabled = true; }

  try {
    const res = await fetch(`${API}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        phone,
        password,
        full_name,
        gender,
        dob,
        plant_type,
        plant_variety,
        plant_age,
        farm_area,
        consent_accepted: true,
        consent_version: '2026-12-v1'
      })
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Đăng ký không thành công.');

    alert(data.message);
    closeRegisterModal();
    const loginEmailInput = document.getElementById('login-email');
    if (loginEmailInput) loginEmailInput.value = phone;

  } catch (err) {
    if (errEl) {
      if (errText) errText.textContent = err.message;
      errEl.style.display = 'flex';
    }
  } finally {
    if (submitBtn) {
      submitBtn.innerHTML = '<i data-lucide="send" class="lucide-sm"></i> Gửi yêu cầu đăng ký';
      if (typeof window.initLucianConsent === 'function') window.initLucianConsent(document.getElementById('register-modal'));
      if (typeof window.refreshIcons === 'function') window.refreshIcons();
    }
  }
}
window.submitRegister = submitRegister;

function openProUpgradeModal(featureKey) {
  const modal = document.getElementById('pro-upgrade-modal');
  if (modal) modal.style.display = 'flex';
}
window.openProUpgradeModal = openProUpgradeModal;

function closeProUpgradeModal() {
  const modal = document.getElementById('pro-upgrade-modal');
  if (modal) modal.style.display = 'none';
}
window.closeProUpgradeModal = closeProUpgradeModal;
