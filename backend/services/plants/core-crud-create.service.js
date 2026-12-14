const {
  pool, invalidateAndBroadcast, logAudit,
  generateSlug, generatePublicPlantUrl, formatStandardNfcUid,
  syncPlantNfcToInventory
} = require('../../routes/plants/helpers');

async function createPlant(req, res) {
  try {
    const {
      schema_id, plant_type, plant_variety, planting_date, plant_age, health_status,
      location, plot_code, row_number, data, is_public, farm_id, latitude, longitude,
      tree_code, nfc_uid, initial_yield, past_diseases
    } = req.body;

    if (req.user.role !== 'admin') {
      if (!farm_id) {
        return res.status(400).json({ error: 'Vui lòng chọn trang trại để tạo cây trồng.' });
      }
      const farmCheck = await pool.query('SELECT id, user_id FROM farms WHERE id = $1', [farm_id]);
      if (farmCheck.rows.length === 0) {
        return res.status(404).json({ error: 'Trang trại không tồn tại.' });
      }
      const f = farmCheck.rows[0];
      const isOwner = Number(f.user_id) === Number(req.user.id);
      const isMember = req.user.farm_id && Number(req.user.farm_id) === Number(farm_id);
      if (!isOwner && !isMember) {
        return res.status(403).json({ error: 'Bạn không có quyền thêm cây vào trang trại này.' });
      }
    }

    let finalTreeCode = tree_code && tree_code.trim() ? tree_code.trim() : null;
    if (!finalTreeCode) {
      const year = new Date().getFullYear();
      const farmCode = farm_id ? `TT${String(farm_id).padStart(2, '0')}` : 'TT00';
      const countRes = await pool.query('SELECT COUNT(*)::int as count FROM plants WHERE farm_id IS NOT DISTINCT FROM $1', [farm_id || null]);
      const stt = String((countRes.rows[0].count || 0) + 1).padStart(3, '0');
      finalTreeCode = `${farmCode}-${year}-${stt}`;
    }

    const slug = finalTreeCode ? `${farm_id || 0}_${finalTreeCode}` : generateSlug(plant_type);
    const cleanNfcUid = formatStandardNfcUid(nfc_uid);

    let finalPlotCode = plot_code || null;
    let finalRowNum = row_number !== undefined && row_number !== null ? parseInt(row_number, 10) : null;
    if (!finalPlotCode && location) {
      const parts = location.split(',');
      if (parts[0]) {
        finalPlotCode = parts[0].trim();
        if (!/^lô\s+/i.test(finalPlotCode) && /^[a-zA-Z0-9\-_]+$/.test(finalPlotCode)) {
          finalPlotCode = 'Lô ' + finalPlotCode;
        }
      }
      if (parts[1] && /hàng\s*(\d+)/i.test(parts[1])) {
        const match = parts[1].match(/hàng\s*(\d+)/i);
        if (match) finalRowNum = parseInt(match[1], 10);
      }
    }

    if (farm_id && finalPlotCode) {
      try {
        await pool.query(
          `INSERT INTO farm_plots (farm_id, plot_code, plot_name)
           VALUES ($1, $2, $2)
           ON CONFLICT (farm_id, plot_code) DO NOTHING`,
          [farm_id, finalPlotCode]
        );
      } catch (_) {}
    }

    const plantData = {
      ...(data || {}),
      ...(initial_yield ? { initial_yield } : {}),
      ...(past_diseases && (Array.isArray(past_diseases) ? past_diseases.length : past_diseases) ? { past_diseases } : {})
    };

    const result = await pool.query(
      `INSERT INTO plants (public_slug, schema_id, plant_type, plant_variety, planting_date, plant_age, health_status, location, plot_code, row_number, data, is_public, farm_id, latitude, longitude, created_by, tree_code, nfc_uid)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
       ON CONFLICT (public_slug) DO UPDATE
       SET schema_id = EXCLUDED.schema_id, plant_type = EXCLUDED.plant_type, plant_variety = EXCLUDED.plant_variety,
           planting_date = EXCLUDED.planting_date, plant_age = EXCLUDED.plant_age, health_status = EXCLUDED.health_status,
           location = EXCLUDED.location, plot_code = EXCLUDED.plot_code, row_number = EXCLUDED.row_number,
           data = EXCLUDED.data, is_public = EXCLUDED.is_public, farm_id = EXCLUDED.farm_id,
           latitude = EXCLUDED.latitude, longitude = EXCLUDED.longitude, created_by = EXCLUDED.created_by,
           tree_code = EXCLUDED.tree_code, nfc_uid = COALESCE(EXCLUDED.nfc_uid, plants.nfc_uid), updated_at = NOW()
       RETURNING *`,
      [slug, schema_id || null, plant_type, plant_variety || '', planting_date || null, plant_age || '', health_status || 'Tốt',
       location, finalPlotCode, finalRowNum, JSON.stringify(plantData), is_public !== false, farm_id || null,
       latitude !== undefined && latitude !== null && latitude !== '' && Number.isFinite(Number(latitude)) ? parseFloat(latitude) : null,
       longitude !== undefined && longitude !== null && longitude !== '' && Number.isFinite(Number(longitude)) ? parseFloat(longitude) : null,
       req.user.id, finalTreeCode, cleanNfcUid]
    );

    const insertedPlant = result.rows[0];
    const publicUrl = generatePublicPlantUrl(insertedPlant.farm_id, insertedPlant.id, insertedPlant.nfc_uid);
    await pool.query('UPDATE plants SET public_url = $1 WHERE id = $2', [publicUrl, insertedPlant.id]);
    insertedPlant.public_url = publicUrl;

    if (insertedPlant.nfc_uid) {
      await syncPlantNfcToInventory(pool, {
        nfcUid: insertedPlant.nfc_uid,
        farmId: insertedPlant.farm_id,
        plantId: insertedPlant.id,
        userId: req.user.id,
        lat: insertedPlant.latitude,
        lng: insertedPlant.longitude
      });
    }

    await logAudit({
      actionType: 'CREATE_PLANT',
      tableName: 'plants',
      recordId: insertedPlant.id,
      userId: req.user.id,
      newData: insertedPlant,
      ipAddress: req.ip,
      notes: `Tạo mới cây #${insertedPlant.tree_code || insertedPlant.id}`
    });

    await invalidateAndBroadcast('plants_updated', {
      plant_id: insertedPlant.id,
      farm_id: insertedPlant.farm_id,
      action: 'create'
    }, ['farms_', 'plants_']);

    res.status(201).json(insertedPlant);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Lỗi server.' });
  }
}

module.exports = { createPlant };
