/* Lucian UX/UI Prompt #042 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#042 */
(function (root) {
  var activeInst = null;
  function esc(val) {
    return String(val == null ? '' : val).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function resolveEl(target) {
    return typeof target === 'string' ? document.querySelector(target) : target;
  }
  function mount(container, steps, opts) {
    var host = resolveEl(container), list = Array.isArray(steps) ? steps : [], cfg = opts || {};
    if (!host || !list.length) return null;
    var hasExplicitDone = list.some(function (s) { return typeof (s && s.completed) === 'boolean'; });
    var cur = -1, wrap = document.createElement('div');
    wrap.className = 'ux u042';
    var ol = document.createElement('ol');
    ol.className = 'u042-steps'; ol.setAttribute('aria-label', cfg.ariaLabel || 'Các bước thực hiện');
    var line = document.createElement('li');
    line.className = 'u042-line'; line.setAttribute('aria-hidden', 'true');
    line.appendChild(document.createElement('i')); ol.appendChild(line);
    var view = document.createElement('div');
    view.className = 'u042-view'; view.setAttribute('aria-live', 'polite');
    var sts = [], panes = [];
    list.forEach(function (step, i) {
      var st = step || {}, label = st.shortTitle || st.stepLabel || st.label || st.title || ('Bước ' + (i + 1));
      var li = document.createElement('li');
      li.className = 'u042-st';
      li.innerHTML = '<button class="u042-dot" type="button"><span>' + esc(i + 1) + '</span><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.4l3 3 6-6.4"/></svg></button><small>' + esc(label) + '</small>';
      ol.appendChild(li); sts.push(li);
      var pane = document.createElement('section');
      pane.className = 'u042-pane';
      var meta = document.createElement('div'); meta.className = 'u042-meta';
      var stepTag = document.createElement('span'); stepTag.className = 'u042-pill';
      stepTag.textContent = 'Bước ' + (i + 1) + '/' + list.length; meta.appendChild(stepTag);
      if (st.badge) {
        var bdg = document.createElement('span'); bdg.className = 'u042-pill';
        bdg.textContent = st.badge; meta.appendChild(bdg);
      }
      if (st.completed) {
        var doneTag = document.createElement('span'); doneTag.className = 'u042-pill is-done';
        doneTag.textContent = 'Đã hoàn thành'; meta.appendChild(doneTag);
      }
      pane.appendChild(meta);
      var h4 = document.createElement('h4'); h4.textContent = st.heading || st.title || label; pane.appendChild(h4);
      if (st.description || st.summary) {
        var p = document.createElement('p'); p.textContent = st.description || st.summary; pane.appendChild(p);
      }
      var tips = Array.isArray(st.tips) ? st.tips : Array.isArray(st.items) ? st.items : null;
      if (tips && tips.length) {
        var ul = document.createElement('ul'); ul.className = 'u042-list';
        tips.forEach(function (t) { var item = document.createElement('li'); item.textContent = t; ul.appendChild(item); });
        pane.appendChild(ul);
      }
      var ctaText = st.ctaLabel || st.actionLabel || (typeof st.cta === 'string' ? st.cta : (st.cta && st.cta.label)) || '';
      if (ctaText) {
        var ctaBtn = document.createElement('button');
        ctaBtn.type = 'button'; ctaBtn.className = 'u042-cta';
        ctaBtn.setAttribute('data-step-cta', String(i)); ctaBtn.textContent = ctaText;
        ctaBtn.addEventListener('click', function () { if (typeof cfg.onAction === 'function') cfg.onAction(st, i); });
        pane.appendChild(ctaBtn);
      }
      view.appendChild(pane); panes.push(pane);
    });
    var foot = document.createElement('div'); foot.className = 'u042-foot';
    var prev = document.createElement('button'); prev.type = 'button'; prev.className = 'u042-b u042-prev';
    prev.textContent = cfg.prevLabel || 'Quay lại';
    var next = document.createElement('button'); next.type = 'button'; next.className = 'u042-b u042-next';
    foot.appendChild(prev); foot.appendChild(next);
    wrap.appendChild(ol); wrap.appendChild(view); wrap.appendChild(foot);
    host.textContent = ''; host.appendChild(wrap);
    function goTo(idx) {
      var i = Number(idx);
      if (isNaN(i) || i < 0 || i >= list.length || i === cur) return;
      var dir = cur < 0 ? 0 : (i > cur ? 1 : -1);
      panes.forEach(function (p, k) {
        p.style.setProperty('--dir', String(dir));
        p.classList.toggle('on', k === i);
        p.setAttribute('aria-hidden', String(k !== i));
      });
      cur = i;
      sts.forEach(function (s, k) {
        var isDone = hasExplicitDone ? Boolean(list[k] && list[k].completed) : (k < i);
        s.classList.toggle('is-complete', isDone);
        s.classList.toggle('cur', k === i);
        var d = s.querySelector('.u042-dot'), lbl = s.querySelector('small').textContent;
        d.setAttribute('aria-label', 'Bước ' + (k + 1) + ', ' + lbl + (isDone ? ', đã hoàn thành' : k === i ? ', đang xem' : ''));
        if (k === i) d.setAttribute('aria-current', 'step'); else d.removeAttribute('aria-current');
      });
      line.style.setProperty('--p', (list.length > 1 ? i / (list.length - 1) : 1).toFixed(3));
      prev.setAttribute('aria-disabled', String(i === 0)); prev.disabled = i === 0;
      var isLast = i === list.length - 1;
      wrap.classList.toggle('is-last', isLast);
      next.textContent = isLast ? (cfg.finishLabel || 'Hoàn tất') : (cfg.nextLabel || 'Tiếp theo');
      if (typeof cfg.onStepChange === 'function') cfg.onStepChange(list[i], i);
    }
    prev.addEventListener('click', function () { if (cur > 0) goTo(cur - 1); });
    next.addEventListener('click', function () {
      if (cur < list.length - 1) goTo(cur + 1);
      else if (typeof cfg.onFinish === 'function') cfg.onFinish(list[cur], cur);
    });
    sts.forEach(function (s, k) { s.querySelector('.u042-dot').addEventListener('click', function () { goTo(k); }); });
    var initIdx = typeof cfg.initialStep === 'number' ? cfg.initialStep : 0;
    goTo(Math.max(0, Math.min(list.length - 1, initIdx)));
    activeInst = { goTo: goTo };
    return activeInst;
  }
  root.LucianWizard042 = { mount: mount, goTo: function (idx) { if (activeInst) activeInst.goTo(idx); } };
})(typeof window !== 'undefined' ? window : globalThis);