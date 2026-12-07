(function (root) {
  'use strict';
  const EARTH_RADIUS_M = 6378137;
  const MEAN_EARTH_RADIUS_M = 6371008.8;
  const rad = (deg) => (Number(deg) * Math.PI) / 180;

  function extractCoord(input) {
    if (Array.isArray(input)) return input;
    if (input && input.geometry && Array.isArray(input.geometry.coordinates)) {
      return input.geometry.coordinates;
    }
    if (input && Array.isArray(input.coordinates)) return input.coordinates;
    return [0, 0];
  }

  function ringArea(coords) {
    if (!Array.isArray(coords) || coords.length <= 2) return 0;
    const len = coords.length;
    let total = 0;
    for (let i = 0; i < len; i++) {
      let lowerIdx, middleIdx, upperIdx;
      if (i === len - 3) {
        lowerIdx = len - 3; middleIdx = len - 2; upperIdx = len - 1;
      } else if (i === len - 2) {
        lowerIdx = len - 2; middleIdx = len - 1; upperIdx = 0;
      } else if (i === len - 1) {
        lowerIdx = len - 1; middleIdx = 0; upperIdx = 1;
      } else {
        lowerIdx = i; middleIdx = i + 1; upperIdx = i + 2;
      }
      total += (rad(coords[upperIdx][0]) - rad(coords[lowerIdx][0])) * Math.sin(rad(coords[middleIdx][1]));
    }
    return Math.abs((total * EARTH_RADIUS_M * EARTH_RADIUS_M) / 2);
  }

  function polygonArea(rings) {
    if (!Array.isArray(rings) || rings.length === 0) return 0;
    let total = ringArea(rings[0]);
    for (let i = 1; i < rings.length; i++) {
      total -= ringArea(rings[i]);
    }
    return Math.max(0, total);
  }

  function geometryArea(geom) {
    if (!geom) return 0;
    switch (geom.type) {
      case 'Polygon':
        return polygonArea(geom.coordinates);
      case 'MultiPolygon':
        return (geom.coordinates || []).reduce((sum, poly) => sum + polygonArea(poly), 0);
      case 'GeometryCollection':
        return (geom.geometries || []).reduce((sum, g) => sum + geometryArea(g), 0);
      default:
        return 0;
    }
  }

  const turfLite = {
    point(coordinates, properties) {
      return {
        type: 'Feature',
        properties: properties ? Object.assign({}, properties) : {},
        geometry: { type: 'Point', coordinates: coordinates }
      };
    },
    polygon(coordinates, properties) {
      return {
        type: 'Feature',
        properties: properties ? Object.assign({}, properties) : {},
        geometry: { type: 'Polygon', coordinates: coordinates }
      };
    },
    area(geojson) {
      if (!geojson) return 0;
      if (geojson.type === 'FeatureCollection') {
        return (geojson.features || []).reduce((sum, f) => sum + turfLite.area(f), 0);
      }
      if (geojson.type === 'Feature') {
        return geometryArea(geojson.geometry);
      }
      return geometryArea(geojson);
    },
    distance(from, to, options) {
      const c1 = extractCoord(from);
      const c2 = extractCoord(to);
      const dLat = rad(c2[1] - c1[1]);
      const dLon = rad(c2[0] - c1[0]);
      const lat1 = rad(c1[1]);
      const lat2 = rad(c2[1]);
      const a = Math.pow(Math.sin(dLat / 2), 2) +
        Math.pow(Math.sin(dLon / 2), 2) * Math.cos(lat1) * Math.cos(lat2);
      const meters = MEAN_EARTH_RADIUS_M * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      const units = (options && options.units) || 'kilometers';
      if (units === 'meters' || units === 'metres') return meters;
      if (units === 'kilometers' || units === 'kilometres') return meters / 1000;
      return meters / 1000;
    }
  };

  root.turf = turfLite;
})(typeof window !== 'undefined' ? window : globalThis);
