(function (root) {
  function defaultEsc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function formatRealtimeCareAtVi(rawVal) {
    if (!rawVal) return '';
    var s = String(rawVal).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
      var p = s.split('-');
      return p[2] + '/' + p[1] + '/' + p[0];
    }
    var d = new Date(s);
    if (isNaN(d.getTime())) return s;
    var pad = function (n) { return String(n).padStart(2, '0'); };
    return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()) + ' ' +
      pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear();
  }

  function resolvePlantUrls(p, activeFarmId) {
    var item = p || {}, farmIdVal = item.farm_id || activeFarmId || 0;
    var originBase = (root.location && root.location.origin) ? root.location.origin : '';
    var urlPattern = new RegExp('^(https?:\\x2f\\x2f|\\x2f)', 'i');
    var rawPubUrl = item.public_url || (farmIdVal && item.id ? (originBase + '/' + farmIdVal + '/' + item.id + (item.nfc_uid ? '/' + encodeURIComponent(item.nfc_uid) : '')) : '');
    var pubUrl = urlPattern.test(String(rawPubUrl || '')) ? String(rawPubUrl) : '';
    var gs1Path = '';
    if (item.gs1_path && String(item.gs1_path).indexOf('/01/') === 0) {
      gs1Path = String(item.gs1_path);
    } else if (item.gtin) {
      var lotPart = item.lot_code ? ('/10/' + encodeURIComponent(item.lot_code)) : '';
      gs1Path = '/01/' + encodeURIComponent(String(item.gtin).trim()) + lotPart + '/21/' + encodeURIComponent(String(item.tree_code || item.id));
    }
    var rawGs1Url = item.digital_link_url || (gs1Path ? (originBase + gs1Path) : '');
    var gs1Url = urlPattern.test(String(rawGs1Url || '')) ? String(rawGs1Url) : '';
    var shortUrlText = farmIdVal && item.id ? ('/' + farmIdVal + '/' + item.id + (item.nfc_uid ? '/...' : '')) : 'Chưa có';
    return { pubUrl: pubUrl, gs1Path: gs1Path, gs1Url: gs1Url, copyUrl: gs1Url || pubUrl, shortUrlText: shortUrlText };
  }

  function ensureTableChrome(tbody, onMasterToggle) {
    if (!tbody) return;
    var table = tbody.closest ? tbody.closest('table') : null;
    if (table) {
      table.classList.add('tabular-nums');
      var scrollWrap = table.parentElement;
      if (scrollWrap) scrollWrap.classList.add('pb-table-scroll');
      if (tbody.id === 'user-plants-table' && table.tHead && table.tHead.rows[0]) {
        var firstTh = table.tHead.rows[0].cells[0];
        if (firstTh && !document.getElementById('pb-plants-select-page-cb')) {
          var cb = document.createElement('input');
          cb.type = 'checkbox';
          cb.id = 'pb-plants-select-page-cb';
          cb.title = 'Chọn tất cả cây trong trang';
          cb.setAttribute('aria-label', 'Chọn tất cả cây trong trang');
          cb.style.cssText = 'accent-color:#059669;width:15px;height:15px;margin-right:8px;vertical-align:middle;cursor:pointer;';
          cb.addEventListener('change', function () {
            if (typeof onMasterToggle === 'function') onMasterToggle(cb.checked);
          });
          firstTh.prepend(cb);
        }
      }
    }
    var pagInfo = document.getElementById('user-plants-pagination-info');
    if (pagInfo) pagInfo.classList.add('tabular-nums');
  }

  function renderPagination(pagBtns, page, totalPages, onPageChange) {
    if (!pagBtns) return;
    pagBtns.classList.add('tabular-nums');
    if (totalPages <= 1) { pagBtns.innerHTML = ''; return; }
    if (root.LucianPager449 && typeof root.LucianPager449.render === 'function') {
      root.LucianPager449.render(pagBtns, {
        page: page,
        totalPages: totalPages,
        onChange: function (nextPage) { if (typeof onPageChange === 'function') onPageChange(nextPage); }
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
      b.addEventListener('click', function () { if (typeof onPageChange === 'function') onPageChange(target); });
      return b;
    };
    pagBtns.appendChild(makeBtn('Trước', page - 1, page <= 1, false));
    var startP = Math.max(1, page - 2), endP = Math.min(totalPages, startP + 4);
    if (endP - startP < 4) startP = Math.max(1, endP - 4);
    for (var p = startP; p <= endP; p++) pagBtns.appendChild(makeBtn(p, p, false, p === page));
    pagBtns.appendChild(makeBtn('Sau', page + 1, page >= totalPages, false));
  }

  function bindCopyControls(scope) {
    if (root.LucianCopy008 && typeof root.LucianCopy008.bind === 'function') root.LucianCopy008.bind(scope || document);
  }

  function makeCopyBtn(text, title, escFn) {
    var esc = typeof escFn === 'function' ? escFn : defaultEsc;
    return '<button type="button" class="u008 pb-copy-chip-btn" data-copy-text="' + esc(text) + '" title="' + esc(title) + '" style="border:1px solid #cbd5e1;background:#f8fafc;color:#475569;border-radius:6px;padding:2px 7px;font-size:11px;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:4px;margin-left:6px;"><i data-lucide="copy" class="lucide-xs"></i><span>Copy</span></button>';
  }

  function attachProfileCopyControls(plant, activeFarmId, escFn) {
    var modal = document.getElementById('internal-plant-profile-modal');
    if (!modal || !plant) return;
    var esc = typeof escFn === 'function' ? escFn : defaultEsc;
    var urls = resolvePlantUrls(plant, activeFarmId);
    var gpsEl = document.getElementById('erp-plant-gps-text');
    if (gpsEl) {
      gpsEl.classList.add('tabular-nums');
      var lat = parseFloat(plant.latitude), lng = parseFloat(plant.longitude);
      var oldGpsCopy = gpsEl.parentElement && gpsEl.parentElement.querySelector('.pb-copy-gps-btn');
      if (oldGpsCopy) oldGpsCopy.remove();
      if (!isNaN(lat) && !isNaN(lng) && lat !== 0 && lng !== 0) {
        var gpsWrap = document.createElement('span');
        gpsWrap.className = 'pb-copy-gps-btn';
        gpsWrap.innerHTML = makeCopyBtn(lat.toFixed(6) + ', ' + lng.toFixed(6), 'Sao chép tọa độ GPS', esc);
        gpsEl.appendChild(gpsWrap);
      }
    }
    var nfcEl = document.getElementById('erp-plant-nfc-val');
    if (nfcEl) {
      var oldNfcCopy = nfcEl.parentElement && nfcEl.parentElement.querySelector('.pb-copy-nfc-btn');
      if (oldNfcCopy) oldNfcCopy.remove();
      var uid = plant.nfc_uid || (plant.tags && plant.tags[0] && plant.tags[0].nfc_uid) || '';
      if (uid) {
        var nfcWrap = document.createElement('span');
        nfcWrap.className = 'pb-copy-nfc-btn';
        nfcWrap.innerHTML = makeCopyBtn(uid, 'Sao chép NFC UID', esc);
        nfcEl.parentElement.appendChild(nfcWrap);
      }
    }
    var linkHost = modal.querySelector('#pb-erp-gs1-copy-row');
    if (!linkHost && nfcEl && nfcEl.parentElement && nfcEl.parentElement.parentElement) {
      linkHost = document.createElement('div');
      linkHost.id = 'pb-erp-gs1-copy-row';
      linkHost.style.cssText = 'margin-top:8px;padding-top:8px;border-top:1px dashed #f9a8d4;font-size:11.5px;color:#831843;display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;';
      nfcEl.parentElement.parentElement.appendChild(linkHost);
    }
    if (linkHost) {
      if (urls.copyUrl) {
        linkHost.style.display = 'flex';
        linkHost.innerHTML = '<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:220px;font-family:monospace;" title="' + esc(urls.copyUrl) + '">' + esc(urls.gs1Path || urls.copyUrl) + '</span>' + makeCopyBtn(urls.copyUrl, 'Sao chép GS1 Digital Link', esc);
      } else {
        linkHost.style.display = 'none';
      }
    }
    bindCopyControls(modal);
  }

  root.PBPlantsTable = {
    formatRealtimeCareAtVi: formatRealtimeCareAtVi,
    resolvePlantUrls: resolvePlantUrls,
    ensureTableChrome: ensureTableChrome,
    renderPagination: renderPagination,
    bindCopyControls: bindCopyControls,
    attachProfileCopyControls: attachProfileCopyControls
  };
})(typeof window !== 'undefined' ? window : globalThis);
