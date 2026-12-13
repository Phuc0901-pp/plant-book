(function (root) {
  function parseLngLatPair(rawLat, rawLng) {
    let lat = parseFloat(rawLat);
    let lng = parseFloat(rawLng);
    if (isNaN(lat) || isNaN(lng)) return null;
    if (Math.abs(lat) > 90 && Math.abs(lng) <= 90) {
      const tmp = lat; lat = lng; lng = tmp;
    }
    if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
    return [lng, lat];
  }

  function resolveMapViewState(plant) {
    const validPlant = parseLngLatPair(plant.latitude, plant.longitude);
    if (validPlant) {
      return { centerLng: validPlant[0], centerLat: validPlant[1], initialZoom: 17, hasValidPlantCoords: true };
    }
    let centerLng = 107.241850, centerLat = 10.941520, initialZoom = 16;
    const ring = plant.farm_boundary?.coordinates?.[0];
    if (Array.isArray(ring)) {
      let sumLng = 0, sumLat = 0, validCount = 0;
      for (const pt of ring) {
        if (Array.isArray(pt) && pt.length >= 2) {
          const pair = parseLngLatPair(pt[1], pt[0]);
          if (pair) { sumLng += pair[0]; sumLat += pair[1]; validCount++; }
        }
      }
      if (validCount > 0) { centerLng = sumLng / validCount; centerLat = sumLat / validCount; }
    }
    return { centerLng, centerLat, initialZoom, hasValidPlantCoords: false };
  }

  function switchPlantSatelliteSource(source) {
    root._currentPlantSatSource = source;
    const map = root._publicPlantMap;
    const btnGoogle = document.getElementById('btn-plant-sat-google');
    const btnMapbox = document.getElementById('btn-plant-sat-mapbox');
    if (btnGoogle) {
      btnGoogle.style.background = source === 'google' ? '#059669' : 'transparent';
      btnGoogle.style.color = source === 'google' ? '#ffffff' : '#475569';
    }
    if (btnMapbox) {
      btnMapbox.style.background = source === 'mapbox' ? '#059669' : 'transparent';
      btnMapbox.style.color = source === 'mapbox' ? '#ffffff' : '#475569';
    }
    if (!map) return;
    try {
      if (map.getLayer('google-satellite-layer')) {
        map.setLayoutProperty('google-satellite-layer', 'visibility', source === 'google' ? 'visible' : 'none');
      }
    } catch (err) {
      console.warn('Lỗi chuyển nguồn ảnh vệ tinh:', err);
    }
  }

  function applyMapLayersOnLoad(plantMap, plant, viewState) {
    try {
      if (!plantMap.getSource('google-satellite-src')) {
        plantMap.addSource('google-satellite-src', {
          type: 'raster',
          tiles: ['https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}'],
          tileSize: 256,
          maxzoom: 20,
          attribution: '&copy; Google Satellite'
        });
      }
      if (!plantMap.getLayer('google-satellite-layer')) {
        plantMap.addLayer({
          id: 'google-satellite-layer',
          type: 'raster',
          source: 'google-satellite-src',
          layout: { visibility: (root._currentPlantSatSource || 'google') === 'google' ? 'visible' : 'none' },
          paint: { 'raster-opacity': 1 }
        });
      }
    } catch (layerErr) {
      console.warn('Google satellite source init warning:', layerErr);
    }

    if (plant.farm_boundary && plant.farm_boundary.coordinates) {
      try {
        plantMap.addSource('farm-poly', { type: 'geojson', data: { type: 'Feature', geometry: plant.farm_boundary, properties: {} } });
        plantMap.addLayer({ id: 'farm-poly-fill', type: 'fill', source: 'farm-poly', paint: { 'fill-color': '#22c55e', 'fill-opacity': 0.18 } });
        plantMap.addLayer({ id: 'farm-poly-line', type: 'line', source: 'farm-poly', paint: { 'line-color': '#22c55e', 'line-width': 2.5, 'line-opacity': 0.9 } });

        const bounds = new mapboxgl.LngLatBounds();
        let hasValidBounds = false;
        const coords = plant.farm_boundary.coordinates[0];
        if (Array.isArray(coords)) {
          coords.forEach(pt => {
            if (Array.isArray(pt) && pt.length >= 2) {
              const pair = parseLngLatPair(pt[1], pt[0]);
              if (pair) { bounds.extend(pair); hasValidBounds = true; }
            }
          });
        }
        if (viewState.hasValidPlantCoords) { bounds.extend([viewState.centerLng, viewState.centerLat]); hasValidBounds = true; }
        if (hasValidBounds) plantMap.fitBounds(bounds, { padding: 45, maxZoom: 20, animate: false });
      } catch (e) {
        console.warn('Lỗi vẽ ranh giới trang trại:', e);
      }
    }
    plantMap.resize();
  }

  async function initPlantLocationMap(plant) {
    const mapContainerEl = document.getElementById('plant-location-map');
    if (!mapContainerEl) return;
    const esc = root.PBPlantFormatters.esc;
    let mapboxToken = typeof atob === 'function' ? atob('cGsuZXlKMUlqb2ljR2gxWTIxbGIyMWxieUlzSW1FaU9pSmpiWEYwT1RSNk9HTXdNbkk1TW5OelptZHVNekoxY210cUluMC5JWC1vWndJc1BVRXcxRzEwZVJfSnNR') : '';
    try {
      const tokenRes = await fetch('/api/config/mapbox-token');
      if (tokenRes.ok) {
        const tokenData = await tokenRes.json();
        if (tokenData && tokenData.token) mapboxToken = tokenData.token;
      }
    } catch (e) {
      console.warn('Lỗi tải Mapbox token từ server, dùng token dự phòng:', e.message);
    }

    mapboxgl.accessToken = mapboxToken;
    const viewState = resolveMapViewState(plant);
    try {
      const plantMap = new mapboxgl.Map({
        container: 'plant-location-map',
        style: 'mapbox://styles/mapbox/satellite-streets-v12',
        center: [viewState.centerLng, viewState.centerLat],
        zoom: viewState.initialZoom,
        maxZoom: 22,
        attributionControl: false,
        preserveDrawingBuffer: true
      });
      plantMap.on('error', (e) => {
        if (e && e.error) {
          const msg = String(e.error.message || e.error).toLowerCase();
          if (msg.includes('image') || msg.includes('send') || msg.includes('ajax') || msg.includes('sprite') || msg.includes('svg')) return;
        }
      });
      plantMap.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'top-right');
      plantMap.addControl(new mapboxgl.FullscreenControl(), 'top-right');
      plantMap.addControl(new mapboxgl.AttributionControl({ compact: true }), 'bottom-right');
      root._publicPlantMap = plantMap;

      if (viewState.hasValidPlantCoords) {
        const treeCodeDisplay = esc(plant.tree_code || '1');
        const wrapper = document.createElement('div');
        wrapper.className = 'plant-map-marker-wrap';
        const el = document.createElement('div');
        el.className = 'plant-map-marker';
        el.title = `${plant.plant_type || 'Cây trồng'} - Cây #${treeCodeDisplay}`;
        el.innerHTML = `<i data-lucide="sprout" class="lucide-sm"></i><span class="plant-tree-badge">${treeCodeDisplay}</span>`;
        wrapper.appendChild(el);

        const popupHtml = `<div style="padding:4px 6px; font-family:sans-serif;"><strong style="color:#059669;font-size:13px;">${esc(plant.plant_type || 'Sầu riêng')} — Cây #${treeCodeDisplay}</strong>${plant.plant_variety ? `<br><small style="color:#475569;font-weight:600;">${esc(plant.plant_variety)}</small>` : ''}<br><span style="font-size:11px;color:#64748b;">Trang trại: ${esc(plant.farm_name || 'LK')}</span></div>`;
        root._publicPlantMarker = new mapboxgl.Marker({ element: wrapper, anchor: 'bottom' })
          .setLngLat([viewState.centerLng, viewState.centerLat])
          .setPopup(new mapboxgl.Popup({ offset: 35, closeButton: false }).setHTML(popupHtml))
          .addTo(plantMap);
      } else {
        root._publicPlantMarker = null;
      }

      plantMap.on('load', () => applyMapLayersOnLoad(plantMap, plant, viewState));
      setTimeout(() => { try { plantMap.resize(); } catch (_) {} }, 300);
      setTimeout(() => { try { plantMap.resize(); } catch (_) {} }, 1000);
      root.addEventListener('resize', () => { try { plantMap.resize(); } catch (_) {} });
    } catch (mapErr) {
      console.error('Lỗi khởi tạo bản đồ Mapbox:', mapErr);
    }
  }

  root.PBPlantMap = {
    switchPlantSatelliteSource: switchPlantSatelliteSource,
    initPlantLocationMap: initPlantLocationMap
  };
})(typeof window !== 'undefined' ? window : globalThis);
