(function (root) {
  var DEFAULT_MAPBOX_TOKEN = typeof atob === 'function'
    ? atob('cGsuZXlKMUlqb2ljR2gxWTIxbGIyMWxieUlzSW1FaU9pSmpiWEYwT1RSNk9HTXdNbkk1TW5OelptZHVNekoxY210cUluMC5JWC1vWndJc1BVRXcxRzEwZVJfSnNR')
    : '';

  function switchUserSatelliteSource(source, mapInstance) {
    var btnGoogle = document.getElementById('btn-user-sat-google');
    var btnMapbox = document.getElementById('btn-user-sat-mapbox');
    if (btnGoogle) btnGoogle.classList.toggle('active', source === 'google');
    if (btnMapbox) btnMapbox.classList.toggle('active', source === 'mapbox');
    if (root.PBUserMapUtils && typeof root.PBUserMapUtils.enhanceMapTooltips === 'function') {
      root.PBUserMapUtils.enhanceMapTooltips(document);
    }
    var activeMap = mapInstance || root.userMap;
    if (!activeMap) return;
    try {
      var googleLayer = activeMap.getLayer('google-satellite-layer');
      if (source === 'google') {
        if (googleLayer) activeMap.setLayoutProperty('google-satellite-layer', 'visibility', 'visible');
        if (typeof root.toast === 'function') root.toast('Đã chuyển sang Ảnh Vệ Tinh Google Satellite', 'info');
      } else if (source === 'mapbox') {
        if (googleLayer) activeMap.setLayoutProperty('google-satellite-layer', 'visibility', 'none');
        if (typeof root.toast === 'function') root.toast('Đã chuyển sang Ảnh Vệ Tinh Mapbox', 'info');
      }
    } catch (err) {
      console.warn('Error toggling user satellite source:', err);
    }
  }

  async function ensureUserMapboxToken(apiBase) {
    try {
      var res = await fetch(apiBase + '/config/mapbox-token');
      if (res.ok) {
        var data = await res.json();
        if (data && data.token) {
          root.mapboxgl.accessToken = data.token;
          return true;
        }
      }
    } catch (err) {
      console.warn('[Mapbox] Không thể lấy token từ backend (đang khởi động/offline), kích hoạt token dự phòng:', err.message);
    }
    root.mapboxgl.accessToken = DEFAULT_MAPBOX_TOKEN;
    return true;
  }

  function renderFarmsOnMap(map, farms, sanitizeFn) {
    var utils = root.PBUserMapUtils || {};
    var bounds = new root.mapboxgl.LngLatBounds();
    var hasBounds = false;
    (farms || []).forEach(function (farm) {
      var validCoords = utils.sanitizeCoords(farm.polygon_coordinates, sanitizeFn);
      if (!validCoords || validCoords.length === 0) return;
      var srcId = 'user-farm-src-' + farm.id;
      var layerId = 'user-farm-layer-' + farm.id;
      var outlineId = 'user-farm-outline-' + farm.id;
      var poly = validCoords.slice();
      if (poly.length > 0 && (poly[0][0] !== poly[poly.length - 1][0] || poly[0][1] !== poly[poly.length - 1][1])) {
        poly.push(poly[0]);
      }
      var geoFeature = { type: 'Feature', geometry: { type: 'Polygon', coordinates: [poly] } };
      if (map.getSource(srcId)) map.getSource(srcId).setData(geoFeature);
      else map.addSource(srcId, { type: 'geojson', data: geoFeature });
      if (!map.getLayer(layerId)) map.addLayer({ id: layerId, type: 'fill', source: srcId, layout: {}, paint: { 'fill-color': '#10b981', 'fill-opacity': 0.25 } });
      if (!map.getLayer(outlineId)) map.addLayer({ id: outlineId, type: 'line', source: srcId, layout: {}, paint: { 'line-color': '#10b981', 'line-width': 2 } });
      var ptLng = validCoords[0][0];
      var ptLat = validCoords[0][1];
      if (ptLng && ptLat) {
        var farmMarkerWrap = document.createElement('div');
        farmMarkerWrap.className = 'farm-gps-point-marker';
        farmMarkerWrap.setAttribute('data-ux-tooltip', farm.name + ' (' + (farm.plant_count || farm.total_plants || 0) + ' cây)');
        farmMarkerWrap.innerHTML = '<div style="width:14px; height:14px; border-radius:50%; background:#10b981; border:2.5px solid #ffffff; box-shadow:0 0 0 3px rgba(16,185,129,0.4), 0 2px 6px rgba(0,0,0,0.4); cursor:pointer; transition:transform 0.2s ease;"></div>';
        new root.mapboxgl.Marker(farmMarkerWrap).setLngLat([ptLng, ptLat]).addTo(map);
        validCoords.forEach(function (pt) { bounds.extend(pt); });
        hasBounds = true;
      }
    });
    return { bounds: bounds, hasBounds: hasBounds };
  }

  function initUserMap(farms, plants, opts) {
    var container = document.getElementById('user-map');
    if (!container) return null;
    var options = opts || {};
    var utils = root.PBUserMapUtils || {};
    container.innerHTML = '';
    var mapDiv = document.createElement('div');
    Object.assign(mapDiv.style, { width: '100%', height: '100%' });
    container.appendChild(mapDiv);
    var map = new root.mapboxgl.Map({
      container: mapDiv,
      style: 'mapbox://styles/mapbox/satellite-streets-v12',
      center: [106.3, 12.5],
      zoom: 5,
      maxZoom: 22,
      preserveDrawingBuffer: true
    });
    map.on('error', function (e) {
      if (!e || !e.error) return;
      var msg = String(e.error.message || e.error).toLowerCase();
      if (msg.includes('image') || msg.includes('send') || msg.includes('ajax') || msg.includes('sprite') || msg.includes('svg')) return;
      console.warn('Mapbox non-fatal:', e.error.message || e);
    });
    if (!root.__pbUserMapResizeBound) {
      root.__pbUserMapResizeBound = true;
      root.addEventListener('resize', function () {
        var cur = typeof options.getActiveMap === 'function' ? options.getActiveMap() : root.userMap;
        if (cur) { try { cur.resize(); } catch (_) {} }
      });
    }
    map.on('zoom', function () { mapDiv.classList.toggle('low-zoom', map.getZoom() < 16.5); });
    if (map.getZoom() < 16.5) mapDiv.classList.add('low-zoom');
    map.addControl(new root.mapboxgl.NavigationControl());
    map.addControl(new root.mapboxgl.FullscreenControl(), 'top-right');
    if (utils.enhanceMapTooltips) utils.enhanceMapTooltips(document);
    map.on('load', function () {
      try {
        if (!map.getSource('google-satellite-src')) {
          map.addSource('google-satellite-src', {
            type: 'raster', tiles: ['https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}'],
            tileSize: 256, maxzoom: 20, attribution: '&copy; Google Satellite'
          });
        }
        var satSource = typeof options.getSatelliteSource === 'function' ? options.getSatelliteSource() : 'google';
        if (!map.getLayer('google-satellite-layer')) {
          map.addLayer({
            id: 'google-satellite-layer', type: 'raster', source: 'google-satellite-src',
            layout: { visibility: satSource === 'google' ? 'visible' : 'none' }, paint: { 'raster-opacity': 1 }
          });
        }
      } catch (layerErr) {
        console.warn('User satellite source init warning:', layerErr);
      }
      var res = renderFarmsOnMap(map, farms, options.sanitizeCoordinates);
      if (typeof options.onUpdateMarkers === 'function') options.onUpdateMarkers(plants, !res.hasBounds);
      if (res.hasBounds) map.fitBounds(res.bounds, { padding: 40, maxZoom: 19.5, duration: 1000 });
      if (utils.enhanceMapTooltips) utils.enhanceMapTooltips(container);
    });
    return map;
  }

  function viewInternalPlantProfile(plantId) {
    document.querySelectorAll('.mapboxgl-popup').forEach(function (p) { try { p.remove(); } catch (_) {} });
    if (typeof root.openPlantProfileModal === 'function') { root.openPlantProfileModal(plantId); return; }
    var targetPlant = (root._allPlantsCache || []).find(function (p) { return String(p.id) === String(plantId); });
    if (!targetPlant) { if (root.toast) root.toast('Không tìm thấy dữ liệu cây trồng!', 'warning'); return; }
    if (targetPlant.farm_id && root.openFarmDetailView) root.openFarmDetailView(targetPlant.farm_id, true);
    if (typeof root.showPage === 'function') root.showPage('myplants');
    var searchInput = document.getElementById('user-plant-search');
    if (searchInput) {
      searchInput.value = targetPlant.tree_code || targetPlant.id;
      if (typeof root.filterUserPlants === 'function') root.filterUserPlants();
    }
    setTimeout(function () {
      var row = document.getElementById('plant-row-' + plantId);
      if (row) {
        row.scrollIntoView({ behavior: 'smooth', block: 'center' });
        row.style.background = '#dcfce7';
        row.style.outline = '2px solid #10b981';
        setTimeout(function () { row.style.background = ''; row.style.outline = ''; }, 3000);
      } else {
        var tableCard = document.getElementById('user-plants-view') || document.getElementById('user-plants-table');
        if (tableCard) tableCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 250);
    if (root.toast) root.toast('📋 Hồ sơ cây #' + (targetPlant.tree_code || targetPlant.id) + ' (' + (targetPlant.plant_type || 'Cây trồng') + ')', 'info');
  }

  root.PBUserMapCore = {
    switchUserSatelliteSource: switchUserSatelliteSource, ensureUserMapboxToken: ensureUserMapboxToken,
    initUserMap: initUserMap, viewInternalPlantProfile: viewInternalPlantProfile
  };
})(typeof window !== 'undefined' ? window : globalThis);
