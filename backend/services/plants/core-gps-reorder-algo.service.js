function projectPlantsToPrincipalAxes(gpsPlants) {
  const N = gpsPlants.length;
  let meanLat = 0;
  let meanLng = 0;
  gpsPlants.forEach(p => {
    meanLat += parseFloat(p.latitude);
    meanLng += parseFloat(p.longitude);
  });
  meanLat /= N;
  meanLng /= N;

  let cxx = 0;
  let cyy = 0;
  let cxy = 0;
  gpsPlants.forEach(p => {
    const dy = parseFloat(p.latitude) - meanLat;
    const dx = (parseFloat(p.longitude) - meanLng) * Math.cos(meanLat * Math.PI / 180);
    cxx += dx * dx;
    cyy += dy * dy;
    cxy += dx * dy;
  });

  const theta = 0.5 * Math.atan2(2 * cxy, cyy - cxx);

  gpsPlants.forEach(p => {
    const dy = parseFloat(p.latitude) - meanLat;
    const dx = (parseFloat(p.longitude) - meanLng) * Math.cos(meanLat * Math.PI / 180);
    p._rawLat = parseFloat(p.latitude);
    p._rawLng = parseFloat(p.longitude);
    p._u = dy * Math.cos(theta) + dx * Math.sin(theta);
    p._v = -dy * Math.sin(theta) + dx * Math.cos(theta);
  });

  let latCorr = 0;
  gpsPlants.forEach(p => { latCorr += p._u * (p._rawLat - meanLat); });
  if (latCorr < 0) gpsPlants.forEach(p => { p._u = -p._u; });

  let lngCorr = 0;
  gpsPlants.forEach(p => { lngCorr += p._v * (p._rawLng - meanLng); });
  if (lngCorr < 0) gpsPlants.forEach(p => { p._v = -p._v; });
}

function sortPlantsByGpsGeometry(gpsPlants, orderMode) {
  projectPlantsToPrincipalAxes(gpsPlants);
  const N = gpsPlants.length;

  if (orderMode === 'by_columns') {
    const vVals = gpsPlants.map(p => p._v).sort((a, b) => a - b);
    const vRange = vVals[vVals.length - 1] - vVals[0];
    gpsPlants.sort((a, b) => {
      if (Math.abs(a._v - b._v) > (vRange > 0 ? vRange * 0.25 : 0.00005)) {
        return a._v - b._v;
      }
      return b._u - a._u;
    });
  } else if (orderMode === 'snake') {
    const uVals = gpsPlants.map(p => p._u).sort((a, b) => b - a);
    const uRange = uVals[0] - uVals[uVals.length - 1];
    const rowStep = uRange > 0 ? (uRange / (N > 10 ? Math.min(Math.floor(N / 2), 40) : N)) : 0.0001;

    const rows = [];
    const sortedByU = [...gpsPlants].sort((a, b) => b._u - a._u);
    sortedByU.forEach(p => {
      let placed = false;
      for (const r of rows) {
        if (Math.abs(r.meanU - p._u) <= rowStep * 0.8) {
          r.plants.push(p);
          r.meanU = r.plants.reduce((sum, item) => sum + item._u, 0) / r.plants.length;
          placed = true;
          break;
        }
      }
      if (!placed) rows.push({ meanU: p._u, plants: [p] });
    });

    rows.sort((a, b) => b.meanU - a.meanU);
    const snakeSorted = [];
    rows.forEach((r, idx) => {
      if (idx % 2 === 0) r.plants.sort((a, b) => a._v - b._v);
      else r.plants.sort((a, b) => b._v - a._v);
      snakeSorted.push(...r.plants);
    });
    gpsPlants.length = 0;
    gpsPlants.push(...snakeSorted);
  } else {
    const uVals = gpsPlants.map(p => p._u).sort((a, b) => b - a);
    const uRange = (uVals[0] || 0) - (uVals[uVals.length - 1] || 0);
    const rowBand = uRange > 0 ? (uRange / (N > 4 ? Math.max(Math.floor(N / 2.2), 1) : N)) * 0.7 : 0.00003;

    gpsPlants.sort((a, b) => {
      if (Math.abs(a._u - b._u) < rowBand) return a._v - b._v;
      return b._u - a._u;
    });
  }
}

function formatReorderNumber(num, padDigits) {
  const s = String(num);
  return padDigits > 0 ? s.padStart(padDigits, '0') : s;
}

function buildReorderedList(gpsPlants, prefix, startNumber, padDigits) {
  const reorderedList = [];
  let currentNum = parseInt(startNumber) || 1;

  for (const plant of gpsPlants) {
    const newCode = `${prefix}${formatReorderNumber(currentNum, padDigits)}`;
    reorderedList.push({
      id: plant.id,
      old_tree_code: plant.tree_code || String(plant.id),
      new_tree_code: newCode,
      nfc_uid: plant.nfc_uid,
      latitude: plant.latitude,
      longitude: plant.longitude,
      location: plant.location
    });
    currentNum++;
  }
  return reorderedList;
}

module.exports = {
  sortPlantsByGpsGeometry,
  formatReorderNumber,
  buildReorderedList
};
