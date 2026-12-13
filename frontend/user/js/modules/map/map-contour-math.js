(function (root) {
  var SPECTRUM_COLORS = [
    '#000080', '#0000cd', '#0000ff', '#0066ff', '#0099ff',
    '#00c8ff', '#00f0ff', '#00ffc8', '#00ff99', '#00ff33',
    '#66ff00', '#a6ff00', '#ccff00', '#ffff00', '#ffcc00',
    '#ff9900', '#ff6600', '#ff3300', '#ff0000', '#cc0000', '#800000'
  ];

  function buildDynamicColorRamp(minEle, maxEle) {
    if (maxEle <= minEle || isNaN(minEle) || isNaN(maxEle)) {
      return SPECTRUM_COLORS[Math.floor(SPECTRUM_COLORS.length / 2)];
    }
    var rampStops = [];
    var count = SPECTRUM_COLORS.length;
    var lastVal = -Infinity;
    for (var i = 0; i < count; i++) {
      var val = Math.round((minEle + (i / (count - 1)) * (maxEle - minEle)) * 10) / 10;
      if (val <= lastVal) val = Math.round((lastVal + 0.1) * 10) / 10;
      lastVal = val;
      rampStops.push(val, SPECTRUM_COLORS[i]);
    }
    return ['interpolate', ['linear'], ['get', 'ele']].concat(rampStops);
  }

  function pushValidPt(pt, lngs, lats) {
    if (!pt || pt.length < 2) return;
    var v1 = parseFloat(pt[0]);
    var v2 = parseFloat(pt[1]);
    if (isNaN(v1) || isNaN(v2)) return;
    var lng = v1 > 50 ? v1 : v2;
    var lat = v2 < 50 ? v2 : v1;
    if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      lngs.push(lng);
      lats.push(lat);
    }
  }

  function getFarmBoundingBox(map, options) {
    var lats = [], lngs = [];
    var farmCoords = options && options.farmCoords;
    if (Array.isArray(farmCoords) && farmCoords.length > 0) {
      farmCoords.forEach(function (pt) { pushValidPt(pt, lngs, lats); });
    }
    if (lngs.length === 0 && root.plantData && root.plantData.farm && root.plantData.farm.coordinates) {
      try {
        var raw = root.plantData.farm.coordinates;
        (typeof raw === 'string' ? JSON.parse(raw) : raw).flat(2).forEach(function (pt) { pushValidPt(pt, lngs, lats); });
      } catch (_) {}
    }
    if (lngs.length === 0 && map && map.getStyle && map.getStyle()) {
      var farmLayers = (map.getStyle().layers || []).filter(function (l) {
        return l.id.includes('farm') || l.id.includes('polygon') || (l.type === 'fill' && !l.id.includes('mapbox'));
      });
      farmLayers.forEach(function (layer) {
        try {
          map.queryRenderedFeatures({ layers: [layer.id] }).forEach(function (f) {
            var geom = f.geometry;
            if (geom && (geom.type === 'Polygon' || geom.type === 'MultiPolygon')) {
              (geom.type === 'Polygon' ? geom.coordinates.flat() : geom.coordinates.flat(2)).forEach(function (pt) { pushValidPt(pt, lngs, lats); });
            }
          });
        } catch (_) {}
      });
    }
    if (lngs.length > 0 && lats.length > 0) {
      var minLng = Math.min.apply(null, lngs), maxLng = Math.max.apply(null, lngs);
      var minLat = Math.min.apply(null, lats), maxLat = Math.max.apply(null, lats);
      var marginLng = (maxLng - minLng) * 0.08 || 0.0008;
      var marginLat = (maxLat - minLat) * 0.08 || 0.0008;
      return {
        west: minLng - marginLng,
        east: maxLng + marginLng,
        south: Math.max(-89.9, minLat - marginLat),
        north: Math.min(89.9, maxLat + marginLat)
      };
    }
    if (map && map.getZoom() >= 14) {
      var b = map.getBounds();
      if (b) return { west: b.getWest(), east: b.getEast(), south: b.getSouth(), north: b.getNorth() };
    }
    return null;
  }

  function fillMissingGridCells(rawGrid, fallbackEle) {
    var ny = rawGrid.length, nx = rawGrid[0].length;
    var filled = Array.from({ length: ny }, function (_, r) {
      return rawGrid[r].map(function (v) { return (v !== null && Number.isFinite(v)) ? v : null; });
    });
    for (var r = 0; r < ny; r++) {
      for (var c = 0; c < nx; c++) {
        if (filled[r][c] !== null) continue;
        var sum = 0, count = 0;
        for (var dr = -2; dr <= 2; dr++) {
          for (var dc = -2; dc <= 2; dc++) {
            var nr = r + dr, nc = c + dc;
            if (nr >= 0 && nr < ny && nc >= 0 && nc < nx && rawGrid[nr][nc] !== null) {
              sum += rawGrid[nr][nc];
              count++;
            }
          }
        }
        filled[r][c] = count > 0 ? sum / count : fallbackEle;
      }
    }
    return filled;
  }

  function smoothGrid(rawGrid, passes) {
    var ny = rawGrid.length, nx = rawGrid[0].length;
    var current = rawGrid, totalPasses = passes || 2;
    for (var p = 0; p < totalPasses; p++) {
      var next = Array.from({ length: ny }, function () { return new Float64Array(nx); });
      for (var r = 0; r < ny; r++) {
        for (var c = 0; c < nx; c++) {
          var sum = 0, weightSum = 0;
          for (var dr = -1; dr <= 1; dr++) {
            for (var dc = -1; dc <= 1; dc++) {
              var nr = r + dr, nc = c + dc;
              if (nr >= 0 && nr < ny && nc >= 0 && nc < nx) {
                var w = (dr === 0 && dc === 0) ? 4 : ((dr === 0 || dc === 0) ? 2 : 1);
                sum += current[nr][nc] * w;
                weightSum += w;
              }
            }
          }
          next[r][c] = sum / weightSum;
        }
      }
      current = next;
    }
    return current;
  }

  function sampleTerrainGrid(map, bbox, nx, ny) {
    var dx = (bbox.east - bbox.west) / (nx - 1);
    var dy = (bbox.north - bbox.south) / (ny - 1);
    var rawGrid = [], minEle = Infinity, maxEle = -Infinity, validSamples = 0;
    for (var r = 0; r < ny; r++) {
      var lat = bbox.south + r * dy, row = [];
      for (var c = 0; c < nx; c++) {
        var ele = map.queryTerrainElevation([bbox.west + c * dx, lat], { exaggerated: false });
        if (ele !== null && ele !== undefined && Number.isFinite(ele)) {
          row.push(ele);
          if (ele < minEle) minEle = ele;
          if (ele > maxEle) maxEle = ele;
          validSamples++;
        } else {
          row.push(null);
        }
      }
      rawGrid.push(row);
    }
    return { rawGrid: rawGrid, minEle: minEle, maxEle: maxEle, validSamples: validSamples, dx: dx, dy: dy };
  }

  root.PBUserMapContourMath = {
    buildDynamicColorRamp: buildDynamicColorRamp,
    getFarmBoundingBox: getFarmBoundingBox,
    fillMissingGridCells: fillMissingGridCells,
    smoothGrid: smoothGrid,
    sampleTerrainGrid: sampleTerrainGrid
  };
})(typeof window !== 'undefined' ? window : globalThis);
