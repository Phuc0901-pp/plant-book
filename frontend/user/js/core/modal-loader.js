(function (root) {
  var loaded = new Set();
  var inflight = new Map();
  var FRAGMENT_MAP = {
    openUserCreatePlantModal: 'plant-create-modal',
    openPlantProfileModal: 'plant-profile-modal',
    openErpUploadGrowthPhotoModal: 'plant-profile-modal',
    triggerErpGrowthPhotoUpload: 'plant-profile-modal',
    openAddThresholdRuleModal: 'notification-rule-modal',
    editThresholdRule: 'notification-rule-modal',
    openFarmerTeamMemberModal: 'notification-rule-modal',
    openFieldTaggingModal: 'field-tagging-modal',
    openSelfInitFarmModal: 'farm-modals',
    openEditFarmModal: 'farm-modals',
    openReorderGpsModal: 'reorder-gps-modal',
    openFeatureDetailModal: 'pro-modal',
    openProUpgradeModal: 'pro-modal',
    openCareModal: 'care-modal',
    openSupplyModal: 'supply-modals',
    openRestockModal: 'supply-modals',
    openStockInModal: 'supply-modals',
    openAddSupplyModal: 'supply-modals',
    openRecordUsageModal: 'supply-modals',
    openStockLedgerModal: 'supply-modals',
    openNfcModal: 'nfc-modal',
    openFarmerNfcListModal: 'nfc-inventory-modal',
    openNfcInventoryModal: 'nfc-inventory-modal'
  };

  function injectFadeStyle() {
    if (typeof document === 'undefined' || document.getElementById('pb-lazy-modal-style')) return;
    var st = document.createElement('style');
    st.id = 'pb-lazy-modal-style';
    st.textContent = '@keyframes pbLazyModalIn{from{opacity:0;transform:translateY(8px) scale(.985)}to{opacity:1;transform:none}}' +
      '.pb-lazy-modal-mounted .modal,.pb-lazy-modal-mounted>div[role="dialog"],.pb-lazy-modal-mounted>div{animation:pbLazyModalIn .2s cubic-bezier(.22,1,.36,1)}' +
      '@media (prefers-reduced-motion:reduce){.pb-lazy-modal-mounted .modal,.pb-lazy-modal-mounted>div{animation:none!important}}';
    document.head.appendChild(st);
  }

  function mountFragment(html) {
    injectFadeStyle();
    var host = document.getElementById('pb-modal-fragments-root');
    if (!host) {
      host = document.createElement('div');
      host.id = 'pb-modal-fragments-root';
      document.body.appendChild(host);
    }
    var tpl = document.createElement('template');
    tpl.innerHTML = html;
    Array.prototype.slice.call(tpl.content.children).forEach(function (node) {
      if (node.id && document.getElementById(node.id)) return;
      node.classList.add('pb-lazy-modal-mounted');
      host.appendChild(node);
    });
    if (root.LucianTabs039 && typeof root.LucianTabs039.init === 'function') root.LucianTabs039.init(host);
    if (typeof root.refreshIcons === 'function') root.refreshIcons();
    else if (root.lucide && typeof root.lucide.createIcons === 'function') root.lucide.createIcons();
  }

  function ensureModalLoaded(fragmentName) {
    var name = String(fragmentName || '').replace(/\.html$/i, '').replace(/[^a-z0-9_-]/gi, '');
    if (!name) return Promise.resolve(false);
    if (loaded.has(name)) return Promise.resolve(true);
    if (inflight.has(name)) return inflight.get(name);
    var task = fetch('/user/fragments/' + name + '.html', { credentials: 'same-origin' })
      .then(function (res) { if (!res.ok) throw new Error('HTTP ' + res.status); return res.text(); })
      .then(function (html) { mountFragment(html); loaded.add(name); inflight.delete(name); return true; })
      .catch(function (err) { inflight.delete(name); console.error('[ModalLoader] Failed to load fragment:', name, err); return false; });
    inflight.set(name, task);
    return task;
  }

  function wrapModalOpener(fnName, fragmentName) {
    var current = root[fnName];
    if (typeof current !== 'function' || current.__pbLazyWrapped) return false;
    var wrapped = async function () {
      var args = arguments;
      await ensureModalLoaded(fragmentName);
      return current.apply(this, args);
    };
    wrapped.__pbLazyWrapped = true;
    root[fnName] = wrapped;
    return true;
  }

  function installLazyModalHooks() {
    Object.keys(FRAGMENT_MAP).forEach(function (fnName) { wrapModalOpener(fnName, FRAGMENT_MAP[fnName]); });
  }

  root.ensureModalLoaded = ensureModalLoaded;
  root.wrapModalOpener = wrapModalOpener;
  root.installLazyModalHooks = installLazyModalHooks;
  root.PB_LAZY_MODAL_MAP = FRAGMENT_MAP;

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', installLazyModalHooks);
    else installLazyModalHooks();
    if (typeof root.addEventListener === 'function') root.addEventListener('load', installLazyModalHooks);
  }
})(typeof window !== 'undefined' ? window : globalThis);
