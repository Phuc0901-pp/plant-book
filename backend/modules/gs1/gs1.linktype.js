const { escapeHtml } = require('./gs1.seo.schema');
const { GS1_SSR_CSS } = require('./gs1.seo.styles');
const { getTranslations, translateLogType } = require('./gs1.i18n');

const GS1_LINK_TYPES = Object.freeze({
  CERTIFICATION: 'gs1:certificationInfo',
  LOCATION: 'gs1:locationInfo',
});

function normalizeLinkType(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return null;
  if (s === 'gs1:certificationinfo' || s === 'certificationinfo') return GS1_LINK_TYPES.CERTIFICATION;
  if (s === 'gs1:locationinfo' || s === 'locationinfo') return GS1_LINK_TYPES.LOCATION;
  return null;
}

function buildCertificationPayload({ identity, entity, farm, logs = [], origin }) {
  return {
    success: true,
    linkType: GS1_LINK_TYPES.CERTIFICATION,
    gs1_path: identity.gs1_path,
    canonical_url: `${origin}${identity.gs1_path}`,
    product: entity?.plant_type || entity?.animal_type || farm?.name || `GS1 #${identity.entity_id}`,
    variety: entity?.plant_variety || entity?.breed || null,
    vietgap_cert_number: farm?.vietgap_cert_code || farm?.puc_code || null,
    phi_status: entity?.health_status || 'Tốt',
    vnuid_hash: identity.vnuid_hash || null,
    audit_events: logs.slice(0, 10),
  };
}

function buildLocationPayload({ identity, entity, farm, origin }) {
  const lat = farm?.latitude != null ? Number(farm.latitude) : null;
  const lng = farm?.longitude != null ? Number(farm.longitude) : null;
  return {
    success: true,
    linkType: GS1_LINK_TYPES.LOCATION,
    gs1_path: identity.gs1_path,
    canonical_url: `${origin}${identity.gs1_path}`,
    farm_name: farm?.name || 'Tanbao AgTech Farm',
    puc_code: farm?.puc_code || null,
    gln: identity.gln || null,
    coordinates: lat != null && lng != null ? { lat, lng, srid: 4326 } : null,
    map_url: lat != null && lng != null ? `https://maps.google.com/?q=${lat},${lng}` : null,
    subject: entity?.tree_code || entity?.animal_code || identity.serial_number || identity.lot_code || null,
  };
}

function renderGs1LinkTypeHtml({ linkType, identity, entity, farm, logs = [], lang = 'vi', origin }) {
  const t = getTranslations(lang);
  const passportUrl = `${origin}${identity.gs1_path}?lang=${lang}`;
  const isCert = linkType === GS1_LINK_TYPES.CERTIFICATION;
  const heading = isCert
    ? `${t.vietgapBadge} · ${entity?.plant_type || farm?.name || 'GS1'}`
    : `${t.farmLabel}: ${farm?.name || 'Tanbao AgTech'}`;

  let bodyHtml = '';
  if (isCert) {
    const cert = buildCertificationPayload({ identity, entity, farm, logs, origin });
    const rows = cert.audit_events
      .map((l) => `<li><span class="dot" aria-hidden="true"></span><div class="dt">${escapeHtml(String(l.log_date || '').slice(0, 10))}</div><div class="tt">${escapeHtml(translateLogType(l.log_type, lang))}</div></li>`)
      .join('');
    bodyHtml = `
      <div class="grid">
        <div class="kv"><span class="k">VietGAP / PUC</span><span class="v mono">${escapeHtml(cert.vietgap_cert_number || 'VietGAP Verified')}</span></div>
        <div class="kv"><span class="k">VNUID Hash</span><span class="v mono">${escapeHtml(cert.vnuid_hash || identity.identity_uuid || '—')}</span></div>
        <div class="kv"><span class="k">${escapeHtml(t.healthLabel)}</span><span class="v">${escapeHtml(cert.phi_status)}</span></div>
      </div>
      <h2 style="margin-top:16px">${escapeHtml(t.timelineTitle)}</h2>
      ${rows ? `<ul class="tl">${rows}</ul>` : `<p class="nt">${escapeHtml(t.timelineEmpty)}</p>`}`;
  } else {
    const loc = buildLocationPayload({ identity, entity, farm, origin });
    const coordStr = loc.coordinates ? `${loc.coordinates.lat.toFixed(6)}, ${loc.coordinates.lng.toFixed(6)}` : 'WGS-84 Pending';
    bodyHtml = `
      <div class="grid">
        <div class="kv"><span class="k">GLN (AI 414)</span><span class="v mono">${escapeHtml(loc.gln || '—')}</span></div>
        <div class="kv"><span class="k">PUC Code</span><span class="v mono">${escapeHtml(loc.puc_code || '—')}</span></div>
        <div class="kv"><span class="k">WGS-84 (SRID 4326)</span><span class="v mono">${escapeHtml(coordStr)}</span></div>
      </div>
      ${loc.map_url ? `<a class="lnk" href="${escapeHtml(loc.map_url)}" target="_blank" rel="noopener">Google Maps (${escapeHtml(coordStr)})</a>` : ''}`;
  }

  return `<!doctype html>
<html lang="${t.htmlLang}">
<head>
  <meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(heading)}</title>
  <link rel="canonical" href="${escapeHtml(origin + identity.gs1_path)}">
  <style>${GS1_SSR_CSS}</style>
</head>
<body>
  <main class="wrap">
    <section class="card">
      <div class="pills"><span class="pill">${escapeHtml(linkType)}</span></div>
      <h1>${escapeHtml(heading)}</h1>
      ${bodyHtml}
      <div style="margin-top:16px; display:flex; gap:12px; flex-wrap:wrap;">
        <a class="btn" href="${escapeHtml(passportUrl)}">${escapeHtml(t.pageSuffix)}</a>
        <a class="lnk" href="${escapeHtml(origin + identity.gs1_path)}?linkType=${escapeHtml(linkType)}&amp;format=json">${escapeHtml(t.viewJson)}</a>
      </div>
    </section>
  </main>
</body>
</html>`;
}

module.exports = {
  GS1_LINK_TYPES,
  normalizeLinkType,
  buildCertificationPayload,
  buildLocationPayload,
  renderGs1LinkTypeHtml,
};
