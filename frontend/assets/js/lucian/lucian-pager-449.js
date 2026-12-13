/* Lucian UX/UI Prompt #449 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#449 */
(function (root) {
  var rm = function () { return root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches; };

  function computeWindow(cur, total) {
    var t = Math.max(1, Math.floor(Number(total) || 1));
    var c = Math.max(1, Math.min(t, Math.floor(Number(cur) || 1)));
    if (t <= 7) {
      var arr = [];
      for (var i = 1; i <= 7; i++) arr.push(i <= t ? i : null);
      return arr;
    }
    if (c <= 4) return [1, 2, 3, 4, 5, '', t];
    if (c >= t - 3) return [1, '', t - 4, t - 3, t - 2, t - 1, t];
    return [1, '', c - 1, c, c + 1, '', t];
  }

  function buildMarkup(state) {
    var wrap = document.createElement('div');
    wrap.className = 'ux u449';
    wrap.innerHTML = '<nav class="u449-nav" aria-label="Phân trang">' +
      '<button type="button" class="u449-ar u449-pv" aria-label="Trang trước"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3.5 5.5 8l4.5 4.5"/></svg></button>' +
      '<div class="u449-sl"><span class="u449-pill" aria-hidden="true"></span></div>' +
      '<button type="button" class="u449-ar u449-nx" aria-label="Trang sau"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5 10.5 8 6 12.5"/></svg></button>' +
      '</nav><p class="u449-live" role="status" aria-live="polite"></p>';
    var sl = wrap.querySelector('.u449-sl'), slots = [];
    for (var k = 0; k < 7; k++) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'u449-n';
      b.appendChild(document.createElement('span'));
      sl.appendChild(b); slots.push(b);
    }
    state.wrap = wrap; state.sl = sl; state.slots = slots;
    state.pill = wrap.querySelector('.u449-pill');
    state.pv = wrap.querySelector('.u449-pv');
    state.nx = wrap.querySelector('.u449-nx');
    state.live = wrap.querySelector('.u449-live');
    slots.forEach(function (b) {
      b.addEventListener('click', function () {
        var v = b.getAttribute('data-v');
        if (v && v !== 'null') go(state, Number(v));
      });
    });
    state.pv.addEventListener('click', function () { go(state, state.cur - 1); });
    state.nx.addEventListener('click', function () { go(state, state.cur + 1); });
    return wrap;
  }

  function sync(state, back) {
    var win = computeWindow(state.cur, state.total), animate = !rm();
    win.forEach(function (v, k) {
      var b = state.slots[k];
      if (v === null) { b.hidden = true; b.removeAttribute('aria-current'); b.setAttribute('data-v', 'null'); return; }
      b.hidden = false;
      var old = b.getAttribute('data-v'), isDots = v === '';
      b.classList.toggle('is-dots', isDots);
      if (isDots) { b.setAttribute('aria-hidden', 'true'); b.tabIndex = -1; b.removeAttribute('aria-label'); }
      else { b.removeAttribute('aria-hidden'); b.tabIndex = 0; b.setAttribute('aria-label', 'Trang ' + v); }
      if (v === state.cur) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
      if (old === String(v)) return;
      b.setAttribute('data-v', String(v));
      var txt = isDots ? '…' : String(v);
      if (old === null || old === 'null' || !animate) {
        var first = b.querySelector('span');
        if (first) { first.className = ''; first.textContent = txt; }
        return;
      }
      Array.prototype.forEach.call(b.querySelectorAll('.is-out'), function (s) { s.remove(); });
      var prevSpan = b.querySelector('span'), nextSpan = document.createElement('span');
      nextSpan.textContent = txt; nextSpan.className = 'is-in';
      b.classList.toggle('is-back', !!back);
      if (prevSpan) prevSpan.className = 'is-out';
      b.appendChild(nextSpan);
      setTimeout(function () { if (prevSpan && prevSpan.isConnected) prevSpan.remove(); }, 320);
    });
    var at = win.indexOf(state.cur);
    if (at < 0) at = 0;
    var activeBtn = state.slots[at];
    var x = activeBtn && activeBtn.offsetLeft ? activeBtn.offsetLeft : at * 34;
    var w = activeBtn && activeBtn.offsetWidth ? activeBtn.offsetWidth : 32;
    state.pill.style.setProperty('--x', x + 'px');
    state.pill.style.setProperty('--pill-w', w + 'px');
    state.pv.disabled = state.cur <= 1;
    state.nx.disabled = state.cur >= state.total;
  }

  function go(state, next) {
    var clamped = Math.max(1, Math.min(state.total, Math.floor(Number(next) || 1)));
    if (clamped === state.cur) return;
    var back = clamped < state.cur;
    state.cur = clamped;
    if (!rm()) { state.pill.classList.remove('is-sq'); void state.pill.offsetWidth; state.pill.classList.add('is-sq'); }
    sync(state, back);
    state.live.textContent = 'Trang ' + state.cur;
    if (typeof state.onChange === 'function') state.onChange(state.cur);
  }

  function render(container, opts) {
    if (!container) return;
    var cfg = opts || {};
    var total = Math.max(1, Math.floor(Number(cfg.totalPages) || 1));
    var cur = Math.max(1, Math.min(total, Math.floor(Number(cfg.page) || 1)));
    var state = container.__u449;
    if (!state || !state.wrap || !state.wrap.isConnected || !container.contains(state.wrap)) {
      state = { cur: cur, total: total, onChange: cfg.onChange || null };
      container.textContent = '';
      container.appendChild(buildMarkup(state));
      container.__u449 = state;
      sync(state, false);
    } else {
      var back = cur < state.cur;
      state.cur = cur; state.total = total; state.onChange = cfg.onChange || null;
      sync(state, back);
    }
    return state.wrap;
  }

  root.LucianPager449 = { computeWindow: computeWindow, render: render };
})(typeof window !== 'undefined' ? window : globalThis);
