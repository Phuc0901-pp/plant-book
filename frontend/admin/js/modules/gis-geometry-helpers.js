(function () {
  const CUSTOMER_PALETTE = [
    '#10b981', '#3b82f6', '#f59e0b', '#8b5cf6',
    '#ec4899', '#06b6d4', '#ef4444', '#84cc16',
  ];

  function unwrapRing(rawCoords) {
    let coords = [];
    try {
      coords = typeof rawCoords === 'string' ? JSON.parse(rawCoords) : (rawCoords || []);
    } catch (_) { return []; }
    while (Array.isArray(coords) && coords.length > 0 && Array.isArray(coords[0]) && Array.isArray(coords[0][0])) {
      coords = coords[0];
    }
    return Array.isArray(coords) ? coords : [];
  }

  function sanitizeCoordinates(rawCoords) {
    const coords = unwrapRing(rawCoords);
    const validPts = [];
    coords.forEach((pt) => {
      if (Array.isArray(pt) && pt.length >= 2) {
        const v1 = parseFloat(pt[0]);
        const v2 = parseFloat(pt[1]);
        if (!isNaN(v1) && !isNaN(v2)) {
          validPts.push([v1 > 50 ? v1 : v2, v2 < 50 ? v2 : v1]);
        }
      }
    });
    return validPts;
  }

  function getFarmPolygonGeoJson(farm) {
    if (!farm) return null;
    const validRing = sanitizeCoordinates(farm.polygon_coordinates);
    if (validRing.length < 3) return null;
    if (validRing[0][0] !== validRing[validRing.length - 1][0] ||
        validRing[0][1] !== validRing[validRing.length - 1][1]) {
      validRing.push(validRing[0]);
    }
    return validRing;
  }

  function getFarmExactGpsCenter(farm, plants) {
    if (!farm) return null;
    const pts = sanitizeCoordinates(farm.polygon_coordinates);
    if (pts.length > 0) {
      let sumLng = 0; let sumLat = 0;
      pts.forEach(([lng, lat]) => { sumLng += lng; sumLat += lat; });
      return [sumLng / pts.length, sumLat / pts.length];
    }
    if (farm.latitude && farm.longitude) {
      const v1 = parseFloat(farm.longitude);
      const v2 = parseFloat(farm.latitude);
      if (!isNaN(v1) && !isNaN(v2)) return [v1 > 50 ? v1 : v2, v2 < 50 ? v2 : v1];
    }
    const farmPlants = (plants || []).filter((p) => p.farm_id === farm.id && p.latitude && p.longitude);
    if (farmPlants.length > 0) {
      let sumLng = 0; let sumLat = 0; let count = 0;
      farmPlants.forEach((p) => {
        const v1 = parseFloat(p.longitude);
        const v2 = parseFloat(p.latitude);
        if (!isNaN(v1) && !isNaN(v2)) {
          sumLng += v1 > 50 ? v1 : v2;
          sumLat += v2 < 50 ? v2 : v1;
          count++;
        }
      });
      if (count > 0) return [sumLng / count, sumLat / count];
    }
    return null;
  }

  function getDist(p1, p2) {
    if (!p1 || !p2) return 0;
    const R = 6371000;
    const rad = Math.PI / 180;
    const dLat = (p2[1] - p1[1]) * rad;
    const dLng = (p2[0] - p1[0]) * rad;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(p1[1] * rad) * Math.cos(p2[1] * rad) *
              Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
  }

  function getShortTreeCode(treeCode, plantId) {
    const code = String(treeCode || plantId || '').trim();
    if (!code) return '';
    const match = code.match(/(\d+)$/);
    return match ? String(parseInt(match[1], 10)) : code;
  }

  function getCustomerColor(userId) {
    if (!userId) return '#10b981';
    const idNum = parseInt(userId, 10);
    if (isNaN(idNum)) return '#10b981';
    return CUSTOMER_PALETTE[Math.abs(idNum) % CUSTOMER_PALETTE.length];
  }

  function sortPlantsNaturally(plants) {
    if (!Array.isArray(plants)) return [];
    return [...plants].sort((a, b) => {
      const codeA = String(a.tree_code || a.id || '').trim();
      const codeB = String(b.tree_code || b.id || '').trim();
      const cmp = codeA.localeCompare(codeB, 'vi', { numeric: true, sensitivity: 'base' });
      return cmp !== 0 ? cmp : ((Number(a.id) || 0) - (Number(b.id) || 0));
    });
  }

  window.PBAdminGisGeom = {
    CUSTOMER_PALETTE,
    sanitizeCoordinates,
    getFarmPolygonGeoJson,
    getFarmExactGpsCenter,
    getDist,
    getShortTreeCode,
    getCustomerColor,
    sortPlantsNaturally,
  };
})();
