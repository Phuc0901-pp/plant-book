(function (root) {
  function defaultEsc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function ensureTableChrome(target) {
    if (!target) return;
    var table = target.tagName === 'TABLE' ? target : (target.closest ? target.closest('table') : null);
    if (!table) return;
    table.classList.add('tabular-nums');
    var wrap = table.parentElement;
    if (wrap && wrap.classList) wrap.classList.add('pb-table-scroll');
  }

  function renderPagination(pagBtns, page, totalPages, onPageChange) {
    if (!pagBtns) return;
    pagBtns.classList.add('tabular-nums');
    if (totalPages <= 1) {
      pagBtns.innerHTML = '';
      return;
    }
    if (root.LucianPager449 && typeof root.LucianPager449.render === 'function') {
      root.LucianPager449.render(pagBtns, {
        page: page,
        totalPages: totalPages,
        onChange: function (nextPage) {
          if (typeof onPageChange === 'function') onPageChange(nextPage);
        }
      });
      return;
    }
    pagBtns.textContent = '';
    var makeBtn = function (label, target, disabled, active) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn btn-sm ' + (active ? 'btn-primary' : 'btn-secondary');
      b.textContent = String(label);
      b.disabled = !!disabled;
      b.style.cssText = 'padding:5px 10px;font-size:12px;font-weight:' + (active ? '800' : '700') + ';border-radius:6px;' + (active ? 'background:#059669;border-color:#059669;color:#fff;' : '');
      b.addEventListener('click', function () {
        if (typeof onPageChange === 'function') onPageChange(target);
      });
      return b;
    };
    pagBtns.appendChild(makeBtn('Trước', page - 1, page <= 1, false));
    var startP = Math.max(1, page - 2);
    var endP = Math.min(totalPages, startP + 4);
    if (endP - startP < 4) startP = Math.max(1, endP - 4);
    for (var p = startP; p <= endP; p++) pagBtns.appendChild(makeBtn(p, p, false, p === page));
    pagBtns.appendChild(makeBtn('Sau', page + 1, page >= totalPages, false));
  }

  function bindCopyControls(scope) {
    var host = scope && scope.addEventListener ? scope : document;
    if (root.LucianCopy008 && typeof root.LucianCopy008.bind === 'function') {
      root.LucianCopy008.bind(host);
      return;
    }
    if (!host || (host.dataset && host.dataset.pbFallbackCopyBound === '1')) return;
    if (host.dataset) host.dataset.pbFallbackCopyBound = '1';
    host.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('[data-copy-text]') : null;
      if (!btn) return;
      var txt = btn.getAttribute('data-copy-text') || '';
      if (!txt) return;
      if (root.navigator && root.navigator.clipboard && root.navigator.clipboard.writeText) {
        root.navigator.clipboard.writeText(txt).catch(function () {});
      }
      if (typeof root.toast === 'function') root.toast('Đã sao chép!');
    });
  }

  function makeCopyButton(text, title, labelHtml, escFn) {
    var esc = typeof escFn === 'function' ? escFn : defaultEsc;
    var inner = labelHtml || '<i data-lucide="copy" class="lucide-xs"></i>';
    return '<button type="button" class="u008 pb-copy-chip-btn" data-copy-text="' + esc(text) + '" title="' + esc(title || 'Sao chép') + '" style="border:1px solid #cbd5e1;background:#f8fafc;color:#475569;border-radius:6px;padding:2px 6px;font-size:11px;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:4px;">' + inner + '</button>';
  }

  function renderNfcUidChip(uid, escFn) {
    var esc = typeof escFn === 'function' ? escFn : defaultEsc;
    if (!uid) return '';
    return '<span class="u008" style="display:inline-flex;align-items:center;gap:6px;">' +
      '<code style="font-size:12.5px;font-weight:800;color:#065f46;background:#ecfdf5;border:1px solid #a7f3d0;padding:3px 8px;border-radius:6px;font-family:monospace;">' + esc(uid) + '</code>' +
      makeCopyButton(uid, 'Sao chép NFC UID', null, esc) +
      '</span>';
  }

  function renderGpsChip(latVal, lngVal, escFn, compact) {
    var esc = typeof escFn === 'function' ? escFn : defaultEsc;
    var hasGps = latVal != null && lngVal != null && !isNaN(Number(latVal)) && !isNaN(Number(lngVal)) && (Number(latVal) !== 0 || Number(lngVal) !== 0);
    if (!hasGps) {
      return compact
        ? '<span style="color:#cbd5e1;">Chưa định vị</span>'
        : '<span style="color:#d97706;font-size:11px;display:inline-flex;align-items:center;gap:4px;background:#fffbeb;padding:2px 6px;border-radius:4px;border:1px solid #fef3c7;"><i data-lucide="alert-circle" class="lucide-sm"></i> Chưa lấy tọa độ GPS</span>';
    }
    var lat = Number(latVal).toFixed(6);
    var lng = Number(lngVal).toFixed(6);
    var coords = lat + ', ' + lng;
    var mapLink = compact
      ? ''
      : '<a href="https://www.google.com/maps?q=' + esc(lat) + ',' + esc(lng) + '" target="_blank" rel="noopener noreferrer" title="Mở bản đồ Google Maps" style="color:#2563eb;text-decoration:none;margin-left:3px;display:inline-flex;align-items:center;gap:2px;"><i data-lucide="external-link" class="lucide-sm"></i> Bản đồ</a>';
    return '<span class="u008 tabular-nums" style="display:inline-flex;align-items:center;gap:5px;font-size:11.5px;color:#047857;font-weight:700;background:#f0fdf4;padding:2px 8px;border-radius:5px;border:1px solid #bbf7d0;">' +
      '<i data-lucide="map-pin" class="lucide-xs" style="color:#059669;"></i><span>' + esc(coords) + '</span>' +
      makeCopyButton(coords, 'Sao chép tọa độ GPS', null, esc) +
      mapLink +
      '</span>';
  }

  root.PBAdminPlantsTable = {
    defaultEsc: defaultEsc,
    ensureTableChrome: ensureTableChrome,
    renderPagination: renderPagination,
    bindCopyControls: bindCopyControls,
    makeCopyButton: makeCopyButton,
    renderNfcUidChip: renderNfcUidChip,
    renderGpsChip: renderGpsChip
  };
})(typeof window !== 'undefined' ? window : globalThis);
