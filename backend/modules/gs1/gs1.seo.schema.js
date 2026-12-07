const crypto = require('crypto');

function escapeHtml(raw) {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function computeWeakEtag(payload) {
  const hash = crypto
    .createHash('sha1')
    .update(String(payload || ''))
    .digest('hex')
    .slice(0, 16);
  return `W/"gs1-${hash}"`;
}

/**
 * Generates Schema.org JSON-LD (Product / Place + VietGAP certification).
 * Strictly excludes financial fields (cost/revenue/price) and PII (phone/email).
 */
function buildSchemaOrgJsonLd({ identity, entity, farm, origin, canonicalUrl }) {
  const farmName = farm?.name || entity?.farm_name || 'Tanbao AgTech Farm';
  const gln = identity?.gln || null;
  const gtin = identity?.gtin || null;

  if (identity?.entity_type === 'farm') {
    return {
      '@context': 'https://schema.org',
      '@type': 'Place',
      name: farmName,
      url: canonicalUrl,
      globalLocationNumber: gln || undefined,
      geo:
        farm?.latitude != null && farm?.longitude != null
          ? {
              '@type': 'GeoCoordinates',
              latitude: Number(farm.latitude),
              longitude: Number(farm.longitude),
            }
          : undefined,
    };
  }

  const productName =
    entity?.plant_type ||
    entity?.animal_type ||
    `GS1 Traceable Item ${identity?.serial_number || ''}`.trim();

  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: productName,
    category: entity?.plant_variety || entity?.breed || 'Agricultural Product',
    sku: entity?.tree_code || entity?.animal_code || identity?.serial_number || undefined,
    gtin14: gtin ? String(gtin).padStart(14, '0') : undefined,
    serialNumber: identity?.serial_number || undefined,
    batchNumber: identity?.lot_code || undefined,
    url: canonicalUrl,
    image: (entity?.image_url || entity?.cover_image) && /^https?:\/\//i.test(entity?.image_url || entity?.cover_image)
      ? (entity?.image_url || entity?.cover_image)
      : undefined,
    manufacturer: {
      '@type': 'Organization',
      name: farmName,
      url: gln ? `${origin}/414/${gln}` : origin,
      globalLocationNumber: gln || undefined,
    },
    additionalProperty: [
      {
        '@type': 'PropertyValue',
        name: 'VietGAP Certification',
        value: farm?.vietgap_cert_number || farm?.vietgap_cert_code || farm?.puc_code || 'VietGAP Verified',
      },
      {
        '@type': 'PropertyValue',
        name: 'GS1 Mode',
        value: identity?.mode || 'sandbox',
      },
    ],
  };
}

module.exports = {
  escapeHtml,
  computeWeakEtag,
  buildSchemaOrgJsonLd,
};
