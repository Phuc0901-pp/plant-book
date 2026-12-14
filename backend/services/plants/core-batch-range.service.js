const { pool, generateSlug, generatePublicPlantUrl } = require('../../routes/plants/helpers');
const { buildTreesToInsert, resolvePlotAndRow, ensureFarmPlot } = require('./core-batch-range-prep.service');

async function batchImportPlants(req, res) {
  const client = await pool.connect();
  try {
    const { farm_id, plant_type, plant_variety, plant_age, health_status, schema_id, is_public, items } = req.body;
    if (!plant_type) {
      return res.status(400).json({ error: 'Loại cây là bắt buộc.' });
    }
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Danh sách cây import trống.' });
    }

    await client.query('BEGIN');
    const inserted = [];

    for (const item of items) {
      const stt = item.stt || '';
      const slug = stt ? `${req.user.id}_${farm_id || 0}_${stt}` : generateSlug(plant_type);
      const lat = parseFloat(item.n || item.latitude);
      const lng = parseFloat(item.e || item.longitude);
      const location = farm_id ? `Lô nhập CSV - STT ${stt}` : `Nhập CSV - STT ${stt}`;

      const resDb = await client.query(
        `INSERT INTO plants (public_slug, schema_id, plant_type, plant_variety, plant_age, health_status, location, data, is_public, farm_id, latitude, longitude, created_by, tree_code)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
         ON CONFLICT (public_slug) DO UPDATE
         SET schema_id = EXCLUDED.schema_id, plant_type = EXCLUDED.plant_type, plant_variety = EXCLUDED.plant_variety,
             plant_age = EXCLUDED.plant_age, health_status = EXCLUDED.health_status, location = EXCLUDED.location,
             is_public = EXCLUDED.is_public, farm_id = EXCLUDED.farm_id, latitude = EXCLUDED.latitude,
             longitude = EXCLUDED.longitude, created_by = EXCLUDED.created_by, tree_code = EXCLUDED.tree_code, updated_at = NOW()
         RETURNING id`,
        [slug, schema_id || null, plant_type, plant_variety || '', plant_age || '', health_status || 'Tốt',
         location, JSON.stringify({}), is_public !== false, farm_id || null, lat, lng, req.user.id, stt]
      );
      inserted.push(resDb.rows[0].id);
    }

    await client.query('COMMIT');
    res.status(201).json({ success: true, count: inserted.length, ids: inserted });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Batch import error:', err);
    res.status(500).json({ error: 'Lỗi server khi import lô cây: ' + err.message });
  } finally {
    client.release();
  }
}

async function authorizeBatchRangeFarm(client, reqUser, farmId) {
  if (reqUser.role === 'admin') return { ok: true };
  if (!farmId) return { ok: false, status: 400, error: 'Vui lòng chọn trang trại để tạo cây trồng.' };
  const farmCheck = await client.query('SELECT id, user_id FROM farms WHERE id = $1', [farmId]);
  if (farmCheck.rows.length === 0) return { ok: false, status: 404, error: 'Trang trại không tồn tại.' };
  const f = farmCheck.rows[0];
  const isOwner = Number(f.user_id) === Number(reqUser.id);
  const isMember = reqUser.farm_id && Number(reqUser.farm_id) === Number(farmId);
  if (!isOwner && !isMember) return { ok: false, status: 403, error: 'Bạn không có quyền thêm cây vào trang trại này.' };
  return { ok: true };
}

async function batchCreatePlantsRange(req, res) {
  if (req.user && req.user.sub_role === 'auditor_readonly') {
    return res.status(403).json({
      error: 'Tài khoản kiểm toán viên chỉ có quyền xem dữ liệu.',
      code: 'AUDITOR_READONLY'
    });
  }
  const client = await pool.connect();
  try {
    const { plant_type, data, is_public, farm_id, schema_id } = req.body;
    const farmAuth = await authorizeBatchRangeFarm(client, req.user, farm_id);
    if (!farmAuth.ok) return res.status(farmAuth.status).json({ error: farmAuth.error });

    if (!plant_type || !plant_type.trim()) {
      return res.status(400).json({ error: 'Loại cây là bắt buộc.' });
    }

    const built = buildTreesToInsert(req.body);
    if (!built.ok) return res.status(built.status).json({ error: built.error });
    const treesToInsert = built.trees;
    if (treesToInsert.length === 0) return res.status(400).json({ error: 'Danh sách mã cây cần tạo trống.' });
    if (treesToInsert.length > 500) return res.status(400).json({ error: 'Mỗi lần tạo hàng loạt tối đa 500 cây.' });

    await client.query('BEGIN');
    const insertedIds = [];
    const resolvedPlots = new Set();

    for (const tree of treesToInsert) {
      const slug = `${farm_id || 0}_${tree.code}`;
      const { plotCode, rowNum } = resolvePlotAndRow(tree);
      await ensureFarmPlot(client, farm_id, plotCode, resolvedPlots);

      const itemData = {
        ...(data || {}),
        ...(tree.initial_yield ? { initial_yield: tree.initial_yield } : {}),
        ...(tree.past_diseases && tree.past_diseases.length ? { past_diseases: tree.past_diseases } : {})
      };

      const resDb = await client.query(
        `INSERT INTO plants (public_slug, schema_id, plant_type, plant_variety, planting_date, plant_age, health_status, location, plot_code, row_number, data, is_public, farm_id, latitude, longitude, created_by, tree_code)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
         ON CONFLICT (public_slug) DO UPDATE
         SET schema_id = EXCLUDED.schema_id, plant_type = EXCLUDED.plant_type, plant_variety = EXCLUDED.plant_variety,
             planting_date = EXCLUDED.planting_date, plant_age = EXCLUDED.plant_age, health_status = EXCLUDED.health_status,
             location = EXCLUDED.location, plot_code = EXCLUDED.plot_code, row_number = EXCLUDED.row_number,
             data = EXCLUDED.data, is_public = EXCLUDED.is_public, farm_id = EXCLUDED.farm_id,
             latitude = EXCLUDED.latitude, longitude = EXCLUDED.longitude, created_by = EXCLUDED.created_by,
             tree_code = EXCLUDED.tree_code, updated_at = NOW()
         RETURNING id`,
        [slug, schema_id || null, tree.plant_type, tree.plant_variety, tree.planting_date || null, tree.plant_age, tree.health_status,
         tree.location, plotCode, rowNum, JSON.stringify(itemData), is_public !== false, farm_id || null, tree.latitude, tree.longitude, req.user.id, tree.code]
      );

      const newId = resDb.rows[0].id;
      insertedIds.push(newId);
      const pubUrl = generatePublicPlantUrl(farm_id || null, newId, null);
      await client.query('UPDATE plants SET public_url = $1 WHERE id = $2', [pubUrl, newId]);
    }

    await client.query('COMMIT');
    const broadcast = req.app.get('broadcast');
    if (broadcast) broadcast('plants_updated');

    res.status(201).json({
      success: true,
      count: insertedIds.length,
      inserted_ids: insertedIds,
      items: treesToInsert.map((t, idx) => ({ id: insertedIds[idx], code: t.code })),
      first_code: treesToInsert[0].code,
      last_code: treesToInsert[treesToInsert.length - 1].code,
      message: `Đã tạo thành công ${insertedIds.length} cây từ ${treesToInsert[0].code} đến ${treesToInsert[treesToInsert.length - 1].code}!`
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Batch range creation error:', err);
    res.status(500).json({ error: 'Lỗi server khi tạo dải cây hàng loạt: ' + err.message });
  } finally {
    client.release();
  }
}

module.exports = {
  batchImportPlants,
  batchCreatePlantsRange
};
