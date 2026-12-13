(function (root) {
  async function initReportMap(plantData, hasCoords, hasBoundary, addContourLinesFn) {
    var DEFAULT_MAPBOX_TOKEN = typeof atob === 'function' ? atob('cGsuZXlKMUlqb2ljR2gxWTIxbGIyMWxieUlzSW1FaU9pSmpiWEYwT1RSNk9HTXdNbkk1TW5OelptZHVNekoxY210cUluMC5JWC1vWndJc1BVRXcxRzEwZVJfSnNR') : '';
    var mapboxToken = DEFAULT_MAPBOX_TOKEN;
    try {
      var tokenRes = await fetch('/api/config/mapbox-token');
      if (tokenRes.ok) {
        var tokenData = await tokenRes.json();
        if (tokenData && tokenData.token) mapboxToken = tokenData.token;
      }
    } catch (e) {
      console.warn('Không thể lấy Mapbox Token từ server, dùng token dự phòng:', e.message);
    }

    mapboxgl.accessToken = mapboxToken;
    var centerLng = parseFloat((plantData && plantData.longitude) || 105.0);
    var centerLat = parseFloat((plantData && plantData.latitude) || 16.0);

    var map = new mapboxgl.Map({
      container: 'report-map',
      style: 'mapbox://styles/mapbox/satellite-streets-v12',
      center: [centerLng, centerLat],
      zoom: 15,
      maxZoom: 22,
      interactive: true,
      attributionControl: false
    });

    map.on('error', function (e) {
      if (e && e.error) {
        var msg = String(e.error.message || e.error).toLowerCase();
        if (msg.includes('image') || msg.includes('send') || msg.includes('ajax') || msg.includes('sprite') || msg.includes('svg')) {
          return;
        }
      }
    });

    map.on('load', function () {
      if (typeof addContourLinesFn === 'function') addContourLinesFn(map);
      var bounds = new mapboxgl.LngLatBounds();
      var hasBounds = false;

      if (hasBoundary && plantData.farm_boundary.coordinates[0]) {
        map.addSource('farm-boundary', {
          type: 'geojson',
          data: { type: 'Feature', geometry: plantData.farm_boundary }
        });
        map.addLayer({
          id: 'farm-boundary-fill',
          type: 'fill',
          source: 'farm-boundary',
          paint: { 'fill-color': '#22c55e', 'fill-opacity': 0.15 }
        });
        map.addLayer({
          id: 'farm-boundary-line',
          type: 'line',
          source: 'farm-boundary',
          paint: { 'line-color': '#22c55e', 'line-width': 2 }
        });
        plantData.farm_boundary.coordinates[0].forEach(function (coord) {
          bounds.extend(coord);
        });
        hasBounds = true;
      }

      if (hasCoords) {
        var lat = parseFloat(plantData.latitude);
        var lng = parseFloat(plantData.longitude);
        var el = document.createElement('div');
        el.style.width = '26px';
        el.style.height = '26px';
        el.style.backgroundColor = '#16a34a';
        el.style.border = '2px solid white';
        el.style.borderRadius = '50%';
        el.style.display = 'flex';
        el.style.alignItems = 'center';
        el.style.justifyContent = 'center';
        el.style.boxShadow = '0 2px 6px rgba(0,0,0,0.3)';
        el.innerHTML = '<i data-lucide="sprout" style="width:14px; height:14px; color:#ffffff;"></i>';
        if (window.lucide) {
          window.lucide.createIcons({ root: el });
        }
        new mapboxgl.Marker({ element: el }).setLngLat([lng, lat]).addTo(map);
        bounds.extend([lng, lat]);
        hasBounds = true;
      }

      if (hasBounds) {
        map.fitBounds(bounds, { padding: 45, animate: false });
      }
    });
  }

  root.PBReportMap = {
    initReportMap: initReportMap
  };
})(typeof window !== 'undefined' ? window : globalThis);
