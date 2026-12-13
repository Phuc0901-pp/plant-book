/* Lucian UX/UI Prompt #076 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#076 */
(function (root) {
  var tip = null, lab = null, kbd = null, arr = null;
  var showT = 0, hideT = 0, coolT = 0, warm = false, cur = null;
  var uid = 'u076-tip-' + Math.random().toString(36).slice(2, 7);
  var SEL = '[data-ux-tooltip], .btn-icon[aria-label], .gis-tool-btn[aria-label], .gis-tool-btn[title], [data-t]';
  var rm = function () { return root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches; };

  function ensureTip() {
    if (tip && tip.isConnected) return tip;
    tip = document.createElement('div');
    tip.className = 'ux u076-tip';
    tip.id = uid;
    tip.setAttribute('role', 'tooltip');
    tip.innerHTML = '<div class="u076-box"><span></span><kbd></kbd></div><i class="u076-arr" aria-hidden="true"></i>';
    document.body.appendChild(tip);
    lab = tip.querySelector('span');
    kbd = tip.querySelector('kbd');
    arr = tip.querySelector('.u076-arr');
    return tip;
  }

  function readData(el) {
    if (el.hasAttribute('title')) {
      var rawTitle = el.getAttribute('title');
      if (rawTitle && !el.hasAttribute('data-ux-tooltip')) el.setAttribute('data-ux-tooltip', rawTitle);
      el.removeAttribute('title');
    }
    return {
      text: el.getAttribute('data-ux-tooltip') || el.getAttribute('data-t') || el.getAttribute('aria-label') || '',
      shortcut: el.getAttribute('data-ux-shortcut') || el.getAttribute('data-k') || ''
    };
  }

  function place(b, glide) {
    ensureTip();
    var info = readData(b);
    if (!info.text) return false;
    lab.textContent = info.text;
    kbd.textContent = info.shortcut;
    var r = b.getBoundingClientRect();
    var w = tip.offsetWidth || 120;
    var h = tip.offsetHeight || 34;
    var pref = b.getAttribute('data-ux-placement');
    var below = pref === 'below' || (pref !== 'above' && r.top < h + 16);
    if (below && r.bottom + h + 12 > root.innerHeight && r.top >= h + 16) below = false;
    tip.classList.toggle('below', below);
    tip.classList.toggle('above', !below);
    var cx = r.left + r.width / 2;
    var x = Math.max(8, Math.min(root.innerWidth - w - 8, cx - w / 2));
    var y = below ? r.bottom + 8 : r.top - h - 8;
    tip.classList.toggle('glide', !!glide && !rm());
    tip.style.setProperty('--x', Math.round(x) + 'px');
    tip.style.setProperty('--y', Math.round(y) + 'px');
    arr.style.setProperty('--ax', Math.max(12, Math.min(w - 12, Math.round(cx - x))) + 'px');
    return true;
  }

  function show(b) {
    if (!b || !b.isConnected) return;
    clearTimeout(hideT); clearTimeout(coolT); clearTimeout(showT);
    var go = function () {
      if (!b.isConnected) return;
      ensureTip();
      var was = tip.classList.contains('on');
      if (!place(b, was)) return;
      tip.classList.add('on');
      warm = true;
      if (cur && cur !== b) cur.removeAttribute('aria-describedby');
      cur = b;
      b.setAttribute('aria-describedby', uid);
    };
    if (warm || rm()) go();
    else showT = setTimeout(go, 420);
  }

  function hide(now) {
    clearTimeout(showT);
    var go = function () {
      if (tip) tip.classList.remove('on');
      if (cur) { cur.removeAttribute('aria-describedby'); cur = null; }
      coolT = setTimeout(function () { warm = false; }, 300);
    };
    if (now || rm()) { clearTimeout(hideT); go(); }
    else hideT = setTimeout(go, 80);
  }

  function init(scope) {
    var host = scope && scope.addEventListener ? scope : document;
    if (host === document ? root.__u076DocBound : (host.dataset && host.dataset.u076Bound === '1')) return;
    if (host === document) root.__u076DocBound = true;
    else if (host.dataset) host.dataset.u076Bound = '1';

    host.addEventListener('pointerover', function (e) {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      var t = e.target && e.target.closest ? e.target.closest(SEL) : null;
      if (t && t !== cur) show(t);
    });
    host.addEventListener('pointerout', function (e) {
      if (!cur) return;
      if (!e.relatedTarget || !cur.contains(e.relatedTarget)) hide(false);
    });
    host.addEventListener('focusin', function (e) {
      var t = e.target && e.target.closest ? e.target.closest(SEL) : null;
      if (t && (!t.matches || t.matches(':focus-visible'))) { warm = true; show(t); }
    });
    host.addEventListener('focusout', function (e) {
      if (cur && (!e.relatedTarget || !cur.contains(e.relatedTarget))) hide(true);
    });
    host.addEventListener('click', function () { if (cur) hide(true); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && cur) { e.preventDefault(); hide(true); }
    });
  }

  root.LucianTooltip076 = { init: init, hide: function () { hide(true); } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { init(document); });
  else init(document);
})(typeof window !== 'undefined' ? window : globalThis);
