(function (root) {
  function bindForecastGridClicks(grid, onSelectDay) {
    if (!grid || grid.dataset.bound === '1') return;
    grid.dataset.bound = '1';
    grid.addEventListener('click', function (e) {
      var card = e.target && e.target.closest ? e.target.closest('[data-day-mode]') : null;
      if (!card) return;
      var mode = card.getAttribute('data-day-mode');
      if (mode && typeof onSelectDay === 'function') onSelectDay(mode);
    });
  }

  function renderForecastGrid(forecast, selectedMode, onSelectDay) {
    var grid = document.getElementById('iot-weather-forecast-grid');
    if (!grid || !forecast || !forecast.length) return;
    var fmt = root.PBIotFmt;
    var cfgMod = root.PBIotWeatherCfg;
    var esc = fmt ? fmt.esc : function (v) { return String(v || ''); };

    if (root.PBIotLucian) root.PBIotLucian.setWeatherLoading(false);
    bindForecastGridClicks(grid, onSelectDay);

    grid.innerHTML = forecast.map(function (w, idx) {
      var iconName = cfgMod ? cfgMod.normalizeWeatherIcon(w.icon) : 'sun';
      var isAct = selectedMode === 'day_' + idx;
      var dayLabelClean = cfgMod ? cfgMod.cleanUtf8Mojibake(w.day_label || 'Hôm nay') : (w.day_label || 'Hôm nay');
      var adviceClean = cfgMod ? cfgMod.cleanUtf8Mojibake(w.advice || '') : (w.advice || '');
      var windClean = cfgMod ? cfgMod.cleanUtf8Mojibake(w.wind || '--') : (w.wind || '--');
      var tempClean = cfgMod ? cfgMod.cleanUtf8Mojibake(w.temp || '--') : (w.temp || '--');
      var gridCardClass = idx < 4 ? 'weather-card-top-4' : 'weather-card-bottom-3';

      return '<div class="' + gridCardClass + '" role="button" tabindex="0" data-day-mode="day_' + idx + '" style="background:' + (isAct ? '#ecfdf5' : esc(w.bg || '#fff7ed')) + '; border:1.5px solid ' + (isAct ? '#059669' : esc(w.border || '#ffedd5')) + '; border-radius:14px; padding:14px; display:flex; flex-direction:column; justify-content:space-between; box-shadow:' + (isAct ? '0 2px 8px rgba(5,150,105,0.15)' : '0 2px 8px rgba(0,0,0,0.02)') + '; cursor:pointer; transition:transform 0.15s ease;" title="Nhấp để xem 24 khung giờ chi tiết của ' + esc(dayLabelClean) + '">' +
        '<div>' +
          '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">' +
            '<strong style="font-size:13.5px; color:#0f172a;">' + esc(dayLabelClean) + '</strong>' +
            '<span class="tabular-nums" style="font-size:11px; color:#64748b; font-weight:700;">' + esc(w.date_str || '') + '</span>' +
          '</div>' +
          '<div style="text-align:center; padding:8px 0;">' +
            '<i data-lucide="' + esc(iconName) + '" style="width:34px; height:34px; stroke-width:2.2; color:' + esc(w.color || '#f59e0b') + '; margin-bottom:4px; display:inline-block;"></i>' +
            '<div class="tabular-nums" style="font-size:16px; font-weight:900; color:#0f172a;">' + esc(tempClean) + '</div>' +
          '</div>' +
          '<div style="font-size:11px; color:#475569; display:flex; flex-direction:column; gap:5px; margin-bottom:10px; background:rgba(255,255,255,0.75); padding:8px 10px; border-radius:8px;">' +
            '<div style="display:flex; align-items:center; justify-content:space-between;">' +
              '<span style="display:inline-flex; align-items:center; gap:4px;"><i data-lucide="cloud-rain" class="lucide-xs" style="color:#0284c7;"></i> Mưa:</span>' +
              '<strong class="tabular-nums">' + esc(w.rain || '0%') + (w.rainSum > 0 ? ' (' + esc(String(w.rainSum)) + 'mm)' : '') + '</strong>' +
            '</div>' +
            '<div style="display:flex; align-items:center; justify-content:space-between;">' +
              '<span style="display:inline-flex; align-items:center; gap:4px;"><i data-lucide="sprout" class="lucide-xs" style="color:#16a34a;"></i> Bốc hơi ET₀:</span>' +
              '<strong class="tabular-nums" style="color:#15803d;">' + (w.et0 !== null && w.et0 !== undefined ? esc(String(w.et0)) + ' mm' : '--') + '</strong>' +
            '</div>' +
            '<div style="display:flex; align-items:center; justify-content:space-between;">' +
              '<span style="display:inline-flex; align-items:center; gap:4px;"><i data-lucide="wind" class="lucide-xs" style="color:#64748b;"></i> Gió:</span>' +
              '<strong class="tabular-nums">' + esc(windClean) + (w.windGusts ? ' (' + esc(String(w.windGusts)) + ')' : '') + '</strong>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div style="font-size:11px; color:#334155; font-weight:700; line-height:1.4; border-top:1px dashed ' + esc(w.border || '#ffedd5') + '; padding-top:8px; display:flex; align-items:flex-start; gap:5px;">' +
          '<i data-lucide="info" class="lucide-xs" style="color:' + esc(w.color || '#059669') + '; margin-top:2px; flex-shrink:0;"></i>' +
          '<span>' + esc(adviceClean) + '</span>' +
        '</div>' +
      '</div>';
    }).join('');

    if (root.lucide && typeof root.lucide.createIcons === 'function') {
      try { root.lucide.createIcons(); } catch (_) {}
    }
  }

  root.PBIotWeatherForecast = {
    renderForecastGrid: renderForecastGrid
  };
})(typeof window !== 'undefined' ? window : globalThis);
