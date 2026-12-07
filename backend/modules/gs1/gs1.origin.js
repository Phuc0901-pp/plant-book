const { SAFE_HOSTNAME_REGEX } = require('./gs1.constants');

function stripTrailingSlashes(raw) {
  return String(raw || '').trim().replace(/\/+$/, '');
}

function normalizeHttpOrigin(raw) {
  const trimmed = stripTrailingSlashes(raw);
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    return `${parsed.protocol}//${parsed.host}`;
  } catch (_) {
    return '';
  }
}

/**
 * Resolves the active public origin dynamically (5-tier priority):
 * 1. GS1_PUBLIC_ORIGIN -> 2. PUBLIC_BASE_URL/BASE_URL -> 3. RENDER_EXTERNAL_URL
 * -> 4. validated request host/proto -> 5. local fallback.
 */
function resolvePublicOrigin(req = null, env = process.env) {
  const candidates = [
    env.GS1_PUBLIC_ORIGIN,
    env.PUBLIC_BASE_URL,
    env.BASE_URL,
    env.RENDER_EXTERNAL_URL,
  ];
  for (const cand of candidates) {
    const valid = normalizeHttpOrigin(cand);
    if (valid) return valid;
  }

  if (req && req.headers) {
    const rawProto = String(
      req.headers['x-forwarded-proto'] || req.protocol || 'https'
    )
      .split(',')[0]
      .trim()
      .toLowerCase();
    const proto = rawProto === 'http' || rawProto === 'https' ? rawProto : 'https';
    const rawHost = String(
      req.headers['x-forwarded-host'] || req.headers.host || ''
    )
      .split(',')[0]
      .trim();
    if (rawHost && SAFE_HOSTNAME_REGEX.test(rawHost) && !rawHost.includes('..')) {
      return `${proto}://${rawHost}`;
    }
  }

  const port = Number(env.PORT) || 10000;
  return `http://localhost:${port}`;
}

module.exports = {
  resolvePublicOrigin,
  normalizeHttpOrigin,
  stripTrailingSlashes,
};
