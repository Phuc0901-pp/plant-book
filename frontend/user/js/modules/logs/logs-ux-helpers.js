(function (root) {
  var TOOLBAR_TIPS = {
    'btn-open-report-library': 'Xem và quản lý các báo cáo đã lưu trong thư viện ứng dụng',
    'btn-open-user-export-logs': 'Xuất báo cáo & sổ nhật ký canh tác điện tử chuẩn VietGAP / Excel',
    'btn-open-selective-log-delete': 'Mở bộ lọc xóa mềm chọn lọc theo ngày, hoạt động, cây',
    'user-log-disease-toggle': 'Lọc nhanh nhật ký cây đang bị bệnh & dịch hại',
    'btn-user-quick-export-csv': 'Xuất nhanh file Excel (.CSV) chuẩn VietGAP / GlobalG.A.P.',
    'btn-toggle-batch-log-mode': 'Bật chế độ tick chọn nhiều dòng để xóa hàng loạt',
    'btn-delete-batch-selected': 'Xóa mềm các nhật ký đã đánh dấu chọn',
    'btn-focus-modal-export-title': 'Đổi tên báo cáo'
  };

  function enhanceToolbarTooltips() {
    if (typeof document === 'undefined') return;
    Object.keys(TOOLBAR_TIPS).forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      var rawTitle = el.getAttribute('title');
      if (rawTitle) {
        if (!el.getAttribute('data-ux-tooltip')) el.setAttribute('data-ux-tooltip', rawTitle);
        el.removeAttribute('title');
      } else if (!el.getAttribute('data-ux-tooltip')) {
        el.setAttribute('data-ux-tooltip', TOOLBAR_TIPS[id]);
      }
    });
    if (root.LucianTooltip076 && typeof root.LucianTooltip076.init === 'function') {
      root.LucianTooltip076.init(document);
    }
  }

  function renderLogPagination(paginationContainer, startIdx, endIdx, totalLogs, curPage, totalPages, onPageChange) {
    if (!paginationContainer) return;
    var summary = document.getElementById('user-logs-pager-summary');
    var mount = document.getElementById('user-logs-pager-mount');
    if (!summary || !mount || !paginationContainer.contains(summary) || !paginationContainer.contains(mount)) {
      paginationContainer.innerHTML =
        '<div id="user-logs-pager-summary" class="tabular-nums" style="font-size:13px; font-weight:600; color:#64748b; display:flex; align-items:center; gap:6px;"></div>' +
        '<div id="user-logs-pager-mount"></div>';
      summary = document.getElementById('user-logs-pager-summary');
      mount = document.getElementById('user-logs-pager-mount');
    }
    if (summary) {
      summary.innerHTML = '<i data-lucide="clipboard-check" class="lucide-sm" style="color:var(--green)"></i> Hiển thị <strong>' + (startIdx + 1) + ' - ' + endIdx + '</strong> / Tổng <strong>' + totalLogs + '</strong> nhật ký';
    }
    if (!mount) return;
    if (root.LucianPager449 && typeof root.LucianPager449.render === 'function') {
      root.LucianPager449.render(mount, {
        page: curPage,
        totalPages: totalPages,
        onChange: function (nextPage) {
          if (typeof onPageChange === 'function') onPageChange(nextPage);
        }
      });
      return;
    }
    mount.innerHTML = '<div style="display:flex; align-items:center; gap:8px;">' +
      '<button type="button" class="btn btn-secondary btn-sm" data-pager-dir="-1"' + (curPage === 1 ? ' disabled style="opacity:0.5;cursor:not-allowed;padding:6px 12px;font-size:12px;"' : ' style="padding:6px 12px;font-size:12px;"') + '><i data-lucide="chevron-left" class="lucide-sm"></i> Trang trước</button>' +
      '<span class="tabular-nums" style="font-size:13px; font-weight:700; color:#1e293b; padding:4px 10px; background:#ffffff; border:1px solid #cbd5e1; border-radius:6px;">' + curPage + ' / ' + totalPages + '</span>' +
      '<button type="button" class="btn btn-secondary btn-sm" data-pager-dir="1"' + (curPage === totalPages ? ' disabled style="opacity:0.5;cursor:not-allowed;padding:6px 12px;font-size:12px;"' : ' style="padding:6px 12px;font-size:12px;"') + '>Trang sau <i data-lucide="chevron-right" class="lucide-sm"></i></button></div>';
    mount.querySelectorAll('[data-pager-dir]').forEach(function (b) {
      b.addEventListener('click', function () {
        var dir = Number(b.getAttribute('data-pager-dir'));
        var next = curPage + dir;
        if (next >= 1 && next <= totalPages && typeof onPageChange === 'function') onPageChange(next);
      });
    });
  }

  root.PBLogsUX = { enhanceToolbarTooltips: enhanceToolbarTooltips, renderLogPagination: renderLogPagination };
})(typeof window !== 'undefined' ? window : globalThis);
