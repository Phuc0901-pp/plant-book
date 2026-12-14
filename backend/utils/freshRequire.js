const fs = require('fs');
const path = require('path');

function purgeServiceDir(absDir, prefixes = null) {
  if (!fs.existsSync(absDir)) return;
  for (const name of fs.readdirSync(absDir)) {
    if (!name.endsWith('.js')) continue;
    if (Array.isArray(prefixes) && !prefixes.some(p => name.startsWith(p))) continue;
    const full = path.join(absDir, name);
    try {
      const resolved = require.resolve(full);
      delete require.cache[resolved];
    } catch (_) {}
  }
}

module.exports = { purgeServiceDir };
