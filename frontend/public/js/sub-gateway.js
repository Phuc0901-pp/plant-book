import { SubNfcBridge } from './sub-nfc-bridge.js';
import {
  getQueryParam as getQueryParamUtil,
  parseEncryptedUserIdFromUrl as parseEncIdUtil,
  updateEncryptedUrl as updateEncUrlUtil,
  renderIcons as renderIconsUtil,
  showToast as showToastUtil,
  calculatePlantAge as calcPlantAgeUtil
} from './modules/sub-gateway/sub-utils.js';
import {
  performSubLogin,
  captureFarmGps,
  performSubRegister
} from './modules/sub-gateway/sub-auth-flow.js';
import {
  syncStepperUI,
  updateFarmSummaryBarUI,
  loadUserFarmsFlow,
  loadFarmPlantsListUI
} from './modules/sub-gateway/sub-card-renderers.js';
import {
  updateActiveTagUidUI,
  detectNfcSupportUI,
  startBackgroundNfcScan
} from './modules/sub-gateway/sub-nfc-scanner.js';
import { writeNfcTagFlow } from './modules/sub-gateway/sub-nfc-writer.js';
import {
  prepareNewPlantFormUI,
  prepareExistingPlantBindUI,
  startGpsEngineFlow
} from './modules/sub-gateway/sub-plant-form.js';
import {
  processPlantPhotoFile,
  savePlantFlow
} from './modules/sub-gateway/sub-care-submit.js';
import { bindGatewayNavEvents } from './modules/sub-gateway/sub-quick-actions.js';
import { bindPlantFormEvents } from './modules/sub-gateway/sub-form-events.js';

class SubGatewayApp {
  constructor() {
    this.nfcBridge = new SubNfcBridge();
    this.gpsEngine = null;
    this.selectedDiseases = new Set();
    this.capturedPhotoBase64 = null;

    let savedUser = null;
    try {
      const rawUser = localStorage.getItem('user');
      savedUser = rawUser ? JSON.parse(rawUser) : null;
    } catch (_) {}

    this.state = {
      token: localStorage.getItem('pb_token') || localStorage.getItem('token') || null,
      user: savedUser,
      encryptedUserId: null,
      currentStep: 1,
      farms: [],
      selectedFarmId: null,
      tagUid: this.getQueryParam('tag_uid') || '',
      selectedPlant: null,
      createdPlant: null,
      gpsLocked: null
    };

    this.init();
  }

  getQueryParam(param) {
    return getQueryParamUtil(param);
  }

  parseEncryptedUserIdFromUrl() {
    return parseEncIdUtil();
  }

  updateEncryptedUrl(encId) {
    updateEncUrlUtil(this, encId);
  }

  syncStepper(stepNumber) {
    syncStepperUI(this, stepNumber);
  }

  updateFarmSummaryBar() {
    updateFarmSummaryBarUI(this);
  }

  init() {
    this.bindEvents();
    this.detectNfcSupport();

    const urlEncId = this.parseEncryptedUserIdFromUrl();
    if (urlEncId) {
      this.state.encryptedUserId = urlEncId;
    }

    if (this.state.tagUid) {
      this.updateActiveTagUid(this.state.tagUid);
    }

    startBackgroundNfcScan(this);

    if (window.location.search) {
      window.history.replaceState({}, '', window.location.pathname);
    }

    if (this.state.token && this.state.user) {
      const encId = urlEncId || this.state.user.encrypted_user_id || this.state.encryptedUserId;
      if (encId) {
        this.state.encryptedUserId = encId;
        this.updateEncryptedUrl(encId);
      }
      this.loadUserFarms().then(() => {
        this.showView('view-farm-hub');
      }).catch(() => {
        this.showView('view-farm-hub');
      });
    } else {
      this.showView('view-landing');
    }

    this.renderIcons();
  }

  updateActiveTagUid(uid) {
    updateActiveTagUidUI(this, uid);
  }

  detectNfcSupport() {
    detectNfcSupportUI(this);
  }

  showView(viewId) {
    document.querySelectorAll('.view-step').forEach(v => v.classList.remove('active'));
    const target = document.getElementById(viewId);
    if (target) {
      target.classList.add('active');
      window.scrollTo({ top: 0, behavior: 'smooth' });

      if (viewId === 'view-landing' || viewId === 'view-login' || viewId === 'view-register') {
        this.syncStepper(1);
      } else if (viewId === 'view-farm-hub') {
        this.syncStepper(2);
        this.updateEncryptedUrl();
      } else if (viewId === 'view-plant-form') {
        this.syncStepper(3);
        this.updateEncryptedUrl();
      } else if (viewId === 'view-nfc-write') {
        this.syncStepper(4);
        this.updateEncryptedUrl();
      }
      this.updateFarmSummaryBar();
      this.renderIcons();
    }
  }

  renderIcons() {
    renderIconsUtil();
  }

  showToast(msg, type = 'info') {
    showToastUtil(msg, type);
  }

  calculatePlantAge(dateStr) {
    return calcPlantAgeUtil(dateStr);
  }

  bindEvents() {
    bindGatewayNavEvents(this);
    bindPlantFormEvents(this);
  }

  async processPlantPhoto(file) {
    await processPlantPhotoFile(this, file);
  }

  async handleLogin() {
    await performSubLogin(this);
  }

  async autoCaptureFarmGps() {
    await captureFarmGps();
  }

  async handleRegisterAndFarmSetup() {
    await performSubRegister(this);
  }

  async loadUserFarms() {
    await loadUserFarmsFlow(this);
  }

  async loadFarmPlantsList(farmId) {
    await loadFarmPlantsListUI(this, farmId);
  }

  prepareNewPlantForm() {
    prepareNewPlantFormUI(this);
  }

  prepareExistingPlantBind(plant) {
    prepareExistingPlantBindUI(this, plant);
  }

  startGpsEngine() {
    startGpsEngineFlow(this);
  }

  async handleSavePlant() {
    await savePlantFlow(this);
  }

  async handleWriteNfc() {
    await writeNfcTagFlow(this);
  }
}

function initSubGatewayInstance() {
  if (!window.SubGateway) {
    try {
      window.SubGateway = new SubGatewayApp();
    } catch (err) {
      console.error('❌ [SubGateway] Failed to initialize:', err);
    }
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initSubGatewayInstance);
} else {
  initSubGatewayInstance();
}

window.addEventListener('load', initSubGatewayInstance);
