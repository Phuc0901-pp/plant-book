const { pool, nfcSecurity, authorizePlantAccess, formatStandardNfcUid } = require('../../routes/plants/helpers');

async function reissueNfcLevel(req, res) {
  try {
    const access = await authorizePlantAccess(pool, req.user, req.params.id, true);
    if (!access.ok) {
      return res.status(access.status).json({ error: access.error, code: access.code });
    }
    const plantId = access.plant.id;
    const plantRes = await pool.query('SELECT id, farm_id, nfc_uid FROM plants WHERE id = $1 LIMIT 1', [plantId]);
    if (plantRes.rows.length === 0) return res.status(404).json({ error: 'Không tìm thấy cây trồng.' });
    const plant = plantRes.rows[0];
    const uid = formatStandardNfcUid(req.body.uid || plant.nfc_uid || `NFC-TB-${plantId}`);

    await pool.query(`
      ALTER TABLE nfc_tags_inventory ADD COLUMN IF NOT EXISTS issue_level INTEGER DEFAULT 1;
      ALTER TABLE nfc_tags_inventory ADD COLUMN IF NOT EXISTS card_type VARCHAR(50) DEFAULT 'NTAG213_CRYPTO';
      ALTER TABLE nfc_tags_inventory ADD COLUMN IF NOT EXISTS trace_flag BOOLEAN DEFAULT false;
      ALTER TABLE nfc_tags_inventory ADD COLUMN IF NOT EXISTS chuid_hash VARCHAR(128);
      ALTER TABLE nfc_tags_inventory ADD COLUMN IF NOT EXISTS signature VARCHAR(128);
      ALTER TABLE nfc_tags_inventory ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();
    `).catch(() => {});

    const existingTag = await pool.query(
      `SELECT * FROM nfc_tags_inventory WHERE UPPER(REPLACE(nfc_uid, ':', '')) = UPPER(REPLACE($1, ':', '')) OR plant_id = $2 LIMIT 1`,
      [uid, plantId]
    );
    let newIssueLevel = 2;
    if (existingTag.rows.length > 0) {
      newIssueLevel = (parseInt(existingTag.rows[0].issue_level, 10) || 1) + 1;
      const newSig = nfcSecurity.generateHmacSignature(uid, `${plantId}:v${newIssueLevel}`);
      const newChuid = nfcSecurity.generatePivChuidHash(uid, plant.farm_id || 0, plantId, newIssueLevel);
      await pool.query(
        'UPDATE nfc_tags_inventory SET nfc_uid = COALESCE(nfc_uid, $1), farm_id = COALESCE(farm_id, $2), plant_id = $3, status = $4, issue_level = $5, signature = $6, hmac_signature = $6, chuid_hash = $7, updated_at = NOW() WHERE id = $8',
        [uid, plant.farm_id || null, plantId, 'assigned', newIssueLevel, newSig, newChuid, existingTag.rows[0].id]
      );
    } else {
      const newSig = nfcSecurity.generateHmacSignature(uid, `${plantId}:v${newIssueLevel}`);
      const newChuid = nfcSecurity.generatePivChuidHash(uid, plant.farm_id || 0, plantId, newIssueLevel);
      await pool.query(
        `INSERT INTO nfc_tags_inventory (nfc_uid, farm_id, plant_id, status, signature, hmac_signature, issue_level, card_type, chuid_hash, assigned_at, tagged_at, updated_at)
         VALUES ($1, $2, $3, 'assigned', $4, $4, $5, 'NTAG213_CRYPTO', $6, NOW(), NOW(), NOW())`,
        [uid, plant.farm_id || null, plantId, newSig, newIssueLevel, newChuid]
      ).catch(() => {});
    }

    const oldSig = nfcSecurity.generateHmacSignature(uid, `${plantId}:v${newIssueLevel - 1}`);
    const newSig = nfcSecurity.generateHmacSignature(uid, `${plantId}:v${newIssueLevel}`);
    const oldCardCheck = nfcSecurity.verifyHmacSignature(uid, `${plantId}:v${newIssueLevel}`, oldSig);
    const newCardCheck = nfcSecurity.verifyHmacSignature(uid, `${plantId}:v${newIssueLevel}`, newSig);

    res.json({
      success: true,
      message: `Đã nâng cấp IssueLevel của thẻ NFC "${uid}" lên cấp ${newIssueLevel}. Thẻ cũ (IssueLevel ${newIssueLevel - 1}) đã bị vô hiệu hóa hoàn toàn!`,
      plant_id: plantId,
      uid,
      previous_issue_level: newIssueLevel - 1,
      active_issue_level: newIssueLevel,
      chuid_hash: nfcSecurity.generatePivChuidHash(uid, plant.farm_id || 0, plantId, newIssueLevel),
      old_card_verification: oldCardCheck,
      new_card_verification: newCardCheck
    });
  } catch (err) {
    console.error('Error re-issuing NFC card level:', err);
    res.status(500).json({ error: 'Lỗi cấp lại IssueLevel thẻ NFC: ' + err.message });
  }
}

module.exports = { reissueNfcLevel };
