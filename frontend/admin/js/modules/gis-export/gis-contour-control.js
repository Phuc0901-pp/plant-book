(function (root) {
  function getUtils() {
    return root.PBAdminGisExportUtils || {};
  }

  function updateLegendWidget(map, minEle, maxEle, interval) {
    if (!map || !map.getContainer) return;
    var legendContainer = map.getContainer().querySelector('.elevation-legend-widget-container');
    if (!legendContainer) return;
    var minE = Math.floor(minEle);
    var maxE = Math.ceil(maxEle);
    var midE = Math.round((maxE + minE) / 2);
    var stepTxt = interval ? ' (' + interval + 'm)' : '';
    legendContainer.innerHTML =
      '<div style="background:rgba(10,25,18,0.92);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);border:1px solid rgba(255,255,255,0.2);border-radius:12px;padding:10px 12px;box-shadow:0 6px 20px rgba(0,0,0,0.6);color:#fff;font-family:system-ui,-apple-system,sans-serif;display:flex;flex-direction:column;align-items:center;min-width:90px;pointer-events:auto;">' +
        '<div style="font-size:9.5px;font-weight:800;text-transform:uppercase;color:#9ca3af;margin-bottom:8px;letter-spacing:0.5px;text-align:center;">Cao độ' + stepTxt + '</div>' +
        '<div style="display:flex;align-items:center;gap:10px;">' +
          '<div style="width:12px;height:140px;border-radius:6px;background:linear-gradient(to top,#000080,#0000cd,#0000ff,#0066ff,#0099ff,#00c8ff,#00f0ff,#00ffc8,#00ff99,#00ff33,#66ff00,#a6ff00,#ccff00,#ffff00,#ffcc00,#ff9900,#ff6600,#ff3300,#ff0000,#cc0000,#800000);border:1px solid rgba(255,255,255,0.3);box-shadow:inset 0 0 4px rgba(0,0,0,0.3);"></div>' +
          '<div class="tabular-nums" style="display:flex;flex-direction:column;justify-content:space-between;height:140px;font-size:11px;font-weight:800;">' +
            '<span style="color:#ef4444;text-shadow:0 1px 2px #000;">' + maxE + ' m</span>' +
            '<span style="color:#eab308;text-shadow:0 1px 2px #000;">' + midE + ' m</span>' +
            '<span style="color:#38bdf8;text-shadow:0 1px 2px #000;">' + minE + ' m</span>' +
          '</div>' +
        '</div>' +
      '</div>';
  }

  function makeCtrlBtn(cls, tooltip, ariaLabel, styleCss, svgHtml) {
    var btn = document.createElement('button');
    btn.className = 'mapboxgl-ctrl-icon ' + cls;
    btn.type = 'button';
    btn.setAttribute('data-ux-tooltip', tooltip);
    btn.setAttribute('data-ux-placement', 'below');
    btn.setAttribute('aria-label', ariaLabel);
    btn.style.cssText = styleCss;
    btn.innerHTML = svgHtml;
    return btn;
  }

  function styleContourBtn(btn, visible) {
    btn.style.background = visible ? '#fef3c7' : 'transparent';
    btn.style.color = visible ? '#d97706' : '#64748b';
  }

  function addContourToggleControl(map, onRefreshNeeded) {
    if (!map || map._contourControlAdded) return;
    map._contourControlAdded = true;
    var utils = getUtils();

    function ContourToggleControl() {}
    ContourToggleControl.prototype.onAdd = function (m) {
      this._map = m;
      this._container = document.createElement('div');
      this._container.className = 'mapboxgl-ctrl mapboxgl-ctrl-group';
      var baseStyle = 'display:flex;align-items:center;justify-content:center;width:29px;height:29px;border:none;cursor:pointer;';
      var btnContour = makeCtrlBtn(
        'mapbox-ctrl-contour-btn',
        'Bật/Tắt đường đồng mức nông trại (Contour Lines)',
        'Toggle Contour Lines',
        baseStyle,
        '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="display:block;"><path d="m8 3 4 8 5-5 5 15H2L8 3z"/><path d="m4.14 15.08 2.86-2.86 5 5"/></svg>'
      );
      styleContourBtn(btnContour, m._contoursVisible !== false);
      btnContour.addEventListener('click', function () {
        var nextVis = !(m._contoursVisible !== false);
        m._contoursVisible = nextVis;
        var visVal = nextVis ? 'visible' : 'none';
        if (m.getLayer('dense-1m-contour-lines')) m.setLayoutProperty('dense-1m-contour-lines', 'visibility', visVal);
        if (m.getLayer('dense-1m-contour-labels')) m.setLayoutProperty('dense-1m-contour-labels', 'visibility', visVal);
        if (m.getLayer('dense-1m-contour-labels-major')) m.setLayoutProperty('dense-1m-contour-labels-major', 'visibility', visVal);
        styleContourBtn(btnContour, nextVis);
        var legendEl = m.getContainer().querySelector('.elevation-legend-widget-container');
        if (legendEl) legendEl.style.display = nextVis ? 'block' : 'none';
        if (nextVis && typeof onRefreshNeeded === 'function') onRefreshNeeded();
      });

      var btnImportDrawing = makeCtrlBtn(
        'mapbox-ctrl-drawing-btn',
        'Hồ sơ bản vẽ CAD & Phủ bản vẽ quy hoạch (CAD / Image Overlay)',
        'Import CAD Drawing Overlay',
        baseStyle + 'background:transparent;color:#2563eb;border-top:1px solid #e2e8f0;',
        '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="display:block;"><path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.9a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/></svg>'
      );
      btnImportDrawing.addEventListener('click', function () {
        if (typeof root.openDesignDrawingModal === 'function') root.openDesignDrawingModal();
      });

      var btnExportA4 = makeCtrlBtn(
        'mapbox-ctrl-export-a4-btn',
        'Xuất Bản Vẽ Trang Trại A4 Nằm Ngang (PDF & In bản vẽ)',
        'Export A4 Farm CAD Drawing',
        baseStyle + 'background:transparent;color:#059669;border-top:1px solid #e2e8f0;',
        '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="display:block;"><circle cx="12" cy="5" r="2"/><path d="m3.2 21 7.8-13.8"/><path d="m20.8 21-7.8-13.8"/><path d="m9 15 6 0"/></svg>'
      );
      btnExportA4.addEventListener('click', function () {
        if (typeof root.openAdminFarmA4ExportModal === 'function') root.openAdminFarmA4ExportModal(m);
      });

      this._container.appendChild(btnContour);
      this._container.appendChild(btnImportDrawing);
      this._container.appendChild(btnExportA4);
      if (typeof utils.initTooltips === 'function') utils.initTooltips(this._container);
      return this._container;
    };
    ContourToggleControl.prototype.onRemove = function () {
      if (this._container && this._container.parentNode) {
        this._container.parentNode.removeChild(this._container);
      }
      this._map = undefined;
    };

    map.addControl(new ContourToggleControl(), 'top-right');
    var mapContainer = map.getContainer();
    if (mapContainer && !mapContainer.querySelector('.elevation-legend-widget-container')) {
      var legendContainer = document.createElement('div');
      legendContainer.className = 'elevation-legend-widget-container';
      var isVis = map._contoursVisible !== false;
      legendContainer.style.cssText = 'position:absolute;bottom:24px;right:10px;z-index:8;display:' + (isVis ? 'block' : 'none') + ';pointer-events:auto;';
      mapContainer.appendChild(legendContainer);
    }
  }

  function updateTerrainStatus(map, options, statusItem) {
    if (!map || !statusItem) return;
    map._lastTerrainStatus = statusItem;
    var host = (options && options.alertContainer) || document.getElementById('gis-terrain-alert-host');
    if (host && root.LucianAlert072 && typeof root.LucianAlert072.mount === 'function') {
      root.LucianAlert072.mount(host, [statusItem], {
        title: 'Kiểm định địa hình & Đường đồng mức',
        emptyTitle: 'Địa hình ổn định',
        showAgain: false
      });
    }
  }

  root.PBAdminGisExportContourControl = {
    updateLegendWidget: updateLegendWidget,
    addContourToggleControl: addContourToggleControl,
    updateTerrainStatus: updateTerrainStatus
  };
})(typeof window !== 'undefined' ? window : globalThis);
