(function (root) {
  function readCsrfCookieFallback() {
    if (typeof root.getAdminCsrfToken === 'function') {
      return root.getAdminCsrfToken() || '';
    }
    if (typeof document === 'undefined' || !document.cookie) return '';
    const prefix = 'pb_csrf=';
    const parts = document.cookie.split(';');
    for (let i = 0; i < parts.length; i++) {
      const item = parts[i].trim();
      if (item.startsWith(prefix)) {
        try {
          return decodeURIComponent(item.slice(prefix.length));
        } catch (_) {
          return item.slice(prefix.length);
        }
      }
    }
    return '';
  }

  function getAuthHeaders(extraHeaders) {
    const currentToken = typeof root.token === 'string' ? root.token : '';
    const headers = Object.assign({ 'Content-Type': 'application/json' }, extraHeaders || {});
    if (currentToken) {
      headers['Authorization'] = 'Bearer ' + currentToken;
    }
    const csrf = readCsrfCookieFallback();
    if (csrf && !headers['X-CSRF-Token'] && !headers['x-csrf-token']) {
      headers['X-CSRF-Token'] = csrf;
    }
    return headers;
  }

  async function callTestEndpoint(endpointPath, payload, retried) {
    const base = typeof root.API === 'string' && root.API ? root.API : '/api';
    const currentToken = typeof root.token === 'string' ? root.token : '';
    const csrfToken = readCsrfCookieFallback();
    const opts = {
      method: 'POST',
      body: JSON.stringify(payload || {})
    };
    const fetchOpts = typeof root.buildAdminFetchOptions === 'function'
      ? root.buildAdminFetchOptions(opts, currentToken)
      : {
          method: 'POST',
          credentials: 'include',
          headers: getAuthHeaders(),
          body: opts.body
        };

    const res = await fetch(base + endpointPath, fetchOpts);
    const hasCsrf = Boolean(csrfToken);
    if (res.status === 401 && !retried && (currentToken || hasCsrf) && typeof root.tryAdminRefreshJwtToken === 'function') {
      const refreshed = await root.tryAdminRefreshJwtToken();
      if (refreshed) {
        return callTestEndpoint(endpointPath, payload, true);
      }
    }

    if (res.status === 401) {
      if (typeof root.logout === 'function') root.logout();
      throw new Error('Phiên đăng nhập quản trị đã hết hạn.');
    }

    let data = {};
    const ct = res.headers.get('content-type') || '';
    if (ct.includes('application/json')) {
      data = await res.json().catch(function () { return {}; });
    } else {
      const txt = await res.text().catch(function () { return ''; });
      try {
        data = JSON.parse(txt);
      } catch (_) {
        data = {
          success: false,
          ok: false,
          http_status: res.status,
          response_kind: 'ERROR',
          render_mode: 'NONE',
          iframe_allowed: false,
          iframe_blocked: false,
          diagnostic_message: txt || ('Lỗi HTTP ' + res.status)
        };
      }
    }

    if (data && typeof data === 'object' && data.http_status === undefined && !res.ok) {
      data.http_status = res.status;
    }

    return { ok: res.ok, status: res.status, data: data };
  }

  root.PBAdminIotApi = {
    readCsrfCookieFallback,
    getAuthHeaders,
    callTestEndpoint
  };
})(typeof window !== 'undefined' ? window : globalThis);
