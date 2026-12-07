function normalizeIp(raw) {
  if (!raw) return '';
  let ip = String(raw).trim();
  if (ip.includes(',')) {
    ip = ip.split(',')[0].trim();
  }
  if (ip.startsWith('::ffff:')) {
    ip = ip.slice(7);
  }
  if (ip === '::1') {
    ip = '127.0.0.1';
  }
  return ip;
}

function isLoopbackOrPrivateProxy(ip) {
  const clean = normalizeIp(ip);
  if (!clean) return false;
  if (clean === '127.0.0.1' || clean === 'localhost') return true;
  const parts = clean.split('.');
  if (parts.length !== 4) return false;
  const a = Number(parts[0]);
  const b = Number(parts[1]);
  if (a === 10) return true;
  if (a === 192 && b === 168) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  return false;
}

function isTrustedProxyPeer(peerIp, env = process.env) {
  const clean = normalizeIp(peerIp);
  if (!clean) return false;
  if (clean === '127.0.0.1') return true;
  const allowPrivateProxies = String((env && env.TRUST_PRIVATE_PROXIES) || 'true').toLowerCase() !== 'false';
  if (allowPrivateProxies && isLoopbackOrPrivateProxy(clean)) return true;
  const explicitRaw = env && env.TRUSTED_PROXY_IPS ? String(env.TRUSTED_PROXY_IPS) : '';
  if (!explicitRaw) return false;
  const explicit = explicitRaw.split(/[,\s;]+/).map(normalizeIp).filter(Boolean);
  return explicit.includes(clean);
}

function resolveRightmostNonProxyIp(xffHeader, env = process.env) {
  const hops = String(xffHeader || '')
    .split(',')
    .map(normalizeIp)
    .filter(Boolean);
  if (hops.length === 0) return '';
  for (let i = hops.length - 1; i >= 0; i--) {
    if (!isTrustedProxyPeer(hops[i], env)) {
      return hops[i];
    }
  }
  return hops[hops.length - 1];
}

function extractTrustedClientIp(req, env = process.env) {
  if (!req) return '';
  const directPeer = normalizeIp(
    req.ip ||
    (req.socket && req.socket.remoteAddress) ||
    (req.connection && req.connection.remoteAddress) ||
    ''
  );
  const headers = req.headers || {};
  const hasForwardHeaders = Boolean(headers['cf-connecting-ip'] || headers['x-real-ip'] || headers['x-forwarded-for']);

  if (!directPeer && hasForwardHeaders) {
    if (headers['cf-connecting-ip']) return normalizeIp(headers['cf-connecting-ip']);
    if (headers['x-real-ip']) return normalizeIp(headers['x-real-ip']);
    return resolveRightmostNonProxyIp(headers['x-forwarded-for'], env);
  }

  if (directPeer && isTrustedProxyPeer(directPeer, env)) {
    if (headers['cf-connecting-ip']) return normalizeIp(headers['cf-connecting-ip']);
    if (headers['x-real-ip']) return normalizeIp(headers['x-real-ip']);
    if (headers['x-forwarded-for']) return resolveRightmostNonProxyIp(headers['x-forwarded-for'], env);
  }

  return directPeer;
}

module.exports = {
  normalizeIp,
  isLoopbackOrPrivateProxy,
  isTrustedProxyPeer,
  extractTrustedClientIp
};
