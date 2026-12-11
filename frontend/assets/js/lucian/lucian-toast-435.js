/* Lucian UX/UI Prompt #435 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#435 */
(function (root) {
  var MAX = 3, H = 56, GAP = 8, LIFE = 3800;
  var toasts = [], open = false, paused = false, rg = null, leaveT = 0;
  var rm = function () { return root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches; };
  var ICONS = {
    success: '<path d="m6 12.5 4 4 8-9"/>',
    error: '<path d="M12 8v5"/><path d="M12 16h.01"/>',
    warning: '<path d="M12 9v4"/><path d="M12 17h.01"/>',
    info: '<path d="M12 16v-4"/><path d="M12 8h.01"/>'
  };

  function ensureRegion() {
    if (rg && rg.isConnected) return rg;
    rg = document.getElementById('u435-toast-region');
    if (!rg) {
      rg = document.createElement('section');
      rg.id = 'u435-toast-region';
      rg.className = 'u435-rg';
      rg.setAttribute('aria-label', 'Thông báo hệ thống');
      document.body.appendChild(rg);
      rg.addEventListener('pointerenter', function () { clearTimeout(leaveT); setOpen(true); });
      rg.addEventListener('pointerleave', function () { clearTimeout(leaveT); leaveT = setTimeout(function () { setOpen(false); }, 120); });
    }
    return rg;
  }

  function layout() {
    if (!rg) return;
    var live = toasts.filter(function (t) { return !t.gone; }), n = live.length;
    live.forEach(function (t, k) {
      var i = n - 1 - k, y = open ? -i * (H + GAP) : -i * 10, s = open ? 1 : 1 - i * 0.05;
      t.el.style.setProperty('--y', y + 'px');
      t.el.style.setProperty('--s', s.toFixed(3));
      t.el.style.setProperty('--o', i < MAX ? '1' : '0');
      t.el.style.zIndex = String(20 - i);
      t.el.classList.toggle('is-back', !open && i > 0);
    });
    rg.style.height = (open && n > 1 ? n * H + (n - 1) * GAP : H + 18) + 'px';
  }

  function startTimer(t) {
    clearTimeout(t.tm);
    t.t0 = Date.now();
    if (!paused) t.tm = setTimeout(function () { dismiss(t); }, t.left);
  }

  function setOpen(v) {
    if (open === v) return;
    open = v; paused = v;
    if (rg) rg.classList.toggle('is-paused', v);
    toasts.forEach(function (t) {
      if (t.gone) return;
      if (v) { clearTimeout(t.tm); t.left = Math.max(400, t.left - (Date.now() - t.t0)); }
      else startTimer(t);
    });
    layout();
  }

  function dismiss(t, dir) {
    if (t.gone) return;
    t.gone = true; clearTimeout(t.tm);
    var el = t.el, done = function () { el.remove(); var idx = toasts.indexOf(t); if (idx >= 0) toasts.splice(idx, 1); };
    el.style.pointerEvents = 'none';
    layout();
    if (rm() || !el.animate) { done(); return; }
    var y = el.style.getPropertyValue('--y') || '0px', s = el.style.getPropertyValue('--s') || '1';
    var toX = dir ? dir * 320 : 0, toY = dir ? y : 'calc(' + y + ' + 12px)';
    el.animate([{ transform: 'translate3d(' + (t.dx || 0) + 'px,' + y + ',0) scale(' + s + ')', opacity: 1 },
      { transform: 'translate3d(' + toX + 'px,' + toY + ',0) scale(' + (s * 0.94) + ')', opacity: 0 }],
      { duration: 220, easing: 'cubic-bezier(.4,0,.6,1)', fill: 'forwards' }).onfinish = done;
  }

  function bindSwipe(t) {
    var el = t.el, on = false, x0 = 0;
    el.addEventListener('pointerdown', function (e) {
      if (e.button !== 0 || e.target.closest('button') || t.gone) return;
      on = true; x0 = e.clientX; t.dx = 0; el.classList.add('is-drag');
    });
    el.addEventListener('pointermove', function (e) {
      if (!on) return;
      t.dx = e.clientX - x0;
      el.style.setProperty('--x', t.dx.toFixed(1) + 'px');
      el.style.opacity = String(Math.max(0.35, 1 - Math.abs(t.dx) / 280));
    });
    var end = function () {
      if (!on) return; on = false; el.style.opacity = '';
      if (Math.abs(t.dx) > 80) { dismiss(t, t.dx > 0 ? 1 : -1); return; }
      el.classList.remove('is-drag'); el.style.setProperty('--x', '0px'); t.dx = 0;
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  }

  function lucianToast(msg, type) {
    var kind = ['success', 'error', 'warning', 'info'].indexOf(type) >= 0 ? type : 'success';
    var host = ensureRegion();
    var el = document.createElement('div');
    el.className = 'u435-t is-' + kind + (rm() ? '' : ' is-in');
    el.setAttribute('role', 'status');
    el.innerHTML = '<span class="u435-ic" aria-hidden="true"><svg viewBox="0 0 24 24">' + ICONS[kind] + '</svg></span>' +
      '<span class="u435-tx"></span><button type="button" class="u435-x" aria-label="Đóng thông báo">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>' +
      '<span class="u435-pb" aria-hidden="true"><i style="animation-duration:' + LIFE + 'ms"></i></span>';
    el.querySelector('.u435-tx').textContent = msg == null ? '' : String(msg);
    var t = { el: el, left: LIFE };
    el.querySelector('.u435-x').addEventListener('click', function () { dismiss(t); });
    bindSwipe(t);
    toasts.push(t);
    if (!rm()) {
      el.style.setProperty('--y', '64px'); el.style.setProperty('--s', '.92'); el.style.setProperty('--o', '0');
      el.style.transition = 'none'; host.appendChild(el); void el.offsetWidth; el.style.transition = '';
    } else host.appendChild(el);
    startTimer(t);
    var live = toasts.filter(function (x) { return !x.gone; });
    if (live.length > MAX) dismiss(live[0]);
    layout();
  }

  root.__lucianToast = lucianToast;
  root.toast = lucianToast;
  root.showToast = lucianToast;
  root.addEventListener('load', function () { root.toast = lucianToast; root.showToast = lucianToast; });
})(typeof window !== 'undefined' ? window : globalThis);
