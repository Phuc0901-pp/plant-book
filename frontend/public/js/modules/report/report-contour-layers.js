(function (root) {
  var BASE_CONTOUR_COLOR_RAMP = [
    'interpolate', ['linear'], ['get', 'ele'],
    0, '#1d4ed8', 100, '#0284c7', 300, '#06b6d4', 450, '#10b981',
    490, '#22c55e', 500, '#84cc16', 504, '#eab308', 508, '#f97316',
    512, '#ef4444', 800, '#dc2626', 1500, '#991b1b'
  ];

  function ensureBaseContourLayers(map, defaultVisible) {
    if (!map.getSource('mapbox-dem')) {
      map.addSource('mapbox-dem', {
        type: 'raster-dem',
        url: 'mapbox://mapbox.mapbox-terrain-dem-v1',
        tileSize: 512,
        maxzoom: 14
      });
      map.setTerrain({ source: 'mapbox-dem', exaggeration: 1.5 });
    }
    if (!map.getSource('mapbox-terrain-contours')) {
      map.addSource('mapbox-terrain-contours', {
        type: 'vector',
        url: 'mapbox://mapbox.mapbox-terrain-v2'
      });
    }
    var vis = defaultVisible ? 'visible' : 'none';
    if (!map.getLayer('contour-lines')) {
      map.addLayer({
        id: 'contour-lines',
        type: 'line',
        source: 'mapbox-terrain-contours',
        'source-layer': 'contour',
        layout: { 'line-join': 'round', 'line-cap': 'round', 'visibility': vis },
        paint: {
          'line-color': BASE_CONTOUR_COLOR_RAMP,
          'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 11, 0.6, 14, 1.4, 17, 2.8],
          'line-opacity': 0.9
        }
      });
    }
    if (!map.getLayer('contour-labels')) {
      map.addLayer({
        id: 'contour-labels',
        type: 'symbol',
        source: 'mapbox-terrain-contours',
        'source-layer': 'contour',
        layout: {
          'symbol-placement': 'line',
          'text-field': ['concat', ['get', 'ele'], ' m'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 12, 9, 16, 12],
          'text-allow-overlap': false,
          'text-ignore-placement': false,
          'text-max-angle': 35,
          'visibility': vis
        },
        paint: {
          'text-color': BASE_CONTOUR_COLOR_RAMP,
          'text-halo-color': 'rgba(0, 0, 0, 0.9)',
          'text-halo-width': 2
        }
      });
    }
  }

  function applyDenseContourGeoData(map, geoData, dynamicRamp, defaultVisible) {
    if (map.getSource('dense-1m-contours')) {
      map.getSource('dense-1m-contours').setData(geoData);
      if (map.getLayer('dense-1m-contour-lines')) {
        map.setPaintProperty('dense-1m-contour-lines', 'line-color', dynamicRamp);
      }
      if (map.getLayer('dense-1m-contour-labels')) {
        map.setPaintProperty('dense-1m-contour-labels', 'text-color', dynamicRamp);
      }
      return;
    }

    map.addSource('dense-1m-contours', { type: 'geojson', data: geoData });
    var vis = defaultVisible ? 'visible' : 'none';
    map.addLayer({
      id: 'dense-1m-contour-lines',
      type: 'line',
      source: 'dense-1m-contours',
      layout: { 'line-join': 'round', 'line-cap': 'round', 'visibility': vis },
      paint: {
        'line-color': dynamicRamp,
        'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 12, 1.5, 15, 2.5, 18, 4.0],
        'line-opacity': 0.95
      }
    });
    map.addLayer({
      id: 'dense-1m-contour-labels',
      type: 'symbol',
      source: 'dense-1m-contours',
      layout: {
        'symbol-placement': 'line',
        'text-field': ['concat', ['get', 'ele'], ' m'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 12, 10, 16, 13],
        'text-allow-overlap': true,
        'text-ignore-placement': false,
        'text-max-angle': 45,
        'visibility': vis
      },
      paint: {
        'text-color': dynamicRamp,
        'text-halo-color': 'rgba(0, 0, 0, 0.95)',
        'text-halo-width': 2.5
      }
    });
  }

  root.PBReportContourLayers = {
    ensureBaseContourLayers: ensureBaseContourLayers,
    applyDenseContourGeoData: applyDenseContourGeoData
  };
})(typeof window !== 'undefined' ? window : globalThis);
