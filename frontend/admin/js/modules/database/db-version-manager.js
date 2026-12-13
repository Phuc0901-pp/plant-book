(function (root) {
  function defaultEsc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function loadVersionManagerData(apiFn, toastFn, onActivate, escFn) {
    var esc = escFn || defaultEsc;
    return apiFn('/version').then(function (activeData) {
      if (activeData) {
        var tag = activeData.versionTag || activeData.version_tag || ('v' + activeData.version);
        var build = activeData.buildNumber || activeData.build_number || 1;
        var platform = activeData.platform || 'all';
        var minVer = activeData.minSupportedVersion || activeData.min_supported_version || '1.0.0';
        var apk = activeData.apkUrl || activeData.apk_url || '/PlantBook-Mobile-ERP-v1.3.5-universal.apk';
        var notes = activeData.releaseNotes || activeData.release_notes || '';
        var updateDate = activeData.updatedAt ? new Date(activeData.updatedAt).toLocaleString('vi-VN') : 'Mới';
        var setText = function (id, val) { var el = document.getElementById(id); if (el) el.textContent = val; };
        var fillInput = function (id, val) { var el = document.getElementById(id); if (el && !el.value) el.value = val; };
        setText('ver-active-tag-badge', tag);
        setText('ver-active-build', build);
        setText('ver-active-platform', platform === 'all' ? 'Web App & Mobile (Android/iOS)' : platform);
        setText('ver-active-min', minVer);
        setText('ver-active-date', updateDate);
        fillInput('ver-input-tag', tag);
        fillInput('ver-input-build', parseInt(build, 10) + 1);
        fillInput('ver-input-min', minVer);
        fillInput('ver-input-apk', apk);
        fillInput('ver-input-notes', notes);
      }
      return apiFn('/version/history');
    }).then(function (historyRes) {
      var tbody = document.getElementById('ver-history-table-body');
      var countEl = document.getElementById('ver-history-count');
      var rows = (historyRes && historyRes.data) || [];
      if (countEl) { countEl.classList.add('tabular-nums'); countEl.textContent = rows.length; }
      if (!tbody) return;
      var tbl = tbody.closest ? tbody.closest('table') : null;
      if (tbl && tbl.parentElement) tbl.parentElement.classList.add('pb-table-scroll');
      tbody.__pbOnActivate = onActivate;
      if (!tbody.dataset || tbody.dataset.dbVerBound !== '1') {
        if (tbody.dataset) tbody.dataset.dbVerBound = '1';
        tbody.addEventListener('click', function (e) {
          var btn = e.target && e.target.closest ? e.target.closest('[data-version-activate]') : null;
          if (btn && typeof tbody.__pbOnActivate === 'function') tbody.__pbOnActivate(Number(btn.getAttribute('data-version-activate')));
        });
      }
      if (rows.length === 0) {
        tbody.innerHTML = '<tr><td colspan="8" style="text-align:center; padding:30px; color:#64748b;">Chưa có lịch sử phiên bản nào trong CSDL.</td></tr>';
        return;
      }
      tbody.innerHTML = rows.map(function (r) {
        var isActive = !!r.is_active;
        var createdDate = r.created_at ? new Date(r.created_at).toLocaleString('vi-VN') : '--';
        var isForce = !!r.force_update;
        return '<tr style="border-bottom:1px solid #f1f5f9; ' + (isActive ? 'background:#f0fdf4;' : '') + '">' +
          '<td style="padding:12px 14px; font-weight:800; color:#0f172a;"><span class="tabular-nums" style="background:' + (isActive ? '#10b981' : '#64748b') + '; color:#fff; padding:3px 10px; border-radius:100px; font-size:12px;">' + esc(r.version_tag) + '</span></td>' +
          '<td class="tabular-nums" style="padding:12px 14px; font-weight:700; color:#334155;">#' + esc(r.build_number) + '</td>' +
          '<td style="padding:12px 14px; font-size:12px; color:#475569;"><span class="badge" style="background:#f1f5f9; color:#334155; border:1px solid #cbd5e1;">' + esc(r.platform || 'all') + '</span></td>' +
          '<td style="padding:12px 14px; font-size:12.5px; color:#334155; max-width:280px; line-height:1.4;">' + esc(r.release_notes || 'Không có ghi chú') + '</td>' +
          '<td style="padding:12px 14px; text-align:center;">' + (isForce ? '<span style="color:#dc2626; font-weight:800; font-size:11px; background:#fee2e2; padding:2px 8px; border-radius:4px; border:1px solid #fca5a5;">BẮT BUỘC</span>' : '<span style="color:#64748b; font-size:11px;">Tùy chọn</span>') + '</td>' +
          '<td class="tabular-nums" style="padding:12px 14px; font-size:11.5px; color:#64748b; white-space:nowrap;">' + esc(createdDate) + '</td>' +
          '<td style="padding:12px 14px; text-align:center;">' + (isActive ? '<span style="color:#16a34a; font-weight:800; font-size:12px; background:#dcfce7; padding:3px 10px; border-radius:100px; border:1px solid #86efac;">ON</span>' : '<span style="color:#94a3b8; font-size:12px;">SAVE</span>') + '</td>' +
          '<td style="padding:12px 14px; text-align:center; white-space:nowrap;">' + (!isActive ? '<button type="button" data-version-activate="' + esc(r.id) + '" class="btn btn-secondary btn-sm" style="font-size:11.5px; padding:4px 10px; border-radius:6px; font-weight:700; background:#f8fafc; border:1.5px solid #cbd5e1; cursor:pointer;">Kích hoạt</button>' : '<span style="font-size:11px; color:#16a34a; font-weight:700;">Hiện hành</span>') + '</td></tr>';
      }).join('');
    }).catch(function (err) {
      if (typeof toastFn === 'function') toastFn('Lỗi khi tải thông tin phiên bản: ' + err.message, 'error');
    });
  }

  function handlePushVersionToDB(e, apiFn, toastFn, onDone) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    var btn = document.getElementById('btn-push-version-submit');
    var originalHtml = btn ? btn.innerHTML : '';
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<i data-lucide="loader-2" class="lucide-spin lucide-sm"></i> Đang lưu vào CSDL...';
    }
    var getVal = function (id) { var el = document.getElementById(id); return el ? el.value : ''; };
    var versionTag = getVal('ver-input-tag').trim();
    var payload = {
      versionTag: versionTag,
      buildNumber: getVal('ver-input-build').trim(),
      platform: getVal('ver-input-platform'),
      minSupportedVersion: getVal('ver-input-min').trim(),
      apkUrl: getVal('ver-input-apk').trim(),
      releaseNotes: getVal('ver-input-notes').trim(),
      forceUpdate: !!(document.getElementById('ver-input-force') && document.getElementById('ver-input-force').checked),
      activateNow: true
    };
    return apiFn('/version', { method: 'POST', body: JSON.stringify(payload) }).then(function (res) {
      if (res && res.success) {
        var tag = (res.data && res.data.version_tag) || versionTag;
        if (typeof toastFn === 'function') toastFn('🚀 Đã đẩy phiên bản [' + tag + '] trực tiếp vào CSDL thành công!', 'success');
        if (typeof onDone === 'function') onDone();
        document.querySelectorAll('.app-version-badge, .app-version-tag, [data-app-version]').forEach(function (el) { el.textContent = tag; });
      } else {
        if (typeof toastFn === 'function') toastFn((res && res.error) || 'Không thể lưu phiên bản vào CSDL', 'error');
      }
    }).catch(function (err) {
      if (typeof toastFn === 'function') toastFn('Lỗi khi đẩy phiên bản vào CSDL: ' + err.message, 'error');
    }).finally(function () {
      if (btn) { btn.disabled = false; btn.innerHTML = originalHtml; }
    });
  }

  function activateVersionInDB(id, apiFn, toastFn, onDone) {
    if (!root.confirm('Bạn có chắc muốn chuyển phiên bản đang hoạt động sang bản này không?')) return Promise.resolve();
    return apiFn('/version/' + id + '/activate', { method: 'PUT' }).then(function (res) {
      if (res && res.success) {
        if (typeof toastFn === 'function') toastFn(res.message || 'Đã kích hoạt phiên bản thành công!', 'success');
        if (typeof onDone === 'function') onDone();
        if (res.data && res.data.version_tag) {
          document.querySelectorAll('.app-version-badge, .app-version-tag, [data-app-version]').forEach(function (el) { el.textContent = res.data.version_tag; });
        }
      }
    }).catch(function (err) {
      if (typeof toastFn === 'function') toastFn('Lỗi khi kích hoạt: ' + err.message, 'error');
    });
  }

  root.PBAdminDbVersion = {
    loadVersionManagerData: loadVersionManagerData,
    handlePushVersionToDB: handlePushVersionToDB,
    activateVersionInDB: activateVersionInDB
  };
})(typeof window !== 'undefined' ? window : globalThis);
