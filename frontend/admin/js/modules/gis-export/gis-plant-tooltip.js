(function (root) {
  var tooltipEl = null;
  var tooltipTimeout = null;

  function getTooltipEl() {
    if (!tooltipEl) tooltipEl = document.getElementById('plant-hover-tooltip');
    return tooltipEl;
  }

  function healthClass(status) {
    if (!status) return 'binh';
    var s = String(status).toLowerCase();
    if (s.includes('tốt') || s === 'tot') return 'tot';
    if (s.includes('bệnh') || s === 'benh') return 'benh';
    if (s.includes('chú ý') || s.includes('chu y') || s.includes('cần')) return 'chu-y';
    return 'binh';
  }

  function healthIcon(status) {
    var c = healthClass(status);
    var colorMap = { tot: '#10b981', binh: '#f59e0b', 'chu-y': '#f97316', benh: '#ef4444' };
    var col = colorMap[c] || '#94a3b8';
    return '<span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:' + col + ';margin-right:4px;"></span>';
  }

  function positionTooltip(tip, event) {
    if (!tip || !event) return;
    var margin = 14;
    var vw = root.innerWidth;
    var vh = root.innerHeight;
    var tipW = 260;
    var tipH = 200;
    var x = event.clientX + margin;
    var y = event.clientY - tipH / 2;
    if (x + tipW > vw - margin) x = event.clientX - tipW - margin;
    if (y < margin) y = margin;
    if (y + tipH > vh - margin) y = vh - tipH - margin;
    tip.style.left = x + 'px';
    tip.style.top = y + 'px';
  }

  function showPlantTooltip(el, plant, event) {
    var tip = getTooltipEl();
    if (!tip || !plant) return;
    var utils = root.PBAdminGisExportUtils || {};
    var esc = utils.esc || function (s) { return String(s || ''); };
    clearTimeout(tooltipTimeout);
    var hc = healthClass(plant.health_status);
    var icon = healthIcon(plant.health_status);
    var gpsText = '—';
    var latVal = plant.latitude || plant.gps_lat;
    var lngVal = plant.longitude || plant.gps_lng;
    if (latVal && lngVal && !isNaN(parseFloat(latVal)) && !isNaN(parseFloat(lngVal))) {
      gpsText = parseFloat(latVal).toFixed(5) + ', ' + parseFloat(lngVal).toFixed(5);
    }
    var age = plant.plant_age || plant.age || '—';
    tip.innerHTML =
      '<div class="pht-title"><i data-lucide="sprout" class="lucide-sm" style="color:#10b981;font-size:14px;"></i>Cây ' + esc(plant.tree_code || plant.id || '—') + '</div>' +
      '<div class="pht-row"><span class="pht-label">Loại cây</span><span class="pht-value">' + esc(plant.plant_type || '—') + '</span></div>' +
      '<div class="pht-row"><span class="pht-label">Giống cây</span><span class="pht-value">' + esc(plant.plant_variety || '—') + '</span></div>' +
      '<div class="pht-row"><span class="pht-label">Tuổi cây</span><span class="pht-value tabular-nums">' + esc(age) + '</span></div>' +
      '<div class="pht-row"><span class="pht-label">Trạng thái</span><span class="pht-health ' + hc + '">' + icon + esc(plant.health_status || 'Tốt') + '</span></div>' +
      (gpsText !== '—' ? '<div class="pht-row"><span class="pht-label">GPS</span><span class="pht-value tabular-nums" style="font-size:10px;color:#38bdf8;font-family:monospace;">' + esc(gpsText) + '</span></div>' : '') +
      '<div style="margin-top:8px;padding-top:7px;border-top:1px solid rgba(255,255,255,0.06);font-size:10px;color:#94a3b8;text-align:center;">Click dòng để bay tới · Bấm Gắn point để ghim GPS</div>';
    if (typeof utils.refreshIcons === 'function') utils.refreshIcons();
    positionTooltip(tip, event);
    tooltipTimeout = setTimeout(function () { tip.classList.add('visible'); }, 30);
  }

  function hidePlantTooltip() {
    var tip = getTooltipEl();
    if (!tip) return;
    clearTimeout(tooltipTimeout);
    tip.classList.remove('visible');
  }

  document.addEventListener('mousemove', function (e) {
    var tip = getTooltipEl();
    if (tip && tip.classList.contains('visible')) positionTooltip(tip, e);
  });

  root.PBAdminGisExportTooltip = {
    showPlantTooltip: showPlantTooltip,
    hidePlantTooltip: hidePlantTooltip
  };
})(typeof window !== 'undefined' ? window : globalThis);
