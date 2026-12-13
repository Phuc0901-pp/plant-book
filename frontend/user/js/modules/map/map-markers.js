(function (root) {
  var COLOR_MAP = { 'Tốt': '#22c55e', 'Bình thường': '#0d9488', 'Cần chú ý': '#eab308', 'Bệnh': '#ef4444' };
  var GPU_SRC_ID = 'user-plants-gpu-src';
  var GPU_CLUSTER_ID = 'user-plants-gpu-clusters';
  var GPU_COUNT_ID = 'user-plants-gpu-cluster-count';
  var GPU_UNCLUSTERED_ID = 'user-plants-gpu-unclustered';

  function normalizePlantCoords(plant) {
    if (!plant || plant.latitude === undefined || plant.longitude === undefined || plant.latitude === null || plant.longitude === null) return null;
    var lat = parseFloat(plant.latitude);
    var lng = parseFloat(plant.longitude);
    if (isNaN(lat) || isNaN(lng)) return null;
    if (lat > 50 && lng < 50) { var t1 = lat; lat = lng; lng = t1; }
    if ((lat < -90 || lat > 90) && (lng >= -90 && lng <= 90)) { var t2 = lat; lat = lng; lng = t2; }
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
    return { lat: lat, lng: lng };
  }

  function buildPlantsGeoJson(validPlants) {
    return {
      type: 'FeatureCollection',
      features: validPlants.map(function (item) {
        var plant = item.plant;
        return {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [item.lng, item.lat] },
          properties: {
            id: plant.id, tree_code: plant.tree_code || plant.id, health_status: plant.health_status || 'Tốt',
            plant_type: plant.plant_type || '', plant_variety: plant.plant_variety || '',
            planting_date: plant.planting_date || '', plant_age: plant.plant_age || '',
            location: plant.location || '', last_care_date: plant.last_care_date || '',
            last_care_type: plant.last_care_type || '',
            initial_yield: (plant.data && plant.data.initial_yield) || plant.initial_yield || '',
            data: JSON.stringify(plant.data || {})
          }
        };
      })
    };
  }

  function initGpuClusterLayers(targetMap, geojsonData, popupBuilder) {
    if (targetMap.getSource(GPU_SRC_ID)) {
      targetMap.getSource(GPU_SRC_ID).setData(geojsonData);
      return;
    }
    targetMap.addSource(GPU_SRC_ID, { type: 'geojson', data: geojsonData, cluster: true, clusterMaxZoom: 16, clusterRadius: 45 });
    targetMap.addLayer({
      id: GPU_CLUSTER_ID, type: 'circle', source: GPU_SRC_ID, filter: ['has', 'point_count'],
      paint: {
        'circle-color': ['step', ['get', 'point_count'], '#10b981', 25, '#0284c7', 100, '#f59e0b', 500, '#ef4444'],
        'circle-radius': ['step', ['get', 'point_count'], 18, 25, 22, 100, 27, 500, 33],
        'circle-stroke-width': 2.5, 'circle-stroke-color': '#ffffff'
      }
    });
    targetMap.addLayer({
      id: GPU_COUNT_ID, type: 'symbol', source: GPU_SRC_ID, filter: ['has', 'point_count'],
      layout: { 'text-field': '{point_count_abbreviated}', 'text-font': ['DIN Offc Pro Medium', 'Arial Unicode MS Bold'], 'text-size': 12 },
      paint: { 'text-color': '#ffffff' }
    });
    targetMap.addLayer({
      id: GPU_UNCLUSTERED_ID, type: 'circle', source: GPU_SRC_ID, filter: ['!', ['has', 'point_count']],
      paint: {
        'circle-color': ['match', ['get', 'health_status'], 'Tốt', '#22c55e', 'Bình thường', '#0d9488', 'Cần chú ý', '#eab308', 'Bệnh', '#ef4444', '#10b981'],
        'circle-radius': 8.5, 'circle-stroke-width': 2, 'circle-stroke-color': '#ffffff'
      }
    });
    targetMap.on('click', GPU_CLUSTER_ID, function (e) {
      var features = targetMap.queryRenderedFeatures(e.point, { layers: [GPU_CLUSTER_ID] });
      if (!features.length) return;
      targetMap.getSource(GPU_SRC_ID).getClusterExpansionZoom(features[0].properties.cluster_id, function (err, zoom) {
        if (!err) targetMap.easeTo({ center: features[0].geometry.coordinates, zoom: zoom + 0.5, duration: 500 });
      });
    });
    targetMap.on('click', GPU_UNCLUSTERED_ID, function (e) {
      if (!e.features || !e.features.length) return;
      var f = e.features[0], coords = f.geometry.coordinates.slice(), p = f.properties, parsedData = {};
      try { parsedData = typeof p.data === 'string' ? JSON.parse(p.data) : (p.data || {}); } catch (_) {}
      var popup = new root.mapboxgl.Popup({ offset: 15, maxWidth: '310px' })
        .setLngLat(coords).setHTML(popupBuilder(Object.assign({}, p, { data: parsedData }), coords[1], coords[0])).addTo(targetMap);
      if (root.PBUserMapPopup) root.PBUserMapPopup.enhancePopupDom(popup, null, null);
    });
    [GPU_CLUSTER_ID, GPU_UNCLUSTERED_ID].forEach(function (lid) {
      targetMap.on('mouseenter', lid, function () { targetMap.getCanvas().style.cursor = 'pointer'; });
      targetMap.on('mouseleave', lid, function () { targetMap.getCanvas().style.cursor = ''; });
    });
  }

  function renderDomMarkers(targetMap, validPlants, popupBuilder, utils) {
    var created = [];
    validPlants.forEach(function (item) {
      var plant = item.plant, lat = item.lat, lng = item.lng;
      var wrapper = Object.assign(document.createElement('div'), { className: 'plant-marker-wrap' });
      wrapper.style.cursor = 'pointer';
      wrapper.setAttribute('data-ux-tooltip', 'Cây #' + (plant.tree_code || plant.id) + (plant.health_status ? ' (' + plant.health_status + ')' : ''));
      var el = Object.assign(document.createElement('div'), { className: 'plant-id-marker' });
      Object.assign(el.style, {
        width: '28px', height: '28px', borderRadius: '50%', border: '2px solid white',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: '9.5px', fontWeight: '800', color: '#fff', background: COLOR_MAP[plant.health_status] || '#10b981',
        boxShadow: '0 2px 8px rgba(0,0,0,0.35)', transition: 'transform 0.15s ease'
      });
      el.innerHTML = '<span>' + utils.esc(utils.getShortTreeCode(plant.tree_code, plant.id)) + '</span>';
      wrapper.appendChild(el);
      var popup = new root.mapboxgl.Popup({ offset: 25, maxWidth: '310px' }).setHTML(popupBuilder(plant, lat, lng));
      popup.on('open', function () {
        if (root.PBUserMapPopup) root.PBUserMapPopup.enhancePopupDom(popup, targetMap, [lng, lat]);
      });
      var marker = new root.mapboxgl.Marker({ element: wrapper, anchor: 'center' }).setLngLat([lng, lat]).setPopup(popup).addTo(targetMap);
      wrapper.addEventListener('click', function (e) {
        if (e && e.stopPropagation) e.stopPropagation();
        marker.togglePopup();
        if (targetMap && typeof targetMap.easeTo === 'function') {
          targetMap.easeTo({ center: [lng, lat], offset: [0, -110], duration: 350 });
        }
      });
      created.push({ marker: marker, plant: plant });
    });
    return created;
  }

  function updateUserMapMarkers(targetMap, existingMarkers, plants, flyToBounds, deps) {
    if (!targetMap) return [];
    var d = deps || {}, utils = root.PBUserMapUtils || {}, popupMod = root.PBUserMapPopup || {};
    var popupBuilder = d.buildPlantPopupHtml || function (pl, lt, lg) { return popupMod.buildPlantPopupHtml(pl, lt, lg, d); };
    var targetPlants = Array.isArray(plants) ? plants : (root._allPlantsCache || []);
    if (Array.isArray(existingMarkers)) {
      existingMarkers.forEach(function (m) { try { if (m && m.marker) m.marker.remove(); } catch (_) {} });
    }
    var bounds = new root.mapboxgl.LngLatBounds(), hasBounds = false, validPlants = [];
    targetPlants.forEach(function (plant) {
      var pos = normalizePlantCoords(plant);
      if (!pos) return;
      validPlants.push({ plant: plant, lat: pos.lat, lng: pos.lng });
      bounds.extend([pos.lng, pos.lat]);
      hasBounds = true;
    });
    var nextMarkers = [];
    if (validPlants.length >= 250) {
      initGpuClusterLayers(targetMap, buildPlantsGeoJson(validPlants), popupBuilder);
    } else {
      if (targetMap.getSource(GPU_SRC_ID)) targetMap.getSource(GPU_SRC_ID).setData({ type: 'FeatureCollection', features: [] });
      nextMarkers = renderDomMarkers(targetMap, validPlants, popupBuilder, utils);
    }
    if (flyToBounds && hasBounds) targetMap.fitBounds(bounds, { padding: 50, maxZoom: 19.5, duration: 800 });
    if (root.LucianTooltip076 && typeof root.LucianTooltip076.init === 'function' && targetMap.getContainer) {
      root.LucianTooltip076.init(targetMap.getContainer());
    }
    if (root.lucide && typeof root.lucide.createIcons === 'function') {
      try { root.lucide.createIcons(); } catch (_) {}
    }
    return nextMarkers;
  }

  root.PBUserMapMarkers = { updateUserMapMarkers: updateUserMapMarkers };
})(typeof window !== 'undefined' ? window : globalThis);
