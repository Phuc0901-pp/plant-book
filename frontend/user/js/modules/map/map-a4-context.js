(function (root) {
  function readLegendElevation(map) {
    var minEle = 0;
    var maxEle = 0;
    var contourInterval = 1;
    if (map && map.getContainer) {
      var legendEl = map.getContainer().querySelector('.elevation-legend-widget-container');
      if (legendEl) {
        var text = legendEl.innerText || legendEl.textContent || '';
        var stepMatch = text.match(/\(([\d.]+)\s*m\)/i);
        if (stepMatch) contourInterval = parseFloat(stepMatch[1]) || 1;
        var matches = text.match(/-?\d+\s*m/g);
        if (matches && matches.length >= 2) {
          maxEle = parseInt(matches[0], 10);
          minEle = parseInt(matches[matches.length - 1], 10);
        }
      }
    }
    return { minEle: minEle, maxEle: maxEle, contourInterval: contourInterval };
  }

  function extractFarmCoordsFromState(map) {
    var farmName = 'Nông Trại Sản Xuất';
    var ownerName = 'Khách Hàng Tanbao';
    var farmCoords = [];
    var areaSqM = 0;
    if (root.userFarms && Array.isArray(root.userFarms) && root.userFarms.length > 0) {
      var f = root.userFarms[0];
      if (f.name) farmName = f.name;
      if (f.owner_name || f.user_name) ownerName = f.owner_name || f.user_name;
      if (f.area) areaSqM = Math.round(parseFloat(f.area));
      if (f.polygon_coordinates) {
        try {
          var parsed = typeof f.polygon_coordinates === 'string' ? JSON.parse(f.polygon_coordinates) : f.polygon_coordinates;
          if (Array.isArray(parsed) && parsed.length > 0) {
            farmCoords = Array.isArray(parsed[0]) && Array.isArray(parsed[0][0]) ? parsed[0] : parsed;
          }
        } catch (_) {}
      }
    } else if (root.plantData) {
      if (root.plantData.name) farmName = root.plantData.name;
      if (root.plantData.farm && root.plantData.farm.name) farmName = root.plantData.farm.name;
      if (root.plantData.owner_name) ownerName = root.plantData.owner_name;
      if (root.plantData.farm && root.plantData.farm.owner_name) ownerName = root.plantData.farm.owner_name;
      if (root.plantData.farm_boundary && root.plantData.farm_boundary.coordinates) {
        farmCoords = root.plantData.farm_boundary.coordinates[0];
      }
    }
    if (farmCoords.length === 0 && map && map.getStyle && map.getStyle()) {
      var styleLayers = map.getStyle().layers || [];
      var farmLayers = styleLayers.filter(function (l) {
        return l.id.includes('farm') || l.id.includes('polygon') || (l.type === 'fill' && !l.id.includes('mapbox'));
      });
      farmLayers.forEach(function (layer) {
        try {
          map.queryRenderedFeatures({ layers: [layer.id] }).forEach(function (feat) {
            var geom = feat.geometry;
            if (geom && geom.type === 'Polygon' && farmCoords.length === 0) {
              farmCoords = geom.coordinates[0];
            }
          });
        } catch (_) {}
      });
    }
    return { farmName: farmName, ownerName: ownerName, farmCoords: farmCoords, areaSqM: areaSqM };
  }

  function resolveFarmContext(map, fallbackMarkers) {
    var base = extractFarmCoordsFromState(map);
    var farmCoords = base.farmCoords;
    var areaSqM = base.areaSqM;
    var uniquePts = [];
    if (farmCoords && farmCoords.length >= 3) {
      farmCoords.forEach(function (c) {
        if (!uniquePts.some(function (p) { return Math.abs(p[0] - c[0]) < 1e-7 && Math.abs(p[1] - c[1]) < 1e-7; })) {
          uniquePts.push(c);
        }
      });
    }
    var plantCount = 0;
    if (root.userMarkers && Array.isArray(root.userMarkers)) plantCount = root.userMarkers.length;
    else if (Array.isArray(fallbackMarkers)) plantCount = fallbackMarkers.length;

    var utils = root.PBUserMapUtils || {};
    var edgeRowsHtml = '';
    var perimeter = 0;
    if (farmCoords && farmCoords.length >= 3) {
      var n = uniquePts.length;
      for (var i = 0; i < n; i++) {
        var len = utils.calcDist(uniquePts[i], uniquePts[(i + 1) % n]);
        perimeter += len;
        var vStart = utils.getVertexLabel(i);
        var vEnd = utils.getVertexLabel((i + 1) % n);
        edgeRowsHtml +=
          '<tr style="border-bottom:1px solid #e2e8f0;">' +
            '<td style="padding:4px; font-weight:600;">Đoạn ' + vStart + vEnd + '</td>' +
            '<td style="padding:4px; text-align:right; font-weight:700; color:#15803d;">' + len.toLocaleString('vi-VN') + ' m</td>' +
          '</tr>';
      }
      if (!areaSqM) areaSqM = utils.calcPolygonAreaSqM(farmCoords);
    } else {
      edgeRowsHtml = '<tr><td colspan="2" style="padding:6px; text-align:center; color:#94a3b8; font-style:italic;">Chưa chọn ranh giới trang trại</td></tr>';
    }

    var eleInfo = readLegendElevation(map);
    return {
      farmName: base.farmName,
      ownerName: base.ownerName,
      performerName: 'Kỹ sư Tanbao Corp',
      farmCoords: farmCoords,
      uniquePts: uniquePts,
      areaSqM: areaSqM,
      perimeter: perimeter,
      plantCount: plantCount,
      edgeRowsHtml: edgeRowsHtml,
      minEle: eleInfo.minEle,
      maxEle: eleInfo.maxEle,
      contourInterval: eleInfo.contourInterval,
      exportDate: new Date().toLocaleDateString('vi-VN')
    };
  }

  root.PBUserMapA4Context = {
    resolveFarmContext: resolveFarmContext
  };
})(typeof window !== 'undefined' ? window : globalThis);
