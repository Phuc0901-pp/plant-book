(function (root) {
  function extractCoordsFromLocation(finalLoc) {
    if (!finalLoc) return null;
    var m = String(finalLoc).match(/(-?\d+\.\d+)\s*[,;\s]\s*(-?\d+\.\d+)/);
    if (!m) return null;
    var lat = parseFloat(m[1]), lng = parseFloat(m[2]);
    if ((lat < -90 || lat > 90) && (lng >= -90 && lng <= 90)) {
      var tmp = lat; lat = lng; lng = tmp;
    }
    return { lat: lat, lng: lng };
  }

  function buildRangePayload(plantType, schemaId, extraData) {
    var prefix = (document.getElementById('f-range-prefix') && document.getElementById('f-range-prefix').value || '').trim();
    var start = parseInt(document.getElementById('f-range-start') && document.getElementById('f-range-start').value, 10);
    var end = parseInt(document.getElementById('f-range-end') && document.getElementById('f-range-end').value, 10);
    var padZeros = !!(document.getElementById('f-range-pad-zeros') && document.getElementById('f-range-pad-zeros').checked);
    if (isNaN(start) || isNaN(end)) return { error: 'Vui lòng nhập số thứ tự bắt đầu (XX) và kết thúc (XY)!' };
    if (start > end) return { error: 'Số bắt đầu phải nhỏ hơn hoặc bằng số kết thúc!' };
    if (end - start + 1 > 500) return { error: 'Mỗi lần chỉ tạo tối đa 500 cây hàng loạt.' };
    var val = function (id) { var el = document.getElementById(id); return el ? el.value : ''; };
    return {
      payload: {
        start_num: start, end_num: end, prefix: prefix, pad_zeros: padZeros, plant_type: plantType,
        plant_variety: val('f-plant-variety').trim(), plant_age: val('f-plant-age').trim(),
        health_status: val('f-health-status') || 'Tốt', location: val('f-location').trim(),
        schema_id: schemaId || null, is_public: val('f-is-public') === 'true',
        farm_id: val('f-farm-id') || null, latitude: val('f-latitude'), longitude: val('f-longitude'), data: extraData
      }
    };
  }

  function buildSinglePayload(plantType, schemaId, extraData) {
    var latEl = document.getElementById('f-latitude');
    var lngEl = document.getElementById('f-longitude');
    var locEl = document.getElementById('f-location');
    var finalLat = (latEl && latEl.value || '').trim();
    var finalLng = (lngEl && lngEl.value || '').trim();
    var finalLoc = (locEl && locEl.value || '').trim();
    if ((!finalLat || !finalLng) && finalLoc) {
      var parsed = extractCoordsFromLocation(finalLoc);
      if (parsed) {
        if (!finalLat) finalLat = parsed.lat;
        if (!finalLng) finalLng = parsed.lng;
        if (latEl && !latEl.value) latEl.value = parsed.lat;
        if (lngEl && !lngEl.value) lngEl.value = parsed.lng;
      }
    }
    if (finalLat && finalLng && !isNaN(parseFloat(finalLat)) && !isNaN(parseFloat(finalLng))) {
      if (!finalLoc || finalLoc.indexOf('GPS:') === 0 || /^-?\d+\.\d+\s*,\s*-?\d+\.\d+$/.test(finalLoc)) {
        finalLoc = 'GPS: ' + parseFloat(finalLat).toFixed(6) + ', ' + parseFloat(finalLng).toFixed(6);
        if (locEl) locEl.value = finalLoc;
      }
    }
    var val = function (id) { var el = document.getElementById(id); return el ? el.value : ''; };
    return {
      tree_code: val('f-tree-code').trim(),
      plant_type: plantType,
      plant_variety: val('f-plant-variety').trim(),
      plant_age: val('f-plant-age').trim(),
      health_status: val('f-health-status') || 'Tốt',
      location: finalLoc,
      schema_id: schemaId || null,
      is_public: val('f-is-public') === 'true',
      farm_id: val('f-farm-id') ? parseInt(val('f-farm-id'), 10) : null,
      latitude: finalLat,
      longitude: finalLng,
      data: extraData
    };
  }

  function syncSavedPlantCaches(plant) {
    if (!plant) return;
    if (Array.isArray(root.currentPlants)) {
      var idx = root.currentPlants.findIndex(function (p) { return p.id == plant.id; });
      if (idx !== -1) root.currentPlants[idx] = Object.assign({}, root.currentPlants[idx], plant);
      else root.currentPlants.push(plant);
    }
    if (Array.isArray(root.currentFarms)) {
      root.currentFarms.forEach(function (f) {
        if (f && Array.isArray(f.plants)) {
          var pIdx = f.plants.findIndex(function (p) { return p.id == plant.id; });
          if (pIdx !== -1) f.plants[pIdx] = Object.assign({}, f.plants[pIdx], plant);
          else if (f.id == plant.farm_id) f.plants.push(plant);
        }
      });
    }
    if (typeof root.onPlantSavedHook === 'function') {
      try { root.onPlantSavedHook(plant); } catch (_) {}
    } else if (typeof root.drawFarmsAndPlantsLayers === 'function') {
      root.drawFarmsAndPlantsLayers(root.currentFarms || [], root.currentPlants || []);
    }
  }

  root.PBAdminPlantsSaveFlow = {
    buildRangePayload: buildRangePayload,
    buildSinglePayload: buildSinglePayload,
    syncSavedPlantCaches: syncSavedPlantCaches
  };
})(typeof window !== 'undefined' ? window : globalThis);
