import { performSubLogout } from './sub-auth-flow.js';
import { scanWriteTagOnceFlow } from './sub-nfc-scanner.js';

export function bindGatewayNavEvents(app) {
  document.getElementById('btn-opt-existing')?.addEventListener('click', () => {
    app.showView('view-login');
  });

  document.getElementById('btn-opt-new')?.addEventListener('click', () => {
    app.showView('view-register');
    app.autoCaptureFarmGps();
  });

  document.getElementById('btn-quick-change-farm')?.addEventListener('click', () => {
    app.showView('view-farm-hub');
  });

  document.getElementById('step-node-1')?.addEventListener('click', () => {
    if (!app.state.token) app.showView('view-landing');
    else app.showToast('Tài khoản đang trong phiên làm việc.', 'info');
  });

  document.getElementById('step-node-2')?.addEventListener('click', () => {
    if (app.state.token) app.showView('view-farm-hub');
    else app.showToast('Vui lòng đăng nhập trước!', 'warning');
  });

  document.getElementById('step-node-3')?.addEventListener('click', () => {
    if (app.state.selectedFarmId) {
      app.prepareNewPlantForm();
      app.showView('view-plant-form');
      app.startGpsEngine();
    } else {
      app.showToast('Vui lòng chọn trang trại trước!', 'warning');
    }
  });

  document.getElementById('step-node-4')?.addEventListener('click', () => {
    if (app.state.createdPlant) app.showView('view-nfc-write');
    else app.showToast('Vui lòng hoàn tất lưu cây ở Bước 3 trước!', 'warning');
  });

  document.querySelectorAll('.btn-back-landing').forEach(btn => {
    btn.addEventListener('click', () => {
      if (btn.innerText.includes('Đăng xuất')) {
        performSubLogout(app);
      }
      app.showView('view-landing');
    });
  });

  document.getElementById('btn-back-farm-hub')?.addEventListener('click', () => {
    app.showView('view-farm-hub');
  });

  const submitLogin = async (e) => {
    e.preventDefault();
    await app.handleLogin();
  };
  document.getElementById('form-login')?.addEventListener('submit', submitLogin);
  document.getElementById('btn-submit-login')?.addEventListener('click', submitLogin);

  const onLoginKeydown = async (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      await app.handleLogin();
    }
  };
  document.getElementById('login-email')?.addEventListener('keydown', onLoginKeydown);
  document.getElementById('login-password')?.addEventListener('keydown', onLoginKeydown);

  document.getElementById('btn-switch-register')?.addEventListener('click', () => {
    app.showView('view-register');
    app.autoCaptureFarmGps();
  });

  const submitReg = async (e) => {
    e.preventDefault();
    await app.handleRegisterAndFarmSetup();
  };
  document.getElementById('form-register')?.addEventListener('submit', submitReg);
  document.getElementById('btn-submit-register')?.addEventListener('click', submitReg);

  document.getElementById('btn-capture-farm-gps')?.addEventListener('click', () => {
    app.autoCaptureFarmGps();
  });

  document.getElementById('select-farm-hub')?.addEventListener('change', (e) => {
    app.state.selectedFarmId = parseInt(e.target.value);
    app.loadFarmPlantsList(app.state.selectedFarmId);
  });

  document.getElementById('btn-action-new-plant')?.addEventListener('click', () => {
    if (!app.state.selectedFarmId) {
      app.showToast('Vui lòng chọn trang trại trước!', 'error');
      return;
    }
    app.prepareNewPlantForm();
    app.showView('view-plant-form');
    app.startGpsEngine();
  });

  document.getElementById('btn-action-existing-plant')?.addEventListener('click', () => {
    const listContainer = document.getElementById('wrap-existing-plants-list');
    if (listContainer) {
      listContainer.style.display = listContainer.style.display === 'none' ? 'block' : 'none';
    }
  });

  document.getElementById('input-tag-uid')?.addEventListener('input', (e) => {
    app.updateActiveTagUid(e.target.value);
  });

  document.getElementById('input-write-tag-uid')?.addEventListener('input', (e) => {
    app.updateActiveTagUid(e.target.value);
  });

  document.getElementById('btn-scan-write-tag')?.addEventListener('click', async () => {
    await scanWriteTagOnceFlow(app);
  });

  document.getElementById('btn-write-nfc-tag')?.addEventListener('click', async () => {
    await app.handleWriteNfc();
  });

  document.getElementById('btn-copy-public-url')?.addEventListener('click', () => {
    const url = document.getElementById('text-public-plant-url')?.value;
    if (url) {
      navigator.clipboard.writeText(url);
      app.showToast('Đã sao chép đường dẫn hồ sơ!', 'success');
    }
  });
}
