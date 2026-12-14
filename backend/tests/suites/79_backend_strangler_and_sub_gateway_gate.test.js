const fs = require('fs');
const path = require('path');
const { describe, it, assert } = require('../test-framework');

describe('Suite 79: Backend 5-Monolith Strangler & Sub-Gateway Architecture Gate', () => {
  const rootDir = path.join(__dirname, '../../..');
  const backendDir = path.join(rootDir, 'backend');

  function countLines(filePath) {
    return fs.readFileSync(filePath, 'utf8').split(/\r?\n/).length;
  }

  function hasComments(src) {
    const stripped = src.replace(/(?:https?:|\$\{[^}]+\}:)\/\/[^\s'"]+/g, '');
    return /\/\/|\/\*/.test(stripped);
  }

  function walkJs(dirPath, out = []) {
    for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
      const full = path.join(dirPath, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === 'vendor' || entry.name === 'node_modules') continue;
        walkJs(full, out);
      } else if (entry.name.endsWith('.js')) {
        out.push(full);
      }
    }
    return out;
  }

  it('79.1 All 5 refactored backend route shells are slim routers under 200 lines and load cleanly', () => {
    const shells = [
      'routes/farms.js',
      'routes/supplies.js',
      'routes/plants/core.routes.js',
      'routes/plants/media-logs.routes.js',
      'routes/plants/nfc.routes.js'
    ];
    for (const rel of shells) {
      const abs = path.join(backendDir, rel);
      const lines = countLines(abs);
      assert.ok(lines > 10 && lines < 200, `${rel} expected < 200 lines, got ${lines}`);
      const loaded = require(abs);
      assert.ok(loaded && Array.isArray(loaded.stack) && loaded.stack.length > 0, `${rel} must export an Express router`);
    }
  });

  it('79.2 All extracted backend Strangler service modules are <= 175 lines and 0 comments', () => {
    const serviceDirs = ['services/farms', 'services/supplies', 'services/plants'];
    let totalModules = 0;
    for (const dirRel of serviceDirs) {
      const absDir = path.join(backendDir, dirRel);
      assert.ok(fs.existsSync(absDir), `${dirRel} must exist`);
      const files = fs.readdirSync(absDir).filter(f => f.endsWith('.js')).sort();
      assert.ok(files.length >= 13, `${dirRel} expected >= 13 service files`);
      for (const f of files) {
        const abs = path.join(absDir, f);
        const src = fs.readFileSync(abs, 'utf8');
        const lines = src.split(/\r?\n/).length;
        assert.ok(lines <= 175, `${dirRel}/${f} has ${lines} lines (> 175)`);
        assert.strictEqual(hasComments(src), false, `${dirRel}/${f} must have 0 comments`);
        totalModules += 1;
      }
    }
    assert.ok(totalModules >= 80, `Expected >= 80 backend Strangler modules, got ${totalModules}`);
  });

  it('79.3 Sub-Gateway orchestrator and 9 modules comply with <= 175 lines, 0 comments, 0 onclick= and sub.html wiring', () => {
    const subMain = path.join(rootDir, 'frontend/public/js/sub-gateway.js');
    const subDir = path.join(rootDir, 'frontend/public/js/modules/sub-gateway');
    const subHtml = fs.readFileSync(path.join(rootDir, 'frontend/public/sub.html'), 'utf8');
    assert.ok(countLines(subMain) < 450, 'sub-gateway.js must be < 450 lines');

    const mods = fs.readdirSync(subDir).filter(f => f.endsWith('.js')).sort();
    assert.strictEqual(mods.length, 9);
    for (const f of mods) {
      const abs = path.join(subDir, f);
      const src = fs.readFileSync(abs, 'utf8');
      assert.ok(src.split(/\r?\n/).length <= 175, `sub-gateway/${f} must be <= 175 lines`);
      assert.strictEqual(hasComments(src), false, `sub-gateway/${f} must have 0 comments`);
      assert.strictEqual(src.includes('onclick='), false, `sub-gateway/${f} must have 0 onclick=`);
      assert.ok(subHtml.includes(`/js/modules/sub-gateway/${f}`), `sub.html must load ${f}`);
    }
  });

  it('79.4 Zero Frontend JS files exceed 1,200 lines and >= 87% are <= 180 lines', () => {
    const allFeJs = walkJs(path.join(rootDir, 'frontend'));
    const over1200 = [];
    let le180 = 0;
    for (const f of allFeJs) {
      const lines = countLines(f);
      if (lines > 1200) over1200.push(`${path.relative(rootDir, f)} (${lines})`);
      if (lines <= 180) le180 += 1;
    }
    assert.strictEqual(over1200.length, 0, `Unexpected FE files > 1200 lines: ${over1200.join(', ')}`);
    const ratio = le180 / allFeJs.length;
    assert.ok(ratio >= 0.87, `Expected >= 87% FE files <= 180 lines, got ${(ratio * 100).toFixed(1)}%`);
  });
});
