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
      return;
    }
    map.addSource('dense-1m-contours', { type: 'geojson', data: geoData });
    var isMajor = ['==', ['%', ['round', ['to-number', ['get', 'ele']]], 5], 0];
    var styleLayers = (map.getStyle && map.getStyle() && map.getStyle().layers) || [];
    var beforeDraw = styleLayers.find(function (l) { return l.id.startsWith('gl-draw-'); });
    var beforeDrawId = beforeDraw ? beforeDraw.id : null;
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
      id: 'dense-1m-contour-labels',
      type: 'symbol',
      source: 'dense-1m-contours',
      layout: {
        'symbol-placement': 'line',
        'symbol-spacing': 240,
        'text-field': ['concat', ['to-string', ['get', 'ele']], ' m'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 12, ['case', isMajor, 10, 8.5], 16, ['case', isMajor, 12.5, 10.5]],
        'text-font': ['DIN Offc Pro Bold', 'Arial Unicode MS Bold'],
        'text-allow-overlap': false,
        'text-ignore-placement': false,
        'text-max-angle': 35,
        visibility: visVal
      },
      paint: {
        'text-color': dynamicRamp,
        'text-halo-color': 'rgba(0, 0, 0, 0.92)',
        'text-halo-width': 2.5
      }
    });
  }

  function updateLegendWidget(map, minEle, maxEle, interval) {
    if (!map || !map.getContainer) return;
    var legendContainer = map.getContainer().querySelector('.elevation-legend-widget-container');
    if (!legendContainer) return;
    var minE = Math.floor(minEle);
    var maxE = Math.ceil(maxEle);
    var midE = Math.round((maxE + minE) / 2);
    var stepTxt = interval ? ' (' + interval + 'm)' : '';
    legendContainer.innerHTML =
      '<div style="background:rgba(10,25,18,0.92);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);border:1px solid rgba(255,255,255,0.2);border-radius:12px;padding:10px 12px;box-shadow:0 6px 20px rgba(0,0,0,0.6);color:#fff;font-family:system-ui,-apple-system,sans-serif;display:flex;flex-direction:column;align-items:center;min-width:90px;pointer-events:auto;">' +
        '<div style="font-size:9.5px;font-weight:800;text-transform:uppercase;color:#9ca3af;margin-bottom:8px;letter-spacing:0.5px;text-align:center;">Cao độ' + stepTxt + '</div>' +
        '<div style="display:flex;align-items:center;gap:10px;">' +
          '<div style="width:12px;height:140px;border-radius:6px;background:linear-gradient(to top,#000080,#0000cd,#0000ff,#0066ff,#0099ff,#00c8ff,#00f0ff,#00ffc8,#00ff99,#00ff33,#66ff00,#a6ff00,#ccff00,#ffff00,#ffcc00,#ff9900,#ff6600,#ff3300,#ff0000,#cc0000,#800000);border:1px solid rgba(255,255,255,0.3);box-shadow:inset 0 0 4px rgba(0,0,0,0.3);"></div>' +
          '<div style="display:flex;flex-direction:column;justify-content:space-between;height:140px;font-size:11px;font-weight:800;">' +
            '<span style="color:#ef4444;text-shadow:0 1px 2px #000;">' + maxE + ' m</span>' +
            '<span style="color:#eab308;text-shadow:0 1px 2px #000;">' + midE + ' m</span>' +
            '<span style="color:#38bdf8;text-shadow:0 1px 2px #000;">' + minE + ' m</span>' +
          '</div>' +
        '</div>' +
      '</div>';
  }

  function styleContourBtn(btn, visible) {
    btn.style.background = visible ? 'rgba(245, 158, 11, 0.25)' : 'transparent';
    btn.style.color = visible ? '#f59e0b' : '#555';
  }

  function addContourToggleControl(map, isCurrentlyVisible, onRefreshNeeded, onExportA4) {
    if (!map || map._contourControlAdded) return;
    map._contourControlAdded = true;
    function ContourToggleControl() {}
    ContourToggleControl.prototype.onAdd = function (m) {
      this._map = m;
      this._container = document.createElement('div');
      this._container.className = 'mapboxgl-ctrl mapboxgl-ctrl-group';
      var btnContour = document.createElement('button');
      btnContour.className = 'mapboxgl-ctrl-icon mapbox-ctrl-contour-btn';
      btnContour.type = 'button';
      btnContour.setAttribute('data-ux-tooltip', 'Bật/Tắt đường đồng mức nông trại (Contour Lines)');
      btnContour.setAttribute('data-ux-placement', 'below');
      btnContour.setAttribute('aria-label', 'Toggle Contour Lines');
      btnContour.style.cssText = 'display:flex;align-items:center;justify-content:center;width:29px;height:29px;font-size:13px;font-weight:bold;border:none;cursor:pointer;';
      styleContourBtn(btnContour, m._contoursVisible !== false);
      btnContour.innerHTML = '⛰️';
      btnContour.onclick = function () {
        var nextVis = !(m._contoursVisible !== false);
        m._contoursVisible = nextVis;
        var visVal = nextVis ? 'visible' : 'none';
        if (m.getLayer('dense-1m-contour-lines')) m.setLayoutProperty('dense-1m-contour-lines', 'visibility', visVal);
        if (m.getLayer('dense-1m-contour-labels')) m.setLayoutProperty('dense-1m-contour-labels', 'visibility', visVal);
        styleContourBtn(btnContour, nextVis);
        var legendEl = m.getContainer().querySelector('.elevation-legend-widget-container');
        if (legendEl) legendEl.style.display = nextVis ? 'block' : 'none';
        if (nextVis && typeof onRefreshNeeded === 'function') onRefreshNeeded();
      };
      var btnExportA4 = document.createElement('button');
      btnExportA4.className = 'mapboxgl-ctrl-icon mapbox-ctrl-export-a4-btn';
      btnExportA4.type = 'button';
      btnExportA4.setAttribute('data-ux-tooltip', 'Xuất Bản Vẽ Trang Trại A4 Nằm Ngang (PDF & In bản vẽ)');
      btnExportA4.setAttribute('data-ux-placement', 'below');
      btnExportA4.setAttribute('aria-label', 'Export A4 Farm CAD Drawing');
      btnExportA4.style.cssText = 'display:flex;align-items:center;justify-content:center;width:29px;height:29px;font-size:13px;font-weight:bold;background:transparent;color:#16a34a;border:none;border-top:1px solid #e2e8f0;cursor:pointer;';
      btnExportA4.innerHTML = '📐';
      btnExportA4.onclick = function () {
        if (typeof onExportA4 === 'function') onExportA4(m);
      };
      this._container.appendChild(btnContour);
      this._container.appendChild(btnExportA4);
      if (root.LucianTooltip076 && typeof root.LucianTooltip076.init === 'function') {
        root.LucianTooltip076.init(this._container);
      }
      return this._container;
    };
    ContourToggleControl.prototype.onRemove = function () {
      if (this._container && this._container.parentNode) {
        this._container.parentNode.removeChild(this._container);
      }
      this._map = undefined;
    };
    map.addControl(new ContourToggleControl(), 'top-right');
    var mapContainer = map.getContainer();
    if (mapContainer && !mapContainer.querySelector('.elevation-legend-widget-container')) {
      var legendContainer = document.createElement('div');
      legendContainer.className = 'elevation-legend-widget-container';
      legendContainer.style.cssText = 'position:absolute;bottom:24px;right:10px;z-index:8;display:' + (isCurrentlyVisible() ? 'block' : 'none') + ';pointer-events:auto;';
      mapContainer.appendChild(legendContainer);
    }
  }

  root.PBUserMapContourLayers = {
    applyContourDataToMap: applyContourDataToMap,
    updateLegendWidget: updateLegendWidget,
    addContourToggleControl: addContourToggleControl
  };
})(typeof window !== 'undefined' ? window : globalThis);
