(function (root) {
  function syncImportButtonDefault(btn) {
    if (!btn) return;
    btn.innerHTML = '<i data-lucide="map-pin" class="lucide-sm"></i> Import GIS (Click chọn vị trí cây trên bản đồ)';
    btn.style.background = '#10b981';
    btn.style.borderColor = '#059669';
  }

  function cancelAllGisPinModes(ctx) {
    ctx.setImportMode(false);
    ctx.setPinTarget(null, null);
    syncImportButtonDefault(document.getElementById('btn-gis-import-mode'));
    var banner = document.getElementById('gis-import-active-banner');
    var bannerText = document.getElementById('gis-import-banner-text');
    if (banner) banner.style.display = 'none';
    if (bannerText) {
      bannerText.innerHTML = '<i data-lucide="crosshair" class="lucide-sm"></i> Đang bật Chế độ Import GIS: Click chọn vị trí cây trên bản đồ để nhập GPS &amp; Thông tin!';
    }
    var gMap = ctx.getMap();
    if (gMap) gMap.getCanvas().style.cursor = '';
    ctx.clearTempMarker();
    if (typeof root.refreshCurrentSidebarPlantListUI === 'function') root.refreshCurrentSidebarPlantListUI();
    if (root.lucide && typeof root.lucide.createIcons === 'function') root.lucide.createIcons();
  }

  function toggleGisImportMode(forceState, ctx) {
    ctx.setPinTarget(null, null);
    var nextState = typeof forceState === 'boolean' ? forceState : !ctx.getImportMode();
    ctx.setImportMode(nextState);
    if (!nextState) {
      cancelAllGisPinModes(ctx);
      return;
    }
    var btn = document.getElementById('btn-gis-import-mode');
    var banner = document.getElementById('gis-import-active-banner');
    var bannerText = document.getElementById('gis-import-banner-text');
    if (btn) {
      btn.innerHTML = '<i data-lucide="check-circle-2" class="lucide-sm"></i> Đang Bật Import GIS (Click Bản Đồ)';
      btn.style.background = '#059669';
      btn.style.borderColor = '#047857';
    }
    if (bannerText) {
      bannerText.innerHTML = '<i data-lucide="crosshair" class="lucide-sm"></i> Đang bật Chế độ Import GIS: Click chọn vị trí cây trên bản đồ để nhập GPS &amp; Thông tin!';
    }
    if (banner) banner.style.display = 'flex';
    var gMap = ctx.getMap();
    if (gMap) gMap.getCanvas().style.cursor = 'crosshair';
    ctx.toast('Đã bật chế độ Import GIS: Click vào vị trí cây trên bản đồ để lấy tọa độ GPS!', 'info');
    if (typeof root.refreshCurrentSidebarPlantListUI === 'function') root.refreshCurrentSidebarPlantListUI();
    if (root.lucide && typeof root.lucide.createIcons === 'function') root.lucide.createIcons();
  }

  function startPinSinglePlantGps(plantId, treeCode, ctx) {
    if (String(ctx.getPinTargetId()) === String(plantId)) {
      cancelAllGisPinModes(ctx);
      ctx.toast('Đã tắt chế độ gắn điểm cho Cây #' + (treeCode || plantId), 'info');
      return;
    }
    ctx.setImportMode(false);
    var labelCode = treeCode || plantId;
    ctx.setPinTarget(plantId, labelCode);
    syncImportButtonDefault(document.getElementById('btn-gis-import-mode'));

    var banner = document.getElementById('gis-import-active-banner');
    var bannerText = document.getElementById('gis-import-banner-text');
    if (bannerText) {
      bannerText.innerHTML = '<i data-lucide="map-pin" class="lucide-sm"></i> Đang gắn Point cho <strong>Cây #' + ctx.esc(labelCode) + '</strong>: Hãy click vào vị trí thực tế trên bản đồ!';
    }
    if (banner) banner.style.display = 'flex';
    var gMap = ctx.getMap();
    if (gMap) gMap.getCanvas().style.cursor = 'crosshair';
    if (typeof root.refreshCurrentSidebarPlantListUI === 'function') root.refreshCurrentSidebarPlantListUI();
    if (root.lucide && typeof root.lucide.createIcons === 'function') root.lucide.createIcons();
    ctx.toast('Hãy click lên bản đồ để gắn tọa độ Point cho Cây #' + labelCode + '!', 'info');
  }

  async function assignGpsToExistingPlant(plantId, lat, lng, ctx) {
    var newLat = parseFloat(lat.toFixed(7));
    var newLng = parseFloat(lng.toFixed(7));
    var codeLabel = ctx.getPinTargetCode() || plantId;
    try {
      ctx.toast('Đang gắn tọa độ GPS cho Cây #' + codeLabel + '...', 'info');
      await ctx.api('/plants/' + plantId + '/gps', {
        method: 'PUT',
        body: JSON.stringify({ latitude: newLat, longitude: newLng })
      });
      ctx.updatePlantCoordsInCaches(plantId, newLat, newLng, 'GPS: ' + newLat.toFixed(6) + ', ' + newLng.toFixed(6));
      cancelAllGisPinModes(ctx);

      var existingMarker = ctx.getMarkers().find(function (m) { return String(m._plantId) === String(plantId); });
      if (existingMarker) {
        existingMarker.setLngLat([newLng, newLat]);
        if (existingMarker._updatePopupCoords) existingMarker._updatePopupCoords(newLat, newLng);
      } else {
        ctx.redrawLayersForActiveFarm();
      }
      if (typeof root.refreshCurrentSidebarPlantListUI === 'function') root.refreshCurrentSidebarPlantListUI();
      ctx.toast('Đã gắn Point GPS (' + newLat.toFixed(6) + ', ' + newLng.toFixed(6) + ') cho Cây #' + codeLabel + '!', 'success');
    } catch (err) {
      ctx.toast('Lỗi gắn tọa độ GPS: ' + err.message, 'error');
    }
  }

  async function removePlantPointGps(plantId, treeCode, ctx) {
    if (!confirm('Xóa vị trí điểm ghim (Point GPS) của cây #' + (treeCode || plantId) + ' khỏi bản đồ?\n\nLưu ý: Hồ sơ và dữ liệu nhật ký của cây vẫn được giữ nguyên, chỉ gỡ ghim tọa độ khỏi bản đồ để bạn định vị lại.')) {
      return;
    }
    try {
      await ctx.api('/plants/' + plantId + '/gps', {
        method: 'PUT',
        body: JSON.stringify({ latitude: null, longitude: null })
      });
      var markers = ctx.getMarkers();
      var mIdx = markers.findIndex(function (m) { return m._plantId === plantId || m._plantId == plantId; });
      if (mIdx !== -1) {
        var markerObj = markers[mIdx];
        try {
          if (markerObj._popup && markerObj._popup.isOpen()) markerObj._popup.remove();
          else if (markerObj.getPopup && markerObj.getPopup()) markerObj.getPopup().remove();
          markerObj.remove();
        } catch (_) {}
        markers.splice(mIdx, 1);
      }
      ctx.updatePlantCoordsInCaches(plantId, null, null, null);
      if (typeof root.refreshCurrentSidebarPlantListUI === 'function') root.refreshCurrentSidebarPlantListUI();
      ctx.toast('Đã xóa point GPS của cây #' + (treeCode || plantId) + ' khỏi bản đồ.', 'success');
    } catch (err) {
      ctx.toast('Lỗi khi xóa point GPS: ' + err.message, 'error');
    }
  }

  root.PBAdminGisPinMode = {
    cancelAllGisPinModes: cancelAllGisPinModes,
    toggleGisImportMode: toggleGisImportMode,
    startPinSinglePlantGps: startPinSinglePlantGps,
    assignGpsToExistingPlant: assignGpsToExistingPlant,
    removePlantPointGps: removePlantPointGps
  };
})(typeof window !== 'undefined' ? window : globalThis);
