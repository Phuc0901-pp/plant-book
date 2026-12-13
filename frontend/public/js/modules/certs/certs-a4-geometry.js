(function (root) {
  function resolveFarmContext(map) {
    let farmName = 'Nông Trại Cây Trồng';
    let ownerName = 'Khách Hàng Tanbao';
    const performerName = 'Kỹ sư Tanbao Corp';
    let farmCoords = [];
    let areaSqM = 0;
    const plantCount = 1;

    const p = root.PBCertsHelpers ? root.PBCertsHelpers.getPlantData() : root.currentPlantData;
    if (p) {
      if (p.name) farmName = p.name;
      if (p.farm_name) farmName = p.farm_name;
      if (p.farm && p.farm.name) farmName = p.farm.name;
      if (p.owner_name) ownerName = p.owner_name;
      if (p.farm && p.farm.owner_name) ownerName = p.farm.owner_name;
      if (p.farm && p.farm.area) areaSqM = Math.round(parseFloat(p.farm.area));
      if (p.farm_boundary && p.farm_boundary.coordinates) {
        farmCoords = p.farm_boundary.coordinates[0];
      }
    }

    if (farmCoords.length === 0 && map.getStyle()) {
      const layers = (map.getStyle().layers || []).filter(l => l.id.includes('farm') || l.id.includes('polygon') || (l.type === 'fill' && !l.id.includes('mapbox')));
      layers.forEach(layer => {
        try {
          map.queryRenderedFeatures({ layers: [layer.id] }).forEach(f => {
            if (f.geometry && f.geometry.type === 'Polygon' && farmCoords.length === 0) farmCoords = f.geometry.coordinates[0];
          });
        } catch (_) {}
      });
    }
    return { farmName, ownerName, performerName, farmCoords, areaSqM, plantCount };
  }

  function getMajorAxisBearing(coords) {
    if (!coords || coords.length < 2) return 0;
    let maxDistSq = 0;
    let pA = coords[0];
    let pB = coords[1];
    for (let i = 0; i < coords.length; i++) {
      for (let j = i + 1; j < coords.length; j++) {
        const dx = coords[j][0] - coords[i][0];
        const dy = coords[j][1] - coords[i][1];
        const d2 = dx * dx + dy * dy;
        if (d2 > maxDistSq) { maxDistSq = d2; pA = coords[i]; pB = coords[j]; }
      }
    }
    const rad = Math.PI / 180;
    const lat1 = pA[1] * rad;
    const lat2 = pB[1] * rad;
    const dLng = (pB[0] - pA[0]) * rad;
    const y = Math.sin(dLng) * Math.cos(lat2);
    const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
    return ((Math.atan2(y, x) * (180 / Math.PI)) + 360) % 360;
  }

  function captureUprightMapImage(map, farmCoords) {
    const oldCenter = map.getCenter();
    const oldZoom = map.getZoom();
    const oldBearing = map.getBearing();
    const oldPitch = map.getPitch();
    if (farmCoords && farmCoords.length >= 3 && typeof mapboxgl !== 'undefined') {
      const bounds = new mapboxgl.LngLatBounds();
      farmCoords.forEach(c => bounds.extend(c));
      try {
        map.fitBounds(bounds, { padding: { top: 50, bottom: 50, left: 50, right: 50 }, bearing: getMajorAxisBearing(farmCoords), pitch: 0, animate: false });
      } catch (_) {}
    }
    let mapImageDataUrl = '';
    try { mapImageDataUrl = map.getCanvas().toDataURL('image/png'); } catch (err) { console.warn('Cảnh báo chụp ảnh bản đồ:', err); }
    try { map.jumpTo({ center: oldCenter, zoom: oldZoom, bearing: oldBearing, pitch: oldPitch }); } catch (_) {}
    return mapImageDataUrl;
  }

  function getDistMeters(p1, p2) {
    const R = 6371000;
    const rad = Math.PI / 180;
    const dLat = (p2[1] - p1[1]) * rad;
    const dLng = (p2[0] - p1[0]) * rad;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(p1[1] * rad) * Math.cos(p2[1] * rad) * Math.sin(dLng / 2) ** 2;
    return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
  }

  function computeBoundaryMetrics(farmCoords, initialAreaSqM) {
    let edgeRowsHtml = '';
    let perimeter = 0;
    let areaSqM = initialAreaSqM;
    if (farmCoords && farmCoords.length >= 3) {
      for (let i = 0; i < farmCoords.length - 1; i++) {
        const len = getDistMeters(farmCoords[i], farmCoords[i + 1]);
        perimeter += len;
        edgeRowsHtml += `<tr style="border-bottom:1px solid #e2e8f0;"><td style="padding:4px; font-weight:600;">Cạnh ${i + 1} - ${i + 2}</td><td style="padding:4px; text-align:right; font-weight:700; color:#15803d;">${len.toLocaleString('vi-VN')} m</td></tr>`;
      }
      if (!areaSqM) {
        const rad = Math.PI / 180;
        const R = 6371000;
        let accArea = 0;
        for (let i = 0; i < farmCoords.length - 1; i++) {
          const p1 = farmCoords[i];
          const p2 = farmCoords[i + 1];
          accArea += (p2[0] - p1[0]) * rad * (2 + Math.sin(p1[1] * rad) + Math.sin(p2[1] * rad));
        }
        areaSqM = Math.round(Math.abs(accArea * R * R / 2));
      }
    } else {
      edgeRowsHtml = '<tr><td colspan="2" style="padding:6px; text-align:center; color:#94a3b8; font-style:italic;">Chưa có dữ liệu ranh giới trang trại</td></tr>';
    }
    return { edgeRowsHtml, perimeter, areaSqM };
  }

  function computeScaleAndElevation(map) {
    const center = map.getCenter();
    const zoom = map.getZoom();
    const mPerPx = (156543.03392 * Math.cos(center.lat * Math.PI / 180)) / Math.pow(2, zoom);
    const scaleRatio = Math.round(mPerPx / 0.000264583);
    const scaleText = `1 : ${scaleRatio.toLocaleString('vi-VN')}`;
    const exportDate = new Date().toLocaleDateString('vi-VN');

    let contourInterval = 2.5 - (zoom - 16.0) * 0.5;
    contourInterval = Math.max(0.5, Math.min(10.0, contourInterval));
    contourInterval = Math.round(contourInterval * 2) / 2;

    let minEle = 735;
    let maxEle = 765;
    const legendEl = map.getContainer().querySelector('.elevation-legend-widget-container');
    if (legendEl) {
      const matches = legendEl.innerText.match(/(\d+)\s*m/g);
      if (matches && matches.length >= 2) {
        maxEle = parseInt(matches[0], 10);
        minEle = parseInt(matches[matches.length - 1], 10);
      }
    }

    return { scaleText, exportDate, contourInterval, minEle, maxEle };
  }

  root.PBCertsA4Geometry = {
    resolveFarmContext: resolveFarmContext,
    captureUprightMapImage: captureUprightMapImage,
    computeBoundaryMetrics: computeBoundaryMetrics,
    computeScaleAndElevation: computeScaleAndElevation
  };
})(typeof window !== 'undefined' ? window : globalThis);
