const crypto = require('crypto');

function computeWeakEtag(payload) {
  const serialized = typeof payload === 'string' ? payload : JSON.stringify(payload ?? null);
  const digest = crypto.createHash('sha256').update(serialized, 'utf8').digest('base64url').slice(0, 22);
  return `W/"${digest}"`;
}

function checkConditionalEtag(req, res, payload) {
  const etag = computeWeakEtag(payload);
  if (res && typeof res.setHeader === 'function') {
    res.setHeader('ETag', etag);
  }
  const rawIfNoneMatch = req && req.headers ? (req.headers['if-none-match'] || req.headers['If-None-Match']) : null;
  if (!rawIfNoneMatch) {
    return { matched: false, etag };
  }
  const candidates = String(rawIfNoneMatch)
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
  const matched = candidates.includes('*') || candidates.includes(etag);
  return { matched, etag };
}

module.exports = {
  computeWeakEtag,
  checkConditionalEtag
};
