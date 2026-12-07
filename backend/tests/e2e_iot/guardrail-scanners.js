const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const JS_REGEX_PREFIX_KEYWORDS = new Set([
  'return', 'typeof', 'void', 'delete', 'await', 'yield',
  'throw', 'case', 'in', 'of', 'else', 'do', 'new', 'export', 'default'
]);

const JS_REGEX_PREFIX_CHARS = new Set([
  '=', '(', '[', ',', ':', ';', '!', '&', '|', '?', '{', '}', '~', '^', '+', '-', '*', '%', '<', '>'
]);

const JS_CONDITIONAL_KEYWORDS = new Set(['if', 'while', 'for', 'with']);

function scanJsComments(source, filePath) {
  const violations = [];
  let line = 1;
  let state = 'CODE';
  let prevSigChar = '';
  let prevWord = '';
  let wordIsProperty = false;
  let prevNonSpaceRaw = '';
  const parenStack = [];
  const templateStack = [];
  let inRegexClass = false;

  const pushWordOrChar = (ch, idx) => {
    if (/[A-Za-z0-9_$]/.test(ch)) {
      if (prevWord === '' && prevSigChar === '.') {
        wordIsProperty = true;
      }
      prevWord += ch;
      prevSigChar = '';
    } else if (!/\s/.test(ch)) {
      if ((ch === '+' && idx > 0 && source[idx - 1] === '+') || (ch === '-' && idx > 0 && source[idx - 1] === '-')) {
        prevSigChar = ch + ch;
      } else {
        prevSigChar = ch;
      }
      prevWord = '';
      wordIsProperty = false;
    }
    if (!/\s/.test(ch)) {
      prevNonSpaceRaw = ch;
    }
  };

  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    const next = source[i + 1] || '';

    if (ch === '\n') {
      line += 1;
      if (state === 'CODE') {
        prevWord = '';
        wordIsProperty = false;
      }
      continue;
    }

    if (state === 'SINGLE_QUOTE') {
      if (ch === '\\') {
        i += 1;
        if (source[i] === '\n') line += 1;
        continue;
      }
      if (ch === "'") {
        state = 'CODE';
        prevSigChar = "'";
        prevWord = '';
        wordIsProperty = false;
        prevNonSpaceRaw = "'";
      }
      continue;
    }

    if (state === 'DOUBLE_QUOTE') {
      if (ch === '\\') {
        i += 1;
        if (source[i] === '\n') line += 1;
        continue;
      }
      if (ch === '"') {
        state = 'CODE';
        prevSigChar = '"';
        prevWord = '';
        wordIsProperty = false;
        prevNonSpaceRaw = '"';
      }
      continue;
    }

    if (state === 'BACKTICK') {
      if (ch === '\\') {
        i += 1;
        if (source[i] === '\n') line += 1;
        continue;
      }
      if (ch === '$' && next === '{') {
        templateStack.push({ braceDepth: 1 });
        state = 'CODE';
        prevSigChar = '{';
        prevWord = '';
        wordIsProperty = false;
        prevNonSpaceRaw = '{';
        i += 1;
        continue;
      }
      if (ch === '`') {
        state = 'CODE';
        prevSigChar = '`';
        prevWord = '';
        wordIsProperty = false;
        prevNonSpaceRaw = '`';
      }
      continue;
    }

    if (state === 'REGEX') {
      if (ch === '\\') {
        i += 1;
        if (source[i] === '\n') line += 1;
        continue;
      }
      if (ch === '[' && !inRegexClass) {
        inRegexClass = true;
        continue;
      }
      if (ch === ']' && inRegexClass) {
        inRegexClass = false;
        continue;
      }
      if (ch === '/' && !inRegexClass) {
        state = 'CODE';
        prevSigChar = '/';
        prevWord = '';
        wordIsProperty = false;
        prevNonSpaceRaw = '/';
        while (i + 1 < source.length && /[a-z]/i.test(source[i + 1])) {
          i += 1;
        }
      }
      continue;
    }

    if (templateStack.length > 0) {
      const top = templateStack[templateStack.length - 1];
      if (ch === '{') {
        top.braceDepth += 1;
      } else if (ch === '}') {
        top.braceDepth -= 1;
        if (top.braceDepth === 0) {
          templateStack.pop();
          state = 'BACKTICK';
          continue;
        }
      }
    }

    if (ch === "'") {
      state = 'SINGLE_QUOTE';
      continue;
    }
    if (ch === '"') {
      state = 'DOUBLE_QUOTE';
      continue;
    }
    if (ch === '`') {
      state = 'BACKTICK';
      continue;
    }

    if (ch === '(') {
      const isCondParen = !wordIsProperty && JS_CONDITIONAL_KEYWORDS.has(prevWord);
      parenStack.push(isCondParen ? 'COND' : 'EXPR');
      pushWordOrChar(ch, i);
      continue;
    }

    if (ch === ')') {
      const kind = parenStack.pop();
      if (kind === 'COND') {
        prevSigChar = 'COND_CLOSE';
        prevWord = '';
        wordIsProperty = false;
        prevNonSpaceRaw = ')';
      } else {
        pushWordOrChar(ch, i);
      }
      continue;
    }

    if (ch === '/') {
      if (next === '/') {
        violations.push({ file: filePath, line, type: 'JS_LINE_COMMENT' });
        while (i + 1 < source.length && source[i + 1] !== '\n') {
          i += 1;
        }
        continue;
      }
      if (next === '*') {
        violations.push({ file: filePath, line, type: 'JS_BLOCK_COMMENT' });
        i += 2;
        while (i < source.length) {
          if (source[i] === '\n') line += 1;
          if (source[i] === '*' && source[i + 1] === '/') {
            i += 1;
            break;
          }
          i += 1;
        }
        continue;
      }
      const isRegexStart = (prevSigChar === '' && prevWord === '')
        || prevSigChar === 'COND_CLOSE'
        || JS_REGEX_PREFIX_CHARS.has(prevSigChar)
        || (!wordIsProperty && JS_REGEX_PREFIX_KEYWORDS.has(prevWord));
      if (isRegexStart) {
        state = 'REGEX';
        inRegexClass = false;
        continue;
      }
    }

    pushWordOrChar(ch, i);
  }

  return violations;
}

function scanDartComments(source, filePath) {
  const violations = [];
  let line = 1;
  let state = 'CODE';
  let isRaw = false;
  const stringStack = [];

  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    const next = source[i + 1] || '';
    const third = source[i + 2] || '';

    if (ch === '\n') {
      line += 1;
      continue;
    }

    if (state === 'SINGLE_QUOTE') {
      if (!isRaw && ch === '\\') {
        i += 1;
        if (source[i] === '\n') line += 1;
        continue;
      }
      if (!isRaw && ch === '$' && next === '{') {
        stringStack.push({ state, isRaw, braceDepth: 1 });
        state = 'CODE';
        isRaw = false;
        i += 1;
        continue;
      }
      if (ch === "'") {
        state = 'CODE';
        isRaw = false;
      }
      continue;
    }

    if (state === 'DOUBLE_QUOTE') {
      if (!isRaw && ch === '\\') {
        i += 1;
        if (source[i] === '\n') line += 1;
        continue;
      }
      if (!isRaw && ch === '$' && next === '{') {
        stringStack.push({ state, isRaw, braceDepth: 1 });
        state = 'CODE';
        isRaw = false;
        i += 1;
        continue;
      }
      if (ch === '"') {
        state = 'CODE';
        isRaw = false;
      }
      continue;
    }

    if (state === 'TRIPLE_SINGLE') {
      if (!isRaw && ch === '\\') {
        i += 1;
        if (source[i] === '\n') line += 1;
        continue;
      }
      if (!isRaw && ch === '$' && next === '{') {
        stringStack.push({ state, isRaw, braceDepth: 1 });
        state = 'CODE';
        isRaw = false;
        i += 1;
        continue;
      }
      if (ch === "'" && next === "'" && third === "'") {
        state = 'CODE';
        isRaw = false;
        i += 2;
      }
      continue;
    }

    if (state === 'TRIPLE_DOUBLE') {
      if (!isRaw && ch === '\\') {
        i += 1;
        if (source[i] === '\n') line += 1;
        continue;
      }
      if (!isRaw && ch === '$' && next === '{') {
        stringStack.push({ state, isRaw, braceDepth: 1 });
        state = 'CODE';
        isRaw = false;
        i += 1;
        continue;
      }
      if (ch === '"' && next === '"' && third === '"') {
        state = 'CODE';
        isRaw = false;
        i += 2;
      }
      continue;
    }

    if (ch === 'r' && (next === "'" || next === '"')) {
      const q = next;
      const q2 = source[i + 2] || '';
      const q3 = source[i + 3] || '';
      isRaw = true;
      if (q2 === q && q3 === q) {
        state = q === "'" ? 'TRIPLE_SINGLE' : 'TRIPLE_DOUBLE';
        i += 3;
      } else {
        state = q === "'" ? 'SINGLE_QUOTE' : 'DOUBLE_QUOTE';
        i += 1;
      }
      continue;
    }

    if (ch === "'") {
      isRaw = false;
      if (next === "'" && third === "'") {
        state = 'TRIPLE_SINGLE';
        i += 2;
      } else {
        state = 'SINGLE_QUOTE';
      }
      continue;
    }

    if (ch === '"') {
      isRaw = false;
      if (next === '"' && third === '"') {
        state = 'TRIPLE_DOUBLE';
        i += 2;
      } else {
        state = 'DOUBLE_QUOTE';
      }
      continue;
    }

    if (ch === '/' && next === '/') {
      violations.push({
        file: filePath,
        line,
        type: third === '/' ? 'DART_DOC_COMMENT' : 'DART_LINE_COMMENT'
      });
      while (i + 1 < source.length && source[i + 1] !== '\n') {
        i += 1;
      }
      continue;
    }

    if (ch === '/' && next === '*') {
      violations.push({ file: filePath, line, type: 'DART_BLOCK_COMMENT' });
      let depth = 1;
      i += 2;
      while (i < source.length && depth > 0) {
        if (source[i] === '\n') line += 1;
        if (source[i] === '/' && source[i + 1] === '*') {
          depth += 1;
          i += 1;
        } else if (source[i] === '*' && source[i + 1] === '/') {
          depth -= 1;
          i += 1;
        }
        i += 1;
      }
      i -= 1;
      continue;
    }

    if (stringStack.length > 0) {
      const top = stringStack[stringStack.length - 1];
      if (ch === '{') {
        top.braceDepth += 1;
      } else if (ch === '}') {
        top.braceDepth -= 1;
        if (top.braceDepth === 0) {
          const restored = stringStack.pop();
          state = restored.state;
          isRaw = restored.isRaw;
        }
      }
    }
  }

  return violations;
}

function scanCssComments(source, filePath, lineOffset = 0) {
  const violations = [];
  let line = 1 + lineOffset;
  let state = 'CODE';
  let urlDepth = 0;

  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    const next = source[i + 1] || '';

    if (ch === '\n') {
      line += 1;
      continue;
    }

    if (state === 'SINGLE_QUOTE') {
      if (ch === '\\') {
        i += 1;
        if (source[i] === '\n') line += 1;
        continue;
      }
      if (ch === "'") state = 'CODE';
      continue;
    }

    if (state === 'DOUBLE_QUOTE') {
      if (ch === '\\') {
        i += 1;
        if (source[i] === '\n') line += 1;
        continue;
      }
      if (ch === '"') state = 'CODE';
      continue;
    }

    if (ch === "'") {
      state = 'SINGLE_QUOTE';
      continue;
    }
    if (ch === '"') {
      state = 'DOUBLE_QUOTE';
      continue;
    }

    if (urlDepth > 0) {
      if (ch === '(') urlDepth += 1;
      else if (ch === ')') urlDepth -= 1;
      continue;
    }

    if ((ch === 'u' || ch === 'U') && source.slice(i, i + 4).toLowerCase() === 'url(') {
      urlDepth = 1;
      i += 3;
      continue;
    }

    if (ch === '/' && next === '*') {
      violations.push({ file: filePath, line, type: 'CSS_BLOCK_COMMENT' });
      i += 2;
      while (i < source.length) {
        if (source[i] === '\n') line += 1;
        if (source[i] === '*' && source[i + 1] === '/') {
          i += 1;
          break;
        }
        i += 1;
      }
    }
  }

  return violations;
}

function scanYamlComments(source, filePath) {
  const violations = [];
  const lines = source.split(/\r?\n/);
  let state = 'CODE';
  let inBlockScalar = false;
  let blockParentIndent = -1;
  let blockContentIndent = -1;

  for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
    const rawLine = lines[lineIdx];
    const lineNum = lineIdx + 1;
    const indentMatch = /^([ \t]*)/.exec(rawLine);
    const indent = indentMatch ? indentMatch[1].length : 0;
    const trimmed = rawLine.trim();

    if (inBlockScalar) {
      if (trimmed.length === 0) {
        continue;
      }
      if (blockContentIndent === -1) {
        if (indent > blockParentIndent) {
          blockContentIndent = indent;
          continue;
        }
        inBlockScalar = false;
        blockParentIndent = -1;
        blockContentIndent = -1;
      } else if (indent >= blockContentIndent) {
        continue;
      } else {
        inBlockScalar = false;
        blockParentIndent = -1;
        blockContentIndent = -1;
      }
    }

    let codePart = '';
    for (let i = 0; i < rawLine.length; i++) {
      const ch = rawLine[i];
      const next = rawLine[i + 1] || '';
      const prev = i > 0 ? rawLine[i - 1] : '\n';

      if (state === 'SINGLE_QUOTE') {
        if (ch === "'" && next === "'") {
          i += 1;
          continue;
        }
        if (ch === "'") state = 'CODE';
        continue;
      }

      if (state === 'DOUBLE_QUOTE') {
        if (ch === '\\') {
          i += 1;
          continue;
        }
        if (ch === '"') state = 'CODE';
        continue;
      }

      if (ch === "'") {
        state = 'SINGLE_QUOTE';
        codePart += ch;
        continue;
      }
      if (ch === '"') {
        state = 'DOUBLE_QUOTE';
        codePart += ch;
        continue;
      }

      if (ch === '#' && (i === 0 || prev === ' ' || prev === '\t')) {
        violations.push({ file: filePath, line: lineNum, type: 'YAML_COMMENT' });
        break;
      }

      codePart += ch;
    }

    if (state === 'CODE' && /(?::|(?:^|\s)-)\s+[|>](?:[+-]\d*|\d+[+-]?)?\s*$/.test(codePart)) {
      inBlockScalar = true;
      blockParentIndent = indent;
      blockContentIndent = -1;
    }
  }

  return violations;
}

function scanHtmlComments(source, filePath) {
  const violations = [];
  const isTemplate = String(filePath || '').toLowerCase().endsWith('.template.html');
  const includeRe = /^<!--\s*@include\s+(['"])[^'"]+\1\s*-->$/;
  const scriptCloseRe = /<\/script>/gi;
  const styleCloseRe = /<\/style>/gi;
  let line = 1;

  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (ch === '\n') {
      line += 1;
      continue;
    }
    if (ch !== '<') {
      continue;
    }

    if (source.startsWith('<!--', i)) {
      const endIdx = source.indexOf('-->', i + 4);
      const commentBody = endIdx >= 0 ? source.slice(i, endIdx + 3) : source.slice(i);
      if (isTemplate && includeRe.test(commentBody.trim())) {
        const nlCount = (commentBody.match(/\n/g) || []).length;
        line += nlCount;
        i = endIdx >= 0 ? endIdx + 2 : source.length;
        continue;
      }
      violations.push({ file: filePath, line, type: 'HTML_COMMENT' });
      if (endIdx >= 0) {
        const nlCount = (commentBody.match(/\n/g) || []).length;
        line += nlCount;
        i = endIdx + 2;
      } else {
        break;
      }
      continue;
    }

    if (source.slice(i, i + 7).toLowerCase() === '<script') {
      const tagOpenEnd = source.indexOf('>', i);
      if (tagOpenEnd >= 0) {
        const tagHeader = source.slice(i, tagOpenEnd + 1);
        scriptCloseRe.lastIndex = tagOpenEnd + 1;
        const closeMatch = scriptCloseRe.exec(source);
        const closeIdx = closeMatch ? closeMatch.index : -1;
        if (closeIdx >= 0) {
          const hasSrc = /\bsrc\s*=/.test(tagHeader.toLowerCase());
          const typeMatch = /\btype\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(tagHeader);
          const scriptType = typeMatch ? String(typeMatch[1] || typeMatch[2] || typeMatch[3] || '').trim().toLowerCase() : '';
          const isJsScript = !scriptType
            || scriptType === 'text/javascript'
            || scriptType === 'application/javascript'
            || scriptType === 'module'
            || scriptType === 'text/ecmascript'
            || scriptType === 'application/ecmascript';
          if (!hasSrc && isJsScript) {
            const prefixLines = (source.slice(0, tagOpenEnd + 1).match(/\n/g) || []).length;
            const body = source.slice(tagOpenEnd + 1, closeIdx);
            const jsIssues = scanJsComments(body, filePath).map((v) => ({
              ...v,
              line: v.line + prefixLines
            }));
            violations.push(...jsIssues);
          }
          line += (source.slice(i, closeIdx + 9).match(/\n/g) || []).length;
          i = closeIdx + 8;
          continue;
        }
      }
    }

    if (source.slice(i, i + 6).toLowerCase() === '<style') {
      const tagOpenEnd = source.indexOf('>', i);
      if (tagOpenEnd >= 0) {
        styleCloseRe.lastIndex = tagOpenEnd + 1;
        const closeMatch = styleCloseRe.exec(source);
        const closeIdx = closeMatch ? closeMatch.index : -1;
        if (closeIdx >= 0) {
          const prefixLines = (source.slice(0, tagOpenEnd + 1).match(/\n/g) || []).length;
          const body = source.slice(tagOpenEnd + 1, closeIdx);
          const cssIssues = scanCssComments(body, filePath, prefixLines);
          violations.push(...cssIssues);
          line += (source.slice(i, closeIdx + 8).match(/\n/g) || []).length;
          i = closeIdx + 7;
        }
      }
    }
  }

  return violations;
}

function scanSourceForComments(source, filePath) {
  const lower = String(filePath).toLowerCase();
  if (lower.endsWith('.js') || lower.endsWith('.mjs') || lower.endsWith('.cjs')) {
    return scanJsComments(source, filePath);
  }
  if (lower.endsWith('.dart')) {
    return scanDartComments(source, filePath);
  }
  if (lower.endsWith('.html')) {
    return scanHtmlComments(source, filePath);
  }
  if (lower.endsWith('.css')) {
    return scanCssComments(source, filePath);
  }
  if (lower.endsWith('.yml') || lower.endsWith('.yaml') || path.basename(lower) === '.env.nas.example' || lower.endsWith('.env.example')) {
    return scanYamlComments(source, filePath);
  }
  return [];
}

function listFilesRecursive(dirPath, exts) {
  if (!fs.existsSync(dirPath)) return [];
  const results = [];
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'reports') continue;
      results.push(...listFilesRecursive(full, exts));
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (!exts || exts.has(ext)) results.push(full);
    }
  }
  return results;
}

function scanZeroComments(filePaths) {
  const violations = [];
  const scanned = [];
  for (const filePath of filePaths) {
    if (!fs.existsSync(filePath)) continue;
    const content = fs.readFileSync(filePath, 'utf8');
    scanned.push(filePath);
    violations.push(...scanSourceForComments(content, filePath));
  }
  return {
    ok: violations.length === 0,
    scannedCount: scanned.length,
    scanned,
    violations
  };
}

function getRepoRoot() {
  return path.resolve(__dirname, '../../..');
}

function collectM1ToM6TargetFiles(repoRoot = getRepoRoot()) {
  const candidates = [
    path.join(repoRoot, '.env.nas.example'),
    path.join(repoRoot, 'backend/services/iotSsrfGuard.js'),
    path.join(repoRoot, 'backend/services/iotModuleCrypto.js'),
    path.join(repoRoot, 'backend/services/iotNormalizer.js'),
    path.join(repoRoot, 'backend/services/iotPullService.js'),
    path.join(repoRoot, 'backend/routes/iotModules.js'),
    path.join(repoRoot, 'backend/routes/farms.js'),
    path.join(repoRoot, 'backend/middleware/securityHeaders.js'),
    path.join(repoRoot, 'backend/server.js'),
    path.join(repoRoot, 'backend/db/init.js'),
    path.join(repoRoot, 'docker-compose.nas.yml'),
    path.join(repoRoot, 'frontend/admin/src/layout/sidebar.html'),
    path.join(repoRoot, 'frontend/admin/src/index.template.html'),
    path.join(repoRoot, 'frontend/admin/src/views/iot-modules.html'),
    path.join(repoRoot, 'frontend/admin/js/iot-modules.js'),
    path.join(repoRoot, 'frontend/admin/js/app.js'),
    path.join(repoRoot, 'frontend/admin/css/iot-modules.css'),
    path.join(repoRoot, 'frontend/admin/index.html'),
    path.join(repoRoot, 'frontend/user/src/views/plants.html'),
    path.join(repoRoot, 'frontend/user/js/modules/plants-iot-weather.js'),
    path.join(repoRoot, 'frontend/user/sw.js'),
    path.join(repoRoot, 'frontend/user/index.html'),
    path.join(repoRoot, 'mobile_app/lib/services/api_service.dart'),
    path.join(repoRoot, 'mobile_app/lib/pages/user/user_farm_detail_page.dart'),
    path.join(repoRoot, 'mobile_app/lib/core/i18n/app_localizations.dart')
  ];
  const e2eFiles = listFilesRecursive(path.join(repoRoot, 'backend/tests/e2e_iot'), new Set(['.js', '.html', '.css', '.dart', '.yml', '.yaml']));
  const set = new Set(e2eFiles);
  for (const f of candidates) {
    if (fs.existsSync(f)) set.add(f);
  }
  const codeExts = new Set(['.js', '.mjs', '.cjs', '.dart', '.html', '.css', '.yml', '.yaml']);
  try {
    const statusOut = execFileSync('git', ['status', '--porcelain', '--untracked-files=all'], {
      cwd: repoRoot,
      encoding: 'utf8',
      maxBuffer: 10 * 1024 * 1024
    });
    for (const rawLine of statusOut.split(/\r?\n/)) {
      if (!rawLine) continue;
      let rel = rawLine.slice(3).trim();
      if (rel.includes(' -> ')) {
        rel = rel.split(' -> ').pop().trim();
      }
      if ((rel.startsWith('"') && rel.endsWith('"'))) {
        rel = rel.slice(1, -1);
      }
      if (!rel || rel.includes('node_modules/') || rel.includes('.git/') || rel.startsWith('node_modules\\') || rel.endsWith('frontend/public/map.html')) {
        continue;
      }
      const ext = path.extname(rel).toLowerCase();
      const base = path.basename(rel).toLowerCase();
      if (!codeExts.has(ext) && base !== '.env.nas.example') continue;
      const abs = path.join(repoRoot, rel);
      if (fs.existsSync(abs) && fs.statSync(abs).isFile()) {
        set.add(abs);
      }
    }
  } catch (_) {}
  return Array.from(set);
}

function scanGitDiffAddedLines(repoRoot = getRepoRoot()) {
  const violations = [];
  let diffText = '';
  try {
    const unstagedDiff = execFileSync('git', ['diff', '--unified=0'], { cwd: repoRoot, encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 });
    const stagedDiff = execFileSync('git', ['diff', '--cached', '--unified=0'], { cwd: repoRoot, encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 });
    diffText = `${unstagedDiff}\n${stagedDiff}`;
  } catch (_) {
    return { ok: true, violations: [], skipped: true };
  }

  let currentFile = '';
  let currentNewLine = 0;
  let inHunk = false;
  const codeExts = new Set(['.js', '.mjs', '.cjs', '.dart', '.html', '.css', '.yml', '.yaml']);
  const addedLinesByFile = new Map();

  for (const rawLine of diffText.split(/\r?\n/)) {
    if (rawLine.startsWith('diff --git ')) {
      inHunk = false;
      currentFile = '';
      currentNewLine = 0;
      continue;
    }
    if (!inHunk) {
      if (rawLine.startsWith('--- ')) {
        inHunk = false;
        continue;
      }
      if (rawLine.startsWith('+++ ')) {
        inHunk = false;
        if (rawLine.startsWith('+++ b/')) {
          currentFile = rawLine.slice(6).trim();
        } else {
          currentFile = '';
        }
        continue;
      }
      if (rawLine.startsWith('@@ ')) {
        const m = /^@@\s+-\d+(?:,\d+)?\s+\+(\d+)(?:,\d+)?\s+@@/.exec(rawLine);
        currentNewLine = m ? parseInt(m[1], 10) : 1;
        inHunk = true;
        continue;
      }
      continue;
    }
    if (rawLine.startsWith('@@ ')) {
      const m = /^@@\s+-\d+(?:,\d+)?\s+\+(\d+)(?:,\d+)?\s+@@/.exec(rawLine);
      currentNewLine = m ? parseInt(m[1], 10) : 1;
      inHunk = true;
      continue;
    }
    if (!currentFile || currentFile.endsWith('frontend/public/map.html')) {
      continue;
    }
    const ext = path.extname(currentFile).toLowerCase();
    const base = path.basename(currentFile).toLowerCase();
    if (!codeExts.has(ext) && base !== '.env.nas.example') continue;

    if (rawLine.startsWith('+')) {
      if (!addedLinesByFile.has(currentFile)) {
        addedLinesByFile.set(currentFile, new Set());
      }
      addedLinesByFile.get(currentFile).add(currentNewLine);
      currentNewLine += 1;
    } else if (rawLine.startsWith(' ')) {
      currentNewLine += 1;
    } else if (rawLine.startsWith('-') || rawLine.startsWith('\\')) {
      continue;
    } else {
      inHunk = false;
    }
  }

  for (const [relPath, addedLines] of addedLinesByFile.entries()) {
    const absPath = path.join(repoRoot, relPath);
    if (!fs.existsSync(absPath)) continue;
    const fullContent = fs.readFileSync(absPath, 'utf8');
    const fileViolations = scanSourceForComments(fullContent, relPath);
    for (const v of fileViolations) {
      if (addedLines.has(v.line)) {
        violations.push(v);
      }
    }
  }

  return { ok: violations.length === 0, violations, skipped: false };
}

function scanSqlMigrations(migrationsDir, opts = {}) {
  const requireMigration021 = opts.requireMigration021 === true;
  if (!fs.existsSync(migrationsDir)) {
    return { ok: false, files: [], violations: [{ file: migrationsDir, reason: 'MIGRATIONS_DIR_MISSING' }] };
  }
  const files = fs.readdirSync(migrationsDir)
    .filter((f) => f.toLowerCase().endsWith('.sql'))
    .sort();
  const violations = [];

  for (const f of files) {
    const full = path.join(migrationsDir, f);
    const raw = fs.readFileSync(full, 'utf8');
    if (raw.charCodeAt(0) === 0xFEFF) {
      violations.push({ file: full, reason: 'UTF8_BOM_BEFORE_HEADER' });
      continue;
    }
    const firstLine = raw.split(/\r?\n/)[0] || '';
    if (firstLine.trimEnd() !== '-- +migrate Up') {
      violations.push({ file: full, reason: `LINE1_EXPECTED_MIGRATE_UP_GOT_${JSON.stringify(firstLine)}` });
    }
  }

  if (requireMigration021) {
    const has021 = files.some((f) => f.startsWith('021_'));
    if (!has021) {
      violations.push({ file: migrationsDir, reason: 'MISSING_021_MIGRATION_FILE' });
    }
  }

  return {
    ok: violations.length === 0,
    fileCount: files.length,
    files,
    violations
  };
}

function verifyDartBalancedAndStrings(source, filePath) {
  const errors = [];
  const stack = [];
  const stringStack = [];
  const pairs = { '(': ')', '[': ']', '{': '}' };
  const closing = new Set([')', ']', '}']);
  let line = 1;
  let state = 'CODE';
  let isRaw = false;

  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    const next = source[i + 1] || '';
    const third = source[i + 2] || '';

    if (ch === '\n') {
      line += 1;
      continue;
    }

    if (state === 'SINGLE_QUOTE') {
      if (!isRaw && ch === '\\') {
        i += 1;
        if (source[i] === '\n') line += 1;
        continue;
      }
      if (!isRaw && ch === '$' && next === '{') {
        stringStack.push({ state, isRaw, braceDepth: 1 });
        state = 'CODE';
        isRaw = false;
        i += 1;
        continue;
      }
      if (ch === "'") {
        state = 'CODE';
        isRaw = false;
      }
      continue;
    }

    if (state === 'DOUBLE_QUOTE') {
      if (!isRaw && ch === '\\') {
        i += 1;
        if (source[i] === '\n') line += 1;
        continue;
      }
      if (!isRaw && ch === '$' && next === '{') {
        stringStack.push({ state, isRaw, braceDepth: 1 });
        state = 'CODE';
        isRaw = false;
        i += 1;
        continue;
      }
      if (ch === '"') {
        state = 'CODE';
        isRaw = false;
      }
      continue;
    }

    if (state === 'TRIPLE_SINGLE') {
      if (!isRaw && ch === '\\') {
        i += 1;
        if (source[i] === '\n') line += 1;
        continue;
      }
      if (!isRaw && ch === '$' && next === '{') {
        stringStack.push({ state, isRaw, braceDepth: 1 });
        state = 'CODE';
        isRaw = false;
        i += 1;
        continue;
      }
      if (ch === "'" && next === "'" && third === "'") {
        state = 'CODE';
        isRaw = false;
        i += 2;
      }
      continue;
    }

    if (state === 'TRIPLE_DOUBLE') {
      if (!isRaw && ch === '\\') {
        i += 1;
        if (source[i] === '\n') line += 1;
        continue;
      }
      if (!isRaw && ch === '$' && next === '{') {
        stringStack.push({ state, isRaw, braceDepth: 1 });
        state = 'CODE';
        isRaw = false;
        i += 1;
        continue;
      }
      if (ch === '"' && next === '"' && third === '"') {
        state = 'CODE';
        isRaw = false;
        i += 2;
      }
      continue;
    }

    if (ch === '/' && next === '/') {
      while (i + 1 < source.length && source[i + 1] !== '\n') i += 1;
      continue;
    }
    if (ch === '/' && next === '*') {
      let depth = 1;
      i += 2;
      while (i < source.length && depth > 0) {
        if (source[i] === '\n') line += 1;
        if (source[i] === '/' && source[i + 1] === '*') {
          depth += 1;
          i += 1;
        } else if (source[i] === '*' && source[i + 1] === '/') {
          depth -= 1;
          i += 1;
        }
        i += 1;
      }
      i -= 1;
      continue;
    }

    if (ch === 'r' && (next === "'" || next === '"')) {
      const q = next;
      const q2 = source[i + 2] || '';
      const q3 = source[i + 3] || '';
      isRaw = true;
      if (q2 === q && q3 === q) {
        state = q === "'" ? 'TRIPLE_SINGLE' : 'TRIPLE_DOUBLE';
        i += 3;
      } else {
        state = q === "'" ? 'SINGLE_QUOTE' : 'DOUBLE_QUOTE';
        i += 1;
      }
      continue;
    }

    if (ch === "'") {
      isRaw = false;
      if (next === "'" && third === "'") {
        state = 'TRIPLE_SINGLE';
        i += 2;
      } else {
        state = 'SINGLE_QUOTE';
      }
      continue;
    }

    if (ch === '"') {
      isRaw = false;
      if (next === '"' && third === '"') {
        state = 'TRIPLE_DOUBLE';
        i += 2;
      } else {
        state = 'DOUBLE_QUOTE';
      }
      continue;
    }

    if (stringStack.length > 0) {
      const topInterp = stringStack[stringStack.length - 1];
      if (ch === '{') {
        topInterp.braceDepth += 1;
      } else if (ch === '}') {
        topInterp.braceDepth -= 1;
        if (topInterp.braceDepth === 0) {
          const restored = stringStack.pop();
          state = restored.state;
          isRaw = restored.isRaw;
          continue;
        }
      }
    }

    if (pairs[ch]) {
      stack.push({ expected: pairs[ch], open: ch, line });
    } else if (closing.has(ch)) {
      const top = stack.pop();
      if (!top || top.expected !== ch) {
        errors.push({ file: filePath, line, reason: `UNMATCHED_${ch}` });
      }
    }
  }

  if (state !== 'CODE') {
    errors.push({ file: filePath, line, reason: `UNTERMINATED_STRING_${state}` });
  }
  if (stringStack.length > 0) {
    errors.push({ file: filePath, line, reason: 'UNCLOSED_DART_INTERPOLATION' });
  }
  if (stack.length > 0) {
    const unclosed = stack[stack.length - 1];
    errors.push({ file: filePath, line: unclosed.line, reason: `UNCLOSED_${unclosed.open}` });
  }

  return errors;
}

function scanFlutterStatic(mobileAppRoot, opts = {}) {
  const requirePostM5 = opts.requirePostM5 === true;
  const pubspecPath = path.join(mobileAppRoot, 'pubspec.yaml');
  const apiServicePath = path.join(mobileAppRoot, 'lib/services/api_service.dart');
  const farmDetailPath = path.join(mobileAppRoot, 'lib/pages/user/user_farm_detail_page.dart');
  const locPath = path.join(mobileAppRoot, 'lib/core/i18n/app_localizations.dart');

  const issues = [];
  const dartFiles = [apiServicePath, farmDetailPath, locPath];

  if (!fs.existsSync(pubspecPath)) {
    issues.push({ file: pubspecPath, reason: 'PUBSPEC_MISSING' });
  } else {
    const pubspec = fs.readFileSync(pubspecPath, 'utf8');
    if (!pubspec.includes('webview_flutter:')) {
      issues.push({ file: pubspecPath, reason: 'MISSING_WEBVIEW_FLUTTER_DEP' });
    }
  }

  for (const df of dartFiles) {
    if (!fs.existsSync(df)) {
      issues.push({ file: df, reason: 'DART_FILE_MISSING' });
      continue;
    }
    const content = fs.readFileSync(df, 'utf8');
    issues.push(...verifyDartBalancedAndStrings(content, df));
    if (requirePostM5) {
      const commentViolations = scanDartComments(content, df);
      for (const cv of commentViolations) {
        issues.push({ file: cv.file, line: cv.line, reason: cv.type });
      }
    }
  }

  if (requirePostM5 && fs.existsSync(farmDetailPath)) {
    const detail = fs.readFileSync(farmDetailPath, 'utf8');
    const requiredTokens = [
      'package:webview_flutter/webview_flutter.dart',
      'WebViewWidget',
      'WebViewController',
      'Cần lắp đặt thiết bị mới có thể sử dụng',
      'Liên hệ kỹ thuật lắp đặt',
      '(028) 3620 9393',
      '_buildWeatherTab'
    ];
    for (const token of requiredTokens) {
      if (!detail.includes(token)) {
        issues.push({ file: farmDetailPath, reason: `MISSING_REQUIRED_TOKEN_${token}` });
      }
    }

    const forbiddenMocks = [
      '64.5',
      '27.5',
      '28.2',
      '16 km/h - Đông',
      '666 W/m²',
      'N:48 | P:35 | K:65',
      'N:46 | P:32 | K:62',
      'N:40 | P:28 | K:55'
    ];
    for (const mockStr of forbiddenMocks) {
      if (detail.includes(mockStr)) {
        issues.push({ file: farmDetailPath, reason: `FORBIDDEN_HARDCODED_MOCK_${mockStr}` });
      }
    }
  }

  return {
    ok: issues.length === 0,
    issues
  };
}

function selfTestLexers() {
  const results = [];

  const jsPositive = scanSourceForComments("const a = 1;\n// bad comment\nconst b = 2;", 'test.js');
  results.push({ name: 'js_line_comment_detected', ok: jsPositive.length === 1 && jsPositive[0].type === 'JS_LINE_COMMENT' });

  const jsBlockPositive = scanSourceForComments("const a = 1; /* block */ const b = 2;", 'test.js');
  results.push({ name: 'js_block_comment_detected', ok: jsBlockPositive.length === 1 && jsBlockPositive[0].type === 'JS_BLOCK_COMMENT' });

  const jsSafe = scanSourceForComments(
    "const u = 'https://axistech.tbsgagtech.synology.me/tbsgagtech';\nconst g = '/user/*';\nconst r = /\\/\\/|\\/\\*/;\nconst t = `url=${'https://a.b'}`;\nconst d = 10 / 2;",
    'safe.js'
  );
  results.push({ name: 'js_urls_globs_regexes_safe', ok: jsSafe.length === 0 });

  const dartPositive = scanSourceForComments("/// doc\nvoid main() {\n  // line\n}", 'test.dart');
  results.push({ name: 'dart_comments_detected', ok: dartPositive.length === 2 });

  const dartSafe = scanSourceForComments("final u = 'https://example.com';\nfinal r = r'/* not comment */';\nfinal m = '''// inside multiline''';", 'safe.dart');
  results.push({ name: 'dart_strings_safe', ok: dartSafe.length === 0 });

  const htmlPositive = scanSourceForComments("<div><!-- bad --></div>", 'view.html');
  results.push({ name: 'html_comment_detected', ok: htmlPositive.length === 1 });

  const htmlIncludeSafe = scanSourceForComments("<!-- @include 'views/dashboard.html' -->\n<div>OK</div>", 'index.template.html');
  results.push({ name: 'html_template_include_safe', ok: htmlIncludeSafe.length === 0 });

  const cssPositive = scanSourceForComments(".a { color: #059669; /* bad */ }", 'style.css');
  results.push({ name: 'css_comment_detected', ok: cssPositive.length === 1 });

  const cssSafe = scanSourceForComments(".a { color: #059669; background: url(https://cdn.example.com/a.png); }", 'safe.css');
  results.push({ name: 'css_hex_and_url_safe', ok: cssSafe.length === 0 });

  const yamlPositive = scanSourceForComments("services:\n  app:\n    # yaml comment\n    image: node:22", 'docker-compose.yml');
  results.push({ name: 'yaml_comment_detected', ok: yamlPositive.length === 1 });

  const yamlSafe = scanSourceForComments("env:\n  COLOR: foo#bar\n  URL: 'https://example.com#frag'", 'safe.yml');
  results.push({ name: 'yaml_non_comment_hash_safe', ok: yamlSafe.length === 0 });

  const jsPostfixDiv = scanSourceForComments("const a = i++ / 2;\n// hidden comment\nconst b = j-- / 3;", 'postfix.js');
  results.push({ name: 'js_postfix_inc_dec_before_division', ok: jsPostfixDiv.length === 1 && jsPostfixDiv[0].type === 'JS_LINE_COMMENT' });

  const jsPropKwDiv = scanSourceForComments("const x = obj.return / 2;\n// hidden\nconst y = z / 3;", 'propkw.js');
  results.push({ name: 'js_property_keyword_before_division', ok: jsPropKwDiv.length === 1 && jsPropKwDiv[0].type === 'JS_LINE_COMMENT' });

  const jsCondRegex = scanSourceForComments("if (x) /[/*]/.test(y);\nwhile (z) /\\/\\//.test(w);", 'condregex.js');
  results.push({ name: 'js_regex_after_conditional_paren', ok: jsCondRegex.length === 0 });

  const dartInterpComment = scanSourceForComments('final s = "${x /* hidden */}";', 'interp.dart');
  results.push({ name: 'dart_interpolation_comment_detected', ok: dartInterpComment.length === 1 && dartInterpComment[0].type === 'DART_BLOCK_COMMENT' });

  const dartInterpQuotes = scanSourceForComments("final s = 'a ${'b'} // inside';\nfinal t = 'a ${'b'}'; // real", 'interp_quotes.dart');
  results.push({ name: 'dart_interpolation_nested_quotes_safe', ok: dartInterpQuotes.length === 1 && dartInterpQuotes[0].line === 2 && dartInterpQuotes[0].type === 'DART_LINE_COMMENT' });

  const htmlUpperTemplate = scanSourceForComments("<!-- @include 'views/dashboard.html' -->\n<div>OK</div>", 'INDEX.TEMPLATE.HTML');
  results.push({ name: 'html_template_case_insensitive_include', ok: htmlUpperTemplate.length === 0 });

  const htmlNonJsScript = scanSourceForComments('<script type="application/json">{"note":"/* not js */"}</script><script type="text/plain">/* plain */</script>', 'view.html');
  results.push({ name: 'html_non_js_script_skipped', ok: htmlNonJsScript.length === 0 });

  const yamlBlockScalar = scanSourceForComments("script: |\n  # bash comment in scalar\n  echo ok\nnext: >-\n  # folded hash\nservices:\n  # real yaml comment\n  image: node:22", 'block.yml');
  results.push({ name: 'yaml_block_scalar_hash_safe', ok: yamlBlockScalar.length === 1 && yamlBlockScalar[0].line === 7 && yamlBlockScalar[0].type === 'YAML_COMMENT' });

  return {
    ok: results.every((r) => r.ok),
    results
  };
}

module.exports = {
  scanJsComments,
  scanDartComments,
  scanCssComments,
  scanYamlComments,
  scanHtmlComments,
  scanSourceForComments,
  scanZeroComments,
  collectM1ToM6TargetFiles,
  scanGitDiffAddedLines,
  scanSqlMigrations,
  verifyDartBalancedAndStrings,
  scanFlutterStatic,
  selfTestLexers
};
