(function (root) {
  function esc(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function fmtDate(d) {
    if (!d) return '—';
    return new Date(d).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  function fmtDateTime(d) {
    if (!d) return '—';
    const dt = new Date(d);
    const hhmm = dt.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false });
    const ddmmyyyy = dt.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
    return `${hhmm} — ${ddmmyyyy}`;
  }

  function formatVnd(amount) {
    const val = Math.round(parseFloat(amount) || 0);
    return new Intl.NumberFormat('vi-VN').format(val) + ' VNĐ';
  }

  function getPublicSlugInfoFromUrl() {
    const pathParts = root.location.pathname.split('/').filter(p => p.length > 0);
    if (pathParts.length === 0) return { slug: '', plantId: '', nfcUid: '', farmId: '' };
    if (pathParts[0] === 'plant') {
      return { slug: decodeURIComponent(pathParts[1] || ''), plantId: decodeURIComponent(pathParts[1] || ''), nfcUid: '', farmId: '' };
    }
    if (pathParts[0] === 'nfc') {
      return { slug: decodeURIComponent(pathParts[1] || ''), plantId: '', nfcUid: decodeURIComponent(pathParts[1] || ''), farmId: '' };
    }
    if (pathParts.length === 2 && pathParts[1] === 'public') {
      return {
        farmId: decodeURIComponent(pathParts[0]),
        plantId: '',
        nfcUid: '',
        slug: '',
        isFarmPortalRoute: true,
        isDirectNfcRoute: false
      };
    }
    if (pathParts.length === 3 && pathParts[1] === 'public') {
      return {
        farmId: decodeURIComponent(pathParts[0]),
        plantId: '',
        nfcUid: decodeURIComponent(pathParts[2]),
        slug: decodeURIComponent(pathParts[2]),
        isDirectNfcRoute: true,
        isFarmPortalRoute: false
      };
    }
    if (pathParts.length >= 4) {
      return {
        farmId: decodeURIComponent(pathParts[1]),
        plantId: decodeURIComponent(pathParts[2]),
        nfcUid: decodeURIComponent(pathParts[3]),
        slug: decodeURIComponent(pathParts[3]),
        isDirectNfcRoute: false
      };
    }
    if (pathParts.length === 3) {
      return {
        farmId: decodeURIComponent(pathParts[0]),
        plantId: decodeURIComponent(pathParts[1]),
        nfcUid: decodeURIComponent(pathParts[2]),
        slug: decodeURIComponent(pathParts[2]),
        isDirectNfcRoute: false
      };
    }
    if (pathParts.length === 2) {
      return {
        farmId: decodeURIComponent(pathParts[0]),
        plantId: decodeURIComponent(pathParts[1]),
        slug: decodeURIComponent(pathParts[1]),
        nfcUid: '',
        isDirectNfcRoute: false
      };
    }
    return { slug: decodeURIComponent(pathParts[0]), plantId: decodeURIComponent(pathParts[0]), nfcUid: '', farmId: '' };
  }

  function isFullNfcUid(uid) {
    if (!uid || typeof uid !== 'string') return false;
    const clean = decodeURIComponent(uid).trim();
    if (/^([0-9A-Fa-f]{2}[:-]){3,9}[0-9A-Fa-f]{2}$/.test(clean)) return true;
    if (/^[0-9A-Fa-f]{8,20}$/.test(clean) && !isNaN(Number('0x' + clean))) return true;
    return false;
  }

  function sharePage() {
    if (navigator.share) {
      navigator.share({ title: document.title, url: root.location.href });
    } else {
      navigator.clipboard.writeText(root.location.href);
      alert('Đã copy đường dẫn hồ sơ cây trồng!');
    }
  }

  root.PBPlantFormatters = {
    esc: esc,
    fmtDate: fmtDate,
    fmtDateTime: fmtDateTime,
    formatVnd: formatVnd,
    getPublicSlugInfoFromUrl: getPublicSlugInfoFromUrl,
    isFullNfcUid: isFullNfcUid,
    sharePage: sharePage
  };
})(typeof window !== 'undefined' ? window : globalThis);
