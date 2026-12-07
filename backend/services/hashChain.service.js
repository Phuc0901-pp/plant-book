const activeLockTails = new Map();

async function withInMemoryFarmLock(farmKey, fn) {
  const key = String(farmKey);
  const prevTail = activeLockTails.get(key) || Promise.resolve();
  let release;
  const currentGate = new Promise((resolve) => {
    release = resolve;
  });
  const chainedTail = prevTail.catch(() => {}).then(() => currentGate);
  activeLockTails.set(key, chainedTail);

  await prevTail.catch(() => {});
  try {
    return await fn();
  } finally {
    release();
    if (activeLockTails.get(key) === chainedTail) {
      activeLockTails.delete(key);
    }
  }
}

async function withFarmHashChainLock(farmKey, fn, dbClient = null) {
  if (dbClient && typeof dbClient.query === 'function') {
    await dbClient.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [String(farmKey)]);
    return fn();
  }
  return withInMemoryFarmLock(farmKey, fn);
}

function _getActiveLockCount() {
  return activeLockTails.size;
}

module.exports = {
  withFarmHashChainLock,
  _getActiveLockCount
};
