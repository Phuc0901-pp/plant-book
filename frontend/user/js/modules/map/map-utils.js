(function (root) {
  var MAP_TOOLTIP_DEFS = {
    '#btn-user-sat-google': ['Ảnh vệ tinh Google Satellite thực tế, độ nét cao (Mặc định)', 'Chuyển ảnh vệ tinh Google Satellite'],
    '#btn-user-sat-mapbox': ['Ảnh vệ tinh Mapbox gốc', 'Chuyển ảnh vệ tinh Mapbox'],
    '.mapboxgl-ctrl-zoom-in': ['Phóng to bản đồ', 'Phóng to bản đồ'],
    '.mapboxgl-ctrl-zoom-out': ['Thu nhỏ bản đồ', 'Thu nhỏ bản đồ'],
    '.mapboxgl-ctrl-compass': ['Đưa bản đồ về hướng Bắc', 'Đưa về hướng Bắc'],
    '.mapboxgl-ctrl-fullscreen': ['Mở rộng hoặc thu nhỏ toàn màn hình', 'Toàn màn hình bản đồ'],
    '.mapbox-ctrl-contour-btn': ['Bật/Tắt đường đồng mức nông trại (Contour Lines)', 'Toggle Contour Lines'],
    '.mapbox-ctrl-export-a4-btn': ['Xuất Bản Vẽ Trang Trại A4 Nằm Ngang (PDF & In bản vẽ)', 'Export A4 Farm CAD Drawing']
  };

  function esc(val) {
    if (typeof root.esc === 'function') return root.esc(val);
    return String(val == null ? '' : val).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[c];
    });
  }

  function sanitizeCoords(raw, sanitizeFn) {
    if (typeof sanitizeFn === 'function') return sanitizeFn(raw);
    if (typeof root.sanitizeCoordinates === 'function') return root.sanitizeCoordinates(raw);
    return [];
  }

  function getShortTreeCode(treeCode, plantId) {
    var code = String(treeCode || plantId || '').trim();
    if (!code) return '';
    var match = code.match(/(\d+)$/);
    if (match) return String(parseInt(match[1], 10));
    return code;
  }

  function calcDist(p1, p2) {
    var R = 6371000;
    var rad = Math.PI / 180;
    var dLat = (p2[1] - p1[1]) * rad;
    var dLng = (p2[0] - p1[0]) * rad;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(p1[1] * rad) * Math.cos(p2[1] * rad) *
      Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
  }

  function calcPolygonAreaSqM(coords) {
    if (!Array.isArray(coords) || coords.length < 2) return 0;
    var rad = Math.PI / 180;
    var R = 6371000;
    var accArea = 0;
    for (var i = 0; i < coords.length - 1; i++) {
      var p1 = coords[i];
      var p2 = coords[i + 1];
      accArea += (p2[0] - p1[0]) * rad * (2 + Math.sin(p1[1] * rad) + Math.sin(p2[1] * rad));
    }
    return Math.round(Math.abs(accArea * R * R / 2));
  }

  function getVertexLabel(idx) {
    var letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    if (idx < letters.length) return letters[idx];
    return letters[Math.floor(idx / letters.length) - 1] + letters[idx % letters.length];
  }

  function getMajorAxisBearing(coords) {
    if (!coords || coords.length < 2) return 0;
    var maxDistSq = 0;
    var pA = coords[0];
    var pB = coords[1];
    for (var i = 0; i < coords.length; i++) {
      for (var j = i + 1; j < coords.length; j++) {
        var dx = coords[j][0] - coords[i][0];
        var dy = coords[j][1] - coords[i][1];
        var d2 = dx * dx + dy * dy;
        if (d2 > maxDistSq) {
          maxDistSq = d2;
          pA = coords[i];
          pB = coords[j];
        }
      }
    }
    var rad = Math.PI / 180;
    var lat1 = pA[1] * rad;
    var lat2 = pB[1] * rad;
    var dLng = (pB[0] - pA[0]) * rad;
    var y = Math.sin(dLng) * Math.cos(lat2);
    var x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
    var bearing = Math.atan2(y, x) * (180 / Math.PI);
    return (bearing + 360) % 360;
  }

  function enhanceMapTooltips(scope) {
    if (typeof document === 'undefined') return;
    var host = scope && scope.querySelectorAll ? scope : document;
    Object.keys(MAP_TOOLTIP_DEFS).forEach(function (sel) {
      var pair = MAP_TOOLTIP_DEFS[sel];
      var nodes = host.querySelectorAll ? host.querySelectorAll(sel) : [];
      Array.prototype.forEach.call(nodes, function (el) {
        if (!el) return;
        if (!el.getAttribute('data-ux-tooltip')) el.setAttribute('data-ux-tooltip', pair[0]);
        if (!el.getAttribute('aria-label')) el.setAttribute('aria-label', pair[1]);
        if (el.hasAttribute('title')) el.removeAttribute('title');
      });
    });
    if (root.LucianTooltip076 && typeof root.LucianTooltip076.init === 'function') {
      root.LucianTooltip076.init(host);
    }
  }

  function loadHtml2Pdf() {
    return new Promise(function (resolve) {
      if (root.html2pdf) return resolve(root.html2pdf);
      var s = document.createElement('script');
      s.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js';
      s.onload = function () { resolve(root.html2pdf); };
      s.onerror = function () { resolve(null); };
      document.head.appendChild(s);
    });
  }

  root.PBUserMapUtils = {
    esc: esc,
    sanitizeCoords: sanitizeCoords,
    getShortTreeCode: getShortTreeCode,
    calcDist: calcDist,
    calcPolygonAreaSqM: calcPolygonAreaSqM,
    getVertexLabel: getVertexLabel,
    getMajorAxisBearing: getMajorAxisBearing,
    enhanceMapTooltips: enhanceMapTooltips,
    loadHtml2Pdf: loadHtml2Pdf
  };
})(typeof window !== 'undefined' ? window : globalThis);
