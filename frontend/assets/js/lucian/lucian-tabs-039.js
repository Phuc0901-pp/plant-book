/* Lucian UX/UI Prompt #039 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#039 */
(function (root) {
  var rm = function () { return root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches; };

  function syncBar(bar, animate) {
    if (!bar) return;
    var pill = bar.querySelector('.u039-pill');
    var active = bar.querySelector('button.active') || bar.querySelector('button[aria-selected="true"]') || bar.querySelector('button');
    if (!pill || !active) return;
    if (!animate || rm()) pill.style.transition = 'none';
    pill.style.setProperty('--x', active.offsetLeft + 'px');
    pill.style.setProperty('--w', active.offsetWidth + 'px');
    if (!animate || rm()) { void pill.offsetWidth; pill.style.transition = ''; }
  }

  function initTabs(scope) {
    var rootEl = scope && scope.querySelectorAll ? scope : document;
    var bars = rootEl.querySelectorAll('.erp-subtabs-nav, .user-subtabs-nav, .farm-subtabs-nav');
    Array.prototype.forEach.call(bars, function (bar) {
      if (bar.dataset.u039Init === '1') { syncBar(bar, false); return; }
      bar.dataset.u039Init = '1';
      bar.classList.add('u039-tabs');
      var pill = document.createElement('span');
      pill.className = 'u039-pill';
      pill.setAttribute('aria-hidden', 'true');
      bar.appendChild(pill);
      var btns = Array.prototype.slice.call(bar.querySelectorAll('button'));
      btns.forEach(function (btn, i) {
        btn.addEventListener('click', function () { requestAnimationFrame(function () { syncBar(bar, true); }); });
        btn.addEventListener('keydown', function (e) {
          var d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
          if (!d) return;
          e.preventDefault();
          var target = btns[(i + d + btns.length) % btns.length];
          if (target) { target.focus(); target.click(); }
        });
      });
      if (typeof ResizeObserver === 'function') {
        new ResizeObserver(function () { syncBar(bar, false); }).observe(bar);
      }
      requestAnimationFrame(function () { syncBar(bar, false); });
    });
  }

  function wrapTabSwitchers() {
    ['switchErpProfileTab', 'switchSettingsSubtab', 'switchFarmSubtab'].forEach(function (fnName) {
      var orig = root[fnName];
      if (typeof orig === 'function' && !orig.__u039Wrapped) {
        var wrapped = function () {
          var r = orig.apply(this, arguments);
          requestAnimationFrame(function () { initTabs(document); root.LucianTabs039.syncAll(); });
          return r;
        };
        wrapped.__u039Wrapped = true;
        root[fnName] = wrapped;
      }
    });
  }

  root.LucianTabs039 = {
    init: function (scope) { initTabs(scope); wrapTabSwitchers(); },
    syncAll: function () {
      Array.prototype.forEach.call(document.querySelectorAll('.u039-tabs'), function (b) { syncBar(b, true); });
    }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { root.LucianTabs039.init(document); });
  else root.LucianTabs039.init(document);
})(typeof window !== 'undefined' ? window : globalThis);
