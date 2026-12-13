(function (root) {
  function cfg() {
    return root.PBAdminIotConfig;
  }

  function renderDiagnostics(diag) {
    const { el, escapeHtml, formatDateTime, refreshLucideIcons } = cfg();
    const emptyEl = el('iotm-diag-empty');
    const resultEl = el('iotm-diag-result');
    const latencyBadge = el('iotm-diag-latency');
    const bannerEl = el('iotm-diag-banner');
    const bannerTitle = el('iotm-diag-banner-title');
    const bannerMsg = el('iotm-diag-banner-msg');
    if (!resultEl) return;

    if (emptyEl) emptyEl.style.display = 'none';
    resultEl.style.display = 'block';

    const ok = Boolean(diag && (diag.ok || diag.success));
    const latencyVal = diag && diag.latency_ms !== undefined && diag.latency_ms !== null ? Number(diag.latency_ms) : 0;

    if (latencyBadge) {
      latencyBadge.className = ok ? 'badge badge-green' : 'badge badge-red';
      latencyBadge.textContent = (ok ? 'OK · ' : 'FAIL · ') + latencyVal + ' ms';
    }
    if (bannerEl) bannerEl.className = 'iotm-diag-banner ' + (ok ? 'is-ok' : 'is-fail');
    if (bannerTitle) {
      bannerTitle.innerHTML = ok
        ? '<i data-lucide="check-circle-2" class="lucide-sm"></i> Kết nối API thành công'
        : '<i data-lucide="x-circle" class="lucide-sm"></i> Kết nối API thất bại';
    }
    if (bannerMsg) {
      bannerMsg.textContent = (diag && (diag.diagnostic_message || diag.error)) || (ok ? 'Đã nhận phản hồi hợp lệ.' : 'Không thể kết nối tới API.');
    }

    const httpStatusVal = (diag && diag.http_status !== undefined && diag.http_status !== null) ? String(diag.http_status) : '—';
    if (el('iotm-diag-http-status')) el('iotm-diag-http-status').textContent = httpStatusVal;
    if (el('iotm-diag-latency-val')) el('iotm-diag-latency-val').textContent = latencyVal + ' ms';
    if (el('iotm-diag-response-kind')) el('iotm-diag-response-kind').textContent = (diag && diag.response_kind) ? String(diag.response_kind) : '—';
    if (el('iotm-diag-render-mode')) el('iotm-diag-render-mode').textContent = (diag && diag.render_mode) ? String(diag.render_mode) : 'NONE';
    if (el('iotm-diag-content-type')) el('iotm-diag-content-type').textContent = (diag && diag.content_type) ? String(diag.content_type) : '—';
    if (el('iotm-diag-vendor')) el('iotm-diag-vendor').textContent = (diag && diag.detected_vendor) ? String(diag.detected_vendor) : '—';
    if (el('iotm-diag-metrics-count')) {
      const cnt = diag && diag.preview_metrics_count !== undefined && diag.preview_metrics_count !== null ? Number(diag.preview_metrics_count) : 0;
      el('iotm-diag-metrics-count').textContent = String(cnt);
    }

    const iframeEl = el('iotm-diag-iframe-status');
    if (iframeEl) {
      if (diag && diag.iframe_allowed) {
        iframeEl.innerHTML = '<span class="badge badge-green">Cho phép nhúng Iframe (Page trong Page)</span>';
      } else if (diag && diag.iframe_blocked) {
        const reason = diag.block_reason ? (' (' + escapeHtml(diag.block_reason) + ')') : '';
        iframeEl.innerHTML = '<span class="badge badge-amber">Bị chặn nhúng Iframe' + reason + '</span>';
      } else if (diag && diag.block_reason) {
        iframeEl.innerHTML = '<span class="badge badge-red">' + escapeHtml(diag.block_reason) + '</span>';
      } else {
        iframeEl.innerHTML = '<span class="badge badge-gray">Hiển thị Telemetry chuẩn hóa</span>';
      }
    }

    const readingsWrap = el('iotm-diag-readings-wrap');
    const readingsBody = el('iotm-diag-readings-body');
    const readings = diag && Array.isArray(diag.preview_readings) ? diag.preview_readings : [];
    if (readingsWrap && readingsBody) {
      if (readings.length === 0) {
        readingsWrap.style.display = 'none';
        readingsBody.innerHTML = '';
      } else {
        let rowsHtml = '';
        const limit = Math.min(readings.length, 25);
        for (let i = 0; i < limit; i++) {
          const r = readings[i] || {};
          const label = escapeHtml(r.label || r.metric_key || '—');
          const val = escapeHtml(r.value !== undefined && r.value !== null ? r.value : '—');
          const unit = escapeHtml(r.unit || '');
          const depthText = (r.depth_cm !== undefined && r.depth_cm !== null) ? (escapeHtml(r.depth_cm) + ' cm') : (r.depth_level ? escapeHtml(r.depth_level) : '');
          const tsText = r.recorded_at_utc ? escapeHtml(formatDateTime(r.recorded_at_utc)) : '';
          const metaText = [depthText, tsText].filter(Boolean).join(' · ') || '—';
          rowsHtml += '<tr><td>' + label + '</td><td><strong>' + val + '</strong></td><td>' + unit + '</td><td>' + metaText + '</td></tr>';
        }
        readingsBody.innerHTML = rowsHtml;
        readingsWrap.style.display = 'block';
      }
    }

    refreshLucideIcons();
  }

  async function testCurrentModuleConnection(state, testEndpointPath) {
    const { el, notify, refreshLucideIcons } = cfg();
    if (state.isTesting) return;
    const telemetryInput = el('iotm-telemetry-api-url');
    const urlInput = el('iotm-api-page-url');
    const telemetryUrl = telemetryInput ? String(telemetryInput.value || '').trim() : '';
    const apiUrl = urlInput ? String(urlInput.value || '').trim() : '';
    if (!telemetryUrl && !apiUrl) {
      notify('Vui lòng nhập URL REST API (JSON) hoặc URL API Page trước khi kiểm tra.', 'error');
      if (telemetryInput) telemetryInput.focus();
      else if (urlInput) urlInput.focus();
      return;
    }

    const btn = el('iotm-btn-test-connection');
    const origHtml = btn ? btn.innerHTML : '';
    state.isTesting = true;
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<i data-lucide="loader-2" class="lucide-spin lucide-sm"></i> Đang đọc & kiểm tra...';
      refreshLucideIcons();
    }

    try {
      const payload = root.PBAdminIotFormState.buildModulePayload(state, true);
      const res = await root.PBAdminIotApi.callTestEndpoint(testEndpointPath || '/admin/iot-modules/test-connection', payload, false);
      renderDiagnostics(res.data);
      root.PBAdminIotIsoFields.mergeIsoFieldsFromDiag(state, res.data);
      if (res.data && (res.data.ok || res.data.success)) {
        notify('Đọc REST API & phân tích trường ISO thành công!');
      } else {
        notify((res.data && (res.data.diagnostic_message || res.data.error)) || 'Kết nối API thất bại.', 'error');
      }
    } catch (err) {
      renderDiagnostics({
        ok: false,
        http_status: 0,
        response_kind: 'ERROR',
        render_mode: 'NONE',
        iframe_allowed: false,
        iframe_blocked: false,
        diagnostic_message: err && err.message ? err.message : 'Lỗi kiểm tra kết nối.'
      });
      notify('Lỗi kiểm tra kết nối: ' + (err && err.message ? err.message : ''), 'error');
    } finally {
      state.isTesting = false;
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = origHtml;
        refreshLucideIcons();
      }
    }
  }

  async function testSavedModule(state, modulesBasePath, moduleId) {
    const { el, notify } = cfg();
    if (state.isTesting) return;
    state.isTesting = true;
    notify('Đang kiểm tra kết nối Module #' + moduleId + '...', 'info');
    try {
      const base = modulesBasePath || '/admin/iot-modules';
      const res = await root.PBAdminIotApi.callTestEndpoint(base + '/' + Number(moduleId) + '/test', {}, false);
      renderDiagnostics(res.data);
      const panel = el('iotm-diagnostic-panel');
      if (panel && typeof panel.scrollIntoView === 'function') {
        panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
      if (res.data && (res.data.ok || res.data.success)) {
        notify('Module #' + moduleId + ' kết nối ổn định.');
      } else {
        notify((res.data && (res.data.diagnostic_message || res.data.error)) || ('Module #' + moduleId + ' kiểm tra thất bại.'), 'error');
      }
    } catch (err) {
      notify('Lỗi kiểm tra Module #' + moduleId + ': ' + (err && err.message ? err.message : ''), 'error');
    } finally {
      state.isTesting = false;
    }
  }

  root.PBAdminIotDiagnostics = {
    renderDiagnostics,
    testCurrentModuleConnection,
    testSavedModule
  };
})(typeof window !== 'undefined' ? window : globalThis);
