(function (root) {
  function bindHourlyPillClicks(pillsContainer, onSelectDay) {
    if (!pillsContainer || pillsContainer.dataset.bound === '1') return;
    pillsContainer.dataset.bound = '1';
    pillsContainer.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('[data-day-mode]') : null;
      if (!btn) return;
      var mode = btn.getAttribute('data-day-mode');
      if (mode && typeof onSelectDay === 'function') onSelectDay(mode);
    });
  }

  function render24HourHourlySection(hourlyData, dailyData, selectedMode, onSelectDay) {
    if (!hourlyData || !hourlyData.time || !Array.isArray(hourlyData.time)) return;
    var mode = selectedMode || 'live24';
    var fmt = root.PBIotFmt;
    var cfgMod = root.PBIotWeatherCfg;
    var esc = fmt ? fmt.esc : function (v) { return String(v || ''); };
    var wmoMap = (cfgMod && cfgMod.WMO_FORECAST_CONFIG) || {};
    var daysOfWeek = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

    var pillsContainer = document.getElementById('user-iot-hourly-day-pills');
    if (pillsContainer && dailyData && dailyData.time) {
      bindHourlyPillClicks(pillsContainer, onSelectDay);
      var pillsHtml = '<button type="button" data-day-mode="live24" class="btn btn-sm ' + (mode === 'live24' ? 'active' : '') + '" style="padding:3px 9px; font-size:11px; font-weight:800; border-radius:6px; white-space:nowrap; cursor:pointer; ' + (mode === 'live24' ? 'background:#059669; color:#fff; border:1px solid #059669;' : 'background:#ffffff; color:#475569; border:1px solid #cbd5e1;') + '">' +
        '<i data-lucide="clock" class="lucide-xs"></i> 24h Tiếp theo (Live)</button>';
      var dayCount = Math.min(dailyData.time.length, 7);
      for (var i = 0; i < dayCount; i++) {
        var d = new Date(dailyData.time[i]);
        var dayName = i === 0 ? 'Hôm nay' : i === 1 ? 'Ngày mai' : daysOfWeek[d.getDay()];
        var isAct = mode === 'day_' + i;
        pillsHtml += '<button type="button" data-day-mode="day_' + i + '" class="btn btn-sm ' + (isAct ? 'active' : '') + '" style="padding:3px 9px; font-size:11px; font-weight:700; border-radius:6px; white-space:nowrap; cursor:pointer; ' + (isAct ? 'background:#059669; color:#fff; border:1px solid #059669;' : 'background:#ffffff; color:#475569; border:1px solid #cbd5e1;') + '">' +
          esc(dayName) + ' (' + d.getDate() + '/' + (d.getMonth() + 1) + ')</button>';
      }
      pillsContainer.innerHTML = pillsHtml;
    }

    var startIdx = 0;
    var viewTitleStr = '';
    if (mode === 'live24') {
      var nowIso = new Date().toISOString().slice(0, 13);
      var curIdx = hourlyData.time.findIndex(function (t) { return t.indexOf(nowIso) === 0; });
      if (curIdx === -1) curIdx = 0;
      startIdx = curIdx + 1;
      if (startIdx >= hourlyData.time.length) startIdx = curIdx;
      var startObj = new Date(hourlyData.time[startIdx]);
      var endObj = new Date(hourlyData.time[Math.min(startIdx + 23, hourlyData.time.length - 1)]);
      viewTitleStr = 'Dự báo 24 giờ liên tục từ ' + startObj.getHours() + ':00 ' + startObj.getDate() + '/' + (startObj.getMonth() + 1) + ' đến ' + endObj.getHours() + ':00 ' + endObj.getDate() + '/' + (endObj.getMonth() + 1);
    } else {
      var dayIdx = parseInt(mode.replace('day_', ''), 10) || 0;
      startIdx = dayIdx * 24;
      if (startIdx >= hourlyData.time.length) startIdx = 0;
      var targetDate = new Date(hourlyData.time[startIdx]);
      var dayLabel = dayIdx === 0 ? 'Hôm nay' : dayIdx === 1 ? 'Ngày mai' : daysOfWeek[targetDate.getDay()];
      viewTitleStr = 'Dự báo trọn vẹn 24 khung giờ của ' + dayLabel + ' (' + targetDate.toLocaleDateString('vi-VN') + ') (00:00 - 23:00)';
    }

    var titleEl = document.getElementById('user-iot-hourly-title');
    if (titleEl) titleEl.textContent = viewTitleStr;

    var endIdx = Math.min(startIdx + 24, hourlyData.time.length);
    var sliceTimes = hourlyData.time.slice(startIdx, endIdx);
    var sliceTemps = hourlyData.temperature_2m ? hourlyData.temperature_2m.slice(startIdx, endIdx) : [];
    var sliceRainProbs = hourlyData.precipitation_probability ? hourlyData.precipitation_probability.slice(startIdx, endIdx) : [];
    var sliceRainSums = hourlyData.precipitation ? hourlyData.precipitation.slice(startIdx, endIdx) : [];
    var sliceWmoCodes = hourlyData.weather_code ? hourlyData.weather_code.slice(startIdx, endIdx) : [];
    var sliceWinds = hourlyData.wind_speed_10m ? hourlyData.wind_speed_10m.slice(startIdx, endIdx) : [];
    var sliceWindGusts = hourlyData.wind_gusts_10m ? hourlyData.wind_gusts_10m.slice(startIdx, endIdx) : [];
    var sliceEt0s = hourlyData.et0_fao_evapotranspiration ? hourlyData.et0_fao_evapotranspiration.slice(startIdx, endIdx) : [];

    var track = document.getElementById('user-iot-24h-hourly-track');
    if (track) {
      var cardsHtml = '';
      var firstDateDay = sliceTimes.length > 0 ? new Date(sliceTimes[0]).getDate() : null;
      for (var j = 0; j < sliceTimes.length; j++) {
        var dObj = new Date(sliceTimes[j]);
        var hourNum = dObj.getHours();
        var hourLabel = (hourNum < 10 ? '0' : '') + hourNum + ':00';
        var isNextDay = firstDateDay !== null && dObj.getDate() !== firstDateDay;
        var code = sliceWmoCodes[j] !== undefined ? sliceWmoCodes[j] : 0;
        var cfg = wmoMap[code] || wmoMap[0] || { icon: 'sun', color: '#f59e0b' };
        var temp = sliceTemps[j] !== undefined ? Math.round(sliceTemps[j]) : '--';
        var rainP = sliceRainProbs[j] !== undefined ? sliceRainProbs[j] : 0;
        var rainM = sliceRainSums[j] !== undefined ? sliceRainSums[j] : 0;
        var wind = sliceWinds[j] !== undefined ? Math.round(sliceWinds[j]) : 0;
        var gusts = sliceWindGusts[j] !== undefined ? Math.round(sliceWindGusts[j]) : null;
        var et0 = sliceEt0s[j] !== undefined ? Math.round(sliceEt0s[j] * 10) / 10 : null;

        var sprayBadge = '<span style="font-size:9.5px; font-weight:800; background:#ecfdf5; color:#047857; border:1px solid #a7f3d0; padding:2px 6px; border-radius:6px; display:inline-flex; align-items:center; gap:3px;"><i data-lucide="check-circle-2" class="lucide-xs"></i> Phun tốt</span>';
        if (rainP >= 50 || wind >= 25 || (gusts && gusts >= 35)) {
          sprayBadge = '<span style="font-size:9.5px; font-weight:800; background:#fef2f2; color:#b91c1c; border:1px solid #fecaca; padding:2px 6px; border-radius:6px; display:inline-flex; align-items:center; gap:3px;"><i data-lucide="x-circle" class="lucide-xs"></i> Không phun</span>';
        } else if (rainP >= 25 || wind >= 15) {
          sprayBadge = '<span style="font-size:9.5px; font-weight:800; background:#fffbeb; color:#b45309; border:1px solid #fde68a; padding:2px 6px; border-radius:6px; display:inline-flex; align-items:center; gap:3px;"><i data-lucide="alert-triangle" class="lucide-xs"></i> Thận trọng</span>';
        }

        cardsHtml += '<div style="min-width:130px; max-width:134px; background:#ffffff; border:1.5px solid ' + (j === 0 ? '#059669' : '#e2e8f0') + '; border-radius:12px; padding:9px; display:flex; flex-direction:column; justify-content:space-between; box-shadow:0 1px 3px rgba(0,0,0,0.02); flex-shrink:0;">' +
          '<div>' +
            '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:3px;">' +
              '<span class="tabular-nums" style="font-size:12px; font-weight:900; color:#0f172a; background:#f1f5f9; padding:2px 5px; border-radius:6px;">' + esc(hourLabel) + '</span>' +
              (isNextDay ? '<span style="font-size:9px; font-weight:800; color:#059669; background:#ecfdf5; padding:1px 3px; border-radius:4px;">+1d</span>' : '') +
            '</div>' +
            '<div style="text-align:center; padding:5px 0 3px;">' +
              '<i data-lucide="' + esc(cfg.icon) + '" style="width:24px; height:24px; color:' + esc(cfg.color) + '; margin-bottom:2px; display:inline-block;"></i>' +
              '<div class="tabular-nums" style="font-size:16px; font-weight:900; color:#0f172a;">' + esc(String(temp)) + '°C</div>' +
            '</div>' +
            '<div style="font-size:10.5px; color:#475569; display:flex; flex-direction:column; gap:2px; background:#f8fafc; padding:5px 6px; border-radius:6px; margin:3px 0 5px;">' +
              '<div style="display:flex; align-items:center; justify-content:space-between;"><span style="color:#0284c7;"><i data-lucide="cloud-rain" class="lucide-xs"></i> Mưa:</span><strong class="tabular-nums">' + esc(String(rainP)) + '%' + (rainM > 0 ? ' (' + esc(String(rainM)) + 'mm)' : '') + '</strong></div>' +
              '<div style="display:flex; align-items:center; justify-content:space-between;"><span style="color:#64748b;"><i data-lucide="wind" class="lucide-xs"></i> Gió:</span><strong class="tabular-nums">' + esc(String(wind)) + 'km/h</strong></div>' +
              (et0 !== null ? '<div style="display:flex; align-items:center; justify-content:space-between;"><span style="color:#16a34a;"><i data-lucide="sprout" class="lucide-xs"></i> ET₀:</span><strong class="tabular-nums" style="color:#15803d;">' + esc(String(et0)) + 'mm</strong></div>' : '') +
            '</div>' +
          '</div>' +
          '<div style="text-align:center;">' + sprayBadge + '</div>' +
        '</div>';
      }
      track.innerHTML = cardsHtml;
    }

    if (root.lucide && typeof root.lucide.createIcons === 'function') {
      try { root.lucide.createIcons(); } catch (_) {}
    }
  }

  root.PBIotWeatherHourly = {
    render24HourHourlySection: render24HourHourlySection
  };
})(typeof window !== 'undefined' ? window : globalThis);
