(function (root) {
  var loaded = new Set();
  var inflight = new Map();
  var hasOwn = Object.prototype.hasOwnProperty;
  var FRAGMENT_MAP = {
    openPlantModal: 'plant-modal', openPlantModalForActiveDbFarm: 'plant-modal',
    openSchemaModal: 'schema-modal', openUserModal: 'user-modal',
    openUserTierModal: 'user-tier-modal', openUserTierModalFromGis: 'user-tier-modal',
    openViewSupplyModal: 'supply-modals', openSupplyModal: 'supply-modals',
    openQrModal: 'qr-modal', openNfcInventoryModal: 'nfc-inventory-modal',
    openAdminNfcImportModal: 'nfc-import-modal', openFieldTaggingModal: 'field-tagging-modal',
    openAiKnowledgeModal: 'ai-knowledge-modal', openAiQaModal: 'ai-qa-modal',
    openViewHistoryModal: 'utility-modals', openUserActivityModal: 'utility-modals',
    openDesignDrawingModal: 'utility-modals', openCsvImportModal: 'utility-modals',
    openCostEntryModal: 'utility-modals', openDeviceModal: 'utility-modals',
    openMultiPointGpsModal: 'utility-modals'
  };

  function injectFadeStyle() {
    if (typeof document === 'undefined' || document.getElementById('pb-admin-lazy-modal-style')) return;
    var st = document.createElement('style');
    st.id = 'pb-admin-lazy-modal-style';
    st.textContent = '@keyframes pbAdminModalIn{from{opacity:0;transform:translateY(8px) scale(.985)}to{opacity:1;transform:none}}' +
      '.pb-lazy-modal-mounted .modal,.pb-lazy-modal-mounted .modal-box,.pb-lazy-modal-mounted>div{animation:pbAdminModalIn .2s cubic-bezier(.22,1,.36,1)}' +
      '@media (prefers-reduced-motion:reduce){.pb-lazy-modal-mounted .modal,.pb-lazy-modal-mounted .modal-box,.pb-lazy-modal-mounted>div{animation:none!important}}';
    document.head.appendChild(st);
  }

  function fillModalSelect(id, emptyLabel, items, labelFn) {
    var sel = document.getElementById(id);
    if (!sel || !items.length || typeof sel.appendChild !== 'function') return;
    if (sel.options && sel.options.length > 1) return;
    sel.textContent = '';
    var d0 = document.createElement('option');
    d0.value = ''; d0.textContent = emptyLabel;
    sel.appendChild(d0);
    items.forEach(function (item) {
      var o = document.createElement('option');
      o.value = item.id != null ? String(item.id) : ''; o.textContent = labelFn(item);
      sel.appendChild(o);
    });
  }

  function hydrateModalSelects() {
    var farms = Array.isArray(root._allFarmsCache) ? root._allFarmsCache : [];
    var users = typeof dbUsersCache !== 'undefined' && Array.isArray(dbUsersCache) ? dbUsersCache.filter(function (u) { return u && u.role === 'user'; }) : [];
    fillModalSelect('nfc-inv-farm-select', '— Vui lòng chọn Trang trại —', farms, function (f) { return (f.name || '') + (f.owner_name ? ' (' + f.owner_name + ')' : ''); });
    fillModalSelect('f-supply-user', '— Mặc định (Admin) —', users, function (u) { return u.full_name || ''; });
  }

  function mountFragment(html) {
    injectFadeStyle();
    var host = document.getElementById('pb-admin-modal-fragments-root');
    if (!host) {
      host = document.createElement('div');
      host.id = 'pb-admin-modal-fragments-root';
      document.body.appendChild(host);
    }
    var tpl = document.createElement('template');
    tpl.innerHTML = html;
    Array.prototype.slice.call(tpl.content.children).forEach(function (node) {
      if (node.id && document.getElementById(node.id)) return;
      node.classList.add('pb-lazy-modal-mounted');
      host.appendChild(node);
    });
    hydrateModalSelects();
    if (root.LucianTabs039 && typeof root.LucianTabs039.init === 'function') root.LucianTabs039.init(host);
    if (root.LucianTooltip076 && typeof root.LucianTooltip076.init === 'function') root.LucianTooltip076.init(host);
    if (root.LucianCopy008 && typeof root.LucianCopy008.bind === 'function') root.LucianCopy008.bind(host);
    if (typeof root.refreshIcons === 'function') root.refreshIcons();
    else if (root.lucide && typeof root.lucide.createIcons === 'function') root.lucide.createIcons();
  }

  function ensureAdminModalLoaded(fragmentName) {
    var raw = String(fragmentName || '').replace(/\.html$/i, '');
    if (!raw || raw.indexOf('..') !== -1 || raw.indexOf('/') !== -1 || raw.indexOf('\\') !== -1) return Promise.resolve(false);
    var name = raw.replace(/[^a-z0-9_-]/gi, '');
    if (!name || name !== raw) return Promise.resolve(false);
    if (loaded.has(name)) return Promise.resolve(true);
    if (inflight.has(name)) return inflight.get(name);
    var task = fetch('/admin/fragments/' + name + '.html', { credentials: 'same-origin' })
      .then(function (res) { if (!res.ok) throw new Error('HTTP ' + res.status); return res.text(); })
      .then(function (html) { mountFragment(html); loaded.add(name); inflight.delete(name); return true; })
      .catch(function (err) { inflight.delete(name); console.error('[AdminModalLoader] Failed:', name, err); return false; });
    inflight.set(name, task);
    return task;
  }

  function wrapAdminModalOpener(fnName, fragmentName) {
    var current = root[fnName];
    if (typeof current !== 'function' || current.__pbAdminModalWrapped) return false;
    var wrapped = function () {
      var args = arguments, self = this;
      if (loaded.has(fragmentName)) return current.apply(self, args);
      return ensureAdminModalLoaded(fragmentName).then(function () { return current.apply(self, args); });
    };
    wrapped.__pbAdminModalWrapped = true;
    root[fnName] = wrapped;
    return true;
  }

  function installAdminModalHooks() {
    Object.keys(FRAGMENT_MAP).forEach(function (fnName) {
      if (hasOwn.call(FRAGMENT_MAP, fnName)) wrapAdminModalOpener(fnName, FRAGMENT_MAP[fnName]);
    });
  }

  root.ensureAdminModalLoaded = ensureAdminModalLoaded;
  root.wrapAdminModalOpener = wrapAdminModalOpener;
  root.installAdminModalHooks = installAdminModalHooks;
  root.PB_ADMIN_MODAL_MAP = FRAGMENT_MAP;

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', installAdminModalHooks);
    else installAdminModalHooks();
    if (typeof root.addEventListener === 'function') root.addEventListener('load', installAdminModalHooks);
  }
})(typeof window !== 'undefined' ? window : globalThis);
