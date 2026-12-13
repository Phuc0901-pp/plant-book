(function (root) {
  function drawRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h);
  }

  function compositeMainMap(a4Map, uniquePts, utils) {
    var mapCanvas = a4Map.getCanvas();
    var c = document.createElement('canvas');
    c.width = mapCanvas.width;
    c.height = mapCanvas.height;
    var ctx = c.getContext('2d');
    ctx.drawImage(mapCanvas, 0, 0);
    var scaleX = mapCanvas.width / (mapCanvas.clientWidth || 1);
    var scaleY = mapCanvas.height / (mapCanvas.clientHeight || 1);

    if (uniquePts && uniquePts.length >= 2) {
      for (var i = 0; i < uniquePts.length; i++) {
        var p1 = uniquePts[i], p2 = uniquePts[(i + 1) % uniquePts.length];
        var len = utils.calcDist(p1, p2);
        var mid = [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2];
        var label = utils.getVertexLabel(i) + utils.getVertexLabel((i + 1) % uniquePts.length) + ': ' + len.toLocaleString('vi-VN') + ' m';
        var pix = a4Map.project(mid);
        var cx = pix.x * scaleX, cy = pix.y * scaleY;
        ctx.font = 'bold ' + Math.round(10 * scaleX) + 'px -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif';
        var badgeW = ctx.measureText(label).width + 24 * scaleX;
        var badgeH = 18 * scaleY;
        ctx.fillStyle = 'rgba(15,23,42,0.94)';
        drawRoundedRect(ctx, cx - badgeW / 2, cy - badgeH / 2, badgeW, badgeH, 9 * scaleY);
        ctx.fill();
        ctx.strokeStyle = '#0284c7';
        ctx.lineWidth = 1.2 * scaleX;
        ctx.stroke();
        ctx.fillStyle = '#38bdf8';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('📐 ' + label, cx, cy);
      }
    }
    (uniquePts || []).forEach(function (pt, idx) {
      var pix = a4Map.project(pt);
      var cx = pix.x * scaleX, cy = pix.y * scaleY, rad = 11 * scaleX;
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.5)';
      ctx.shadowBlur = 6 * scaleX;
      ctx.shadowOffsetY = 2 * scaleY;
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2 * scaleX;
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = '900 ' + Math.round(11 * scaleX) + 'px -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(utils.getVertexLabel(idx), cx, cy);
    });
    var frameEl = document.getElementById('a4-map-frame');
    var frameRect = frameEl ? frameEl.getBoundingClientRect() : null;
    if (frameRect) {
      document.querySelectorAll('.a4-custom-point-node').forEach(function (node) {
        var r = node.getBoundingClientRect();
        var cx = (r.left - frameRect.left + r.width / 2) * scaleX;
        var cy = (r.top - frameRect.top + r.height / 2) * scaleY;
        var ptNum = node.querySelector('span') ? node.querySelector('span').textContent.trim() : '';
        var ptText = node.querySelector('.pt-label-input') ? node.querySelector('.pt-label-input').value.trim() : '';
        var fullText = (ptNum ? ptNum + '. ' : '') + ptText;
        ctx.font = 'bold ' + Math.round(9.5 * scaleX) + 'px -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif';
        var bw = ctx.measureText(fullText).width + 16 * scaleX;
        var bh = 18 * scaleY;
        ctx.fillStyle = 'rgba(15,23,42,0.94)';
        drawRoundedRect(ctx, cx - bw / 2, cy - bh / 2, bw, bh, 9 * scaleY);
        ctx.fill();
        ctx.strokeStyle = '#ea580c';
        ctx.lineWidth = 1.5 * scaleX;
        ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(fullText, cx, cy);
      });
    }
    return c.toDataURL('image/png', 1.0);
  }

  function injectStaticSnapshot(imgId, parentId, dataUrl, cssText) {
    var img = document.getElementById(imgId);
    if (!img) {
      img = document.createElement('img');
      img.id = imgId;
      img.style.cssText = cssText;
      var parent = document.getElementById(parentId);
      if (parent) parent.appendChild(img);
    }
    img.src = dataUrl;
    img.style.display = 'block';
  }

  function preparePrintMode(maps, uniquePts, utils) {
    var paper = document.getElementById('a4-drawing-paper');
    if (!paper) return;
    paper.classList.add('a4-print-mode');
    paper.querySelectorAll('.a4-edit-field').forEach(function (inp) { inp.setAttribute('value', inp.value); });
    try {
      if (maps && maps.a4Map) {
        injectStaticSnapshot('a4-print-static-map-img', 'a4-live-map-viewport', compositeMainMap(maps.a4Map, uniquePts, utils), 'width:100%;height:100%;object-fit:cover;position:absolute;top:0;left:0;z-index:10;border-radius:4px;');
      }
      if (maps && maps.a4CutoutMap) {
        var cc = maps.a4CutoutMap.getCanvas();
        var comp = document.createElement('canvas');
        comp.width = cc.width;
        comp.height = cc.height;
        var cCtx = comp.getContext('2d');
        cCtx.drawImage(cc, 0, 0);
        if (uniquePts && uniquePts.length > 0) {
          var sx = cc.width / (cc.clientWidth || 1), sy = cc.height / (cc.clientHeight || 1);
          var cp = maps.a4CutoutMap.project(uniquePts[0]);
          cCtx.fillStyle = '#ef4444';
          cCtx.beginPath();
          cCtx.arc(cp.x * sx, cp.y * sy, 10 * sx, 0, Math.PI * 2);
          cCtx.fill();
          cCtx.strokeStyle = '#fff';
          cCtx.lineWidth = 2 * sx;
          cCtx.stroke();
          cCtx.fillStyle = '#fff';
          cCtx.font = '900 ' + Math.round(10 * sx) + 'px -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif';
          cCtx.textAlign = 'center';
          cCtx.textBaseline = 'middle';
          cCtx.fillText('A', cp.x * sx, cp.y * sy);
        }
        injectStaticSnapshot('a4-print-cutout-static-img', 'a4-cutout-map-container', comp.toDataURL('image/png', 1.0), 'width:100%;height:100%;object-fit:cover;position:absolute;top:0;left:0;z-index:10;border-radius:50%;');
      }
    } catch (err) {
      console.warn('Lỗi vẽ composite canvas cho bản in:', err);
    }
  }

  function cleanupPrintMode() {
    var paper = document.getElementById('a4-drawing-paper');
    if (paper) paper.classList.remove('a4-print-mode');
    var img1 = document.getElementById('a4-print-static-map-img');
    if (img1) img1.style.display = 'none';
    var img2 = document.getElementById('a4-print-cutout-static-img');
    if (img2) img2.style.display = 'none';
  }

  root.PBAdminGisExportA4Canvas = {
    preparePrintMode: preparePrintMode,
    cleanupPrintMode: cleanupPrintMode
  };
})(typeof window !== 'undefined' ? window : globalThis);
