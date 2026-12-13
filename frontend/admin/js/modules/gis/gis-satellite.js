(function (root) {
  function ensureDrawLayersOnTop(map) {
    if (!map || !map.getStyle) return;
    try {
      var style = map.getStyle();
      var layers = ((style && style.layers) || []).filter(function (l) {
        return l.id && l.id.indexOf('gl-draw-') === 0;
      });
      layers.forEach(function (l) {
        try { map.moveLayer(l.id); } catch (_) {}
      });
    } catch (_) {}
  }

  function addSatelliteLayers(map) {
    if (!map) return;
    try {
      if (!map.getSource('esri-satellite-src')) {
        map.addSource('esri-satellite-src', {
          type: 'raster',
          tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
          tileSize: 256,
          maxzoom: 18,
          attribution: '&copy; Esri World Imagery'
        });
      }
      if (!map.getSource('google-satellite-src')) {
        map.addSource('google-satellite-src', {
          type: 'raster',
          tiles: ['https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}'],
          tileSize: 256,
          maxzoom: 20,
          attribution: '&copy; Google Satellite'
        });
      }
      var style = map.getStyle ? map.getStyle() : null;
      var firstDrawLayer = ((style && style.layers) || []).find(function (l) {
        return l.id && l.id.indexOf('gl-draw-') === 0;
      });
      var beforeDrawId = firstDrawLayer ? firstDrawLayer.id : undefined;

      if (!map.getLayer('esri-satellite-layer')) {
        map.addLayer({
          id: 'esri-satellite-layer',
          type: 'raster',
          source: 'esri-satellite-src',
          layout: { visibility: 'none' },
          paint: { 'raster-opacity': 1 }
        }, beforeDrawId);
      }
      if (!map.getLayer('google-satellite-layer')) {
        map.addLayer({
          id: 'google-satellite-layer',
          type: 'raster',
          source: 'google-satellite-src',
          layout: { visibility: 'visible' },
          paint: { 'raster-opacity': 1 }
        }, beforeDrawId);
      }
    } catch (layerErr) {
      if (typeof console !== 'undefined') console.warn('Satellite source init warning:', layerErr);
    }
  }

  function switchSatelliteSource(map, source, toastFn) {
    if (!map) return;
    var btnEsri = typeof document !== 'undefined' ? document.getElementById('btn-sat-esri') : null;
    var btnGoogle = typeof document !== 'undefined' ? document.getElementById('btn-sat-google') : null;
    var btnMapbox = typeof document !== 'undefined' ? document.getElementById('btn-sat-mapbox') : null;

    if (btnEsri) btnEsri.classList.toggle('active', source === 'esri');
    if (btnGoogle) btnGoogle.classList.toggle('active', source === 'google');
    if (btnMapbox) btnMapbox.classList.toggle('active', source === 'mapbox');

    try {
      var esriLayer = map.getLayer('esri-satellite-layer');
      var googleLayer = map.getLayer('google-satellite-layer');

      if (source === 'esri') {
        if (esriLayer) map.setLayoutProperty('esri-satellite-layer', 'visibility', 'visible');
        if (googleLayer) map.setLayoutProperty('google-satellite-layer', 'visibility', 'none');
        if (typeof toastFn === 'function') toastFn('Đã chuyển sang Ảnh Vệ Tinh ESRI Clarity (Siêu nét, tối ưu vùng trồng)', 'info');
      } else if (source === 'google') {
        if (esriLayer) map.setLayoutProperty('esri-satellite-layer', 'visibility', 'none');
        if (googleLayer) map.setLayoutProperty('google-satellite-layer', 'visibility', 'visible');
        if (typeof toastFn === 'function') toastFn('Đã chuyển sang Ảnh Vệ Tinh Google Satellite', 'info');
      } else if (source === 'mapbox') {
        if (esriLayer) map.setLayoutProperty('esri-satellite-layer', 'visibility', 'none');
        if (googleLayer) map.setLayoutProperty('google-satellite-layer', 'visibility', 'none');
        if (typeof toastFn === 'function') toastFn('Đã chuyển sang Ảnh Vệ Tinh Mapbox', 'info');
      }
      ensureDrawLayersOnTop(map);
    } catch (err) {
      if (typeof console !== 'undefined') console.warn('Error toggling satellite source:', err);
    }
  }

  root.PBAdminGisSatellite = {
    ensureDrawLayersOnTop: ensureDrawLayersOnTop,
    addSatelliteLayers: addSatelliteLayers,
    switchSatelliteSource: switchSatelliteSource
  };
})(typeof window !== 'undefined' ? window : globalThis);
