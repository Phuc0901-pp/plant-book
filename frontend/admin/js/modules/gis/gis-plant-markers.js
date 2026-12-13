(function (root) {
  function buildPlantPopupNode(p, pLat, pLng, deps) {
    var esc = deps.esc || (root.PBAdminGisUx ? root.PBAdminGisUx.defaultEsc : function (v) { return String(v || ''); });
    var statusStr = p.health_status || 'Tốt';
    var st = { bg: '#ecfdf5', fg: '#047857', bd: '#a7f3d0', dot: '#10b981' };
    if (statusStr === 'Cần chú ý' || statusStr === 'Bình thường') {
      st = { bg: '#fffbeb', fg: '#b45309', bd: '#fde68a', dot: '#f59e0b' };
    } else if (statusStr === 'Bệnh') {
      st = { bg: '#fef2f2', fg: '#dc2626', bd: '#fecaca', dot: '#ef4444' };
    }

    var wrap = document.createElement('div');
    wrap.className = 'erp-plant-popup-card';
    wrap.innerHTML =
      '<div class="erp-popup-header">' +
        '<div style="display:flex;align-items:center;gap:9px;min-width:0;">' +
          '<div style="width:30px;height:30px;border-radius:8px;background:#ecfdf5;border:1px solid #a7f3d0;display:flex;align-items:center;justify-content:center;color:#059669;flex-shrink:0;"><i data-lucide="trees" class="lucide-sm"></i></div>' +
          '<div style="min-width:0;">' +
            '<div style="font-size:13.5px;font-weight:800;color:#0f172a;letter-spacing:-0.01em;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">Cây #' + esc(p.tree_code || p.id) + '</div>' +
            '<div class="tabular-nums" style="font-size:10px;font-weight:600;color:#64748b;margin-top:1px;">Mã định danh GIS · ID #' + esc(p.id) + '</div>' +
          '</div>' +
        '</div>' +
        '<span style="display:inline-flex;align-items:center;gap:4px;font-size:10.5px;font-weight:700;padding:3px 8px;border-radius:20px;background:' + st.bg + ';color:' + st.fg + ';border:1px solid ' + st.bd + ';flex-shrink:0;"><span style="width:6px;height:6px;border-radius:50%;background:' + st.dot + ';"></span>' + esc(statusStr) + '</span>' +
      '</div>' +
      '<div class="erp-popup-body">' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px;">' +
          '<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:6px 9px;min-width:0;"><div style="font-size:9.5px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.04em;">Chủng loại</div><div style="font-size:12px;font-weight:800;color:#0f172a;margin-top:2px;display:flex;align-items:center;gap:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;"><i data-lucide="sprout" class="lucide-xs" style="color:#10b981;flex-shrink:0;"></i><span style="overflow:hidden;text-overflow:ellipsis;">' + esc(p.plant_type || '—') + '</span></div></div>' +
          '<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:6px 9px;min-width:0;"><div style="font-size:9.5px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.04em;">Giống cây</div><div style="font-size:12px;font-weight:800;color:#334155;margin-top:2px;display:flex;align-items:center;gap:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;"><i data-lucide="tag" class="lucide-xs" style="color:#0284c7;flex-shrink:0;"></i><span style="overflow:hidden;text-overflow:ellipsis;">' + esc(p.plant_variety || 'Tiêu chuẩn') + '</span></div></div>' +
        '</div>' +
        '<div style="padding:8px 10px;background:linear-gradient(135deg,#f8fafc 0%,#f1f5f9 100%);border:1px solid #cbd5e1;border-radius:9px;font-size:11px;color:#475569;">' +
          '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:5px;padding-bottom:4px;border-bottom:1px dashed #cbd5e1;"><span style="font-size:10px;font-weight:700;color:#334155;display:inline-flex;align-items:center;gap:4px;"><i data-lucide="compass" class="lucide-xs" style="color:#059669;"></i> Tọa độ thực địa WGS84</span><span style="font-size:9.5px;font-weight:700;color:#059669;background:#ecfdf5;border:1px solid #a7f3d0;padding:1px 6px;border-radius:4px;">Đã định vị</span></div>' +
          '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">' +
            '<div><span style="font-size:9.5px;color:#64748b;display:block;">Vĩ độ (Lat)</span><strong class="tabular-nums" style="font-family:\'JetBrains Mono\',monospace;font-size:11.5px;color:#0f172a;">' + pLat.toFixed(6) + '°</strong></div>' +
            '<div><span style="font-size:9.5px;color:#64748b;display:block;">Kinh độ (Lng)</span><strong class="tabular-nums" style="font-family:\'JetBrains Mono\',monospace;font-size:11.5px;color:#0f172a;">' + pLng.toFixed(6) + '°</strong></div>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="erp-popup-footer">' +
        '<button type="button" data-popup-act="edit" data-ux-tooltip="Chỉnh sửa hồ sơ và tọa độ GPS cây" aria-label="Chỉnh sửa và GPS cây" style="flex:1;background:#0f172a;color:#ffffff;border:1px solid #0f172a;border-radius:8px;padding:7px 10px;font-size:11.5px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;gap:5px;cursor:pointer;transition:all 0.15s;"><i data-lucide="sliders-horizontal" class="lucide-xs"></i> Chỉnh sửa &amp; GPS</button>' +
        '<button type="button" data-popup-act="remove-gps" data-ux-tooltip="Gỡ điểm ghim GPS của cây này khỏi bản đồ" aria-label="Xóa điểm ghim GPS" style="background:#fff1f2;color:#e11d48;border:1px solid #fecdd3;border-radius:8px;padding:7px 10px;font-size:11.5px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;gap:4px;cursor:pointer;transition:all 0.15s;"><i data-lucide="trash-2" class="lucide-xs"></i> Xóa point</button>' +
      '</div>';

    var editBtn = wrap.querySelector('[data-popup-act="edit"]');
    var rmBtn = wrap.querySelector('[data-popup-act="remove-gps"]');
    if (editBtn) editBtn.addEventListener('click', function (ev) { ev.stopPropagation(); if (typeof deps.openPlantModal === 'function') deps.openPlantModal(p.id); });
    if (rmBtn) rmBtn.addEventListener('click', function (ev) { ev.stopPropagation(); if (typeof deps.removePlantPointGps === 'function') deps.removePlantPointGps(p.id, p.tree_code || p.id); });
    if (root.LucianTooltip076 && typeof root.LucianTooltip076.init === 'function') root.LucianTooltip076.init(wrap);
    return wrap;
  }

  function createPlantMarker(deps) {
    var map = deps.map, plant = deps.plant, lat = deps.lat, lng = deps.lng, esc = deps.esc;
    var shortCode = deps.getShortTreeCode ? deps.getShortTreeCode(plant.tree_code, plant.id) : (plant.tree_code || plant.id);

    var wrapper = document.createElement('div');
    wrapper.className = 'plant-marker-wrap';
    var el = document.createElement('div');
    var healthClass = 'health-default';
    if (plant.health_status === 'Tốt') healthClass = 'health-tot';
    else if (plant.health_status === 'Cần chú ý') healthClass = 'health-watch';
    else if (plant.health_status === 'Bệnh') healthClass = 'health-sick';

    el.className = 'plant-id-marker ' + healthClass;
    el.innerHTML = '<span class="tabular-nums">' + esc(shortCode) + '</span>';
    wrapper.appendChild(el);

    var marker = new deps.mapboxgl.Marker({ element: wrapper, draggable: true }).setLngLat([lng, lat]);
    var popup = new deps.mapboxgl.Popup({
      offset: 22, closeButton: true, closeOnClick: false, closeOnMove: false, maxWidth: '320px', className: 'gis-plant-popup'
    }).setDOMContent(buildPlantPopupNode(plant, lat, lng, deps));

    var isDraggingMarker = false;
    var dragEndTimestamp = 0;

    marker.on('dragstart', function () {
      isDraggingMarker = true;
      if (popup.isOpen()) popup.remove();
      if (typeof root.hidePlantTooltip === 'function') root.hidePlantTooltip();
    });
    marker.on('drag', function () {
      isDraggingMarker = true;
      if (popup.isOpen()) popup.remove();
    });
    marker.on('dragend', async function () {
      dragEndTimestamp = Date.now();
      setTimeout(function () { isDraggingMarker = false; }, 300);
      if (popup.isOpen()) popup.remove();
      var newLngLat = marker.getLngLat();
      var newLng = parseFloat(newLngLat.lng.toFixed(7));
      var newLat = parseFloat(newLngLat.lat.toFixed(7));
      try {
        if (typeof deps.toast === 'function') deps.toast('Đang cập nhật tọa độ cây #' + (plant.tree_code || plant.id) + '...');
        var updated = await deps.api('/plants/' + plant.id, {
          method: 'PUT',
          body: JSON.stringify({
            plant_type: plant.plant_type, plant_variety: plant.plant_variety, plant_age: plant.plant_age,
            health_status: plant.health_status, tree_code: plant.tree_code, farm_id: plant.farm_id,
            latitude: newLat, longitude: newLng, location: 'GPS: ' + newLat.toFixed(6) + ', ' + newLng.toFixed(6),
            is_public: plant.is_public !== false
          })
        });
        plant.latitude = newLat;
        plant.longitude = newLng;
        plant.location = (updated && updated.location) || ('GPS: ' + newLat.toFixed(6) + ', ' + newLng.toFixed(6));
        popup.setDOMContent(buildPlantPopupNode(plant, newLat, newLng, deps));
        popup.setLngLat([newLng, newLat]);
        if (typeof deps.syncPlantInCaches === 'function') deps.syncPlantInCaches(plant);
        if (typeof deps.toast === 'function') deps.toast('Đã cập nhật GPS mới: ' + newLat + ', ' + newLng, 'success');
      } catch (err) {
        if (typeof deps.toast === 'function') deps.toast('Lỗi cập nhật GPS: ' + err.message, 'error');
        marker.setLngLat([lng, lat]);
      }
    });

    popup.on('open', function () {
      if (root.lucide && typeof root.lucide.createIcons === 'function') root.lucide.createIcons();
    });

    wrapper.addEventListener('click', function (e) {
      e.stopPropagation();
      if (isDraggingMarker || (Date.now() - dragEndTimestamp < 300)) return;
      (deps.getMarkers ? deps.getMarkers() : []).forEach(function (m) {
        if (m !== marker && m._popup && m._popup.isOpen()) m._popup.remove();
      });
      if (popup.isOpen()) popup.remove();
      else popup.setLngLat(marker.getLngLat()).addTo(map);
    });

    marker.addTo(map);
    marker._plantId = plant.id;
    marker._popup = popup;
    marker.getPopup = function () { return popup; };
    marker._updatePopupCoords = function (nLat, nLng) {
      plant.latitude = nLat;
      plant.longitude = nLng;
      popup.setDOMContent(buildPlantPopupNode(plant, nLat, nLng, deps));
      popup.setLngLat([nLng, nLat]);
    };
    return marker;
  }

  root.PBAdminGisMarkers = {
    buildPlantPopupNode: buildPlantPopupNode,
    createPlantMarker: createPlantMarker
  };
})(typeof window !== 'undefined' ? window : globalThis);
