const {
  GS1_AI,
  GS1_ALLOWED_LENGTHS,
  GS1_EXPIRY_YYMMDD_REGEX,
  GS1_SEGMENT_SAFE_REGEX,
  ISO_11784_RFID_REGEX,
} = require('./gs1.constants');
const { validateGs1Numeric } = require('./gs1.checkdigit');
const { resolvePublicOrigin, stripTrailingSlashes } = require('./gs1.origin');

function sanitizeSegment(raw) {
  const clean = String(raw || '').trim();
  if (!clean || !GS1_SEGMENT_SAFE_REGEX.test(clean)) return '';
  return clean;
}

function buildGs1Path({ gtin, lot = null, serial = null, expiryYymmdd = null }) {
  const gtinCheck = validateGs1Numeric(gtin, GS1_ALLOWED_LENGTHS.GTIN);
  if (!gtinCheck.valid) {
    return { ok: false, error: gtinCheck.reason };
  }

  let gs1Path = `/${GS1_AI.GTIN}/${gtinCheck.normalized}`;
  if (lot !== null && String(lot).trim() !== '') {
    const safeLot = sanitizeSegment(lot);
    if (!safeLot) return { ok: false, error: 'Mã lô (AI 10) chứa ký tự không hợp lệ.' };
    gs1Path += `/${GS1_AI.LOT}/${safeLot}`;
  }
  if (serial !== null && String(serial).trim() !== '') {
    const safeSerial = sanitizeSegment(serial);
    if (!safeSerial) return { ok: false, error: 'Số sê-ri (AI 21) chứa ký tự không hợp lệ.' };
    gs1Path += `/${GS1_AI.SERIAL}/${safeSerial}`;
  }
  if (expiryYymmdd !== null && String(expiryYymmdd).trim() !== '') {
    const exp = String(expiryYymmdd).trim();
    if (!GS1_EXPIRY_YYMMDD_REGEX.test(exp)) {
      return { ok: false, error: 'Hạn sử dụng (AI 17) phải theo định dạng YYMMDD.' };
    }
    gs1Path += `?${GS1_AI.EXPIRY}=${exp}`;
  }

  return { ok: true, gs1Path };
}

function buildGs1Url(params, reqOrOrigin = null) {
  const built = buildGs1Path(params);
  if (!built.ok) return built;
  const origin =
    typeof reqOrOrigin === 'string' && reqOrOrigin.trim()
      ? stripTrailingSlashes(reqOrOrigin)
      : resolvePublicOrigin(reqOrOrigin);
  return { ok: true, gs1Path: built.gs1Path, url: `${origin}${built.gs1Path}` };
}

/**
 * Domain-agnostic GS1 Digital Link parser: works identically for Render, NAS, or path-only.
 */
function parseGs1DigitalLink(rawInput) {
  const raw = String(rawInput || '').trim();
  if (!raw) return null;

  let pathname = raw;
  let searchParams = new URLSearchParams();
  if (/^https?:\/\//i.test(raw)) {
    try {
      const parsed = new URL(raw);
      pathname = parsed.pathname;
      searchParams = parsed.searchParams;
    } catch (_) {
      return null;
    }
  } else if (raw.includes('?')) {
    const qIdx = raw.indexOf('?');
    pathname = raw.slice(0, qIdx);
    searchParams = new URLSearchParams(raw.slice(qIdx + 1));
  }

  const segments = pathname.split('/').filter(Boolean);
  const aiIdx = segments.indexOf(GS1_AI.GTIN);
  if (aiIdx < 0 || aiIdx + 1 >= segments.length) return null;

  const gtin = segments[aiIdx + 1];
  const gtinCheck = validateGs1Numeric(gtin, GS1_ALLOWED_LENGTHS.GTIN);
  if (!gtinCheck.valid) return null;

  let lot = null;
  let serial = null;
  for (let i = aiIdx + 2; i < segments.length - 1; i += 2) {
    const ai = segments[i];
    const val = decodeURIComponent(segments[i + 1] || '').trim();
    if (!val) continue;
    if (ai === GS1_AI.LOT) lot = val;
    if (ai === GS1_AI.SERIAL) serial = val;
  }

  const expRaw = searchParams.get(GS1_AI.EXPIRY);
  const expiryYymmdd =
    expRaw && GS1_EXPIRY_YYMMDD_REGEX.test(expRaw) ? expRaw : null;

  const canonical = buildGs1Path({ gtin: gtinCheck.normalized, lot, serial, expiryYymmdd });
  if (!canonical.ok) return null;

  return {
    gtin: gtinCheck.normalized,
    lot,
    serial,
    expiryYymmdd,
    gs1Path: canonical.gs1Path,
  };
}

function validateIso11784Rfid(raw) {
  const clean = String(raw || '').replace(/[\s:-]/g, '').trim();
  if (!ISO_11784_RFID_REGEX.test(clean)) {
    return { valid: false, reason: 'Mã RFID ISO 11784/11785 phải gồm đúng 15 chữ số.' };
  }
  return {
    valid: true,
    rfid15Digit: clean,
    countryCode: clean.slice(0, 3),
    nationalId: clean.slice(3),
  };
}

module.exports = {
  buildGs1Path,
  buildGs1Url,
  parseGs1DigitalLink,
  validateIso11784Rfid,
};
