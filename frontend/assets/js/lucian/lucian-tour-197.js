/* Lucian UX/UI Prompt #197 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#197 */
(function (root) {
  var layer = null, ov = null, svg = null, ring = null, tip = null, ct = null, nx = null, pv = null, dots = null, xBtn = null;
  var activeSteps = [], activeOpts = {}, cur = -1, hole = null, anim = 0, prevFocus = null, PAD = 6;
  var rm = function () { return root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches; };
  function isVisible(el) {
    if (!el || !el.isConnected) return false;
    var r = el.getBoundingClientRect();
    if (r.width <= 0 && r.height <= 0) return false;
    var cs = root.getComputedStyle(el);
    return cs.display !== 'none' && cs.visibility !== 'hidden' && cs.opacity !== '0';
  }
  function ensureLayer() {
    if (layer && layer.isConnected) return;
    layer = document.createElement('div');
    layer.className = 'ux u197-layer';
    layer.innerHTML = '<svg class="u197-ov" aria-hidden="true"><path fill-rule="evenodd"/></svg><i class="u197-ring" aria-hidden="true"></i><div class="u197-tip" role="dialog" aria-modal="true" aria-label="Hướng dẫn từng bước"><button class="u197-x" type="button"></button><div class="ct"><div class="u197-head"><small></small><span class="u197-badge"></span></div><b></b><p></p></div><div class="u197-tf"><span class="u197-dots" aria-hidden="true"></span><button class="u197-pv" type="button"></button><button class="u197-nx" type="button"></button></div></div>';
    document.body.appendChild(layer);
    svg = layer.querySelector('.u197-ov'); ov = svg.querySelector('path'); ring = layer.querySelector('.u197-ring');
    tip = layer.querySelector('.u197-tip'); ct = tip.querySelector('.ct'); xBtn = tip.querySelector('.u197-x');
    pv = tip.querySelector('.u197-pv'); nx = tip.querySelector('.u197-nx'); dots = tip.querySelector('.u197-dots');
    xBtn.textContent = 'Bỏ qua'; pv.textContent = 'Quay lại';
    nx.addEventListener('click', next); pv.addEventListener('click', prev); xBtn.addEventListener('click', function () { close(false); });
  }
  function rect(el) {
    var r = el.getBoundingClientRect();
    return { x: r.left - PAD, y: r.top - PAD, w: r.width + PAD * 2, h: r.height + PAD * 2 };
  }
  function shape(h, W, H) {
    var r = Math.min(14, h.h / 2, h.w / 2), x = h.x, y = h.y, w = h.w, hh = h.h;
    return 'M0 0H' + W + 'V' + H + 'H0Z M' + (x + r) + ' ' + y + 'H' + (x + w - r) + 'Q' + (x + w) + ' ' + y + ' ' + (x + w) + ' ' + (y + r) + 'V' + (y + hh - r) + 'Q' + (x + w) + ' ' + (y + hh) + ' ' + (x + w - r) + ' ' + (y + hh) + 'H' + (x + r) + 'Q' + x + ' ' + (y + hh) + ' ' + x + ' ' + (y + hh - r) + 'V' + (y + r) + 'Q' + x + ' ' + y + ' ' + (x + r) + ' ' + y + 'Z';
  }
  function paint(h) {
    var W = root.innerWidth || 1024, H = root.innerHeight || 768;
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    ov.setAttribute('d', shape(h, W, H));
    ring.style.transform = 'translate3d(' + h.x.toFixed(1) + 'px,' + h.y.toFixed(1) + 'px,0)';
    ring.style.width = h.w.toFixed(1) + 'px'; ring.style.height = h.h.toFixed(1) + 'px';
    ring.style.borderRadius = Math.min(14, h.h / 2, h.w / 2).toFixed(1) + 'px';
  }
  function moveHole(to) {
    cancelAnimationFrame(anim);
    var from = hole || { x: to.x + to.w / 2, y: to.y + to.h / 2, w: 0, h: 0 }, t0 = performance.now();
    (function f(now) {
      var k = rm() ? 1 : Math.max(0, Math.min(1, (now - t0) / 480)), c = 1.4, e = 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2);
      hole = { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, w: Math.max(0, from.w + (to.w - from.w) * e), h: Math.max(0, from.h + (to.h - from.h) * e) };
      paint(hole);
      if (k < 1) anim = requestAnimationFrame(f);
    })(t0);
  }
  function placeTip(t) {
    var W = root.innerWidth || 1024, H = root.innerHeight || 768;
    var tw = Math.min(300, W - 24), th = tip.offsetHeight || 140, gap = 12, side = 'dn', left = 12, top = 12;
    if (t.y + t.h + gap + th <= H - 10) side = 'dn';
    else if (t.y - gap - th >= 10) side = 'up';
    else if (t.x + t.w + gap + tw <= W - 10) side = 'rt';
    else if (t.x - gap - tw >= 10) side = 'lt';
    tip.classList.remove('dn', 'up', 'rt', 'lt'); tip.classList.add(side);
    if (side === 'rt' || side === 'lt') {
      left = side === 'rt' ? t.x + t.w + gap : t.x - gap - tw;
      top = Math.max(10, Math.min(H - th - 10, t.y + t.h / 2 - th / 2));
      tip.style.setProperty('--ay', Math.max(18, Math.min(th - 18, t.y + t.h / 2 - top)) + 'px');
    } else {
      left = Math.max(12, Math.min(W - tw - 12, t.x + t.w / 2 - tw / 2));
      top = side === 'dn' ? Math.min(H - th - 10, t.y + t.h + gap) : Math.max(10, t.y - gap - th);
      tip.style.setProperty('--ax', Math.max(18, Math.min(tw - 18, t.x + t.w / 2 - left)) + 'px');
    }
    tip.style.setProperty('--tx', Math.round(left) + 'px');
    tip.style.setProperty('--ty', Math.round(top) + 'px');
  }
  function go(i) {
    if (i < 0 || i >= activeSteps.length) return;
    cur = i;
    var s = activeSteps[i];
    if (!isVisible(s.el)) { if (i + 1 < activeSteps.length) { go(i + 1); return; } close(false); return; }
    var r = s.el.getBoundingClientRect();
    if (r.top < 20 || r.bottom > (root.innerHeight || 768) - 20) s.el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'auto' });
    var t = rect(s.el);
    ct.querySelector('small').textContent = (i + 1) + ' / ' + activeSteps.length;
    ct.querySelector('.u197-badge').textContent = s.badge || '';
    ct.querySelector('b').textContent = s.title || '';
    ct.querySelector('p').textContent = s.description || '';
    ct.style.animation = 'none'; void ct.offsetWidth; ct.style.animation = '';
    nx.textContent = i === activeSteps.length - 1 ? 'Hoàn tất' : 'Tiếp theo';
    pv.hidden = i === 0;
    Array.prototype.forEach.call(dots.children, function (d, k) { d.classList.toggle('on', k === i); });
    moveHole(t); placeTip(t); nx.focus({ preventScroll: true });
  }
  function onKey(e) {
    if (cur < 0) return;
    if (e.key === 'Escape') { e.preventDefault(); close(false); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); next(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); prev(); }
  }
  function onResize() {
    if (cur < 0 || !activeSteps[cur] || !isVisible(activeSteps[cur].el)) return;
    var t = rect(activeSteps[cur].el);
    hole = t; paint(t); placeTip(t);
  }
  function start(steps, opts) {
    close(true);
    activeOpts = opts || {}; activeSteps = [];
    (Array.isArray(steps) ? steps : []).forEach(function (st) {
      if (!st || !st.selector) return;
      var el = document.querySelector(st.selector);
      if (isVisible(el)) activeSteps.push({ el: el, selector: st.selector, title: st.title, description: st.description, badge: st.badge });
    });
    if (!activeSteps.length) { if (typeof activeOpts.onEmpty === 'function') activeOpts.onEmpty(); return; }
    ensureLayer();
    dots.textContent = '';
    activeSteps.forEach(function () { dots.appendChild(document.createElement('i')); });
    prevFocus = document.activeElement; hole = null;
    layer.classList.add('is-tour');
    root.addEventListener('keydown', onKey);
    root.addEventListener('resize', onResize);
    go(0);
  }
  function next() {
    if (cur < activeSteps.length - 1) go(cur + 1);
    else { var cb = activeOpts.onComplete; close(false); if (typeof cb === 'function') cb(); }
  }
  function prev() { if (cur > 0) go(cur - 1); }
  function close(silent) {
    cancelAnimationFrame(anim);
    root.removeEventListener('keydown', onKey);
    root.removeEventListener('resize', onResize);
    if (layer) layer.classList.remove('is-tour');
    var wasOpen = cur >= 0; cur = -1; hole = null;
    if (!silent && wasOpen) {
      if (prevFocus && prevFocus.isConnected && typeof prevFocus.focus === 'function') prevFocus.focus({ preventScroll: true });
      if (typeof activeOpts.onClose === 'function') activeOpts.onClose();
    }
    prevFocus = null;
  }
  root.LucianTour197 = { start: start, next: next, prev: prev, close: function () { close(false); } };
})(typeof window !== 'undefined' ? window : globalThis);