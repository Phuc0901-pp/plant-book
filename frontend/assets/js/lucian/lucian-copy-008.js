/* Lucian UX/UI Prompt #008 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#008 */
(function (root) {
  var timers = new WeakMap();

  function fallbackWrite(str) {
    try {
      var ta = document.createElement('textarea');
      ta.value = str;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand && document.execCommand('copy');
      ta.remove();
      return !!ok;
    } catch (_) {
      return false;
    }
  }

  function writeText(str) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        return navigator.clipboard.writeText(str).then(function () { return true; }).catch(function () { return fallbackWrite(str); });
      }
    } catch (_) {}
    return Promise.resolve(fallbackWrite(str));
  }

  function ensureTip(host) {
    var tip = host.querySelector('.u008-tip');
    if (!tip) {
      tip = document.createElement('span');
      tip.className = 'u008-tip';
      tip.setAttribute('role', 'status');
      tip.setAttribute('aria-live', 'polite');
      host.appendChild(tip);
    }
    return tip;
  }

  function copy(text, triggerEl) {
    var str = String(text == null ? '' : text);
    return writeText(str).then(function (ok) {
      if (triggerEl && triggerEl.isConnected) {
        var host = triggerEl.closest ? (triggerEl.closest('.u008') || triggerEl) : triggerEl;
        var tip = ensureTip(host);
        clearTimeout(timers.get(host));
        host.classList.remove('is-copied');
        void host.offsetWidth;
        host.classList.add('is-copied');
        tip.textContent = 'Đã sao chép';
        timers.set(host, setTimeout(function () {
          if (host.isConnected) {
            host.classList.remove('is-copied');
            tip.textContent = '';
          }
        }, 1800));
      }
      return ok;
    });
  }

  function bind(scope) {
    var host = scope && scope.addEventListener ? scope : document;
    if (host === document ? root.__u008DocBound : (host.dataset && host.dataset.u008Bound === '1')) return;
    if (host === document) root.__u008DocBound = true;
    else if (host.dataset) host.dataset.u008Bound = '1';

    host.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('[data-copy-text]') : null;
      if (!btn) return;
      var txt = btn.getAttribute('data-copy-text');
      if (!txt && btn.dataset && btn.dataset.copyTarget) {
        var target = document.querySelector(btn.dataset.copyTarget);
        txt = target ? target.textContent : '';
      }
      copy(txt || '', btn);
    });
  }

  root.LucianCopy008 = { copy: copy, bind: bind };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { bind(document); });
  else bind(document);
})(typeof window !== 'undefined' ? window : globalThis);
