(function (root) {
  function addFarmPolygonLayer(targetMap, prefix, farmCoords) {
    if (!farmCoords || farmCoords.length < 3) return;
    var polyCoords = farmCoords.slice();
    var last = polyCoords.length - 1;
    if (polyCoords[0][0] !== polyCoords[last][0] || polyCoords[0][1] !== polyCoords[last][1]) {
      polyCoords.push(polyCoords[0]);
    }
    var srcId = prefix + '-farm-polygon-src';
    targetMap.addSource(srcId, {
      type: 'geojson',
      data: { type: 'Feature', geometry: { type: 'Polygon', coordinates: [polyCoords] } }
    });
    targetMap.addLayer({
      id: prefix + '-farm-polygon-fill',
      type: 'fill',
      source: srcId,
      paint: { 'fill-color': '#10b981', 'fill-opacity': prefix === 'a4' ? 0.22 : 0.25 }
    });
    targetMap.addLayer({
      id: prefix + '-farm-polygon-line',
      type: 'line',
      source: srcId,
      paint: { 'line-color': '#10b981', 'line-width': 2.5 }
    });
  }

  function addA4Markers(a4Map, uniquePts, utils) {
    uniquePts.forEach(function (pt, idx) {
      var vLabel = utils.getVertexLabel(idx);
      var el = document.createElement('div');
      el.className = 'a4-vertex-badge';
      el.style.cssText = 'background:#ef4444;color:#fff;width:22px;height:22px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:900;border:2px solid #fff;box-shadow:0 3px 8px rgba(0,0,0,0.5);user-select:none;pointer-events:none;transform:translate(-50%,-50%);';
      el.textContent = vLabel;
      new root.mapboxgl.Marker({ element: el, anchor: 'center' }).setLngLat(pt).addTo(a4Map);
    });

    for (var i = 0; i < uniquePts.length; i++) {
      var p1 = uniquePts[i];
      var p2 = uniquePts[(i + 1) % uniquePts.length];
      var len = utils.calcDist(p1, p2);
      var midLng = (p1[0] + p2[0]) / 2;
      var midLat = (p1[1] + p2[1]) / 2;
      var v1 = utils.getVertexLabel(i);
      var v2 = utils.getVertexLabel((i + 1) % uniquePts.length);
      var edgeEl = document.createElement('div');
      edgeEl.className = 'a4-edge-badge tabular-nums';
      edgeEl.style.cssText = 'background:rgba(15,23,42,0.92);color:#38bdf8;font-size:10px;font-weight:800;padding:2px 7px;border-radius:10px;border:1px solid #0284c7;box-shadow:0 3px 8px rgba(0,0,0,0.4);white-space:nowrap;pointer-events:none;user-select:none;transform:translate(-50%,-50%);display:inline-flex;align-items:center;gap:3px;';
      edgeEl.innerHTML = '<i data-lucide="ruler" class="lucide-xs" style="color:#38bdf8;"></i> <strong>' + utils.esc(v1 + v2) + '</strong>: ' + len.toLocaleString('vi-VN') + ' m';
      new root.mapboxgl.Marker({ element: edgeEl, anchor: 'center' }).setLngLat([midLng, midLat]).addTo(a4Map);
    }
    if (typeof utils.refreshIcons === 'function') utils.refreshIcons();
  }

  function bindMainZoomButtons(a4Map, uniquePts) {
    var btnIn = document.getElementById('btn-a4-main-zoom-in');
    var btnOut = document.getElementById('btn-a4-main-zoom-out');
    var btnReset = document.getElementById('btn-a4-main-zoom-reset');
    if (btnIn) {
      btnIn.addEventListener('click', function (e) {
        e.stopPropagation();
        if (a4Map) a4Map.zoomIn({ duration: 300 });
      });
    }
    if (btnOut) {
      btnOut.addEventListener('click', function (e) {
        e.stopPropagation();
        if (a4Map) a4Map.zoomOut({ duration: 300 });
      });
    }
    if (btnReset) {
      btnReset.addEventListener('click', function (e) {
        e.stopPropagation();
        if (a4Map && uniquePts && uniquePts.length >= 3) {
          var bounds = new root.mapboxgl.LngLatBounds();
          uniquePts.forEach(function (pt) { bounds.extend(pt); });
          a4Map.fitBounds(bounds, { padding: 45, duration: 500 });
        }
      });
    }
  }

  function initA4MapInstances(parentMap, ctx, addContoursFn) {
    var utils = root.PBAdminGisExportUtils || {};
    var a4Map = null;
    var a4CutoutMap = null;
    var uniquePts = ctx.uniquePts || [];
    var farmCoords = ctx.farmCoords || [];

    try {
      a4Map = new root.mapboxgl.Map({
        container: 'a4-live-map-viewport',
        style: 'mapbox://styles/mapbox/satellite-streets-v12',
        preserveDrawingBuffer: true,
        renderWorldCopies: false,
        attributionControl: false
      });
      a4Map.on('load', function () {
        if (uniquePts.length >= 3) {
          var bounds = new root.mapboxgl.LngLatBounds();
          uniquePts.forEach(function (pt) { bounds.extend(pt); });
          a4Map.fitBounds(bounds, { padding: 45, animate: false });
        }
        addFarmPolygonLayer(a4Map, 'a4', farmCoords);
        if (typeof addContoursFn === 'function') {
          addContoursFn(a4Map, { defaultVisible: true, showControl: false, farmCoords: farmCoords });
        }
        addA4Markers(a4Map, uniquePts, utils);
      });
    } catch (e) {
      console.warn('Lỗi khởi tạo live A4 Mapbox map:', e);
    }

    var cutoutContainer = document.getElementById('a4-cutout-map-container');
    if (cutoutContainer && uniquePts.length > 0) {
      try {
        var baseZoom = (parentMap && parentMap.getZoom ? parentMap.getZoom() : 15) || 15;
        a4CutoutMap = new root.mapboxgl.Map({
          container: 'a4-cutout-map-container',
          style: 'mapbox://styles/mapbox/satellite-streets-v12',
          center: uniquePts[0],
          zoom: Math.max(baseZoom + 2.5, 17.5),
          preserveDrawingBuffer: true,
          renderWorldCopies: false,
          interactive: true,
          attributionControl: false
        });
        a4CutoutMap.on('load', function () {
          addFarmPolygonLayer(a4CutoutMap, 'a4-cutout', farmCoords);
          if (typeof addContoursFn === 'function') {
            addContoursFn(a4CutoutMap, { defaultVisible: true, showControl: false, farmCoords: farmCoords });
          }
          var vA = document.createElement('div');
          vA.style.cssText = 'background:#ef4444;color:#fff;width:20px;height:20px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:900;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.5);transform:translate(-50%,-50%);';
          vA.textContent = 'A';
          new root.mapboxgl.Marker({ element: vA, anchor: 'center' }).setLngLat(uniquePts[0]).addTo(a4CutoutMap);
        });
      } catch (_) {}
    }

    bindMainZoomButtons(a4Map, uniquePts);
    return { a4Map: a4Map, a4CutoutMap: a4CutoutMap };
  }

  root.PBAdminGisExportA4Maps = {
    initA4MapInstances: initA4MapInstances
  };
})(typeof window !== 'undefined' ? window : globalThis);
