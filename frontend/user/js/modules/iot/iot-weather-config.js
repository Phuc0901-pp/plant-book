(function (root) {
  var WMO_FORECAST_CONFIG = {
    0: { icon: 'sun', color: '#f59e0b', bg: '#fffbeb', border: '#fde68a', label: 'Trời nắng trong xanh', advice: 'Nắng ấm: Rất thích hợp bón phân rễ & tưới nước buổi sáng sớm.' },
    1: { icon: 'sun-medium', color: '#059669', bg: '#ecfdf5', border: '#a7f3d0', label: 'Quang mây, ít mây', advice: 'Mát mẻ: Thời điểm lý tưởng để tỉa cành, tạo tán và làm cỏ vườn.' },
    2: { icon: 'cloud-sun', color: '#0284c7', bg: '#f0f9ff', border: '#bae6fd', label: 'Mây rải rác', advice: 'Nắng gián đoạn: Thích hợp phun phân bón lá & vi lượng hấp thu nhanh.' },
    3: { icon: 'cloud', color: '#64748b', bg: '#f8fafc', border: '#e2e8f0', label: 'Nhiều mây âm u', advice: 'Trời nhiều mây: Thuận lợi thu hoạch trái và kiểm tra sâu bệnh hại.' },
    45: { icon: 'cloud-fog', color: '#64748b', bg: '#f8fafc', border: '#cbd5e1', label: 'Sương mù sáng sớm', advice: 'Sương mù ẩm: Chú ý phòng ngừa nấm bệnh sương mai trên đọt non.' },
    48: { icon: 'cloud-fog', color: '#64748b', bg: '#f8fafc', border: '#cbd5e1', label: 'Sương mù đọng sương', advice: 'Đọng sương ẩm: Tránh tưới quá ẩm làm tăng nguy cơ thối rễ.' },
    51: { icon: 'cloud-drizzle', color: '#38bdf8', bg: '#f0fdfa', border: '#99f6e4', label: 'Mưa phùn nhẹ', advice: 'Mưa phùn nhẹ: Có thể giảm lượng tưới nước, theo dõi độ ẩm đất.' },
    53: { icon: 'cloud-drizzle', color: '#0284c7', bg: '#eff6ff', border: '#bfdbfe', label: 'Mưa phùn vừa', advice: 'Mưa phùn: Hoãn phun thuốc BVTV để tránh lãng phí và trôi thuốc.' },
    55: { icon: 'cloud-rain', color: '#1d4ed8', bg: '#eff6ff', border: '#93c5fd', label: 'Mưa phùn nặng', advice: 'Mưa kéo dài: Cần đảm bảo hệ thống rãnh thoát nước vườn thông thoáng.' },
    61: { icon: 'cloud-rain', color: '#0284c7', bg: '#eff6ff', border: '#bfdbfe', label: 'Mưa rào nhẹ', advice: 'Mưa rào rải rác: Tận dụng nguồn đạm tự nhiên, tạm hoãn bón phân đạm.' },
    63: { icon: 'cloud-rain-wind', color: '#2563eb', bg: '#eff6ff', border: '#93c5fd', label: 'Mưa rào vừa', advice: 'Mưa rào vừa: Kiểm tra thoát nước gốc cây, tránh đọng nước cổ rễ.' },
    65: { icon: 'cloud-rain-wind', color: '#1d4ed8', bg: '#eff6ff', border: '#60a5fa', label: 'Mưa to nặng hạt', advice: 'Mưa to nặng hạt: Khơi thông dòng chảy thoát lũ, không đi lại làm nén đất.' },
    80: { icon: 'cloud-sun-rain', color: '#0284c7', bg: '#eff6ff', border: '#bfdbfe', label: 'Mưa rào thoáng qua', advice: 'Mưa rào ngắn: Thời tiết thuận lợi sau mưa để tiến hành thăm vườn.' },
    81: { icon: 'cloud-rain-wind', color: '#2563eb', bg: '#eff6ff', border: '#93c5fd', label: 'Mưa rào từng cơn', advice: 'Mưa từng đợt: Cắt tỉa cành khô, cành sâu bệnh bị gãy đổ.' },
    82: { icon: 'cloud-rain-wind', color: '#1e40af', bg: '#f1f5f9', border: '#94a3b8', label: 'Mưa rất to xối xả', advice: 'Mưa xối xả: Kê cao vật tư phân bón, kiểm tra an toàn điện trạm bơm.' },
    95: { icon: 'cloud-lightning', color: '#ea580c', bg: '#fff7ed', border: '#fed7aa', label: 'Mưa dông sét', advice: 'Dông sét: Gia cố cọc chống cây trồng lớn, ngắt nguồn điện tưới ngoài trời.' },
    96: { icon: 'cloud-lightning', color: '#dc2626', bg: '#fef2f2', border: '#fecaca', label: 'Dông lốc, mưa đá nhẹ', advice: 'Cảnh báo dông lốc: Kiểm tra neo giàn và lưới che chắn nhà màng.' },
    99: { icon: 'cloud-lightning', color: '#991b1b', bg: '#fef2f2', border: '#f87171', label: 'Dông lốc nguy hiểm', advice: 'Dông bão mạnh: Tạm dừng toàn bộ hoạt động ngoài đồng ruộng để an toàn.' }
  };

  var MOJIBAKE_REPLACEMENTS = [
    [/ã˜Ë¡|ðŸŒ¦ï¸|ã€\.\.\.|ðŸŒ¤ï¸|ðŸ[^\s]*|ã[^\s]*/gu, ''],
    [/Â°/g, '°'], [/Thá»©\s*Hai/g, 'Thứ Hai'], [/Thá»©\s*Ba/g, 'Thứ Ba'],
    [/Thá»©\s*TÆ°/g, 'Thứ Tư'], [/Thá»©\s*NÄƒm/g, 'Thứ Năm'],
    [/Thá»©\s*Sáu|Thá»©\s*Su/g, 'Thứ Sáu'], [/Thá»©\s*Bảy|Thá»©\s*By/g, 'Thứ Bảy'],
    [/Chá»§\s*Nháº­t|Chá»§\s*Nháºt/g, 'Chủ Nhật'], [/HÃ´m\s*nay|Hm\s*nay/g, 'Hôm nay'],
    [/Náº¯ng/g, 'Nắng'], [/áº¥m/g, 'ấm'], [/Thích\s*há»£p/g, 'Thích hợp'],
    [/phân\s*rá»\.\.\.|phân\s*rá»/g, 'phân rễ'], [/tÆ°á»›i/g, 'tưới'],
    [/nÆ°á»›c/g, 'nước'], [/buá»•i/g, 'buổi'], [/MÆ°a/g, 'Mưa'],
    [/Hạn\s*cháº¿/g, 'Hạn chế'], [/thuá»‘c/g, 'thuốc'],
    [/dá»\.\.\.|dá»/g, 'dễ'], [/bá»‹/g, 'bị'], [/rá»a/g, 'rửa'],
    [/Nhiá»\s*u/g, 'Nhiều'], [/Thá»\s*i/g, 'Thời'], [/Ä'iá»ƒm|Ä'iểm/g, 'điểm'],
    [/tá»'t|tốt/g, 'tốt'], [/nháº¥t/g, 'nhất'], [/Ä'á»ƒ/g, 'để'],
    [/gián\s*Ä'oạn/g, 'gián đoạn'], [/vi\s*lÆ°á»£ng/g, 'vi lượng'],
    [/dông\s*chiá»\s*u|giông\s*chiá»\s*u/g, 'dông chiều'],
    [/KhÆ¡i/g, 'Khơi'], [/ngáºp/g, 'ngập'], [/rá»±c/g, 'rực'], [/rá»¡/g, 'rỡ'],
    [/há»‡\s*thá»‘ng/g, 'hệ thống'], [/tá»±\s*Ä'á»™ng/g, 'tự động'],
    [/Thá»©/g, 'Thứ'], [/TÆ°/g, 'Tư'], [/NÄƒm/g, 'Năm'],
    [/Æ°/g, 'ư'], [/Æ¡/g, 'ơ'], [/Äƒ/g, 'ă'], [/Ä'/g, 'đ'],
    [/á»©/g, 'ứ'], [/á»±/g, 'ự'], [/á»›/g, 'ớ'], [/á»£/g, 'ợ'],
    [/áº¯/g, 'ắ'], [/áº¥/g, 'ấ'], [/áº¿/g, 'ế'], [/á»‘/g, 'ố'],
    [/á»•/g, 'ổ'], [/á»‡/g, 'ệ'], [/á»‹/g, 'ị'], [/áº¡/g, 'ạ'],
    [/áº£/g, 'ả'], [/á»/g, 'ộ'], [/TÃ¢y/g, 'Tây'],
    [/Ã¢/g, 'â'], [/Ã´/g, 'ô'], [/Ãª/g, 'ê'],
    [/Ä\x90Ã´ng/g, 'Đông'], [/Ä\x90/g, 'Đ'],
    [/Ã¡/g, 'á'], [/Ã\xa0/g, 'à'], [/Ã£/g, 'ã'],
    [/Ã©/g, 'é'], [/Ã¨/g, 'è'], [/áº½/g, 'ẽ'], [/áº¹/g, 'ẹ'],
    [/Ã\xad/g, 'í'], [/Ã¬/g, 'ì'], [/á»\x89/g, 'ỉ'], [/Ä©/g, 'ĩ'], [/á»\x8b/g, 'ị'],
    [/Ã³/g, 'ó'], [/Ã²/g, 'ò'], [/á»\x8f/g, 'ỏ'], [/Ãµ/g, 'õ'], [/á»\x8d/g, 'ọ'],
    [/Ãº/g, 'ú'], [/Ã¹/g, 'ù'], [/á»§/g, 'ủ'], [/Å©/g, 'ũ'], [/á»¥/g, 'ụ'],
    [/Ã½/g, 'ý'], [/á»³/g, 'ỳ'], [/á»·/g, 'ỷ'], [/á»¹/g, 'ỹ'], [/á»µ/g, 'ỵ'],
    [/Ä\x91/g, 'đ']
  ];

  function cleanUtf8Mojibake(str) {
    if (!str || typeof str !== 'string') return str || '';
    var out = str;
    for (var i = 0; i < MOJIBAKE_REPLACEMENTS.length; i++) {
      out = out.replace(MOJIBAKE_REPLACEMENTS[i][0], MOJIBAKE_REPLACEMENTS[i][1]);
    }
    return out.trim();
  }

  function normalizeWeatherIcon(rawIcon) {
    var iconName = String(rawIcon || 'sun').trim();
    if (iconName.indexOf('⚡') !== -1 || iconName.indexOf('⛈') !== -1 || iconName.indexOf('🌩') !== -1) return 'cloud-lightning';
    if (iconName.indexOf('🌦') !== -1) return 'cloud-sun-rain';
    if (iconName.indexOf('🌧') !== -1) return 'cloud-rain';
    if (iconName.indexOf('⛅') !== -1 || iconName.indexOf('🌤') !== -1) return 'cloud-sun';
    if (iconName.indexOf('☁') !== -1) return 'cloud';
    if (iconName.indexOf('☀️') !== -1 || iconName.indexOf('☀') !== -1) return 'sun';
    if (iconName.indexOf('fa-') === 0) {
      if (iconName.indexOf('sun-rain') !== -1) return 'cloud-sun-rain';
      if (iconName.indexOf('cloud-sun') !== -1) return 'cloud-sun';
      if (iconName.indexOf('sun') !== -1) return 'sun';
      if (iconName.indexOf('showers') !== -1 || iconName.indexOf('rain') !== -1) return 'cloud-rain';
      if (iconName.indexOf('bolt') !== -1 || iconName.indexOf('lightning') !== -1) return 'cloud-lightning';
      if (iconName.indexOf('cloud') !== -1) return 'cloud';
      return 'sun';
    }
    return /^[a-z0-9-]+$/.test(iconName) ? iconName : 'sun';
  }

  function buildForecastListFromOpenMeteo(data) {
    var daily = (data && data.daily) || {};
    if (!daily.time || !Array.isArray(daily.time)) return null;
    var dayNames = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
    var list = [];
    var count = Math.min(daily.time.length, 7);
    for (var i = 0; i < count; i++) {
      var dateStr = daily.time[i];
      var d = new Date(dateStr);
      var code = daily.weather_code ? daily.weather_code[i] : 0;
      var tMax = daily.temperature_2m_max && daily.temperature_2m_max[i] != null ? Math.round(daily.temperature_2m_max[i]) : null;
      var tMin = daily.temperature_2m_min && daily.temperature_2m_min[i] != null ? Math.round(daily.temperature_2m_min[i]) : null;
      var rain = daily.precipitation_probability_max && daily.precipitation_probability_max[i] != null ? daily.precipitation_probability_max[i] : 0;
      var rainSum = daily.precipitation_sum && daily.precipitation_sum[i] != null ? daily.precipitation_sum[i] : 0;
      var hum = daily.relative_humidity_2m_mean && daily.relative_humidity_2m_mean[i] != null ? Math.round(daily.relative_humidity_2m_mean[i]) : null;
      var wind = daily.wind_speed_10m_max && daily.wind_speed_10m_max[i] != null ? Math.round(daily.wind_speed_10m_max[i]) : null;
      var gusts = daily.wind_gusts_10m_max && daily.wind_gusts_10m_max[i] != null ? Math.round(daily.wind_gusts_10m_max[i]) : null;
      var et0 = daily.et0_fao_evapotranspiration && daily.et0_fao_evapotranspiration[i] != null ? Math.round(daily.et0_fao_evapotranspiration[i] * 10) / 10 : null;
      var cfg = WMO_FORECAST_CONFIG[code] || WMO_FORECAST_CONFIG[0];
      var advice = cfg.advice;
      if (rain >= 70 || rainSum >= 15) {
        advice = 'Khả năng mưa rất cao: Tuyệt đối không bón phân hay phun xịt thuốc BVTV vì sẽ bị rửa trôi.';
      } else if (et0 !== null && et0 >= 5.0) {
        advice = 'Bốc thoát hơi nước cao (' + et0 + 'mm/ngày): Khuyến nghị tưới bù ~' + Math.round(et0 * 30 * 0.85) + 'L/cây và che phủ gốc.';
      } else if (gusts && gusts >= 35) {
        advice = 'Cảnh báo gió giật ' + gusts + ' km/h: Kiểm tra giàn chống cành mang trái non.';
      }
      list.push({
        date: dateStr,
        day_index: i,
        day_label: i === 0 ? 'Hôm nay' : dayNames[d.getDay()],
        date_str: d.getDate() + '/' + (d.getMonth() + 1),
        icon: cfg.icon,
        color: cfg.color,
        bg: cfg.bg,
        border: cfg.border,
        temp: (tMin !== null && tMax !== null) ? tMin + '°C - ' + tMax + '°C' : '--',
        rain: rain + '%',
        rainSum: rainSum,
        humidity: hum !== null ? hum + '%' : '--',
        wind: wind !== null ? wind + ' km/h' : '--',
        windGusts: gusts,
        et0: et0,
        advice: advice,
        is_live_meteo: true
      });
    }
    return list;
  }

  root.PBIotWeatherCfg = {
    WMO_FORECAST_CONFIG: WMO_FORECAST_CONFIG,
    cleanUtf8Mojibake: cleanUtf8Mojibake,
    normalizeWeatherIcon: normalizeWeatherIcon,
    buildForecastListFromOpenMeteo: buildForecastListFromOpenMeteo
  };
})(typeof window !== 'undefined' ? window : globalThis);
