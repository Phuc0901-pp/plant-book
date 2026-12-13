(function (root) {
  function toggleSection(cfg, forceOpen) {
    const previewBox = document.getElementById(cfg.previewId);
    const detailBox = document.getElementById(cfg.detailId);
    const btnText = document.getElementById(cfg.textId);
    const btnIcon = document.getElementById(cfg.iconId);
    const btn = document.getElementById(cfg.btnId);
    if (!detailBox) return;

    const isCurrentlyOpen = detailBox.style.display !== 'none';
    const shouldOpen = forceOpen !== undefined ? forceOpen : !isCurrentlyOpen;

    if (shouldOpen) {
      if (previewBox) previewBox.style.display = 'none';
      detailBox.style.display = 'block';
      if (btnText) btnText.textContent = 'Thu gọn';
      if (btnIcon) btnIcon.setAttribute('data-lucide', 'chevron-up');
      if (btn) btn.classList.add('active');
      if (typeof cfg.onOpen === 'function') cfg.onOpen();
    } else {
      if (previewBox) previewBox.style.display = 'block';
      detailBox.style.display = 'none';
      if (btnText) btnText.textContent = 'Xem chi tiết';
      if (btnIcon) btnIcon.setAttribute('data-lucide', 'chevron-down');
      if (btn) btn.classList.remove('active');
    }

    if (root.lucide) root.lucide.createIcons();
  }

  function toggleExtendedSection(forceOpen) {
    toggleSection({
      previewId: 'extended-preview-box',
      detailId: 'extended-detail-content',
      textId: 'text-toggle-extended',
      iconId: 'icon-toggle-extended',
      btnId: 'btn-toggle-extended',
      onOpen: () => {
        setTimeout(() => {
          if (root._publicPlantMap && typeof root._publicPlantMap.resize === 'function') {
            root._publicPlantMap.resize();
          }
          if (root.lucide) root.lucide.createIcons();
        }, 150);
      }
    }, forceOpen);
  }

  function toggleTimelineSection(forceOpen) {
    toggleSection({
      previewId: 'timeline-preview-box',
      detailId: 'timeline-detail-content',
      textId: 'text-toggle-timeline',
      iconId: 'icon-toggle-timeline',
      btnId: 'btn-toggle-timeline'
    }, forceOpen);
  }

  function copyPassportText(text, btnEl) {
    if (!text) return;
    const helpers = root.PBCertsHelpers;
    const onSuccess = () => {
      if (btnEl) {
        const oldHtml = btnEl.innerHTML;
        btnEl.innerHTML = '<i data-lucide="check" class="lucide-xs"></i> Đã chép!';
        btnEl.style.background = '#dcfce7';
        btnEl.style.color = '#15803d';
        if (root.lucide) root.lucide.createIcons();
        setTimeout(() => {
          btnEl.innerHTML = oldHtml;
          btnEl.style.background = '';
          btnEl.style.color = '';
          if (root.lucide) root.lucide.createIcons();
        }, 1800);
      }
      if (helpers) helpers.notify('Đã sao chép mã định danh!', 'success', true);
    };
    const onFail = () => {
      if (typeof root.prompt === 'function') root.prompt('Sao chép mã định danh:', text);
    };

    if (root.LucianCopy008 && typeof root.LucianCopy008.copy === 'function') {
      Promise.resolve(root.LucianCopy008.copy(text, btnEl)).then((ok) => {
        if (ok === false) onFail();
        else onSuccess();
      }).catch(onFail);
      return;
    }

    if (root.navigator && root.navigator.clipboard && typeof root.navigator.clipboard.writeText === 'function') {
      root.navigator.clipboard.writeText(text).then(onSuccess).catch(onFail);
      return;
    }
    onFail();
  }

  root.PBCertsPassportUi = {
    toggleExtendedSection: toggleExtendedSection,
    toggleTimelineSection: toggleTimelineSection,
    copyPassportText: copyPassportText
  };
})(typeof window !== 'undefined' ? window : globalThis);
