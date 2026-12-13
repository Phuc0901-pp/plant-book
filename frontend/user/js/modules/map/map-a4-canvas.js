(function (root) {
  function drawEdgeBadges(ctx, map, uniquePts, scaleX, scaleY, utils) {
    for (var i = 0; i < uniquePts.length; i++) {
      var p1 = uniquePts[i];
      var p2 = uniquePts[(i + 1) % uniquePts.length];
      var len = utils.calcDist(p1, p2);
      var labelText = utils.getVertexLabel(i) + utils.getVertexLabel((i + 1) % uniquePts.length) + ': ' + len.toLocaleString('vi-VN') + ' m';
      var pix = map.project([(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2]);
      var cx = pix.x * scaleX;
      var cy = pix.y * scaleY;
      ctx.font = 'bold ' + Math.round(10 * scaleX) + 'px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      var badgeW = ctx.measureText(labelText).width + 14 * scaleX + 10 * scaleX;
      var badgeH = 18 * scaleY;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(cx - badgeW / 2, cy - badgeH / 2, badgeW, badgeH, 9 * scaleY);
      else ctx.rect(cx - badgeW / 2, cy - badgeH / 2, badgeW, badgeH);
      ctx.fill();
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 1.2 * scaleX;
      ctx.stroke();
      ctx.fillStyle = '#38bdf8';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('📐 ' + labelText, cx, cy);
    }
  }

  function drawVertexCircles(ctx, map, uniquePts, scaleX, scaleY, utils) {
    uniquePts.forEach(function (pt, idx) {
      var pix = map.project(pt);
      var cx = pix.x * scaleX;
      var cy = pix.y * scaleY;
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
      ctx.shadowBlur = 6 * scaleX;
      ctx.shadowOffsetY = 2 * scaleY;
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(cx, cy, 11 * scaleX, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2 * scaleX;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 ' + Math.round(11 * scaleX) + 'px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(utils.getVertexLabel(idx), cx, cy);
    });
  }

  function captureAnnotatedMapImage(map, uniquePts, farmCoords) {
    var utils = root.PBUserMapUtils || {};
    var oldCenter = map.getCenter();
    var oldZoom = map.getZoom();
    var oldBearing = map.getBearing();
    var oldPitch = map.getPitch();
    if (farmCoords && farmCoords.length >= 3) {
      var bounds = new root.mapboxgl.LngLatBounds();
      farmCoords.forEach(function (c) { bounds.extend(c); });
      var uprightBearing = utils.getMajorAxisBearing(farmCoords);
      try {
        map.fitBounds(bounds, { padding: { top: 50, bottom: 50, left: 50, right: 50 }, bearing: uprightBearing, pitch: 0, animate: false });
      } catch (_) {}
    }
    var mapImageDataUrl = '';
    try {
      var mapCanvas = map.getCanvas();
      var compositeCanvas = document.createElement('canvas');
      compositeCanvas.width = mapCanvas.width;
      compositeCanvas.height = mapCanvas.height;
      var ctx = compositeCanvas.getContext('2d');
      ctx.drawImage(mapCanvas, 0, 0);
      var scaleX = mapCanvas.width / (mapCanvas.clientWidth || 1);
      var scaleY = mapCanvas.height / (mapCanvas.clientHeight || 1);
      if (uniquePts.length >= 2) drawEdgeBadges(ctx, map, uniquePts, scaleX, scaleY, utils);
      if (uniquePts.length > 0) drawVertexCircles(ctx, map, uniquePts, scaleX, scaleY, utils);
      mapImageDataUrl = compositeCanvas.toDataURL('image/png');
    } catch (err) {
      console.warn('Cảnh báo chụp ảnh bản đồ:', err);
    }
    try {
      map.jumpTo({ center: oldCenter, zoom: oldZoom, bearing: oldBearing, pitch: oldPitch });
    } catch (_) {}
    return mapImageDataUrl;
  }

  root.PBUserMapA4Canvas = {
    captureAnnotatedMapImage: captureAnnotatedMapImage
  };
})(typeof window !== 'undefined' ? window : globalThis);
