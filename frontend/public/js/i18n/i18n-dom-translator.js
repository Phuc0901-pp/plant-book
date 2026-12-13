(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : globalThis;
  const parts = (root.__PB_I18N_PARTS = root.__PB_I18N_PARTS || {});

  function translateAllDomTextNodes(currentLang, currentCurrency, translateDynamicTerm) {
    if (!document.body) return;
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode: function (node) {
          const parent = node.parentElement;
          if (!parent) return NodeFilter.FILTER_REJECT;
          const tag = parent.tagName;
          if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'CODE' || tag === 'PRE') {
            return NodeFilter.FILTER_REJECT;
          }
          if (parent.closest && (parent.closest('[data-lang-btn]') || parent.closest('[data-currency-btn]') || parent.closest('.notranslate'))) {
            return NodeFilter.FILTER_REJECT;
          }
          if (parent.hasAttribute && parent.hasAttribute('data-i18n')) {
            return NodeFilter.FILTER_REJECT;
          }
          return NodeFilter.FILTER_ACCEPT;
        }
      }
    );

    let textNode;
    while ((textNode = walker.nextNode())) {
      const currentVal = textNode.nodeValue;
      if (!currentVal || !currentVal.trim()) continue;

      if (textNode._origVi === undefined || currentVal !== textNode._lastApplied) {
        textNode._origVi = currentVal;
      }

      const sourceVi = textNode._origVi;
      const nextVal = (currentLang === 'vi' && currentCurrency === 'VND')
        ? sourceVi
        : translateDynamicTerm(sourceVi, currentLang);

      if (textNode.nodeValue !== nextVal) {
        textNode.nodeValue = nextVal;
      }
      textNode._lastApplied = nextVal;
    }

    document.querySelectorAll('select option').forEach(opt => {
      if (opt._origViText === undefined || opt.textContent !== opt._lastAppliedText) {
        opt._origViText = opt.textContent;
      }
      const nextOptText = currentLang === 'vi'
        ? opt._origViText
        : translateDynamicTerm(opt._origViText, currentLang);
      if (opt.textContent !== nextOptText) {
        opt.textContent = nextOptText;
      }
      opt._lastAppliedText = nextOptText;
    });

    document.querySelectorAll('input[placeholder], textarea[placeholder]').forEach(inp => {
      const curPh = inp.getAttribute('placeholder') || '';
      if (inp._origPhVi === undefined || curPh !== inp._lastAppliedPh) {
        inp._origPhVi = curPh;
      }
      let nextPh = inp._origPhVi;
      if (currentLang !== 'vi') {
        if (inp._origPhVi.includes('Tìm kiếm SKU')) {
          nextPh = currentLang === 'zh' ? '搜索 SKU 编号、农资名称...' : 'Search SKU, supply name...';
        } else if (inp._origPhVi.includes('Ghi chú, người nhập')) {
          nextPh = currentLang === 'zh' ? '搜索备注、操作员、阶段...' : 'Notes, operator, stage...';
        } else if (inp._origPhVi.includes('Vật tư, ghi chú')) {
          nextPh = currentLang === 'zh' ? '农资、备注、操作员...' : 'Supply, notes, operator...';
        } else {
          nextPh = translateDynamicTerm(inp._origPhVi, currentLang);
        }
      }
      if (curPh !== nextPh) {
        inp.setAttribute('placeholder', nextPh);
      }
      inp._lastAppliedPh = nextPh;
    });

    document.querySelectorAll('[title]').forEach(el => {
      if (el.hasAttribute('data-lang-btn') || el.hasAttribute('data-currency-btn')) return;
      const curTitle = el.getAttribute('title') || '';
      if (!curTitle.trim()) return;
      if (el._origTitleVi === undefined || curTitle !== el._lastAppliedTitle) {
        el._origTitleVi = curTitle;
      }
      const nextTitle = currentLang === 'vi' ? el._origTitleVi : translateDynamicTerm(el._origTitleVi, currentLang);
      if (curTitle !== nextTitle) {
        el.setAttribute('title', nextTitle);
      }
      el._lastAppliedTitle = nextTitle;
    });
  }

  parts.applyDomTranslations = function (ctx) {
    const { currentLang, currentCurrency, t, translateDynamicTerm } = ctx;
    if (document.documentElement) {
      document.documentElement.setAttribute('lang', currentLang);
    }

    const nodes = document.querySelectorAll('[data-i18n]');
    nodes.forEach(el => {
      if (!el._origViI18n) el._origViI18n = el.textContent;
      const key = el.getAttribute('data-i18n');
      const translated = currentLang === 'vi'
        ? (t(key, null) || el._origViI18n)
        : t(key, null);
      if (translated && el.textContent !== translated) {
        el.textContent = translated;
      }
    });

    const langBtns = document.querySelectorAll('[data-lang-btn]');
    langBtns.forEach(btn => {
      const code = btn.getAttribute('data-lang-btn');
      const isActive = code === currentLang;
      btn.classList.toggle('active', isActive);
      btn.style.background = isActive ? '#059669' : 'transparent';
      btn.style.color = isActive ? '#ffffff' : '#334155';
      btn.style.fontWeight = isActive ? '800' : '700';
    });

    const currBtns = document.querySelectorAll('[data-currency-btn]');
    currBtns.forEach(btn => {
      const code = btn.getAttribute('data-currency-btn');
      const isActive = code === currentCurrency;
      btn.classList.toggle('active', isActive);
      btn.style.background = isActive ? '#0f172a' : 'transparent';
      btn.style.color = isActive ? '#ffffff' : '#475569';
      btn.style.fontWeight = isActive ? '800' : '700';
    });

    translateAllDomTextNodes(currentLang, currentCurrency, translateDynamicTerm);
  };
})();
