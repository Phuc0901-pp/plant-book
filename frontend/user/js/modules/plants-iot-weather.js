import { esc, toast, sanitizeCoordinates } from '../core/utils.js';
import { api } from '../core/api.js';
import { getFarmsCache, getActiveFarmId } from './plants.js';

let _currentFarmIoTData = null;
let _selectedSoilDepth = null;
let _activeIotFarmId = null;
let _lastIotFarmId = null;
let _lastIotFetchAt = 0;
let _iotFetchSeq = 0;
let _iotRefreshTimer = null;
let _iframeLoadTimer = null;
let _activeViewMode = 'page';
let _iframeRuntimeBlocked = false;
let _iframeRuntimeBlockReason = null;
let _iframeBlockedPageUrl = null;
let _inFlightFetch = null;
let _lastForecastFarmId = null;
let _lastForecastAt = 0;
let _viewSwitcherBound = false;

function isSafeHttpUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.startsWith('//')) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    if (parsed.username || parsed.password) return false;
    return true;
  } catch (_) {
    return false;
  }
}

function isSafeLogoUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//') || trimmed.startsWith('/\\') || /^\/[\x00-\x20\\]*[\/\\]/.test(trimmed)) {
      return false;
    }
    try {
      const resolved = new URL(trimmed, 'https://local.invalid');
      return resolved.origin === 'https://local.invalid';
    } catch (_) {
      return false;
    }
  }
  return isSafeHttpUrl(trimmed);
}

function _pickFiniteNumber(...candidates) {
  for (const val of candidates) {
    if (val === null || val === undefined || val === '') continue;
    const num = Number(val);
    if (Number.isFinite(num)) return num;
  }
  return null;
}

function _formatMetricValue(val, unitSuffix = '') {
  if (val === null || val === undefined || val === '') return '--';
  const num = Number(val);
  if (Number.isFinite(num)) {
    const rounded = Math.round(num * 100) / 100;
    return unitSuffix ? `${rounded} ${unitSuffix}` : String(rounded);
  }
  return unitSuffix ? `${String(val)} ${unitSuffix}` : String(val);
}

function _formatUtcTimestamp(isoStr) {
  if (!isoStr) return '';
  try {
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return String(isoStr);
    return d.toLocaleString('vi-VN', {
      hour12: false,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch (_) {
    return String(isoStr);
  }
}

function _describeBlockReason(reasonCode) {
  const code = String(reasonCode || '').trim();
  if (!code) {
    return 'Trang thiết bị không cho phép nhúng trực tiếp trong khung xem. Hệ thống đã tự động chuyển sang dữ liệu cảm biến thu thập được.';
  }
  const upper = code.toUpperCase();
  if (upper.includes('X_FRAME_OPTIONS') || upper.includes('FRAME_ANCESTORS') || upper === 'IFRAME_BLOCKED') {
    return 'Nhà cung cấp thiết bị chặn hiển thị nhúng (X-Frame-Options / CSP). Hệ thống đang hiển thị dữ liệu cảm biến tự động và bạn có thể mở trang gốc ở tab mới.';
  }
  if (upper.includes('MIXED_CONTENT')) {
    return 'Trang thiết bị sử dụng giao thức HTTP không tương thích nhúng trên kết nối bảo mật HTTPS.';
  }
  if (upper.includes('TIMEOUT') || upper === 'REQUEST_TIMEOUT') {
    return 'Trang thiết bị phản hồi quá thời gian cho phép khi nhúng khung xem. Hệ thống đang hiển thị dữ liệu cảm biến gần nhất.';
  }
  if (upper.includes('SSRF')) {
    return 'Địa chỉ trang thiết bị không đáp ứng chính sách an toàn mạng để nhúng trực tiếp.';
  }
  if (upper.startsWith('HTTP_')) {
    return `Máy chủ thiết bị trả về mã trạng thái ${code}. Đang hiển thị dữ liệu cảm biến khả dụng.`;
  }
  return `Không thể nhúng trực tiếp trang thiết bị (${code}). Hệ thống đang hiển thị dữ liệu cảm biến tự động.`;
}

function _setStatusBadge(state, label) {
  const badge = document.getElementById('iot-connection-status-badge');
  if (!badge) return;
  badge.className = `iot-status-badge ${state}`;
  badge.textContent = label;
}

function _clearIframeTimers() {
  if (_iframeLoadTimer) {
    clearTimeout(_iframeLoadTimer);
    _iframeLoadTimer = null;
  }
}

export function stopIoTAutoRefresh() {
  if (_iotRefreshTimer) {
    clearTimeout(_iotRefreshTimer);
    _iotRefreshTimer = null;
  }
  _clearIframeTimers();
  _iotFetchSeq += 1;
  _activeIotFarmId = null;
  _lastIotFetchAt = 0;
  _inFlightFetch = null;
  const frame = document.getElementById('iot-api-page-frame');
  if (frame) {
    frame.onload = null;
    frame.onerror = null;
    frame.removeAttribute('src');
  }
  const loadingEl = document.getElementById('iot-iframe-loading');
  if (loadingEl) loadingEl.style.display = 'none';
}
window.stopIoTAutoRefresh = stopIoTAutoRefresh;

function _scheduleNextAutoRefresh(farmId, intervalSec) {
  if (_iotRefreshTimer) {
    clearTimeout(_iotRefreshTimer);
    _iotRefreshTimer = null;
  }
  if (!farmId || String(_activeIotFarmId) !== String(farmId)) return;
  const parsed = Number(intervalSec);
  const clampedSec = Number.isFinite(parsed) ? Math.min(300, Math.max(30, parsed)) : 60;
  _iotRefreshTimer = setTimeout(() => {
    _iotRefreshTimer = null;
    if (String(_activeIotFarmId) !== String(farmId) || String(getActiveFarmId()) !== String(farmId)) {
      return;
    }
    const detailView = document.getElementById('farm-detail-view');
    if (detailView && detailView.style.display === 'none') {
      return;
    }
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      _scheduleNextAutoRefresh(farmId, clampedSec);
      return;
    }
    renderIoTDemoData(farmId, true);
  }, clampedSec * 1000);
}

function _resetIframeElement() {
  _clearIframeTimers();
  const frame = document.getElementById('iot-api-page-frame');
  if (frame) {
    frame.onload = null;
    frame.onerror = null;
    frame.removeAttribute('src');
  }
  const loadingEl = document.getElementById('iot-iframe-loading');
  if (loadingEl) loadingEl.style.display = 'none';
}

function _hideIoTContentContainers() {
  const ids = [
    'iot-connected-container',
    'iot-unassigned-empty-state',
    'iot-view-switcher-bar',
    'iot-iframe-fallback-notice',
    'iot-api-page-panel',
    'iot-telemetry-panel'
  ];
  ids.forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.display = 'none';
  });
}

function _bindViewSwitcherHandlers() {
  if (_viewSwitcherBound) return;
  const btnPage = document.getElementById('iot-mode-btn-page');
  const btnTelemetry = document.getElementById('iot-mode-btn-telemetry');
  if (btnPage) {
    btnPage.addEventListener('click', () => {
      if (btnPage.disabled) return;
      _activeViewMode = 'page';
      if (_currentFarmIoTData && _currentFarmIoTData.status === 'CONNECTED' && _currentFarmIoTData.device_connected) {
        _applyApiPageAndMode(_currentFarmIoTData);
      }
    });
  }
  if (btnTelemetry) {
    btnTelemetry.addEventListener('click', () => {
      _activeViewMode = 'telemetry';
      if (_currentFarmIoTData && _currentFarmIoTData.status === 'CONNECTED' && _currentFarmIoTData.device_connected) {
        _applyApiPageAndMode(_currentFarmIoTData);
      }
    });
  }
  _viewSwitcherBound = true;
}

function _triggerIframeRuntimeFallback(pageUrl, reasonCode) {
  _clearIframeTimers();
  _iframeRuntimeBlocked = true;
  _iframeRuntimeBlockReason = reasonCode || 'FRAME_LOAD_ERROR';
  _iframeBlockedPageUrl = pageUrl ? String(pageUrl).trim() : null;
  _activeViewMode = 'telemetry';
  _resetIframeElement();
  const pagePanel = document.getElementById('iot-api-page-panel');
  const telemetryPanel = document.getElementById('iot-telemetry-panel');
  const noticeEl = document.getElementById('iot-iframe-fallback-notice');
  const noticeTitle = document.getElementById('iot-fallback-notice-title');
  const noticeDesc = document.getElementById('iot-fallback-notice-desc');
  const fallbackExt = document.getElementById('iot-fallback-external-link');
  const btnPage = document.getElementById('iot-mode-btn-page');
  const btnTelemetry = document.getElementById('iot-mode-btn-telemetry');
  if (pagePanel) pagePanel.style.display = 'none';
  if (telemetryPanel) telemetryPanel.style.display = 'block';
  if (btnPage) {
    btnPage.classList.remove('active');
    btnPage.disabled = true;
    btnPage.style.display = 'none';
  }
  if (btnTelemetry) btnTelemetry.classList.add('active');
  if (noticeTitle) noticeTitle.textContent = 'Không thể nhúng trang thiết bị — đang hiển thị dữ liệu cảm biến tự động';
  if (noticeDesc) noticeDesc.textContent = _describeBlockReason(_iframeRuntimeBlockReason);
  if (fallbackExt) {
    if (isSafeHttpUrl(pageUrl)) {
      fallbackExt.href = pageUrl;
      fallbackExt.style.display = 'inline-flex';
    } else {
      fallbackExt.removeAttribute('href');
      fallbackExt.style.display = 'none';
    }
  }
  if (noticeEl) noticeEl.style.display = 'flex';
}

function _applyApiPageAndMode(res) {
  _bindViewSwitcherHandlers();
  const apiPage = res.api_page || {};
  const pagePanel = document.getElementById('iot-api-page-panel');
  const telemetryPanel = document.getElementById('iot-telemetry-panel');
  const switcherBar = document.getElementById('iot-view-switcher-bar');
  const btnPage = document.getElementById('iot-mode-btn-page');
  const btnTelemetry = document.getElementById('iot-mode-btn-telemetry');
  const openExtLink = document.getElementById('iot-open-external-link');
  const fallbackExtLink = document.getElementById('iot-fallback-external-link');
  const noticeEl = document.getElementById('iot-iframe-fallback-notice');
  const noticeTitle = document.getElementById('iot-fallback-notice-title');
  const noticeDesc = document.getElementById('iot-fallback-notice-desc');
  const frame = document.getElementById('iot-api-page-frame');
  const loadingEl = document.getElementById('iot-iframe-loading');

  const safePageUrl = isSafeHttpUrl(apiPage.page_url) ? apiPage.page_url.trim() : null;
  const renderMode = String(apiPage.render_mode || 'TELEMETRY_JSON').toUpperCase();
  const serverBlocked = Boolean(apiPage.iframe_blocked);

  if (_iframeRuntimeBlocked && safePageUrl && _iframeBlockedPageUrl && safePageUrl !== _iframeBlockedPageUrl) {
    _iframeRuntimeBlocked = false;
    _iframeRuntimeBlockReason = null;
    _iframeBlockedPageUrl = null;
    _activeViewMode = 'page';
  }

  if (openExtLink) {
    if (safePageUrl) {
      openExtLink.href = safePageUrl;
      openExtLink.style.display = 'inline-flex';
    } else {
      openExtLink.removeAttribute('href');
      openExtLink.style.display = 'none';
    }
  }
  if (fallbackExtLink) {
    if (safePageUrl) {
      fallbackExtLink.href = safePageUrl;
      fallbackExtLink.style.display = 'inline-flex';
    } else {
      fallbackExtLink.removeAttribute('href');
      fallbackExtLink.style.display = 'none';
    }
  }

  const canUseIframe = Boolean(apiPage.attached && safePageUrl && renderMode === 'IFRAME' && !serverBlocked && !_iframeRuntimeBlocked);

  if (canUseIframe) {
    if (switcherBar) switcherBar.style.display = 'flex';
    if (noticeEl) noticeEl.style.display = 'none';
    if (btnPage) {
      btnPage.disabled = false;
      btnPage.style.display = 'inline-flex';
    }

    if (_activeViewMode === 'telemetry') {
      if (btnPage) btnPage.classList.remove('active');
      if (btnTelemetry) btnTelemetry.classList.add('active');
      if (pagePanel) pagePanel.style.display = 'none';
      if (telemetryPanel) telemetryPanel.style.display = 'block';
    } else {
      _activeViewMode = 'page';
      if (btnPage) btnPage.classList.add('active');
      if (btnTelemetry) btnTelemetry.classList.remove('active');
      if (telemetryPanel) telemetryPanel.style.display = 'none';
      if (pagePanel) pagePanel.style.display = 'block';

      if (frame) {
        frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms');
        frame.setAttribute('referrerpolicy', 'no-referrer');
        const iotPane = document.getElementById('farm-subtab-pane-iot');
        const isPaneVisible = !iotPane || iotPane.style.display !== 'none';
        if (!isPaneVisible) {
          _clearIframeTimers();
          if (loadingEl) loadingEl.style.display = 'none';
        } else if (frame.getAttribute('src') !== safePageUrl) {
          _clearIframeTimers();
          if (loadingEl) loadingEl.style.display = 'flex';
          frame.onload = () => {
            _clearIframeTimers();
            if (loadingEl) loadingEl.style.display = 'none';
          };
          frame.onerror = () => {
            _triggerIframeRuntimeFallback(safePageUrl, 'FRAME_LOAD_ERROR');
          };
          _iframeLoadTimer = setTimeout(() => {
            if (loadingEl && loadingEl.style.display !== 'none') {
              _triggerIframeRuntimeFallback(safePageUrl, 'FRAME_LOAD_TIMEOUT');
            }
          }, 12000);
          frame.src = safePageUrl;
        }
      }
    }
    return;
  }

  _resetIframeElement();
  if (pagePanel) pagePanel.style.display = 'none';
  if (telemetryPanel) telemetryPanel.style.display = 'block';

  const isFallbackMode = renderMode === 'TELEMETRY_FALLBACK' || serverBlocked || (_iframeRuntimeBlocked && apiPage.attached);
  if (isFallbackMode) {
    if (switcherBar) switcherBar.style.display = 'none';
    if (btnPage) {
      btnPage.disabled = true;
      btnPage.style.display = 'none';
      btnPage.classList.remove('active');
    }
    if (btnTelemetry) btnTelemetry.classList.add('active');
    if (noticeTitle) noticeTitle.textContent = 'Đang hiển thị dữ liệu cảm biến tự động';
    if (noticeDesc) {
      noticeDesc.textContent = _describeBlockReason(apiPage.block_reason || _iframeRuntimeBlockReason || 'IFRAME_BLOCKED');
    }
    if (noticeEl) noticeEl.style.display = 'flex';
  } else {
    if (switcherBar) switcherBar.style.display = 'none';
    if (noticeEl) noticeEl.style.display = 'none';
  }
}

function _getSoilDepthKeys(soil) {
  if (!soil || typeof soil !== 'object') return [];
  return Object.keys(soil)
    .filter(k => /^depth_(.+)$/i.test(k) && soil[k] && typeof soil[k] === 'object')
    .sort((a, b) => {
      const na = parseInt(a.replace(/\D+/g, ''), 10);
      const nb = parseInt(b.replace(/\D+/g, ''), 10);
      if (Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
      return a.localeCompare(b);
    });
}

function _findSoilReadingUnit(depthLabel, metricKey, defaultUnit) {
  const readings = _currentFarmIoTData && Array.isArray(_currentFarmIoTData.normalized_readings)
    ? _currentFarmIoTData.normalized_readings
    : [];
  const depthNum = parseInt(String(depthLabel || '').replace(/\D+/g, ''), 10);
  const match = readings.find(r => {
    if (!r || r.metric_key !== metricKey) return false;
    if (Number.isFinite(depthNum) && r.depth_cm) {
      return Number(r.depth_cm) === depthNum;
    }
    return true;
  });
  return (match && match.unit) ? String(match.unit) : defaultUnit;
}

export function selectSoilDepth(depth) {
  const cleanDepth = String(depth || '').replace(/^depth_/i, '').trim();
  if (cleanDepth) {
    _selectedSoilDepth = cleanDepth;
  }

  const soil = _currentFarmIoTData && _currentFarmIoTData.soil_data && typeof _currentFarmIoTData.soil_data === 'object'
    ? _currentFarmIoTData.soil_data
    : null;

  const depthKeys = soil ? _getSoilDepthKeys(soil) : [];
  const targetKey = soil
    ? (_selectedSoilDepth
      ? (soil[`depth_${_selectedSoilDepth}`] ? `depth_${_selectedSoilDepth}` : (soil[`depth_${_selectedSoilDepth}cm`] ? `depth_${_selectedSoilDepth}cm` : depthKeys[0]))
      : depthKeys[0])
    : null;

  const activeSuffix = targetKey
    ? targetKey.replace(/^depth_/i, '')
    : _selectedSoilDepth;
  if (activeSuffix) {
    _selectedSoilDepth = activeSuffix;
  }

  const bar = document.getElementById('iot-soil-depth-bar');
  if (bar) {
    bar.querySelectorAll('.iot-soil-depth-btn').forEach(btn => {
      const btnDepth = (btn.dataset && btn.dataset.depth) || btn.getAttribute('data-depth') || '';
      if (activeSuffix && btnDepth === activeSuffix) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });
  }

  if (!soil) return;

  const levelData = (targetKey && soil[targetKey]) ? soil[targetKey] : soil;

  const moist = _pickFiniteNumber(levelData.moisture, soil.moisture);
  const temp = _pickFiniteNumber(levelData.temperature, levelData.temp, soil.temperature, soil.temp);
  const ph = _pickFiniteNumber(levelData.ph, soil.ph);
  const ec = _pickFiniteNumber(levelData.ec, soil.ec);
  const sal = _pickFiniteNumber(levelData.salinity, soil.salinity);
  const npk = (levelData.npk && typeof levelData.npk === 'object') ? levelData.npk : ((soil.npk && typeof soil.npk === 'object') ? soil.npk : null);

  const elMoist = document.getElementById('iot-soil-moisture');
  const elTemp = document.getElementById('iot-soil-temp');
  const elPh = document.getElementById('iot-soil-ph');
  const elEc = document.getElementById('iot-soil-ec');
  const elSal = document.getElementById('iot-soil-salinity');
  const elNpk = document.getElementById('iot-soil-npk');

  if (elMoist) elMoist.textContent = moist !== null ? _formatMetricValue(moist, '%') : '--';
  if (elTemp) elTemp.textContent = temp !== null ? _formatMetricValue(temp, '°C') : '--';
  if (elPh) elPh.textContent = ph !== null ? _formatMetricValue(ph) : '--';
  if (elEc) {
    const ecUnit = _findSoilReadingUnit(_selectedSoilDepth, 'soil_ec', 'µS/cm');
    elEc.textContent = ec !== null ? _formatMetricValue(ec, ecUnit) : '--';
  }
  if (elSal) {
    const salUnit = _findSoilReadingUnit(_selectedSoilDepth, 'soil_salinity', 'ppm');
    elSal.textContent = sal !== null ? _formatMetricValue(sal, salUnit) : '--';
  }
  if (elNpk) {
    if (npk) {
      const nVal = _pickFiniteNumber(npk.n);
      const pVal = _pickFiniteNumber(npk.p);
      const kVal = _pickFiniteNumber(npk.k);
      if (nVal !== null || pVal !== null || kVal !== null) {
        elNpk.textContent = `N:${nVal !== null ? nVal : '--'} | P:${pVal !== null ? pVal : '--'} | K:${kVal !== null ? kVal : '--'}`;
      } else {
        elNpk.textContent = '--';
      }
    } else {
      elNpk.textContent = '--';
    }
  }
}
window.selectSoilDepth = selectSoilDepth;

function _renderDeviceMetaBar(res) {
  const meta = res.device_meta || {};
  const nameEl = document.getElementById('iot-device-name');
  const vendorEl = document.getElementById('iot-device-vendor');
  const typeEl = document.getElementById('iot-device-type');
  const logoImg = document.getElementById('iot-device-logo');
  const logoFallback = document.getElementById('iot-device-logo-fallback');
  const powerEl = document.getElementById('iot-device-power');
  const batteryEl = document.getElementById('iot-device-battery');
  const signalEl = document.getElementById('iot-device-signal');
  const updatedEl = document.getElementById('iot-device-last-updated');

  if (nameEl) nameEl.textContent = meta.name ? String(meta.name) : 'Thiết bị IoT';
  if (vendorEl) {
    if (meta.vendor) {
      vendorEl.textContent = String(meta.vendor);
      vendorEl.style.display = 'inline-flex';
    } else {
      vendorEl.textContent = '';
      vendorEl.style.display = 'none';
    }
  }
  if (typeEl) {
    if (meta.device_type) {
      typeEl.textContent = String(meta.device_type);
      typeEl.style.display = 'inline-flex';
    } else {
      typeEl.textContent = '';
      typeEl.style.display = 'none';
    }
  }

  if (logoImg && logoFallback) {
    if (isSafeLogoUrl(meta.logo_url)) {
      logoImg.onerror = () => {
        logoImg.style.display = 'none';
        logoImg.removeAttribute('src');
        logoFallback.style.display = 'inline-flex';
      };
      logoImg.src = meta.logo_url.trim();
      logoImg.style.display = 'block';
      logoFallback.style.display = 'none';
    } else {
      logoImg.onerror = null;
      logoImg.removeAttribute('src');
      logoImg.style.display = 'none';
      logoFallback.style.display = 'inline-flex';
    }
  }

  if (powerEl) {
    const pStatus = String(meta.power_status || '').trim().toUpperCase();
    if (pStatus === 'ONLINE' || pStatus === 'ACTIVE' || pStatus === 'CONNECTED') {
      powerEl.className = 'iot-health-pill is-online';
      powerEl.textContent = 'Trực tuyến';
      powerEl.style.display = 'inline-flex';
    } else if (pStatus === 'OFFLINE' || pStatus === 'ERROR' || pStatus === 'INACTIVE') {
      powerEl.className = 'iot-health-pill is-offline';
      powerEl.textContent = 'Ngoại tuyến';
      powerEl.style.display = 'inline-flex';
    } else if (pStatus && pStatus !== 'UNKNOWN') {
      powerEl.className = 'iot-health-pill';
      powerEl.textContent = String(meta.power_status);
      powerEl.style.display = 'inline-flex';
    } else {
      powerEl.style.display = 'none';
    }
  }

  if (batteryEl) {
    const batPct = _pickFiniteNumber(meta.battery_level);
    const batV = _pickFiniteNumber(meta.battery_voltage);
    if (batPct !== null) {
      if (batPct > 100) {
        batteryEl.textContent = `Pin: ${(batPct / 1000).toFixed(2)}V (${Math.round(batPct)} mV)`;
      } else {
        batteryEl.textContent = `Pin: ${Math.round(batPct)}%`;
      }
      batteryEl.style.display = 'inline-flex';
    } else if (batV !== null) {
      batteryEl.textContent = `Pin: ${Math.round(batV * 100) / 100}V`;
      batteryEl.style.display = 'inline-flex';
    } else {
      batteryEl.style.display = 'none';
    }
  }

  if (signalEl) {
    const sig = _pickFiniteNumber(meta.signal_strength_dbm);
    if (sig !== null) {
      signalEl.textContent = `Tín hiệu: ${sig} dBm`;
      signalEl.style.display = 'inline-flex';
    } else {
      signalEl.style.display = 'none';
    }
  }

  if (updatedEl) {
    const ts = meta.last_reported_utc || res.updated_at;
    if (ts) {
      updatedEl.textContent = `Cập nhật: ${_formatUtcTimestamp(ts)}`;
      updatedEl.style.display = 'inline-flex';
    } else {
      updatedEl.style.display = 'none';
    }
  }
}

const IOT_METRIC_ORDER = [
  'temperature',
  'humidity',
  'atmos_pressure',
  'msl_pressure',
  'dew_point',
  'delta_t',
  'wind_speed',
  'wind_gust',
  'wind_direction',
  'rainfall_last_24hrs',
  'rainfall_total',
  'solar_radiation',
  'uv_index'
];

const IOT_PIE_PALETTE = [
  '#059669', '#0284c7', '#d97706', '#7c3aed', '#dc2626',
  '#0d9488', '#2563eb', '#ea580c', '#9333ea', '#16a34a',
  '#0369a1', '#b45309', '#6d28d9'
];

const COMPASS_SECTORS_8 = ['Bắc (N)', 'Đông Bắc (NE)', 'Đông (E)', 'Đông Nam (SE)', 'Nam (S)', 'Tây Nam (SW)', 'Tây (W)', 'Tây Bắc (NW)'];

const IOT_VI_LABELS = {
  temperature: 'Nhiệt độ không khí',
  humidity: 'Độ ẩm không khí',
  atmos_pressure: 'Áp suất khí quyển',
  msl_pressure: 'Áp suất mực nước biển',
  pressure: 'Áp suất khí quyển',
  dew_point: 'Điểm sương',
  delta_t: 'Chỉ số Delta-T',
  wind_speed: 'Tốc độ gió TB',
  wind_gust: 'Gió giật',
  wind_direction: 'Hướng gió',
  rainfall: 'Lượng mưa',
  rainfall_last_24hrs: 'Lượng mưa 24 giờ',
  rainfall_total: 'Lượng mưa tích lũy',
  rain_intensity: 'Cường độ mưa',
  solar_radiation: 'Bức xạ mặt trời',
  uv_index: 'Chỉ số UV',
  co2: 'Nồng độ CO₂',
  illumination: 'Cường độ ánh sáng',
  soil_temperature: 'Nhiệt độ đất',
  soil_moisture: 'Độ ẩm đất',
  soil_ph: 'Độ pH đất',
  soil_ec: 'Độ dẫn điện đất (EC)',
  soil_salinity: 'Độ mặn đất',
  soil_vic: 'Chỉ số VIC đất',
  soil_n: 'Đạm đất (N)',
  soil_p: 'Lân đất (P)',
  soil_k: 'Kali đất (K)',
  water_ph: 'Độ pH nước',
  water_do: 'Oxy hòa tan (DO)',
  water_ec: 'Độ dẫn điện nước (EC)',
  water_turbidity: 'Độ đục nước',
  water_level: 'Mực nước',
  water_temperature: 'Nhiệt độ nước',
  water_orp: 'Chỉ số ORP nước',
  flow_volume: 'Lưu lượng nước',
  cumulative_water: 'Tổng lượng nước',
  instantaneous_flow: 'Lưu lượng tức thời',
  raw_distance: 'Khoảng cách mặt nước',
  full_pct: 'Mức đầy bể',
  battery_voltage: 'Điện áp pin',
  battery_level: 'Pin thiết bị',
  solar_panel_voltage: 'Điện áp pin mặt trời',
  cell_signal_quality: 'Tín hiệu CSQ',
  device_id: 'Mã thiết bị',
  external_id: 'Mã định danh ngoài',
  feels_like: 'Nhiệt độ cảm nhận',
  cloud_cover: 'Độ che phủ mây',
  precipitation_1h: 'Lượng mưa 1 giờ',
  precipitation_6h: 'Lượng mưa 6 giờ',
  kill_bugs: 'Số côn trùng bẫy',
  lamp_status: 'Trạng thái đèn'
};

const PRIMARY_KPI_KEYS = [
  'temperature', 'atmos_pressure', 'humidity', 'wind_gust',
  'soil_moisture', 'soil_temperature', 'soil_ph', 'soil_ec'
];
const LOW_PRIORITY_KPI_KEYS = new Set([
  'device_id', 'external_id', 'mac', 'uid',
  'battery_level', 'solar_panel_voltage', 'cell_signal_quality', 'rssi', 'signal_strength_dbm'
]);

const IOT_METRIC_VISUALS = {
  temperature: { icon: 'thermometer', accent: '#ea580c', bg: '#fff7ed', iconBg: '#ffedd5', border: '#fed7aa' },
  atmos_pressure: { icon: 'gauge', accent: '#0284c7', bg: '#f0f9ff', iconBg: '#e0f2fe', border: '#bae6fd' },
  msl_pressure: { icon: 'gauge', accent: '#0369a1', bg: '#f0f9ff', iconBg: '#e0f2fe', border: '#bae6fd' },
  pressure: { icon: 'gauge', accent: '#0284c7', bg: '#f0f9ff', iconBg: '#e0f2fe', border: '#bae6fd' },
  humidity: { icon: 'droplets', accent: '#059669', bg: '#ecfdf5', iconBg: '#d1fae5', border: '#a7f3d0' },
  wind_gust: { icon: 'wind', accent: '#7c3aed', bg: '#f5f3ff', iconBg: '#ede9fe', border: '#ddd6fe' },
  wind_speed: { icon: 'wind', accent: '#2563eb', bg: '#eff6ff', iconBg: '#dbeafe', border: '#bfdbfe' },
  wind_direction: { icon: 'compass', accent: '#6d28d9', bg: '#f5f3ff', iconBg: '#ede9fe', border: '#ddd6fe' },
  dew_point: { icon: 'droplet', accent: '#0d9488', bg: '#f0fdfa', iconBg: '#ccfbf1', border: '#99f6e4' },
  delta_t: { icon: 'activity', accent: '#b45309', bg: '#fffbeb', iconBg: '#fef3c7', border: '#fde68a' },
  rainfall_last_24hrs: { icon: 'cloud-rain', accent: '#0284c7', bg: '#eff6ff', iconBg: '#dbeafe', border: '#bfdbfe' },
  rainfall_total: { icon: 'cloud-drizzle', accent: '#0369a1', bg: '#f0f9ff', iconBg: '#e0f2fe', border: '#bae6fd' },
  rainfall: { icon: 'cloud-rain', accent: '#0284c7', bg: '#eff6ff', iconBg: '#dbeafe', border: '#bfdbfe' },
  solar_radiation: { icon: 'sun', accent: '#d97706', bg: '#fffbeb', iconBg: '#fef3c7', border: '#fde68a' },
  uv_index: { icon: 'sun-medium', accent: '#dc2626', bg: '#fef2f2', iconBg: '#fee2e2', border: '#fecaca' },
  soil_moisture: { icon: 'layers', accent: '#059669', bg: '#ecfdf5', iconBg: '#d1fae5', border: '#a7f3d0' },
  soil_temperature: { icon: 'thermometer', accent: '#d97706', bg: '#fffbeb', iconBg: '#fef3c7', border: '#fde68a' },
  soil_ph: { icon: 'flask-conical', accent: '#7c3aed', bg: '#f5f3ff', iconBg: '#ede9fe', border: '#ddd6fe' },
  water_ph: { icon: 'waves', accent: '#0284c7', bg: '#f0f9ff', iconBg: '#e0f2fe', border: '#bae6fd' }
};

const DEPTH_LINE_COLORS = [
  { border: '#059669', bg: 'rgba(5, 150, 105, 0.16)' },
  { border: '#0284c7', bg: 'rgba(2, 132, 199, 0.14)' },
  { border: '#d97706', bg: 'rgba(217, 119, 6, 0.14)' },
  { border: '#7c3aed', bg: 'rgba(124, 58, 237, 0.14)' },
  { border: '#dc2626', bg: 'rgba(220, 38, 38, 0.14)' }
];

export function buildMultiDepthSoilCharts(timelineRows, columns, chartConfig) {
  const safeRows = Array.isArray(timelineRows) ? timelineRows : [];
  const safeCols = Array.isArray(columns) ? columns : [];
  if (safeRows.length === 0 || safeCols.length === 0) return [];

  const chronological = safeRows.slice(0, 24).slice().reverse();
  const labels = chronological.map(r => {
    if (r.period_label) return r.period_label;
    if (!r.timestamp_utc) return '--';
    const dt = new Date(r.timestamp_utc);
    if (Number.isNaN(dt.getTime())) return String(r.timestamp_utc);
    return `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
  });

  const depthGroups = new Map();
  safeCols.forEach(col => {
    if (!col || !col.depth_cm) return;
    const mk = String(col.metric_key || '').trim();
    if (!mk) return;
    if (!depthGroups.has(mk)) {
      depthGroups.set(mk, {
        metric_key: mk,
        title: localizeMetricLabel(mk, col.label),
        unit: col.unit || '',
        cols: []
      });
    }
    depthGroups.get(mk).cols.push(col);
  });

  const configList = Array.isArray(chartConfig) ? chartConfig : [];
  const typeByMetric = new Map();
  const labelByMetric = new Map();
  configList.forEach(c => {
    if (!c || !c.metric_key) return;
    const mk = String(c.metric_key).trim();
    if (c.chart_type) {
      typeByMetric.set(mk, String(c.chart_type).trim().toLowerCase());
    }
    if (c.label_vi && String(c.label_vi).trim()) {
      labelByMetric.set(mk, String(c.label_vi).trim());
    }
  });

  const charts = [];
  depthGroups.forEach(group => {
    const sortedCols = group.cols.slice().sort((a, b) => Number(a.depth_cm) - Number(b.depth_cm));
    const configuredType = typeByMetric.get(group.metric_key) || typeByMetric.get('soil_all') || 'linearea';
    if (configuredType === 'none') return;
    const customTitle = labelByMetric.get(group.metric_key);
    const chartTitle = customTitle || group.title;
    const chartKind = configuredType === 'column' ? 'bar' : 'line';
    const fillArea = configuredType !== 'line' && configuredType !== 'column';

    const series = sortedCols.map((col, idx) => {
      const palette = DEPTH_LINE_COLORS[idx % DEPTH_LINE_COLORS.length];
      return {
        depth_cm: col.depth_cm,
        label: `Tầng ${col.depth_cm}cm`,
        borderColor: palette.border,
        backgroundColor: palette.bg,
        fill: fillArea,
        data: chronological.map(r => {
          const entry = r.values && r.values[col.key];
          if (!entry || entry.value === undefined || entry.value === null) return null;
          const n = Number(entry.value);
          return Number.isFinite(n) ? n : null;
        })
      };
    });

    const hasAnyValue = series.some(s => s.data.some(v => v !== null));
    if (hasAnyValue) {
      charts.push({
        metric_key: group.metric_key,
        title: group.unit ? `${chartTitle} (${group.unit})` : chartTitle,
        unit: group.unit,
        chart_type: chartKind,
        fill: fillArea,
        badge: chartKind === 'bar' ? 'Column · Đa tầng' : (fillArea ? 'Line-Area · Đa tầng' : 'Line · Đa tầng'),
        labels,
        series
      });
    }
  });

  return charts;
}

function _renderMultiDepthSoilChartsGrid(timelineRows, columns, chartConfig) {
  const soilGrid = document.getElementById('iot-soil-charts-grid');
  if (!soilGrid) return;
  if (typeof window === 'undefined' || typeof window.Chart !== 'function') {
    soilGrid.style.display = 'none';
    return;
  }

  const soilCharts = buildMultiDepthSoilCharts(timelineRows, columns, chartConfig);
  if (soilCharts.length === 0) {
    soilGrid.style.display = 'none';
    Object.keys(_iotChartInstances).forEach(k => {
      if (k.startsWith('soil_')) _destroyIotChart(k);
    });
    soilGrid.innerHTML = '';
    delete soilGrid.dataset.sig;
    return;
  }

  soilGrid.style.display = 'grid';
  const sig = soilCharts.map(c => `${c.metric_key}:${c.chart_type}:${c.series.length}`).join('|');
  if (soilGrid.dataset.sig !== sig) {
    Object.keys(_iotChartInstances).forEach(k => {
      if (k.startsWith('soil_')) _destroyIotChart(k);
    });
    soilGrid.dataset.sig = sig;
    soilGrid.innerHTML = '';
    soilCharts.forEach(c => {
      const card = document.createElement('article');
      card.className = 'iot-chart-card';

      const head = document.createElement('header');
      head.className = 'iot-chart-card-head';
      const h4 = document.createElement('h4');
      h4.textContent = c.title;
      const badge = document.createElement('span');
      badge.className = 'iot-chart-badge';
      badge.textContent = c.badge;
      head.appendChild(h4);
      head.appendChild(badge);

      const wrap = document.createElement('div');
      wrap.className = 'iot-chart-canvas-wrap';
      const canvas = document.createElement('canvas');
      canvas.id = `iot-soil-chart-${c.metric_key}`;
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', `Biểu đồ ${c.title} theo các tầng độ sâu`);
      wrap.appendChild(canvas);

      card.appendChild(head);
      card.appendChild(wrap);
      soilGrid.appendChild(card);
    });
  }

  soilCharts.forEach(c => {
    const canvas = document.getElementById(`iot-soil-chart-${c.metric_key}`);
    if (!canvas) return;
    _upsertIotChart(`soil_${c.metric_key}`, canvas, {
      type: c.chart_type,
      data: {
        labels: c.labels,
        datasets: c.series.map(s => ({
          label: s.label,
          data: s.data,
          borderColor: s.borderColor,
          backgroundColor: s.backgroundColor,
          fill: s.fill,
          tension: 0.35,
          spanGaps: true,
          borderWidth: 2
        }))
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        interaction: { mode: 'index', intersect: false },
        plugins: { zoom: IOT_ZOOM_OPTIONS }
      }
    });
  });
}

let _iotTimelineState = { columns: [], rawRows: [], rows: [], page: 1, pageSize: 10, readings: [], chartConfig: [] };
let _iotRainfallPeriod = 'day';
let _iotGlobalPeriod = 'all';
let _iotSortOrder = 'desc';
let _iotKpiExpanded = false;
let _iotChartInstances = {};

export function getMetricVisualMeta(metricKey) {
  const cleanKey = String(metricKey || '').trim().toLowerCase();
  return IOT_METRIC_VISUALS[cleanKey] || {
    icon: 'cpu',
    accent: '#475569',
    bg: '#f8fafc',
    iconBg: '#e2e8f0',
    border: '#cbd5e1'
  };
}

export function partitionKpiCards(latestReadings) {
  const list = Array.isArray(latestReadings) ? latestReadings.filter(r => r && typeof r === 'object') : [];
  const primary = [];
  const used = new Set();

  PRIMARY_KPI_KEYS.forEach(pk => {
    if (primary.length >= 4) return;
    const idx = list.findIndex((r, i) => !used.has(i) && String(r.metric_key || '').trim().toLowerCase() === pk);
    if (idx !== -1) {
      used.add(idx);
      primary.push(list[idx]);
    }
  });

  const normalExtra = [];
  const lowExtra = [];
  list.forEach((r, i) => {
    if (used.has(i)) return;
    const k = String(r.metric_key || '').trim().toLowerCase();
    const isLow = LOW_PRIORITY_KPI_KEYS.has(k);
    if (primary.length < 4 && !isLow) {
      used.add(i);
      primary.push(r);
    } else if (isLow) {
      lowExtra.push(r);
    } else {
      normalExtra.push(r);
    }
  });

  while (primary.length < 4 && lowExtra.length > 0) {
    primary.push(lowExtra.shift());
  }

  return { primary, extra: normalExtra.concat(lowExtra) };
}

export function filterAndAggregateTimeline(timelineRows, period = 'all', sortOrder = 'desc') {
  const safeRows = Array.isArray(timelineRows) ? timelineRows : [];
  const safeSort = sortOrder === 'asc' ? 'asc' : 'desc';
  const safePeriod = ['all', 'day', 'month', 'quarter', 'year'].includes(period) ? period : 'all';

  if (safePeriod === 'all') {
    const sorted = safeRows.slice().sort((a, b) =>
      safeSort === 'asc'
        ? (a.timestamp_ms || 0) - (b.timestamp_ms || 0)
        : (b.timestamp_ms || 0) - (a.timestamp_ms || 0)
    );
    return sorted;
  }

  const buckets = new Map();
  safeRows.forEach(r => {
    if (!r || !r.timestamp_utc) return;
    const dt = new Date(r.timestamp_utc);
    if (Number.isNaN(dt.getTime())) return;
    const yr = dt.getFullYear();
    const mo = String(dt.getMonth() + 1).padStart(2, '0');
    const dy = String(dt.getDate()).padStart(2, '0');
    let label = `${dy}/${mo}/${yr}`;
    let sortMs = new Date(yr, dt.getMonth(), dt.getDate()).getTime();
    if (safePeriod === 'month') {
      label = `${mo}/${yr}`;
      sortMs = new Date(yr, dt.getMonth(), 1).getTime();
    } else if (safePeriod === 'quarter') {
      const q = Math.floor(dt.getMonth() / 3) + 1;
      label = `Q${q}/${yr}`;
      sortMs = new Date(yr, (q - 1) * 3, 1).getTime();
    } else if (safePeriod === 'year') {
      label = `${yr}`;
      sortMs = new Date(yr, 0, 1).getTime();
    }

    if (!buckets.has(label)) {
      buckets.set(label, {
        label,
        timestamp_utc: r.timestamp_utc,
        timestamp_ms: sortMs,
        source_vendor: r.source_vendor || null,
        sums: {},
        counts: {},
        maxVals: {},
        units: {}
      });
    }
    const b = buckets.get(label);
    const vals = r.values || {};
    Object.keys(vals).forEach(k => {
      const entry = vals[k];
      if (!entry) return;
      const num = Number(entry.value);
      if (!Number.isFinite(num)) return;
      b.sums[k] = (b.sums[k] || 0) + num;
      b.counts[k] = (b.counts[k] || 0) + 1;
      b.maxVals[k] = b.maxVals[k] === undefined ? num : Math.max(b.maxVals[k], num);
      if (entry.unit && !b.units[k]) b.units[k] = entry.unit;
    });
  });

  const aggregated = Array.from(buckets.values()).map(b => {
    const values = {};
    Object.keys(b.counts).forEach(k => {
      const isCumulative = k === 'rainfall_last_24hrs' || k === 'rainfall_total';
      const val = isCumulative ? b.maxVals[k] : (b.sums[k] / b.counts[k]);
      values[k] = {
        value: Math.round(val * 100) / 100,
        unit: b.units[k] || ''
      };
    });
    return {
      period_label: b.label,
      timestamp_utc: b.timestamp_utc,
      timestamp_ms: b.timestamp_ms,
      source_vendor: b.source_vendor,
      values
    };
  });

  aggregated.sort((a, b) =>
    safeSort === 'asc'
      ? a.timestamp_ms - b.timestamp_ms
      : b.timestamp_ms - a.timestamp_ms
  );
  return aggregated;
}

export function localizeMetricLabel(metricKey, fallbackLabel) {
  const cleanKey = String(metricKey || '').trim().toLowerCase();
  if (cleanKey && IOT_VI_LABELS[cleanKey]) {
    return IOT_VI_LABELS[cleanKey];
  }
  return fallbackLabel ? String(fallbackLabel) : (metricKey ? String(metricKey) : 'Chỉ số');
}

export function groupReadingsByTimestamp(readings) {
  if (!Array.isArray(readings) || readings.length === 0) {
    return { columns: [], rows: [] };
  }
  const colMap = new Map();
  const rowMap = new Map();

  readings.forEach(r => {
    if (!r || typeof r !== 'object') return;
    const rawKey = String(r.metric_key || r.label || '').trim();
    if (!rawKey) return;
    const colKey = r.depth_cm ? `${rawKey}__${r.depth_cm}cm` : rawKey;
    if (!colMap.has(colKey)) {
      const baseLabel = localizeMetricLabel(rawKey, r.label);
      const fullLabel = r.depth_cm ? `${baseLabel} (${r.depth_cm}cm)` : baseLabel;
      colMap.set(colKey, {
        key: colKey,
        metric_key: rawKey,
        label: fullLabel,
        unit: r.unit ? String(r.unit) : '',
        depth_cm: r.depth_cm || null
      });
    }
    const tsKey = r.recorded_at_utc ? String(r.recorded_at_utc).trim() : '__no_ts__';
    if (!rowMap.has(tsKey)) {
      rowMap.set(tsKey, {
        timestamp_utc: tsKey === '__no_ts__' ? null : tsKey,
        timestamp_ms: tsKey === '__no_ts__' ? 0 : (Date.parse(tsKey) || 0),
        source_vendor: r.source_vendor ? String(r.source_vendor) : null,
        values: {}
      });
    }
    const bucket = rowMap.get(tsKey);
    if (!bucket.source_vendor && r.source_vendor) {
      bucket.source_vendor = String(r.source_vendor);
    }
    bucket.values[colKey] = {
      value: r.value,
      unit: r.unit ? String(r.unit) : ''
    };
  });

  const columns = Array.from(colMap.values()).sort((a, b) => {
    const ia = IOT_METRIC_ORDER.indexOf(a.metric_key);
    const ib = IOT_METRIC_ORDER.indexOf(b.metric_key);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.label.localeCompare(b.label);
  });

  const rows = Array.from(rowMap.values()).sort((a, b) => b.timestamp_ms - a.timestamp_ms);
  return { columns, rows };
}

export function paginateTimelineRows(rows, page = 1, pageSize = 10) {
  const safeRows = Array.isArray(rows) ? rows : [];
  const safeSize = Math.max(1, parseInt(pageSize, 10) || 10);
  const totalRows = safeRows.length;
  const totalPages = Math.max(1, Math.ceil(totalRows / safeSize));
  const safePage = Math.min(Math.max(1, parseInt(page, 10) || 1), totalPages);
  const startIndex = (safePage - 1) * safeSize;
  const endIndex = Math.min(startIndex + safeSize, totalRows);
  return {
    items: safeRows.slice(startIndex, endIndex),
    page: safePage,
    pageSize: safeSize,
    totalRows,
    totalPages,
    startIndex: totalRows === 0 ? 0 : startIndex + 1,
    endIndex
  };
}

export function aggregateRainfallByPeriod(timelineRows, period = 'day') {
  const safePeriod = ['day', 'month', 'quarter', 'year'].includes(period) ? period : 'day';
  const safeRows = Array.isArray(timelineRows) ? timelineRows : [];
  const chronological = safeRows.slice().sort((a, b) => (a.timestamp_ms || 0) - (b.timestamp_ms || 0));
  const buckets = new Map();

  chronological.forEach(r => {
    if (!r || !r.timestamp_utc) return;
    const dt = new Date(r.timestamp_utc);
    if (Number.isNaN(dt.getTime())) return;
    const yr = dt.getFullYear();
    const mo = String(dt.getMonth() + 1).padStart(2, '0');
    const dy = String(dt.getDate()).padStart(2, '0');
    let key = `${dy}/${mo}/${yr}`;
    if (safePeriod === 'month') key = `${mo}/${yr}`;
    else if (safePeriod === 'quarter') key = `Q${Math.floor(dt.getMonth() / 3) + 1}/${yr}`;
    else if (safePeriod === 'year') key = `${yr}`;

    const vals = r.values || {};
    const rain24 = vals.rainfall_last_24hrs ? Number(vals.rainfall_last_24hrs.value) : null;
    const rainTotal = vals.rainfall_total ? Number(vals.rainfall_total.value) : null;
    const rainInst = vals.rainfall ? Number(vals.rainfall.value) : null;

    if (!buckets.has(key)) {
      buckets.set(key, { rain24: null, rainTotal: null, rainInstSum: 0, hasInst: false });
    }
    const b = buckets.get(key);
    if (rain24 !== null && Number.isFinite(rain24)) {
      b.rain24 = b.rain24 === null ? rain24 : Math.max(b.rain24, rain24);
    }
    if (rainTotal !== null && Number.isFinite(rainTotal)) {
      b.rainTotal = b.rainTotal === null ? rainTotal : Math.max(b.rainTotal, rainTotal);
    }
    if (rainInst !== null && Number.isFinite(rainInst)) {
      b.rainInstSum += rainInst;
      b.hasInst = true;
    }
  });

  const labels = Array.from(buckets.keys());
  const values = labels.map(k => {
    const b = buckets.get(k);
    if (b.rain24 !== null) return Math.round(b.rain24 * 100) / 100;
    if (b.hasInst) return Math.round(b.rainInstSum * 100) / 100;
    if (b.rainTotal !== null) return Math.round(b.rainTotal * 100) / 100;
    return 0;
  });

  return { period: safePeriod, labels, values };
}

export function buildTelemetryChartDatasets(timelineRows, readings, rainfallPeriod = 'day') {
  const safeRows = Array.isArray(timelineRows) ? timelineRows : [];
  const chronological = safeRows.slice(0, 24).slice().reverse();
  const labels = chronological.map(r => {
    if (!r.timestamp_utc) return '--';
    const dt = new Date(r.timestamp_utc);
    if (Number.isNaN(dt.getTime())) return String(r.timestamp_utc);
    const hh = String(dt.getHours()).padStart(2, '0');
    const mm = String(dt.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  });

  const pickSeries = (keys) => chronological.map(r => {
    for (const k of keys) {
      if (r.values && r.values[k] && r.values[k].value !== undefined && r.values[k].value !== null) {
        const num = Number(r.values[k].value);
        if (Number.isFinite(num)) return num;
      }
    }
    return null;
  });

  const fieldCounts = new Map();
  (Array.isArray(readings) ? readings : []).forEach(r => {
    if (!r || typeof r !== 'object') return;
    const lbl = localizeMetricLabel(r.metric_key, r.label);
    fieldCounts.set(lbl, (fieldCounts.get(lbl) || 0) + 1);
  });

  const sectorCounts = new Array(8).fill(0);

  chronological.forEach(r => {
    const dirEntry = r.values && r.values.wind_direction;
    if (!dirEntry) return;
    const deg = Number(dirEntry.value);
    if (!Number.isFinite(deg)) return;
    const normDeg = ((deg % 360) + 360) % 360;
    const idx = Math.round(normDeg / 45) % 8;
    sectorCounts[idx] += 1;
  });

  return {
    labels,
    pressureHumidity: {
      pressure: pickSeries(['atmos_pressure', 'msl_pressure', 'pressure']),
      humidity: pickSeries(['humidity'])
    },
    tempColumnLine: {
      temperature: pickSeries(['temperature']),
      secondary: pickSeries(['dew_point', 'delta_t'])
    },
    fieldsPie: {
      labels: Array.from(fieldCounts.keys()),
      counts: Array.from(fieldCounts.values()),
      colors: Array.from(fieldCounts.keys()).map((_, i) => IOT_PIE_PALETTE[i % IOT_PIE_PALETTE.length])
    },
    windRadar: {
      labels: COMPASS_SECTORS_8,
      counts: sectorCounts
    },
    windSpeedColumn: {
      windSpeed: pickSeries(['wind_speed']),
      windGust: pickSeries(['wind_gust'])
    },
    rainfallColumn: aggregateRainfallByPeriod(safeRows, rainfallPeriod)
  };
}

const IOT_ZOOM_OPTIONS = {
  pan: {
    enabled: true,
    mode: 'x'
  },
  zoom: {
    wheel: { enabled: true },
    pinch: { enabled: true },
    mode: 'x'
  }
};

function _destroyIotChart(key) {
  if (_iotChartInstances[key]) {
    try { _iotChartInstances[key].destroy(); } catch (_) {}
    delete _iotChartInstances[key];
  }
}

function _upsertIotChart(key, canvas, config) {
  if (!canvas || typeof window === 'undefined' || typeof window.Chart !== 'function') return null;
  const existing = _iotChartInstances[key];
  if (existing && existing.canvas === canvas && existing.config.type === config.type) {
    existing.data.labels = config.data.labels;
    existing.data.datasets = config.data.datasets;
    existing.update('none');
    return existing;
  }
  _destroyIotChart(key);
  _iotChartInstances[key] = new window.Chart(canvas.getContext('2d'), config);
  return _iotChartInstances[key];
}

function _renderRainfallColumnChart(timelineRows) {
  const cRain = document.getElementById('iot-chart-rainfall-column');
  if (!cRain) return;
  const rainDs = aggregateRainfallByPeriod(timelineRows, _iotRainfallPeriod);
  _upsertIotChart('rainfallColumn', cRain, {
    type: 'bar',
    data: {
      labels: rainDs.labels,
      datasets: [
        {
          label: 'Lượng mưa (mm)',
          data: rainDs.values,
          backgroundColor: 'rgba(14, 165, 233, 0.72)',
          borderColor: '#0284c7',
          borderWidth: 1,
          borderRadius: 4
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      plugins: { zoom: IOT_ZOOM_OPTIONS },
      scales: { y: { beginAtZero: true } }
    }
  });
}

function _applyTimelineFilterAndRender() {
  const filtered = filterAndAggregateTimeline(_iotTimelineState.rawRows, _iotGlobalPeriod, _iotSortOrder);
  _iotTimelineState.rows = filtered;
  _renderIotAnalyticsCharts(filtered, _iotTimelineState.readings, _iotTimelineState.columns, _iotTimelineState.chartConfig);
  _renderIotPivotTablePage(1);
}

function _bindTimelineControls() {
  const pillsWrap = document.getElementById('iot-rainfall-period-pills');
  if (pillsWrap && pillsWrap.dataset.bound !== '1') {
    pillsWrap.dataset.bound = '1';
    pillsWrap.querySelectorAll('.iot-period-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const nextPeriod = btn.getAttribute('data-period') || 'day';
        _iotRainfallPeriod = nextPeriod;
        pillsWrap.querySelectorAll('.iot-period-btn').forEach(b => {
          const isAct = b.getAttribute('data-period') === nextPeriod;
          b.classList.toggle('active', isAct);
          b.setAttribute('aria-pressed', isAct ? 'true' : 'false');
        });
        _renderRainfallColumnChart(_iotTimelineState.rawRows);
      });
    });
  }

  const globalPills = document.getElementById('iot-global-period-pills');
  if (globalPills && globalPills.dataset.bound !== '1') {
    globalPills.dataset.bound = '1';
    globalPills.querySelectorAll('.iot-period-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const nextPeriod = btn.getAttribute('data-period') || 'all';
        _iotGlobalPeriod = nextPeriod;
        globalPills.querySelectorAll('.iot-period-btn').forEach(b => {
          const isAct = b.getAttribute('data-period') === nextPeriod;
          b.classList.toggle('active', isAct);
          b.setAttribute('aria-pressed', isAct ? 'true' : 'false');
        });
        _applyTimelineFilterAndRender();
      });
    });
  }

  const sortSelect = document.getElementById('iot-table-sort-select');
  if (sortSelect && sortSelect.dataset.bound !== '1') {
    sortSelect.dataset.bound = '1';
    sortSelect.addEventListener('change', () => {
      _iotSortOrder = sortSelect.value === 'asc' ? 'asc' : 'desc';
      _applyTimelineFilterAndRender();
    });
  }

  const resetZoomBtn = document.getElementById('iot-btn-reset-zoom');
  if (resetZoomBtn && resetZoomBtn.dataset.bound !== '1') {
    resetZoomBtn.dataset.bound = '1';
    resetZoomBtn.addEventListener('click', () => {
      Object.values(_iotChartInstances).forEach(ch => {
        if (ch && typeof ch.resetZoom === 'function') {
          try { ch.resetZoom(); } catch (_) {}
        }
      });
    });
  }

  const kpiToggleBtn = document.getElementById('iot-btn-toggle-kpi-more');
  if (kpiToggleBtn && kpiToggleBtn.dataset.bound !== '1') {
    kpiToggleBtn.dataset.bound = '1';
    kpiToggleBtn.addEventListener('click', () => {
      _iotKpiExpanded = !_iotKpiExpanded;
      _syncKpiExpandState();
    });
  }
}

function _syncKpiExpandState() {
  const wrap = document.getElementById('iot-extra-kpi-wrap');
  const btn = document.getElementById('iot-btn-toggle-kpi-more');
  const lbl = document.getElementById('iot-kpi-more-label');
  const extraGrid = document.getElementById('iot-extra-kpi-grid');
  const extraCount = extraGrid ? extraGrid.children.length : 0;
  if (wrap) {
    wrap.classList.toggle('is-open', _iotKpiExpanded);
    wrap.setAttribute('aria-hidden', _iotKpiExpanded ? 'false' : 'true');
  }
  if (btn) {
    btn.setAttribute('aria-expanded', _iotKpiExpanded ? 'true' : 'false');
  }
  if (lbl) {
    lbl.textContent = _iotKpiExpanded ? 'Thu gọn chỉ số' : `Xem thêm (${extraCount} chỉ số)`;
  }
}

function _setChartCardVisibility(canvasEl, visible) {
  const card = canvasEl && canvasEl.closest ? canvasEl.closest('.iot-chart-card') : null;
  if (card) card.style.display = visible ? 'block' : 'none';
}

function _hasAnyNumericPoint(arr) {
  return Array.isArray(arr) && arr.some(v => v !== null && v !== undefined && Number.isFinite(Number(v)));
}

function _renderIotAnalyticsCharts(timelineRows, readings, columns, chartConfig) {
  const grid = document.getElementById('iot-charts-grid');
  if (!grid) return;
  if (typeof window === 'undefined' || typeof window.Chart !== 'function' || !Array.isArray(timelineRows) || timelineRows.length === 0) {
    grid.style.display = 'none';
    _renderMultiDepthSoilChartsGrid([], [], []);
    return;
  }
  grid.style.display = 'grid';
  _bindTimelineControls();
  _renderMultiDepthSoilChartsGrid(timelineRows, columns || _iotTimelineState.columns, chartConfig || _iotTimelineState.chartConfig);
  const data = buildTelemetryChartDatasets(timelineRows, readings, _iotRainfallPeriod);

  const c1 = document.getElementById('iot-chart-pressure-humidity');
  const hasC1 = _hasAnyNumericPoint(data.pressureHumidity.pressure) || _hasAnyNumericPoint(data.pressureHumidity.humidity);
  _setChartCardVisibility(c1, hasC1);
  if (c1 && hasC1) {
    _upsertIotChart('pressureHumidity', c1, {
      type: 'line',
      data: {
        labels: data.labels,
        datasets: [
          {
            label: 'Áp suất (hPa)',
            data: data.pressureHumidity.pressure,
            borderColor: '#0284c7',
            backgroundColor: 'rgba(2, 132, 199, 0.14)',
            fill: true,
            tension: 0.35,
            yAxisID: 'yPressure',
            spanGaps: true
          },
          {
            label: 'Độ ẩm (%)',
            data: data.pressureHumidity.humidity,
            borderColor: '#059669',
            backgroundColor: 'rgba(5, 150, 105, 0.12)',
            fill: true,
            tension: 0.35,
            yAxisID: 'yHumidity',
            spanGaps: true
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        interaction: { mode: 'index', intersect: false },
        plugins: { zoom: IOT_ZOOM_OPTIONS },
        scales: {
          yPressure: { type: 'linear', position: 'left', ticks: { font: { size: 11 } } },
          yHumidity: { type: 'linear', position: 'right', min: 0, max: 100, grid: { drawOnChartArea: false }, ticks: { font: { size: 11 } } }
        }
      }
    });
  }

  const c2 = document.getElementById('iot-chart-temp-columnline');
  const hasC2 = _hasAnyNumericPoint(data.tempColumnLine.temperature) || _hasAnyNumericPoint(data.tempColumnLine.secondary);
  _setChartCardVisibility(c2, hasC2);
  if (c2 && hasC2) {
    _upsertIotChart('tempColumnLine', c2, {
      type: 'bar',
      data: {
        labels: data.labels,
        datasets: [
          {
            type: 'bar',
            label: 'Nhiệt độ (°C)',
            data: data.tempColumnLine.temperature,
            backgroundColor: 'rgba(245, 158, 11, 0.72)',
            borderColor: '#d97706',
            borderWidth: 1,
            borderRadius: 4
          },
          {
            type: 'line',
            label: 'Điểm sương (°C)',
            data: data.tempColumnLine.secondary,
            borderColor: '#0284c7',
            backgroundColor: '#0284c7',
            tension: 0.3,
            fill: false,
            spanGaps: true
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        interaction: { mode: 'index', intersect: false },
        plugins: { zoom: IOT_ZOOM_OPTIONS }
      }
    });
  }

  const c3 = document.getElementById('iot-chart-fields-pie');
  if (c3) {
    _upsertIotChart('fieldsPie', c3, {
      type: 'pie',
      data: {
        labels: data.fieldsPie.labels,
        datasets: [
          {
            data: data.fieldsPie.counts,
            backgroundColor: data.fieldsPie.colors,
            borderWidth: 1,
            borderColor: '#ffffff'
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        plugins: {
          legend: { position: 'right', labels: { boxWidth: 10, font: { size: 10.5 } } }
        }
      }
    });
  }

  const c4 = document.getElementById('iot-chart-wind-radar');
  const hasC4 = Array.isArray(data.windRadar.counts) && data.windRadar.counts.some(n => Number(n) > 0);
  _setChartCardVisibility(c4, hasC4);
  if (c4 && hasC4) {
    _upsertIotChart('windRadar', c4, {
      type: 'radar',
      data: {
        labels: data.windRadar.labels,
        datasets: [
          {
            label: 'Tần suất hướng gió',
            data: data.windRadar.counts,
            borderColor: '#7c3aed',
            backgroundColor: 'rgba(124, 58, 237, 0.22)',
            pointBackgroundColor: '#7c3aed'
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        scales: { r: { beginAtZero: true } }
      }
    });
  }

  const c5 = document.getElementById('iot-chart-wind-speed-column');
  const hasC5 = _hasAnyNumericPoint(data.windSpeedColumn.windSpeed) || _hasAnyNumericPoint(data.windSpeedColumn.windGust);
  _setChartCardVisibility(c5, hasC5);
  if (c5 && hasC5) {
    _upsertIotChart('windSpeedColumn', c5, {
      type: 'bar',
      data: {
        labels: data.labels,
        datasets: [
          {
            label: 'Tốc độ gió TB (km/h)',
            data: data.windSpeedColumn.windSpeed,
            backgroundColor: 'rgba(2, 132, 199, 0.75)',
            borderColor: '#0369a1',
            borderWidth: 1,
            borderRadius: 4
          },
          {
            label: 'Gió giật (km/h)',
            data: data.windSpeedColumn.windGust,
            backgroundColor: 'rgba(245, 158, 11, 0.65)',
            borderColor: '#d97706',
            borderWidth: 1,
            borderRadius: 4
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        plugins: { zoom: IOT_ZOOM_OPTIONS },
        scales: { y: { beginAtZero: true } }
      }
    });
  }

  const cRain = document.getElementById('iot-chart-rainfall-column');
  const hasRain = Array.isArray(timelineRows) && timelineRows.some(r => {
    const v = r && r.values;
    return v && (v.rainfall_last_24hrs || v.rainfall_total || v.rainfall);
  });
  _setChartCardVisibility(cRain, hasRain);
  if (hasRain) {
    _renderRainfallColumnChart(_iotTimelineState.rawRows && _iotTimelineState.rawRows.length ? _iotTimelineState.rawRows : timelineRows);
  }
}

function _renderIotPivotTablePage(page) {
  const thead = document.getElementById('iot-normalized-table-head');
  const tbody = document.getElementById('iot-normalized-table-body');
  const pagBar = document.getElementById('iot-telemetry-pagination');
  const pagInfo = document.getElementById('iot-pagination-info');
  const pagBtns = document.getElementById('iot-pagination-controls');

  const paged = paginateTimelineRows(_iotTimelineState.rows, page, _iotTimelineState.pageSize);
  _iotTimelineState.page = paged.page;
  const tableCols = Array.isArray(_iotTimelineState.tableColumns) ? _iotTimelineState.tableColumns : _iotTimelineState.columns;

  if (thead) {
    thead.innerHTML = '';
    const trHead = document.createElement('tr');
    const thTime = document.createElement('th');
    thTime.scope = 'col';
    thTime.textContent = 'Cột mốc thời gian (UTC+7)';
    trHead.appendChild(thTime);

    tableCols.forEach(col => {
      const th = document.createElement('th');
      th.scope = 'col';
      th.textContent = col.unit ? `${col.label} (${col.unit})` : col.label;
      trHead.appendChild(th);
    });
    thead.appendChild(trHead);
  }

  if (tbody) {
    tbody.innerHTML = '';
    paged.items.forEach(row => {
      const tr = document.createElement('tr');
      const tdTime = document.createElement('td');
      if (row.period_label) {
        tdTime.textContent = row.period_label;
      } else if (row.timestamp_utc) {
        const timeEl = document.createElement('time');
        timeEl.dateTime = row.timestamp_utc;
        timeEl.title = row.timestamp_utc;
        const formatted = _formatUtcTimestamp(row.timestamp_utc);
        timeEl.textContent = (formatted && formatted !== '--') ? formatted : row.timestamp_utc;
        tdTime.appendChild(timeEl);
      } else {
        tdTime.textContent = '--';
      }
      tr.appendChild(tdTime);

      tableCols.forEach(col => {
        const td = document.createElement('td');
        const cell = row.values ? row.values[col.key] : null;
        if (cell && cell.value !== undefined && cell.value !== null) {
          td.textContent = _formatMetricValue(cell.value, '');
        } else {
          td.textContent = '--';
        }
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
  }

  if (pagBar && pagInfo && pagBtns) {
    if (paged.totalRows === 0) {
      pagBar.style.display = 'none';
      return;
    }
    pagBar.style.display = 'flex';
    pagInfo.textContent = `Hiển thị ${paged.startIndex}–${paged.endIndex} / ${paged.totalRows} mốc thời gian (10 dòng/trang)`;
    pagBtns.innerHTML = '';

    const prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'iot-page-btn';
    prevBtn.textContent = 'Trước';
    prevBtn.disabled = paged.page <= 1;
    prevBtn.setAttribute('aria-label', 'Trang trước');
    prevBtn.addEventListener('click', () => _renderIotPivotTablePage(paged.page - 1));
    pagBtns.appendChild(prevBtn);

    for (let p = 1; p <= paged.totalPages; p++) {
      const pBtn = document.createElement('button');
      pBtn.type = 'button';
      pBtn.className = `iot-page-btn${p === paged.page ? ' active' : ''}`;
      pBtn.textContent = String(p);
      pBtn.setAttribute('aria-label', `Trang ${p}`);
      if (p === paged.page) pBtn.setAttribute('aria-current', 'page');
      pBtn.addEventListener('click', () => _renderIotPivotTablePage(p));
      pagBtns.appendChild(pBtn);
    }

    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'iot-page-btn';
    nextBtn.textContent = 'Sau';
    nextBtn.disabled = paged.page >= paged.totalPages;
    nextBtn.setAttribute('aria-label', 'Trang sau');
    nextBtn.addEventListener('click', () => _renderIotPivotTablePage(paged.page + 1));
    pagBtns.appendChild(nextBtn);
  }
}

function _renderTelemetryCards(res) {
  const soil = res.soil_data && typeof res.soil_data === 'object' ? res.soil_data : null;
  const water = res.water_data && typeof res.water_data === 'object' ? res.water_data : null;
  const readings = Array.isArray(res.normalized_readings) ? res.normalized_readings : [];

  const soilCard = document.getElementById('iot-card-soil');
  const depthBar = document.getElementById('iot-soil-depth-bar');
  const depthKeys = _getSoilDepthKeys(soil);
  const hasTopSoil = Boolean(
    soil && (
      _pickFiniteNumber(soil.moisture, soil.temperature, soil.temp, soil.ph, soil.ec, soil.salinity, soil.vic) !== null ||
      (soil.npk && (_pickFiniteNumber(soil.npk.n, soil.npk.p, soil.npk.k) !== null))
    )
  );
  const hasDepthSoil = depthKeys.some(dk => {
    const b = soil[dk];
    if (!b || typeof b !== 'object') return false;
    return _pickFiniteNumber(b.moisture, b.temperature, b.temp, b.ph, b.ec, b.salinity, b.vic) !== null ||
      (b.npk && _pickFiniteNumber(b.npk.n, b.npk.p, b.npk.k) !== null);
  });
  const hasSoil = hasTopSoil || hasDepthSoil;

  if (soilCard) soilCard.style.display = hasSoil ? 'block' : 'none';
  if (depthBar) {
    depthBar.innerHTML = '';
    if (hasSoil && depthKeys.length > 0) {
      const availableDepths = depthKeys.map(dk => dk.replace(/^depth_/i, ''));
      if (!_selectedSoilDepth || !availableDepths.includes(_selectedSoilDepth)) {
        _selectedSoilDepth = availableDepths.includes('20cm') ? '20cm' : availableDepths[0];
      }
      availableDepths.forEach(depthLabel => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.id = `soil-depth-btn-${depthLabel}`;
        btn.className = `iot-soil-depth-btn${depthLabel === _selectedSoilDepth ? ' active' : ''}`;
        btn.setAttribute('data-depth', depthLabel);
        btn.textContent = `Tầng ${depthLabel}`;
        btn.addEventListener('click', () => selectSoilDepth(depthLabel));
        depthBar.appendChild(btn);
      });
    }
  }
  if (hasSoil) {
    selectSoilDepth(_selectedSoilDepth || '');
  }

  const waterCard = document.getElementById('iot-card-water');
  const wPh = water ? _pickFiniteNumber(water.ph) : null;
  const wDo = water ? _pickFiniteNumber(water.do) : null;
  const wTurb = water ? _pickFiniteNumber(water.turbidity) : null;
  const wLevel = water ? _pickFiniteNumber(water.level) : null;
  const wFullPct = water ? _pickFiniteNumber(water.full_pct) : null;
  const wInstFlow = water ? _pickFiniteNumber(water.instantaneous_flow) : null;
  const wFlowVol = water ? _pickFiniteNumber(water.flow_volume) : null;
  const wCumul = water ? _pickFiniteNumber(water.cumulative_water) : null;
  const wRawDist = water ? _pickFiniteNumber(water.raw_distance) : null;
  const hasWater = Boolean(
    water && (
      wPh !== null || wDo !== null || wTurb !== null || wLevel !== null ||
      wFullPct !== null || wInstFlow !== null || wFlowVol !== null ||
      wCumul !== null || wRawDist !== null ||
      _pickFiniteNumber(water.ec, water.temperature, water.orp) !== null
    )
  );

  if (waterCard) waterCard.style.display = hasWater ? 'block' : 'none';
  if (hasWater) {
    const elWPh = document.getElementById('iot-water-ph');
    const elWDo = document.getElementById('iot-water-do');
    const elWTurb = document.getElementById('iot-water-turbidity');
    const elWLevel = document.getElementById('iot-water-level');

    if (elWPh) elWPh.textContent = wPh !== null ? _formatMetricValue(wPh) : '--';
    if (elWDo) elWDo.textContent = wDo !== null ? _formatMetricValue(wDo, 'mg/L') : '--';
    if (elWTurb) elWTurb.textContent = wTurb !== null ? _formatMetricValue(wTurb, 'NTU') : '--';
    if (elWLevel) {
      if (wLevel !== null) {
        elWLevel.textContent = _formatMetricValue(wLevel, 'm');
      } else if (wFullPct !== null) {
        elWLevel.textContent = _formatMetricValue(wFullPct, '%');
      } else if (wInstFlow !== null) {
        elWLevel.textContent = _formatMetricValue(wInstFlow, 'm³/h');
      } else if (wFlowVol !== null) {
        elWLevel.textContent = _formatMetricValue(wFlowVol, 'L/min');
      } else if (wCumul !== null) {
        elWLevel.textContent = _formatMetricValue(wCumul, 'm³');
      } else if (wRawDist !== null) {
        elWLevel.textContent = _formatMetricValue(wRawDist, 'm');
      } else {
        elWLevel.textContent = '--';
      }
    }
  }

  const normSection = document.getElementById('iot-normalized-section');
  const normCount = document.getElementById('iot-normalized-count');
  const normCardsGrid = document.getElementById('iot-normalized-cards-grid');
  const extraKpiGrid = document.getElementById('iot-extra-kpi-grid');
  const toggleRow = document.getElementById('iot-kpi-toggle-row');

  if (readings.length > 0) {
    if (normSection) normSection.style.display = 'block';
    const grouped = groupReadingsByTimestamp(readings);
    const filteredRows = filterAndAggregateTimeline(grouped.rows, _iotGlobalPeriod, _iotSortOrder);
    const modChartCfg = Array.isArray(res.chart_config) ? res.chart_config : [];
    const cfgByMetric = new Map();
    modChartCfg.forEach(c => {
      if (c && c.metric_key) cfgByMetric.set(String(c.metric_key).trim(), c);
    });
    const tableColumns = grouped.columns
      .filter(col => {
        const cfg = cfgByMetric.get(String(col.metric_key || '').trim());
        return !cfg || cfg.show_in_table !== false;
      })
      .map(col => {
        const cfg = cfgByMetric.get(String(col.metric_key || '').trim());
        if (cfg && cfg.label_vi && String(cfg.label_vi).trim()) {
          const depthSuffix = col.depth_cm ? ` (${col.depth_cm}cm)` : '';
          return { ...col, label: `${String(cfg.label_vi).trim()}${depthSuffix}` };
        }
        return col;
      });
    _iotTimelineState = {
      columns: grouped.columns,
      tableColumns,
      rawRows: grouped.rows,
      rows: filteredRows,
      page: 1,
      pageSize: 10,
      readings,
      chartConfig: modChartCfg
    };
    if (normCount) {
      const uidCount = Array.isArray(res.uid_bindings) ? res.uid_bindings.length : 0;
      const uidPart = uidCount > 0 ? ` · ${uidCount} UID` : '';
      normCount.textContent = `${tableColumns.length} trường · ${grouped.rows.length} mốc thời gian${uidPart}`;
    }

    const latestByMetric = new Map();
    readings.forEach(r => {
      if (!r || typeof r !== 'object') return;
      const cfg = cfgByMetric.get(String(r.metric_key || '').trim());
      if (cfg && cfg.show_in_kpi === false) return;
      const rawUnit = r.unit ? String(r.unit) : '';
      const displayUnit = (String(r.metric_key || '').toLowerCase() === 'cell_signal_quality' && (!rawUnit || rawUnit.toLowerCase() === 'mv'))
        ? 'CSQ'
        : rawUnit;
      const nextReading = {
        ...r,
        unit: displayUnit,
        label: (cfg && cfg.label_vi && String(cfg.label_vi).trim()) ? String(cfg.label_vi).trim() : r.label
      };
      const mKey = `${String(nextReading.metric_key || nextReading.label || '')}::${nextReading.depth_cm || ''}`;
      if (!latestByMetric.has(mKey)) {
        latestByMetric.set(mKey, nextReading);
      } else {
        const prev = latestByMetric.get(mKey);
        const prevTs = prev && prev.recorded_at_utc ? Date.parse(prev.recorded_at_utc) : 0;
        const curTs = nextReading.recorded_at_utc ? Date.parse(nextReading.recorded_at_utc) : 0;
        if (Number.isFinite(curTs) && (!Number.isFinite(prevTs) || curTs >= prevTs)) {
          latestByMetric.set(mKey, nextReading);
        }
      }
    });

    const { primary, extra } = partitionKpiCards(Array.from(latestByMetric.values()));
    const renderKpiBucket = (container, items) => {
      if (!container) return;
      const signature = items.map(r => `${r.metric_key || ''}::${r.depth_cm || ''}`).join('|');
      if (container.dataset.sig === signature && container.children.length === items.length) {
        items.forEach((r, idx) => {
          const card = container.children[idx];
          const valEl = card.querySelector('.iot-kpi-val');
          const metaEl = card.querySelector('.iot-kpi-meta');
          if (valEl) valEl.textContent = _formatMetricValue(r.value, r.unit ? String(r.unit) : '');
          if (metaEl) {
            const parts = [];
            if (r.depth_cm) parts.push(`${r.depth_cm}cm`);
            if (r.source_vendor) parts.push(String(r.source_vendor));
            if (r.recorded_at_utc) {
              const ft = _formatUtcTimestamp(r.recorded_at_utc);
              if (ft && ft !== '--') parts.push(ft);
            }
            metaEl.textContent = parts.join(' • ') || '--';
          }
        });
        return;
      }

      container.dataset.sig = signature;
      container.innerHTML = '';
      items.forEach(r => {
        const vis = getMetricVisualMeta(r.metric_key);
        const card = document.createElement('div');
        card.className = 'iot-kpi-card';
        card.style.setProperty('--kpi-accent', vis.accent);
        card.style.setProperty('--kpi-bg', vis.bg);
        card.style.setProperty('--kpi-icon-bg', vis.iconBg);
        card.style.setProperty('--kpi-border', vis.border);

        const top = document.createElement('div');
        top.className = 'iot-kpi-top';

        const lbl = document.createElement('div');
        lbl.className = 'iot-kpi-label';
        lbl.textContent = localizeMetricLabel(r.metric_key, r.label);

        const iconBadge = document.createElement('span');
        iconBadge.className = 'iot-kpi-icon-badge';
        iconBadge.setAttribute('aria-hidden', 'true');
        const iconEl = document.createElement('i');
        iconEl.setAttribute('data-lucide', vis.icon);
        iconEl.className = 'lucide-xs';
        iconBadge.appendChild(iconEl);

        top.appendChild(lbl);
        top.appendChild(iconBadge);

        const val = document.createElement('div');
        val.className = 'iot-kpi-val';
        val.textContent = _formatMetricValue(r.value, r.unit ? String(r.unit) : '');

        const metaLine = document.createElement('div');
        metaLine.className = 'iot-kpi-meta';
        const parts = [];
        if (r.depth_cm) parts.push(`${r.depth_cm}cm`);
        if (r.source_vendor) parts.push(String(r.source_vendor));
        if (r.recorded_at_utc) {
          const formattedTime = _formatUtcTimestamp(r.recorded_at_utc);
          if (formattedTime && formattedTime !== '--') parts.push(formattedTime);
        }
        metaLine.textContent = parts.join(' • ') || '--';

        card.appendChild(top);
        card.appendChild(val);
        card.appendChild(metaLine);
        container.appendChild(card);
      });
      if (typeof window !== 'undefined' && window.lucide && typeof window.lucide.createIcons === 'function') {
        try { window.lucide.createIcons(); } catch (_) {}
      }
    };

    renderKpiBucket(normCardsGrid, primary);
    renderKpiBucket(extraKpiGrid, extra);
    if (toggleRow) {
      toggleRow.style.display = extra.length > 0 ? 'flex' : 'none';
    }
    _syncKpiExpandState();

    _renderIotAnalyticsCharts(filteredRows, readings, grouped.columns, modChartCfg);
    _renderIotPivotTablePage(1);
  } else {
    _iotTimelineState = { columns: [], rawRows: [], rows: [], page: 1, pageSize: 10, readings: [], chartConfig: [] };
    if (normCardsGrid) { normCardsGrid.innerHTML = ''; delete normCardsGrid.dataset.sig; }
    if (extraKpiGrid) { extraKpiGrid.innerHTML = ''; delete extraKpiGrid.dataset.sig; }
    if (toggleRow) toggleRow.style.display = 'none';
    _renderIotAnalyticsCharts([], [], [], []);
    _renderIotPivotTablePage(1);
    if (normSection) normSection.style.display = 'none';
    if (normCount) normCount.textContent = '0 chỉ số';
  }

  const emptyNote = document.getElementById('iot-telemetry-empty-note');
  const hasAnyTelemetry = hasSoil || hasWater || readings.length > 0;
  if (emptyNote) {
    emptyNote.style.display = hasAnyTelemetry ? 'none' : 'block';
  }
}

function _applyIoTDemoDataToUI(res) {
  const emptyStateEl = document.getElementById('iot-unassigned-empty-state');
  const connectedEl = document.getElementById('iot-connected-container');
  const forecast = Array.isArray(res && res.weather_forecast) ? res.weather_forecast : [];

  if (!res || !res.device_connected || res.status === 'NO_DEVICE_CONNECTED') {
    _setStatusBadge('iot-status-unassigned', 'Chưa gắn thiết bị IoT');
    if (emptyStateEl) emptyStateEl.style.display = 'block';
    if (connectedEl) connectedEl.style.display = 'none';
    _resetIframeElement();
    const pagePanel = document.getElementById('iot-api-page-panel');
    const telemetryPanel = document.getElementById('iot-telemetry-panel');
    const noticeEl = document.getElementById('iot-iframe-fallback-notice');
    const switcherBar = document.getElementById('iot-view-switcher-bar');
    if (pagePanel) pagePanel.style.display = 'none';
    if (telemetryPanel) telemetryPanel.style.display = 'none';
    if (noticeEl) noticeEl.style.display = 'none';
    if (switcherBar) switcherBar.style.display = 'none';
    if (forecast.length > 0) {
      _renderForecastGrid(forecast);
    }
    if (window.lucide) {
      try { lucide.createIcons(); } catch (_) {}
    }
    return;
  }

  _setStatusBadge('iot-status-connected', 'Đã kết nối thiết bị IoT');
  if (emptyStateEl) emptyStateEl.style.display = 'none';
  if (connectedEl) connectedEl.style.display = 'block';

  _renderDeviceMetaBar(res);
  _renderTelemetryCards(res);
  _applyApiPageAndMode(res);

  if (forecast.length > 0) {
    _renderForecastGrid(forecast);
  }

  if (window.lucide) {
    try { lucide.createIcons(); } catch (_) {}
  }
}

export async function refreshIoTDemoData() {
  const farmId = getActiveFarmId();
  if (!farmId) return;
  const refreshBtn = document.getElementById('btn-refresh-iot-data');
  const retryBtn = document.getElementById('btn-retry-iot-fetch');
  if (refreshBtn) refreshBtn.disabled = true;
  if (retryBtn) retryBtn.disabled = true;
  try {
    const res = await renderIoTDemoData(farmId, true);
    if (res && res.success) {
      if (window.toast) window.toast('Đã làm mới dữ liệu IoT thành công!', 'success');
    }
  } catch (err) {
    console.warn('Lỗi làm mới dữ liệu IoT:', err);
  } finally {
    if (refreshBtn) refreshBtn.disabled = false;
    if (retryBtn) retryBtn.disabled = false;
  }
}
window.refreshIoTDemoData = refreshIoTDemoData;

const WMO_FORECAST_CONFIG = {
  0: { icon: 'sun', color: '#f59e0b', bg: '#fffbeb', border: '#fde68a', label: 'Trời nắng trong xanh', advice: 'Nắng ấm: Rất thích hợp bón phân rễ & tưới nước buổi sáng sớm.' },
  1: { icon: 'sun-medium', color: '#059669', bg: '#ecfdf5', border: '#a7f3d0', label: 'Quang mây, ít mây', advice: 'Mát mẻ: Thời điểm lý tưởng để tỉa cành, tạo tán và làm cỏ vườn.' },
  2: { icon: 'cloud-sun', color: '#0284c7', bg: '#f0f9ff', border: '#bae6fd', label: 'Mây rải rác', advice: 'Nắng gián đoạn: Thích hợp phun phân bón lá & vi lượng hấp thu nhanh.' },
  3: { icon: 'cloud', color: '#64748b', bg: '#f8fafc', border: '#e2e8f0', label: 'Nhiều mây âm u', advice: 'Trời nhiều mây: Thuận lợi thu hoạch trái và kiểm tra sâu bệnh hại.' },
  45: { icon: 'cloud-fog', color: '#64748b', bg: '#f8fafc', border: '#cbd5e1', label: 'Sương mù sáng sớm', advice: 'Sương mù ẩm: Chú ý phòng ngừa nấm bệnh sương mai trên đọt non.' },
  48: { icon: 'cloud-fog', color: '#64748b', bg: '#f8fafc', border: '#cbd5e1', label: 'Sương mù đọng sương', advice: 'Đọng sương ẩm: Tránh tưới quá ẩm làm tăng nguy cơ thối rễ.' },
  51: { icon: 'cloud-drizzle', color: '#38bdf8', bg: '#f0fdfa', border: '#99f6e4', label: 'Mưa phùn nhẹ', advice: 'Mưa phùn nhẹ: Có thể giảm lượng tưới nước, theo dõi độ ẩm đất.' },
  53: { icon: 'cloud-drizzle', color: '#0284c7', bg: '#eff6ff', border: '#bfdbfe', label: 'Mưa phùn vừa', advice: 'Mưa phùn: Hoãn phun thuốc BVTV để tránh lãng phí và trôi thuốc.' },
  55: { icon: 'cloud-rain', color: '#1d4ed8', bg: '#eff6ff', border: '#93c5fd', label: 'Mưa phùn nặng', advice: 'Mưa kéo dài: Cần đảm bảo hệ thống rãnh thoát nước vườn thông thoáng.' },
  61: { icon: 'cloud-rain', color: '#0284c7', bg: '#eff6ff', border: '#bfdbfe', label: 'Mưa rào nhẹ', advice: 'Mưa rào rải rác: Tận dụng nguồn đạm tự nhiên, tạm hoãn bón phân đạm.' },
  63: { icon: 'cloud-rain-wind', color: '#2563eb', bg: '#eff6ff', border: '#93c5fd', label: 'Mưa rào vừa', advice: 'Mưa rào vừa: Kiểm tra thoát nước gốc cây, tránh đọng nước cổ rễ.' },
  65: { icon: 'cloud-rain-wind', color: '#1d4ed8', bg: '#eff6ff', border: '#60a5fa', label: 'Mưa to nặng hạt', advice: 'Mưa to nặng hạt: Khơi thông dòng chảy thoát lũ, không đi lại làm nén đất.' },
  80: { icon: 'cloud-sun-rain', color: '#0284c7', bg: '#eff6ff', border: '#bfdbfe', label: 'Mưa rào thoáng qua', advice: 'Mưa rào ngắn: Thời tiết thuận lợi sau mưa để tiến hành thăm vườn.' },
  81: { icon: 'cloud-rain-wind', color: '#2563eb', bg: '#eff6ff', border: '#93c5fd', label: 'Mưa rào từng cơn', advice: 'Mưa từng đợt: Cắt tỉa cành khô, cành sâu bệnh bị gãy đổ.' },
  82: { icon: 'cloud-rain-wind', color: '#1e40af', bg: '#f1f5f9', border: '#94a3b8', label: 'Mưa rất to xối xả', advice: 'Mưa xối xả: Kê cao vật tư phân bón, kiểm tra an toàn điện trạm bơm.' },
  95: { icon: 'cloud-lightning', color: '#ea580c', bg: '#fff7ed', border: '#fed7aa', label: 'Mưa dông sét', advice: 'Dông sét: Gia cố cọc chống cây trồng lớn, ngắt nguồn điện tưới ngoài trời.' },
  96: { icon: 'cloud-lightning', color: '#dc2626', bg: '#fef2f2', border: '#fecaca', label: 'Dông lốc, mưa đá nhẹ', advice: 'Cảnh báo dông lốc: Kiểm tra neo giàn và lưới che chắn nhà màng.' },
  99: { icon: 'cloud-lightning', color: '#991b1b', bg: '#fef2f2', border: '#f87171', label: 'Dông lốc nguy hiểm', advice: 'Dông bão mạnh: Tạm dừng toàn bộ hoạt động ngoài đồng ruộng để an toàn.' }
};

let _userCachedForecastData = null;
let _userSelectedHourlyDayMode = 'live24';

export async function fetchLiveOpenMeteoForecast(lat, lng, opts = {}) {
  try {
    const isStaleFn = opts && typeof opts.isStale === 'function' ? opts.isStale : null;
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,rain,weather_code,surface_pressure,wind_speed_10m,wind_direction_10m,wind_gusts_10m,uv_index&hourly=temperature_2m,relative_humidity_2m,dew_point_2m,apparent_temperature,precipitation_probability,precipitation,weather_code,surface_pressure,et0_fao_evapotranspiration,soil_temperature_0cm,soil_temperature_18cm,soil_moisture_0_to_1cm,soil_moisture_1_to_3cm,wind_speed_10m,wind_gusts_10m,uv_index,direct_normal_irradiance&daily=weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,precipitation_sum,rain_sum,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,uv_index_max,et0_fao_evapotranspiration,shortwave_radiation_sum&forecast_days=7&timezone=auto`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 7000);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timeoutId);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (isStaleFn && isStaleFn()) return null;
    _userCachedForecastData = data;

    const daily = data.daily || {};
    if (!daily.time || !Array.isArray(daily.time)) return null;

    const dayNames = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
    const forecastList = [];
    const count = Math.min(daily.time.length, 7);

    for (let i = 0; i < count; i++) {
      const dateStr = daily.time[i];
      const d = new Date(dateStr);
      const code = daily.weather_code ? daily.weather_code[i] : 0;
      const tMax = daily.temperature_2m_max && daily.temperature_2m_max[i] != null ? Math.round(daily.temperature_2m_max[i]) : null;
      const tMin = daily.temperature_2m_min && daily.temperature_2m_min[i] != null ? Math.round(daily.temperature_2m_min[i]) : null;
      const rain = daily.precipitation_probability_max && daily.precipitation_probability_max[i] != null ? daily.precipitation_probability_max[i] : 0;
      const rainSum = daily.precipitation_sum && daily.precipitation_sum[i] != null ? daily.precipitation_sum[i] : 0;
      const humidity = daily.relative_humidity_2m_mean && daily.relative_humidity_2m_mean[i] != null ? Math.round(daily.relative_humidity_2m_mean[i]) : null;
      const wind = daily.wind_speed_10m_max && daily.wind_speed_10m_max[i] != null ? Math.round(daily.wind_speed_10m_max[i]) : null;
      const windGusts = daily.wind_gusts_10m_max && daily.wind_gusts_10m_max[i] != null ? Math.round(daily.wind_gusts_10m_max[i]) : null;
      const et0 = daily.et0_fao_evapotranspiration && daily.et0_fao_evapotranspiration[i] != null ? Math.round(daily.et0_fao_evapotranspiration[i] * 10) / 10 : null;

      const cfg = WMO_FORECAST_CONFIG[code] || WMO_FORECAST_CONFIG[0];
      let advice = cfg.advice;
      if (rain >= 70 || rainSum >= 15) {
        advice = 'Khả năng mưa rất cao: Tuyệt đối không bón phân hay phun xịt thuốc BVTV vì sẽ bị rửa trôi.';
      } else if (et0 !== null && et0 >= 5.0) {
        advice = `Bốc thoát hơi nước cao (${et0}mm/ngày): Khuyến nghị tưới bù ~${Math.round(et0 * 30 * 0.85)}L/cây và che phủ gốc.`;
      } else if (windGusts && windGusts >= 35) {
        advice = `Cảnh báo gió giật ${windGusts} km/h: Kiểm tra giàn chống cành mang trái non.`;
      }

      forecastList.push({
        date: dateStr,
        day_index: i,
        day_label: i === 0 ? 'Hôm nay' : dayNames[d.getDay()],
        date_str: `${d.getDate()}/${d.getMonth() + 1}`,
        icon: cfg.icon,
        color: cfg.color,
        bg: cfg.bg,
        border: cfg.border,
        temp: (tMin !== null && tMax !== null) ? `${tMin}°C - ${tMax}°C` : '--',
        rain: `${rain}%`,
        rainSum: rainSum,
        humidity: humidity !== null ? `${humidity}%` : '--',
        wind: wind !== null ? `${wind} km/h` : '--',
        windGusts: windGusts,
        et0: et0,
        advice: advice,
        is_live_meteo: true
      });
    }

    if (isStaleFn && isStaleFn()) return null;
    renderUser24HourHourlySection(data.hourly, data.daily, _userSelectedHourlyDayMode);

    return forecastList;
  } catch (err) {
    console.warn('[IoTWeather] Could not fetch live Open-Meteo forecast:', err);
    return null;
  }
}
window.fetchLiveOpenMeteoForecast = fetchLiveOpenMeteoForecast;

export function renderUser24HourHourlySection(hourlyData, dailyData, selectedMode = 'live24') {
  if (!hourlyData || !hourlyData.time || !Array.isArray(hourlyData.time)) return;

  _userSelectedHourlyDayMode = selectedMode;
  const daysOfWeek = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

  const pillsContainer = document.getElementById('user-iot-hourly-day-pills');
  if (pillsContainer && dailyData && dailyData.time) {
    let pillsHtml = `
      <button type="button" class="btn btn-sm ${selectedMode === 'live24' ? 'active' : ''}" onclick="selectUserHourlyForecastDay('live24')" style="padding:3px 9px; font-size:11px; font-weight:800; border-radius:6px; white-space:nowrap; cursor:pointer; ${selectedMode === 'live24' ? 'background:#059669; color:#fff; border:1px solid #059669;' : 'background:#ffffff; color:#475569; border:1px solid #cbd5e1;'}">
        <i data-lucide="clock" class="lucide-xs"></i> 24h Tiếp theo (Live)
      </button>
    `;

    const dayCount = Math.min(dailyData.time.length, 7);
    for (let i = 0; i < dayCount; i++) {
      const d = new Date(dailyData.time[i]);
      const dayName = i === 0 ? 'Hôm nay' : i === 1 ? 'Ngày mai' : daysOfWeek[d.getDay()];
      const isAct = selectedMode === `day_${i}`;
      pillsHtml += `
        <button type="button" class="btn btn-sm ${isAct ? 'active' : ''}" onclick="selectUserHourlyForecastDay('day_${i}')" style="padding:3px 9px; font-size:11px; font-weight:700; border-radius:6px; white-space:nowrap; cursor:pointer; ${isAct ? 'background:#059669; color:#fff; border:1px solid #059669;' : 'background:#ffffff; color:#475569; border:1px solid #cbd5e1;'}">
          ${esc(dayName)} (${d.getDate()}/${d.getMonth() + 1})
        </button>
      `;
    }
    pillsContainer.innerHTML = pillsHtml;
  }

  let startIdx = 0;
  let viewTitleStr = '';

  if (selectedMode === 'live24') {
    const nowIso = new Date().toISOString().slice(0, 13);
    let curIdx = hourlyData.time.findIndex(t => t.startsWith(nowIso));
    if (curIdx === -1) curIdx = 0;
    startIdx = curIdx + 1;
    if (startIdx >= hourlyData.time.length) startIdx = curIdx;

    const startObj = new Date(hourlyData.time[startIdx]);
    const endObj = new Date(hourlyData.time[Math.min(startIdx + 23, hourlyData.time.length - 1)]);
    viewTitleStr = `Dự báo 24 giờ liên tục từ ${startObj.getHours()}:00 ${startObj.getDate()}/${startObj.getMonth() + 1} đến ${endObj.getHours()}:00 ${endObj.getDate()}/${endObj.getMonth() + 1}`;
  } else {
    const dayIdx = parseInt(selectedMode.replace('day_', ''), 10) || 0;
    startIdx = dayIdx * 24;
    if (startIdx >= hourlyData.time.length) startIdx = 0;
    const targetDate = new Date(hourlyData.time[startIdx]);
    const dayLabel = dayIdx === 0 ? 'Hôm nay' : dayIdx === 1 ? 'Ngày mai' : daysOfWeek[targetDate.getDay()];
    viewTitleStr = `Dự báo trọn vẹn 24 khung giờ của ${dayLabel} (${targetDate.toLocaleDateString('vi-VN')}) (00:00 - 23:00)`;
  }

  const titleEl = document.getElementById('user-iot-hourly-title');
  if (titleEl) titleEl.textContent = viewTitleStr;

  const endIdx = Math.min(startIdx + 24, hourlyData.time.length);
  const sliceTimes = hourlyData.time.slice(startIdx, endIdx);
  const sliceTemps = hourlyData.temperature_2m ? hourlyData.temperature_2m.slice(startIdx, endIdx) : [];
  const sliceRainProbs = hourlyData.precipitation_probability ? hourlyData.precipitation_probability.slice(startIdx, endIdx) : [];
  const sliceRainSums = hourlyData.precipitation ? hourlyData.precipitation.slice(startIdx, endIdx) : [];
  const sliceWmoCodes = hourlyData.weather_code ? hourlyData.weather_code.slice(startIdx, endIdx) : [];
  const sliceWinds = hourlyData.wind_speed_10m ? hourlyData.wind_speed_10m.slice(startIdx, endIdx) : [];
  const sliceWindGusts = hourlyData.wind_gusts_10m ? hourlyData.wind_gusts_10m.slice(startIdx, endIdx) : [];
  const sliceEt0s = hourlyData.et0_fao_evapotranspiration ? hourlyData.et0_fao_evapotranspiration.slice(startIdx, endIdx) : [];

  const track = document.getElementById('user-iot-24h-hourly-track');
  if (track) {
    let cardsHtml = '';
    const firstDateDay = sliceTimes.length > 0 ? new Date(sliceTimes[0]).getDate() : null;

    for (let i = 0; i < sliceTimes.length; i++) {
      const dObj = new Date(sliceTimes[i]);
      const hourNum = dObj.getHours();
      const hourLabel = (hourNum < 10 ? '0' : '') + hourNum + ':00';
      const isNextDay = firstDateDay !== null && dObj.getDate() !== firstDateDay;

      const code = sliceWmoCodes[i] !== undefined ? sliceWmoCodes[i] : 0;
      const cfg = WMO_FORECAST_CONFIG[code] || WMO_FORECAST_CONFIG[0];
      const temp = sliceTemps[i] !== undefined ? Math.round(sliceTemps[i]) : '--';
      const rainP = sliceRainProbs[i] !== undefined ? sliceRainProbs[i] : 0;
      const rainM = sliceRainSums[i] !== undefined ? sliceRainSums[i] : 0;
      const wind = sliceWinds[i] !== undefined ? Math.round(sliceWinds[i]) : 0;
      const gusts = sliceWindGusts[i] !== undefined ? Math.round(sliceWindGusts[i]) : null;
      const et0 = sliceEt0s[i] !== undefined ? (Math.round(sliceEt0s[i] * 10) / 10) : null;

      let sprayBadge = '<span style="font-size:9.5px; font-weight:800; background:#ecfdf5; color:#047857; border:1px solid #a7f3d0; padding:2px 6px; border-radius:6px; display:inline-flex; align-items:center; gap:3px;"><i data-lucide="check-circle-2" class="lucide-xs"></i> Phun tốt</span>';
      if (rainP >= 50 || wind >= 25 || (gusts && gusts >= 35)) {
        sprayBadge = '<span style="font-size:9.5px; font-weight:800; background:#fef2f2; color:#b91c1c; border:1px solid #fecaca; padding:2px 6px; border-radius:6px; display:inline-flex; align-items:center; gap:3px;"><i data-lucide="x-circle" class="lucide-xs"></i> Không phun</span>';
      } else if (rainP >= 25 || wind >= 15) {
        sprayBadge = '<span style="font-size:9.5px; font-weight:800; background:#fffbeb; color:#b45309; border:1px solid #fde68a; padding:2px 6px; border-radius:6px; display:inline-flex; align-items:center; gap:3px;"><i data-lucide="alert-triangle" class="lucide-xs"></i> Thận trọng</span>';
      }

      cardsHtml += `
        <div style="min-width:130px; max-width:134px; background:#ffffff; border:1.5px solid ${i === 0 ? '#059669' : '#e2e8f0'}; border-radius:12px; padding:9px; display:flex; flex-direction:column; justify-content:space-between; box-shadow:0 1px 3px rgba(0,0,0,0.02); flex-shrink:0;">
          <div>
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:3px;">
              <span style="font-size:12px; font-weight:900; color:#0f172a; background:#f1f5f9; padding:2px 5px; border-radius:6px;">${esc(hourLabel)}</span>
              ${isNextDay ? '<span style="font-size:9px; font-weight:800; color:#059669; background:#ecfdf5; padding:1px 3px; border-radius:4px;">+1d</span>' : ''}
            </div>

            <div style="text-align:center; padding:5px 0 3px;">
              <i data-lucide="${esc(cfg.icon)}" style="width:24px; height:24px; color:${esc(cfg.color)}; margin-bottom:2px; display:inline-block;"></i>
              <div style="font-size:16px; font-weight:900; color:#0f172a;">${esc(String(temp))}°C</div>
            </div>

            <div style="font-size:10.5px; color:#475569; display:flex; flex-direction:column; gap:2px; background:#f8fafc; padding:5px 6px; border-radius:6px; margin:3px 0 5px;">
              <div style="display:flex; align-items:center; justify-content:space-between;">
                <span style="color:#0284c7;"><i data-lucide="cloud-rain" class="lucide-xs"></i> Mưa:</span>
                <strong>${esc(String(rainP))}%${rainM > 0 ? ` (${esc(String(rainM))}mm)` : ''}</strong>
              </div>
              <div style="display:flex; align-items:center; justify-content:space-between;">
                <span style="color:#64748b;"><i data-lucide="wind" class="lucide-xs"></i> Gió:</span>
                <strong>${esc(String(wind))}km/h</strong>
              </div>
              ${et0 !== null ? `
              <div style="display:flex; align-items:center; justify-content:space-between;">
                <span style="color:#16a34a;"><i data-lucide="sprout" class="lucide-xs"></i> ET₀:</span>
                <strong style="color:#15803d;">${esc(String(et0))}mm</strong>
              </div>` : ''}
            </div>
          </div>

          <div style="text-align:center;">
            ${sprayBadge}
          </div>
        </div>
      `;
    }
    track.innerHTML = cardsHtml;
  }

  if (window.lucide) {
    try { lucide.createIcons(); } catch (_) {}
  }
}
window.renderUser24HourHourlySection = renderUser24HourHourlySection;

export function selectUserHourlyForecastDay(dayMode) {
  _userSelectedHourlyDayMode = dayMode;
  if (_userCachedForecastData && _userCachedForecastData.hourly && _userCachedForecastData.daily) {
    renderUser24HourHourlySection(_userCachedForecastData.hourly, _userCachedForecastData.daily, dayMode);
  }
}
window.selectUserHourlyForecastDay = selectUserHourlyForecastDay;

function _loadFarmWeatherForecast(farmId, seq, forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && String(_lastForecastFarmId) === String(farmId) && (now - _lastForecastAt) < 300000) {
    return;
  }
  const farmObj = (getFarmsCache() && getFarmsCache().length) ? getFarmsCache().find(f => String(f.id) === String(farmId)) : null;
  let lat = null;
  let lng = null;
  if (farmObj) {
    if (farmObj.latitude && farmObj.longitude && !isNaN(parseFloat(farmObj.latitude)) && !isNaN(parseFloat(farmObj.longitude))) {
      lat = parseFloat(farmObj.latitude);
      lng = parseFloat(farmObj.longitude);
    } else if (farmObj.polygon_coordinates) {
      const validPts = sanitizeCoordinates(farmObj.polygon_coordinates);
      if (validPts.length > 0) {
        let sumLat = 0;
        let sumLng = 0;
        validPts.forEach(pt => { sumLng += pt[0]; sumLat += pt[1]; });
        lat = sumLat / validPts.length;
        lng = sumLng / validPts.length;
      }
    }
  }
  if (!lat || !lng || isNaN(lat) || isNaN(lng)) {
    lat = null;
    lng = null;
  }

  if (lat && lng) {
    const isStale = () => seq !== _iotFetchSeq || String(_activeIotFarmId) !== String(farmId);
    fetchLiveOpenMeteoForecast(lat, lng, { isStale }).then(liveForecast => {
      if (isStale()) return;
      if (liveForecast && liveForecast.length > 0) {
        _lastForecastFarmId = farmId;
        _lastForecastAt = Date.now();
        _renderForecastGrid(liveForecast);
        const badge = document.getElementById('iot-weather-source-badge');
        if (badge) {
          badge.innerHTML = `<i data-lucide="satellite" class="lucide-xs" style="color:#059669;"></i> Realtime (${lat.toFixed(2)}°, ${lng.toFixed(2)}°)`;
        }
        if (window.lucide) {
          try { lucide.createIcons(); } catch (_) {}
        }
      }
    });
  } else {
    const badge = document.getElementById('iot-weather-source-badge');
    if (badge) {
      badge.innerHTML = `<i data-lucide="map-pin-off" class="lucide-xs" style="color:#f59e0b;"></i> GPS: null (Chưa thiết lập tọa độ)`;
    }
  }
}

export async function renderIoTDemoData(farmId, forceRefresh = false) {
  if (!farmId) return null;

  if (!forceRefresh && _inFlightFetch && String(_inFlightFetch.farmId) === String(farmId)) {
    return _inFlightFetch.promise;
  }

  if (!forceRefresh && _currentFarmIoTData && String(_lastIotFarmId) === String(farmId) && (Date.now() - _lastIotFetchAt) < 2000) {
    _activeIotFarmId = farmId;
    _applyIoTDemoDataToUI(_currentFarmIoTData);
    if (_currentFarmIoTData.status === 'CONNECTED' && _currentFarmIoTData.device_connected) {
      const intervalSec = (_currentFarmIoTData.api_page && _currentFarmIoTData.api_page.poll_interval_sec) || _currentFarmIoTData.poll_interval_sec || 60;
      _scheduleNextAutoRefresh(farmId, intervalSec);
    }
    return _currentFarmIoTData;
  }

  if (_iotRefreshTimer) {
    clearTimeout(_iotRefreshTimer);
    _iotRefreshTimer = null;
  }

  if (String(_activeIotFarmId) !== String(farmId)) {
    _iframeRuntimeBlocked = false;
    _iframeRuntimeBlockReason = null;
    _iframeBlockedPageUrl = null;
    _activeViewMode = 'page';
    _currentFarmIoTData = null;
    _selectedSoilDepth = null;
    _resetIframeElement();
    _hideIoTContentContainers();
  } else if (forceRefresh) {
    if (_iframeRuntimeBlocked) {
      _activeViewMode = 'page';
    }
    _iframeRuntimeBlocked = false;
    _iframeRuntimeBlockReason = null;
    _iframeBlockedPageUrl = null;
  }

  _activeIotFarmId = farmId;
  const seq = ++_iotFetchSeq;

  _setStatusBadge('iot-status-loading', 'Đang kiểm tra kết nối...');
  const errBanner = document.getElementById('iot-fetch-error-banner');
  if (errBanner) errBanner.style.display = 'none';

  _loadFarmWeatherForecast(farmId, seq, forceRefresh);

  const runPromise = (async () => {
    try {
      const endpoint = forceRefresh ? `/farms/${farmId}/iot-data/refresh` : `/farms/${farmId}/iot-data`;
      const method = forceRefresh ? 'POST' : 'GET';
      const res = await api(endpoint, { method });

      if (seq !== _iotFetchSeq || String(_activeIotFarmId) !== String(farmId)) {
        return null;
      }

      if (res && res.success) {
        _currentFarmIoTData = res;
        _lastIotFarmId = farmId;
        _lastIotFetchAt = Date.now();
        _applyIoTDemoDataToUI(res);
        if (res.status === 'CONNECTED' && res.device_connected) {
          const intervalSec = (res.api_page && res.api_page.poll_interval_sec) || res.poll_interval_sec || 60;
          _scheduleNextAutoRefresh(farmId, intervalSec);
        }
        return res;
      }

      _setStatusBadge('iot-status-error', 'Lỗi phản hồi IoT');
      if (!_currentFarmIoTData) {
        _resetIframeElement();
        _hideIoTContentContainers();
      }
      const errTextEl = document.getElementById('iot-fetch-error-text');
      if (errTextEl) errTextEl.textContent = (res && res.error) ? String(res.error) : 'Không thể tải dữ liệu thiết bị IoT.';
      if (errBanner) errBanner.style.display = 'flex';
      return res;
    } catch (err) {
      if (seq !== _iotFetchSeq || String(_activeIotFarmId) !== String(farmId)) {
        return null;
      }
      _setStatusBadge('iot-status-error', 'Lỗi kết nối IoT');
      if (!_currentFarmIoTData) {
        _resetIframeElement();
        _hideIoTContentContainers();
      }
      const errTextEl = document.getElementById('iot-fetch-error-text');
      if (errTextEl) errTextEl.textContent = (err && err.message) ? String(err.message) : 'Không thể tải dữ liệu thiết bị IoT.';
      if (errBanner) errBanner.style.display = 'flex';
      console.warn('Lỗi tải dữ liệu IoT từ Database:', err);
      return null;
    } finally {
      if (_inFlightFetch && _inFlightFetch.seq === seq) {
        _inFlightFetch = null;
      }
    }
  })();

  _inFlightFetch = { farmId, seq, promise: runPromise };
  return runPromise;
}
window.renderIoTDemoData = renderIoTDemoData;

function _cleanUtf8Mojibake(str) {
  if (!str || typeof str !== 'string') return str || '';
  return str
    .replace(/ã˜Ë¡|ðŸŒ¦ï¸|ã€\.\.\.|ðŸŒ¤ï¸|ðŸ[^\s]*|ã[^\s]*/gu, '')
    .replace(/Â°/g, '°')
    .replace(/Thá»©\s*Hai/g, 'Thứ Hai')
    .replace(/Thá»©\s*Ba/g, 'Thứ Ba')
    .replace(/Thá»©\s*TÆ°/g, 'Thứ Tư')
    .replace(/Thá»©\s*NÄƒm/g, 'Thứ Năm')
    .replace(/Thá»©\s*Sáu|Thá»©\s*Su/g, 'Thứ Sáu')
    .replace(/Thá»©\s*Bảy|Thá»©\s*By/g, 'Thứ Bảy')
    .replace(/Chá»§\s*Nháº­t|Chá»§\s*Nháºt/g, 'Chủ Nhật')
    .replace(/HÃ´m\s*nay|Hm\s*nay/g, 'Hôm nay')
    .replace(/Náº¯ng/g, 'Nắng')
    .replace(/áº¥m/g, 'ấm')
    .replace(/Thích\s*há»£p/g, 'Thích hợp')
    .replace(/phân\s*rá»\.\.\.|phân\s*rá»/g, 'phân rễ')
    .replace(/tÆ°á»›i/g, 'tưới')
    .replace(/nÆ°á»›c/g, 'nước')
    .replace(/buá»•i/g, 'buổi')
    .replace(/MÆ°a/g, 'Mưa')
    .replace(/Hạn\s*cháº¿/g, 'Hạn chế')
    .replace(/thuá»‘c/g, 'thuốc')
    .replace(/dá»\.\.\.|dá»/g, 'dễ')
    .replace(/bá»‹/g, 'bị')
    .replace(/rá»a/g, 'rửa')
    .replace(/Nhiá»\s*u/g, 'Nhiều')
    .replace(/Thá»\s*i/g, 'Thời')
    .replace(/Ä'iá»ƒm|Ä'iểm/g, 'điểm')
    .replace(/tá»'t|tốt/g, 'tốt')
    .replace(/nháº¥t/g, 'nhất')
    .replace(/Ä'á»ƒ/g, 'để')
    .replace(/gián\s*Ä'oạn/g, 'gián đoạn')
    .replace(/vi\s*lÆ°á»£ng/g, 'vi lượng')
    .replace(/dông\s*chiá»\s*u|giông\s*chiá»\s*u/g, 'dông chiều')
    .replace(/KhÆ¡i/g, 'Khơi')
    .replace(/ngáºp/g, 'ngập')
    .replace(/rá»±c/g, 'rực')
    .replace(/rá»¡/g, 'rỡ')
    .replace(/há»‡\s*thá»‘ng/g, 'hệ thống')
    .replace(/tá»±\s*Ä'á»™ng/g, 'tự động')
    .replace(/Thá»©/g, 'Thứ')
    .replace(/TÆ°/g, 'Tư')
    .replace(/NÄƒm/g, 'Năm')
    .replace(/Æ°/g, 'ư')
    .replace(/Æ¡/g, 'ơ')
    .replace(/Äƒ/g, 'ă')
    .replace(/Ä'/g, 'đ')
    .replace(/á»©/g, 'ứ')
    .replace(/á»±/g, 'ự')
    .replace(/á»›/g, 'ớ')
    .replace(/á»£/g, 'ợ')
    .replace(/áº¯/g, 'ắ')
    .replace(/áº¥/g, 'ấ')
    .replace(/áº¿/g, 'ế')
    .replace(/á»‘/g, 'ố')
    .replace(/á»•/g, 'ổ')
    .replace(/á»‡/g, 'ệ')
    .replace(/á»‹/g, 'ị')
    .replace(/áº¡/g, 'ạ')
    .replace(/áº£/g, 'ả')
    .replace(/á»/g, 'ộ')
    .replace(/TÃ¢y/g, 'Tây')
    .replace(/Ã¢/g, 'â')
    .replace(/Ã´/g, 'ô')
    .replace(/Ãª/g, 'ê')
    .replace(/Ä\x90Ã´ng/g, 'Đông')
    .replace(/Ä\x90/g, 'Đ')
    .replace(/Ã¡/g, 'á')
    .replace(/Ã\xa0/g, 'à')
    .replace(/áº£/g, 'ả')
    .replace(/Ã£/g, 'ã')
    .replace(/áº¡/g, 'ạ')
    .replace(/Ã©/g, 'é')
    .replace(/Ã¨/g, 'è')
    .replace(/áº½/g, 'ẽ')
    .replace(/áº¹/g, 'ẹ')
    .replace(/Ã\xad/g, 'í')
    .replace(/Ã¬/g, 'ì')
    .replace(/á»\x89/g, 'ỉ')
    .replace(/Ä©/g, 'ĩ')
    .replace(/á»\x8b/g, 'ị')
    .replace(/Ã³/g, 'ó')
    .replace(/Ã²/g, 'ò')
    .replace(/á»\x8f/g, 'ỏ')
    .replace(/Ãµ/g, 'õ')
    .replace(/á»\x8d/g, 'ọ')
    .replace(/Ãº/g, 'ú')
    .replace(/Ã¹/g, 'ù')
    .replace(/á»§/g, 'ủ')
    .replace(/Å©/g, 'ũ')
    .replace(/á»¥/g, 'ụ')
    .replace(/Ã½/g, 'ý')
    .replace(/á»³/g, 'ỳ')
    .replace(/á»·/g, 'ỷ')
    .replace(/á»¹/g, 'ỹ')
    .replace(/á»µ/g, 'ỵ')
    .replace(/Ä\x91/g, 'đ')
    .trim();
}

function _renderForecastGrid(forecast) {
  const grid = document.getElementById('iot-weather-forecast-grid');
  if (!grid || !forecast || !forecast.length) return;

  grid.innerHTML = forecast.map((w, idx) => {
    let iconName = (w.icon || 'sun').trim();
    if (iconName.includes('⚡') || iconName.includes('⛈') || iconName.includes('🌩')) iconName = 'cloud-lightning';
    else if (iconName.includes('🌦')) iconName = 'cloud-sun-rain';
    else if (iconName.includes('🌧')) iconName = 'cloud-rain';
    else if (iconName.includes('⛅') || iconName.includes('🌤')) iconName = 'cloud-sun';
    else if (iconName.includes('☁')) iconName = 'cloud';
    else if (iconName.includes('☀️') || iconName.includes('☀')) iconName = 'sun';
    else if (iconName.startsWith('fa-')) {
      if (iconName.includes('sun-rain')) iconName = 'cloud-sun-rain';
      else if (iconName.includes('cloud-sun')) iconName = 'cloud-sun';
      else if (iconName.includes('sun')) iconName = 'sun';
      else if (iconName.includes('showers') || iconName.includes('rain')) iconName = 'cloud-rain';
      else if (iconName.includes('bolt') || iconName.includes('lightning')) iconName = 'cloud-lightning';
      else if (iconName.includes('cloud')) iconName = 'cloud';
      else iconName = 'sun';
    } else if (!/^[a-z0-9-]+$/.test(iconName)) {
      iconName = 'sun';
    }
    const isAct = _userSelectedHourlyDayMode === `day_${idx}`;
    const dayLabelClean = _cleanUtf8Mojibake(w.day_label || 'Hôm nay');
    const adviceClean = _cleanUtf8Mojibake(w.advice || '');
    const windClean = _cleanUtf8Mojibake(w.wind || '--');
    const tempClean = _cleanUtf8Mojibake(w.temp || '--');
    const gridCardClass = idx < 4 ? 'weather-card-top-4' : 'weather-card-bottom-3';

    return `
      <div class="${gridCardClass}" onclick="selectUserHourlyForecastDay('day_${idx}')" style="background:${isAct ? '#ecfdf5' : esc(w.bg || '#fff7ed')}; border:1.5px solid ${isAct ? '#059669' : esc(w.border || '#ffedd5')}; border-radius:14px; padding:14px; display:flex; flex-direction:column; justify-content:space-between; box-shadow:${isAct ? '0 2px 8px rgba(5,150,105,0.15)' : '0 2px 8px rgba(0,0,0,0.02)'}; cursor:pointer; transition:transform 0.15s ease;" title="Nhấp để xem 24 khung giờ chi tiết của ${esc(dayLabelClean)}">
        <div>
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
            <strong style="font-size:13.5px; color:#0f172a;">${esc(dayLabelClean)}</strong>
            <span style="font-size:11px; color:#64748b; font-weight:700;">${esc(w.date_str || '')}</span>
          </div>
          <div style="text-align:center; padding:8px 0;">
            <i data-lucide="${esc(iconName)}" style="width:34px; height:34px; stroke-width:2.2; color:${esc(w.color || '#f59e0b')}; margin-bottom:4px; display:inline-block;"></i>
            <div style="font-size:16px; font-weight:900; color:#0f172a;">${esc(tempClean)}</div>
          </div>
          <div style="font-size:11px; color:#475569; display:flex; flex-direction:column; gap:5px; margin-bottom:10px; background:rgba(255,255,255,0.75); padding:8px 10px; border-radius:8px;">
            <div style="display:flex; align-items:center; justify-content:space-between;">
              <span style="display:inline-flex; align-items:center; gap:4px;"><i data-lucide="cloud-rain" class="lucide-xs" style="color:#0284c7;"></i> Mưa:</span>
              <strong>${esc(w.rain || '0%')}${w.rainSum > 0 ? ` (${esc(String(w.rainSum))}mm)` : ''}</strong>
            </div>
            <div style="display:flex; align-items:center; justify-content:space-between;">
              <span style="display:inline-flex; align-items:center; gap:4px;"><i data-lucide="sprout" class="lucide-xs" style="color:#16a34a;"></i> Bốc hơi ET₀:</span>
              <strong style="color:#15803d;">${w.et0 !== null && w.et0 !== undefined ? esc(String(w.et0)) + ' mm' : '--'}</strong>
            </div>
            <div style="display:flex; align-items:center; justify-content:space-between;">
              <span style="display:inline-flex; align-items:center; gap:4px;"><i data-lucide="wind" class="lucide-xs" style="color:#64748b;"></i> Gió:</span>
              <strong>${esc(windClean)}${w.windGusts ? ` (${esc(String(w.windGusts))})` : ''}</strong>
            </div>
          </div>
        </div>
        <div style="font-size:11px; color:#334155; font-weight:700; line-height:1.4; border-top:1px dashed ${esc(w.border || '#ffedd5')}; padding-top:8px; display:flex; align-items:flex-start; gap:5px;">
          <i data-lucide="info" class="lucide-xs" style="color:${esc(w.color || '#059669')}; margin-top:2px; flex-shrink:0;"></i>
          <span>${esc(adviceClean)}</span>
        </div>
      </div>
    `;
  }).join('');

  if (window.lucide) {
    try { lucide.createIcons(); } catch (_) {}
  }
}
