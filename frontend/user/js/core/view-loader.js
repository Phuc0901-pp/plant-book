(function (root) {
  var loaded = new Set();
  var inflight = new Map();
  var VIEW_MAP = { supplies: 'supplies', logs: 'logs', history: 'logs', wiki: 'guide', guide: 'guide', settings: 'profile', profile: 'profile' };
  var VIEW_OPENERS = {
    openUserExportLogsModal: 'logs', openUserReportLibraryModal: 'logs',
    openSelectiveDeleteModal: 'logs', switchSettingsSubtab: 'settings', switchWikiSubtab: 'wiki'
  };

  function showSkeleton(on) {
    var host = document.getElementById('pb-view-fragments-root');
    if (!host) return;
    var sk = document.getElementById('pb-view-skeleton');
    if (on) {
      if (sk) return;
      sk = document.createElement('div');
      sk.id = 'pb-view-skeleton';
      sk.className = 'ux u439 is-loading';
      sk.setAttribute('aria-busy', 'true');
      sk.innerHTML = '<div class="u439-grid"><div class="u439-c"><div class="u439-sk"><i class="u439-im"></i><i class="a"></i><i class="b"></i><i class="c"></i></div></div>' +
        '<div class="u439-c"><div class="u439-sk"><i class="u439-im"></i><i class="a"></i><i class="b"></i><i class="c"></i></div></div></div>';
      host.prepend(sk);
    } else if (sk) {
      sk.remove();
    }
  }

  function mountView(html) {
    var host = document.getElementById('pb-view-fragments-root');
    if (!host) return;
    var tpl = document.createElement('template');
    tpl.innerHTML = html;
    Array.prototype.slice.call(tpl.content.children).forEach(function (node) {
      if (node.id && document.getElementById(node.id)) return;
      host.appendChild(node);
    });
    if (root.LucianTabs039 && typeof root.LucianTabs039.init === 'function') root.LucianTabs039.init(host);
    if (typeof root.initLucianAccordions === 'function') root.initLucianAccordions(host);
    if (typeof host.querySelector === 'function' && host.querySelector('#user-guide-sop-wizard') && root.PBUserGuideUI && typeof root.PBUserGuideUI.init === 'function') {
      root.PBUserGuideUI.init();
    }
    if (typeof root.refreshIcons === 'function') root.refreshIcons();
    else if (root.lucide && typeof root.lucide.createIcons === 'function') root.lucide.createIcons();
  }

  function isViewMounted(viewKey) {
    var v = VIEW_MAP[viewKey];
    if (!v) return true;
    var sectionId = v === 'guide' ? 'page-wiki' : (v === 'profile' ? 'page-settings' : 'page-' + v);
    return loaded.has(v) || Boolean(document.getElementById(sectionId));
  }

  function ensureViewLoaded(viewKey) {
    var v = VIEW_MAP[viewKey];
    if (!v || isViewMounted(viewKey)) return Promise.resolve(true);
    if (inflight.has(v)) return inflight.get(v);
    showSkeleton(true);
    if (root.LucianRouteLoader && typeof root.LucianRouteLoader.start === 'function') root.LucianRouteLoader.start();
    var task = fetch('/user/fragments/views/' + v + '.html', { credentials: 'same-origin' })
      .then(function (res) { if (!res.ok) throw new Error('HTTP ' + res.status); return res.text(); })
      .then(function (html) {
        showSkeleton(false);
        mountView(html);
        loaded.add(v); inflight.delete(v);
        if (root.LucianRouteLoader && typeof root.LucianRouteLoader.done === 'function') root.LucianRouteLoader.done();
        return true;
      })
      .catch(function (err) {
        showSkeleton(false); inflight.delete(v);
        console.error('[ViewLoader] Failed to load view:', v, err);
        return false;
      });
    inflight.set(v, task);
    return task;
  }

  function installLazyViewHooks() {
    Object.keys(VIEW_OPENERS).forEach(function (fnName) {
      var orig = root[fnName];
      if (typeof orig !== 'function' || orig.__pbViewWrapped) return;
      var viewKey = VIEW_OPENERS[fnName];
      var wrapped = function () {
        var args = arguments, self = this;
        if (isViewMounted(viewKey)) return orig.apply(self, args);
        return ensureViewLoaded(viewKey).then(function () { return orig.apply(self, args); });
      };
      wrapped.__pbViewWrapped = true;
      root[fnName] = wrapped;
    });
  }

  root.ensureViewLoaded = ensureViewLoaded;
  root.isViewMounted = isViewMounted;
  root.installLazyViewHooks = installLazyViewHooks;
  root.PB_LAZY_VIEW_MAP = VIEW_MAP;

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', installLazyViewHooks);
    else installLazyViewHooks();
    if (typeof root.addEventListener === 'function') root.addEventListener('load', installLazyViewHooks);
  }
})(typeof window !== 'undefined' ? window : globalThis);
