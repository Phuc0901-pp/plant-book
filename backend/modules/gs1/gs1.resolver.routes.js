const express = require('express');
const router = express.Router();
const pool = require('../../config/db');
const { LruCache } = require('../../utils/lruCache');
const { singleflight } = require('../../services/singleflight');
const { resolvePublicOrigin, normalizeHttpOrigin } = require('./gs1.origin');
const { parseGs1DigitalLink } = require('./gs1.digitalLink');
const { resolveLang } = require('./gs1.i18n');
const { computeWeakEtag, buildSchemaOrgJsonLd, escapeHtml } = require('./gs1.seo.schema');
const { renderGs1SsrHtml, renderGs1ErrorHtml } = require('./gs1.seo.renderer');
const { GS1_LINK_TYPES, normalizeLinkType, buildCertificationPayload, buildLocationPayload, renderGs1LinkTypeHtml } = require('./gs1.linktype');
const repo = require('./gs1.repository');

const gs1SsrCache = new LruCache({ maxEntries: 500, defaultTtlMs: 60000 });
const sitemapCache = new LruCache({ maxEntries: 10, defaultTtlMs: 900000 });

async function loadEntityBundle(gs1Path) {
  const identity = await repo.findIdentityByPath(pool, gs1Path);
  if (!identity) return { status: 404 };

  let entity = null;
  let farm = null;
  let logs = [];

  if (identity.entity_type === 'plant') {
    const pRes = await pool.query(
      `SELECT id, farm_id, tree_code, plant_type, plant_variety, health_status, cover_image AS image_url, deleted_at, is_deleted
       FROM public.plants WHERE id = $1 LIMIT 1`,
      [identity.entity_id]
    );
    entity = pRes.rows[0] || null;
    if (!entity || entity.deleted_at || entity.is_deleted) return { status: 410 };

    const lRes = await pool.query(
      `SELECT log_type, log_date, note FROM public.plant_logs
       WHERE plant_id = $1 AND COALESCE(is_deleted, false) = false
       ORDER BY log_date DESC, id DESC LIMIT 10`,
      [entity.id]
    );
    logs = lRes.rows || [];
  } else if (identity.entity_type === 'animal') {
    const aRes = await pool.query(
      `SELECT id, farm_id, animal_code, animal_type, breed, health_status
       FROM public.livestock_animals WHERE id = $1 LIMIT 1`,
      [identity.entity_id]
    );
    entity = aRes.rows[0] || null;
    if (!entity) return { status: 410 };
  } else if (identity.entity_type === 'lot') {
    const lotRes = await pool.query(
      `SELECT id, farm_id, lot_code, gtin, lgtin_path, harvest_date, quantity_kg, phi_verified, status, notes
       FROM public.harvest_lots WHERE id = $1 LIMIT 1`,
      [identity.entity_id]
    );
    const lotRow = lotRes.rows[0] || null;
    if (!lotRow || lotRow.status === 'recalled' || lotRow.status === 'archived') {
      return { status: 410 };
    }
    entity = {
      id: lotRow.id,
      farm_id: lotRow.farm_id,
      tree_code: lotRow.lot_code,
      plant_type: `Lô thu hoạch ${lotRow.lot_code}`,
      plant_variety: `LGTIN · ${Number(lotRow.quantity_kg || 0)} kg`,
      health_status: lotRow.phi_verified ? 'Đạt chuẩn PHI' : 'Đang kiểm tra',
    };
    logs = [
      {
        log_type: 'Thu hoạch',
        log_date: lotRow.harvest_date,
        note: lotRow.notes || `Xuất lô ${lotRow.lot_code} (${Number(lotRow.quantity_kg || 0)} kg)`,
      },
    ];
  }

  const targetFarmId = identity.farm_id || (identity.entity_type === 'farm' ? identity.entity_id : null);
  if (targetFarmId) {
    const fRes = await pool.query(
      `SELECT id, name, puc_code, vietgap_cert_number AS vietgap_cert_code, latitude, longitude
       FROM public.farms WHERE id = $1 LIMIT 1`,
      [targetFarmId]
    );
    farm = fRes.rows[0] || null;
  }

  return { status: 200, identity, entity, farm, logs };
}

async function handleGs1Resolve(req, res) {
  const redirectOrigin = normalizeHttpOrigin(process.env.GS1_REDIRECT_ORIGIN);
  if (redirectOrigin) {
    return res.redirect(301, `${redirectOrigin}${req.originalUrl}`);
  }

  const lang = resolveLang(req);
  const origin = resolvePublicOrigin(req);
  const parsed = req.params.gln
    ? { gs1Path: `/414/${String(req.params.gln).trim()}` }
    : parseGs1DigitalLink(req.originalUrl.split('?')[0]);

  if (!parsed) {
    return res.status(404).type('html').send(renderGs1ErrorHtml({ status: 404, lang }));
  }

  const wantsJson =
    String(req.query.format || '').toLowerCase() === 'json' ||
    String(req.headers.accept || '').includes('application/json');
  const linkType = normalizeLinkType(req.query.linkType);

  const cacheKey = `${origin}|${parsed.gs1Path}|${lang}|${linkType || 'default'}|${wantsJson ? 'json' : 'html'}`;
  let payload = gs1SsrCache.get(cacheKey);

  if (!payload) {
    payload = await singleflight.do(cacheKey, async () => {
      const bundle = await loadEntityBundle(parsed.gs1Path);
      if (bundle.status !== 200) {
        return {
          status: bundle.status,
          contentType: wantsJson ? 'application/json' : 'text/html',
          body: wantsJson
            ? JSON.stringify({ success: false, status: bundle.status, gs1_path: parsed.gs1Path })
            : renderGs1ErrorHtml({ status: bundle.status, lang }),
        };
      }

      if (linkType) {
        if (wantsJson) {
          const jsonObj = linkType === GS1_LINK_TYPES.CERTIFICATION
            ? buildCertificationPayload({ ...bundle, origin })
            : buildLocationPayload({ ...bundle, origin });
          return { status: 200, contentType: 'application/json', body: JSON.stringify(jsonObj) };
        }
        const html = renderGs1LinkTypeHtml({ linkType, ...bundle, lang, origin });
        return { status: 200, contentType: 'text/html', body: html };
      }

      if (wantsJson) {
        const canonicalUrl = `${origin}${bundle.identity.gs1_path}`;
        const body = JSON.stringify({
          success: true,
          lang,
          identity: repo.toUnifiedGs1Dto(bundle.identity, origin),
          farm: bundle.farm ? { id: bundle.farm.id, name: bundle.farm.name, puc_code: bundle.farm.puc_code } : null,
          events: bundle.logs,
          schema_org: buildSchemaOrgJsonLd({ ...bundle, origin, canonicalUrl }),
        });
        return { status: 200, contentType: 'application/json', body };
      }

      const html = renderGs1SsrHtml({
        ...bundle,
        lang,
        origin,
        cspNonce: res.locals?.cspNonce || '',
      });
      return { status: 200, contentType: 'text/html', body: html };
    });
    gs1SsrCache.set(cacheKey, payload);
  }

  const etag = computeWeakEtag(payload.body);
  res.setHeader('ETag', etag);
  res.setHeader('Cache-Control', payload.status === 200 ? 'public, max-age=60' : 'no-store');
  res.setHeader('Vary', 'Accept, Accept-Language');

  if (payload.status === 200 && req.headers['if-none-match'] === etag) {
    return res.status(304).end();
  }
  return res.status(payload.status).type(payload.contentType).send(payload.body);
}

router.get(
  ['/01/:gtin', '/01/:gtin/21/:serial', '/01/:gtin/10/:lot', '/01/:gtin/10/:lot/21/:serial', '/414/:gln'],
  handleGs1Resolve
);

router.get('/robots.txt', (req, res) => {
  const origin = resolvePublicOrigin(req);
  res.type('text/plain').send(
    `User-agent: *\nAllow: /01/\nAllow: /414/\nAllow: /plant/\nAllow: /assets/\nAllow: /crop/\nDisallow: /admin/\nDisallow: /user/\nDisallow: /api/\nDisallow: /config/\nDisallow: /auth/\nDisallow: /backend/\nDisallow: /sub\nSitemap: ${origin}/sitemap-gs1.xml\n`
  );
});

router.get('/sitemap-gs1.xml', async (req, res) => {
  const origin = resolvePublicOrigin(req);
  let xml = sitemapCache.get(origin);
  if (!xml) {
    const r = await pool.query(
      `SELECT gs1_path, updated_at FROM public.gs1_identities ORDER BY updated_at DESC LIMIT 1000`
    );
    const urls = (r.rows || [])
      .map((row) => {
        const lastmod = row.updated_at instanceof Date ? row.updated_at.toISOString().slice(0, 10) : '';
        return `  <url><loc>${escapeHtml(`${origin}${row.gs1_path}`)}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}</url>`;
      })
      .join('\n');
    xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`;
    sitemapCache.set(origin, xml);
  }
  res.type('application/xml').send(xml);
});

module.exports = router;
module.exports.gs1SsrCache = gs1SsrCache;
