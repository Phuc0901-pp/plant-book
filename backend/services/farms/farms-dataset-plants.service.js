const nfcSecurity = require('../nfcSecurityService');

function formatPlantsAndBiomass(plants, farmId, logsByPlant, mediaByPlant, nfcByPlant) {
  const ageStrataBreakdown = {
    juvenile_lt_3yr: { count: 0, factor_tco2e: 0.009, annual_tco2e: 0 },
    mature_3_to_7yr: { count: 0, factor_tco2e: 0.022, annual_tco2e: 0 },
    prime_gt_7yr: { count: 0, factor_tco2e: 0.034, annual_tco2e: 0 }
  };
  let annualAgeStratifiedCo2Tco2e = 0;
  let totalAboveGroundBiomassKg = 0;

  const formattedPlants = plants.map(p => {
    const pLogs = logsByPlant[p.id] || [];
    const pMedia = [...(mediaByPlant[p.id] || [])];
    if (p.image_url) {
      pMedia.unshift({
        media_id: `avatar_${p.id}`,
        plant_id: p.id,
        media_type: 'image',
        url: p.image_url,
        caption: 'Ảnh đại diện cây trồng',
        created_at: p.created_at
      });
    }

    const entityClass = p.entity_class || 'plant';
    const plantGlobalDid = p.global_did || `did:agtech:vn:${entityClass}:${farmId}:${p.id}`;
    const nfcTagObj = nfcByPlant[p.id] || null;
    const rawUid = p.nfc_uid || p.nfc_tag_id || (nfcTagObj ? (nfcTagObj.nfc_uid || nfcTagObj.uid) : null);
    const issueLevel = nfcTagObj ? nfcTagObj.issue_level : 1;

    let ageYears = 5;
    if (p.plant_age) {
      const ageMatch = String(p.plant_age).match(/(\d+(\.\d+)?)/);
      if (ageMatch) {
        const v = parseFloat(ageMatch[1]);
        ageYears = /tháng|month/i.test(String(p.plant_age)) ? Math.max(0.5, v / 12) : Math.max(0.5, v);
      }
    } else if (p.planting_date) {
      const dt = new Date(p.planting_date);
      if (!isNaN(dt.getTime())) {
        ageYears = Math.max(0.5, (Date.now() - dt.getTime()) / (365.25 * 24 * 3600 * 1000));
      }
    }

    const defaultDbh = ageYears < 3 ? 8.5 : (ageYears <= 7 ? 18.5 : 26.0);
    const defaultHeight = ageYears < 3 ? 2.4 : (ageYears <= 7 ? 4.5 : 6.2);
    const dbhCm = parseFloat(p.biomass_dbh_cm) || defaultDbh;
    const heightM = parseFloat(p.canopy_height_m) || defaultHeight;
    const woodDensity = 0.58;
    const plantAgbKg = entityClass === 'plant'
      ? parseFloat((0.0673 * Math.pow(woodDensity * Math.pow(dbhCm, 2) * heightM, 0.976)).toFixed(2))
      : 0;
    totalAboveGroundBiomassKg += plantAgbKg;

    if (entityClass === 'plant') {
      if (ageYears < 3) {
        ageStrataBreakdown.juvenile_lt_3yr.count += 1;
        ageStrataBreakdown.juvenile_lt_3yr.annual_tco2e = parseFloat((ageStrataBreakdown.juvenile_lt_3yr.annual_tco2e + 0.009).toFixed(4));
        annualAgeStratifiedCo2Tco2e += 0.009;
      } else if (ageYears <= 7) {
        ageStrataBreakdown.mature_3_to_7yr.count += 1;
        ageStrataBreakdown.mature_3_to_7yr.annual_tco2e = parseFloat((ageStrataBreakdown.mature_3_to_7yr.annual_tco2e + 0.022).toFixed(4));
        annualAgeStratifiedCo2Tco2e += 0.022;
      } else {
        ageStrataBreakdown.prime_gt_7yr.count += 1;
        ageStrataBreakdown.prime_gt_7yr.annual_tco2e = parseFloat((ageStrataBreakdown.prime_gt_7yr.annual_tco2e + 0.034).toFixed(4));
        annualAgeStratifiedCo2Tco2e += 0.034;
      }
    }

    return {
      plant_id: p.id,
      global_did: plantGlobalDid,
      entity_class: entityClass,
      tree_code: p.tree_code || String(p.id),
      nfc_uid: rawUid,
      nfc_card_security: rawUid ? {
        uid: rawUid,
        card_type: nfcTagObj ? nfcTagObj.card_type : 'NTAG213_CRYPTO',
        issue_level: issueLevel,
        trace_flag: nfcTagObj ? nfcTagObj.trace_flag : false,
        chuid_hash: nfcTagObj ? nfcTagObj.chuid_hash : nfcSecurity.generatePivChuidHash(rawUid, p.id, issueLevel)
      } : null,
      taxonomy: {
        plant_type: p.plant_type,
        plant_variety: p.plant_variety || null,
        plant_age: p.plant_age || null,
        planting_date: p.planting_date || null
      },
      spatial_location: {
        plot_code: p.plot_code || null,
        row_number: p.row_number || null,
        latitude: p.latitude !== null && p.latitude !== undefined ? parseFloat(p.latitude) : null,
        longitude: p.longitude !== null && p.longitude !== undefined ? parseFloat(p.longitude) : null,
        location_label: p.location || null
      },
      health_and_phytosanitary: {
        current_health_status: p.health_status || 'Tốt',
        past_diseases: p.past_diseases || null,
        is_quarantined: !!(p.quarantine_until && new Date(p.quarantine_until) > new Date()),
        quarantine_until: p.quarantine_until || null
      },
      biomass_and_carbon: {
        dbh_cm: dbhCm,
        canopy_height_m: heightM,
        above_ground_biomass_kg: plantAgbKg
      },
      yield_and_baseline: {
        initial_yield_kg: parseFloat(p.initial_yield) || 0,
        cumulative_logs_count: pLogs.length
      },
      cultivation_logs: pLogs,
      media_gallery: pMedia,
      created_at: p.created_at,
      updated_at: p.updated_at
    };
  });

  return { formattedPlants, ageStrataBreakdown, annualAgeStratifiedCo2Tco2e, totalAboveGroundBiomassKg };
}

function buildFarmMediaGallery(formattedPlants) {
  const farmMediaGallery = [];
  formattedPlants.forEach(fp => {
    fp.media_gallery.forEach(m => farmMediaGallery.push(m));
    fp.cultivation_logs.forEach(l => {
      (l.media_attachments || []).forEach(att => {
        farmMediaGallery.push({
          plant_id: fp.plant_id,
          tree_code: fp.tree_code,
          log_id: l.log_id,
          log_type: l.log_type,
          media_type: att.type,
          url: att.url,
          created_at: l.log_date
        });
      });
    });
  });
  return farmMediaGallery;
}

module.exports = { formatPlantsAndBiomass, buildFarmMediaGallery };
