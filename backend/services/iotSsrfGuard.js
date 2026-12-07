const dns = require('dns');
const net = require('net');
const http = require('http');
const https = require('https');
const { URL } = require('url');

const SSRF_BLOCKED_HOSTNAMES = Object.freeze([
  'localhost',
  'metadata',
  'metadata.google.internal',
  'host.docker.internal',
  'gateway.docker.internal'
]);

const SSRF_BLOCKED_SUFFIXES = Object.freeze([
  '.localhost',
  '.local',
  '.internal',
  '.lan',
  '.home.arpa',
  '.localdomain',
  '.corp',
  '.intranet'
]);

const SENSITIVE_REDIRECT_HEADERS = Object.freeze(new Set([
  'authorization',
  'cookie',
  'x-api-key',
  'token',
  'access_token',
  'x-csrf-token',
  'proxy-authorization'
]));

function createSsrfError(message, code = 'SSRF_BLOCKED', statusCode = 400) {
  const err = new Error(message);
  err.code = code;
  err.statusCode = statusCode;
  return err;
}

function isBlockedIpv4(ipStr) {
  const parts = ipStr.split('.');
  if (parts.length !== 4) return true;
  const octets = [];
  for (let i = 0; i < 4; i++) {
    if (!/^\d{1,3}$/.test(parts[i])) return true;
    const n = Number(parts[i]);
    if (!Number.isInteger(n) || n < 0 || n > 255) return true;
    octets.push(n);
  }
  const [a, b, c] = octets;

  if (a === 0) return true;
  if (a === 10) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 0 && c === 0) return true;
  if (a === 192 && b === 0 && c === 2) return true;
  if (a === 192 && b === 88 && c === 99) return true;
  if (a === 192 && b === 168) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a === 198 && b === 51 && c === 100) return true;
  if (a === 203 && b === 0 && c === 113) return true;
  if (a >= 224) return true;

  return false;
}

function parseIpv6Groups(ipStr) {
  const lower = ipStr.toLowerCase();
  const doubleColonIdx = lower.indexOf('::');
  if (doubleColonIdx !== -1 && lower.indexOf('::', doubleColonIdx + 2) !== -1) {
    return null;
  }

  const expandHalf = (halfStr) => {
    if (!halfStr) return [];
    const tokens = halfStr.split(':');
    const out = [];
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      if (tok.includes('.')) {
        if (i !== tokens.length - 1) return null;
        if (net.isIP(tok) !== 4) return null;
        const v4 = tok.split('.').map(Number);
        out.push((v4[0] << 8) | v4[1]);
        out.push((v4[2] << 8) | v4[3]);
      } else {
        if (!/^[0-9a-f]{1,4}$/.test(tok)) return null;
        out.push(parseInt(tok, 16));
      }
    }
    return out;
  };

  if (doubleColonIdx === -1) {
    const groups = expandHalf(lower);
    if (!groups || groups.length !== 8) return null;
    return groups;
  }

  const leftStr = lower.slice(0, doubleColonIdx);
  const rightStr = lower.slice(doubleColonIdx + 2);
  const left = expandHalf(leftStr);
  const right = expandHalf(rightStr);
  if (!left || !right) return null;
  const missing = 8 - (left.length + right.length);
  if (missing < 1) return null;
  return [...left, ...new Array(missing).fill(0), ...right];
}

function isBlockedIpv6(ipStr) {
  const g = parseIpv6Groups(ipStr);
  if (!g) return true;

  if (g[0] === 0 && g[1] === 0 && g[2] === 0 && g[3] === 0 && g[4] === 0 && g[5] === 0) {
    if (g[6] === 0 && g[7] === 0) return true;
    if (g[6] === 0 && g[7] === 1) return true;
    return true;
  }

  if (g[0] === 0 && g[1] === 0 && g[2] === 0 && g[3] === 0 && g[4] === 0 && g[5] === 0xffff) {
    const embeddedV4 = `${g[6] >> 8}.${g[6] & 0xff}.${g[7] >> 8}.${g[7] & 0xff}`;
    return isBlockedIpv4(embeddedV4);
  }

  if (g[0] === 0 && g[1] === 0 && g[2] === 0 && g[3] === 0 && g[4] === 0xffff && g[5] === 0) {
    return true;
  }

  if (g[0] === 0x0064 && g[1] === 0xff9b && g[2] === 0 && g[3] === 0 && g[4] === 0 && g[5] === 0) {
    return true;
  }

  if (g[0] === 0x0064 && g[1] === 0xff9b && g[2] === 0x0001) {
    return true;
  }

  if (g[0] === 0x0100 && g[1] === 0 && g[2] === 0 && g[3] === 0) {
    return true;
  }

  if (g[0] === 0x2001 && (g[1] === 0x0000 || g[1] === 0x0db8)) {
    return true;
  }

  if (g[0] === 0x2002) {
    return true;
  }

  if ((g[0] & 0xfe00) === 0xfc00) {
    return true;
  }

  if ((g[0] & 0xffc0) === 0xfe80) {
    return true;
  }

  if ((g[0] & 0xffc0) === 0xfec0) {
    return true;
  }

  if ((g[0] & 0xff00) === 0xff00) {
    return true;
  }

  return false;
}

function isBlockedIp(ipStr) {
  if (typeof ipStr !== 'string') return true;
  let clean = ipStr.trim();
  if (!clean) return true;
  if (clean.startsWith('[') && clean.endsWith(']')) {
    clean = clean.slice(1, -1);
  }
  if (clean.includes('%')) return true;

  const ipType = net.isIP(clean);
  if (ipType === 0) return true;
  if (ipType === 4) return isBlockedIpv4(clean);
  if (ipType === 6) return isBlockedIpv6(clean);
  return true;
}

function isLoopbackIp(ipStr) {
  if (typeof ipStr !== 'string') return false;
  let clean = ipStr.trim();
  if (clean.startsWith('[') && clean.endsWith(']')) {
    clean = clean.slice(1, -1);
  }
  if (clean.includes('%')) return false;
  const ipType = net.isIP(clean);
  if (ipType === 4) {
    return clean.startsWith('127.');
  }
  if (ipType === 6) {
    const g = parseIpv6Groups(clean);
    if (!g) return false;
    if (g[0] === 0 && g[1] === 0 && g[2] === 0 && g[3] === 0 && g[4] === 0 && g[5] === 0 && g[6] === 0 && g[7] === 1) {
      return true;
    }
    if (g[0] === 0 && g[1] === 0 && g[2] === 0 && g[3] === 0 && g[4] === 0 && g[5] === 0xffff) {
      return (g[6] >> 8) === 127;
    }
  }
  return false;
}

function parseCsvSet(rawVal) {
  const out = new Set();
  if (!rawVal) return out;
  const items = Array.isArray(rawVal) ? rawVal : String(rawVal).split(',');
  for (const item of items) {
    const clean = String(item || '').trim().toLowerCase().replace(/\.+$/, '');
    if (clean) out.add(clean);
  }
  return out;
}

function parsePortSet(rawVal) {
  const out = new Set();
  if (!rawVal) return out;
  const items = Array.isArray(rawVal) ? rawVal : String(rawVal).split(',');
  for (const item of items) {
    const port = Number(String(item || '').trim());
    if (Number.isInteger(port) && port >= 1 && port <= 65535) {
      out.add(port);
    }
  }
  return out;
}

function isHostExplicitlyAllowed(hostname, allowedHosts) {
  if (!allowedHosts || allowedHosts.size === 0) return false;
  if (allowedHosts.has(hostname)) return true;
  for (const entry of allowedHosts) {
    if (entry.startsWith('.') && (hostname.endsWith(entry) || hostname === entry.slice(1))) {
      return true;
    }
  }
  return false;
}

function isBlockedInternalHostname(hostname) {
  if (!hostname) return true;
  if (SSRF_BLOCKED_HOSTNAMES.includes(hostname)) return true;
  for (const suffix of SSRF_BLOCKED_SUFFIXES) {
    if (hostname.endsWith(suffix)) return true;
  }
  if (!hostname.includes('.') && net.isIP(hostname) === 0) {
    return true;
  }
  return false;
}

async function validateOutboundUrl(rawUrl, options = {}) {
  const env = options.env || process.env;
  const isProd = String((env && env.NODE_ENV) || '').toLowerCase() === 'production';
  const strictMode = options.strict !== undefined
    ? Boolean(options.strict)
    : (String((env && env.IOT_SSRF_STRICT) || 'true').toLowerCase() !== 'false');
  const allowHttp = options.allowHttp !== undefined
    ? Boolean(options.allowHttp)
    : (String((env && env.IOT_ALLOW_HTTP) || 'false').toLowerCase() === 'true');
  const allowPrivateInTests = !isProd && options.allowPrivateInTests === true;
  const allowedHosts = parseCsvSet(options.allowedHosts !== undefined ? options.allowedHosts : (env && env.IOT_ALLOWED_HOSTS));
  const allowedPorts = parsePortSet(options.allowedPorts !== undefined ? options.allowedPorts : (env && env.IOT_ALLOWED_PORTS));

  if (typeof rawUrl !== 'string') {
    throw createSsrfError('Outbound URL must be a non-empty string', 'SSRF_BLOCKED', 400);
  }
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 4096 || /[\r\n\t\0]/.test(trimmed)) {
    throw createSsrfError('Outbound URL format is invalid', 'SSRF_BLOCKED', 400);
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(trimmed);
  } catch (_) {
    throw createSsrfError('Outbound URL could not be parsed', 'SSRF_BLOCKED', 400);
  }

  if (parsedUrl.username || parsedUrl.password) {
    throw createSsrfError('Embedded credentials in outbound URL are prohibited', 'SSRF_BLOCKED', 400);
  }

  if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
    throw createSsrfError('Outbound URL scheme must be HTTPS or HTTP', 'SSRF_BLOCKED', 400);
  }

  if (parsedUrl.protocol === 'http:' && !allowHttp) {
    throw createSsrfError('Plaintext HTTP outbound requests are blocked by SSRF policy', 'SSRF_BLOCKED', 400);
  }

  const hostname = parsedUrl.hostname
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .replace(/\.+$/, '');

  if (!hostname) {
    throw createSsrfError('Outbound URL hostname is missing', 'SSRF_BLOCKED', 400);
  }

  const isAllowlisted = isHostExplicitlyAllowed(hostname, allowedHosts);

  const effectivePort = parsedUrl.port
    ? Number(parsedUrl.port)
    : (parsedUrl.protocol === 'https:' ? 443 : 80);

  if (!Number.isInteger(effectivePort) || effectivePort < 1 || effectivePort > 65535) {
    throw createSsrfError('Outbound URL port is invalid', 'SSRF_BLOCKED', 400);
  }

  if (strictMode && !allowPrivateInTests && !isAllowlisted) {
    const portOk = effectivePort === 443 || (allowHttp && effectivePort === 80) || allowedPorts.has(effectivePort);
    if (!portOk) {
      throw createSsrfError('Outbound URL port is blocked by strict SSRF policy', 'SSRF_BLOCKED', 400);
    }
  }

  if (isBlockedInternalHostname(hostname) && !isAllowlisted) {
    const isTestLoopbackHost = allowPrivateInTests && (hostname === 'localhost' || hostname.endsWith('.localhost') || typeof options.dnsLookup === 'function');
    if (!isTestLoopbackHost) {
      throw createSsrfError('Internal or reserved hostname is blocked by SSRF policy', 'SSRF_BLOCKED', 400);
    }
  }

  const ipVersion = net.isIP(hostname);
  let resolvedAddresses;

  if (ipVersion !== 0) {
    const ipPermitted = !isBlockedIp(hostname) || isAllowlisted || (allowPrivateInTests && isLoopbackIp(hostname));
    if (!ipPermitted) {
      throw createSsrfError('Blocked IP address in outbound URL', 'SSRF_BLOCKED', 400);
    }
    resolvedAddresses = [{ address: hostname, family: ipVersion }];
  } else {
    const lookupFn = typeof options.dnsLookup === 'function' ? options.dnsLookup : dns.promises.lookup;
    let rawRecords;
    try {
      rawRecords = await lookupFn(hostname, { all: true, verbatim: true });
    } catch (_) {
      throw createSsrfError('DNS resolution failed for outbound host', 'SSRF_BLOCKED', 400);
    }

    const records = Array.isArray(rawRecords)
      ? rawRecords
      : (rawRecords && typeof rawRecords === 'object' ? [rawRecords] : []);

    if (records.length === 0) {
      throw createSsrfError('DNS resolution returned no addresses', 'SSRF_BLOCKED', 400);
    }

    resolvedAddresses = [];
    for (const rec of records) {
      const addr = rec && rec.address ? String(rec.address).trim() : '';
      const detectedFamily = net.isIP(addr);
      if (detectedFamily === 0) {
        throw createSsrfError('DNS resolution returned invalid IP address', 'SSRF_BLOCKED', 400);
      }
      const ipPermitted = !isBlockedIp(addr) || isAllowlisted || (allowPrivateInTests && isLoopbackIp(addr));
      if (!ipPermitted) {
        throw createSsrfError('DNS resolved to a blocked IP address', 'SSRF_BLOCKED', 400);
      }
      resolvedAddresses.push({
        address: addr,
        family: rec.family || detectedFamily
      });
    }
  }

  return {
    valid: true,
    parsedUrl,
    hostname,
    port: effectivePort,
    resolvedAddresses,
    pinnedAddress: resolvedAddresses[0].address,
    family: resolvedAddresses[0].family,
    isAllowlisted,
    allowPrivateInTests
  };
}

function sanitizeOutgoingHeaders(rawHeaders) {
  const clean = {};
  if (!rawHeaders || typeof rawHeaders !== 'object') return clean;
  for (const [k, v] of Object.entries(rawHeaders)) {
    const key = String(k).replace(/[\r\n\0]+/g, '').trim();
    if (!key) continue;
    if (v === undefined || v === null) continue;
    clean[key] = String(v).replace(/[\r\n\0]+/g, '');
  }
  return clean;
}

function stripSensitiveHeaders(headersObj) {
  const next = {};
  for (const [k, v] of Object.entries(headersObj)) {
    if (!SENSITIVE_REDIRECT_HEADERS.has(k.toLowerCase())) {
      next[k] = v;
    }
  }
  return next;
}

function removeBodyHeaders(headersObj) {
  const next = {};
  for (const [k, v] of Object.entries(headersObj)) {
    const lower = k.toLowerCase();
    if (lower !== 'content-length' && lower !== 'content-type') {
      next[k] = v;
    }
  }
  return next;
}

function executeSingleHop(validation, method, headers, body, opts) {
  const transport = validation.parsedUrl.protocol === 'https:' ? https : http;
  const connectTimeoutMs = opts.connectTimeoutMs;
  const timeoutMs = opts.timeoutMs;
  const maxBytes = opts.maxBytes;

  return new Promise((resolve, reject) => {
    let settled = false;
    let connectTimer = null;
    let overallTimer = null;
    let attachedSocket = null;
    let onSocketConnect = null;
    let onSocketError = null;
    let onSocketClose = null;

    const detachSocketListeners = () => {
      if (!attachedSocket) return;
      if (onSocketConnect) attachedSocket.removeListener('connect', onSocketConnect);
      if (onSocketError) attachedSocket.removeListener('error', onSocketError);
      if (onSocketClose) attachedSocket.removeListener('close', onSocketClose);
      attachedSocket = null;
      onSocketConnect = null;
      onSocketError = null;
      onSocketClose = null;
    };

    const clearTimers = () => {
      if (connectTimer) {
        clearTimeout(connectTimer);
        connectTimer = null;
      }
      if (overallTimer) {
        clearTimeout(overallTimer);
        overallTimer = null;
      }
      detachSocketListeners();
    };

    const fail = (err) => {
      if (settled) return;
      settled = true;
      clearTimers();
      reject(err);
    };

    const reqOptions = {
      protocol: validation.parsedUrl.protocol,
      hostname: validation.hostname,
      port: validation.port,
      path: (validation.parsedUrl.pathname || '/') + (validation.parsedUrl.search || ''),
      method,
      headers,
      lookup(hostnameArg, lookupOpts, cb) {
        if (typeof lookupOpts === 'function') {
          return lookupOpts(null, validation.pinnedAddress, validation.family);
        }
        if (lookupOpts && lookupOpts.all) {
          return cb(null, validation.resolvedAddresses);
        }
        return cb(null, validation.pinnedAddress, validation.family);
      }
    };

    const req = transport.request(reqOptions, (res) => {
      const statusCode = res.statusCode || 0;
      if (statusCode === 301 || statusCode === 302 || statusCode === 303 || statusCode === 307 || statusCode === 308) {
        const location = res.headers.location;
        const resHeaders = res.headers;
        res.resume();
        if (!settled) {
          settled = true;
          clearTimers();
          resolve({ isRedirect: true, statusCode, location, headers: resHeaders });
        }
        return;
      }

      const contentLengthHeader = res.headers['content-length'];
      if (contentLengthHeader !== undefined) {
        const declaredLength = Number(contentLengthHeader);
        if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
          res.destroy();
          fail(createSsrfError('Response exceeds maximum allowed size', 'RESPONSE_TOO_LARGE', 413));
          return;
        }
      }

      const chunks = [];
      let totalBytes = 0;

      res.on('data', (chunk) => {
        totalBytes += chunk.length;
        if (totalBytes > maxBytes) {
          res.destroy();
          fail(createSsrfError('Response exceeds maximum allowed size', 'RESPONSE_TOO_LARGE', 413));
          return;
        }
        chunks.push(chunk);
      });

      res.on('end', () => {
        if (settled) return;
        settled = true;
        clearTimers();
        const bodyBuffer = Buffer.concat(chunks);
        resolve({
          isRedirect: false,
          status: statusCode,
          headers: res.headers,
          bodyBuffer,
          bodyText: bodyBuffer.toString('utf8')
        });
      });

      res.on('error', (err) => {
        fail(err);
      });
    });

    overallTimer = setTimeout(() => {
      const timeoutErr = createSsrfError('Outbound request timed out', 'REQUEST_TIMEOUT', 504);
      req.destroy(timeoutErr);
      fail(timeoutErr);
    }, timeoutMs);

    connectTimer = setTimeout(() => {
      const connErr = createSsrfError('Outbound connection timed out', 'CONNECT_TIMEOUT', 504);
      req.destroy(connErr);
      fail(connErr);
    }, connectTimeoutMs);

    req.on('socket', (socket) => {
      detachSocketListeners();
      attachedSocket = socket;

      const verifyRemoteAddress = () => {
        if (!socket.remoteAddress) return;
        const ipPermitted = !isBlockedIp(socket.remoteAddress)
          || validation.isAllowlisted
          || (validation.allowPrivateInTests && isLoopbackIp(socket.remoteAddress));
        if (!ipPermitted) {
          const blockedErr = createSsrfError('Socket connected to blocked IP address', 'SSRF_BLOCKED', 400);
          req.destroy(blockedErr);
          fail(blockedErr);
        }
      };

      if (!socket.connecting && socket.remoteAddress) {
        if (connectTimer) {
          clearTimeout(connectTimer);
          connectTimer = null;
        }
        verifyRemoteAddress();
      } else {
        onSocketConnect = () => {
          if (connectTimer) {
            clearTimeout(connectTimer);
            connectTimer = null;
          }
          verifyRemoteAddress();
        };
        socket.once('connect', onSocketConnect);
      }

      onSocketError = () => {
        if (connectTimer) {
          clearTimeout(connectTimer);
          connectTimer = null;
        }
        detachSocketListeners();
      };

      onSocketClose = () => {
        if (connectTimer) {
          clearTimeout(connectTimer);
          connectTimer = null;
        }
        detachSocketListeners();
      };

      socket.once('error', onSocketError);
      socket.once('close', onSocketClose);
    });

    req.on('error', (err) => {
      fail(err);
    });

    if (body !== null && body !== undefined && method !== 'GET' && method !== 'HEAD') {
      const payload = Buffer.isBuffer(body) ? body : (typeof body === 'string' ? body : JSON.stringify(body));
      if (payload.length > 0) {
        req.write(payload);
      }
    }

    req.end();
  });
}

async function safeFetch(rawUrl, fetchOpts = {}) {
  const methodInput = String(fetchOpts.method || 'GET').trim().toUpperCase();
  if (!/^[A-Z]+$/.test(methodInput)) {
    throw createSsrfError('Invalid HTTP method', 'INVALID_HTTP_METHOD', 400);
  }

  const connectTimeoutMs = Number(fetchOpts.connectTimeoutMs) > 0 ? Number(fetchOpts.connectTimeoutMs) : 5000;
  const timeoutMs = Number(fetchOpts.timeoutMs) > 0 ? Number(fetchOpts.timeoutMs) : 12000;
  const maxBytes = Number(fetchOpts.maxBytes) > 0 ? Number(fetchOpts.maxBytes) : 2 * 1024 * 1024;
  const maxRedirects = fetchOpts.maxRedirects !== undefined ? Math.max(0, Number(fetchOpts.maxRedirects)) : 2;
  const rejectRedirects = fetchOpts.rejectRedirects === true;

  let currentUrl = rawUrl;
  let currentMethod = methodInput;
  let currentBody = fetchOpts.body !== undefined ? fetchOpts.body : null;
  let currentHeaders = sanitizeOutgoingHeaders(fetchOpts.headers);

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const validation = await validateOutboundUrl(currentUrl, fetchOpts);
    const result = await executeSingleHop(validation, currentMethod, currentHeaders, currentBody, {
      connectTimeoutMs,
      timeoutMs,
      maxBytes
    });

    if (!result.isRedirect) {
      return {
        status: result.status,
        headers: result.headers,
        bodyBuffer: result.bodyBuffer,
        bodyText: result.bodyText,
        finalUrl: currentUrl
      };
    }

    if (rejectRedirects || hop >= maxRedirects || !result.location) {
      throw createSsrfError('Outbound redirect blocked by SSRF policy', 'SSRF_BLOCKED', 400);
    }

    let nextParsed;
    try {
      nextParsed = new URL(result.location, currentUrl);
    } catch (_) {
      throw createSsrfError('Invalid redirect target URL', 'SSRF_BLOCKED', 400);
    }

    if (nextParsed.origin !== validation.parsedUrl.origin) {
      currentHeaders = stripSensitiveHeaders(currentHeaders);
    }

    if (result.statusCode === 301 || result.statusCode === 302 || result.statusCode === 303) {
      currentMethod = 'GET';
      currentBody = null;
      currentHeaders = removeBodyHeaders(currentHeaders);
    }

    currentUrl = nextParsed.toString();
  }

  throw createSsrfError('Too many redirects', 'SSRF_BLOCKED', 400);
}

module.exports = {
  SSRF_BLOCKED_HOSTNAMES,
  SSRF_BLOCKED_SUFFIXES,
  SENSITIVE_REDIRECT_HEADERS,
  isBlockedIp,
  isLoopbackIp,
  validateOutboundUrl,
  safeFetch
};
