/**
 * Standard GS1 Modulo-10 check digit calculation (right-to-left weight 3, 1).
 * Works for GTIN-8/12/13/14, GLN-13, and SSCC-18.
 */
function computeCheckDigit(bodyDigits) {
  const raw = String(bodyDigits || '').trim();
  if (!/^\d+$/.test(raw) || raw.length === 0) return null;

  let sum = 0;
  for (let i = raw.length - 1, pos = 0; i >= 0; i--, pos++) {
    const digit = raw.charCodeAt(i) - 48;
    sum += pos % 2 === 0 ? digit * 3 : digit;
  }
  return (10 - (sum % 10)) % 10;
}

function validateGs1Numeric(code, allowedLengths = [8, 12, 13, 14]) {
  const clean = String(code || '').trim();
  if (!/^\d+$/.test(clean)) {
    return { valid: false, reason: 'Mã GS1 chỉ được chứa chữ số.' };
  }
  if (!allowedLengths.includes(clean.length)) {
    return {
      valid: false,
      reason: `Độ dài không hợp lệ (${clean.length}), yêu cầu: ${allowedLengths.join('/')}.`,
    };
  }
  const body = clean.slice(0, -1);
  const actual = Number(clean.slice(-1));
  const expected = computeCheckDigit(body);
  if (expected !== actual) {
    return {
      valid: false,
      expectedCheckDigit: expected,
      reason: `Sai chữ số kiểm tra Mod-10 (đang là ${actual}, đúng phải là ${expected}).`,
    };
  }
  return { valid: true, normalized: clean, checkDigit: actual };
}

function suggestCompleteGs1Code(bodyDigits) {
  const clean = String(bodyDigits || '').trim();
  const digit = computeCheckDigit(clean);
  return digit === null ? null : `${clean}${digit}`;
}

function normalizeGtin14(gtin) {
  const check = validateGs1Numeric(gtin, [8, 12, 13, 14]);
  if (!check.valid) return null;
  return check.normalized.padStart(14, '0');
}

module.exports = {
  computeCheckDigit,
  validateGs1Numeric,
  suggestCompleteGs1Code,
  normalizeGtin14,
};
