(function (root) {
  function getFarmBoundingBox(plantData) {
    if (plantData && plantData.farm_boundary && plantData.farm_boundary.coordinates) {
      var coords = plantData.farm_boundary.coordinates[0];
      if (coords && coords.length > 0) {
        var west = Infinity;
        var south = Infinity;
        var east = -Infinity;
        var north = -Infinity;
        coords.forEach(function (c) {
          if (c[0] < west) west = c[0];
          if (c[1] < south) south = c[1];
          if (c[0] > east) east = c[0];
          if (c[1] > north) north = c[1];
        });
        return { west: west, south: south, east: east, north: north };
      }
    }
    return null;
  }

  function buildDynamicColorRamp(min, max) {
    return [
      'interpolate', ['linear'], ['get', 'ele'],
      min, '#1d4ed8',
      (min + max) / 2, '#22c55e',
      max, '#ef4444'
    ];
  }

  function interp(pA, pB, vA, vB, val) {
    if (Math.abs(vB - vA) < 1e-6) return pA;
    var t = (val - vA) / (vB - vA);
    return [pA[0] + t * (pB[0] - pA[0]), pA[1] + t * (pB[1] - pA[1])];
  }

  function sampleElevationGrid(map, bbox, nx, ny) {
    var dx = (bbox.east - bbox.west) / (nx - 1);
    var dy = (bbox.north - bbox.south) / (ny - 1);
    var grid = [];
    var minEle = Infinity;
    var maxEle = -Infinity;
    var hasTerrainData = false;

    for (var r = 0; r < ny; r++) {
      var lat = bbox.south + r * dy;
      var row = [];
      for (var c = 0; c < nx; c++) {
        var lng = bbox.west + c * dx;
        var ele = map.queryTerrainElevation([lng, lat]);
        if (ele !== null && ele !== undefined) {
          row.push(ele);
          if (ele < minEle) minEle = ele;
          if (ele > maxEle) maxEle = ele;
          hasTerrainData = true;
        } else {
          row.push(0);
        }
      }
      grid.push(row);
    }

    return { grid: grid, minEle: minEle, maxEle: maxEle, hasTerrainData: hasTerrainData, dx: dx, dy: dy };
  }

  function buildContourFeatures(grid, bbox, dx, dy, nx, ny, minEle, maxEle, interval) {
    var startLevel = Math.ceil(minEle / interval) * interval;
    var endLevel = Math.floor(maxEle / interval) * interval;
    var features = [];

    for (var threshold = startLevel; threshold <= endLevel + 1e-5; threshold += interval) {
      var roundedThreshold = Math.round(threshold * 10) / 10;
      var segments = [];
      for (var r = 0; r < ny - 1; r++) {
        var lat0 = bbox.south + r * dy;
        var lat1 = bbox.south + (r + 1) * dy;
        for (var c = 0; c < nx - 1; c++) {
          var lng0 = bbox.west + c * dx;
          var lng1 = bbox.west + (c + 1) * dx;
          var v0 = grid[r][c];
          var v1 = grid[r][c + 1];
          var v2 = grid[r + 1][c + 1];
          var v3 = grid[r + 1][c];
          var code = (v0 >= roundedThreshold ? 1 : 0) | (v1 >= roundedThreshold ? 2 : 0) | (v2 >= roundedThreshold ? 4 : 0) | (v3 >= roundedThreshold ? 8 : 0);
          if (code === 0 || code === 15) continue;
          var p0 = [lng0, lat0], p1 = [lng1, lat0], p2 = [lng1, lat1], p3 = [lng0, lat1];
          var e0 = interp(p0, p1, v0, v1, roundedThreshold);
          var e1 = interp(p1, p2, v1, v2, roundedThreshold);
          var e2 = interp(p3, p2, v3, v2, roundedThreshold);
          var e3 = interp(p0, p3, v0, v3, roundedThreshold);
          if (code === 1 || code === 14) segments.push([e3, e0]);
          else if (code === 2 || code === 13) segments.push([e0, e1]);
          else if (code === 3 || code === 12) segments.push([e3, e1]);
          else if (code === 4 || code === 11) segments.push([e1, e2]);
          else if (code === 5) { segments.push([e3, e2]); segments.push([e0, e1]); }
          else if (code === 6 || code === 9) segments.push([e0, e2]);
          else if (code === 7 || code === 8) segments.push([e3, e2]);
          else if (code === 10) { segments.push([e3, e0]); segments.push([e1, e2]); }
        }
      }
      if (segments.length > 0) {
        features.push({
          type: 'Feature',
          properties: { ele: roundedThreshold },
          geometry: { type: 'MultiLineString', coordinates: segments }
        });
      }
    }
    return features;
  }

  root.PBReportContourMarcher = {
    getFarmBoundingBox: getFarmBoundingBox,
    buildDynamicColorRamp: buildDynamicColorRamp,
    sampleElevationGrid: sampleElevationGrid,
    buildContourFeatures: buildContourFeatures
  };
})(typeof window !== 'undefined' ? window : globalThis);
