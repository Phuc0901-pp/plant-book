(function (root) {
  function initVersionBadge() {
    if (typeof fetch !== 'function') return;
    fetch('/api/version').then((res) => {
      if (!res || !res.ok) return null;
      return res.json();
    }).then((data) => {
      if (data && (data.versionTag || data.version_tag)) {
        const vTag = data.versionTag || data.version_tag;
        document.querySelectorAll('.app-version-badge').forEach((el) => {
          el.textContent = vTag;
        });
      }
    }).catch(() => {});
  }

  function ensureHeaderLanguageSwitcher() {
    const slot = document.getElementById('erp-header-actions-slot');
    if (!slot || document.getElementById('export-lang-switcher')) return;
    const curLang = (root.PlantBookI18n && root.PlantBookI18n.getLanguage()) || 'vi';
    const wrap = document.createElement('div');
    wrap.id = 'export-lang-switcher';
    wrap.style.cssText = 'display:inline-flex; align-items:center; gap:2px; background:#f1f5f9; border:1px solid #cbd5e1; border-radius:9px; padding:2px; margin-right:4px;';
    wrap.innerHTML = [
      { lang: 'vi', label: '🇻🇳 VI' },
      { lang: 'en', label: '🇬🇧 EN' },
      { lang: 'zh', label: '🇨🇳 中文' }
    ].map((item) => {
      const active = curLang === item.lang;
      return `<button type="button" data-lang-btn="${item.lang}" style="border:none; border-radius:7px; padding:4px 7px; font-size:11px; font-weight:${active ? '800' : '700'}; cursor:pointer; background:${active ? '#059669' : 'transparent'}; color:${active ? '#ffffff' : '#334155'};">${item.label}</button>`;
    }).join('');
    wrap.addEventListener('click', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('[data-lang-btn]') : null;
      if (!btn) return;
      const lang = btn.getAttribute('data-lang-btn');
      if (lang && typeof root.switchExportLanguage === 'function') {
        root.switchExportLanguage(lang);
      }
    });
    slot.insertBefore(wrap, slot.firstChild);
  }

  function init() {
    if (root.__pbCertsBootstrapInit) return;
    root.__pbCertsBootstrapInit = true;
    initVersionBadge();
    root.addEventListener('pb:languageChanged', () => {
      ensureHeaderLanguageSwitcher();
      if (root.PlantBookI18n && typeof root.PlantBookI18n.applyDomTranslations === 'function') {
        root.PlantBookI18n.applyDomTranslations();
      }
    });
    setInterval(ensureHeaderLanguageSwitcher, 1200);
  }

  root.PBCertsI18nBootstrap = {
    init: init,
    ensureHeaderLanguageSwitcher: ensureHeaderLanguageSwitcher
  };
})(typeof window !== 'undefined' ? window : globalThis);
