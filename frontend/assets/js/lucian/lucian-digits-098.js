/* Lucian UX/UI Prompt #098 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#098 */
(function (root) {
  var rm = function () { return root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches; };

  function roll(el, valueStr) {
    if (!el) return;
    var str = String(valueStr == null ? '0' : valueStr);
    if (rm()) { el.textContent = str; el.setAttribute('data-u098-val', str); return; }
    var prev = el.getAttribute('data-u098-val') || '';
    var sameShape = prev && prev.replace(/\d/g, '0') === str.replace(/\d/g, '0') && el.classList.contains('u098-num');
    if (!sameShape) {
      el.classList.add('u098-num');
      el.innerHTML = '';
      str.split('').forEach(function (ch, idx) {
        var s = document.createElement('span');
        if (/\d/.test(ch)) {
          s.className = 'u098-col'; s.style.setProperty('--d', '0'); s.style.setProperty('--i', String(idx));
          s.innerHTML = '<span>0</span><span>1</span><span>2</span><span>3</span><span>4</span><span>5</span><span>6</span><span>7</span><span>8</span><span>9</span>';
        } else {
          s.className = 'u098-sym'; s.textContent = ch;
        }
        el.appendChild(s);
      });
      void el.offsetWidth;
    }
    var cols = el.querySelectorAll('.u098-col'), j = 0;
    str.split('').forEach(function (ch) { if (/\d/.test(ch) && cols[j]) cols[j++].style.setProperty('--d', ch); });
    el.setAttribute('data-u098-val', str);
    el.setAttribute('aria-label', str);
  }

  function observeDigits() {
    ['user-plant-count', 'cockpit-farm-count', 'myplants-total-count'].forEach(function (id) {
      var el = document.getElementById(id);
      if (!el || el.dataset.u098Obs === '1') return;
      el.dataset.u098Obs = '1';
      var obs = new MutationObserver(function () {
        if (el.classList.contains('u098-num')) return;
        var txt = (el.textContent || '').trim();
        if (/^\d[\d.,]*$/.test(txt)) { obs.disconnect(); roll(el, txt); }
      });
      obs.observe(el, { childList: true, characterData: true, subtree: true });
    });
  }

  root.LucianDigits098 = { roll: roll, init: observeDigits };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', observeDigits);
  else observeDigits();
})(typeof window !== 'undefined' ? window : globalThis);
