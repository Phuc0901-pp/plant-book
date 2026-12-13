(function (root) {
  function cfg() {
    return root.PBAdminIotConfig;
  }

  function updateThumbElement(tabList, idx, dir) {
    const thumb = tabList ? tabList.querySelector('.iotm-studio-thumb') : null;
    const tabs = tabList ? Array.prototype.slice.call(tabList.querySelectorAll('.iotm-studio-tab')) : [];
    const t = tabs[idx];
    if (!thumb || !t) return;
    const w = tabList.clientWidth || 1;
    thumb.style.setProperty('--tl', dir > 0 ? '0.42s' : '0.26s');
    thumb.style.setProperty('--tr', dir > 0 ? '0.26s' : '0.42s');
    thumb.style.setProperty('--l', t.offsetLeft + 'px');
    thumb.style.setProperty('--r', Math.max(4, w - t.offsetLeft - t.offsetWidth) + 'px');
  }

  function updateActiveStudioThumb(state) {
    const tabList = document.querySelector('.iotm-studio-tabs');
    if (tabList) updateThumbElement(tabList, state.activeStudioTab || 0, 1);
  }

  function initStudioTabs(state) {
    const { el } = cfg();
    const tabList = document.querySelector('.iotm-studio-tabs');
    if (!tabList) return;
    const tabs = Array.prototype.slice.call(tabList.querySelectorAll('.iotm-studio-tab'));
    const panels = tabs.map(function (t) { return el(t.getAttribute('aria-controls')); }).filter(Boolean);
    if (tabs.length === 0) return;

    function selectTab(idx, focus) {
      const prev = state.activeStudioTab;
      if (idx < 0 || idx >= tabs.length) return;
      const dir = idx >= prev ? 1 : -1;
      state.activeStudioTab = idx;
      tabs.forEach(function (t, k) {
        t.setAttribute('aria-selected', String(k === idx));
        t.tabIndex = k === idx ? 0 : -1;
      });
      panels.forEach(function (p, k) {
        p.classList.toggle('is-on', k === idx);
      });
      updateThumbElement(tabList, idx, dir);
      if (focus) tabs[idx].focus({ preventScroll: true });
    }

    if (tabList.dataset.iotmTabsBound !== '1') {
      tabList.dataset.iotmTabsBound = '1';
      tabs.forEach(function (t, i) {
        t.addEventListener('click', function () { selectTab(i, false); });
      });
      tabList.addEventListener('keydown', function (e) {
        const n = tabs.length;
        const cur = state.activeStudioTab;
        const next = e.key === 'ArrowRight' ? (cur + 1) % n
          : e.key === 'ArrowLeft' ? (cur - 1 + n) % n
          : e.key === 'Home' ? 0
          : e.key === 'End' ? n - 1
          : null;
        if (next === null) return;
        e.preventDefault();
        selectTab(next, true);
      });
    }
    updateThumbElement(tabList, state.activeStudioTab || 0, 1);
  }

  function syncProductCardSelection(deviceType, shouldFocus) {
    const { el } = cfg();
    const grp = el('iotm-product-cards');
    if (!grp) return;
    const frame = grp.querySelector('.iotm-prod-frame');
    const opts = Array.prototype.slice.call(grp.querySelectorAll('.iotm-prod-opt'));
    if (opts.length === 0) return;
    const matched = opts.find(function (o) { return o.dataset.deviceType === deviceType; }) || opts[0];
    opts.forEach(function (o) {
      const on = o === matched;
      o.setAttribute('aria-checked', String(on));
      o.tabIndex = on ? 0 : -1;
    });
    if (frame && matched) {
      frame.style.top = matched.offsetTop + 'px';
      frame.style.height = matched.offsetHeight + 'px';
    }
    if (shouldFocus && matched) matched.focus();
  }

  function initProductCards(state) {
    const { el } = cfg();
    const grp = el('iotm-product-cards');
    if (!grp) return;
    const frame = grp.querySelector('.iotm-prod-frame');
    const opts = Array.prototype.slice.call(grp.querySelectorAll('.iotm-prod-opt'));
    if (opts.length === 0) return;

    function selectCard(opt, focus) {
      const devType = opt.dataset.deviceType || 'weather_station';
      const preset = opt.dataset.preset || 'tbsgagtech';
      const vendor = opt.dataset.vendor || '';
      if (el('iotm-device-type')) el('iotm-device-type').value = devType;
      if (el('iotm-protocol-preset')) {
        el('iotm-protocol-preset').value = preset;
        root.PBAdminIotFormControls.updatePresetHint(state, false);
      }
      if (el('iotm-vendor-name') && !String(el('iotm-vendor-name').value || '').trim() && vendor) {
        el('iotm-vendor-name').value = vendor;
      }
      syncProductCardSelection(devType, focus);
    }

    if (grp.dataset.iotmCardsBound !== '1') {
      grp.dataset.iotmCardsBound = '1';
      opts.forEach(function (opt, idx) {
        opt.addEventListener('click', function () { selectCard(opt, false); });
        opt.addEventListener('keydown', function (e) {
          const d = (e.key === 'ArrowDown' || e.key === 'ArrowRight') ? 1
            : (e.key === 'ArrowUp' || e.key === 'ArrowLeft') ? -1
            : 0;
          if (!d) return;
          e.preventDefault();
          selectCard(opts[(idx + d + opts.length) % opts.length], true);
        });
      });

      const devSelect = el('iotm-device-type');
      if (devSelect) {
        devSelect.addEventListener('change', function () {
          syncProductCardSelection(devSelect.value, false);
        });
      }
    }

    if (frame) frame.style.transition = 'none';
    syncProductCardSelection(el('iotm-device-type') ? el('iotm-device-type').value : 'weather_station', false);
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        if (frame) frame.style.transition = '';
      });
    });
  }

  root.PBAdminIotMotion = {
    updateActiveStudioThumb,
    initStudioTabs,
    syncProductCardSelection,
    initProductCards
  };
})(typeof window !== 'undefined' ? window : globalThis);
