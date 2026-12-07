(function (global) {
  function getCookie(name) {
    if (typeof document === 'undefined' || !document.cookie) return '';
    const prefix = encodeURIComponent(name) + '=';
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

  function getAdminCsrfToken() {
    return getCookie('pb_csrf');
  }

  function isMutatingMethod(method) {
    const m = String(method || 'GET').toUpperCase();
    return m === 'POST' || m === 'PUT' || m === 'PATCH' || m === 'DELETE';
  }

  function buildAdminFetchOptions(opts = {}, bearerToken = '') {
    const method = String(opts.method || 'GET').toUpperCase();
    const headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {});
    if (bearerToken) {
      headers['Authorization'] = `Bearer ${bearerToken}`;
    }
    if (isMutatingMethod(method)) {
      const csrf = getAdminCsrfToken();
      if (csrf && !headers['X-CSRF-Token'] && !headers['x-csrf-token']) {
        headers['X-CSRF-Token'] = csrf;
      }
    }
    return Object.assign({}, opts, {
      credentials: 'include',
      headers
    });
  }

  global.getCookie = getCookie;
  global.getAdminCsrfToken = getAdminCsrfToken;
  global.buildAdminFetchOptions = buildAdminFetchOptions;
})(typeof window !== 'undefined' ? window : globalThis);
