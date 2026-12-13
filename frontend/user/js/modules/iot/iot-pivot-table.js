(function (root) {
  function bindPeriodPills(containerId, onSelect) {
    var wrap = document.getElementById(containerId);
    if (!wrap || wrap.dataset.bound === '1') return;
    wrap.dataset.bound = '1';
    wrap.querySelectorAll('.iot-period-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var nextPeriod = btn.getAttribute('data-period') || 'day';
        wrap.querySelectorAll('.iot-period-btn').forEach(function (b) {
          var isAct = b.getAttribute('data-period') === nextPeriod;
          b.classList.toggle('active', isAct);
          b.setAttribute('aria-pressed', isAct ? 'true' : 'false');
        });
        onSelect(nextPeriod);
      });
    });
  }

  function bindTimelineControls(handlers) {
    bindPeriodPills('iot-rainfall-period-pills', handlers.onRainfallPeriod);
    bindPeriodPills('iot-global-period-pills', handlers.onGlobalPeriod);

    var sortSelect = document.getElementById('iot-table-sort-select');
    if (sortSelect && sortSelect.dataset.bound !== '1') {
      sortSelect.dataset.bound = '1';
      sortSelect.addEventListener('change', function () {
        handlers.onSortChange(sortSelect.value === 'asc' ? 'asc' : 'desc');
      });
    }

    var resetZoomBtn = document.getElementById('iot-btn-reset-zoom');
    if (resetZoomBtn && resetZoomBtn.dataset.bound !== '1') {
      resetZoomBtn.dataset.bound = '1';
      resetZoomBtn.addEventListener('click', function () {
        if (root.PBIotChartsCore) root.PBIotChartsCore.resetAllZoom();
      });
    }

    var kpiToggleBtn = document.getElementById('iot-btn-toggle-kpi-more');
    if (kpiToggleBtn && kpiToggleBtn.dataset.bound !== '1') {
      kpiToggleBtn.dataset.bound = '1';
      kpiToggleBtn.addEventListener('click', handlers.onToggleKpi);
    }
  }

  function makePageButton(label, ariaLabel, isActive, isDisabled, onClick) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'iot-page-btn' + (isActive ? ' active' : '');
    btn.textContent = label;
    btn.disabled = Boolean(isDisabled);
    btn.setAttribute('aria-label', ariaLabel);
    if (isActive) btn.setAttribute('aria-current', 'page');
    btn.addEventListener('click', onClick);
    return btn;
  }

  function renderPivotTablePage(state, page, paginateFn) {
    var fmt = root.PBIotFmt;
    var thead = document.getElementById('iot-normalized-table-head');
    var tbody = document.getElementById('iot-normalized-table-body');
    var pagBar = document.getElementById('iot-telemetry-pagination');
    var pagInfo = document.getElementById('iot-pagination-info');
    var pagBtns = document.getElementById('iot-pagination-controls');

    var paged = paginateFn(state.rows, page, state.pageSize);
    state.page = paged.page;
    var tableCols = Array.isArray(state.tableColumns) ? state.tableColumns : state.columns;

    if (thead) {
      thead.innerHTML = '';
      var trHead = document.createElement('tr');
      var thTime = document.createElement('th');
      thTime.scope = 'col';
      thTime.textContent = 'Cột mốc thời gian (UTC+7)';
      trHead.appendChild(thTime);
      tableCols.forEach(function (col) {
        var th = document.createElement('th');
        th.scope = 'col';
        th.textContent = col.unit ? col.label + ' (' + col.unit + ')' : col.label;
        trHead.appendChild(th);
      });
      thead.appendChild(trHead);
    }

    if (tbody) {
      tbody.innerHTML = '';
      paged.items.forEach(function (row) {
        var tr = document.createElement('tr');
        var tdTime = document.createElement('td');
        tdTime.className = 'tabular-nums';
        if (row.period_label) {
          tdTime.textContent = row.period_label;
        } else if (row.timestamp_utc) {
          var timeEl = document.createElement('time');
          timeEl.dateTime = row.timestamp_utc;
          timeEl.title = row.timestamp_utc;
          var formatted = fmt ? fmt.formatUtcTimestamp(row.timestamp_utc) : row.timestamp_utc;
          timeEl.textContent = (formatted && formatted !== '--') ? formatted : row.timestamp_utc;
          tdTime.appendChild(timeEl);
        } else {
          tdTime.textContent = '--';
        }
        tr.appendChild(tdTime);

        tableCols.forEach(function (col) {
          var td = document.createElement('td');
          td.className = 'tabular-nums';
          var cell = row.values ? row.values[col.key] : null;
          if (cell && cell.value !== undefined && cell.value !== null) {
            td.textContent = fmt ? fmt.formatMetricValue(cell.value, '') : String(cell.value);
          } else {
            td.textContent = '--';
          }
          tr.appendChild(td);
        });
        tbody.appendChild(tr);
      });
    }

    if (pagBar && pagInfo && pagBtns) {
      if (paged.totalRows === 0) {
        pagBar.style.display = 'none';
        return;
      }
      pagBar.style.display = 'flex';
      pagInfo.textContent = 'Hiển thị ' + paged.startIndex + '–' + paged.endIndex + ' / ' + paged.totalRows + ' mốc thời gian (10 dòng/trang)';
      pagBtns.innerHTML = '';
      pagBtns.appendChild(makePageButton('Trước', 'Trang trước', false, paged.page <= 1, function () {
        renderPivotTablePage(state, paged.page - 1, paginateFn);
      }));
      for (var p = 1; p <= paged.totalPages; p++) {
        (function (targetPage) {
          pagBtns.appendChild(makePageButton(String(targetPage), 'Trang ' + targetPage, targetPage === paged.page, false, function () {
            renderPivotTablePage(state, targetPage, paginateFn);
          }));
        })(p);
      }
      pagBtns.appendChild(makePageButton('Sau', 'Trang sau', false, paged.page >= paged.totalPages, function () {
        renderPivotTablePage(state, paged.page + 1, paginateFn);
      }));
    }
  }

  root.PBIotPivot = {
    bindTimelineControls: bindTimelineControls,
    renderPivotTablePage: renderPivotTablePage
  };
})(typeof window !== 'undefined' ? window : globalThis);
