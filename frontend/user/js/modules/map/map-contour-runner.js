(function (root) {
  function addContourLinesToMap(map, options, onExportA4) {
    if (!map) return;
    var opts = options || {};
    var defaultVisible = opts.defaultVisible !== false;
    var showControl = opts.showControl !== false;
    var math = root.PBUserMapContourMath;
    var marcher = root.PBUserMapContourMarcher;
    var layers = root.PBUserMapContourLayers;
    if (!math || !marcher || !layers) return;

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
    var isCurrentlyVisible = function () {
      return showControl ? map._contoursVisible !== false : defaultVisible;
    };

    var lastRenderedKey = '';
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
        var nx = 45;
        var ny = 45;
        var sample = math.sampleTerrainGrid(map, bbox, nx, ny);
        if (sample.validSamples < (nx * ny) * 0.85 || sample.minEle === Infinity || sample.maxEle === -Infinity) return;
        var eleRange = sample.maxEle - sample.minEle;
        if (eleRange < 0.5) {
          if (map.getSource('dense-1m-contours')) {
            map.getSource('dense-1m-contours').setData({ type: 'FeatureCollection', features: [] });
          }
          layers.updateLegendWidget(map, sample.minEle, sample.maxEle, 1.0);
          hasValidRender = true;
          return;
        }
        var interval = eleRange > 60 ? 5.0 : (eleRange > 25 ? 2.0 : 1.0);
        var renderKey = bbox.west.toFixed(5) + ',' + bbox.south.toFixed(5) + ',' + bbox.east.toFixed(5) + ',' + bbox.north.toFixed(5) + '|' + interval + '|' + sample.minEle.toFixed(1) + '|' + sample.maxEle.toFixed(1);
        if (renderKey === lastRenderedKey && map.getSource('dense-1m-contours')) return;
        var filledGrid = math.fillMissingGridCells(sample.rawGrid, sample.minEle);
        var grid = math.smoothGrid(filledGrid, 3);
        var displayMin = Math.round(sample.minEle);
        var displayMax = Math.round(sample.maxEle);
        var features = marcher.extractContourFeatures(grid, bbox, sample.dx, sample.dy, nx, ny, sample.minEle, sample.maxEle, interval);
        var dynamicRamp = math.buildDynamicColorRamp(displayMin, displayMax);
        var visVal = isCurrentlyVisible() ? 'visible' : 'none';
        layers.applyContourDataToMap(map, { type: 'FeatureCollection', features: features }, dynamicRamp, visVal);
        lastRenderedKey = renderKey;
        hasValidRender = true;
        layers.updateLegendWidget(map, displayMin, displayMax, interval);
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
        var contourTimer = null;
        var debouncedUpdate = function () {
          clearTimeout(contourTimer);
          contourTimer = setTimeout(updateDense1mContours, 300);
        };
        var hasFixedFarmCoords = Array.isArray(opts.farmCoords) && opts.farmCoords.length > 0;
        var onMoveEnd = function () { if (!hasFixedFarmCoords || !hasValidRender) debouncedUpdate(); };
        var onSourceData = function (e) {
          if (e && e.sourceId === 'mapbox-dem' && e.isSourceLoaded && !hasValidRender) debouncedUpdate();
        };
        map.on('moveend', onMoveEnd);
        map.on('sourcedata', onSourceData);
        var t1 = setTimeout(updateDense1mContours, 600);
        var t2 = setTimeout(updateDense1mContours, 1500);
        map._cleanupContourListeners = function () {
          clearTimeout(contourTimer);
          clearTimeout(t1);
          clearTimeout(t2);
          map.off('moveend', onMoveEnd);
          map.off('sourcedata', onSourceData);
        };
        if (showControl) {
          layers.addContourToggleControl(
            map,
            isCurrentlyVisible,
            function () {
              if (!map.getSource('dense-1m-contours') || !hasValidRender) updateDense1mContours();
            },
            onExportA4
          );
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

  root.PBUserMapContourRunner = {
    addContourLinesToMap: addContourLinesToMap
  };
})(typeof window !== 'undefined' ? window : globalThis);
