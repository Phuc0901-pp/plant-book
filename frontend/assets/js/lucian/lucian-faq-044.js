/* Lucian UX/UI Prompt #044 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#044 */
(function (root) {
  function esc(val) {
    return String(val == null ? '' : val).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function resolveEl(target) {
    return typeof target === 'string' ? document.querySelector(target) : target;
  }
  function mount(container, items, opts) {
    var host = resolveEl(container);
    var list = Array.isArray(items) ? items : [];
    var cfg = opts || {};
    if (!host) return null;
    var uid = 'u044-' + Math.random().toString(36).slice(2, 7);
    var wrap = document.createElement('div');
    wrap.className = 'ux u044';
    var rows = [];
    var qBtns = [];
    function setRow(row, open) {
      row.classList.toggle('open', open);
      var qBtn = row.querySelector('.u044-q');
      var cta = row.querySelector('.u044-cta');
      if (qBtn) qBtn.setAttribute('aria-expanded', String(open));
      if (cta) cta.tabIndex = open ? 0 : -1;
    }
    list.forEach(function (item, i) {
      var it = item || {};
      var slug = String(it.id != null ? it.id : i).replace(/[^a-zA-Z0-9_-]/g, '');
      var qId = uid + '-q-' + (slug || i);
      var aId = uid + '-a-' + (slug || i);
      var num = (i + 1 < 10 ? '0' : '') + (i + 1);
      var row = document.createElement('div');
      row.className = 'u044-it';
      var qBtn = document.createElement('button');
      qBtn.type = 'button';
      qBtn.className = 'u044-q';
      qBtn.id = qId;
      qBtn.setAttribute('aria-controls', aId);
      qBtn.setAttribute('aria-expanded', 'false');
      qBtn.innerHTML = '<span class="u044-n">' + esc(num) + '</span><span class="u044-t"></span><span class="u044-pm" aria-hidden="true"></span>';
      qBtn.querySelector('.u044-t').textContent = it.question || '';
      var body = document.createElement('div');
      body.className = 'u044-body';
      body.id = aId;
      body.setAttribute('role', 'region');
      body.setAttribute('aria-labelledby', qId);
      var inner = document.createElement('div');
      var ans = document.createElement('div');
      ans.className = 'u044-a';
      var p = document.createElement('p');
      p.textContent = it.answer || '';
      ans.appendChild(p);
      var ctaText = it.actionLabel || (typeof it.cta === 'string' ? it.cta : (it.cta && it.cta.label)) || '';
      if (ctaText) {
        var ctaBtn = document.createElement('button');
        ctaBtn.type = 'button';
        ctaBtn.className = 'u044-cta';
        ctaBtn.tabIndex = -1;
        ctaBtn.textContent = ctaText + ' ';
        var arr = document.createElement('i');
        arr.setAttribute('aria-hidden', 'true');
        arr.textContent = '→';
        ctaBtn.appendChild(arr);
        ctaBtn.addEventListener('click', function () {
          if (typeof cfg.onAction === 'function') cfg.onAction(it, i);
        });
        ans.appendChild(ctaBtn);
      }
      inner.appendChild(ans);
      body.appendChild(inner);
      row.appendChild(qBtn);
      row.appendChild(body);
      wrap.appendChild(row);
      rows.push(row);
      qBtns.push(qBtn);
    });
    var defaultIdx = typeof cfg.defaultOpenIndex === 'number' ? cfg.defaultOpenIndex : (cfg.defaultOpen === false ? -1 : 0);
    rows.forEach(function (row, i) {
      setRow(row, i === defaultIdx);
      qBtns[i].addEventListener('click', function () {
        var willOpen = !row.classList.contains('open');
        rows.forEach(function (other) { if (other !== row) setRow(other, false); });
        setRow(row, willOpen);
      });
      qBtns[i].addEventListener('keydown', function (e) {
        var n = e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowUp' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? qBtns.length - 1 : -2;
        if (n === -2 || !qBtns.length) return;
        e.preventDefault();
        qBtns[(n + qBtns.length) % qBtns.length].focus();
      });
    });
    host.textContent = '';
    host.appendChild(wrap);
    return {
      open: function (idx) {
        rows.forEach(function (r, k) { setRow(r, k === idx); });
      }
    };
  }
  root.LucianFaq044 = { mount: mount };
})(typeof window !== 'undefined' ? window : globalThis);