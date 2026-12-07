(function (root) {
  var PAGES = ['home', 'myplants', 'supplies', 'logs', 'wiki', 'settings'];
  var MODAL_PARAM_MAP = {
    openPlantProfileModal: { name: 'plant', argIndex: 0 },
    openCareModal: { name: 'care', argIndex: 0 },
    openNfcModal: { name: 'nfc', argIndex: 0 },
    openFarmDetailView: { name: 'farm', argIndex: 0 },
    openFeatureDetailModal: { name: 'feature', argIndex: 0 },
    openProUpgradeModal: { name: 'pro', argIndex: -1 },
    openAddThresholdRuleModal: { name: 'threshold-rule', argIndex: -1 },
    editThresholdRule: { name: 'threshold-rule', argIndex: 0 }
  };
  var CLOSE_FNS = [
    'closePlantProfileModal', 'closeCareModal', 'closeNfcModal',
    'closeFarmDetailView', 'closeFeatureDetailModal', 'closeProUpgradeModal',
    'closeThresholdRuleModal'
  ];
  var state = { page: 'home', tab: '', modal: '', id: '', p: '' };
  var restoring = false;

  function encodeSeg(s) {
    return encodeURIComponent(String(s || '').trim()).replace(/[!'()*]/g, function (c) {
      return '%' + c.charCodeAt(0).toString(16).toUpperCase();
    });
  }

  function parseUrl(pathname, search) {
    var parts = String(pathname || '/user').replace(/^\/+|\/+$/g, '').split('/');
    if (parts[0] === 'user' || /^usr-/i.test(parts[0])) parts.shift();
    if (/^\d+$/.test(parts[0] || '') && parts[1]) parts.shift();
    var seg = decodeURIComponent(parts[0] || 'home');
    var page = PAGES.indexOf(seg) >= 0 ? seg : 'home';
    var q = new URLSearchParams(search || '');
    return {
      page: page,
      tab: q.get('tab') || '',
      modal: q.get('modal') || '',
      id: q.get('id') || '',
      p: q.get('p') || ''
    };
  }

  function buildUrl(next) {
    var merged = Object.assign({}, state, next || {});
    var page = PAGES.indexOf(merged.page) >= 0 ? merged.page : 'home';
    var params = new URLSearchParams();
    if (merged.tab) params.set('tab', merged.tab);
    if (merged.modal) params.set('modal', merged.modal);
    if (merged.modal && merged.id) params.set('id', String(merged.id));
    if (merged.p && Number(merged.p) > 1) params.set('p', String(merged.p));
    var qs = params.toString();
    return '/user/' + encodeSeg(page) + (qs ? '?' + qs : '');
  }

  function sync(next, replace) {
    state = Object.assign({}, state, next || {});
    if (restoring || !root.history || !root.history.pushState) return buildUrl(state);
    var target = buildUrl(state);
    if (root.location && root.location.pathname + root.location.search !== target) {
      root.history[replace ? 'replaceState' : 'pushState'](state, '', target);
    }
    return target;
  }

  function closeAllModalsSilently() {
    restoring = true;
    try {
      CLOSE_FNS.forEach(function (fn) {
        if (typeof root[fn] === 'function') {
          try { root[fn](false); } catch (_) {}
        }
      });
    } finally {
      restoring = false;
    }
  }

  function restore(shouldNormalize) {
    if (!root.location || (typeof localStorage !== 'undefined' && !localStorage.getItem('pb_token'))) return;
    var parsed = parseUrl(root.location.pathname, root.location.search);
    restoring = true;
    try {
      if (typeof root.showPage === 'function') root.showPage(parsed.page, false);
      if (parsed.tab) {
        if (parsed.page === 'wiki' && typeof root.switchWikiSubtab === 'function') root.switchWikiSubtab(parsed.tab);
        if (parsed.page === 'settings' && typeof root.switchSettingsSubtab === 'function') root.switchSettingsSubtab(parsed.tab);
      }
      if (!parsed.modal) {
        closeAllModalsSilently();
      } else {
        setTimeout(function () {
          var matches = Object.keys(MODAL_PARAM_MAP).filter(function (fn) {
            return MODAL_PARAM_MAP[fn].name === parsed.modal && typeof root[fn] === 'function';
          });
          var picked = matches.find(function (fn) {
            return parsed.id ? MODAL_PARAM_MAP[fn].argIndex >= 0 : MODAL_PARAM_MAP[fn].argIndex < 0;
          }) || matches[0];
          if (picked) {
            var cfg = MODAL_PARAM_MAP[picked];
            restoring = true;
            try { cfg.argIndex >= 0 && parsed.id ? root[picked](parsed.id) : root[picked](); } finally { restoring = false; }
          }
        }, 120);
      }
      state = parsed;
    } finally {
      restoring = false;
    }
    if (shouldNormalize === true) sync(parsed, true);
  }

  function wrap(name, toPatch) {
    var orig = root[name];
    if (typeof orig !== 'function' || orig._rfcWrapped) return;
    root[name] = function () {
      var res = orig.apply(this, arguments);
      var patch = toPatch.apply(null, arguments);
      if (patch) sync(patch);
      return res;
    };
    root[name]._rfcWrapped = true;
  }

  function wrapHooks() {
    wrap('showPage', function (p, updateHash) { return updateHash === false ? null : { page: p, tab: '', modal: '', id: '' }; });
    ['switchWikiSubtab', 'switchSettingsSubtab', 'switchErpProfileTab'].forEach(function (n) {
      wrap(n, function (tabName) { return { tab: String(tabName || '') }; });
    });
    Object.keys(MODAL_PARAM_MAP).forEach(function (fn) {
      var cfg = MODAL_PARAM_MAP[fn];
      wrap(fn, function () { return { modal: cfg.name, id: cfg.argIndex >= 0 ? String(arguments[cfg.argIndex] || '') : '' }; });
    });
    CLOSE_FNS.forEach(function (fn) {
      wrap(fn, function () { return { modal: '', id: '' }; });
    });
  }

  var api = { buildUrl: buildUrl, parseUrl: parseUrl, sync: sync, restore: restore, _ownsPopstate: true };
  root.UserRouter = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof document !== 'undefined') {
    var boot = function () { wrapHooks(); restore(true); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 80); });
    else setTimeout(boot, 80);
    root.addEventListener('popstate', function () { restore(false); });
  }
})(typeof window !== 'undefined' ? window : globalThis);
