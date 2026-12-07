const GS1_AI = Object.freeze({
  GTIN: '01',
  LOT: '10',
  EXPIRY: '17',
  SERIAL: '21',
});

const GS1_ALLOWED_LENGTHS = Object.freeze({
  GTIN: [8, 12, 13, 14],
  GLN: [13],
  SSCC: [18],
});

const GS1_ENTITY_TYPES = Object.freeze([
  'farm',
  'plant',
  'animal',
  'lot',
  'supply',
]);

const GS1_MODES = Object.freeze(['sandbox', 'official']);

const CBV_BIZ_STEPS = Object.freeze({
  COMMISSIONING: 'urn:epcglobal:cbv:bizstep:commissioning',
  INSPECTING: 'urn:epcglobal:cbv:bizstep:inspecting',
  TRANSFORMING: 'urn:epcglobal:cbv:bizstep:transforming',
  SHIPPING: 'urn:epcglobal:cbv:bizstep:shipping',
});

const ISO_11784_RFID_REGEX = /^\d{15}$/;
const GS1_EXPIRY_YYMMDD_REGEX = /^\d{6}$/;
const GS1_SEGMENT_SAFE_REGEX = /^[A-Za-z0-9._-]+$/;
const SAFE_HOSTNAME_REGEX =
  /^[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:\d{1,5})?$/i;

module.exports = {
  GS1_AI,
  GS1_ALLOWED_LENGTHS,
  GS1_ENTITY_TYPES,
  GS1_MODES,
  CBV_BIZ_STEPS,
  ISO_11784_RFID_REGEX,
  GS1_EXPIRY_YYMMDD_REGEX,
  GS1_SEGMENT_SAFE_REGEX,
  SAFE_HOSTNAME_REGEX,
};
