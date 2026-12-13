(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : globalThis;
  const parts = root.__PB_I18N_PARTS || {};

  const CURRENCY_RATES = parts.CURRENCY_RATES || { VND: 1, USD: 25450, CNY: 3520 };
  const CORE_DICTIONARIES = {
    vi: (parts.dicts && parts.dicts.vi) || {},
    en: (parts.dicts && parts.dicts.en) || {},
    zh: (parts.dicts && parts.dicts.zh) || {}
  };
  const EXACT_PHRASE_MAP = parts.phrases || {};
  const LOWER_PHRASE_MAP = {};
  Object.keys(EXACT_PHRASE_MAP).forEach(k => { LOWER_PHRASE_MAP[k.toLowerCase()] = EXACT_PHRASE_MAP[k]; });
  const SEGMENT_GLOSSARY = parts.glossary || { en: [], zh: [] };
  const STAGE_MAP = parts.stageMap || { en: {}, zh: {} };
  const DYNAMIC_PATTERNS = { en: [], zh: [] };

  function detectInitialLanguage() {
    try {
      const params = new URLSearchParams(root.location ? root.location.search : '');
      const qLang = (params.get('lang') || '').toLowerCase().trim();
      if (['vi', 'en', 'zh'].includes(qLang)) {
        try { localStorage.setItem('pb_locale', qLang); } catch (_) {}
        return qLang;
      }
      const saved = (localStorage.getItem('pb_locale') || '').toLowerCase().trim();
      if (['vi', 'en', 'zh'].includes(saved)) return saved;
    } catch (_) {}
    return 'vi';
  }

  function detectInitialCurrency(lang) {
    try {
      const savedCurr = (localStorage.getItem('pb_currency') || '').toUpperCase().trim();
      if (['VND', 'USD', 'CNY'].includes(savedCurr)) return savedCurr;
    } catch (_) {}
    if (lang === 'zh') return 'CNY';
    if (lang === 'en') return 'USD';
    return 'VND';
  }

  let currentLang = detectInitialLanguage();
  let currentCurrency = detectInitialCurrency(currentLang);
  let isApplyingDom = false;
  let mutationTimer = null;

  const fallbackTranslator = {
    t: (keyPath, fallback) => (fallback !== undefined ? fallback : keyPath),
    translateDynamicTerm: (rawText) => rawText,
    formatCurrency: (amountVnd) => String(Math.round(Number(amountVnd) || 0)) + ' ₫',
    mapStage: (stage) => stage
  };

  const translator = typeof parts.createTranslator === 'function'
    ? parts.createTranslator({
        getLang: () => currentLang,
        getCurrency: () => currentCurrency,
        CORE_DICTIONARIES,
        EXACT_PHRASE_MAP,
        LOWER_PHRASE_MAP,
        SEGMENT_GLOSSARY,
        STAGE_MAP,
        DYNAMIC_PATTERNS,
        CURRENCY_RATES
      })
    : fallbackTranslator;

  const { t, translateDynamicTerm, formatCurrency, mapStage } = translator;

  if (parts.patternBuilders) {
    if (typeof parts.patternBuilders.en === 'function') {
      DYNAMIC_PATTERNS.en = parts.patternBuilders.en(mapStage, translateDynamicTerm);
    }
    if (typeof parts.patternBuilders.zh === 'function') {
      DYNAMIC_PATTERNS.zh = parts.patternBuilders.zh(mapStage, translateDynamicTerm);
    }
  }

  function applyDomTranslations() {
    if (isApplyingDom) return;
    isApplyingDom = true;
    try {
      if (typeof parts.applyDomTranslations === 'function') {
        parts.applyDomTranslations({ currentLang, currentCurrency, t, translateDynamicTerm });
      } else if (typeof document !== 'undefined' && document.documentElement) {
        document.documentElement.setAttribute('lang', currentLang);
      }
    } finally {
      isApplyingDom = false;
    }
  }

  function emitEvent(name) {
    if (typeof root.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      root.dispatchEvent(new CustomEvent(name, { detail: { lang: currentLang, currency: currentCurrency } }));
    }
  }

  function setLanguage(lang, syncCurrency) {
    const clean = String(lang || 'vi').toLowerCase().trim();
    if (!['vi', 'en', 'zh'].includes(clean)) return;
    currentLang = clean;
    try { localStorage.setItem('pb_locale', currentLang); } catch (_) {}
    if (syncCurrency !== false) {
      currentCurrency = clean === 'zh' ? 'CNY' : (clean === 'en' ? 'USD' : 'VND');
      try { localStorage.setItem('pb_currency', currentCurrency); } catch (_) {}
    }
    applyDomTranslations();
    emitEvent('pb:languageChanged');
  }

  function setCurrency(curr) {
    const clean = String(curr || 'VND').toUpperCase().trim();
    if (!['VND', 'USD', 'CNY'].includes(clean)) return;
    currentCurrency = clean;
    try { localStorage.setItem('pb_currency', currentCurrency); } catch (_) {}
    applyDomTranslations();
    emitEvent('pb:currencyChanged');
  }

  async function hydrateRemoteDictionary(lang) {
    try {
      if (typeof fetch !== 'function') return;
      const res = await fetch(`/i18n/${lang}.json`, { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        CORE_DICTIONARIES[lang] = Object.assign({}, CORE_DICTIONARIES[lang] || {}, json);
        if (lang === currentLang) applyDomTranslations();
      }
    } catch (_) {}
  }

  function setupMutationObserver() {
    if (typeof document === 'undefined' || !document.body || typeof MutationObserver === 'undefined') return;
    const obs = new MutationObserver(() => {
      if (isApplyingDom || (currentLang === 'vi' && currentCurrency === 'VND')) return;
      if (mutationTimer) clearTimeout(mutationTimer);
      mutationTimer = setTimeout(() => applyDomTranslations(), 25);
    });
    obs.observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  root.PlantBookI18n = {
    getLanguage: () => currentLang,
    getCurrency: () => currentCurrency,
    setLanguage,
    setCurrency,
    t,
    translateDynamicTerm,
    formatCurrency,
    applyDomTranslations,
    hydrateRemoteDictionary,
    CURRENCY_RATES,
    EXACT_PHRASE_MAP
  };

  root.switchExportLanguage = function (lang) { setLanguage(lang, true); };
  root.switchBiCurrency = function (curr) { setCurrency(curr); };

  function bootstrap() {
    applyDomTranslations();
    setupMutationObserver();
    hydrateRemoteDictionary(currentLang);
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', bootstrap);
    } else {
      bootstrap();
    }
  }
})();
