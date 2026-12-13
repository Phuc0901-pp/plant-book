(function (root) {
  function esc(s) {
    if (typeof root.esc === 'function') return root.esc(s);
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[c];
    });
  }

  function sanitizeCoords(raw) {
    if (root.PBAdminGisGeom && typeof root.PBAdminGisGeom.sanitizeCoordinates === 'function') {
      return root.PBAdminGisGeom.sanitizeCoordinates(raw);
    }
    if (typeof root.sanitizeCoordinates === 'function') return root.sanitizeCoordinates(raw);
    return [];
  }

  function calcDist(p1, p2) {
    if (root.PBAdminGisGeom && typeof root.PBAdminGisGeom.getDist === 'function') {
      return root.PBAdminGisGeom.getDist(p1, p2);
    }
    if (typeof root.getDist === 'function') return root.getDist(p1, p2);
    if (!p1 || !p2) return 0;
    var R = 6371000;
    var rad = Math.PI / 180;
    var dLat = (p2[1] - p1[1]) * rad;
    var dLng = (p2[0] - p1[0]) * rad;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(p1[1] * rad) * Math.cos(p2[1] * rad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
  }

  function calcPolygonAreaSqM(pts) {
    if (!Array.isArray(pts) || pts.length < 3) return 0;
    var rad = Math.PI / 180;
    var R = 6371000;
    var acc = 0;
    for (var i = 0; i < pts.length; i++) {
      var p1 = pts[i];
      var p2 = pts[(i + 1) % pts.length];
      acc += (p2[0] - p1[0]) * rad * (2 + Math.sin(p1[1] * rad) + Math.sin(p2[1] * rad));
    }
    return Math.round(Math.abs(acc * R * R / 2));
  }

  function getVertexLabel(idx) {
    var label = '';
    var n = idx;
    while (n >= 0) {
      label = String.fromCharCode((n % 26) + 65) + label;
      n = Math.floor(n / 26) - 1;
    }
    return label;
  }

  function loadHtml2Pdf() {
    return new Promise(function (resolve) {
      if (root.html2pdf) return resolve(root.html2pdf);
      var s = document.createElement('script');
      s.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js';
      s.addEventListener('load', function () { resolve(root.html2pdf || null); });
      s.addEventListener('error', function () { resolve(null); });
      document.head.appendChild(s);
    });
  }

  function initTooltips(scope) {
    if (root.LucianTooltip076 && typeof root.LucianTooltip076.init === 'function') {
      root.LucianTooltip076.init(scope || document);
    }
  }

  function mountAlert(container, items, opts) {
    if (!container) return null;
    if (root.LucianAlert072 && typeof root.LucianAlert072.mount === 'function') {
      return root.LucianAlert072.mount(container, items || [], opts || {});
    }
    return null;
  }

  function pushAlert(container, item) {
    if (!container || !item) return null;
    if (root.LucianAlert072 && typeof root.LucianAlert072.push === 'function') {
      return root.LucianAlert072.push(container, item);
    }
    return null;
  }

  function refreshIcons() {
    if (root.lucide && typeof root.lucide.createIcons === 'function') {
      root.lucide.createIcons();
    }
  }

  root.PBAdminGisExportUtils = {
    esc: esc,
    sanitizeCoords: sanitizeCoords,
    calcDist: calcDist,
    calcPolygonAreaSqM: calcPolygonAreaSqM,
    getVertexLabel: getVertexLabel,
    loadHtml2Pdf: loadHtml2Pdf,
    initTooltips: initTooltips,
    mountAlert: mountAlert,
    pushAlert: pushAlert,
    refreshIcons: refreshIcons
  };
})(typeof window !== 'undefined' ? window : globalThis);
