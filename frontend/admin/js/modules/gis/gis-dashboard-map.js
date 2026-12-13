(function (root) {
  function buildDashboardPopupNode(farm, farmColor, esc, onSelectFarm) {
    var box = document.createElement('div');
    box.className = 'map-tooltip';
    var areaStr = farm.area ? Math.round(parseFloat(farm.area)).toLocaleString('vi-VN') : 0;
    box.innerHTML =
      '<h4 style="color:' + farmColor + '"><i data-lucide="home" class="lucide-sm"></i> Trang trại: ' + esc(farm.name) + '</h4>' +
      '<p><i data-lucide="user" class="lucide-sm"></i> Khách hàng: <strong>' + esc(farm.user_name || 'Chưa gán') + '</strong></p>' +
      '<p>Diện tích: <strong class="tabular-nums">' + areaStr + ' m²</strong></p>' +
      '<div style="margin-top:8px"><button type="button" class="btn btn-primary btn-sm" data-dash-view-farm="' + esc(farm.id) + '">Xem trang trại</button></div>';
    var btn = box.querySelector('[data-dash-view-farm]');
    if (btn) {
      btn.addEventListener('click', function () {
        if (typeof onSelectFarm === 'function') onSelectFarm(farm.id);
      });
    }
    return box;
  }

  function updateDashboardFarmPins(currentZoom) {
    if (typeof document === 'undefined' || !document.querySelectorAll) return;
    var isCloseZoom = currentZoom >= 12;
    document.querySelectorAll('.farm-dashboard-pin').forEach(function (el) {
      el.classList.toggle('is-full', isCloseZoom);
      el.classList.toggle('is-dot', !isCloseZoom);
    });
  }

  function initDashboardMap(farms, plants, deps) {
    var mapContainer = typeof document !== 'undefined' ? document.getElementById('dashboard-map') : null;
    if (!mapContainer) return null;

    var esc = deps.esc || (root.PBAdminGisUx ? root.PBAdminGisUx.defaultEsc : function (v) { return String(v || ''); });
    if (root.dashboardMap) {
      try { root.dashboardMap.remove(); } catch (_) {}
      root.dashboardMap = null;
    }
    root.dashboardMarkers = [];
    mapContainer.innerHTML = '';

    var mapDiv = document.createElement('div');
    mapDiv.style.width = '100%';
    mapDiv.style.height = '100%';
    mapContainer.appendChild(mapDiv);

    var map = new deps.mapboxgl.Map({
      container: mapDiv,
      style: 'mapbox://styles/mapbox/satellite-streets-v12',
      center: [107.1, 11.6],
      zoom: 6.2,
      maxZoom: 22,
      preserveDrawingBuffer: true
    });
    root.dashboardMap = map;

    map.on('zoom', function () {
      var zoom = map.getZoom();
      mapDiv.classList.toggle('low-zoom', zoom < 16.5);
      updateDashboardFarmPins(zoom);
    });
    if (map.getZoom() < 16.5) mapDiv.classList.add('low-zoom');

    map.addControl(new deps.mapboxgl.NavigationControl());
    map.addControl(new deps.mapboxgl.FullscreenControl(), 'top-right');
    if (root.PBAdminGisUx) root.PBAdminGisUx.enhanceGisToolbarTooltips(mapContainer);

    var openFarmDetail = function (farmId) {
      if (typeof deps.showPage === 'function') deps.showPage('gis');
      if (typeof deps.selectFarm === 'function') deps.selectFarm(farmId);
    };

    var onMapLoad = function () {
      var bounds = new deps.mapboxgl.LngLatBounds();
      var hasBounds = false;

      (farms || []).forEach(function (farm) {
        var farmColor = deps.getCustomerColor(farm.user_id);
        var center = deps.getFarmExactGpsCenter(farm, plants);
        var polyRing = deps.getFarmPolygonGeoJson(farm);

        if (polyRing) {
          var farmSourceId = 'farm-source-' + farm.id;
          var farmLayerId = 'farm-layer-' + farm.id;
          var farmOutlineId = 'farm-outline-' + farm.id;
          if (!map.getSource(farmSourceId)) {
            map.addSource(farmSourceId, {
              type: 'geojson',
              data: { type: 'Feature', geometry: { type: 'Polygon', coordinates: [polyRing] } }
            });
            map.addLayer({ id: farmLayerId, type: 'fill', source: farmSourceId, paint: { 'fill-color': farmColor, 'fill-opacity': 0.35 } });
            map.addLayer({ id: farmOutlineId, type: 'line', source: farmSourceId, paint: { 'line-color': farmColor, 'line-width': 2.5 } });
            map.on('click', farmLayerId, function (e) {
              new deps.mapboxgl.Popup()
                .setLngLat(e.lngLat)
                .setDOMContent(buildDashboardPopupNode(farm, farmColor, esc, openFarmDetail))
                .addTo(map);
            });
            map.on('mouseenter', farmLayerId, function () { map.getCanvas().style.cursor = 'pointer'; });
            map.on('mouseleave', farmLayerId, function () { map.getCanvas().style.cursor = ''; });
          }
        }

        if (center) {
          var centerLng = center[0];
          var centerLat = center[1];
          if (centerLng >= 102 && centerLng <= 112 && centerLat >= 9 && centerLat <= 23) {
            bounds.extend([centerLng, centerLat]);
            hasBounds = true;
          }
          var pinEl = document.createElement('div');
          var initialZoom = map.getZoom ? map.getZoom() : 6.2;
          pinEl.className = 'farm-dashboard-pin ' + (initialZoom >= 12 ? 'is-full' : 'is-dot');
          pinEl.innerHTML =
            '<div class="farm-pin-dot-wrap" data-ux-tooltip="Trang trại: ' + esc(farm.name) + ' (Bấm để phóng to)" aria-label="Trang trại: ' + esc(farm.name) + '">' +
              '<div class="farm-pin-pulse" style="background:' + farmColor + ';"></div>' +
              '<div class="farm-pin-dot" style="background:' + farmColor + ';"><i data-lucide="home" class="lucide-sm" style="font-size:7.5px; color:#ffffff;"></i></div>' +
            '</div>' +
            '<div class="farm-pin-badge" style="background:' + farmColor + ';">' +
              '<i data-lucide="home" class="lucide-sm"></i> ' + esc(farm.name) +
              (farm.user_name ? '<small class="farm-pin-user">👤 ' + esc(farm.user_name) + '</small>' : '') +
            '</div>';

          pinEl.addEventListener('click', function (ev) {
            if (map.getZoom() < 12) {
              ev.stopPropagation();
              map.flyTo({ center: [centerLng, centerLat], zoom: 15.5, essential: true, duration: 1000 });
            }
          });

          var farmMarker = new deps.mapboxgl.Marker({ element: pinEl, anchor: 'center' })
            .setLngLat([centerLng, centerLat])
            .setPopup(new deps.mapboxgl.Popup({ offset: 20 }).setDOMContent(buildDashboardPopupNode(farm, farmColor, esc, openFarmDetail)))
            .addTo(map);
          root.dashboardMarkers.push({ marker: farmMarker, element: pinEl });
        }
      });

      if (hasBounds) map.fitBounds(bounds, { padding: 50, minZoom: 6.0, maxZoom: 13, duration: 800 });
      else map.flyTo({ center: [107.1, 11.6], zoom: 6.2, duration: 800 });

      updateDashboardFarmPins(map.getZoom());
      if (typeof root.currentDashboardFilter !== 'undefined' && root.currentDashboardFilter !== 'all' && typeof root.filterDashboard === 'function') {
        root.filterDashboard(root.currentDashboardFilter);
      }
      if (root.PBAdminGisUx) root.PBAdminGisUx.enhanceGisToolbarTooltips(mapContainer);
    };

    if (map.isStyleLoaded() || map.loaded()) onMapLoad();
    else map.once('load', onMapLoad);

    setTimeout(function () {
      try { if (map) map.resize(); } catch (_) {}
    }, 250);
    return map;
  }

  root.PBAdminGisDashboardMap = {
    buildDashboardPopupNode: buildDashboardPopupNode,
    updateDashboardFarmPins: updateDashboardFarmPins,
    initDashboardMap: initDashboardMap
  };
})(typeof window !== 'undefined' ? window : globalThis);
