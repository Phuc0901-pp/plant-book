function buildTreesToInsert(body) {
  const {
    items, tree_codes, start_num, end_num, prefix, pad_zeros,
    plant_type, plant_variety, planting_date, plant_age, health_status,
    location, data, latitude, longitude
  } = body;

  if (Array.isArray(items) && items.length > 0) {
    const list = items.map((it, idx) => {
      const code = String(it.tree_code || it.code || `Tree-${idx + 1}`).trim();
      const pLat = it.latitude !== undefined && it.latitude !== '' && !isNaN(parseFloat(it.latitude))
        ? parseFloat(it.latitude)
        : (latitude !== undefined && latitude !== '' ? parseFloat(latitude) : null);
      const pLng = it.longitude !== undefined && it.longitude !== '' && !isNaN(parseFloat(it.longitude))
        ? parseFloat(it.longitude)
        : (longitude !== undefined && longitude !== '' ? parseFloat(longitude) : null);
      return {
        code,
        location: (it.location !== undefined ? it.location : location || '').trim(),
        plot_code: (it.plot_code !== undefined ? it.plot_code : '').trim(),
        row_number: it.row_number !== undefined && it.row_number !== null && !isNaN(parseInt(it.row_number, 10)) ? parseInt(it.row_number, 10) : null,
        latitude: pLat,
        longitude: pLng,
        planting_date: it.planting_date || planting_date || null,
        plant_age: (it.plant_age !== undefined ? it.plant_age : plant_age || '').trim(),
        health_status: it.health_status || health_status || 'Tốt',
        plant_type: (it.plant_type || plant_type).trim(),
        plant_variety: (it.plant_variety !== undefined ? it.plant_variety : plant_variety || '').trim(),
        initial_yield: it.initial_yield !== undefined ? it.initial_yield : (body.initial_yield || (data && data.initial_yield) || ''),
        past_diseases: it.past_diseases !== undefined ? it.past_diseases : (body.past_diseases || (data && data.past_diseases) || [])
      };
    }).filter(t => t.code);
    return { ok: true, trees: list };
  }

  const baseLat = latitude !== undefined && latitude !== '' ? parseFloat(latitude) : null;
  const baseLng = longitude !== undefined && longitude !== '' ? parseFloat(longitude) : null;
  const bYield = body.initial_yield || (data && data.initial_yield) || '';
  const bDiseases = body.past_diseases || (data && data.past_diseases) || [];
  const makeBaseTree = (code) => ({
    code,
    location: (location || '').trim(),
    latitude: baseLat,
    longitude: baseLng,
    planting_date: planting_date || null,
    plant_age: (plant_age || '').trim(),
    health_status: health_status || 'Tốt',
    plant_type: plant_type.trim(),
    plant_variety: (plant_variety || '').trim(),
    initial_yield: bYield,
    past_diseases: bDiseases
  });

  if (Array.isArray(tree_codes) && tree_codes.length > 0) {
    return {
      ok: true,
      trees: tree_codes.map(c => String(c).trim()).filter(Boolean).map(makeBaseTree)
    };
  }

  if (start_num !== undefined && end_num !== undefined) {
    const s = parseInt(start_num, 10);
    const e = parseInt(end_num, 10);
    if (isNaN(s) || isNaN(e) || s > e) {
      return { ok: false, status: 400, error: 'Dải số thứ tự không hợp lệ (số bắt đầu phải nhỏ hơn hoặc bằng số kết thúc).' };
    }
    if (e - s + 1 > 500) {
      return { ok: false, status: 400, error: 'Mỗi lần tạo hàng loạt tối đa 500 cây.' };
    }
    const pre = prefix || '';
    const padLen = pad_zeros ? Math.max(String(start_num).length, String(end_num).length) : 0;
    const list = [];
    for (let i = s; i <= e; i++) {
      const numStr = padLen > 1 ? String(i).padStart(padLen, '0') : String(i);
      list.push(makeBaseTree(`${pre}${numStr}`));
    }
    return { ok: true, trees: list };
  }

  return { ok: true, trees: [] };
}

function resolvePlotAndRow(tree) {
  let plotCode = tree.plot_code || null;
  let rowNum = tree.row_number !== undefined && tree.row_number !== null ? parseInt(tree.row_number, 10) : null;
  if (!plotCode && tree.location) {
    const parts = tree.location.split(',');
    if (parts[0]) {
      plotCode = parts[0].trim();
      if (!/^lô\s+/i.test(plotCode) && /^[a-zA-Z0-9\-_]+$/.test(plotCode)) {
        plotCode = 'Lô ' + plotCode;
      }
    }
    if (parts[1] && /hàng\s*(\d+)/i.test(parts[1])) {
      const match = parts[1].match(/hàng\s*(\d+)/i);
      if (match) rowNum = parseInt(match[1], 10);
    }
  }
  return { plotCode, rowNum };
}

async function ensureFarmPlot(client, farmId, plotCode, resolvedPlots) {
  if (!farmId || !plotCode) return;
  const plotKey = `${farmId}:${plotCode.toUpperCase()}`;
  if (resolvedPlots.has(plotKey)) return;
  resolvedPlots.add(plotKey);
  try {
    const existingPlot = await client.query(
      'SELECT id FROM farm_plots WHERE farm_id = $1 AND UPPER(plot_code) = UPPER($2) LIMIT 1',
      [farmId, plotCode]
    );
    if (existingPlot.rows.length === 0) {
      await client.query(
        'INSERT INTO farm_plots (farm_id, plot_code, plot_name) VALUES ($1, $2, $3)',
        [farmId, plotCode, `Lô ${plotCode}`]
      );
    }
  } catch (_) {}
}

module.exports = {
  buildTreesToInsert,
  resolvePlotAndRow,
  ensureFarmPlot
};
