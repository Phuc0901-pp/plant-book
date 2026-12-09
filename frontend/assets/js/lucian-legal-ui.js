/* Lucian UX/UI Prompt #044/#411/#269 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#044 */
(function () {
  var rm = function () { return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; };
  window.initLucianAccordions = function (root) {
    var scope = root && root.querySelectorAll ? root : document;
    var lists = scope.classList && scope.classList.contains('u044') ? [scope] : scope.querySelectorAll('.ux.u044');
    Array.prototype.forEach.call(lists, function (box) {
      if (box.dataset.u044Init === '1') return;
      box.dataset.u044Init = '1';
      var items = Array.prototype.slice.call(box.querySelectorAll('.u044-it')), qs = items.map(function (it) { return it.querySelector('.u044-q'); });
      var uid = 'u044-' + Math.random().toString(36).slice(2, 7);
      function setOpen(it, open) { it.classList.toggle('open', open); var q = it.querySelector('.u044-q'); if (q) q.setAttribute('aria-expanded', String(open)); }
      items.forEach(function (it, i) {
        var q = qs[i], body = it.querySelector('.u044-body');
        if (!q || !body) return;
        q.id = uid + '-q' + i; body.id = uid + '-a' + i; q.setAttribute('aria-controls', body.id); body.setAttribute('aria-labelledby', q.id);
        setOpen(it, it.classList.contains('open'));
        q.addEventListener('click', function () { var n = !it.classList.contains('open'); items.forEach(function (o) { if (o !== it) setOpen(o, false); }); setOpen(it, n); });
        q.addEventListener('keydown', function (e) {
          var idx = e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowUp' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? qs.length - 1 : -2;
          if (idx !== -2) { e.preventDefault(); qs[(idx + qs.length) % qs.length].focus(); }
        });
      });
    });
  };
  window.initLucianConsent = function (root) {
    var scope = root && root.querySelectorAll ? root : document;
    var boxes = scope.classList && scope.classList.contains('u411') ? [scope] : scope.querySelectorAll('.ux.u411');
    Array.prototype.forEach.call(boxes, function (box) {
      var all = box.querySelector('#reg-consent-all') || box.querySelector('.u411-all input');
      var rows = Array.prototype.slice.call(box.querySelectorAll('.u411-row .u411-r'));
      var items = rows.map(function (r) { return r.querySelector('input[type="checkbox"]'); }).filter(Boolean);
      var req = rows.map(function (r) { return r.hasAttribute('data-req'); }), live = box.querySelector('.u411-live'), gen = 0;
      function sync() {
        var n = items.filter(function (i) { return i.checked; }).length;
        if (all) { all.checked = n === items.length && n > 0; all.indeterminate = n > 0 && n < items.length; }
        var ok = items.length > 0 && items.every(function (i, k) { return !req[k] || i.checked; });
        var btn = document.getElementById('reg-submit-btn');
        if (btn) { btn.disabled = !ok; btn.setAttribute('aria-disabled', String(!ok)); }
        if (live) live.textContent = ok ? 'Đã đồng ý các điều khoản bắt buộc' : 'Vui lòng đồng ý các điều khoản bắt buộc';
      }
      if (box.dataset.u411Init !== '1') {
        box.dataset.u411Init = '1';
        if (all) all.addEventListener('change', function () {
          var want = all.checked, g = ++gen; all.indeterminate = false;
          var order = want ? items.map(function (_, idx) { return idx; }) : items.map(function (_, idx) { return items.length - 1 - idx; });
          order.forEach(function (k, j) {
            setTimeout(function () {
              if (!box.isConnected || g !== gen) return;
              items[k].checked = want; sync();
              if (j < order.length - 1 && all) { all.checked = want; all.indeterminate = false; }
            }, rm() ? 0 : j * 110);
          });
        });
        items.forEach(function (i) { i.addEventListener('change', function () { gen += 1; sync(); }); });
      }
      sync();
    });
  };
  var _lastLen = 0;
  window.openDeleteAccountModal = function () {
    var modal = document.getElementById('delete-account-modal');
    if (!modal) return;
    var wordInp = document.getElementById('del-acc-confirm-word'), passInp = document.getElementById('del-acc-password'), errEl = document.getElementById('del-acc-error');
    if (wordInp) wordInp.value = ''; if (passInp) passInp.value = ''; if (errEl) errEl.style.display = 'none';
    _lastLen = 0; window.syncDeleteAccountConfirm(); modal.style.display = 'flex';
    if (typeof window.refreshIcons === 'function') window.refreshIcons();
    setTimeout(function () { if (wordInp) wordInp.focus(); }, rm() ? 0 : 80);
  };
  window.closeDeleteAccountModal = function () {
    var modal = document.getElementById('delete-account-modal');
    if (modal) modal.style.display = 'none';
  };
  window.syncDeleteAccountConfirm = function () {
    var wordInp = document.getElementById('del-acc-confirm-word'), passInp = document.getElementById('del-acc-password'), btn = document.getElementById('btn-confirm-delete-account');
    var raw = wordInp ? wordInp.value : '', norm = raw.trim().toUpperCase(), k = 0;
    while (k < norm.length && norm[k] === 'XOA'[k]) k++;
    Array.prototype.forEach.call(document.querySelectorAll('#delete-account-modal .u269-nm span'), function (s, idx) { s.classList.toggle('is-ok', idx < k); });
    if (wordInp && raw.length > _lastLen && k < norm.length && !rm()) {
      wordInp.classList.remove('is-shake'); void wordInp.offsetWidth; wordInp.classList.add('is-shake');
    }
    _lastLen = raw.length;
    if (btn) btn.disabled = !(norm === 'XOA' && Boolean(passInp && passInp.value.length > 0));
  };
  window.submitDeleteAccountRequest = async function (e) {
    if (e && e.preventDefault) e.preventDefault();
    var word = (document.getElementById('del-acc-confirm-word')?.value || '').trim().toUpperCase(), password = document.getElementById('del-acc-password')?.value || '';
    var btn = document.getElementById('btn-confirm-delete-account'), errEl = document.getElementById('del-acc-error'), errTxt = document.getElementById('del-acc-error-text');
    if (word !== 'XOA' || !password) return;
    if (errEl) errEl.style.display = 'none'; if (btn) btn.disabled = true;
    try {
      var tk = localStorage.getItem('pb_token') || localStorage.getItem('token') || '';
      var res = await fetch('/api/auth/delete-account', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + tk },
        body: JSON.stringify({ confirm_text: word, password: password })
      });
      var data = await res.json().catch(function () { return {}; });
      if (!res.ok) throw new Error(data.error || 'Không thể xử lý yêu cầu xóa tài khoản.');
      window.closeDeleteAccountModal();
      var msg = data.message || 'Yêu cầu xóa tài khoản đã được tiếp nhận.';
      if (typeof window.toast === 'function') window.toast(msg, 'success'); else alert(msg);
      localStorage.clear();
      if (typeof window.logout === 'function') await window.logout(); else window.location.href = '/user';
    } catch (err) {
      if (errTxt) errTxt.textContent = err.message; if (errEl) errEl.style.display = 'flex';
      window.syncDeleteAccountConfirm();
    }
  };
  document.addEventListener('DOMContentLoaded', function () { window.initLucianAccordions(document); window.initLucianConsent(document); });
})();
