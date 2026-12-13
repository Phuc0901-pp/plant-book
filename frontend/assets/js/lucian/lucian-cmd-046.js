/* Lucian UX/UI Prompt #046 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#046 */
(function (root) {
  var backdrop = null, palRoot = null, input = null, list = null, hl = null, keyEl = null, done = null, body = null;
  var items = [], opts = [], act = 0, closed = true, doneT = 0, initialized = false;
  var uid = 'u046-' + Math.random().toString(36).slice(2, 7);
  var mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform || '');
  var rm = function () { return root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches; };
  var ICONS = {
    doc: '<path d="M7 3.5h7l4 4V20a.5.5 0 0 1-.5.5h-10A.5.5 0 0 1 7 20z"/><path d="M14 3.5v4h4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    nav: '<circle cx="12" cy="12" r="8.5"/><path d="m14.8 9.2-1.8 4.6-4.6 1.8 1.8-4.6z"/>',
    user: '<circle cx="10" cy="8.5" r="3.5"/><path d="M3.5 19.5c.8-3.4 3.4-5 6.5-5 1.6 0 3 .4 4.2 1.3"/>',
    out: '<path d="M12 15V4M8 8l4-4 4 4M5 14v5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-5"/>'
  };
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function hit(name, q) {
    var s = String(name || '');
    if (!q) return esc(s);
    var i = s.toLowerCase().indexOf(q);
    return i < 0 ? esc(s) : esc(s.slice(0, i)) + '<mark>' + esc(s.slice(i, i + q.length)) + '</mark>' + esc(s.slice(i + q.length));
  }
  function mark(i, instant) {
    if (!opts.length) { if (input) input.removeAttribute('aria-activedescendant'); return; }
    act = (i + opts.length) % opts.length;
    opts.forEach(function (o, k) { o.setAttribute('aria-selected', String(k === act)); });
    input.setAttribute('aria-activedescendant', opts[act].id);
    if (instant || rm()) hl.style.transition = 'none';
    var o = opts[act], top = o.offsetTop + 6;
    hl.style.setProperty('--y', top + 'px');
    if (instant || rm()) { void hl.offsetWidth; hl.style.transition = ''; }
    if (top + o.offsetHeight > body.scrollTop + body.clientHeight) body.scrollTo({ top: top + o.offsetHeight - body.clientHeight + 6, behavior: instant || rm() ? 'auto' : 'smooth' });
    else if (top < body.scrollTop + 30) body.scrollTo({ top: act === 0 ? 0 : top - 30, behavior: instant || rm() ? 'auto' : 'smooth' });
  }
  function render() {
    if (!list) return;
    var q = input.value.trim().toLowerCase(), html = '', g = '', n = 0;
    var found = items.filter(function (d) { return !q || d.n.toLowerCase().indexOf(q) >= 0 || d.g.toLowerCase().indexOf(q) >= 0 || (d.keywords && d.keywords.toLowerCase().indexOf(q) >= 0); });
    found.forEach(function (d) {
      if (d.g !== g) { g = d.g; html += '<li class="u046-g" role="presentation">' + esc(g) + '</li>'; }
      html += '<li class="u046-op" role="option" id="' + uid + '-' + n + '" data-cmd-id="' + esc(d.id) + '" style="--i:' + n + '" aria-selected="false"><span class="u046-ic' + (d.c ? '' : ' plain') + '"' + (d.c ? ' style="--c:' + esc(d.c) + '"' : '') + ' aria-hidden="true"><svg viewBox="0 0 24 24">' + (ICONS[d.ic] || ICONS.nav) + '</svg></span><span>' + hit(d.n, q) + '</span>' + (d.k ? '<kbd class="u046-kbd">' + esc(d.k) + '</kbd>' : '') + '</li>';
      n++;
    });
    if (!n) html = '<li class="u046-empty" role="presentation"><b>Không có kết quả cho ‘' + esc(input.value.trim()) + '’</b>Thử từ khóa khác</li>';
    list.innerHTML = html;
    opts = Array.prototype.slice.call(list.querySelectorAll('.u046-op'));
    opts.forEach(function (o, i) {
      o.addEventListener('pointermove', function () { if (act !== i) mark(i); });
      o.addEventListener('click', function () { mark(i); runSelected(); });
    });
    hl.style.opacity = n ? '1' : '0';
    mark(0, true);
  }
  function runSelected() {
    if (!opts[act]) return;
    var id = opts[act].getAttribute('data-cmd-id'), item = items.find(function (d) { return d.id === id; });
    if (!item) return;
    if (!rm() && opts[act].animate) opts[act].animate([{ transform: 'scale(.97)' }, { transform: 'none' }], { duration: 220, easing: 'ease-out' });
    done.textContent = 'Đã chọn ‘' + item.n + '’'; done.classList.add('show');
    if (typeof item.action === 'function') { try { item.action(item); } catch (_) {} }
    clearTimeout(doneT); doneT = setTimeout(close, rm() ? 0 : 280);
  }
  function ensureDom() {
    if (backdrop && backdrop.isConnected) return;
    backdrop = document.createElement('div'); backdrop.className = 'u046-backdrop'; backdrop.hidden = true;
    backdrop.innerHTML = '<div class="ux u046 is-closed" role="dialog" aria-modal="true" aria-label="Bảng lệnh nhanh"><div class="u046-pal"><label class="u046-field"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg><input class="u046-in" type="text" role="combobox" aria-expanded="false" aria-autocomplete="list" autocomplete="off" spellcheck="false" placeholder="Tìm nhanh trang hoặc thao tác..." aria-label="Tìm nhanh lệnh"><kbd class="u046-kbd u046-key">' + (mac ? '⌘K' : 'Ctrl K') + '</kbd></label><div class="u046-body"><span class="u046-hl" aria-hidden="true"></span><ul class="u046-list" role="listbox" aria-label="Danh sách lệnh"></ul></div><div class="u046-foot" aria-hidden="true"><span><kbd class="u046-kbd">↑↓</kbd>Chọn</span><span><kbd class="u046-kbd">↵</kbd>Mở</span><span class="u046-done"></span></div></div></div>';
    document.body.appendChild(backdrop);
    palRoot = backdrop.querySelector('.u046'); input = backdrop.querySelector('.u046-in');
    list = backdrop.querySelector('.u046-list'); hl = backdrop.querySelector('.u046-hl');
    keyEl = backdrop.querySelector('.u046-key'); done = backdrop.querySelector('.u046-done'); body = backdrop.querySelector('.u046-body');
    backdrop.addEventListener('pointerdown', function (e) { if (e.target === backdrop) close(); });
    input.addEventListener('input', render);
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); mark(act + (e.key === 'ArrowDown' ? 1 : -1)); }
      else if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); runSelected(); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    });
  }
  function open() {
    ensureDom(); clearTimeout(doneT); closed = false;
    backdrop.hidden = false; backdrop.classList.remove('is-closing'); palRoot.classList.remove('is-closed');
    input.setAttribute('aria-expanded', 'true'); keyEl.textContent = 'esc'; done.classList.remove('show');
    render(); requestAnimationFrame(function () { if (input) input.focus(); });
  }
  function close() {
    if (!backdrop || closed) return;
    closed = true; palRoot.classList.add('is-closed'); input.setAttribute('aria-expanded', 'false');
    keyEl.textContent = mac ? '⌘K' : 'Ctrl K'; input.value = ''; input.blur(); backdrop.hidden = true;
  }
  function register(newItems) {
    if (!Array.isArray(newItems)) return;
    newItems.forEach(function (raw, idx) {
      if (!raw) return;
      var label = String(raw.label || raw.n || raw.title || '').trim();
      if (!label) return;
      var group = String(raw.group || raw.g || 'Lệnh nhanh'), id = String(raw.id || (group + ':' + label + ':' + idx));
      var entry = { id: id, g: group, n: label, ic: raw.icon || raw.ic || 'nav', c: raw.color || raw.c || '', k: raw.shortcut || raw.k || '', keywords: String(raw.keywords || ''), action: raw.action || raw.onSelect || null };
      var existing = items.findIndex(function (it) { return it.id === id; });
      if (existing >= 0) items[existing] = entry; else items.push(entry);
    });
    if (!closed) render();
  }
  function scanPortalDefaults() {
    var seen = {}, navs = [];
    Array.prototype.forEach.call(document.querySelectorAll('.nav-item[data-page], .bottom-nav-item[data-page], .nav-item[onclick*="showPage("]'), function (el) {
      var page = el.getAttribute('data-page');
      if (!page) {
        var m = String(el.getAttribute('onclick') || '').match(/showPage\(['"]([^'"]+)['"]/);
        if (m) page = m[1];
      }
      if (!page || seen[page]) return;
      seen[page] = true;
      navs.push({ id: 'nav:' + page, g: 'Điều hướng nhanh', n: (el.textContent || '').replace(/\s+/g, ' ').trim() || page, ic: 'nav', c: 'linear-gradient(140deg,#059669,#10b981)', keywords: page, action: function () { if (typeof root.showPage === 'function') root.showPage(page); } });
    });
    if (navs.length) register(navs);
  }
  function init() {
    ensureDom(); scanPortalDefaults();
    if (initialized) return;
    initialized = true;
    document.addEventListener('keydown', function (e) {
      if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K')) {
        var a = document.activeElement;
        if (closed && a && a !== document.body && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) return;
        e.preventDefault(); if (closed) open(); else close();
      } else if (e.key === 'Escape' && !closed) { e.preventDefault(); close(); }
    });
  }
  root.LucianCmd046 = { init: init, register: register, open: open, close: close };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(typeof window !== 'undefined' ? window : globalThis);
