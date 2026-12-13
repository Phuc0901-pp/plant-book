/* Lucian UX/UI Prompt #072 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#072 */
(function (root) {
  var COLORS = {
    danger: 'var(--ux-danger)', error: 'var(--ux-danger)',
    warn: 'var(--ux-warn)', warning: 'var(--ux-warn)',
    mint: 'var(--ux-mint)', success: 'var(--ux-mint)',
    info: 'var(--ux-accent)', accent: 'var(--ux-accent)'
  };
  var ICONS = {
    danger: '<path d="M8 4.5v4M8 11.2h.01"/>',
    warn: '<path d="M8 2.5l6 10.5H2zM8 7v2.5M8 11.3h.01"/>',
    mint: '<path d="M4 8.4l2.6 2.6L12 5.5"/>',
    info: '<path d="M8 7.5v4M8 4.8h.01"/>'
  };
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function normType(t) {
    if (t === 'error' || t === 'danger') return 'danger';
    if (t === 'warning' || t === 'warn') return 'warn';
    if (t === 'success' || t === 'mint') return 'mint';
    return 'info';
  }
  function renderItemHtml(item) {
    var kind = normType(item && item.type);
    var color = COLORS[kind] || COLORS.info;
    var role = kind === 'danger' ? 'alert' : 'status';
    var details = item && item.details ? '<button class="u072-more" type="button" aria-expanded="false">Chi tiết <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5l3 3 3-3"/></svg></button>' +
      '<div class="u072-log"><div><code>' + esc(item.details) + '</code></div></div>' : '';
    var prog = typeof (item && item.progress) === 'number' ? '<div class="u072-prog" aria-hidden="true"><i style="--p:' + Math.max(0, Math.min(1, item.progress / 100)).toFixed(3) + '"></i></div>' : '';
    var dismiss = item && item.dismissible === false ? '' : '<button class="u072-x" type="button" aria-label="Đóng thông báo ' + esc(item && item.title) + '"><svg viewBox="0 0 13 13" aria-hidden="true"><path d="M3 3l7 7M10 3l-7 7"/></svg></button>';
    return '<li class="u072-it" data-alert-id="' + esc(item && item.id || '') + '"><div><div class="u072-a" role="' + role + '" style="--c:' + color + '">' +
      '<span class="u072-ic" aria-hidden="true"><svg viewBox="0 0 16 16">' + ICONS[kind] + '</svg></span>' +
      '<div class="u072-tx"><b>' + esc(item && item.title) + '</b>' + (item && item.message ? '<p>' + esc(item.message) + '</p>' : '') + details + prog + '</div>' +
      dismiss + '</div></div></li>';
  }
  function updateCount(state) {
    var its = Array.prototype.slice.call(state.list.querySelectorAll('.u072-it'));
    var k = its.filter(function (it) { return !it.classList.contains('gone'); }).length;
    state.nEl.textContent = k ? k + ' thông báo' : '';
    state.box.classList.toggle('is-clear', !k);
    state.calm.setAttribute('aria-hidden', String(!!k));
    state.again.tabIndex = k ? -1 : 0;
    return k;
  }
  function mount(container, items, opts) {
    if (!container) return null;
    var cfg = opts || {};
    var listItems = Array.isArray(items) ? items : [];
    var wrap = document.createElement('div');
    wrap.className = 'ux u072';
    wrap.innerHTML = '<div class="u072-head"><b>' + esc(cfg.title || 'Trạng thái hệ thống') + '</b><small class="u072-n" aria-live="polite"></small></div>' +
      '<ul class="u072-list">' + listItems.map(renderItemHtml).join('') + '</ul>' +
      '<div class="u072-calm" aria-hidden="true"><i><svg viewBox="0 0 26 26"><path d="M7 13.5l4 4L19 9"/></svg></i>' +
      '<b>' + esc(cfg.emptyTitle || 'Không còn cảnh báo') + '</b>' +
      '<button class="u072-again" type="button"' + (cfg.showAgain === false ? ' hidden' : '') + ' tabindex="-1">' + esc(cfg.againLabel || 'Hiện lại cảnh báo') + '</button></div>';
    container.textContent = '';
    container.appendChild(wrap);
    var state = { box: wrap, list: wrap.querySelector('.u072-list'), nEl: wrap.querySelector('.u072-n'), calm: wrap.querySelector('.u072-calm'), again: wrap.querySelector('.u072-again'), opts: cfg };
    wrap.addEventListener('click', function (e) {
      var xBtn = e.target.closest ? e.target.closest('.u072-x') : null;
      if (xBtn) {
        var it = xBtn.closest('.u072-it');
        if (!it) return;
        var all = Array.prototype.slice.call(state.list.querySelectorAll('.u072-it'));
        var idx = all.indexOf(it);
        it.classList.add('gone');
        it.inert = true;
        var rest = all.filter(function (el) { return !el.classList.contains('gone'); });
        var next = rest.filter(function (el) { return all.indexOf(el) > idx; })[0] || rest[rest.length - 1];
        if (updateCount(state) && next) {
          var nb = next.querySelector('.u072-x');
          if (nb) nb.focus({ preventScroll: true });
        } else if (!state.again.hidden) {
          setTimeout(function () { if (wrap.isConnected) state.again.focus({ preventScroll: true }); }, 420);
        }
        if (typeof state.opts.onDismiss === 'function') state.opts.onDismiss(it.getAttribute('data-alert-id'), it);
        return;
      }
      var more = e.target.closest ? e.target.closest('.u072-more') : null;
      if (more) {
        var on = more.getAttribute('aria-expanded') !== 'true';
        more.setAttribute('aria-expanded', String(on));
        if (more.firstChild) more.firstChild.textContent = on ? 'Ẩn ' : 'Chi tiết ';
        var log = more.parentElement && more.parentElement.querySelector('.u072-log');
        if (log) log.classList.toggle('on', on);
        return;
      }
      if (e.target.closest && e.target.closest('.u072-again')) {
        Array.prototype.forEach.call(state.list.querySelectorAll('.u072-it'), function (it, i) {
          setTimeout(function () { if (!wrap.isConnected) return; it.classList.remove('gone'); it.inert = false; updateCount(state); }, i * 80);
        });
        wrap.classList.remove('is-clear');
      }
    });
    container.__u072 = state;
    updateCount(state);
    return wrap;
  }
  function push(container, item) {
    if (!container || !item) return null;
    if (!container.__u072 || !container.__u072.box || !container.__u072.box.isConnected) {
      return mount(container, [item]);
    }
    var state = container.__u072;
    state.list.insertAdjacentHTML('beforeend', renderItemHtml(item));
    updateCount(state);
    return state.list.lastElementChild;
  }
  root.LucianAlert072 = { mount: mount, push: push };
})(typeof window !== 'undefined' ? window : globalThis);
