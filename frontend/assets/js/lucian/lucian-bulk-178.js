/* Lucian UX/UI Prompt #178 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#178 */
(function (root) {
  var wrap = null, dock = null, countEl = null, actionsEl = null, restoreEl = null, msgEl = null, undoBtn = null;
  var undoHandler = null, undoT = 0;

  function ensureDom() {
    if (wrap && wrap.isConnected) return wrap;
    wrap = document.createElement('div');
    wrap.className = 'ux u178';
    wrap.innerHTML = '<div class="dock" hidden><span class="u178-count" aria-live="polite"></span><div class="u178-actions"></div></div>' +
      '<div class="u178-restore" role="status" aria-live="polite" hidden><span class="u178-msg"></span><button type="button" class="u178-undo">Hoàn tác ↶</button></div>';
    document.body.appendChild(wrap);
    dock = wrap.querySelector('.dock');
    countEl = wrap.querySelector('.u178-count');
    actionsEl = wrap.querySelector('.u178-actions');
    restoreEl = wrap.querySelector('.u178-restore');
    msgEl = wrap.querySelector('.u178-msg');
    undoBtn = wrap.querySelector('.u178-undo');
    undoBtn.addEventListener('click', function () {
      var fn = undoHandler;
      clearTimeout(undoT);
      undoHandler = null;
      restoreEl.hidden = true;
      if (typeof fn === 'function') fn();
    });
    return wrap;
  }

  function update(cfg) {
    ensureDom();
    var opts = cfg || {};
    var count = Number(opts.count) || 0;
    if (count <= 0) {
      dock.hidden = true;
      countEl.textContent = '';
      actionsEl.textContent = '';
      return;
    }
    clearTimeout(undoT);
    restoreEl.hidden = true;
    countEl.textContent = opts.label ? String(opts.label) : (count + ' mục đã chọn');
    actionsEl.textContent = '';
    if (Array.isArray(opts.actions)) {
      opts.actions.forEach(function (act) {
        if (!act || !act.label) return;
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'u178-btn' + (act.variant ? ' ' + act.variant : '');
        btn.textContent = String(act.label);
        if (act.disabled) btn.disabled = true;
        btn.addEventListener('click', function () {
          if (typeof act.onClick === 'function') act.onClick();
        });
        actionsEl.appendChild(btn);
      });
    }
    if (typeof opts.onClear === 'function') {
      var clr = document.createElement('button');
      clr.type = 'button';
      clr.className = 'u178-clear';
      clr.textContent = 'Bỏ chọn';
      clr.addEventListener('click', function () { opts.onClear(); });
      actionsEl.appendChild(clr);
    }
    dock.hidden = false;
  }

  function showUndo(message, onUndo) {
    ensureDom();
    dock.hidden = true;
    clearTimeout(undoT);
    msgEl.textContent = message == null ? 'Đã hoàn tất thao tác' : String(message);
    undoHandler = typeof onUndo === 'function' ? onUndo : null;
    undoBtn.hidden = !undoHandler;
    restoreEl.hidden = false;
    undoT = setTimeout(function () {
      if (restoreEl) restoreEl.hidden = true;
      undoHandler = null;
    }, 6000);
  }

  function clear() {
    if (!wrap) return;
    clearTimeout(undoT);
    undoHandler = null;
    dock.hidden = true;
    restoreEl.hidden = true;
    countEl.textContent = '';
    actionsEl.textContent = '';
  }

  root.LucianBulk178 = { update: update, showUndo: showUndo, clear: clear };
})(typeof window !== 'undefined' ? window : globalThis);
