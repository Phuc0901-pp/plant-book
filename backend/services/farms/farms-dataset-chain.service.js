const crypto = require('crypto');
const nfcSecurity = require('../nfcSecurityService');
const { computeCanonicalPlantLogHash } = require('../../routes/plants/helpers');

function enrichNfcTags(nfcRows) {
  const nfcByPlant = {};
  const enrichedNfcTags = nfcRows.map(tag => {
    const issueLvl = parseInt(tag.issue_level, 10) || 1;
    const tagUid = tag.nfc_uid || tag.uid || '';
    const chuid = tag.chuid_hash || (tagUid ? nfcSecurity.generatePivChuidHash(tagUid, tag.plant_id || 0, issueLvl) : null);
    const enriched = {
      ...tag,
      issue_level: issueLvl,
      card_type: tag.card_type || 'NTAG213_CRYPTO',
      trace_flag: Boolean(tag.trace_flag),
      chuid_hash: chuid
    };
    if (tag.plant_id) nfcByPlant[tag.plant_id] = enriched;
    return enriched;
  });
  return { nfcByPlant, enrichedNfcTags };
}

function verifyLogHashChain(allLogsRaw) {
  let runningPrevHash = 'GENESIS_00000000000000000000000000000000000000000000000000000000';
  let genesisHash = runningPrevHash;
  let chainIntact = true;
  const tamperedLogIds = [];

  const hashVerifiedLogs = allLogsRaw.map((log, idx) => {
    const expectedPrevH = runningPrevHash;
    const prevMatch = !log.prev_log_hash || log.prev_log_hash === expectedPrevH;
    const prevForHash = log.prev_log_hash || expectedPrevH;
    const canonicalHash = computeCanonicalPlantLogHash(prevForHash, log);
    const legacyStr = `${prevForHash}|${log.id}|${log.plant_id}|${log.log_type}|${log.log_date}|${log.batch_code || ''}`;
    const legacyHash = crypto.createHash('sha256').update(legacyStr).digest('hex');
    const hasStoredHash = Boolean(log.record_hash);
    const hashMatch = !hasStoredHash || log.record_hash === canonicalHash || log.record_hash === legacyHash;
    const isEntryValid = prevMatch && hashMatch;
    if (!isEntryValid) {
      chainIntact = false;
      tamperedLogIds.push(log.id);
    }
    const finalRecordHash = log.record_hash || canonicalHash;
    if (idx === 0) genesisHash = prevForHash;
    runningPrevHash = finalRecordHash;
    return {
      ...log,
      prev_log_hash: prevForHash,
      record_hash: finalRecordHash,
      hash_verified: isEntryValid,
      is_locked: log.is_locked !== false
    };
  });

  return { hashVerifiedLogs, genesisHash, runningPrevHash, chainIntact, tamperedLogIds };
}

function groupMediaByPlant(allMedia) {
  const mediaByPlant = {};
  allMedia.forEach(m => {
    if (!mediaByPlant[m.plant_id]) mediaByPlant[m.plant_id] = [];
    mediaByPlant[m.plant_id].push({
      media_id: m.id,
      plant_id: m.plant_id,
      media_type: m.media_type || (String(m.file_url || m.url || '').match(/\.(mp4|mov|webm)$/i) ? 'video' : 'image'),
      url: m.file_url || m.url || m.image_url,
      caption: m.caption || m.description || null,
      created_at: m.uploaded_at || m.created_at || null
    });
  });
  return mediaByPlant;
}

module.exports = { enrichNfcTags, verifyLogHashChain, groupMediaByPlant };
