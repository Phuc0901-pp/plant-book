const crypto = require('crypto');
const { CBV_BIZ_STEPS } = require('./gs1.constants');
const { resolvePublicOrigin } = require('./gs1.origin');

const SENSITIVE_KEYS = new Set([
  'cost', 'revenue', 'unit_price', 'total_cost', 'labor_cost', 'price',
  'package_price', 'salary', 'phone', 'email', 'password', 'password_hash',
  'token', 'secret', 'citizen_id', 'bank_account', 'api_key',
]);

function scrubSensitiveFields(value) {
  if (Array.isArray(value)) return value.map(scrubSensitiveFields);
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (SENSITIVE_KEYS.has(String(k).toLowerCase())) continue;
      out[k] = scrubSensitiveFields(v);
    }
    return out;
  }
  return value;
}

function toVietnamIso8601(raw) {
  const d = raw ? new Date(raw) : new Date();
  if (Number.isNaN(d.getTime())) return new Date(Date.now() + 7 * 3600000).toISOString().replace('Z', '+07:00');
  const shifted = new Date(d.getTime() + 7 * 3600000);
  return shifted.toISOString().replace('Z', '+07:00');
}

function computePayloadSha256(payload) {
  return crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

function computeDeterministicEventId({ entityType, entityId, gs1Path, bizStep, eventTime }) {
  const seed = `${entityType}|${entityId}|${gs1Path}|${bizStep}|${eventTime}`;
  return `ni:///sha-256;${crypto.createHash('sha256').update(seed).digest('hex').slice(0, 40)}`;
}

function mapLogTypeToBizStep(logType) {
  const lower = String(logType || '').toLowerCase();
  if (lower.includes('thu hoạch') || lower.includes('harvest')) return CBV_BIZ_STEPS.TRANSFORMING;
  if (lower.includes('kiểm') || lower.includes('inspect')) return CBV_BIZ_STEPS.INSPECTING;
  if (lower.includes('xuất') || lower.includes('giao') || lower.includes('ship')) return CBV_BIZ_STEPS.SHIPPING;
  return CBV_BIZ_STEPS.COMMISSIONING;
}

function serializePlantLogToEpcis({ log, identity, plant = null, farm = null, origin = null }) {
  const baseOrigin = typeof origin === 'string' && origin ? origin : resolvePublicOrigin(null);
  const gs1Path = identity?.gs1_path || `/01/${identity?.gtin || '08939999000291'}/21/${plant?.tree_code || identity?.entity_id || 0}`;
  const eventTime = toVietnamIso8601(log?.log_date || log?.created_at);
  const bizStep = mapLogTypeToBizStep(log?.log_type);
  const eventID = computeDeterministicEventId({
    entityType: 'plant_log',
    entityId: log?.id || identity?.entity_id || 0,
    gs1Path,
    bizStep,
    eventTime,
  });

  const safeDetails = scrubSensitiveFields(log?.details || {});
  const epcisPayload = {
    '@context': ['https://ref.gs1.org/standards/epcis/2.0.0/epcis-context.jsonld'],
    type: 'EPCISDocument',
    schemaVersion: '2.0',
    creationDate: toVietnamIso8601(new Date()),
    epcisBody: {
      eventList: [
        {
          type: 'ObjectEvent',
          eventID,
          eventTime,
          eventTimeZoneOffset: '+07:00',
          epcList: [`${baseOrigin}${gs1Path}`],
          action: 'OBSERVE',
          bizStep,
          disposition: 'urn:epcglobal:cbv:disp:active',
          readPoint: { id: identity?.gln ? `${baseOrigin}/414/${identity.gln}` : `${baseOrigin}/414/8939999000291` },
          bizLocation: { id: identity?.gln ? `${baseOrigin}/414/${identity.gln}` : `${baseOrigin}/414/8939999000291` },
          'tanbao:agronomy': scrubSensitiveFields({
            farmName: farm?.name || null,
            pucCode: farm?.puc_code || null,
            plantType: plant?.plant_type || null,
            logType: log?.log_type || 'care',
            note: log?.note || null,
            details: safeDetails,
          }),
        },
      ],
    },
  };

  return {
    eventId: eventID,
    bizStep,
    epcisPayload,
    payloadSha256: computePayloadSha256(epcisPayload),
  };
}

function serializeHarvestLotToEpcis({ lot, identity, farm = null, origin = null }) {
  const baseOrigin = typeof origin === 'string' && origin ? origin : resolvePublicOrigin(null);
  const gs1Path = lot?.lgtin_path || identity?.gs1_path;
  const eventTime = toVietnamIso8601(lot?.harvest_date || lot?.created_at);
  const bizStep = CBV_BIZ_STEPS.COMMISSIONING;
  const eventID = computeDeterministicEventId({
    entityType: 'lot',
    entityId: lot?.id || 0,
    gs1Path,
    bizStep,
    eventTime,
  });

  const epcisPayload = {
    '@context': ['https://ref.gs1.org/standards/epcis/2.0.0/epcis-context.jsonld'],
    type: 'EPCISDocument',
    schemaVersion: '2.0',
    creationDate: toVietnamIso8601(new Date()),
    epcisBody: {
      eventList: [
        {
          type: 'ObjectEvent',
          eventID,
          eventTime,
          eventTimeZoneOffset: '+07:00',
          action: 'ADD',
          bizStep,
          disposition: lot?.phi_verified !== false
            ? 'urn:epcglobal:cbv:disp:conformant'
            : 'urn:epcglobal:cbv:disp:non_conformant',
          quantityList: [
            {
              epcClass: `${baseOrigin}${gs1Path}`,
              quantity: Number(lot?.quantity_kg || 0),
              uom: 'KGM',
            },
          ],
          readPoint: { id: identity?.gln ? `${baseOrigin}/414/${identity.gln}` : `${baseOrigin}/414/8939999000291` },
          bizLocation: { id: identity?.gln ? `${baseOrigin}/414/${identity.gln}` : `${baseOrigin}/414/8939999000291` },
          'tanbao:harvestLot': scrubSensitiveFields({
            farmName: farm?.name || null,
            pucCode: farm?.puc_code || null,
            lotCode: lot?.lot_code,
            gtin: lot?.gtin,
            expiryYymmdd: lot?.expiry_yymmdd || null,
            phiVerified: Boolean(lot?.phi_verified),
            sourcePlantCount: Array.isArray(lot?.source_plant_ids) ? lot.source_plant_ids.length : 0,
          }),
        },
      ],
    },
  };

  return {
    eventId: eventID,
    bizStep,
    epcisPayload,
    payloadSha256: computePayloadSha256(epcisPayload),
  };
}

module.exports = {
  SENSITIVE_KEYS,
  scrubSensitiveFields,
  toVietnamIso8601,
  computePayloadSha256,
  computeDeterministicEventId,
  serializePlantLogToEpcis,
  serializeHarvestLotToEpcis,
};
