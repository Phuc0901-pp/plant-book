(function (root) {
  function makeDraggable(el, handleEl, mapFrameEl, cleanups) {
    var isDragging = false;
    var startX = 0, startY = 0, elemStartX = 0, elemStartY = 0;
    var triggerEl = handleEl || el;

    var onStart = function (evt) {
      var target = evt.target;
      if (target.tagName === 'INPUT' || target.classList.contains('pt-del-btn') || target.id === 'btn-close-cutout-x') {
        return;
      }
      isDragging = true;
      triggerEl.style.cursor = 'grabbing';
      if (el) el.style.zIndex = '35';
      startX = evt.touches ? evt.touches[0].clientX : evt.clientX;
      startY = evt.touches ? evt.touches[0].clientY : evt.clientY;
      var rect = el.getBoundingClientRect();
      var containerRect = mapFrameEl.getBoundingClientRect();
      elemStartX = rect.left - containerRect.left;
      elemStartY = rect.top - containerRect.top;
      if (evt.type === 'touchstart') evt.preventDefault();
    };

    var onMove = function (evt) {
      if (!isDragging) return;
      var clientX = evt.touches ? evt.touches[0].clientX : evt.clientX;
      var clientY = evt.touches ? evt.touches[0].clientY : evt.clientY;
      var newLeft = elemStartX + (clientX - startX);
      var newTop = elemStartY + (clientY - startY);
      var containerRect = mapFrameEl.getBoundingClientRect();
      var elemRect = el.getBoundingClientRect();
      var maxLeft = containerRect.width - elemRect.width;
      var maxTop = containerRect.height - elemRect.height;
      newLeft = Math.max(0, Math.min(maxLeft, newLeft));
      newTop = Math.max(0, Math.min(maxTop, newTop));
      el.style.left = newLeft + 'px';
      el.style.top = newTop + 'px';
      el.style.bottom = 'auto';
      el.style.right = 'auto';
    };

    var onEnd = function () {
      if (!isDragging) return;
      isDragging = false;
      triggerEl.style.cursor = 'grab';
      if (el) el.style.zIndex = el.id === 'a4-cutout-circle' ? '24' : '25';
    };

    triggerEl.addEventListener('mousedown', onStart);
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onEnd);
    triggerEl.addEventListener('touchstart', onStart, { passive: false });
    document.addEventListener('touchmove', onMove, { passive: false });
    document.addEventListener('touchend', onEnd);
    if (Array.isArray(cleanups)) {
      cleanups.push(function () {
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onEnd);
        document.removeEventListener('touchmove', onMove);
        document.removeEventListener('touchend', onEnd);
      });
    }
  }

  function initA4InteractiveWidgets(maps) {
    var utils = root.PBAdminGisExportUtils || {};
    var esc = utils.esc || function (s) { return String(s || ''); };
    var mapFrameEl = document.getElementById('a4-map-frame');
    if (!mapFrameEl) return function () {};

    var cleanups = [];
    var cutoutEl = document.getElementById('a4-cutout-circle');
    var btnToggleCutout = document.getElementById('btn-toggle-cutout-circle');
    var btnCloseCutoutX = document.getElementById('btn-close-cutout-x');
    var btnAddPoint = document.getElementById('btn-add-a4-point');
    var pointsLayerEl = document.getElementById('a4-custom-points-layer');
    var legendTable = document.getElementById('a4-legend-custom-table-body');
    var cutoutFrameHandle = document.getElementById('a4-cutout-frame-handle');
    var isCutoutVisible = true;

    var setCutoutVisible = function (visible) {
      isCutoutVisible = visible;
      if (cutoutEl) cutoutEl.style.display = isCutoutVisible ? 'block' : 'none';
      if (!btnToggleCutout) return;
      if (isCutoutVisible) {
        btnToggleCutout.innerHTML = '<i data-lucide="circle-dot" class="lucide-sm"></i> Khung Chi Tiết A-A: BẬT';
        btnToggleCutout.style.background = '#0284c7';
        btnToggleCutout.style.boxShadow = '0 2px 8px rgba(2,132,199,0.4)';
        btnToggleCutout.setAttribute('data-ux-tooltip', 'Nhấp để TẮT / ẨN khung chi tiết A-A');
        if (maps && maps.a4CutoutMap) {
          setTimeout(function () { try { maps.a4CutoutMap.resize(); } catch (_) {} }, 100);
        }
      } else {
        btnToggleCutout.innerHTML = '<i data-lucide="x-circle" class="lucide-sm"></i> Khung Chi Tiết A-A: TẮT';
        btnToggleCutout.style.background = '#475569';
        btnToggleCutout.style.boxShadow = 'none';
        btnToggleCutout.setAttribute('data-ux-tooltip', 'Nhấp để BẬT / HIỆN khung chi tiết A-A');
      }
      if (typeof utils.refreshIcons === 'function') utils.refreshIcons();
    };

    if (btnToggleCutout) btnToggleCutout.addEventListener('click', function () { setCutoutVisible(!isCutoutVisible); });
    if (btnCloseCutoutX) btnCloseCutoutX.addEventListener('click', function (e) { e.stopPropagation(); setCutoutVisible(false); });
    if (cutoutEl && cutoutFrameHandle) makeDraggable(cutoutEl, cutoutFrameHandle, mapFrameEl, cleanups);

    var pointCount = 0;
    var addNewPoint = function (initialText) {
      pointCount++;
      var textVal = initialText || ('Vị trí ' + pointCount);
      var ptEl = document.createElement('div');
      ptEl.id = 'a4-pt-node-' + pointCount;
      ptEl.className = 'a4-custom-point-node';
      ptEl.style.cssText = 'position:absolute;left:' + (35 + ((pointCount * 7) % 45)) + '%;top:' + (30 + ((pointCount * 7) % 45)) + '%;z-index:25;display:flex;align-items:center;gap:4px;padding:3px 8px;background:rgba(15,23,42,0.92);color:#fff;border:1.5px solid #ea580c;border-radius:20px;box-shadow:0 4px 12px rgba(234,88,12,0.4);cursor:grab;user-select:none;font-size:10px;font-weight:800;white-space:nowrap;pointer-events:auto;';
      ptEl.innerHTML =
        '<span class="tabular-nums" style="display:inline-flex;align-items:center;justify-content:center;width:15px;height:15px;border-radius:50%;background:#ea580c;color:#fff;font-size:8.5px;font-weight:900;">' + pointCount + '</span>' +
        '<input type="text" class="a4-edit-field pt-label-input" value="' + esc(textVal) + '" style="font-size:9.5px;font-weight:800;color:#fff;background:transparent;border:none;outline:none;width:95px;text-shadow:0 1px 2px #000;">' +
        '<span class="pt-del-btn" data-ux-tooltip="Xóa điểm này" style="cursor:pointer;color:#ef4444;font-weight:900;font-size:11px;margin-left:2px;padding:0 2px;">✕</span>';
      if (pointsLayerEl) pointsLayerEl.appendChild(ptEl);
      makeDraggable(ptEl, null, mapFrameEl, cleanups);
      if (typeof utils.initTooltips === 'function') utils.initTooltips(ptEl);

      var legRow = null;
      if (legendTable) {
        legRow = document.createElement('tr');
        legRow.innerHTML =
          '<td style="padding:1.5px 0;font-weight:700;color:#0f172a;width:40%;"><input type="text" class="a4-edit-field leg-tag-input" value="📍 Điểm ' + pointCount + '" style="font-size:9px;font-weight:700;color:#ea580c;width:95%;"></td>' +
          '<td style="padding:1.5px 0;text-align:right;"><input type="text" class="a4-edit-field leg-val-input" value="' + esc(textVal) + '" style="font-size:9px;font-weight:800;color:#ea580c;width:100%;text-align:right;"></td>';
        legendTable.appendChild(legRow);
        var ptInput = ptEl.querySelector('.pt-label-input');
        var legValInput = legRow.querySelector('.leg-val-input');
        if (ptInput && legValInput) {
          ptInput.addEventListener('input', function () { legValInput.value = ptInput.value; });
          legValInput.addEventListener('input', function () { ptInput.value = legValInput.value; });
        }
      }
      var delBtn = ptEl.querySelector('.pt-del-btn');
      if (delBtn) {
        delBtn.addEventListener('click', function (e) {
          e.stopPropagation();
          ptEl.remove();
          if (legRow) legRow.remove();
        });
      }
    };

    if (btnAddPoint) {
      btnAddPoint.addEventListener('click', function () {
        var userInput = root.prompt('Nhập nội dung/tên điểm cần chấm trên bản vẽ (VD: Vị trí Cảm biến #1, Trạm bơm, Cổng chính, Mặt cắt B-B...):', 'Vị trí ' + (pointCount + 1));
        if (userInput !== null) addNewPoint(userInput.trim());
      });
    }

    return function () {
      cleanups.forEach(function (fn) { try { fn(); } catch (_) {} });
    };
  }

  root.PBAdminGisExportA4Tools = {
    initA4InteractiveWidgets: initA4InteractiveWidgets
  };
})(typeof window !== 'undefined' ? window : globalThis);
