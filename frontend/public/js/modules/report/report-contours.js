(function (root) {
  function addContourLinesToMap(map, options, getPlantData) {
    if (!map) return;
    var opts = options || {};
    var defaultVisible = opts.defaultVisible !== false;
    var showControl = opts.showControl !== false;
    var marcher = root.PBReportContourMarcher;
    var layers = root.PBReportContourLayers;
    var ctrl = root.PBReportContourControl;
    if (!marcher || !layers || !ctrl) return;

    var updateDense1mContours = function () {
      try {
        var pData = typeof getPlantData === 'function' ? getPlantData() : getPlantData;
        var bbox = marcher.getFarmBoundingBox(pData);
        if (!bbox) return;
        var currentZoom = map.getZoom();
        var interval = 2.5 - (currentZoom - 16.0) * 0.5;
        interval = Math.max(0.5, Math.min(10.0, interval));
        interval = Math.round(interval * 2) / 2;

        var nx = 45;
        var ny = 45;
        var sampled = marcher.sampleElevationGrid(map, bbox, nx, ny);
        if (!sampled.hasTerrainData || sampled.minEle === Infinity || sampled.maxEle === -Infinity) return;

        var features = marcher.buildContourFeatures(
          sampled.grid, bbox, sampled.dx, sampled.dy, nx, ny, sampled.minEle, sampled.maxEle, interval
        );
        var geoData = { type: 'FeatureCollection', features: features };
        var dynamicRamp = marcher.buildDynamicColorRamp(sampled.minEle, sampled.maxEle);
        layers.applyDenseContourGeoData(map, geoData, dynamicRamp, defaultVisible);
        ctrl.updateLegendWidget(map, sampled.minEle, sampled.maxEle, interval);
      } catch (e) {
        console.warn('Lỗi sinh đường đồng mức nông trại:', e);
      }
    };

    var initContours = function () {
      try {
        layers.ensureBaseContourLayers(map, defaultVisible);
        var contourTimer = null;
        var debouncedUpdate = function () {
          clearTimeout(contourTimer);
          contourTimer = setTimeout(updateDense1mContours, 300);
        };
        map.on('moveend', debouncedUpdate);
        map.on('idle', debouncedUpdate);
        setTimeout(updateDense1mContours, 600);
        setTimeout(updateDense1mContours, 1500);
        if (showControl) {
          ctrl.addContourToggleAndLegend(map, defaultVisible);
        }
      } catch (err) {
        console.warn('Cảnh báo hiển thị đường đồng mức:', err);
      }
    };

    if (map.isStyleLoaded()) {
      initContours();
    } else {
      map.once('load', initContours);
    }
  }

  root.PBReportContours = {
    addContourLinesToMap: addContourLinesToMap
  };
})(typeof window !== 'undefined' ? window : globalThis);
