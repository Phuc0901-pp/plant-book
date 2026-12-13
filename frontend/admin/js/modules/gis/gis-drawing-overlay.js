(function (root) {
  var selectedDrawingFile = null;

  function openDesignDrawingModal(activeFarmId, currentFarms) {
    selectedDrawingFile = null;
    var titleInput = document.getElementById('f-drawing-title');
    if (titleInput) {
      var targetFarm = activeFarmId ? (currentFarms || []).find(function (f) { return f.id === activeFarmId; }) : null;
      titleInput.value = targetFarm ? ('Bản vẽ Thiết kế ' + targetFarm.name) : 'Bản vẽ Quy hoạch Vườn';
    }
    var fileInput = document.getElementById('f-drawing-file');
    if (fileInput) fileInput.value = '';
    var opacityInput = document.getElementById('f-drawing-opacity');
    if (opacityInput) opacityInput.value = 80;
    var opacityVal = document.getElementById('drawing-opacity-val');
    if (opacityVal) opacityVal.textContent = '80%';
    var previewBox = document.getElementById('drawing-preview-box');
    if (previewBox) previewBox.style.display = 'none';
    var modal = document.getElementById('design-drawing-modal');
    if (modal) modal.style.display = 'flex';
  }

  function closeDesignDrawingModal() {
    var modal = document.getElementById('design-drawing-modal');
    if (modal) modal.style.display = 'none';
  }

  function previewDrawingFile(input) {
    var previewBox = document.getElementById('drawing-preview-box');
    if (input && input.files && input.files[0]) {
      selectedDrawingFile = input.files[0];
      var filenameEl = document.getElementById('drawing-filename');
      if (filenameEl) filenameEl.textContent = selectedDrawingFile.name + ' (' + (selectedDrawingFile.size / 1024).toFixed(1) + ' KB)';
      if (previewBox) previewBox.style.display = 'block';
    } else {
      selectedDrawingFile = null;
      if (previewBox) previewBox.style.display = 'none';
    }
  }

  async function submitDesignDrawingImport(deps) {
    var titleEl = document.getElementById('f-drawing-title');
    var title = (titleEl && titleEl.value ? titleEl.value : '').trim();
    var toast = deps.toast || root.toast;
    if (!title) {
      if (typeof toast === 'function') toast('Vui lòng nhập tên hồ sơ / bản vẽ thiết kế', 'warning');
      return;
    }
    if (!selectedDrawingFile) {
      if (typeof toast === 'function') toast('Vui lòng chọn tệp bản vẽ (GeoJSON, KML, DXF hoặc hình ảnh sơ đồ)', 'warning');
      return;
    }

    var opEl = document.getElementById('f-drawing-opacity');
    var opacity = parseFloat((opEl && opEl.value) || 80) / 100;
    var fileName = selectedDrawingFile.name.toLowerCase();
    var gMap = deps.gMap;

    if (typeof toast === 'function') toast('⏳ Đang xử lý và áp dụng bản vẽ thiết kế lên trang trại...', 'info');

    try {
      if (fileName.endsWith('.geojson') || fileName.endsWith('.json') || fileName.endsWith('.kml')) {
        var text = await selectedDrawingFile.text();
        var geojson = null;
        try { geojson = JSON.parse(text); } catch (_) {
          throw new Error('Tệp JSON/GeoJSON không đúng định dạng');
        }
        if (gMap) {
          if (gMap.getSource('farm-design-drawing-src')) {
            gMap.getSource('farm-design-drawing-src').setData(geojson);
          } else {
            gMap.addSource('farm-design-drawing-src', { type: 'geojson', data: geojson });
            gMap.addLayer({ id: 'farm-design-drawing-fill', type: 'fill', source: 'farm-design-drawing-src', paint: { 'fill-color': '#0284c7', 'fill-opacity': opacity * 0.4 } });
            gMap.addLayer({ id: 'farm-design-drawing-line', type: 'line', source: 'farm-design-drawing-src', paint: { 'line-color': '#0ea5e9', 'line-width': 2.5, 'line-opacity': opacity } });
          }
        }
      } else {
        var reader = new FileReader();
        reader.onload = function (e) {
          var imageUrl = e.target.result;
          var farms = deps.currentFarms || [];
          var targetFarm = deps.activeFarmId ? farms.find(function (f) { return f.id === deps.activeFarmId; }) : farms[0];
          var coords = targetFarm ? targetFarm.polygon_coordinates : null;
          if (typeof coords === 'string') {
            try { coords = JSON.parse(coords); } catch (_) {}
          }
          if (gMap && coords && coords.length >= 3) {
            var minLng = Infinity, maxLng = -Infinity, minLat = Infinity, maxLat = -Infinity;
            coords.forEach(function (pt) {
              if (pt[0] < minLng) minLng = pt[0];
              if (pt[0] > maxLng) maxLng = pt[0];
              if (pt[1] < minLat) minLat = pt[1];
              if (pt[1] > maxLat) maxLat = pt[1];
            });
            var imgCoords = [[minLng, maxLat], [maxLng, maxLat], [maxLng, minLat], [minLng, minLat]];
            if (gMap.getSource('farm-design-drawing-img-src')) {
              gMap.removeLayer('farm-design-drawing-raster');
              gMap.removeSource('farm-design-drawing-img-src');
            }
            gMap.addSource('farm-design-drawing-img-src', { type: 'image', url: imageUrl, coordinates: imgCoords });
            gMap.addLayer({ id: 'farm-design-drawing-raster', type: 'raster', source: 'farm-design-drawing-img-src', paint: { 'raster-opacity': opacity } });
          }
        };
        reader.readAsDataURL(selectedDrawingFile);
      }

      closeDesignDrawingModal();
      if (typeof toast === 'function') toast('✅ Đã Import và phủ Bản Vẽ Thiết Kế thành công lên bản đồ trang trại!', 'success');
    } catch (err) {
      if (typeof toast === 'function') toast('Lỗi import bản vẽ: ' + err.message, 'error');
    }
  }

  root.PBAdminGisDrawingOverlay = {
    openDesignDrawingModal: openDesignDrawingModal,
    closeDesignDrawingModal: closeDesignDrawingModal,
    previewDrawingFile: previewDrawingFile,
    submitDesignDrawingImport: submitDesignDrawingImport
  };
})(typeof window !== 'undefined' ? window : globalThis);
