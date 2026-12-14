const { pool, formatStandardNfcUid, syncPlantNfcToInventory } = require('../../routes/plants/helpers');
const { authorizeFarmMember, normalizeLatLng, broadcastPlantsUpdated } = require('./nfc-helpers.service');

async function ensurePlotExists(farmId, finalPlot) {
  try {
    const existingPlot = await pool.query(
      'SELECT id FROM farm_plots WHERE farm_id = $1 AND UPPER(plot_code) = UPPER($2) LIMIT 1',
      [farmId, finalPlot]
    );
    if (existingPlot.rows.length === 0) {
      await pool.query(
        'INSERT INTO farm_plots (farm_id, plot_code, plot_name) VALUES ($1, $2, $3)',
        [farmId, finalPlot, `Lô ${finalPlot}`]
      );
    }
  } catch (_) {}
}

function buildSingleProvisionSlug(varietyOrType, finalPlot, finalCode) {
  const cleanVarietySlug = (varietyOrType || 'tree')
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '-')
    .replace(/-+/g, '-');
  const cleanCodeSlug = finalCode.toLowerCase().replace(/[^a-z0-9]/g, '-');
  const randomSuffix = Math.floor(Math.random() * 89999 + 10000);
  return `${cleanVarietySlug}-${finalPlot.toLowerCase()}-${cleanCodeSlug}-${randomSuffix}`;
}

async function runPostProvisionEffects(req, farmId, newPlant, cleanUid, effectiveCover, initialGrowthStage, lat, lng) {
  const origin = (process.env.APP_URL || 'https://dev-plantbook.onrender.com').replace(/\/$/, '');
  const uidSuffix = cleanUid ? `/${encodeURIComponent(cleanUid)}` : '';
  const hierarchicalUrl = `${origin}/${farmId}/${newPlant.id}${uidSuffix}`;
  const publicUrl = `${origin}/plant/${newPlant.public_slug}`;

  try {
    await pool.query('UPDATE plants SET public_url = $1 WHERE id = $2', [hierarchicalUrl, newPlant.id]);
    newPlant.public_url = hierarchicalUrl;
  } catch (_) {}

  if (effectiveCover) {
    try {
      await pool.query(`
        INSERT INTO plant_media (plant_id, object_name, url, caption, media_type, uploaded_at)
        VALUES ($1, $2, $3, $4, 'image', NOW())
      `, [newPlant.id, `growth_${newPlant.id}_${Date.now()}.jpg`, effectiveCover, initialGrowthStage || 'Ảnh chụp hiện trường khởi tạo']);
    } catch (mediaErr) {
      console.warn('Plant media insert notice:', mediaErr.message);
    }
  }

  if (cleanUid) {
    await syncPlantNfcToInventory(pool, {
      nfcUid: cleanUid, farmId, plantId: newPlant.id, userId: req.user.id, lat, lng
    }).catch((nfcErr) => {
      console.warn('NFC inventory update notice:', nfcErr.message);
    });
  }

  broadcastPlantsUpdated(req, { plant_id: newPlant.id, farm_id: farmId, action: 'single_provision' });
  return { hierarchicalUrl, publicUrl };
}

async function singleProvision(req, res) {
  const client = await pool.connect();
  try {
    const b = req.body;
    const rawFarmId = parseInt(b.farm_id || req.user.farm_id);
    if (!rawFarmId || isNaN(rawFarmId)) {
      return res.status(400).json({ error: 'Mã trang trại là bắt buộc.' });
    }
    const authCheck = await authorizeFarmMember(pool, req.user, rawFarmId, 'Bạn không có quyền thêm cây vào trang trại này.');
    if (!authCheck.ok) {
      return res.status(authCheck.status).json({ error: authCheck.error });
    }
    const farmId = authCheck.farmId;

    const { lat, lng } = normalizeLatLng(b.latitude, b.longitude);
    const acc = b.gps_accuracy !== undefined && b.gps_accuracy !== '' && b.gps_accuracy !== null ? parseFloat(b.gps_accuracy) : null;
    const cleanUid = b.nfc_uid && String(b.nfc_uid).trim() ? formatStandardNfcUid(b.nfc_uid) : null;
    const finalPlot = b.plot_code && String(b.plot_code).trim() ? String(b.plot_code).trim().toUpperCase() : 'A1';
    const finalRow = b.row_number && parseInt(b.row_number) ? parseInt(b.row_number) : 1;

    await ensurePlotExists(farmId, finalPlot);

    let finalCode = b.tree_code && String(b.tree_code).trim() ? String(b.tree_code).trim() : null;
    if (!finalCode) {
      const countRes = await pool.query('SELECT COUNT(*)::int as count FROM plants WHERE farm_id = $1', [farmId]);
      finalCode = `C${String((countRes.rows[0].count || 0) + 1).padStart(3, '0')}`;
    }

    const publicSlug = buildSingleProvisionSlug(b.plant_variety || b.plant_type, finalPlot, finalCode);
    const effectiveCover = b.photo_url || b.cover_image || null;
    const pastDiseasesList = Array.isArray(b.past_diseases) ? b.past_diseases : (b.past_diseases ? [b.past_diseases] : []);

    const plantMetadata = {
      gps_accuracy: acc,
      provision_source: 'sub_gateway',
      past_diseases: pastDiseasesList,
      initial_growth_stage: b.initial_growth_stage || null,
      initial_yield: b.initial_yield ? parseFloat(b.initial_yield) : 0,
      puc_code: b.puc_code || null,
      passport_standard: b.passport_standard || null,
      vietgap_cert_number: b.vietgap_cert_number || null,
      vietgap_cert_org: b.vietgap_cert_org || null,
      seed_origin: b.seed_origin || null,
      batch_code: b.batch_code || null
    };

    await client.query('BEGIN');
    const plantInsert = await client.query(`
      INSERT INTO plants (
        farm_id, tree_code, plant_variety, plant_type, planting_date,
        plant_age, plot_code, row_number, latitude, longitude,
        location, cover_image, nfc_uid, public_slug, health_status,
        data, is_public, created_by
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
        $11, $12, $13, $14, $15, $16, true, $17
      ) RETURNING *
    `, [
      farmId, finalCode, b.plant_variety || 'Sầu riêng Ri6', b.plant_type || 'Sầu riêng', b.planting_date || null,
      b.plant_age || null, finalPlot, finalRow, lat, lng,
      b.location || `Lô ${finalPlot} - Hàng ${finalRow}`, effectiveCover, cleanUid, publicSlug, b.health_status || 'Tốt',
      JSON.stringify(plantMetadata), req.user.id
    ]);
    const newPlant = plantInsert.rows[0];

    await client.query('UPDATE farms SET total_plants = COALESCE(total_plants, 0) + 1 WHERE id = $1', [farmId]);
    if (b.puc_code || b.vietgap_cert_number || b.vietgap_cert_org) {
      try {
        await client.query(`
          UPDATE farms
          SET puc_code = COALESCE(puc_code, $1),
              vietgap_cert_number = COALESCE(vietgap_cert_number, $2),
              vietgap_cert_org = COALESCE(vietgap_cert_org, $3)
          WHERE id = $4
        `, [b.puc_code || null, b.vietgap_cert_number || null, b.vietgap_cert_org || null, farmId]);
      } catch (_) {}
    }

    await client.query('COMMIT');

    const { hierarchicalUrl, publicUrl } = await runPostProvisionEffects(
      req, farmId, newPlant, cleanUid, effectiveCover, b.initial_growth_stage, lat, lng
    );

    res.status(201).json({
      success: true,
      message: `Đã khai báo thành công cây #${newPlant.tree_code}!`,
      plant: newPlant,
      nfc_uid: cleanUid,
      public_url: publicUrl,
      hierarchical_url: hierarchicalUrl,
      gps_accuracy: acc
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Error in single-provision:', err);
    res.status(500).json({ error: 'Lỗi server khi khai báo cây: ' + err.message });
  } finally {
    client.release();
  }
}

module.exports = { singleProvision };
