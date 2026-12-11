/* Lucian UX/UI Prompt #074 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#074 */
(function (root) {
  var rm = function () { return root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches; };

  function enhanceBell() {
    var badge = document.getElementById('notif-badge') || document.getElementById('admin-notif-badge');
    if (!badge || badge.dataset.u074Init === '1') return;
    badge.dataset.u074Init = '1';
    badge.classList.add('u074-badge');
    var bellBtn = badge.closest('button');
    if (bellBtn) bellBtn.classList.add('u074-bell');
    var panel = document.getElementById('notif-dropdown') || document.getElementById('admin-notif-dropdown');
    if (panel) panel.classList.add('u074-pan-fx');

    var lastCount = parseInt(badge.textContent, 10) || 0;
    var obs = new MutationObserver(function () {
      var cur = parseInt(badge.textContent, 10) || 0;
      var visible = badge.style.display !== 'none' && cur > 0;
      badge.classList.toggle('zero', !visible);
      if (visible && cur > lastCount && !rm()) {
        if (bellBtn) { bellBtn.classList.remove('ring'); void bellBtn.offsetWidth; bellBtn.classList.add('ring'); }
        badge.classList.remove('pop'); void badge.offsetWidth; badge.classList.add('pop');
      }
      lastCount = visible ? cur : 0;
    });
    obs.observe(badge, { childList: true, characterData: true, attributes: true, attributeFilter: ['style'] });
    if (bellBtn) bellBtn.addEventListener('animationend', function () { bellBtn.classList.remove('ring'); });
  }

  function pulseMarkAllRead() {
    var list = document.getElementById('notif-list') || document.getElementById('admin-notif-list');
    if (!list) return;
    var items = Array.prototype.slice.call(list.children);
    items.forEach(function (el, idx) {
      el.classList.add('u074-row');
      setTimeout(function () { if (el.isConnected) el.classList.add('u074-read-pulse'); }, rm() ? 0 : Math.min(idx, 6) * 40);
    });
  }

  function wrapMarkAll() {
    ['markAllNotificationsRead', 'markAllAdminNotificationsRead'].forEach(function (fnName) {
      var orig = root[fnName];
      if (typeof orig !== 'function' || orig.__u074Wrapped) return;
      var wrapped = function () { pulseMarkAllRead(); return orig.apply(this, arguments); };
      wrapped.__u074Wrapped = true;
      root[fnName] = wrapped;
    });
  }

  function init() { enhanceBell(); wrapMarkAll(); }
  root.LucianBell074 = { init: init, pulseMarkAllRead: pulseMarkAllRead };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
  root.addEventListener('load', wrapMarkAll);
})(typeof window !== 'undefined' ? window : globalThis);
