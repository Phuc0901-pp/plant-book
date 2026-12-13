(function (root) {
  function ensureBaseContourLayers(map, defaultVisible) {
    const contourColorRamp = root.PBCertsContourMath.getContourColorRamp();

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

    if (!map.getLayer('contour-lines')) {
      map.addLayer({
        id: 'contour-lines',
        type: 'line',
        source: 'mapbox-terrain-contours',
        'source-layer': 'contour',
        layout: {
          'line-join': 'round',
          'line-cap': 'round',
          'visibility': defaultVisible ? 'visible' : 'none'
        },
        paint: {
          'line-color': contourColorRamp,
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
          'visibility': defaultVisible ? 'visible' : 'none'
        },
        paint: {
          'text-color': contourColorRamp,
          'text-halo-color': 'rgba(0, 0, 0, 0.9)',
          'text-halo-width': 2
        }
      });
    }
  }

  function applyDenseContourData(map, geoData, dynamicRamp, defaultVisible) {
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
    const isMajor = ['==', ['%', ['to-number', ['get', 'ele']], 5], 0];

    map.addLayer({
      id: 'dense-1m-contour-lines',
      type: 'line',
      source: 'dense-1m-contours',
      layout: {
        'line-join': 'round',
        'line-cap': 'round',
        'visibility': defaultVisible ? 'visible' : 'none'
      },
      paint: {
        'line-color': dynamicRamp,
        'line-width': [
          'interpolate', ['exponential', 1.5], ['zoom'],
          12, ['case', isMajor, 3.5, 1.5],
          15, ['case', isMajor, 5.0, 2.0],
          18, ['case', isMajor, 7.0, 2.5]
        ],
        'line-opacity': ['case', isMajor, 0.95, 0.8]
      }
    });

    map.addLayer({
      id: 'dense-1m-contour-labels',
      type: 'symbol',
      source: 'dense-1m-contours',
      layout: {
        'symbol-placement': 'line',
        'text-field': ['concat', ['to-string', ['get', 'ele']], ' m'],
        'text-size': [
          'interpolate', ['linear'], ['zoom'],
          12, ['case', isMajor, 10, 8.5],
          16, ['case', isMajor, 13, 10.5]
        ],
        'text-font': ['DIN Offc Pro Bold', 'Arial Unicode MS Bold'],
        'text-allow-overlap': false,
        'text-ignore-placement': false,
        'text-max-angle': 35,
        'visibility': defaultVisible ? 'visible' : 'none'
      },
      paint: {
        'text-color': dynamicRamp,
        'text-halo-color': 'rgba(0, 0, 0, 0.92)',
        'text-halo-width': 2.5
      }
    });
  }

  function updateLegendWidget(map, minEle, maxEle, interval) {
    const legendContainer = map.getContainer().querySelector('.elevation-legend-widget-container');
    if (!legendContainer) return;
    const minE = Math.floor(minEle);
    const maxE = Math.ceil(maxEle);
    const midE = Math.round((maxE + minE) / 2);
    const stepTxt = interval ? ` (${interval}m)` : '';

    legendContainer.innerHTML = `
      <div style="background: rgba(10, 25, 18, 0.92); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px); border: 1px solid rgba(255, 255, 255, 0.2); border-radius: 12px; padding: 10px 12px; box-shadow: 0 6px 20px rgba(0,0,0,0.6); color: #fff; font-family: system-ui, -apple-system, sans-serif; display: flex; flex-direction: column; align-items: center; min-width: 90px; pointer-events: auto;">
        <div style="font-size:9.5px; font-weight:800; text-transform:uppercase; color:#9ca3af; margin-bottom:8px; letter-spacing:0.5px; text-align:center;">Cao độ${stepTxt}</div>
        <div style="display:flex; align-items:center; gap:10px;">
          <div style="width: 12px; height: 140px; border-radius: 6px; background: linear-gradient(to top, #000080, #0000cd, #0000ff, #0066ff, #0099ff, #00c8ff, #00f0ff, #00ffc8, #00ff99, #00ff33, #66ff00, #a6ff00, #ccff00, #ffff00, #ffcc00, #ff9900, #ff6600, #ff3300, #ff0000, #cc0000, #800000); border: 1px solid rgba(255,255,255,0.3); box-shadow: inset 0 0 4px rgba(0,0,0,0.3);"></div>
          <div style="display:flex; flex-direction:column; justify-content:space-between; height:140px; font-size:11px; font-weight:800;">
            <span style="color:#ef4444; text-shadow:0 1px 2px #000;">${maxE} m</span>
            <span style="color:#eab308; text-shadow:0 1px 2px #000;">${midE} m</span>
            <span style="color:#38bdf8; text-shadow:0 1px 2px #000;">${minE} m</span>
          </div>
        </div>
      </div>
    `;
  }

  root.PBCertsContourLayers = {
    ensureBaseContourLayers: ensureBaseContourLayers,
    applyDenseContourData: applyDenseContourData,
    updateLegendWidget: updateLegendWidget
  };
})(typeof window !== 'undefined' ? window : globalThis);
