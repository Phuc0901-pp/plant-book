(function (root) {
  var _iframeLoadTimer = null;
  var _viewSwitcherBound = false;

  function byId(id) {
    return document.getElementById(id);
  }

  function clearIframeTimers() {
    if (_iframeLoadTimer) {
      clearTimeout(_iframeLoadTimer);
      _iframeLoadTimer = null;
    }
  }

  function resetIframeElement() {
    clearIframeTimers();
    var frame = byId('iot-api-page-frame');
    if (frame) {
      frame.onload = null;
      frame.onerror = null;
      frame.removeAttribute('src');
    }
    var loadingEl = byId('iot-iframe-loading');
    if (loadingEl) loadingEl.style.display = 'none';
  }

  function setStatusBadge(state, label) {
    var badge = byId('iot-connection-status-badge');
    if (!badge) return;
    badge.className = 'iot-status-badge ' + state;
    badge.textContent = label;
  }

  function hideIoTContentContainers() {
    var ids = [
      'iot-connected-container', 'iot-unassigned-empty-state', 'iot-view-switcher-bar',
      'iot-iframe-fallback-notice', 'iot-api-page-panel', 'iot-telemetry-panel'
    ];
    ids.forEach(function (id) {
      var el = byId(id);
      if (el) el.style.display = 'none';
    });
  }

  function bindViewSwitcherHandlers(onModeChange) {
    if (_viewSwitcherBound) return;
    var btnPage = byId('iot-mode-btn-page');
    var btnTelemetry = byId('iot-mode-btn-telemetry');
    if (btnPage) {
      btnPage.addEventListener('click', function () {
        if (!btnPage.disabled) onModeChange('page');
      });
    }
    if (btnTelemetry) {
      btnTelemetry.addEventListener('click', function () { onModeChange('telemetry'); });
    }
    _viewSwitcherBound = true;
  }

  function setExternalLink(el, safeUrl) {
    if (!el) return;
    if (safeUrl) {
      el.href = safeUrl;
      el.style.display = 'inline-flex';
    } else {
      el.removeAttribute('href');
      el.style.display = 'none';
    }
  }

  function renderFallbackNotice(pageUrl, reasonCode, isSafeHttpUrlFn) {
    var fmt = root.PBIotFmt;
    var noticeEl = byId('iot-iframe-fallback-notice');
    var noticeTitle = byId('iot-fallback-notice-title');
    var noticeDesc = byId('iot-fallback-notice-desc');
    if (noticeTitle) noticeTitle.textContent = 'Không thể nhúng trang thiết bị — đang hiển thị dữ liệu cảm biến tự động';
    if (noticeDesc) noticeDesc.textContent = fmt ? fmt.describeBlockReason(reasonCode) : String(reasonCode || '');
    setExternalLink(byId('iot-fallback-external-link'), isSafeHttpUrlFn(pageUrl) ? pageUrl : null);
    if (noticeEl) noticeEl.style.display = 'flex';
  }

  function applyIframeModeView(opts) {
    var switcherBar = byId('iot-view-switcher-bar');
    var btnPage = byId('iot-mode-btn-page');
    var btnTelemetry = byId('iot-mode-btn-telemetry');
    var pagePanel = byId('iot-api-page-panel');
    var telemetryPanel = byId('iot-telemetry-panel');
    var noticeEl = byId('iot-iframe-fallback-notice');
    var frame = byId('iot-api-page-frame');
    var loadingEl = byId('iot-iframe-loading');

    setExternalLink(byId('iot-open-external-link'), opts.safePageUrl);
    setExternalLink(byId('iot-fallback-external-link'), opts.safePageUrl);

    if (opts.canUseIframe) {
      if (switcherBar) switcherBar.style.display = 'flex';
      if (noticeEl) noticeEl.style.display = 'none';
      if (btnPage) {
        btnPage.disabled = false;
        btnPage.style.display = 'inline-flex';
      }
      var isTele = opts.activeViewMode === 'telemetry';
      if (btnPage) btnPage.classList.toggle('active', !isTele);
      if (btnTelemetry) btnTelemetry.classList.toggle('active', isTele);
      if (pagePanel) pagePanel.style.display = isTele ? 'none' : 'block';
      if (telemetryPanel) telemetryPanel.style.display = isTele ? 'block' : 'none';
      if (isTele || !frame) return;

      frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms');
      frame.setAttribute('referrerpolicy', 'no-referrer');
      var iotPane = byId('farm-subtab-pane-iot');
      var isPaneVisible = !iotPane || iotPane.style.display !== 'none';
      if (!isPaneVisible) {
        clearIframeTimers();
        if (loadingEl) loadingEl.style.display = 'none';
      } else if (frame.getAttribute('src') !== opts.safePageUrl) {
        clearIframeTimers();
        if (loadingEl) loadingEl.style.display = 'flex';
        frame.onload = function () {
          clearIframeTimers();
          if (loadingEl) loadingEl.style.display = 'none';
        };
        frame.onerror = function () { opts.onRuntimeFallback(opts.safePageUrl, 'FRAME_LOAD_ERROR'); };
        _iframeLoadTimer = setTimeout(function () {
          if (loadingEl && loadingEl.style.display !== 'none') {
            opts.onRuntimeFallback(opts.safePageUrl, 'FRAME_LOAD_TIMEOUT');
          }
        }, 12000);
        frame.src = opts.safePageUrl;
      }
      return;
    }

    resetIframeElement();
    if (pagePanel) pagePanel.style.display = 'none';
    if (telemetryPanel) telemetryPanel.style.display = 'block';
    if (switcherBar) switcherBar.style.display = 'none';
    if (opts.isFallbackMode) {
      if (btnPage) {
        btnPage.disabled = true;
        btnPage.style.display = 'none';
        btnPage.classList.remove('active');
      }
      if (btnTelemetry) btnTelemetry.classList.add('active');
      var noticeTitle = byId('iot-fallback-notice-title');
      var noticeDesc = byId('iot-fallback-notice-desc');
      var fmt = root.PBIotFmt;
      if (noticeTitle) noticeTitle.textContent = 'Đang hiển thị dữ liệu cảm biến tự động';
      if (noticeDesc) noticeDesc.textContent = fmt ? fmt.describeBlockReason(opts.reasonCode) : String(opts.reasonCode || '');
      if (noticeEl) noticeEl.style.display = 'flex';
    } else if (noticeEl) {
      noticeEl.style.display = 'none';
    }
  }

  root.PBIotIframe = {
    clearIframeTimers: clearIframeTimers,
    resetIframeElement: resetIframeElement,
    setStatusBadge: setStatusBadge,
    hideIoTContentContainers: hideIoTContentContainers,
    bindViewSwitcherHandlers: bindViewSwitcherHandlers,
    renderFallbackNotice: renderFallbackNotice,
    applyIframeModeView: applyIframeModeView
  };
})(typeof window !== 'undefined' ? window : globalThis);
