(function (root) {
  function buildSkeletonHtml(count, fullWidth) {
    var items = [];
    for (var i = 0; i < count; i++) {
      items.push('<div><div class="u439-sk"><i class="a"></i><i class="b"></i><i class="c"></i></div></div>');
    }
    var styleAttr = fullWidth ? ' style="grid-column:1/-1;"' : '';
    return '<div class="u439-iot-sk"' + styleAttr + '>' + items.join('') + '</div>';
  }

  function ensureAlertHost(hostId, parentEl, afterEl) {
    var existing = document.getElementById(hostId);
    if (existing) return existing;
    if (!parentEl) return null;
    var host = document.createElement('div');
    host.id = hostId;
    host.style.margin = '10px 0';
    host.style.display = 'none';
    if (afterEl && afterEl.parentNode === parentEl) {
      parentEl.insertBefore(host, afterEl.nextSibling);
    } else {
      parentEl.prepend(host);
    }
    return host;
  }

  function setTelemetryLoading(on) {
    var pane = document.getElementById('farm-subtab-pane-iot');
    if (!pane) return;
    var sk = document.getElementById('iot-telemetry-shimmer');
    if (on) {
      if (!sk) {
        sk = document.createElement('div');
        sk.id = 'iot-telemetry-shimmer';
        sk.className = 'ux u439 is-loading';
        sk.setAttribute('aria-busy', 'true');
        sk.innerHTML = buildSkeletonHtml(4, false);
        var anchor = document.getElementById('iot-connected-container') || document.getElementById('iot-unassigned-empty-state');
        if (anchor && anchor.parentNode === pane) pane.insertBefore(sk, anchor);
        else pane.appendChild(sk);
      } else {
        sk.classList.add('is-loading');
        sk.style.display = 'block';
      }
    } else if (sk) {
      sk.classList.remove('is-loading');
      sk.remove();
    }
  }

  function setWeatherLoading(on) {
    var grid = document.getElementById('iot-weather-forecast-grid');
    if (!grid) return;
    if (on) {
      if (grid.querySelector('.weather-card-top-4, .weather-card-bottom-3')) return;
      grid.classList.add('ux', 'u439', 'is-loading');
      grid.setAttribute('aria-busy', 'true');
      grid.innerHTML = buildSkeletonHtml(4, true);
    } else {
      grid.classList.remove('ux', 'u439', 'is-loading');
      grid.removeAttribute('aria-busy');
    }
  }

  var SENSOR_RULES = [
    { keys: ['soil_ph', 'water_ph'], minDanger: 4.5, maxDanger: 8.5, minWarn: 5.5, maxWarn: 7.8, label: 'Độ pH', unit: '' },
    { keys: ['soil_moisture'], minWarn: 20, maxWarn: 90, label: 'Độ ẩm đất', unit: '%' },
    { keys: ['temperature'], minWarn: 10, maxWarn: 38, label: 'Nhiệt độ không khí', unit: '°C' },
    { keys: ['uv_index'], maxWarn: 8, label: 'Chỉ số UV', unit: '' },
    { keys: ['wind_gust'], maxWarn: 40, label: 'Gió giật', unit: 'km/h' },
    { keys: ['water_do'], minDanger: 3, label: 'Oxy hòa tan (DO)', unit: 'mg/L' },
    { keys: ['soil_salinity'], maxWarn: 2000, label: 'Độ mặn đất', unit: 'ppm' }
  ];

  function collectTelemetryAlerts(res, latestReadings) {
    var items = [];
    var meta = (res && res.device_meta) || {};
    var pStatus = String(meta.power_status || '').trim().toUpperCase();
    if (pStatus === 'OFFLINE' || pStatus === 'ERROR' || pStatus === 'INACTIVE') {
      items.push({ id: 'dev-offline', type: 'danger', title: 'Thiết bị đang ngoại tuyến', message: 'Không nhận được tín hiệu trực tiếp từ bộ cảm biến.', details: 'power_status=' + pStatus });
    }
    var bat = Number(meta.battery_level);
    if (meta.battery_level != null && Number.isFinite(bat) && bat <= 20) {
      items.push({ id: 'dev-battery', type: 'warn', title: 'Pin thiết bị thấp (' + Math.round(bat) + '%)', message: 'Nên kiểm tra tấm pin mặt trời hoặc thay nguồn dự phòng.', progress: Math.max(0, Math.min(100, bat)) });
    }
    var sig = Number(meta.signal_strength_dbm);
    if (meta.signal_strength_dbm != null && Number.isFinite(sig) && sig <= -105) {
      items.push({ id: 'dev-signal', type: 'warn', title: 'Tín hiệu sóng yếu (' + sig + ' dBm)', message: 'Kết nối truyền dữ liệu có thể bị gián đoạn.' });
    }
    (Array.isArray(latestReadings) ? latestReadings : []).forEach(function (r) {
      var mk = String((r && r.metric_key) || '').toLowerCase();
      var val = Number(r && r.value);
      if (!mk || !Number.isFinite(val)) return;
      SENSOR_RULES.forEach(function (rule) {
        if (rule.keys.indexOf(mk) === -1) return;
        var level = null;
        if ((rule.minDanger !== undefined && val < rule.minDanger) || (rule.maxDanger !== undefined && val > rule.maxDanger)) level = 'danger';
        else if ((rule.minWarn !== undefined && val < rule.minWarn) || (rule.maxWarn !== undefined && val > rule.maxWarn)) level = 'warn';
        if (!level) return;
        var depthTag = r.depth_cm ? ' (' + r.depth_cm + 'cm)' : '';
        var u = r.unit || rule.unit;
        items.push({
          id: 'anom-' + mk + '-' + (r.depth_cm || '0'),
          type: level,
          title: rule.label + depthTag + ' vượt ngưỡng: ' + (Math.round(val * 100) / 100) + (u ? ' ' + u : ''),
          message: 'Cần theo dõi và điều chỉnh chế độ canh tác phù hợp.',
          details: mk + '=' + val + (u ? ' ' + u : '')
        });
      });
    });
    return items;
  }

  function syncTelemetryAlerts(res, latestReadings) {
    var host = ensureAlertHost('iot-lucian-alerts-host', document.getElementById('iot-connected-container'), document.getElementById('iot-device-meta-bar'));
    if (!host) return;
    var items = collectTelemetryAlerts(res, latestReadings);
    if (!items.length) {
      host.style.display = 'none';
      host.textContent = '';
      return;
    }
    host.style.display = 'block';
    if (root.LucianAlert072 && typeof root.LucianAlert072.mount === 'function') {
      root.LucianAlert072.mount(host, items, { title: 'Cảnh báo ngưỡng & Kết nối IoT', emptyTitle: 'Các chỉ số cảm biến ổn định', showAgain: false });
    }
  }

  function pushConnectionAlert(item) {
    var host = ensureAlertHost('iot-fetch-lucian-alerts-host', document.getElementById('farm-subtab-pane-iot'), document.getElementById('iot-fetch-error-banner'));
    if (!host || !item) return;
    host.style.display = 'block';
    if (root.LucianAlert072 && typeof root.LucianAlert072.push === 'function') {
      root.LucianAlert072.push(host, item);
    }
  }

  function clearConnectionAlerts() {
    var host = document.getElementById('iot-fetch-lucian-alerts-host');
    if (host) {
      host.style.display = 'none';
      host.textContent = '';
    }
  }

  root.PBIotLucian = {
    setTelemetryLoading: setTelemetryLoading,
    setWeatherLoading: setWeatherLoading,
    collectTelemetryAlerts: collectTelemetryAlerts,
    syncTelemetryAlerts: syncTelemetryAlerts,
    pushConnectionAlert: pushConnectionAlert,
    clearConnectionAlerts: clearConnectionAlerts
  };
})(typeof window !== 'undefined' ? window : globalThis);
