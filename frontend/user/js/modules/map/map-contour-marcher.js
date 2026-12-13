(function (root) {
  function ptKey(pt) {
    return pt[0].toFixed(7) + ',' + pt[1].toFixed(7);
  }

  function followChain(startKey, adj, used, stopKey) {
    var chain = [];
    var currKey = startKey;
    while (currKey !== stopKey) {
      var edges = adj.get(currKey) || [];
      var nextEdge = null;
      for (var j = 0; j < edges.length; j++) {
        if (!used[edges[j].idx]) {
          nextEdge = edges[j];
          break;
        }
      }
      if (!nextEdge) break;
      used[nextEdge.idx] = 1;
      chain.push(nextEdge.pt);
      currKey = nextEdge.key;
    }
    return { chain: chain, endKey: currKey };
  }

  function chaikinSmooth(rawPoly) {
    var isClosed = ptKey(rawPoly[0]) === ptKey(rawPoly[rawPoly.length - 1]) && rawPoly.length >= 4;
    var smoothed = isClosed ? rawPoly.slice(0, -1) : rawPoly.slice();
    for (var pass = 0; pass < 2; pass++) {
      var nextPts = [];
      if (isClosed) {
        var n = smoothed.length;
        for (var p = 0; p < n; p++) {
          var a = smoothed[p];
          var b = smoothed[(p + 1) % n];
          nextPts.push([0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]]);
          nextPts.push([0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]]);
        }
      } else {
        nextPts.push(smoothed[0]);
        for (var q = 0; q < smoothed.length - 1; q++) {
          var s = smoothed[q];
          var t = smoothed[q + 1];
          nextPts.push([0.75 * s[0] + 0.25 * t[0], 0.75 * s[1] + 0.25 * t[1]]);
          nextPts.push([0.25 * s[0] + 0.75 * t[0], 0.25 * s[1] + 0.75 * t[1]]);
        }
        nextPts.push(smoothed[smoothed.length - 1]);
      }
      smoothed = nextPts;
    }
    if (isClosed && smoothed.length > 0) smoothed.push(smoothed[0]);
    return smoothed;
  }

  function stitchAndSmoothSegments(segments) {
    if (!segments || segments.length === 0) return [];
    var adj = new Map();
    segments.forEach(function (seg, idx) {
      var kA = ptKey(seg[0]);
      var kB = ptKey(seg[1]);
      if (kA === kB) return;
      if (!adj.has(kA)) adj.set(kA, []);
      if (!adj.has(kB)) adj.set(kB, []);
      adj.get(kA).push({ idx: idx, pt: seg[1], key: kB });
      adj.get(kB).push({ idx: idx, pt: seg[0], key: kA });
    });
    var used = new Uint8Array(segments.length);
    var polylines = [];
    for (var i = 0; i < segments.length; i++) {
      if (used[i]) continue;
      var k0 = ptKey(segments[i][0]);
      var k1 = ptKey(segments[i][1]);
      used[i] = 1;
      if (k0 === k1) continue;
      var fwdRes = followChain(k1, adj, used, k0);
      var fwd = [segments[i][1]].concat(fwdRes.chain);
      var bwd = [segments[i][0]];
      if (fwdRes.endKey !== k0) {
        var bwdRes = followChain(k0, adj, used, null);
        bwd = bwd.concat(bwdRes.chain);
      }
      var rawPoly = bwd.reverse().concat(fwd);
      if (rawPoly.length < 3) continue;
      var smoothed = chaikinSmooth(rawPoly);
      if (smoothed.length >= 2) polylines.push(smoothed);
    }
    return polylines;
  }

  function interp(pA, pB, vA, vB, val) {
    if (Math.abs(vB - vA) < 1e-6) return pA;
    var t = (val - vA) / (vB - vA);
    return [pA[0] + t * (pB[0] - pA[0]), pA[1] + t * (pB[1] - pA[1])];
  }

  function extractContourFeatures(grid, bbox, dx, dy, nx, ny, minEle, maxEle, interval) {
    var startLevel = Math.ceil(minEle / interval) * interval;
    var endLevel = Math.floor(maxEle / interval) * interval;
    var features = [];
    for (var threshold = startLevel; threshold <= endLevel + 1e-5; threshold += interval) {
      var rt = Math.round(threshold * 10) / 10;
      var displayEle = Math.round(rt * 10) / 10;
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
          var code = (v0 >= rt ? 1 : 0) | (v1 >= rt ? 2 : 0) | (v2 >= rt ? 4 : 0) | (v3 >= rt ? 8 : 0);
          if (code === 0 || code === 15) continue;
          var p0 = [lng0, lat0], p1 = [lng1, lat0], p2 = [lng1, lat1], p3 = [lng0, lat1];
          var e0 = interp(p0, p1, v0, v1, rt);
          var e1 = interp(p1, p2, v1, v2, rt);
          var e2 = interp(p3, p2, v3, v2, rt);
          var e3 = interp(p0, p3, v0, v3, rt);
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
      var smoothedLines = stitchAndSmoothSegments(segments);
      if (smoothedLines.length > 0) {
        features.push({
          type: 'Feature',
          properties: { ele: displayEle, rawEle: rt },
          geometry: { type: 'MultiLineString', coordinates: smoothedLines }
        });
      }
    }
    return features;
  }

  root.PBUserMapContourMarcher = {
    stitchAndSmoothSegments: stitchAndSmoothSegments,
    extractContourFeatures: extractContourFeatures
  };
})(typeof window !== 'undefined' ? window : globalThis);
