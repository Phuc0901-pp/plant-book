(function (root) {
  function setChipText(el, val) {
    if (!el) return;
    if (val) {
      el.textContent = String(val);
      el.style.display = 'inline-flex';
    } else {
      el.textContent = '';
      el.style.display = 'none';
    }
  }

  function renderDeviceMetaBar(res, isSafeLogoUrlFn) {
    var fmt = root.PBIotFmt;
    var meta = (res && res.device_meta) || {};
    var nameEl = document.getElementById('iot-device-name');
    var vendorEl = document.getElementById('iot-device-vendor');
    var typeEl = document.getElementById('iot-device-type');
    var logoImg = document.getElementById('iot-device-logo');
    var logoFallback = document.getElementById('iot-device-logo-fallback');
    var powerEl = document.getElementById('iot-device-power');
    var batteryEl = document.getElementById('iot-device-battery');
    var signalEl = document.getElementById('iot-device-signal');
    var updatedEl = document.getElementById('iot-device-last-updated');

    if (nameEl) nameEl.textContent = meta.name ? String(meta.name) : 'Thiết bị IoT';
    setChipText(vendorEl, meta.vendor);
    setChipText(typeEl, meta.device_type);

    if (logoImg && logoFallback) {
      if (isSafeLogoUrlFn(meta.logo_url)) {
        logoImg.onerror = function () {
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
      var pStatus = String(meta.power_status || '').trim().toUpperCase();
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
      var batPct = fmt ? fmt.pickFiniteNumber(meta.battery_level) : null;
      var batV = fmt ? fmt.pickFiniteNumber(meta.battery_voltage) : null;
      batteryEl.classList.add('tabular-nums');
      if (batPct !== null) {
        if (batPct > 100) {
          batteryEl.textContent = 'Pin: ' + (batPct / 1000).toFixed(2) + 'V (' + Math.round(batPct) + ' mV)';
        } else {
          batteryEl.textContent = 'Pin: ' + Math.round(batPct) + '%';
        }
        batteryEl.style.display = 'inline-flex';
      } else if (batV !== null) {
        batteryEl.textContent = 'Pin: ' + (Math.round(batV * 100) / 100) + 'V';
        batteryEl.style.display = 'inline-flex';
      } else {
        batteryEl.style.display = 'none';
      }
    }

    if (signalEl) {
      var sig = fmt ? fmt.pickFiniteNumber(meta.signal_strength_dbm) : null;
      signalEl.classList.add('tabular-nums');
      if (sig !== null) {
        signalEl.textContent = 'Tín hiệu: ' + sig + ' dBm';
        signalEl.style.display = 'inline-flex';
      } else {
        signalEl.style.display = 'none';
      }
    }

    if (updatedEl) {
      var ts = meta.last_reported_utc || (res && res.updated_at);
      updatedEl.classList.add('tabular-nums');
      if (ts) {
        updatedEl.textContent = 'Cập nhật: ' + (fmt ? fmt.formatUtcTimestamp(ts) : String(ts));
        updatedEl.style.display = 'inline-flex';
      } else {
        updatedEl.style.display = 'none';
      }
    }
  }

  root.PBIotDeviceMeta = {
    renderDeviceMetaBar: renderDeviceMetaBar
  };
})(typeof window !== 'undefined' ? window : globalThis);
