const { describe, it, expect } = require('../test-framework');
const { resolveLang, translateLogType } = require('../../modules/gs1/gs1.i18n');
const { buildSchemaOrgJsonLd, escapeHtml } = require('../../modules/gs1/gs1.seo.schema');
const { renderGs1SsrHtml } = require('../../modules/gs1/gs1.seo.renderer');
const { suggestCompleteGs1Code } = require('../../modules/gs1/gs1.checkdigit');

function createResolverMockPool(gtin) {
  const activePath = `/01/${gtin}/21/P001-228`;
  const deletedPath = `/01/${gtin}/21/DEL-999`;
  return {
    queryCount: 0,
    async query(sql, params = []) {
      this.queryCount++;
      const s = String(sql);
      if (s.includes('FROM public.gs1_identities WHERE gs1_path = $1')) {
        if (params[0] === activePath) {
          return {
            rows: [{
              id: 1,
              identity_uuid: '22222222-2222-4222-8222-222222222222',
              entity_type: 'plant',
              entity_id: 228,
              farm_id: 29,
              gln: '8939999000291',
              gtin,
              serial_number: 'P001-228',
              gs1_path: activePath,
              mode: 'sandbox',
              vnuid_hash: '0xabc123456789',
            }],
          };
        }
        if (params[0] === deletedPath) {
          return {
            rows: [{
              id: 2,
              entity_type: 'plant',
              entity_id: 999,
              farm_id: 29,
              gtin,
              serial_number: 'DEL-999',
              gs1_path: deletedPath,
            }],
          };
        }
        return { rows: [] };
      }
      if (s.includes('FROM public.plants WHERE id = $1')) {
        if (params[0] === 228) {
          return {
            rows: [{
              id: 228,
              farm_id: 29,
              tree_code: '001',
              plant_type: 'Sầu riêng Dona',
              plant_variety: 'Dona',
              health_status: 'Tốt',
              deleted_at: null,
              is_deleted: false,
            }],
          };
        }
        return { rows: [{ id: 999, deleted_at: '2026-12-01T00:00:00Z', is_deleted: true }] };
      }
      if (s.includes('FROM public.plant_logs')) {
        return {
          rows: Array.from({ length: 7 }, (_, i) => ({
            log_type: i === 0 ? 'Bón phân' : 'Tưới nước',
            log_date: `2026-12-0${7 - i}`,
            note: `Safe log #${i + 1}`,
          })),
        };
      }
      if (s.includes('FROM public.farms WHERE id = $1')) {
        return {
          rows: [{ id: 29, name: 'Vườn A', puc_code: 'VN-VG-29', vietgap_cert_code: 'VG-2026' }],
        };
      }
      if (s.includes('FROM public.gs1_identities ORDER BY updated_at DESC')) {
        return { rows: [{ gs1_path: activePath, updated_at: new Date('2026-12-07T00:00:00Z') }] };
      }
      return { rows: [] };
    },
  };
}

function invokeGet(router, urlPath, headers = {}, query = {}) {
  return new Promise((resolve, reject) => {
    const outHeaders = {};
    const req = {
      method: 'GET',
      url: urlPath,
      originalUrl: urlPath,
      path: urlPath.split('?')[0],
      headers: { ...headers },
      query: { ...query },
      params: {},
      protocol: 'https',
      get(k) {
        return this.headers[String(k).toLowerCase()];
      },
    };
    const res = {
      statusCode: 200,
      setHeader(k, v) { outHeaders[k.toLowerCase()] = v; },
      status(c) { this.statusCode = c; return this; },
      type(ct) { outHeaders['content-type'] = ct; return this; },
      send(body) { resolve({ status: this.statusCode, headers: outHeaders, body }); },
      redirect(c, loc) { resolve({ status: c, headers: { ...outHeaders, location: loc }, body: '' }); },
      end() { resolve({ status: this.statusCode, headers: outHeaders, body: '' }); },
    };
    router.handle(req, res, (err) => (err ? reject(err) : resolve({ status: 404, headers: outHeaders, body: '' })));
  });
}

describe('Suite 56: GS1 Digital Link SSR Resolver, Backend SEO & VI/EN/ZH Consumer UX', () => {
  it('56.1 [I18N-3LANG] resolves vi, en, zh via query & Accept-Language and translates care events', () => {
    expect(resolveLang({ query: { lang: 'zh' } })).toBe('zh');
    expect(resolveLang({ query: {}, headers: { 'accept-language': 'en-US,en;q=0.9' } })).toBe('en');
    expect(resolveLang({ query: {}, headers: { 'accept-language': 'zh-CN,zh;q=0.9' } })).toBe('zh');
    expect(resolveLang({ query: {}, headers: {} })).toBe('vi');

    expect(translateLogType('Bón phân', 'vi')).toBe('Bón phân');
    expect(translateLogType('Bón phân', 'en')).toBe('Fertilization');
    expect(translateLogType('Bón phân', 'zh')).toBe('施肥管理');
  });

  it('56.2 [SEO-SCHEMA-DLP] escapes XSS, builds valid Schema.org JSON-LD, and leaks 0 finance/PII', () => {
    const gtin = suggestCompleteGs1Code('0893999900029');
    expect(escapeHtml('<script>alert(1)</script>')).toBe('&lt;script&gt;alert(1)&lt;/script&gt;');

    const jsonLd = buildSchemaOrgJsonLd({
      identity: { entity_type: 'plant', entity_id: 228, gtin, gln: '8939999000291', serial_number: 'P001-228' },
      entity: { plant_type: 'Sầu riêng Dona', plant_variety: 'Dona', cost: 485000, revenue: 5000000, phone: '0909000111' },
      farm: { name: 'Vườn A', vietgap_cert_code: 'VG-2026' },
      origin: 'https://dev.plant-book.onrender.com',
      canonicalUrl: `https://dev.plant-book.onrender.com/01/${gtin}/21/P001-228`,
    });
    expect(jsonLd['@type']).toBe('Product');
    expect(jsonLd.gtin14).toBe(gtin);
    const serialized = JSON.stringify(jsonLd);
    expect(serialized.includes('485000')).toBe(false);
    expect(serialized.includes('0909000111')).toBe(false);
  });

  it('56.3 [SSR-UX-A11Y] renders 3-tier WCAG AA HTML in vi/en/zh with 0 emoji & dynamic canonical', () => {
    const gtin = suggestCompleteGs1Code('0893999900029');
    const html = renderGs1SsrHtml({
      identity: { entity_type: 'plant', entity_id: 228, gtin, serial_number: 'P001-228', gs1_path: `/01/${gtin}/21/P001-228`, vnuid_hash: '0xabc123' },
      entity: { plant_type: 'Sầu riêng Dona', plant_variety: 'Dona', health_status: 'Tốt' },
      farm: { name: 'Vườn A' },
      logs: Array.from({ length: 7 }, (_, i) => ({ log_type: 'Thu hoạch', log_date: `2026-12-0${i + 1}`, note: 'Ok' })),
      lang: 'zh',
      origin: 'https://dev.plant-book.onrender.com',
    });
    expect(html.includes('<html lang="zh-CN">')).toBe(true);
    expect(html.includes('<link rel="canonical" href="https://dev.plant-book.onrender.com/01/')).toBe(true);
    expect(html.includes('hreflang="vi"')).toBe(true);
    expect(html.includes('hreflang="zh"')).toBe(true);
    expect(html.includes('application/ld+json')).toBe(true);
    expect(html.includes('prefers-reduced-motion')).toBe(true);
    expect(html.includes('aspect-ratio:16/9')).toBe(true);
    expect(html.includes('min-height:44px')).toBe(true);
    expect(html.includes('采收与分批包装')).toBe(true);
    expect(html.includes('<details style="margin-top:12px">')).toBe(true);
    expect(/[\u{1F300}-\u{1FAFF}]/u.test(html)).toBe(false);
  });

  it('56.4 [RESOLVER-HTTP-PERF] enforces 200/301/304/404/410, robots.txt, sitemap, and <20ms LRU cache hit', async () => {
    const gtin = suggestCompleteGs1Code('0893999900029');
    const mockPool = createResolverMockPool(gtin);
    const dbPath = require.resolve('../../config/db');
    const resolverPath = require.resolve('../../modules/gs1/gs1.resolver.routes');
    const prevDb = require.cache[dbPath];
    require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: mockPool };
    delete require.cache[resolverPath];
    const router = require('../../modules/gs1/gs1.resolver.routes');
    router.gs1SsrCache.clear();

    try {
      const hdr = { 'x-forwarded-proto': 'https', 'x-forwarded-host': 'dev.plant-book.onrender.com' };

      // 200 HTML (zh) + Cache + 304 ETag
      const r200 = await invokeGet(router, `/01/${gtin}/21/P001-228`, hdr, { lang: 'zh' });
      expect(r200.status).toBe(200);
      expect(r200.headers.etag.startsWith('W/"gs1-')).toBe(true);

      const qAfterMiss = mockPool.queryCount;
      const t0 = Date.now();
      const rWarm = await invokeGet(router, `/01/${gtin}/21/P001-228`, { ...hdr, 'if-none-match': r200.headers.etag }, { lang: 'zh' });
      const elapsed = Date.now() - t0;
      expect(rWarm.status).toBe(304);
      expect(mockPool.queryCount).toBe(qAfterMiss);
      expect(elapsed < 20).toBe(true);

      // JSON content negotiation
      const rJson = await invokeGet(router, `/01/${gtin}/21/P001-228`, { ...hdr, accept: 'application/json' });
      expect(rJson.status).toBe(200);
      expect(JSON.parse(rJson.body).schema_org['@type']).toBe('Product');

      // 404 & 410 Gone
      const r404 = await invokeGet(router, `/01/${gtin}/21/NOPE`, hdr);
      expect(r404.status).toBe(404);
      const r410 = await invokeGet(router, `/01/${gtin}/21/DEL-999`, hdr);
      expect(r410.status).toBe(410);

      // robots.txt & sitemap-gs1.xml
      const rRobots = await invokeGet(router, '/robots.txt', hdr);
      expect(rRobots.status).toBe(200);
      expect(rRobots.body.includes('Disallow: /admin')).toBe(true);
      expect(rRobots.body.includes('https://dev.plant-book.onrender.com/sitemap-gs1.xml')).toBe(true);

      const rSitemap = await invokeGet(router, '/sitemap-gs1.xml', hdr);
      expect(rSitemap.status).toBe(200);
      expect(rSitemap.body.includes(`https://dev.plant-book.onrender.com/01/${gtin}/21/P001-228`)).toBe(true);

      // 301 Redirect when switching Render -> NAS
      process.env.GS1_REDIRECT_ORIGIN = 'https://nas.tbsg.vn';
      const r301 = await invokeGet(router, `/01/${gtin}/21/P001-228`, hdr);
      expect(r301.status).toBe(301);
      expect(r301.headers.location).toBe(`https://nas.tbsg.vn/01/${gtin}/21/P001-228`);
    } finally {
      delete process.env.GS1_REDIRECT_ORIGIN;
      if (prevDb) require.cache[dbPath] = prevDb;
      else delete require.cache[dbPath];
      delete require.cache[resolverPath];
    }
  });
});
