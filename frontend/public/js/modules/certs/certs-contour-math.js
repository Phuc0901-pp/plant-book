(function (root) {
  function getContourColorRamp() {
    return [
      'interpolate', ['linear'], ['get', 'ele'],
      0, '#1d4ed8', 100, '#0284c7', 300, '#06b6d4', 450, '#10b981',
      490, '#22c55e', 500, '#84cc16', 504, '#eab308', 508, '#f97316',
      512, '#ef4444', 800, '#dc2626', 1500, '#991b1b'
    ];
  }

  function smoothGrid(rawGrid, passes) {
    const ny = rawGrid.length;
    const nx = rawGrid[0].length;
    let current = rawGrid;
    const totalPasses = passes == null ? 2 : passes;

    for (let p = 0; p < totalPasses; p++) {
      const next = Array.from({ length: ny }, () => new Float64Array(nx));
      for (let r = 0; r < ny; r++) {
        for (let c = 0; c < nx; c++) {
          let sum = 0;
          let weightSum = 0;
          for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
              const nr = r + dr;
              const nc = c + dc;
              if (nr >= 0 && nr < ny && nc >= 0 && nc < nx) {
                const w = (dr === 0 && dc === 0) ? 4 : ((dr === 0 || dc === 0) ? 2 : 1);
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

  function interp(pA, pB, vA, vB, val) {
    if (Math.abs(vB - vA) < 1e-6) return pA;
    const t = (val - vA) / (vB - vA);
    return [pA[0] + t * (pB[0] - pA[0]), pA[1] + t * (pB[1] - pA[1])];
  }

  function appendCellSegments(segments, code, p0, p1, p2, p3, v0, v1, v2, v3, th) {
    const e0 = interp(p0, p1, v0, v1, th);
    const e1 = interp(p1, p2, v1, v2, th);
    const e2 = interp(p3, p2, v3, v2, th);
    const e3 = interp(p0, p3, v0, v3, th);

    switch (code) {
      case 1: case 14: segments.push([e3, e0]); break;
      case 2: case 13: segments.push([e0, e1]); break;
      case 3: case 12: segments.push([e3, e1]); break;
      case 4: case 11: segments.push([e1, e2]); break;
      case 5: segments.push([e3, e2]); segments.push([e0, e1]); break;
      case 6: case 9: segments.push([e0, e2]); break;
      case 7: case 8: segments.push([e3, e2]); break;
      case 10: segments.push([e3, e0]); segments.push([e1, e2]); break;
    }
  }

  function buildContourFeatures(grid, bbox, minEle, maxEle, interval, eleOffset) {
    const ny = grid.length;
    const nx = grid[0].length;
    const dx = (bbox.east - bbox.west) / (nx - 1);
    const dy = (bbox.north - bbox.south) / (ny - 1);
    const startLevel = Math.ceil(minEle / interval) * interval;
    const endLevel = Math.floor(maxEle / interval) * interval;
    const features = [];

    for (let threshold = startLevel; threshold <= endLevel + 1e-5; threshold += interval) {
      const roundedThreshold = Math.round(threshold * 10) / 10;
      const displayEle = Math.round((roundedThreshold - eleOffset) * 10) / 10;
      const segments = [];

      for (let r = 0; r < ny - 1; r++) {
        const lat0 = bbox.south + r * dy;
        const lat1 = bbox.south + (r + 1) * dy;

        for (let c = 0; c < nx - 1; c++) {
          const lng0 = bbox.west + c * dx;
          const lng1 = bbox.west + (c + 1) * dx;
          const v0 = grid[r][c];
          const v1 = grid[r][c + 1];
          const v2 = grid[r + 1][c + 1];
          const v3 = grid[r + 1][c];

          const code = (v0 >= roundedThreshold ? 1 : 0) |
                       (v1 >= roundedThreshold ? 2 : 0) |
                       (v2 >= roundedThreshold ? 4 : 0) |
                       (v3 >= roundedThreshold ? 8 : 0);
          if (code === 0 || code === 15) continue;

          appendCellSegments(
            segments, code,
            [lng0, lat0], [lng1, lat0], [lng1, lat1], [lng0, lat1],
            v0, v1, v2, v3, roundedThreshold
          );
        }
      }

      if (segments.length > 0) {
        features.push({
          type: 'Feature',
          properties: { ele: displayEle, rawEle: roundedThreshold },
          geometry: { type: 'MultiLineString', coordinates: segments }
        });
      }
    }

    return { type: 'FeatureCollection', features: features };
  }

  root.PBCertsContourMath = {
    getContourColorRamp: getContourColorRamp,
    smoothGrid: smoothGrid,
    buildContourFeatures: buildContourFeatures
  };
})(typeof window !== 'undefined' ? window : globalThis);
