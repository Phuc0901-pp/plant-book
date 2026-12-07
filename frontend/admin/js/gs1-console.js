(function () {
  var gs1OutboxPage = 1;
  var gs1OutboxTotalPages = 1;
  var gs1Initialized = false;

  function computeMod10Digit(bodyDigits) {
    var sum = 0;
    for (var i = bodyDigits.length - 1, pos = 0; i >= 0; i--, pos++) {
      var n = bodyDigits.charCodeAt(i) - 48;
      sum += pos % 2 === 0 ? n * 3 : n;
    }
    return String((10 - (sum % 10)) % 10);
  }

  function validateGs1Client(raw, allowedLengths) {
    var s = String(raw || '').trim();
    if (!/^\d+$/.test(s)) return { ok: false, msg: 'Chỉ được nhập chữ số 0-9.' };
    if (allowedLengths.indexOf(s.length) === -1) return { ok: false, msg: 'Độ dài phải là ' + allowedLengths.join('/') + ' chữ số.' };
    var expected = computeMod10Digit(s.slice(0, -1));
    return s.slice(-1) !== expected
      ? { ok: false, msg: 'Sai số kiểm tra Mod-10 (gợi ý số cuối: ' + expected + ').' }
      : { ok: true, msg: '' };
  }

  function renderStatusBadge(status) {
    var map = {
      anchored: ['#ecfdf5', '#047857', 'Đã xác thực NDAChain'],
      dry_run: ['#eff6ff', '#0369a1', 'Đã ký (Dry-Run)'],
      pending: ['#fff7ed', '#b45309', 'Chờ đồng bộ'],
      processing: ['#f1f5f9', '#334155', 'Đang gửi'],
      failed: ['#fef2f2', '#b91c1c', 'Lỗi đồng bộ']
    };
    var c = map[status] || map.pending;
    return '<span style="display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:999px;font-size:12px;font-weight:700;background:' + c[0] + ';color:' + c[1] + ';">' + esc(c[2]) + '</span>';
  }

  async function loadGs1Farms() {
    var sel = document.getElementById('gs1-farm-select');
    if (!sel) return;
    try {
      var data = await api('/farms');
      var farms = Array.isArray(data) ? data : (data.farms || data.items || []);
      sel.innerHTML = farms.length
        ? farms.map(function (f) { return '<option value="' + esc(f.id) + '">' + esc(f.name || ('Farm #' + f.id)) + '</option>'; }).join('')
        : '<option value="1">Trang trại mặc định (#1)</option>';
    } catch (_) {
      sel.innerHTML = '<option value="1">Trang trại mặc định (#1)</option>';
    }
  }

  async function loadGs1Outbox() {
    var tbody = document.getElementById('gs1-outbox-tbody');
    var q = (document.getElementById('gs1-outbox-search')?.value || '').trim();
    if (!tbody) return;
    try {
      var res = await api('/admin/gs1/outbox?page=' + gs1OutboxPage + '&page_size=5&q=' + encodeURIComponent(q));
      var m = res.metrics || {};
      var setTxt = function (id, val) { var el = document.getElementById(id); if (el) el.textContent = String(val ?? 0); };
      setTxt('gs1-kpi-total', m.total);
      setTxt('gs1-kpi-pending', m.pending);
      setTxt('gs1-kpi-anchored', m.anchored);
      setTxt('gs1-kpi-failed', m.failed);

      var p = res.pagination || { page: 1, total_pages: 1 };
      gs1OutboxPage = p.page || 1;
      gs1OutboxTotalPages = p.total_pages || 1;
      setTxt('gs1-outbox-page-info', 'Trang ' + gs1OutboxPage + ' / ' + gs1OutboxTotalPages + ' (' + (p.total || 0) + ' sự kiện)');

      var items = res.items || [];
      if (!items.length) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:24px;color:#64748b;">Chưa có sự kiện EPCIS/VNUID phù hợp.</td></tr>';
        return;
      }
      tbody.innerHTML = items.map(function (row) {
        var shortTx = row.tx_hash ? (row.tx_hash.slice(0, 12) + '...') : '—';
        return '<tr>' +
          '<td><a href="' + esc(row.gs1_path) + '" target="_blank" rel="noopener" style="font-family:monospace;font-weight:700;color:#047857;">' + esc(row.gs1_path) + '</a>' +
          ' <a href="' + esc(row.gs1_path) + '?linkType=gs1:certificationInfo" target="_blank" style="font-size:11px;margin-left:6px;">[VietGAP]</a>' +
          ' <a href="' + esc(row.gs1_path) + '?linkType=gs1:locationInfo" target="_blank" style="font-size:11px;">[GPS]</a></td>' +
          '<td style="font-size:12px;color:#475569;">' + esc(row.entity_type) + '</td>' +
          '<td>' + renderStatusBadge(row.status) + '</td>' +
          '<td style="font-family:monospace;font-size:12px;">' + esc(shortTx) + '</td>' +
          '<td style="text-align:right;"><button type="button" class="royal-pill-btn gs1-retry-btn" data-id="' + esc(row.id) + '" style="min-height:44px;">Thử gửi lại</button></td>' +
        '</tr>';
      }).join('');
      if (typeof window.syncAdminUrl === 'function') window.syncAdminUrl({ page: 'gs1-console', p: gs1OutboxPage, q: q });
    } catch (err) {
      tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:24px;color:#b91c1c;">' + esc(err.message || 'Lỗi tải Outbox') + '</td></tr>';
    }
  }

  function bindEvents() {
    var gtinEl = document.getElementById('gs1-gtin-input');
    var errEl = document.getElementById('gs1-gtin-err');
    if (gtinEl && errEl) {
      gtinEl.addEventListener('input', function () {
        var check = validateGs1Client(gtinEl.value, [8, 12, 13, 14]);
        errEl.textContent = check.ok ? '' : check.msg;
      });
    }

    var calcBtn = document.getElementById('gs1-btn-calc-digit');
    if (calcBtn && gtinEl) {
      calcBtn.addEventListener('click', function () {
        var raw = gtinEl.value.replace(/\D/g, '');
        if (raw.length < 7) return;
        var base = [8, 12, 13, 14].indexOf(raw.length) >= 0 ? raw.slice(0, -1) : raw;
        gtinEl.value = base + computeMod10Digit(base);
        if (errEl) errEl.textContent = '';
      });
    }

    var form = document.getElementById('gs1-lot-form');
    if (form) {
      form.addEventListener('submit', async function (e) {
        e.preventDefault();
        var submitBtn = document.getElementById('gs1-btn-submit-lot');
        var gtinCheck = validateGs1Client(gtinEl.value, [8, 12, 13, 14]);
        if (!gtinCheck.ok) { if (errEl) errEl.textContent = gtinCheck.msg; return; }
        if (submitBtn) submitBtn.disabled = true;
        try {
          await api('/admin/gs1/lots', {
            method: 'POST',
            body: JSON.stringify({
              farm_id: Number(document.getElementById('gs1-farm-select').value),
              gtin: gtinEl.value.trim(),
              lot_code: document.getElementById('gs1-lot-code').value.trim(),
              gln: document.getElementById('gs1-gln-input').value.trim() || null,
              quantity_kg: Number(document.getElementById('gs1-qty-input').value || 0),
            })
          });
          showToast('Đã lưu LGTIN & ghi nhận sự kiện EPCIS 2.0 vào Outbox', 'success');
          gs1OutboxPage = 1;
          await loadGs1Outbox();
        } catch (err) {
          showToast(err.message || 'Lỗi lưu lô thu hoạch LGTIN', 'error');
        } finally {
          if (submitBtn) submitBtn.disabled = false;
        }
      });
    }

    document.getElementById('gs1-outbox-tbody')?.addEventListener('click', async function (e) {
      var btn = e.target.closest('.gs1-retry-btn');
      if (!btn) return;
      btn.disabled = true;
      try {
        await api('/admin/gs1/outbox/' + btn.getAttribute('data-id') + '/retry', { method: 'POST' });
        await loadGs1Outbox();
      } finally { btn.disabled = false; }
    });

    document.getElementById('gs1-btn-process-outbox')?.addEventListener('click', async function (e) {
      e.currentTarget.disabled = true;
      try {
        var r = await api('/admin/gs1/outbox/process', { method: 'POST', body: JSON.stringify({ force_dry_run: true }) });
        showToast('Đã xử lý ' + (r.processed || 0) + ' sự kiện Outbox', 'success');
        await loadGs1Outbox();
      } finally { e.currentTarget.disabled = false; }
    });
    document.getElementById('gs1-btn-refresh')?.addEventListener('click', loadGs1Outbox);
    document.getElementById('gs1-outbox-search')?.addEventListener('input', function () { gs1OutboxPage = 1; loadGs1Outbox(); });
    document.getElementById('gs1-outbox-prev')?.addEventListener('click', function () { if (gs1OutboxPage > 1) { gs1OutboxPage--; loadGs1Outbox(); } });
    document.getElementById('gs1-outbox-next')?.addEventListener('click', function () { if (gs1OutboxPage < gs1OutboxTotalPages) { gs1OutboxPage++; loadGs1Outbox(); } });
  }

  window.initGs1ConsolePage = async function () {
    if (!gs1Initialized) { gs1Initialized = true; bindEvents(); }
    var sp = new URLSearchParams(window.location.search);
    var p = parseInt(sp.get('p') || '1', 10);
    if (p > 0) gs1OutboxPage = p;
    var qEl = document.getElementById('gs1-outbox-search');
    if (qEl && sp.get('q') !== null) qEl.value = sp.get('q') || '';
    if (typeof window.refreshIcons === 'function') window.refreshIcons();
    await loadGs1Farms();
    await loadGs1Outbox();
  };
})();
