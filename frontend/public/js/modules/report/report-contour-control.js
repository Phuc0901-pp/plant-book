(function (root) {
  function updateLegendWidget(map, minEle, maxEle, interval) {
    var legendContainer = map.getContainer().querySelector('.elevation-legend-widget-container');
    if (!legendContainer) return;
    var minE = Math.floor(minEle);
    var maxE = Math.ceil(maxEle);
    var midE = Math.round((maxE + minE) / 2);
    var stepTxt = interval ? ' (' + interval + 'm)' : '';

    legendContainer.innerHTML =
      '<div style="background: rgba(10, 25, 18, 0.92); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px); border: 1px solid rgba(255, 255, 255, 0.2); border-radius: 12px; padding: 10px 12px; box-shadow: 0 6px 20px rgba(0,0,0,0.6); color: #fff; font-family: system-ui, -apple-system, sans-serif; display: flex; flex-direction: column; align-items: center; min-width: 90px; pointer-events: auto;">' +
      '<div style="font-size:9.5px; font-weight:800; text-transform:uppercase; color:#9ca3af; margin-bottom:8px; letter-spacing:0.5px; text-align:center;">Cao độ' + stepTxt + '</div>' +
      '<div style="display:flex; align-items:center; gap:10px;">' +
      '<div style="width: 12px; height: 140px; border-radius: 6px; background: linear-gradient(to top, #1d4ed8, #22c55e, #ef4444); border: 1px solid rgba(255,255,255,0.3); box-shadow: inset 0 0 4px rgba(0,0,0,0.3);"></div>' +
      '<div style="display:flex; flex-direction:column; justify-content:space-between; height:140px; font-size:11px; font-weight:800;">' +
      '<span style="color:#ef4444; text-shadow:0 1px 2px #000;">' + maxE + ' m</span>' +
      '<span style="color:#eab308; text-shadow:0 1px 2px #000;">' + midE + ' m</span>' +
      '<span style="color:#38bdf8; text-shadow:0 1px 2px #000;">' + minE + ' m</span>' +
      '</div></div></div>';
  }

  function addContourToggleAndLegend(map, defaultVisible) {
    if (map._contourControlAdded) return;
    map._contourControlAdded = true;

    function ContourToggleControl() {}
    ContourToggleControl.prototype.onAdd = function (m) {
      this._map = m;
      this._container = document.createElement('div');
      this._container.className = 'mapboxgl-ctrl mapboxgl-ctrl-group';

      var btn = document.createElement('button');
      btn.className = 'mapboxgl-ctrl-icon mapbox-ctrl-contour-btn';
      btn.type = 'button';
      btn.title = 'Bật/Tắt đường đồng mức 1m nông trại (Contour Lines)';
      btn.setAttribute('aria-label', 'Toggle Contour Lines');
      btn.style.cssText = 'display: flex; align-items: center; justify-content: center; width: 29px; height: 29px; font-size: 13px; font-weight: bold; background: ' + (defaultVisible ? 'rgba(245, 158, 11, 0.25)' : 'transparent') + '; color: ' + (defaultVisible ? '#f59e0b' : '#555') + '; border: none; cursor: pointer;';
      btn.innerHTML = '⛰️';

      var isVisible = defaultVisible;
      btn.onclick = function () {
        isVisible = !isVisible;
        var visVal = isVisible ? 'visible' : 'none';
        if (m.getLayer('dense-1m-contour-lines')) m.setLayoutProperty('dense-1m-contour-lines', 'visibility', visVal);
        if (m.getLayer('dense-1m-contour-labels')) m.setLayoutProperty('dense-1m-contour-labels', 'visibility', visVal);
        btn.style.background = isVisible ? 'rgba(245, 158, 11, 0.25)' : 'transparent';
        btn.style.color = isVisible ? '#f59e0b' : '#555';
        var legendEl = m.getContainer().querySelector('.elevation-legend-widget-container');
        if (legendEl) legendEl.style.display = isVisible ? 'block' : 'none';
      };

      this._container.appendChild(btn);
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
      legendContainer.style.cssText = 'position: absolute; bottom: 24px; right: 10px; z-index: 8; display: ' + (defaultVisible ? 'block' : 'none') + '; pointer-events: auto;';
      mapContainer.appendChild(legendContainer);
    }
  }

  root.PBReportContourControl = {
    updateLegendWidget: updateLegendWidget,
    addContourToggleAndLegend: addContourToggleAndLegend
  };
})(typeof window !== 'undefined' ? window : globalThis);
