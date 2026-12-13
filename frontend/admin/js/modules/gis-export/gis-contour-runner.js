(function (root) {
  function setupContoursOnMap(map, options) {
    var opts = options || {};
    var defaultVisible = opts.defaultVisible !== false;
    var showControl = opts.showControl !== false;
    var math = root.PBAdminGisExportContourMath;
    var marcher = root.PBAdminGisExportContourMarcher;
    var ctrl = root.PBAdminGisExportContourControl;
    var layers = root.PBAdminGisExportContourLayers;
    if (!map || !math || !marcher || !ctrl || !layers) return;

    if (typeof map._cleanupContourListeners === 'function') {
      map._cleanupContourListeners();
      map._cleanupContourListeners = null;
    }
    if (map._pendingContourInit) {
      try { map.off('load', map._pendingContourInit); } catch (_) {}
      map._pendingContourInit = null;
    }
    if (!showControl || typeof map._contoursVisible !== 'boolean') {
      map._contoursVisible = defaultVisible;
    }
    var isVis = function () { return showControl ? map._contoursVisible !== false : defaultVisible; };
    var lastKey = '';
    var hasValidRender = false;

    var updateDense1mContours = function () {
      try {
        var bbox = math.getFarmBoundingBox(map, opts);
        if (!bbox) {
          if (map.getSource('dense-1m-contours')) {
            map.getSource('dense-1m-contours').setData({ type: 'FeatureCollection', features: [] });
          }
          return;
        }
        if (map.getZoom() < 13 && map.getSource('dense-1m-contours')) return;
        var nx = 45, ny = 45;
        var s = math.sampleTerrainGrid(map, bbox, nx, ny);
        if (s.validSamples < (nx * ny) * 0.85 || s.minEle === Infinity || s.maxEle === -Infinity) return;
        var eleRange = s.maxEle - s.minEle;
        if (eleRange < 0.5) {
          if (map.getSource('dense-1m-contours')) {
            map.getSource('dense-1m-contours').setData({ type: 'FeatureCollection', features: [] });
          }
          ctrl.updateLegendWidget(map, s.minEle, s.maxEle, 1.0);
          ctrl.updateTerrainStatus(map, opts, {
            id: 'terrain-flat',
            type: 'warn',
            title: 'Địa hình bằng phẳng (Δ < 0.5 m)',
            message: 'Chênh lệch cao độ nhỏ hơn 0.5 m nên chưa dựng đường đồng mức.',
            details: 'min=' + s.minEle.toFixed(1) + 'm, max=' + s.maxEle.toFixed(1) + 'm'
          });
          hasValidRender = true;
          return;
        }
        var interval = eleRange > 60 ? 5.0 : (eleRange > 25 ? 2.0 : 1.0);
        var key = bbox.west.toFixed(5) + ',' + bbox.south.toFixed(5) + ',' + bbox.east.toFixed(5) + ',' + bbox.north.toFixed(5) + '|' + interval + '|' + s.minEle.toFixed(1) + '|' + s.maxEle.toFixed(1);
        if (key === lastKey && map.getSource('dense-1m-contours')) return;
        var grid = math.smoothGrid(math.fillMissingGridCells(s.rawGrid, s.minEle), 3);
        var dMin = Math.round(s.minEle), dMax = Math.round(s.maxEle);
        var features = marcher.extractContourFeatures(grid, bbox, s.dx, s.dy, nx, ny, s.minEle, s.maxEle, interval);
        layers.applyContourDataToMap(map, { type: 'FeatureCollection', features: features }, math.buildDynamicColorRamp(dMin, dMax), isVis() ? 'visible' : 'none');
        lastKey = key;
        hasValidRender = true;
        ctrl.updateLegendWidget(map, dMin, dMax, interval);
        ctrl.updateTerrainStatus(map, opts, {
          id: 'terrain-ok',
          type: 'mint',
          title: 'Đã dựng đường đồng mức (' + interval + 'm)',
          message: 'Cao độ ' + dMin + 'm – ' + dMax + 'm (Δ ' + (dMax - dMin) + 'm), ' + features.length + ' mức.',
          details: 'DEM samples: ' + s.validSamples + '/' + (nx * ny)
        });
      } catch (e) {
        console.warn('Lỗi sinh đường đồng mức nông trại:', e);
      }
    };

    var initContours = function () {
      try {
        if (!map.getSource('mapbox-dem')) {
          map.addSource('mapbox-dem', { type: 'raster-dem', url: 'mapbox://mapbox.mapbox-terrain-dem-v1', tileSize: 512, maxzoom: 14 });
        }
        map.setTerrain({ source: 'mapbox-dem', exaggeration: 1.0 });
        var timer = null;
        var debounced = function () { clearTimeout(timer); timer = setTimeout(updateDense1mContours, 300); };
        var hasFixed = Array.isArray(opts.farmCoords) && opts.farmCoords.length > 0;
        var onMoveEnd = function () { if (!hasFixed || !hasValidRender) debounced(); };
        var onSourceData = function (e) {
          if (e && e.sourceId === 'mapbox-dem' && e.isSourceLoaded && !hasValidRender) debounced();
        };
        map.on('moveend', onMoveEnd);
        map.on('sourcedata', onSourceData);
        var t1 = setTimeout(updateDense1mContours, 600);
        var t2 = setTimeout(updateDense1mContours, 1500);
        map._cleanupContourListeners = function () {
          clearTimeout(timer);
          clearTimeout(t1);
          clearTimeout(t2);
          map.off('moveend', onMoveEnd);
          map.off('sourcedata', onSourceData);
        };
        if (showControl) {
          ctrl.addContourToggleControl(map, function () {
            if (!map.getSource('dense-1m-contours') || !hasValidRender) updateDense1mContours();
          });
        }
      } catch (err) {
        console.warn('Cảnh báo hiển thị đường đồng mức:', err);
      }
    };

    if (map.isStyleLoaded()) initContours();
    else {
      map._pendingContourInit = initContours;
      map.once('load', initContours);
    }
  }

  root.PBAdminGisExportContourRunner = {
    setupContoursOnMap: setupContoursOnMap
  };
})(typeof window !== 'undefined' ? window : globalThis);
