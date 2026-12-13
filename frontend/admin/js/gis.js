function getFarmExactGpsCenter(farm, plants) {
  return window.PBAdminGisGeom.getFarmExactGpsCenter(farm, plants);
}

function getFarmPolygonGeoJson(farm) {
  return window.PBAdminGisGeom.getFarmPolygonGeoJson(farm);
}

function sanitizeCoordinates(rawCoords) {
  return window.PBAdminGisGeom.sanitizeCoordinates(rawCoords);
}

function removeContourLinesFromMap(map) {
  if (!map) return;
  try {
    if (typeof map._cleanupContourListeners === 'function') {
      map._cleanupContourListeners();
      map._cleanupContourListeners = null;
    }
    const layers = ['dense-1m-contour-lines', 'dense-1m-contour-labels', 'dense-1m-contour-labels-major'];
    layers.forEach(l => {
      if (map.getLayer && map.getLayer(l)) map.removeLayer(l);
    });
    if (map.getSource && map.getSource('dense-1m-contours')) {
      map.removeSource('dense-1m-contours');
    }
    const container = map.getContainer ? map.getContainer() : null;
    const legendEl = container ? container.querySelector('.elevation-legend-widget-container') : null;
    if (legendEl) legendEl.remove();
  } catch (err) {
    console.warn('Lỗi gỡ bỏ đường đồng mức:', err);
  }
}
window.removeContourLinesFromMap = removeContourLinesFromMap;

function getDist(p1, p2) {
  return window.PBAdminGisGeom.getDist(p1, p2);
}

function getShortTreeCode(treeCode, plantId) {
  return window.PBAdminGisGeom.getShortTreeCode(treeCode, plantId);
}

function getCustomerColor(userId) {
  return window.PBAdminGisGeom.getCustomerColor(userId);
}

const DEFAULT_MAPBOX_TOKEN = typeof atob === 'function' ? atob('cGsuZXlKMUlqb2ljR2gxWTIxbGIyMWxieUlzSW1FaU9pSmpiWEYwT1RSNk9HTXdNbkk1TW5OelptZHVNekoxY210cUluMC5JWC1vWndJc1BVRXcxRzEwZVJfSnNR') : '';
let mapboxTokenFetched = false;
async function ensureMapboxToken() {
  if (mapboxTokenFetched && mapboxgl.accessToken) return;
  try {
    const res = await fetch(API + '/config/mapbox-token');
    if (res.ok) {
      const data = await res.json();
      if (data && data.token) {
        mapboxgl.accessToken = data.token;
        mapboxTokenFetched = true;
        return;
      }
    }
  } catch (err) {
    console.warn('[Mapbox Admin] Không thể lấy token từ backend (đang khởi động/offline), kích hoạt token dự phòng:', err.message);
  }
  mapboxgl.accessToken = DEFAULT_MAPBOX_TOKEN;
  mapboxTokenFetched = true;
}

let dbMap = null;
let gMap = null;
let drawControl = null;
let activeFarmId = null;
let currentFarms = [];
let currentPlants = [];
let currentSatelliteSource = 'google';
let isGisImportMode = false;
let gisImportTempMarker = null;
let pinningPlantTargetId = null;
let pinningPlantTargetCode = null;
let gisPlantMarkers = [];
let gisFarmMarkers = [];
let currentSidebarPlantSearchQuery = '';
let arePlantMarkersVisible = true;
let gisEdgeMarkers = [];

function _syncPlantInCaches(plant) {
  if (!plant || !plant.id) return;
  if (typeof currentPlants !== 'undefined' && Array.isArray(currentPlants)) {
    const idx = currentPlants.findIndex(p => p.id === plant.id || p.id == plant.id);
    if (idx !== -1) currentPlants[idx] = { ...currentPlants[idx], ...plant };
    else currentPlants.push(plant);
  }
  if (typeof currentFarms !== 'undefined' && Array.isArray(currentFarms)) {
    currentFarms.forEach(f => {
      if (f.plants && Array.isArray(f.plants)) {
        const pIdx = f.plants.findIndex(p => p.id === plant.id || p.id == plant.id);
        if (pIdx !== -1) f.plants[pIdx] = { ...f.plants[pIdx], ...plant };
        else if (f.id === plant.farm_id || f.id == plant.farm_id) f.plants.push(plant);
      }
    });
  }
}

function _updatePlantCoordsInCaches(plantId, lat, lng, locStr) {
  const applyCoords = (p) => {
    p.latitude = lat;
    p.longitude = lng;
    if (locStr !== null && locStr !== undefined) p.location = locStr;
  };
  if (typeof currentPlants !== 'undefined' && Array.isArray(currentPlants)) {
    const pIdx = currentPlants.findIndex(p => String(p.id) === String(plantId));
    if (pIdx !== -1) applyCoords(currentPlants[pIdx]);
  }
  if (typeof currentFarms !== 'undefined' && Array.isArray(currentFarms)) {
    currentFarms.forEach(f => {
      if (f.plants && Array.isArray(f.plants)) {
        const pIdx = f.plants.findIndex(p => String(p.id) === String(plantId));
        if (pIdx !== -1) applyCoords(f.plants[pIdx]);
      }
    });
  }
}

function _getPinCtx() {
  return {
    api,
    esc,
    toast,
    getMap: () => gMap,
    getImportMode: () => isGisImportMode,
    setImportMode: (v) => { isGisImportMode = Boolean(v); },
    getPinTargetId: () => pinningPlantTargetId,
    getPinTargetCode: () => pinningPlantTargetCode,
    setPinTarget: (id, code) => { pinningPlantTargetId = id; pinningPlantTargetCode = code; },
    clearTempMarker: () => {
      if (gisImportTempMarker) {
        gisImportTempMarker.remove();
        gisImportTempMarker = null;
      }
    },
    getMarkers: () => gisPlantMarkers || [],
    updatePlantCoordsInCaches: _updatePlantCoordsInCaches,
    redrawLayersForActiveFarm: () => {
      const activeFarm = activeFarmId ? (currentFarms || []).find(f => String(f.id) === String(activeFarmId)) : null;
      drawFarmsAndPlantsLayers(currentFarms || [], activeFarm ? (activeFarm.plants || []) : (currentPlants || []));
    }
  };
}

async function loadFarmsDropdown() {
  try {
    const farms = await api('/farms');
    const select = document.getElementById('f-farm-id');
    if (select) {
      select.innerHTML = '<option value="">— Không thuộc trang trại nào —</option>' +
        farms.map(f => `<option value="${f.id}">${esc(f.name)}</option>`).join('');
    }
  } catch (err) {
    console.error('Error loading farms for dropdown:', err);
  }
}

function initDashboardMap(farms, plants) {
  return window.PBAdminGisDashboardMap.initDashboardMap(farms, plants, {
    mapboxgl,
    esc,
    showPage,
    selectFarm,
    getCustomerColor,
    getFarmExactGpsCenter,
    getFarmPolygonGeoJson
  });
}
window.initDashboardMap = initDashboardMap;

async function initGisPage(targetFarmId = null) {
  if (targetFarmId) {
    window._pendingSelectFarmId = targetFarmId;
  }

  if (!window._pendingSelectFarmId) {
    activeFarmId = null;
    document.getElementById('gis-back-btn').style.display = 'none';
    document.getElementById('gis-sidebar-title').innerHTML = '<i data-lucide="map" class="lucide-sm" style="color:var(--green)"></i> Trang trại';
    document.getElementById('gis-header-actions').style.display = 'block';
    switchGisView('list');
  }

  try {
    await ensureMapboxToken();
    const [farms, plants, users] = await Promise.all([
      api('/farms'),
      api('/plants'),
      api('/users')
    ]);
    currentFarms = farms;
    currentPlants = plants;

    const filterSelect = document.getElementById('filter-farm-user');
    if (filterSelect) {
      filterSelect.innerHTML = '<option value="all">Tất cả khách hàng (nông hộ)</option>' +
        users.map(u => `<option value="${u.id}">${esc(u.full_name)} (${u.role === 'admin' ? 'Admin' : 'Nông hộ'})</option>`).join('');
    }

    renderFarmsList(farms);
    initGisMap(farms, plants);

    if (window.PBAdminGisUx) {
      window.PBAdminGisUx.registerGisCommands(farms, {
        selectFarm,
        showPage,
        openFarmForm,
        backToFarmsList
      });
      window.PBAdminGisUx.enhanceGisToolbarTooltips(document.getElementById('page-dashboard') || document);
    }

    if (window._pendingSelectFarmId) {
      const farmToSelect = window._pendingSelectFarmId;
      selectFarm(farmToSelect);
    }
  } catch (err) {
    toast('Lỗi tải dữ liệu GIS: ' + err.message, 'error');
  }
}
window.initGisPage = initGisPage;

function switchGisView(view) {
  document.getElementById('gis-view-list').style.display = view === 'list' ? 'block' : 'none';
  document.getElementById('gis-view-form').style.display = view === 'form' ? 'block' : 'none';
  document.getElementById('gis-view-details').style.display = view === 'details' ? 'block' : 'none';
  const footer = document.getElementById('gis-detail-footer');
  if (footer) footer.style.display = view === 'details' ? 'flex' : 'none';
}

function formatSmartArea(val) {
  return window.PBAdminGisFarmList.formatSmartArea(val);
}
window.formatSmartArea = formatSmartArea;

function renderFarmsList(farms) {
  window.PBAdminGisFarmList.renderFarmsList(farms, { esc, selectFarm });
}

function initGisMap(farms, plants) {
  const container = document.getElementById('gis-map');
  if (!container) return;

  if (gMap) {
    drawFarmsAndPlantsLayers(farms, plants);
    try { gMap.resize(); } catch (_) {}
    return;
  }

  container.innerHTML = '';

  gMap = new mapboxgl.Map({
    container: 'gis-map',
    style: 'mapbox://styles/mapbox/satellite-streets-v12',
    center: [106.3, 12.5],
    zoom: 5,
    maxZoom: 22,
    preserveDrawingBuffer: true
  });

  gMap.on('zoom', () => {
    container.classList.toggle('low-zoom', gMap.getZoom() < 16.5);
  });
  if (gMap.getZoom() < 16.5) container.classList.add('low-zoom');

  gMap.addControl(new mapboxgl.NavigationControl());
  gMap.addControl(new mapboxgl.FullscreenControl(), 'top-right');

  drawControl = new MapboxDraw({
    displayControlsDefault: false,
    controls: { polygon: true, trash: true },
    defaultMode: 'simple_select'
  });
  gMap.addControl(drawControl);

  gMap.on('draw.create', updateAreaDisplay);
  gMap.on('draw.update', updateAreaDisplay);
  gMap.on('draw.delete', updateAreaDisplay);
  gMap.on('draw.modechange', () => ensureDrawLayersOnTop(gMap));

  gMap.on('click', (e) => {
    if (!isGisImportMode && !pinningPlantTargetId) return;
    if (drawControl && drawControl.getMode && drawControl.getMode() !== 'simple_select') return;
    const { lng, lat } = e.lngLat;

    if (pinningPlantTargetId) {
      assignGpsToExistingPlant(pinningPlantTargetId, lat, lng);
      return;
    }

    if (gisImportTempMarker) {
      gisImportTempMarker.remove();
      gisImportTempMarker = null;
    }

    const el = document.createElement('div');
    el.className = 'gis-temp-click-pin';
    el.style.cssText = 'font-size:32px; color:#ef4444; filter:drop-shadow(0 4px 10px rgba(0,0,0,0.6)); pointer-events:none;';
    el.innerHTML = '<i data-lucide="map-pin" class="lucide-sm"></i>';

    gisImportTempMarker = new mapboxgl.Marker({ element: el }).setLngLat([lng, lat]).addTo(gMap);
    openPlantModalForGisClick(lng, lat);
  });

  gMap.on('load', () => {
    window.PBAdminGisSatellite.addSatelliteLayers(gMap);
    drawFarmsAndPlantsLayers(farms, plants);
    ensureDrawLayersOnTop(gMap);
    if (window.PBAdminGisUx) {
      window.PBAdminGisUx.enhanceGisToolbarTooltips(container.parentElement || container);
    }
  });

  if (window.PBAdminGisUx) {
    window.PBAdminGisUx.enhanceGisToolbarTooltips(container.parentElement || container);
  }

  setTimeout(() => {
    try { if (gMap) gMap.resize(); } catch (_) {}
  }, 300);
}

function ensureDrawLayersOnTop(map) {
  window.PBAdminGisSatellite.ensureDrawLayersOnTop(map);
}
window.ensureDrawLayersOnTop = ensureDrawLayersOnTop;

function switchSatelliteSource(source) {
  currentSatelliteSource = source;
  window.PBAdminGisSatellite.switchSatelliteSource(gMap, source, toast);
}
window.switchSatelliteSource = switchSatelliteSource;

function cancelAllGisPinModes() {
  window.PBAdminGisPinMode.cancelAllGisPinModes(_getPinCtx());
}
window.cancelAllGisPinModes = cancelAllGisPinModes;

function toggleGisImportMode(forceState) {
  window.PBAdminGisPinMode.toggleGisImportMode(forceState, _getPinCtx());
}

function startPinSinglePlantGps(plantId, treeCode) {
  window.PBAdminGisPinMode.startPinSinglePlantGps(plantId, treeCode, _getPinCtx());
}
window.startPinSinglePlantGps = startPinSinglePlantGps;

async function assignGpsToExistingPlant(plantId, lat, lng) {
  return window.PBAdminGisPinMode.assignGpsToExistingPlant(plantId, lat, lng, _getPinCtx());
}
window.assignGpsToExistingPlant = assignGpsToExistingPlant;

function focusPlantOnGisMap(plantId) {
  const marker = (gisPlantMarkers || []).find(m => String(m._plantId) === String(plantId));
  if (marker && gMap) {
    const lngLat = marker.getLngLat();
    gMap.flyTo({ center: lngLat, zoom: Math.max(gMap.getZoom(), 19), duration: 650 });
    (gisPlantMarkers || []).forEach(m => {
      if (m !== marker && m._popup && m._popup.isOpen()) m._popup.remove();
    });
    if (marker._popup && !marker._popup.isOpen()) {
      marker._popup.setLngLat(lngLat).addTo(gMap);
    }
  } else {
    openPlantModal(plantId);
  }
}
window.focusPlantOnGisMap = focusPlantOnGisMap;

function openAddPlantsManual() {
  openPlantModal(null);
  if (activeFarmId) {
    const select = document.getElementById('f-farm-id');
    if (select) select.value = activeFarmId;
  }
}

async function openPlantModalForGisClick(lng, lat) {
  await openPlantModal(null);
  if (activeFarmId) {
    const farmSelect = document.getElementById('f-farm-id');
    if (farmSelect) farmSelect.value = activeFarmId;
  }
  const latInput = document.getElementById('f-latitude');
  const lngInput = document.getElementById('f-longitude');
  const locInput = document.getElementById('f-location');
  const codeInput = document.getElementById('f-tree-code');
  if (latInput) latInput.value = lat.toFixed(7);
  if (lngInput) lngInput.value = lng.toFixed(7);
  if (locInput) locInput.value = `GPS: ${lat.toFixed(6)}, ${lng.toFixed(6)}`;
  if (codeInput && !codeInput.value) {
    const farmPlantsCount = (currentPlants || []).filter(p => p.farm_id === activeFarmId).length + 1;
    codeInput.value = `CT-${farmPlantsCount.toString().padStart(3, '0')}`;
  }
  const typeInput = document.getElementById('f-plant-type');
  if (typeInput) typeInput.focus();
  toast(`Đã ghim GPS (${lat.toFixed(5)}, ${lng.toFixed(5)}). Hãy nhập thông tin chi tiết cây trồng!`, 'success');
}

window.onPlantSavedHook = function(plant) {
  if (gisImportTempMarker) {
    gisImportTempMarker.remove();
    gisImportTempMarker = null;
  }
  if (plant && plant.id) {
    _syncPlantInCaches(plant);
    const existingMarker = (gisPlantMarkers || []).find(m => m._plantId === plant.id || m._plantId == plant.id);
    const newLat = parseFloat(plant.latitude);
    const newLng = parseFloat(plant.longitude);
    if (existingMarker && !isNaN(newLat) && !isNaN(newLng)) {
      existingMarker.setLngLat([newLng, newLat]);
      if (existingMarker._updatePopupCoords) existingMarker._updatePopupCoords(newLat, newLng);
      if (typeof refreshCurrentSidebarPlantListUI === 'function') refreshCurrentSidebarPlantListUI();
      return;
    }
  }
  if (activeFarmId && typeof currentFarms !== 'undefined') {
    const farm = currentFarms.find(f => f.id === activeFarmId || f.id == activeFarmId);
    if (farm) {
      drawFarmsAndPlantsLayers(currentFarms, farm.plants || []);
      if (typeof refreshCurrentSidebarPlantListUI === 'function') refreshCurrentSidebarPlantListUI();
    }
  } else {
    drawFarmsAndPlantsLayers(currentFarms || [], currentPlants || []);
  }
  if (isGisImportMode) {
    toast('✅ Đã lưu cây mới vào hệ thống GIS! Tiếp tục click bản đồ để nhập cây tiếp theo.', 'info');
  }
};

async function removePlantPointGps(plantId, treeCode) {
  return window.PBAdminGisPinMode.removePlantPointGps(plantId, treeCode, _getPinCtx());
}
window.removePlantPointGps = removePlantPointGps;

function drawFarmsAndPlantsLayers(farms, plants) {
  if (!gMap) return;
  gisPlantMarkers.forEach(m => { try { m.remove(); } catch (_) {} });
  gisPlantMarkers = [];
  gisFarmMarkers.forEach(m => { try { m.remove(); } catch (_) {} });
  gisFarmMarkers = [];

  const bounds = new mapboxgl.LngLatBounds();
  let hasBounds = window.PBAdminGisMapLayers.renderFarmPolygons(gMap, farms, activeFarmId, bounds, selectFarm, getCustomerColor);
  const displayPlants = plants || currentPlants || [];

  window.PBAdminGisMapLayers.syncPlantGpuClusters(gMap, displayPlants);

  displayPlants.forEach(plant => {
    if (!plant.latitude || !plant.longitude) return;
    let lat = parseFloat(plant.latitude);
    let lng = parseFloat(plant.longitude);
    if (isNaN(lat) || isNaN(lng)) return;
    if ((lat < -90 || lat > 90) && (lng >= -90 && lng <= 90)) {
      const tmp = lat; lat = lng; lng = tmp;
    }
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return;

    const marker = window.PBAdminGisMarkers.createPlantMarker({
      map: gMap,
      mapboxgl,
      plant,
      lat,
      lng,
      esc,
      api,
      toast,
      getShortTreeCode,
      openPlantModal,
      removePlantPointGps,
      getMarkers: () => gisPlantMarkers,
      syncPlantInCaches: _syncPlantInCaches
    });
    gisPlantMarkers.push(marker);
    bounds.extend([lng, lat]);
    hasBounds = true;
  });

  if (hasBounds && !activeFarmId) {
    gMap.fitBounds(bounds, { padding: 50, maxZoom: 19, duration: 1000 });
  }

  const activeFarm = activeFarmId ? farms.find(f => f.id === activeFarmId) : null;
  const farmCoords = activeFarm ? activeFarm.polygon_coordinates : null;
  if (farmCoords) addContourLinesToMap(gMap, { farmCoords });
  else removeContourLinesFromMap(gMap);

  if (window.PBAdminGisUx) {
    window.PBAdminGisUx.enhanceGisToolbarTooltips(gMap.getContainer ? gMap.getContainer() : document);
  }
}

function updateAreaDisplay() {
  const data = drawControl.getAll();
  const areaEl = document.getElementById('farm-area-display');
  const haEl = document.getElementById('farm-area-ha');
  if (areaEl) areaEl.classList.add('tabular-nums');
  if (haEl) haEl.classList.add('tabular-nums');
  if (data.features.length > 0) {
    const areaVal = turf.area(data.features[0]);
    if (areaEl) areaEl.textContent = Math.round(areaVal).toLocaleString('vi-VN') + ' m²';
    if (haEl) haEl.textContent = (areaVal / 10000).toFixed(2);
    window._lastDrawnArea = areaVal;
  } else {
    if (areaEl) areaEl.textContent = '0 m²';
    if (haEl) haEl.textContent = '0';
    window._lastDrawnArea = 0;
  }
}

async function loadUsersDropdown(selectedUserId = '', farmId = null) {
  try {
    const users = await api('/users');
    const select = document.getElementById('farm-user-id');
    if (select) {
      select.innerHTML = '<option value="">— Chưa gán cho ai —</option>' +
        users.map(u => {
          const isSelected = (selectedUserId && u.id == selectedUserId) || (farmId && u.farm_id == farmId);
          const roleLabel = u.role === 'admin' ? ' (Admin)' : ' (Nông hộ)';
          return `<option value="${u.id}" ${isSelected ? 'selected' : ''}>${esc(u.full_name)}${roleLabel}</option>`;
        }).join('');
    }
  } catch (err) {
    console.error('Error loading users for dropdown:', err);
  }
}

function enableDirectSelectMode() {
  if (!drawControl) return;
  const all = drawControl.getAll();
  if (all && all.features && all.features.length > 0) {
    const featureId = all.features[0].id;
    if (featureId) {
      ensureDrawLayersOnTop(gMap);
      drawControl.changeMode('direct_select', { featureId });
      toast('Đã bật chế độ chỉnh đỉnh: Hãy kéo các điểm tròn trắng trên ranh giới để đổi hình dạng!', 'info');
    }
  } else {
    toast('Chưa có ranh giới nào được vẽ. Hãy bấm "Vẽ lại mới" để vẽ!', 'warning');
  }
}
window.enableDirectSelectMode = enableDirectSelectMode;

function enableRedrawPolygonMode() {
  if (!drawControl) return;
  drawControl.deleteAll();
  updateAreaDisplay();
  ensureDrawLayersOnTop(gMap);
  drawControl.changeMode('draw_polygon');
  toast('Chế độ vẽ mới: Nhấp chuột trên bản đồ để chấm các đỉnh ranh giới.', 'info');
}
window.enableRedrawPolygonMode = enableRedrawPolygonMode;

function clearDrawnPolygon() {
  if (!drawControl) return;
  drawControl.deleteAll();
  updateAreaDisplay();
  toast('Đã xóa ranh giới đang vẽ', 'info');
}

async function openFarmForm() {
  activeFarmId = null;
  gisEdgeMarkers.forEach(m => { try { m.remove(); } catch (_) {} });
  gisEdgeMarkers = [];
  if (gMap) removeContourLinesFromMap(gMap);
  clearGisGpsBeacon();

  document.getElementById('gis-back-btn').style.display = 'block';
  document.getElementById('gis-sidebar-title').textContent = 'Tạo Trang trại';
  document.getElementById('gis-header-actions').style.display = 'none';
  switchGisView('form');

  document.getElementById('farm-name').value = '';
  document.getElementById('farm-desc').value = '';
  if (document.getElementById('farm-puc-code')) document.getElementById('farm-puc-code').value = '';
  if (document.getElementById('farm-vietgap-cert')) document.getElementById('farm-vietgap-cert').value = '';
  if (document.getElementById('farm-vietgap-org')) document.getElementById('farm-vietgap-org').value = '';
  if (document.getElementById('farm-gps-smart-input')) document.getElementById('farm-gps-smart-input').value = '';
  if (document.getElementById('farm-gps-lat')) document.getElementById('farm-gps-lat').value = '';
  if (document.getElementById('farm-gps-lng')) document.getElementById('farm-gps-lng').value = '';
  document.getElementById('farm-area-display').textContent = '0 m²';
  document.getElementById('farm-area-ha').textContent = '0';
  if (document.getElementById('farm-perm-plants')) document.getElementById('farm-perm-plants').checked = true;
  if (document.getElementById('farm-perm-history')) document.getElementById('farm-perm-history').checked = true;
  if (document.getElementById('farm-perm-supplies')) document.getElementById('farm-perm-supplies').checked = true;
  window._lastDrawnArea = 0;

  await loadUsersDropdown();
  drawControl.deleteAll();
  ensureDrawLayersOnTop(gMap);
  drawControl.changeMode('draw_polygon');
  if (window.lucide && typeof window.lucide.createIcons === 'function') lucide.createIcons();
  if (window.PBAdminGisUx) window.PBAdminGisUx.enhanceGisToolbarTooltips(document.getElementById('gis-view-form'));
}

function cancelFarmForm() {
  drawControl.changeMode('simple_select');
  drawControl.deleteAll();
  clearGisGpsBeacon();
  const currentActive = activeFarmId;
  if (currentActive) {
    if (gMap) {
      const farmLayerId = `gis-farm-layer-${currentActive}`;
      const farmOutlineId = `gis-farm-outline-${currentActive}`;
      if (gMap.getLayer(farmLayerId)) gMap.setLayoutProperty(farmLayerId, 'visibility', 'visible');
      if (gMap.getLayer(farmOutlineId)) gMap.setLayoutProperty(farmOutlineId, 'visibility', 'visible');
    }
    selectFarm(currentActive);
  } else {
    initGisPage();
  }
}

async function saveFarm() {
  const name = document.getElementById('farm-name').value.trim();
  const description = document.getElementById('farm-desc').value.trim();
  const user_id = document.getElementById('farm-user-id').value;
  const puc_code = document.getElementById('farm-puc-code')?.value.trim() || null;
  const vietgap_cert_number = document.getElementById('farm-vietgap-cert')?.value.trim() || null;
  const vietgap_cert_org = document.getElementById('farm-vietgap-org')?.value.trim() || null;

  if (!name) {
    toast('Vui lòng nhập tên trang trại!', 'error');
    return;
  }
  const data = drawControl.getAll();
  if (data.features.length === 0) {
    toast('Vui lòng vẽ ranh giới trang trại trên bản đồ!', 'error');
    return;
  }

  const coordinates = data.features[0].geometry.coordinates[0];
  let area = 0;
  try { area = turf.area(data.features[0]); } catch (_) { area = window._lastDrawnArea || 0; }

  const body = {
    name,
    description,
    polygon_coordinates: coordinates,
    area,
    user_id: user_id ? parseInt(user_id) : null,
    puc_code,
    vietgap_cert_number,
    vietgap_cert_org
  };

  try {
    const editingFarmId = activeFarmId;
    const savedFarm = await api(editingFarmId ? `/farms/${editingFarmId}` : '/farms', {
      method: editingFarmId ? 'PUT' : 'POST',
      body: JSON.stringify(body)
    });
    toast(editingFarmId ? 'Đã cập nhật ranh giới trang trại thành công!' : 'Đã tạo trang trại thành công!');
    drawControl.changeMode('simple_select');
    drawControl.deleteAll();
    clearGisGpsBeacon();
    window._plantFiltersLoaded = false;
    await initGisPage((savedFarm && savedFarm.id) || editingFarmId);
  } catch (err) {
    toast('Lỗi lưu trang trại: ' + err.message, 'error');
  }
}

async function selectFarm(farmId, syncUrl = true) {
  if (!farmId) return;
  activeFarmId = farmId;
  window._pendingSelectFarmId = farmId;

  if (syncUrl && typeof window.syncAdminUrl === 'function') {
    window.syncAdminUrl({ page: 'gis', farm: farmId });
  }

  const backBtn = document.getElementById('gis-back-btn');
  if (backBtn) backBtn.style.display = 'block';
  const headerActions = document.getElementById('gis-header-actions');
  if (headerActions) headerActions.style.display = 'none';
  switchGisView('details');

  const renderFarmDetailsUI = (farm) => {
    window.PBAdminGisSidebarPlants.renderFarmDetailsPanel(farm, {
      esc,
      formatSmartArea,
      openUserTierModalFromGis
    });
    window._currentSidebarFarmPlants = Array.isArray(farm.plants) ? farm.plants : [];
    renderCurrentSidebarPlantList();
    if (typeof syncFarmApiStatusUI === 'function') syncFarmApiStatusUI(farm);
    if (window.lucide && typeof window.lucide.createIcons === 'function') lucide.createIcons();
    if (window.PBAdminGisUx) window.PBAdminGisUx.enhanceGisToolbarTooltips(document.getElementById('gis-view-details'));
  };

  const zoomMapToFarm = (farm) => {
    if (!gMap) return;
    try { gMap.resize(); } catch (_) {}
    gMap._contourOffsetLocked = false;
    delete gMap._contourEleOffset;

    drawFarmsAndPlantsLayers(currentFarms, farm.plants || []);
    renderFarmDimensions(farm);

    const bounds = new mapboxgl.LngLatBounds();
    let hasBounds = false;
    const validCoords = sanitizeCoordinates(farm.polygon_coordinates);
    if (validCoords.length > 0) {
      validCoords.forEach(pt => { bounds.extend(pt); hasBounds = true; });
    }
    if (!hasBounds && Array.isArray(farm.plants) && farm.plants.length > 0) {
      farm.plants.forEach(p => {
        if (p.latitude && p.longitude) {
          const lat = parseFloat(p.latitude);
          const lng = parseFloat(p.longitude);
          if (!isNaN(lat) && !isNaN(lng)) { bounds.extend([lng, lat]); hasBounds = true; }
        }
      });
    }
    if (hasBounds) gMap.fitBounds(bounds, { padding: 60, maxZoom: 19.5, duration: 800 });
    if (validCoords.length > 0) addContourLinesToMap(gMap, { farmCoords: validCoords });
    else removeContourLinesFromMap(gMap);
  };

  const cachedFarm = (currentFarms || []).find(f => String(f.id) === String(farmId));
  if (cachedFarm) {
    renderFarmDetailsUI(cachedFarm);
    zoomMapToFarm(cachedFarm);
  }

  try {
    const farm = await api(`/farms/${farmId}`);
    if (window._pendingSelectFarmId === farmId) window._pendingSelectFarmId = null;
    if (String(activeFarmId) !== String(farmId)) return;

    farm.plants = Array.isArray(farm.plants) ? farm.plants.filter(p => p && !p.deleted_at) : [];
    if (typeof currentFarms !== 'undefined' && Array.isArray(currentFarms)) {
      const idx = currentFarms.findIndex(f => String(f.id) === String(farmId));
      if (idx >= 0) currentFarms[idx].plants = farm.plants;
    }
    renderFarmDetailsUI(farm);
    zoomMapToFarm(farm);
  } catch (err) {
    if (!cachedFarm) {
      console.warn('Cannot load farm details:', err.message);
      backToFarmsList();
    }
  }
}
window.selectFarm = selectFarm;

function sortPlantsNaturally(plants) {
  return window.PBAdminGisGeom.sortPlantsNaturally(plants);
}

function renderCurrentSidebarPlantList() {
  let rawPlants = window._currentSidebarFarmPlants || [];
  if (activeFarmId && typeof currentFarms !== 'undefined' && Array.isArray(currentFarms)) {
    const activeFarmObj = currentFarms.find(f => String(f.id) === String(activeFarmId));
    if (activeFarmObj && Array.isArray(activeFarmObj.plants)) rawPlants = activeFarmObj.plants;
  }
  rawPlants = (rawPlants || []).filter(p => p && !p.deleted_at);
  window._currentSidebarFarmPlants = rawPlants;

  window.PBAdminGisSidebarPlants.renderSidebarPlantsList({
    rawPlants,
    searchQuery: currentSidebarPlantSearchQuery,
    pinningPlantTargetId,
    esc,
    sortPlantsNaturally,
    getShortTreeCode,
    startPinSinglePlantGps,
    openPlantModal,
    deletePlantFromGis,
    focusPlantOnGisMap,
    bindPlantTooltips
  });
}

async function deletePlantFromGis(plantId, label) {
  if (!confirm(`Bạn có chắc muốn xóa cây #${label} (ID: ${plantId}) khỏi bản đồ GIS? Có thể khôi phục trong Lịch sử biến động.`)) return;
  try {
    await api(`/plants/${plantId}`, { method: 'DELETE' });
    window._currentSidebarFarmPlants = (window._currentSidebarFarmPlants || []).filter(p => Number(p.id) !== Number(plantId));
    if (typeof currentFarms !== 'undefined' && Array.isArray(currentFarms) && activeFarmId) {
      const farmObj = currentFarms.find(f => String(f.id) === String(activeFarmId));
      if (farmObj && Array.isArray(farmObj.plants)) {
        farmObj.plants = farmObj.plants.filter(p => Number(p.id) !== Number(plantId));
      }
    }
    if (typeof allPlants !== 'undefined' && Array.isArray(allPlants)) {
      allPlants = allPlants.filter(p => Number(p.id) !== Number(plantId));
    }
    renderCurrentSidebarPlantList();
    if (typeof drawFarmsAndPlantsLayers === 'function') {
      drawFarmsAndPlantsLayers(currentFarms || [], window._currentSidebarFarmPlants);
    }
    if (typeof toast === 'function') toast(`Đã xóa cây #${label} thành công.`, 'success');
  } catch (err) {
    if (typeof toast === 'function') toast('Lỗi xóa cây: ' + err.message, 'error');
  }
}
window.deletePlantFromGis = deletePlantFromGis;

function refreshCurrentSidebarPlantListUI() {
  renderCurrentSidebarPlantList();
}
window.refreshCurrentSidebarPlantListUI = refreshCurrentSidebarPlantListUI;

function filterGisSidebarPlantsList(val) {
  currentSidebarPlantSearchQuery = val || '';
  const clearBtn = document.getElementById('gis-sidebar-plant-search-clear');
  if (clearBtn) clearBtn.style.display = currentSidebarPlantSearchQuery.trim().length > 0 ? 'inline-flex' : 'none';
  renderCurrentSidebarPlantList();
}
window.filterGisSidebarPlantsList = filterGisSidebarPlantsList;

function clearGisSidebarPlantSearch() {
  currentSidebarPlantSearchQuery = '';
  const inputEl = document.getElementById('gis-sidebar-plant-search');
  if (inputEl) {
    inputEl.value = '';
    inputEl.focus();
  }
  const clearBtn = document.getElementById('gis-sidebar-plant-search-clear');
  if (clearBtn) clearBtn.style.display = 'none';
  renderCurrentSidebarPlantList();
}
window.clearGisSidebarPlantSearch = clearGisSidebarPlantSearch;

function backToFarmsList() {
  activeFarmId = null;
  cancelAllGisPinModes();
  gisEdgeMarkers.forEach(m => { try { m.remove(); } catch (_) {} });
  gisEdgeMarkers = [];
  if (gMap) removeContourLinesFromMap(gMap);
  initGisPage();
}

function togglePlantMarkers(forceState) {
  arePlantMarkersVisible = typeof forceState === 'boolean' ? forceState : !arePlantMarkersVisible;
  gisPlantMarkers.forEach(m => {
    const el = m.getElement();
    if (el) el.style.display = arePlantMarkersVisible ? '' : 'none';
  });
  const btn = document.getElementById('btn-toggle-plant-markers');
  if (btn) {
    btn.innerHTML = arePlantMarkersVisible
      ? '<i data-lucide="eye" class="lucide-sm"></i> Hiện / Ẩn Vị Trí Cây'
      : '<i data-lucide="eye-off" class="lucide-sm"></i> Đã Ẩn Vị Trí Cây';
    btn.style.background = arePlantMarkersVisible ? '#fff' : '#fef3c7';
    btn.style.borderColor = arePlantMarkersVisible ? '#cbd5e1' : '#f59e0b';
    btn.style.color = arePlantMarkersVisible ? 'inherit' : '#d97706';
    const tip = arePlantMarkersVisible ? 'Ẩn các điểm đánh dấu cây trên bản đồ' : 'Hiện lại các điểm đánh dấu cây trên bản đồ';
    btn.setAttribute('data-ux-tooltip', tip);
    btn.setAttribute('aria-label', tip);
    if (window.LucianTooltip076 && typeof window.LucianTooltip076.init === 'function') {
      window.LucianTooltip076.init(btn.parentElement || document);
    }
  }
  toast(arePlantMarkersVisible ? 'Đã BẬT vị trí cây trồng' : 'Đã ẨN vị trí cây trồng', 'info');
}

function renderFarmDimensions(farm) {
  gisEdgeMarkers = window.PBAdminGisDimensions.renderFarmDimensions(farm, gMap, gisEdgeMarkers, {
    esc,
    mapboxgl,
    turf
  });
}

function openDesignDrawingModal() {
  window.PBAdminGisDrawingOverlay.openDesignDrawingModal(activeFarmId, currentFarms);
}

function closeDesignDrawingModal() {
  window.PBAdminGisDrawingOverlay.closeDesignDrawingModal();
}

function previewDrawingFile(input) {
  window.PBAdminGisDrawingOverlay.previewDrawingFile(input);
}

async function submitDesignDrawingImport() {
  return window.PBAdminGisDrawingOverlay.submitDesignDrawingImport({
    gMap,
    activeFarmId,
    currentFarms,
    toast
  });
}

async function editFarm() {
  if (!activeFarmId) return;
  try {
    const farm = currentFarms.find(f => f.id === activeFarmId);
    if (!farm) return;
    gisEdgeMarkers.forEach(m => { try { m.remove(); } catch (_) {} });
    gisEdgeMarkers = [];

    if (gMap) {
      removeContourLinesFromMap(gMap);
      const farmLayerId = `gis-farm-layer-${farm.id}`;
      const farmOutlineId = `gis-farm-outline-${farm.id}`;
      if (gMap.getLayer(farmLayerId)) gMap.setLayoutProperty(farmLayerId, 'visibility', 'none');
      if (gMap.getLayer(farmOutlineId)) gMap.setLayoutProperty(farmOutlineId, 'visibility', 'none');
    }

    switchGisView('form');
    document.getElementById('gis-sidebar-title').textContent = 'Sửa Trang trại: ' + farm.name;
    document.getElementById('farm-name').value = farm.name;
    document.getElementById('farm-desc').value = farm.description || '';
    if (document.getElementById('farm-puc-code')) document.getElementById('farm-puc-code').value = farm.puc_code || '';
    if (document.getElementById('farm-vietgap-cert')) document.getElementById('farm-vietgap-cert').value = farm.vietgap_cert_number || '';
    if (document.getElementById('farm-vietgap-org')) document.getElementById('farm-vietgap-org').value = farm.vietgap_cert_org || '';

    const center = getFarmExactGpsCenter(farm, currentPlants);
    if (center && center.length >= 2) {
      const [cLng, cLat] = center;
      if (document.getElementById('farm-gps-lat')) document.getElementById('farm-gps-lat').value = cLat.toFixed(6);
      if (document.getElementById('farm-gps-lng')) document.getElementById('farm-gps-lng').value = cLng.toFixed(6);
      if (document.getElementById('farm-gps-smart-input')) document.getElementById('farm-gps-smart-input').value = `${cLat.toFixed(6)}, ${cLng.toFixed(6)}`;
      pingGpsLocationOnMap(cLat, cLng, farm.name);
    } else {
      if (document.getElementById('farm-gps-smart-input')) document.getElementById('farm-gps-smart-input').value = '';
      if (document.getElementById('farm-gps-lat')) document.getElementById('farm-gps-lat').value = '';
      if (document.getElementById('farm-gps-lng')) document.getElementById('farm-gps-lng').value = '';
      clearGisGpsBeacon();
    }

    const areaDisplay = document.getElementById('farm-area-display');
    const areaHa = document.getElementById('farm-area-ha');
    if (areaDisplay) {
      areaDisplay.classList.add('tabular-nums');
      areaDisplay.textContent = Math.round(parseFloat(farm.area || 0)).toLocaleString('vi-VN') + ' m²';
    }
    if (areaHa) {
      areaHa.classList.add('tabular-nums');
      areaHa.textContent = ((farm.area || 0) / 10000).toFixed(2);
    }
    window._lastDrawnArea = farm.area || 0;

    await loadUsersDropdown(farm.user_id, farm.id);
    if (window.lucide && typeof window.lucide.createIcons === 'function') lucide.createIcons();
    if (window.PBAdminGisUx) window.PBAdminGisUx.enhanceGisToolbarTooltips(document.getElementById('gis-view-form'));

    let coords = [];
    try {
      coords = typeof farm.polygon_coordinates === 'string' ? JSON.parse(farm.polygon_coordinates) : farm.polygon_coordinates;
    } catch (_) {}
    while (Array.isArray(coords) && coords.length > 0 && Array.isArray(coords[0]) && Array.isArray(coords[0][0])) {
      coords = coords[0];
    }

    if (coords && Array.isArray(coords) && coords.length >= 3) {
      const polyCoords = [...coords];
      if (polyCoords.length > 0 &&
          (polyCoords[0][0] !== polyCoords[polyCoords.length - 1][0] ||
           polyCoords[0][1] !== polyCoords[polyCoords.length - 1][1])) {
        polyCoords.push(polyCoords[0]);
      }
      drawControl.deleteAll();
      const added = drawControl.add({
        type: 'Feature',
        properties: {},
        geometry: { type: 'Polygon', coordinates: [polyCoords] }
      });

      let featureId = null;
      if (Array.isArray(added) && added.length > 0) featureId = added[0];
      else if (added && added.id) featureId = added.id;
      else if (typeof added === 'string') featureId = added;
      else {
        const all = drawControl.getAll();
        if (all && all.features && all.features.length > 0) featureId = all.features[0].id;
      }
      if (featureId) {
        setTimeout(() => {
          try { drawControl.changeMode('direct_select', { featureId }); } catch (e) {
            console.warn('Could not switch to direct_select mode immediately:', e);
          }
        }, 150);
      }

      updateAreaDisplay();
      if (gMap) {
        const bounds = new mapboxgl.LngLatBounds();
        polyCoords.forEach(pt => { if (Array.isArray(pt) && pt.length >= 2) bounds.extend(pt); });
        gMap.fitBounds(bounds, { padding: 80, maxZoom: 20, duration: 600 });
      }
      ensureDrawLayersOnTop(gMap);
      toast('🎯 Đang ở chế độ sửa ranh giới: Kéo các điểm tròn trắng để điều chỉnh hình dạng!', 'info');
    } else {
      drawControl.deleteAll();
      ensureDrawLayersOnTop(gMap);
      drawControl.changeMode('draw_polygon');
      toast('Chưa có ranh giới: Hãy chấm các điểm trên bản đồ để vẽ ranh giới!', 'info');
    }
  } catch (err) {
    toast('Lỗi khi sửa trang trại: ' + err.message, 'error');
  }
}

async function deleteFarm() {
  if (!activeFarmId) return;
  const targetId = activeFarmId;
  const farmObj = (currentFarms || []).find(f => f.id === targetId);
  const farmName = farmObj ? farmObj.name : 'trang trại này';
  if (!confirm(`⚠️ XÁC NHẬN XÓA TRANG TRẠI:\n\nBạn có chắc chắn muốn xóa vĩnh viễn trang trại "${farmName}"?\nThao tác này sẽ xóa triệt để trang trại cùng TOÀN BỘ cây trồng, nhật ký canh tác và vật tư liên quan khỏi hệ thống.`)) {
    return;
  }

  const farmItem = document.getElementById(`farm-item-${targetId}`) || document.querySelector(`.farm-item[data-farm-id="${targetId}"]`);
  if (farmItem) farmItem.classList.add('row-deleting');

  const prevFarms = [...(currentFarms || [])];
  const prevPlants = [...(currentPlants || [])];

  activeFarmId = null;
  window._pendingSelectFarmId = null;
  const backBtn = document.getElementById('gis-back-btn');
  if (backBtn) backBtn.style.display = 'none';
  const sbTitle = document.getElementById('gis-sidebar-title');
  if (sbTitle) sbTitle.innerHTML = '<i data-lucide="map" class="lucide-sm" style="color:var(--green)"></i> Trang trại';
  const hdActions = document.getElementById('gis-header-actions');
  if (hdActions) hdActions.style.display = 'block';
  switchGisView('list');

  currentFarms = currentFarms.filter(f => f.id !== targetId);
  currentPlants = currentPlants.filter(p => p.farm_id !== targetId);
  drawFarmsAndPlantsLayers(currentFarms, currentPlants);
  renderFarmsList(currentFarms);

  try {
    const res = await api(`/farms/${targetId}`, { method: 'DELETE' });
    toast(res.message || 'Đã xóa vĩnh viễn trang trại cùng toàn bộ cây trồng & vật tư liên quan thành công!');
    window._plantFiltersLoaded = false;
  } catch (err) {
    toast('Lỗi xóa trang trại: ' + err.message, 'error');
    currentFarms = prevFarms;
    currentPlants = prevPlants;
    drawFarmsAndPlantsLayers(currentFarms, currentPlants);
    renderFarmsList(currentFarms);
  }
}

function filterFarmsByCustomer() {
  const userId = document.getElementById('filter-farm-user')?.value || 'all';
  let filteredFarms = currentFarms;
  if (userId !== 'all') filteredFarms = currentFarms.filter(f => f.user_id == userId);
  const filteredPlants = (userId === 'all')
    ? currentPlants
    : currentPlants.filter(p => filteredFarms.some(f => f.id === p.farm_id));

  renderFarmsList(filteredFarms);
  if (gMap) {
    try { gMap.remove(); } catch (_) {}
    gMap = null;
  }
  initGisMap(filteredFarms, filteredPlants);
}

function bindPlantTooltips(plants) {
  if (!plants || !plants.length) return;
  setTimeout(function() {
    const items = document.querySelectorAll('#farm-details-plants-list .gis-plant-item');
    items.forEach(function(item, idx) {
      const plant = plants[idx];
      if (!plant) return;
      item.addEventListener('mouseenter', function(e) {
        if (typeof showPlantTooltip === 'function') showPlantTooltip(item, plant, e);
      });
      item.addEventListener('mouseleave', function() {
        if (typeof hidePlantTooltip === 'function') hidePlantTooltip();
      });
    });
  }, 100);
}

function openUserTierModalFromGis(userId) {
  if (typeof window.openUserTierModal === 'function') {
    window.openUserTierModal(userId);
  } else if (typeof window.showPage === 'function') {
    window.showPage('users');
  }
}
window.openUserTierModalFromGis = openUserTierModalFromGis;

async function confirmClearFarmPlantsGps(farmId) {
  const targetId = farmId || activeFarmId;
  if (!targetId) {
    toast('Vui lòng chọn một trang trại trước khi xóa tọa độ GPS!', 'warning');
    return;
  }
  const farmTitle = document.getElementById('gis-sidebar-title')?.textContent || `Trang trại #${targetId}`;
  if (!confirm(`⚠️ XÁC NHẬN XÓA TOÀN BỘ ĐỊNH VỊ GPS:\n\nBạn có chắc chắn muốn xóa hết tọa độ định vị GPS của TẤT CẢ các cây trong vườn "${farmTitle}" không?\n\nSau khi xóa, toàn bộ cây sẽ chuyển về trạng thái Chưa định vị trên bản đồ (dữ liệu nhật ký và mã cây vẫn được giữ nguyên 100%).`)) {
    return;
  }
  try {
    const res = await api(`/farms/${targetId}/clear-gps`, { method: 'POST' });
    toast(res.message || 'Đã xóa toàn bộ tọa độ định vị GPS của các cây trong trang trại thành công!', 'success');
    if (Array.isArray(gisPlantMarkers) && gisPlantMarkers.length > 0) {
      gisPlantMarkers.forEach(m => { try { m.remove(); } catch (_) {} });
      gisPlantMarkers = [];
    }
    if (typeof loadFarms === 'function') await loadFarms();
    await selectFarm(targetId);
  } catch (err) {
    console.error('Error clearing plants GPS:', err);
    toast('Lỗi khi xóa tọa độ GPS: ' + (err.message || 'Lỗi server'), 'error');
  }
}
window.confirmClearFarmPlantsGps = confirmClearFarmPlantsGps;
