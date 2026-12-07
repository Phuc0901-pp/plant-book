const { BACKOFF_POLICY } = require('../constants/cache.constants');

function computeFullJitterBackoff(
  attempt,
  baseMs = BACKOFF_POLICY.BASE_MS,
  capMs = BACKOFF_POLICY.CAP_MS,
  rng = Math.random
) {
  const safeAttempt = Math.max(0, Math.min(30, Number(attempt) || 0));
  const safeBase = Math.max(1, Number(baseMs) || BACKOFF_POLICY.BASE_MS);
  const safeCap = Math.max(safeBase, Number(capMs) || BACKOFF_POLICY.CAP_MS);
  const ceiling = Math.min(safeCap, safeBase * (2 ** safeAttempt));
  const randomFactor = typeof rng === 'function' ? Math.max(0, Math.min(1, Number(rng()))) : Math.random();
  return Math.max(1, Math.floor(randomFactor * ceiling));
}

module.exports = { computeFullJitterBackoff };
