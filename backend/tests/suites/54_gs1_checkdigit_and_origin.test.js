const fs = require('fs');
const path = require('path');
const { describe, it, expect } = require('../test-framework');
const {
  computeCheckDigit,
  validateGs1Numeric,
  suggestCompleteGs1Code,
  normalizeGtin14,
} = require('../../modules/gs1/gs1.checkdigit');
const { resolvePublicOrigin } = require('../../modules/gs1/gs1.origin');
const {
  buildGs1Path,
  buildGs1Url,
  parseGs1DigitalLink,
  validateIso11784Rfid,
} = require('../../modules/gs1/gs1.digitalLink');

describe('Suite 54: GS1 Check Digit (Mod-10), Dynamic Origin & Digital Link Parity', () => {
  it('54.1 [CHECKDIGIT] computes and validates GTIN-8/12/13/14 and GLN-13 Mod-10 correctly', () => {
    // GTIN-13 official vector: 893850123456 + digit
    const d13 = computeCheckDigit('893850123456');
    const gtin13 = suggestCompleteGs1Code('893850123456');
    expect(d13 !== null).toBe(true);
    expect(validateGs1Numeric(gtin13, [13]).valid).toBe(true);
    expect(normalizeGtin14(gtin13)).toBe(`0${gtin13}`);

    // GTIN-8 & GTIN-12 & GTIN-14
    expect(validateGs1Numeric(suggestCompleteGs1Code('9638507'), [8]).valid).toBe(true);
    expect(validateGs1Numeric(suggestCompleteGs1Code('03600029145'), [12]).valid).toBe(true);
    expect(validateGs1Numeric(suggestCompleteGs1Code('0893850123456'), [14]).valid).toBe(true);

    // Corrupted check digit must fail and report expectedCheckDigit
    const wrongDigit = (d13 + 1) % 10;
    const bad = validateGs1Numeric(`893850123456${wrongDigit}`, [13]);
    expect(bad.valid).toBe(false);
    expect(bad.expectedCheckDigit).toBe(d13);

    // Non-numeric / wrong length must fail
    expect(validateGs1Numeric('893ABC', [13]).valid).toBe(false);
    expect(validateGs1Numeric('12345', [13]).valid).toBe(false);
  });

  it('54.2 [ORIGIN] resolves 5-tier dynamic origin without hardcoded domains & blocks Host injection', () => {
    // Tier 1 overrides all
    expect(
      resolvePublicOrigin(
        { headers: { host: 'evil.com' } },
        {
          GS1_PUBLIC_ORIGIN: 'https://nas.tbsgagtech.synology.me/',
          RENDER_EXTERNAL_URL: 'https://dev.plant-book.onrender.com',
        }
      )
    ).toBe('https://nas.tbsgagtech.synology.me');

    // Tier 3 uses RENDER_EXTERNAL_URL dynamically (dev or prod Render)
    expect(
      resolvePublicOrigin(null, {
        RENDER_EXTERNAL_URL: 'https://dev.plant-book.onrender.com/',
      })
    ).toBe('https://dev.plant-book.onrender.com');
    expect(
      resolvePublicOrigin(null, {
        RENDER_EXTERNAL_URL: 'https://plant-book.onrender.com',
      })
    ).toBe('https://plant-book.onrender.com');

    // Tier 4 uses sanitized request host, blocks CR/LF or path injection
    expect(
      resolvePublicOrigin(
        {
          headers: {
            'x-forwarded-proto': 'https',
            'x-forwarded-host': 'dev.plant-book.onrender.com',
          },
        },
        {}
      )
    ).toBe('https://dev.plant-book.onrender.com');

    expect(
      resolvePublicOrigin(
        {
          headers: {
            host: 'evil.com/phish?x=1',
          },
        },
        { PORT: '10000' }
      )
    ).toBe('http://localhost:10000');

    // Zero hardcoded onrender.com in modules/gs1
    const gs1Dir = path.join(__dirname, '../../modules/gs1');
    for (const file of fs.readdirSync(gs1Dir)) {
      const content = fs.readFileSync(path.join(gs1Dir, file), 'utf8');
      expect(content.includes('onrender.com')).toBe(false);
    }
  });

  it('54.3 [DIGITAL-LINK] builds path-only + dynamic URL and parses domain-agnostically', () => {
    const gtin = suggestCompleteGs1Code('0893850123456');
    const built = buildGs1Url(
      { gtin, lot: 'LOT202612A', serial: 'TREE0089', expiryYymmdd: '270605' },
      'https://dev.plant-book.onrender.com'
    );
    expect(built.ok).toBe(true);
    expect(built.gs1Path).toBe(`/01/${gtin}/10/LOT202612A/21/TREE0089?17=270605`);
    expect(built.url).toBe(`https://dev.plant-book.onrender.com/01/${gtin}/10/LOT202612A/21/TREE0089?17=270605`);

    const fromRender = parseGs1DigitalLink(built.url);
    const fromNas = parseGs1DigitalLink(`https://nas.tbsg.vn${built.gs1Path}`);
    const fromPath = parseGs1DigitalLink(built.gs1Path);
    expect(fromRender.gs1Path).toBe(built.gs1Path);
    expect(fromNas.gs1Path).toBe(built.gs1Path);
    expect(fromPath.gs1Path).toBe(built.gs1Path);
    expect(fromPath.lot).toBe('LOT202612A');
    expect(fromPath.serial).toBe('TREE0089');
    expect(fromPath.expiryYymmdd).toBe('270605');

    // Reject invalid path segment or bad expiry
    expect(buildGs1Path({ gtin, serial: 'BAD/SLASH' }).ok).toBe(false);
    expect(buildGs1Path({ gtin, expiryYymmdd: '2027' }).ok).toBe(false);
  });

  it('54.4 [RFID-ISO11784] validates 15-digit animal ear tag and extracts country code 704', () => {
    const valid = validateIso11784Rfid('704-000123456789');
    expect(valid.valid).toBe(true);
    expect(valid.rfid15Digit).toBe('704000123456789');
    expect(valid.countryCode).toBe('704');
    expect(valid.nationalId).toBe('000123456789');

    expect(validateIso11784Rfid('70412345').valid).toBe(false);
    expect(validateIso11784Rfid('704ABC123456789').valid).toBe(false);
  });
});
