(function (root) {
  function getUtils() {
    return root.PBAdminGisExportUtils || {};
  }

  function resolveFarmContext(map) {
    var utils = getUtils();
    var selectedFarm = null;
    var activeId = typeof root.activeFarmId !== 'undefined' ? root.activeFarmId : null;
    var farms = Array.isArray(root.currentFarms) ? root.currentFarms : [];
    if (activeId) {
      selectedFarm = farms.find(function (f) { return f.id === activeId || f.id == activeId; }) || null;
    }
    if (!selectedFarm && farms.length > 0) {
      selectedFarm = farms.find(function (f) { return f.polygon_coordinates; }) || farms[0];
    }

    var farmCoords = [];
    if (selectedFarm && selectedFarm.polygon_coordinates) {
      farmCoords = utils.sanitizeCoords(selectedFarm.polygon_coordinates);
    }
    if (farmCoords.length === 0 && map && map.getStyle && map.getStyle()) {
      var farmLayers = (map.getStyle().layers || []).filter(function (l) {
        return l.id.includes('farm') || l.id.includes('polygon') || (l.type === 'fill' && !l.id.includes('mapbox'));
      });
      farmLayers.forEach(function (layer) {
        try {
          map.queryRenderedFeatures({ layers: [layer.id] }).forEach(function (f) {
            if (f.geometry && f.geometry.type === 'Polygon' && farmCoords.length === 0) {
              farmCoords = f.geometry.coordinates[0];
            }
          });
        } catch (_) {}
      });
    }

    return {
      selectedFarm: selectedFarm,
      farmName: selectedFarm ? (selectedFarm.name || 'Nông Trại Quản Lý') : 'Nông Trại Quản Lý',
      ownerName: selectedFarm ? (selectedFarm.user_name || selectedFarm.owner_name || 'Khách Hàng Nông Hộ') : 'Khách Hàng Nông Hộ',
      performerName: 'Kỹ sư Admin Tanbao',
      farmCoords: farmCoords,
      areaSqM: selectedFarm && selectedFarm.area ? Math.round(parseFloat(selectedFarm.area)) : 0,
      plantCount: selectedFarm && selectedFarm.plant_count ? parseInt(selectedFarm.plant_count, 10) : 0
    };
  }

  function computeEdgeMetrics(farmCoords, initialAreaSqM) {
    var utils = getUtils();
    var uniquePts = [];
    if (Array.isArray(farmCoords) && farmCoords.length >= 3) {
      uniquePts = farmCoords.slice();
      var last = uniquePts.length - 1;
      if (uniquePts.length > 3 && uniquePts[0][0] === uniquePts[last][0] && uniquePts[0][1] === uniquePts[last][1]) {
        uniquePts.pop();
      }
    }
    var lastVertexLabel = 'H';
    var edgeRowsHtml = '';
    var perimeter = 0;
    var areaSqM = initialAreaSqM || 0;

    if (uniquePts.length >= 3) {
      var n = uniquePts.length;
      for (var i = 0; i < n; i++) {
        var p1 = uniquePts[i];
        var p2 = uniquePts[(i + 1) % n];
        var len = utils.calcDist(p1, p2);
        perimeter += len;
        var vStart = utils.getVertexLabel(i);
        var vEnd = utils.getVertexLabel((i + 1) % n);
        lastVertexLabel = vStart;
        edgeRowsHtml +=
          '<tr style="border-bottom:1px solid #e2e8f0;">' +
            '<td style="padding:2px 3px;"><input type="text" class="a4-edit-field" value="Đoạn ' + utils.esc(vStart + vEnd) + '" style="font-size:9px;font-weight:700;color:#0f172a;width:98%;"></td>' +
            '<td style="padding:2px 3px;text-align:right;"><input type="text" class="a4-edit-field tabular-nums" value="' + len.toLocaleString('vi-VN') + ' m" style="font-size:9px;font-weight:800;color:#15803d;width:98%;text-align:right;"></td>' +
          '</tr>';
      }
      if (!areaSqM) areaSqM = utils.calcPolygonAreaSqM(uniquePts);
    } else {
      edgeRowsHtml = '<tr><td colspan="2" style="padding:6px;text-align:center;color:#94a3b8;font-style:italic;">Chưa chọn ranh giới trang trại</td></tr>';
    }

    return {
      uniquePts: uniquePts,
      lastVertexLabel: lastVertexLabel,
      edgeRowsHtml: edgeRowsHtml,
      perimeter: perimeter,
      areaSqM: areaSqM
    };
  }

  function readElevationFromLegend(map) {
    var minEle = 735;
    var maxEle = 765;
    if (!map || !map.getContainer) return { minEle: minEle, maxEle: maxEle };
    var legendEl = map.getContainer().querySelector('.elevation-legend-widget-container');
    if (legendEl) {
      var matches = (legendEl.innerText || '').match(/(\d+)\s*m/g);
      if (matches && matches.length >= 2) {
        maxEle = parseInt(matches[0], 10);
        minEle = parseInt(matches[matches.length - 1], 10);
      }
    }
    return { minEle: minEle, maxEle: maxEle };
  }

  function buildExportAlerts(ctx, map) {
    var items = [];
    if (!ctx.uniquePts || ctx.uniquePts.length < 3) {
      items.push({
        id: 'a4-no-polygon',
        type: 'warn',
        title: 'Chưa xác định đa giác ranh giới trang trại',
        message: 'Bản vẽ A4 sẽ hiển thị khung bản đồ nền. Hãy chọn một trang trại có ranh giới hợp lệ để đo mốc A–Z và chu vi.',
        details: 'farm=' + ctx.farmName + ', vertices=' + (ctx.uniquePts ? ctx.uniquePts.length : 0)
      });
    } else {
      items.push({
        id: 'a4-boundary-ready',
        type: 'mint',
        title: 'Ranh giới & địa hình sẵn sàng xuất A4',
        message: 'Đã nạp ' + ctx.uniquePts.length + ' mốc ranh giới, chu vi ' + ctx.perimeter.toLocaleString('vi-VN') + ' m, diện tích ' + ctx.areaSqM.toLocaleString('vi-VN') + ' m².',
        details: 'Cao độ: ' + ctx.minEle + ' m – ' + ctx.maxEle + ' m (Δ ' + (ctx.maxEle - ctx.minEle) + ' m)'
      });
    }
    if (map && map._lastTerrainStatus && map._lastTerrainStatus.type === 'warn') {
      items.push(map._lastTerrainStatus);
    }
    return items;
  }

  root.PBAdminGisExportA4Context = {
    resolveFarmContext: resolveFarmContext,
    computeEdgeMetrics: computeEdgeMetrics,
    readElevationFromLegend: readElevationFromLegend,
    buildExportAlerts: buildExportAlerts
  };
})(typeof window !== 'undefined' ? window : globalThis);
