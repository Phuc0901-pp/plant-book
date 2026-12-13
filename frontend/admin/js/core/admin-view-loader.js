(function (root) {
  var loaded = new Set(), inflight = new Map(), hasOwn = Object.prototype.hasOwnProperty;
  var VIEW_MAP = { users: 'users.html', 'ai-training': 'ai-training.html', 'iot-modules': 'iot-modules.html', 'gs1-console': 'gs1-console.html' };
  var DB_TAB_MAP = {
    cultivation: 'database/cultivation.html', nfc: 'database/nfc-inventory.html', devices: 'database/devices.html',
    schemas: 'database/schemas.html', supplies: 'database/supplies.html', media: 'database/media.html',
    history: 'database/history.html', check: 'database/check.html', version: 'database/version.html'
  };
  var PAGE_TAB_ALIAS = { plants: 'cultivation', nfc: 'nfc', devices: 'devices', schemas: 'schemas', 'db-check': 'check', check: 'check', cost: 'supplies' };

  function showSkeleton(hostId, on) {
    var host = document.getElementById(hostId), sk = document.getElementById('pb-admin-view-skeleton');
    if (!host) return;
    if (on && !sk) {
      sk = document.createElement('div');
      sk.id = 'pb-admin-view-skeleton';
      sk.className = 'ux u439 is-loading';
      sk.setAttribute('aria-busy', 'true');
      sk.innerHTML = '<div class="u439-grid"><div class="u439-c"><div class="u439-sk"><i class="u439-im"></i><i class="a"></i><i class="b"></i><i class="c"></i></div></div>' +
        '<div class="u439-c"><div class="u439-sk"><i class="u439-im"></i><i class="a"></i><i class="b"></i><i class="c"></i></div></div></div>';
      if (typeof host.prepend === 'function') host.prepend(sk);
    } else if (!on && sk && typeof sk.remove === 'function') sk.remove();
  }

  function fillSelect(id, emptyVal, emptyLabel, items, labelFn) {
    var el = document.getElementById(id), d = document.createElement('option');
    if (!el || !items || !items.length || typeof el.appendChild !== 'function' || (el.options && el.options.length > 1)) return;
    el.textContent = ''; d.value = emptyVal; d.textContent = emptyLabel; el.appendChild(d);
    items.forEach(function (it) {
      var o = document.createElement('option');
      o.value = it.id != null ? String(it.id) : ''; o.textContent = labelFn(it); el.appendChild(o);
    });
  }

  function hydrateDbSelects() {
    var farms = Array.isArray(root._allFarmsCache) ? root._allFarmsCache : [];
    var users = typeof dbUsersCache !== 'undefined' && Array.isArray(dbUsersCache) ? dbUsersCache.filter(function (u) { return u && u.role === 'user'; }) : [];
    var farmName = function (f) { return (f.name || '') + (f.owner_name ? ' (' + f.owner_name + ')' : ''); };
    var plainName = function (f) { return f.name || ''; };
    fillSelect('db-filter-farm', '', '— Vui lòng chọn Trang trại trước —', farms, farmName);
    fillSelect('db-nfc-filter-farm', '', '— Vui lòng chọn Trang trại —', farms, farmName);
    fillSelect('nfc-inv-farm-select', '', '— Vui lòng chọn Trang trại —', farms, farmName);
    fillSelect('db-iot-filter-farm', 'all', 'Tất cả Trang trại (Toàn bộ IoT)', farms, plainName);
    fillSelect('db-supply-filter-farm', '', '— Tất cả Trang trại —', farms, plainName);
    fillSelect('db-supply-filter-user', '', '— Tất cả Khách hàng —', users, function (u) { return (u.full_name || '') + ' (' + (u.phone || u.email || '') + ')'; });
  }

  function mountHtml(hostId, html, isDb) {
    var host = document.getElementById(hostId), tpl = document.createElement('template');
    if (!host) return;
    tpl.innerHTML = html;
    Array.prototype.slice.call(tpl.content.children).forEach(function (n) { if (!n.id || !document.getElementById(n.id)) host.appendChild(n); });
    if (isDb) hydrateDbSelects();
    if (root.LucianTabs039 && typeof root.LucianTabs039.init === 'function') root.LucianTabs039.init(host);
    if (root.LucianTooltip076 && typeof root.LucianTooltip076.init === 'function') root.LucianTooltip076.init(host);
    if (root.LucianCopy008 && typeof root.LucianCopy008.bind === 'function') root.LucianCopy008.bind(host);
    if (typeof root.refreshIcons === 'function') root.refreshIcons();
    else if (root.lucide && typeof root.lucide.createIcons === 'function') root.lucide.createIcons();
  }

  function isAdminViewMounted(key) {
    if (hasOwn.call(VIEW_MAP, key)) return loaded.has(VIEW_MAP[key]) || Boolean(document.getElementById('page-' + key));
    if (hasOwn.call(DB_TAB_MAP, key)) return loaded.has(DB_TAB_MAP[key]) || Boolean(document.getElementById('db-pane-' + key));
    return key === 'dashboard' || key === 'database';
  }

  function loadFragment(relPath, hostId, isDb) {
    if (!relPath || relPath.indexOf('..') !== -1 || !/^[a-z0-9/_-]+\.html$/i.test(relPath)) return Promise.resolve(false);
    if (loaded.has(relPath)) return Promise.resolve(true);
    if (inflight.has(relPath)) return inflight.get(relPath);
    showSkeleton(hostId, true);
    var task = fetch('/admin/fragments/views/' + relPath, { credentials: 'same-origin' })
      .then(function (res) { if (!res.ok) throw new Error('HTTP ' + res.status); return res.text(); })
      .then(function (html) { showSkeleton(hostId, false); mountHtml(hostId, html, isDb); loaded.add(relPath); inflight.delete(relPath); return true; })
      .catch(function (err) { showSkeleton(hostId, false); inflight.delete(relPath); console.error('[AdminViewLoader] Failed:', relPath, err); return false; });
    inflight.set(relPath, task);
    return task;
  }

  function ensureAdminViewLoaded(viewKey) {
    if (!hasOwn.call(VIEW_MAP, viewKey)) return Promise.resolve(viewKey === 'dashboard' || viewKey === 'database');
    return isAdminViewMounted(viewKey) ? Promise.resolve(true) : loadFragment(VIEW_MAP[viewKey], 'pb-admin-view-fragments-root', false);
  }

  function ensureAdminDbTabLoaded(tab) {
    return hasOwn.call(DB_TAB_MAP, tab) ? (isAdminViewMounted(tab) ? Promise.resolve(true) : loadFragment(DB_TAB_MAP[tab], 'pb-admin-db-fragments-root', true)) : Promise.resolve(false);
  }

  function wrapAsync(fnName, getLoader) {
    var orig = root[fnName];
    if (typeof orig !== 'function' || orig.__pbAdminViewWrapped) return;
    var wrapped = function () { var args = arguments, self = this, p = getLoader(args); return p ? p.then(function () { return orig.apply(self, args); }) : orig.apply(self, args); };
    wrapped.__pbAdminViewWrapped = true;
    root[fnName] = wrapped;
  }

  function bindPrefetch(sel, getKey, loadFn) {
    if (typeof document.querySelectorAll !== 'function') return;
    Array.prototype.forEach.call(document.querySelectorAll(sel), function (el) {
      var key = getKey(el);
      if (!key || el.__pbPrefetchBound) return;
      el.__pbPrefetchBound = true;
      el.addEventListener('pointerenter', function () { loadFn(key); }, { passive: true, once: true });
    });
  }

  function installAdminViewHooks() {
    wrapAsync('showPage', function (a) {
      if (hasOwn.call(VIEW_MAP, a[0]) && !isAdminViewMounted(a[0])) return ensureAdminViewLoaded(a[0]);
      var tab = a[0] === 'database' ? 'cultivation' : (hasOwn.call(PAGE_TAB_ALIAS, a[0]) ? PAGE_TAB_ALIAS[a[0]] : null);
      return tab && !isAdminViewMounted(tab) ? ensureAdminDbTabLoaded(tab) : null;
    });
    wrapAsync('switchDatabaseTab', function (a) { return hasOwn.call(DB_TAB_MAP, a[0]) && !isAdminViewMounted(a[0]) ? ensureAdminDbTabLoaded(a[0]) : null; });
    wrapAsync('initDatabasePage', function () {
      var tab = (root.location && root.location.search ? new URLSearchParams(root.location.search).get('tab') : '') || 'cultivation';
      return hasOwn.call(DB_TAB_MAP, tab) && !isAdminViewMounted(tab) ? ensureAdminDbTabLoaded(tab) : null;
    });
    wrapAsync('viewTableRecords', function () { return !isAdminViewMounted('check') ? ensureAdminDbTabLoaded('check') : null; });
    bindPrefetch('.nav-item[onclick*="showPage"]', function (el) {
      var m = String(el.getAttribute('onclick') || '').match(/showPage\(\s*['"]([^'"]+)['"]/);
      return m ? m[1] : null;
    }, function (k) { if (hasOwn.call(VIEW_MAP, k)) ensureAdminViewLoaded(k); else if (k === 'database') ensureAdminDbTabLoaded('cultivation'); });
    bindPrefetch('.tabs .tab[id^="db-tab-"]', function (el) { return el.id.replace(/^db-tab-/, ''); }, function (t) { if (hasOwn.call(DB_TAB_MAP, t)) ensureAdminDbTabLoaded(t); });
  }

  root.ensureAdminViewLoaded = ensureAdminViewLoaded; root.ensureAdminDbTabLoaded = ensureAdminDbTabLoaded;
  root.isAdminViewMounted = isAdminViewMounted; root.installAdminViewHooks = installAdminViewHooks;
  root.PB_ADMIN_VIEW_MAP = VIEW_MAP; root.PB_ADMIN_DB_TAB_MAP = DB_TAB_MAP;
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', installAdminViewHooks);
    else installAdminViewHooks();
    if (typeof root.addEventListener === 'function') root.addEventListener('load', installAdminViewHooks);
  }
})(typeof window !== 'undefined' ? window : globalThis);
