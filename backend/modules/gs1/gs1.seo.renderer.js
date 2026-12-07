const { SUPPORTED_LANGS, getTranslations, translateLogType } = require('./gs1.i18n');
const { escapeHtml, buildSchemaOrgJsonLd } = require('./gs1.seo.schema');
const { GS1_SSR_CSS } = require('./gs1.seo.styles');

const SVG_SHIELD =
  '<svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 2l7 4v6c0 5-3.5 9.5-7 10-3.5-.5-7-5-7-10V6l7-4z"/><path d="M9 12l2 2 4-4"/></svg>';
const SVG_LEAF =
  '<svg aria-hidden="true" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#047857" stroke-width="1.8"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></svg>';

function formatLogIsoDate(raw) {
  if (!raw) return '—';
  if (raw instanceof Date) return raw.toISOString().slice(0, 10);
  return String(raw).slice(0, 10);
}

function renderLangSwitcher(canonicalUrl, activeLang) {
  const labels = { vi: 'VI', en: 'EN', zh: '中文' };
  return SUPPORTED_LANGS.map((l) => {
    const cls = l === activeLang ? 'lang on' : 'lang';
    return `<a class="${cls}" href="${escapeHtml(canonicalUrl)}?lang=${l}" hreflang="${l}">${labels[l]}</a>`;
  }).join('');
}

function renderTimelineItems(logs, lang) {
  return logs
    .map((log) => {
      const label = translateLogType(log.log_type, lang);
      const dt = formatLogIsoDate(log.log_date);
      const note = log.note ? `<div class="nt">${escapeHtml(log.note)}</div>` : '';
      return `<li><span class="dot" aria-hidden="true"></span><div class="dt">${escapeHtml(dt)}</div><div class="tt">${escapeHtml(label)}</div>${note}</li>`;
    })
    .join('');
}

function renderGs1SsrHtml({ identity, entity, farm, logs = [], lang = 'vi', origin, cspNonce = '' }) {
  const t = getTranslations(lang);
  const canonicalUrl = `${origin}${identity.gs1_path}`;
  const itemName =
    entity?.plant_type || entity?.animal_type || farm?.name || `GS1 #${identity.entity_id}`;
  const title = `${itemName} · ${t.pageSuffix}`;
  const farmName = farm?.name || 'Tanbao AgTech Farm';
  const variety = entity?.plant_variety || entity?.breed || 'VietGAP';
  const health = entity?.health_status || 'Tốt';
  const isAnchored = Boolean(identity.vnuid_hash);
  const proofBadge = isAnchored ? t.verifiedChain : t.verifiedLocal;
  const desc = `${itemName} - ${farmName} (${identity.gs1_path})`;

  const jsonLd = JSON.stringify(
    buildSchemaOrgJsonLd({ identity, entity, farm, origin, canonicalUrl })
  ).replace(/</g, '\\u003c');

  const rawImg = entity?.image_url || entity?.cover_image;
  const safeImg = rawImg && /^https?:\/\//i.test(rawImg) ? rawImg : '';
  const mediaHtml = safeImg
    ? `<img src="${escapeHtml(safeImg)}" alt="${escapeHtml(itemName)}" loading="eager">`
    : SVG_LEAF;

  const recentLogs = logs.slice(0, 5);
  const olderLogs = logs.slice(5);
  const proofHash = identity.vnuid_hash || identity.identity_uuid || '—';
  const nonceAttr = cspNonce ? ` nonce="${escapeHtml(cspNonce)}"` : '';

  const hreflangs = SUPPORTED_LANGS.map(
    (l) => `<link rel="alternate" hreflang="${l}" href="${escapeHtml(canonicalUrl)}?lang=${l}">`
  ).join('\n  ');

  return `<!doctype html>
<html lang="${t.htmlLang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(desc)}">
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}">
  ${hreflangs}
  <link rel="alternate" hreflang="x-default" href="${escapeHtml(canonicalUrl)}">
  <meta property="og:type" content="product">
  <meta property="og:title" content="${escapeHtml(title)}">
  <meta property="og:description" content="${escapeHtml(desc)}">
  <meta property="og:url" content="${escapeHtml(canonicalUrl)}">
  ${safeImg ? `<meta property="og:image" content="${escapeHtml(safeImg)}">` : ''}
  <style>${GS1_SSR_CSS}</style>
  <script type="application/ld+json">${jsonLd}</script>
</head>
<body>
  <div class="wrap">
    <header class="hdr">
      <div class="pill">${SVG_SHIELD}<span>${escapeHtml(t.vietgapBadge)}</span></div>
      <nav class="langs" aria-label="Language">${renderLangSwitcher(canonicalUrl, lang)}</nav>
    </header>
    <main>
      <section class="card">
        <div class="media">${mediaHtml}</div>
        <h1>${escapeHtml(itemName)}</h1>
        <div class="pills"><span class="pill">${SVG_SHIELD}<span>${escapeHtml(proofBadge)}</span></span></div>
        <div class="grid">
          <div class="kv"><span class="k">${escapeHtml(t.farmLabel)}</span><span class="v">${escapeHtml(farmName)}</span></div>
          <div class="kv"><span class="k">${escapeHtml(t.varietyLabel)}</span><span class="v">${escapeHtml(variety)}</span></div>
          <div class="kv"><span class="k">${escapeHtml(t.healthLabel)}</span><span class="v">${escapeHtml(health)}</span></div>
        </div>
      </section>
      <section class="card">
        <h2>${escapeHtml(t.timelineTitle)}</h2>
        ${
          recentLogs.length === 0
            ? `<p class="nt">${escapeHtml(t.timelineEmpty)}</p>`
            : `<ul class="tl">${renderTimelineItems(recentLogs, lang)}</ul>`
        }
        ${
          olderLogs.length > 0
            ? `<details style="margin-top:12px"><summary>${escapeHtml(t.showAllLogs)} (${olderLogs.length})</summary><ul class="tl" style="margin-top:10px">${renderTimelineItems(olderLogs, lang)}</ul></details>`
            : ''
        }
      </section>
      <section class="card">
        <details>
          <summary>${escapeHtml(t.techTitle)}</summary>
          <div class="grid" style="margin-top:8px">
            <div class="kv"><span class="k">GTIN / GLN</span><span class="v mono">${escapeHtml(identity.gtin || identity.gln || '—')}</span></div>
            <div class="kv"><span class="k">Serial / Lot</span><span class="v mono">${escapeHtml(identity.serial_number || identity.lot_code || '—')}</span></div>
          </div>
          <div class="copy-row">
            <span class="mono" id="gs1-link-val">${escapeHtml(canonicalUrl)}</span>
            <button type="button" class="btn" data-copy="gs1-link-val">${escapeHtml(t.copyBtn)}</button>
          </div>
          <div class="copy-row">
            <span class="mono" id="gs1-hash-val">${escapeHtml(proofHash)}</span>
            <button type="button" class="btn" data-copy="gs1-hash-val">${escapeHtml(t.copyBtn)}</button>
          </div>
          <a class="lnk" href="${escapeHtml(canonicalUrl)}?format=json">${escapeHtml(t.viewJson)}</a>
        </details>
      </section>
    </main>
  </div>
  <script${nonceAttr}>
    document.querySelectorAll('[data-copy]').forEach(function(b){
      b.addEventListener('click',function(){
        var el=document.getElementById(b.getAttribute('data-copy'));
        if(!el||!navigator.clipboard)return;
        navigator.clipboard.writeText(el.textContent||'').then(function(){
          var o=b.textContent; b.textContent='${escapeHtml(t.copiedText)}';
          setTimeout(function(){b.textContent=o;},1500);
        });
      });
    });
  </script>
</body>
</html>`;
}

function renderGs1ErrorHtml({ status = 404, lang = 'vi' }) {
  const t = getTranslations(lang);
  const title = status === 410 ? t.goneTitle : t.notFoundTitle;
  const desc = status === 410 ? t.goneDesc : t.notFoundDesc;
  return `<!doctype html>
<html lang="${t.htmlLang}">
<head>
  <meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <meta name="robots" content="noindex, nofollow">
  <style>${GS1_SSR_CSS}</style>
</head>
<body><main class="wrap"><section class="card"><h1>${escapeHtml(title)}</h1><p class="nt">${escapeHtml(desc)}</p></section></main></body>
</html>`;
}

module.exports = { renderGs1SsrHtml, renderGs1ErrorHtml };
