(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : globalThis;
  const parts = (root.__PB_I18N_PARTS = root.__PB_I18N_PARTS || {});

  const CURRENCY_RATES = {
    VND: 1,
    USD: 25450,
    CNY: 3520
  };

  function hasVietnameseDiacritics(str) {
    return /[àáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ]/i.test(str);
  }

  function createTranslator(ctx) {
    const {
      getLang,
      getCurrency,
      CORE_DICTIONARIES,
      EXACT_PHRASE_MAP,
      LOWER_PHRASE_MAP,
      SEGMENT_GLOSSARY,
      STAGE_MAP,
      DYNAMIC_PATTERNS,
      CURRENCY_RATES: rates
    } = ctx;
    const activeRates = rates || CURRENCY_RATES;

    function mapStage(stage, lang) {
      return (STAGE_MAP[lang] && STAGE_MAP[lang][stage]) ? STAGE_MAP[lang][stage] : stage;
    }

    function t(keyPath, fallback) {
      const dict = CORE_DICTIONARIES[getLang()] || CORE_DICTIONARIES.vi || {};
      const keyParts = String(keyPath || '').split('.');
      let cur = dict;
      for (let i = 0; i < keyParts.length; i++) {
        if (cur && typeof cur === 'object' && keyParts[i] in cur) {
          cur = cur[keyParts[i]];
        } else {
          cur = null;
          break;
        }
      }
      if (typeof cur === 'string') return cur;
      return fallback !== undefined ? fallback : keyPath;
    }

    function formatCurrency(amountVnd, currencyOverride) {
      const curr = (currencyOverride || getCurrency() || 'VND').toUpperCase();
      const numVnd = Number(amountVnd) || 0;
      const sign = numVnd < 0 ? '-' : '';
      const absVnd = Math.abs(numVnd);
      if (curr === 'USD') {
        const val = absVnd / activeRates.USD;
        return sign + '$' + val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      }
      if (curr === 'CNY') {
        const val = absVnd / activeRates.CNY;
        return sign + '¥' + val.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      }
      return sign + Math.round(absVnd).toLocaleString('vi-VN') + ' ₫';
    }

    function convertInlineVndString(str) {
      const curr = getCurrency();
      if (!str || curr === 'VND') return str;
      return String(str).replace(/([+-]?\s*\d[\d.]*)\s*(?:VNĐ|VND|₫|\bđ)\b/g, function (match, numPart) {
        const cleanDigits = numPart.replace(/\s+/g, '').replace(/\./g, '');
        const parsed = parseFloat(cleanDigits);
        if (isNaN(parsed)) return match;
        const prefixPlus = numPart.trim().startsWith('+') ? '+' : '';
        return prefixPlus + formatCurrency(parsed, curr);
      });
    }

    function _lookupSingleChunk(trimmed, lang) {
      if (!trimmed) return trimmed;
      const lowerKey = trimmed.toLowerCase();
      if (EXACT_PHRASE_MAP[trimmed] && EXACT_PHRASE_MAP[trimmed][lang]) {
        return EXACT_PHRASE_MAP[trimmed][lang];
      }
      if (LOWER_PHRASE_MAP[lowerKey] && LOWER_PHRASE_MAP[lowerKey][lang]) {
        return LOWER_PHRASE_MAP[lowerKey][lang];
      }

      const bulletColon = trimmed.match(/^([·•]\s*)?(.+?)(\s*:)?$/);
      if (bulletColon) {
        const lead = bulletColon[1] || '';
        const core = bulletColon[2] || '';
        const colon = bulletColon[3] || '';
        const cLower = core.toLowerCase();
        const hit = EXACT_PHRASE_MAP[core] || LOWER_PHRASE_MAP[cLower];
        if (hit && hit[lang]) {
          const mappedColon = colon ? (lang === 'zh' ? '：' : ':') : '';
          return `${lead}${hit[lang]}${mappedColon}`;
        }
      }

      const bracketMatch = trimmed.match(/^\[([^\]]+)\]$/);
      if (bracketMatch) {
        const inner = bracketMatch[1].trim();
        const innerMapped = _lookupSingleChunk(inner, lang);
        if (innerMapped !== inner) return `[${innerMapped}]`;
      }

      let candidate = trimmed;
      const rules = DYNAMIC_PATTERNS[lang] || [];
      for (let i = 0; i < rules.length; i++) {
        candidate = candidate.replace(rules[i][0], rules[i][1]);
      }
      return candidate;
    }

    function translateDynamicTerm(rawText, langOverride) {
      const lang = langOverride || getLang();
      if (!rawText) return rawText;
      const rawStr = String(rawText);
      const trimmed = rawStr.trim();
      if (!trimmed) return rawStr;

      let translated = trimmed;

      if (lang !== 'vi') {
        translated = _lookupSingleChunk(trimmed, lang);

        if (translated === trimmed || hasVietnameseDiacritics(translated)) {
          const segs = translated.split(/(\s*(?:·|•|\|)\s*)/);
          if (segs.length > 1) {
            translated = segs.map((seg, idx) => {
              if (idx % 2 === 1) return seg;
              return _lookupSingleChunk(seg.trim(), lang);
            }).join('');
          }
        }

        if (hasVietnameseDiacritics(translated)) {
          const glossary = SEGMENT_GLOSSARY[lang] || [];
          for (let i = 0; i < glossary.length; i++) {
            const [viTerm, targetTerm] = glossary[i];
            if (translated.includes(viTerm)) {
              translated = translated.split(viTerm).join(targetTerm);
            }
          }
        }
      }

      if (getCurrency() !== 'VND' && /(?:VNĐ|VND|₫|\d+\s*đ\b)/.test(translated)) {
        translated = convertInlineVndString(translated);
      }

      const leadingSpace = rawStr.match(/^\s*/)[0];
      const trailingSpace = rawStr.match(/\s*$/)[0];
      return leadingSpace + translated + trailingSpace;
    }

    return {
      t,
      formatCurrency,
      convertInlineVndString,
      mapStage,
      _lookupSingleChunk,
      translateDynamicTerm
    };
  }

  parts.CURRENCY_RATES = CURRENCY_RATES;
  parts.hasVietnameseDiacritics = hasVietnameseDiacritics;
  parts.createTranslator = createTranslator;
})();
