(function (root) {
  function getVertexLabel(idx) {
    var label = '';
    var n = idx;
    while (n >= 0) {
      label = String.fromCharCode((n % 26) + 65) + label;
      n = Math.floor(n / 26) - 1;
    }
    return label;
  }

  function renderFarmDimensions(farm, gMap, existingMarkers, deps) {
    (existingMarkers || []).forEach(function (m) {
      try { m.remove(); } catch (_) {}
    });
    var nextMarkers = [];
    if (!farm || !gMap) return nextMarkers;

    var esc = (deps && deps.esc) || (root.PBAdminGisUx ? root.PBAdminGisUx.defaultEsc : function (v) { return String(v || ''); });
    var mapboxgl = deps && deps.mapboxgl ? deps.mapboxgl : root.mapboxgl;
    var turf = deps && deps.turf ? deps.turf : root.turf;

    var coords = [];
    try {
      coords = typeof farm.polygon_coordinates === 'string' ? JSON.parse(farm.polygon_coordinates) : farm.polygon_coordinates;
    } catch (_) {}
    if (!coords || !Array.isArray(coords) || coords.length < 3) return nextMarkers;

    var uniquePts = coords.slice();
    if (uniquePts.length > 3 &&
        uniquePts[0][0] === uniquePts[uniquePts.length - 1][0] &&
        uniquePts[0][1] === uniquePts[uniquePts.length - 1][1]) {
      uniquePts.pop();
    }

    var totalPerimeter = 0;
    var n = uniquePts.length;

    for (var i = 0; i < n; i++) {
      var pt1 = uniquePts[i];
      var pt2 = uniquePts[(i + 1) % n];
      if (!pt1 || !pt2 || pt1.length < 2 || pt2.length < 2) continue;

      var lengthMeters = turf.distance(turf.point(pt1), turf.point(pt2), { units: 'meters' });
      totalPerimeter += lengthMeters;
      if (lengthMeters < 0.2) continue;

      var vStart = getVertexLabel(i);
      var vEnd = getVertexLabel((i + 1) % n);
      var segName = vStart + vEnd;

      var cornerBadgeEl = document.createElement('div');
      cornerBadgeEl.className = 'farm-corner-badge tabular-nums';
      cornerBadgeEl.style.cssText = 'background:#ef4444;color:#ffffff;width:22px;height:22px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:900;border:2px solid #ffffff;box-shadow:0 4px 10px rgba(0,0,0,0.5);user-select:none;pointer-events:none;transform:translate(-50%,-50%);';
      cornerBadgeEl.textContent = vStart;

      nextMarkers.push(new mapboxgl.Marker({ element: cornerBadgeEl, anchor: 'center' }).setLngLat(pt1).addTo(gMap));

      if (i !== n - 1) {
        var midLng = (pt1[0] + pt2[0]) / 2;
        var midLat = (pt1[1] + pt2[1]) / 2;
        var formattedLength = lengthMeters >= 1000 ? (lengthMeters / 1000).toFixed(2) + ' km' : lengthMeters.toFixed(1) + ' m';

        var edgeBadgeEl = document.createElement('div');
        edgeBadgeEl.className = 'farm-edge-badge tabular-nums';
        edgeBadgeEl.style.cssText = 'background:rgba(15,23,42,0.92);color:#38bdf8;font-size:11px;font-weight:800;padding:3px 9px;border-radius:12px;border:1.5px solid #0284c7;box-shadow:0 4px 12px rgba(0,0,0,0.4);white-space:nowrap;pointer-events:none;user-select:none;transform:translate(-50%,-50%);display:inline-flex;align-items:center;gap:4px;';
        edgeBadgeEl.innerHTML = '<i data-lucide="ruler" class="lucide-xs" style="color:#38bdf8;"></i> <strong>' + segName + '</strong>: ' + formattedLength;

        nextMarkers.push(new mapboxgl.Marker({ element: edgeBadgeEl, anchor: 'center' }).setLngLat([midLng, midLat]).addTo(gMap));
      }
    }

    var sumLng = 0, sumLat = 0;
    coords.forEach(function (pt) { sumLng += pt[0]; sumLat += pt[1]; });
    var centerLng = sumLng / n;
    var centerLat = sumLat / n;

    var farmAreaM2 = parseFloat(farm.area || 0) || Math.round(turf.area(turf.polygon([[].concat(coords, [coords[0]])])));
    var farmAreaHa = (farmAreaM2 / 10000).toFixed(2);
    var formattedPerimeter = totalPerimeter >= 1000 ? (totalPerimeter / 1000).toFixed(2) + ' km' : totalPerimeter.toFixed(1) + ' m';

    var summaryBadgeEl = document.createElement('div');
    summaryBadgeEl.className = 'farm-summary-badge tabular-nums';
    summaryBadgeEl.style.cssText = 'background:linear-gradient(135deg,#065f46,#059669);color:#ffffff;font-size:12px;font-weight:800;padding:7px 16px;border-radius:20px;border:2px solid #ffffff;box-shadow:0 6px 20px rgba(0,0,0,0.45);white-space:nowrap;text-align:center;user-select:none;pointer-events:auto;';
    summaryBadgeEl.innerHTML =
      '<div style="font-size:13px; color:#fff; font-weight:900; display:flex; align-items:center; justify-content:center; gap:5px;"><i data-lucide="wheat" class="lucide-sm"></i> ' + esc(farm.name) + '</div>' +
      '<div style="font-size:11px; opacity:0.95; margin-top:3px; display:flex; align-items:center; justify-content:center; gap:6px;">' +
        '<span style="display:inline-flex; align-items:center; gap:4px;"><i data-lucide="scaling" class="lucide-xs"></i> Diện tích: <strong class="tabular-nums">' + Math.round(farmAreaM2).toLocaleString('vi-VN') + ' m² (' + farmAreaHa + ' ha)</strong></span>' +
        '<span style="opacity:0.5;">|</span>' +
        '<span style="display:inline-flex; align-items:center; gap:4px;"><i data-lucide="compass" class="lucide-xs"></i> Chu vi: <strong class="tabular-nums">' + formattedPerimeter + '</strong></span>' +
      '</div>';

    nextMarkers.push(new mapboxgl.Marker({ element: summaryBadgeEl, anchor: 'bottom' }).setLngLat([centerLng, centerLat]).addTo(gMap));
    if (root.lucide && typeof root.lucide.createIcons === 'function') root.lucide.createIcons();
    return nextMarkers;
  }

  root.PBAdminGisDimensions = {
    getVertexLabel: getVertexLabel,
    renderFarmDimensions: renderFarmDimensions
  };
})(typeof window !== 'undefined' ? window : globalThis);
