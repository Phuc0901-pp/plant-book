(function (root) {
  function applyContourDataToMap(map, geoData, dynamicRamp, visVal) {
    if (map.getSource('dense-1m-contours')) {
      map.getSource('dense-1m-contours').setData(geoData);
      if (map.getLayer('dense-1m-contour-lines')) {
        map.setPaintProperty('dense-1m-contour-lines', 'line-color', dynamicRamp);
        map.setLayoutProperty('dense-1m-contour-lines', 'visibility', visVal);
      }
      if (map.getLayer('dense-1m-contour-labels')) {
        map.setPaintProperty('dense-1m-contour-labels', 'text-color', dynamicRamp);
        map.setLayoutProperty('dense-1m-contour-labels', 'visibility', visVal);
      }
      if (map.getLayer('dense-1m-contour-labels-major')) {
        map.setLayoutProperty('dense-1m-contour-labels-major', 'visibility', visVal);
      }
    } else {
      map.addSource('dense-1m-contours', { type: 'geojson', data: geoData });
      var isMajor = ['==', ['%', ['round', ['to-number', ['get', 'ele']]], 5], 0];
      var styleLayers = (map.getStyle && map.getStyle() && map.getStyle().layers) || [];
      var beforeDrawLayer = styleLayers.find(function (l) { return l.id.startsWith('gl-draw-'); });
      var beforeDrawId = beforeDrawLayer ? beforeDrawLayer.id : null;
      var addLayerBelowDraw = function (layerDef) {
        if (beforeDrawId) map.addLayer(layerDef, beforeDrawId);
        else map.addLayer(layerDef);
      };
      addLayerBelowDraw({
        id: 'dense-1m-contour-lines',
        type: 'line',
        source: 'dense-1m-contours',
        layout: { 'line-join': 'round', 'line-cap': 'round', visibility: visVal },
        paint: {
          'line-color': dynamicRamp,
          'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 12, ['case', isMajor, 2.0, 1.0], 15, ['case', isMajor, 2.6, 1.2], 18, ['case', isMajor, 3.2, 1.5]],
          'line-opacity': ['case', isMajor, 0.82, 0.58]
        }
      });
      addLayerBelowDraw({
        id: 'dense-1m-contour-labels-major',
        type: 'symbol',
        source: 'dense-1m-contours',
        filter: isMajor,
        layout: {
          'symbol-placement': 'line',
          'symbol-spacing': 240,
          'text-field': ['concat', ['to-string', ['get', 'ele']], ' m'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 12, 10.5, 16, 13],
          'text-allow-overlap': false,
          'text-ignore-placement': false,
          'text-max-angle': 40,
          visibility: visVal
        },
        paint: { 'text-color': '#ffffff', 'text-halo-color': '#000000', 'text-halo-width': 3.0 }
      });
      addLayerBelowDraw({
        id: 'dense-1m-contour-labels',
        type: 'symbol',
        source: 'dense-1m-contours',
        layout: {
          'symbol-placement': 'line',
          'symbol-spacing': 240,
          'text-field': ['concat', ['to-string', ['get', 'ele']], ' m'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 12, 9, 16, 11],
          'text-allow-overlap': false,
          'text-ignore-placement': false,
          'text-max-angle': 35,
          visibility: visVal
        },
        paint: { 'text-color': dynamicRamp, 'text-halo-color': 'rgba(0, 0, 0, 0.92)', 'text-halo-width': 2.5 }
      });
    }
    if (typeof root.ensureDrawLayersOnTop === 'function') {
      root.ensureDrawLayersOnTop(map);
    }
  }

  root.PBAdminGisExportContourLayers = {
    applyContourDataToMap: applyContourDataToMap
  };
})(typeof window !== 'undefined' ? window : globalThis);
