(function (root) {
  function sampleTerrainGrid(map, bbox, nx, ny) {
    const dx = (bbox.east - bbox.west) / (nx - 1);
    const dy = (bbox.north - bbox.south) / (ny - 1);
    const rawGrid = [];
    let minEle = Infinity;
    let maxEle = -Infinity;
    let hasTerrainData = false;

    for (let r = 0; r < ny; r++) {
      const lat = bbox.south + r * dy;
      const row = [];
      for (let c = 0; c < nx; c++) {
        const lng = bbox.west + c * dx;
        const ele = map.queryTerrainElevation([lng, lat]);
        if (ele !== null && ele !== undefined) {
          row.push(ele);
          if (ele < minEle) minEle = ele;
          if (ele > maxEle) maxEle = ele;
          hasTerrainData = true;
        } else {
          row.push(0);
        }
      }
      rawGrid.push(row);
    }
    return { rawGrid, minEle, maxEle, hasTerrainData };
  }

  function createContourToggleControl(defaultVisible) {
    class ContourToggleControl {
      onAdd(m) {
        this._map = m;
        this._container = document.createElement('div');
        this._container.className = 'mapboxgl-ctrl mapboxgl-ctrl-group';

        const btnContour = document.createElement('button');
        btnContour.className = 'mapboxgl-ctrl-icon mapbox-ctrl-contour-btn';
        btnContour.type = 'button';
        btnContour.title = 'Bật/Tắt đường đồng mức 1m nông trại (Contour Lines)';
        btnContour.setAttribute('aria-label', 'Toggle Contour Lines');
        btnContour.style.cssText = `display: flex; align-items: center; justify-content: center; width: 29px; height: 29px; font-size: 13px; font-weight: bold; background: ${defaultVisible ? 'rgba(245, 158, 11, 0.25)' : 'transparent'}; color: ${defaultVisible ? '#f59e0b' : '#555'}; border: none; cursor: pointer;`;
        btnContour.innerHTML = '<i data-lucide="mountain-snow" style="width:14px; height:14px;"></i>';

        let isVisible = defaultVisible;
        btnContour.addEventListener('click', () => {
          isVisible = !isVisible;
          const visVal = isVisible ? 'visible' : 'none';
          if (m.getLayer('dense-1m-contour-lines')) m.setLayoutProperty('dense-1m-contour-lines', 'visibility', visVal);
          if (m.getLayer('dense-1m-contour-labels')) m.setLayoutProperty('dense-1m-contour-labels', 'visibility', visVal);
          btnContour.style.background = isVisible ? 'rgba(245, 158, 11, 0.25)' : 'transparent';
          btnContour.style.color = isVisible ? '#f59e0b' : '#555';
          const legendEl = m.getContainer().querySelector('.elevation-legend-widget-container');
          if (legendEl) legendEl.style.display = isVisible ? 'block' : 'none';
        });

        const btnExportA4 = document.createElement('button');
        btnExportA4.className = 'mapboxgl-ctrl-icon mapbox-ctrl-export-a4-btn';
        btnExportA4.type = 'button';
        btnExportA4.title = 'Xuất Bản Vẽ Trang Trại A4 Nằm Ngang (PDF & In bản vẽ)';
        btnExportA4.setAttribute('aria-label', 'Export A4 Farm CAD Drawing');
        btnExportA4.style.cssText = 'display: flex; align-items: center; justify-content: center; width: 29px; height: 29px; font-size: 13px; font-weight: bold; background: transparent; color: #16a34a; border: none; border-top: 1px solid #e2e8f0; cursor: pointer;';
        btnExportA4.innerHTML = '<i data-lucide="ruler" style="width:14px; height:14px;"></i>';
        btnExportA4.addEventListener('click', () => {
          if (typeof root.openPublicFarmA4ExportModal === 'function') {
            root.openPublicFarmA4ExportModal(m);
          } else if (root.PBCertsA4Export) {
            root.PBCertsA4Export.openPublicFarmA4ExportModal(m);
          }
        });

        this._container.appendChild(btnContour);
        this._container.appendChild(btnExportA4);
        if (root.lucide) {
          setTimeout(() => root.lucide.createIcons({ root: this._container }), 10);
        }
        return this._container;
      }

      onRemove() {
        if (this._container && this._container.parentNode) {
          this._container.parentNode.removeChild(this._container);
        }
        this._map = undefined;
      }
    }
    return new ContourToggleControl();
  }

  function addContourLinesToMap(map, options) {
    if (!map) return;
    const opts = options || {};
    const defaultVisible = opts.defaultVisible !== false;
    const showControl = opts.showControl !== false;

    const initContours = () => {
      try {
        const layers = root.PBCertsContourLayers;
        const math = root.PBCertsContourMath;
        layers.ensureBaseContourLayers(map, defaultVisible);

        const updateDense1mContours = () => {
          try {
            const bbox = typeof getFarmBoundingBox === 'function' ? getFarmBoundingBox() : (typeof root.getFarmBoundingBox === 'function' ? root.getFarmBoundingBox() : null);
            if (!bbox) return;
            const interval = 1.0;
            if (map.getZoom() < 13 && map.getSource('dense-1m-contours')) return;
            const sample = sampleTerrainGrid(map, bbox, 45, 45);
            if (!sample.hasTerrainData || sample.minEle === Infinity || sample.maxEle === -Infinity) return;

            const grid = math.smoothGrid(sample.rawGrid, 3);
            const displayMin = Math.round(sample.minEle);
            const displayMax = Math.round(sample.maxEle);
            const geoData = math.buildContourFeatures(grid, bbox, sample.minEle, sample.maxEle, interval, 0);
            const dynamicRamp = typeof buildDynamicColorRamp === 'function'
              ? buildDynamicColorRamp(displayMin, displayMax)
              : (typeof root.buildDynamicColorRamp === 'function' ? root.buildDynamicColorRamp(displayMin, displayMax) : math.getContourColorRamp());

            layers.applyDenseContourData(map, geoData, dynamicRamp, defaultVisible);
            layers.updateLegendWidget(map, displayMin, displayMax, interval);
          } catch (e) {
            console.warn('Lỗi sinh đường đồng mức nông trại:', e);
          }
        };

        let contourTimer = null;
        const debouncedUpdate = () => {
          clearTimeout(contourTimer);
          contourTimer = setTimeout(updateDense1mContours, 500);
        };

        map.on('moveend', debouncedUpdate);
        map.on('idle', debouncedUpdate);
        setTimeout(updateDense1mContours, 1000);

        if (showControl && !map._contourControlAdded) {
          map._contourControlAdded = true;
          map.addControl(createContourToggleControl(defaultVisible), 'top-right');

          const mapContainer = map.getContainer();
          if (mapContainer && !mapContainer.querySelector('.elevation-legend-widget-container')) {
            const legendContainer = document.createElement('div');
            legendContainer.className = 'elevation-legend-widget-container';
            legendContainer.style.cssText = `position: absolute; bottom: 24px; right: 10px; z-index: 8; display: ${defaultVisible ? 'block' : 'none'}; pointer-events: auto;`;
            mapContainer.appendChild(legendContainer);
          }
        }
      } catch (err) {
        console.warn('Cảnh báo hiển thị đường đồng mức:', err);
      }
    };

    if (map.isStyleLoaded()) initContours();
    else map.once('load', initContours);
  }

  root.PBCertsContourControl = {
    addContourLinesToMap: addContourLinesToMap
  };
})(typeof window !== 'undefined' ? window : globalThis);
