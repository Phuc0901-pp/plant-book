(function (root) {
  function setMetricText(id, text) {
    var el = document.getElementById(id);
    if (!el) return;
    el.classList.add('tabular-nums');
    el.textContent = text;
  }

  function applySoilDepthSelection(soil, readings, selectedDepth) {
    var fmt = root.PBIotFmt;
    var cleanDepth = String(selectedDepth || '').replace(/^depth_/i, '').trim();
    var depthKeys = (soil && fmt) ? fmt.getSoilDepthKeys(soil) : [];
    var targetKey = null;
    if (soil) {
      if (cleanDepth) {
        if (soil['depth_' + cleanDepth]) targetKey = 'depth_' + cleanDepth;
        else if (soil['depth_' + cleanDepth + 'cm']) targetKey = 'depth_' + cleanDepth + 'cm';
        else targetKey = depthKeys[0];
      } else {
        targetKey = depthKeys[0];
      }
    }
    var activeSuffix = targetKey ? targetKey.replace(/^depth_/i, '') : cleanDepth;

    var bar = document.getElementById('iot-soil-depth-bar');
    if (bar) {
      bar.querySelectorAll('.iot-soil-depth-btn').forEach(function (btn) {
        var btnDepth = (btn.dataset && btn.dataset.depth) || btn.getAttribute('data-depth') || '';
        btn.classList.toggle('active', Boolean(activeSuffix && btnDepth === activeSuffix));
      });
    }
    if (!soil || !fmt) return activeSuffix;

    var levelData = (targetKey && soil[targetKey]) ? soil[targetKey] : soil;
    var moist = fmt.pickFiniteNumber(levelData.moisture, soil.moisture);
    var temp = fmt.pickFiniteNumber(levelData.temperature, levelData.temp, soil.temperature, soil.temp);
    var ph = fmt.pickFiniteNumber(levelData.ph, soil.ph);
    var ec = fmt.pickFiniteNumber(levelData.ec, soil.ec);
    var sal = fmt.pickFiniteNumber(levelData.salinity, soil.salinity);
    var npk = (levelData.npk && typeof levelData.npk === 'object') ? levelData.npk : ((soil.npk && typeof soil.npk === 'object') ? soil.npk : null);

    setMetricText('iot-soil-moisture', moist !== null ? fmt.formatMetricValue(moist, '%') : '--');
    setMetricText('iot-soil-temp', temp !== null ? fmt.formatMetricValue(temp, '°C') : '--');
    setMetricText('iot-soil-ph', ph !== null ? fmt.formatMetricValue(ph) : '--');
    setMetricText('iot-soil-ec', ec !== null ? fmt.formatMetricValue(ec, fmt.findSoilReadingUnit(readings, activeSuffix, 'soil_ec', 'µS/cm')) : '--');
    setMetricText('iot-soil-salinity', sal !== null ? fmt.formatMetricValue(sal, fmt.findSoilReadingUnit(readings, activeSuffix, 'soil_salinity', 'ppm')) : '--');

    if (npk) {
      var nVal = fmt.pickFiniteNumber(npk.n);
      var pVal = fmt.pickFiniteNumber(npk.p);
      var kVal = fmt.pickFiniteNumber(npk.k);
      if (nVal !== null || pVal !== null || kVal !== null) {
        setMetricText('iot-soil-npk', 'N:' + (nVal !== null ? nVal : '--') + ' | P:' + (pVal !== null ? pVal : '--') + ' | K:' + (kVal !== null ? kVal : '--'));
      } else {
        setMetricText('iot-soil-npk', '--');
      }
    } else {
      setMetricText('iot-soil-npk', '--');
    }
    return activeSuffix;
  }

  function hasSoilBucketValues(b, fmt) {
    if (!b || typeof b !== 'object') return false;
    return fmt.pickFiniteNumber(b.moisture, b.temperature, b.temp, b.ph, b.ec, b.salinity, b.vic) !== null ||
      Boolean(b.npk && fmt.pickFiniteNumber(b.npk.n, b.npk.p, b.npk.k) !== null);
  }

  function renderSoilAndWaterCards(res, selectedDepth, onSelectDepth) {
    var fmt = root.PBIotFmt;
    if (!fmt) return { hasSoil: false, hasWater: false, selectedDepth: selectedDepth };
    var soil = (res && res.soil_data && typeof res.soil_data === 'object') ? res.soil_data : null;
    var water = (res && res.water_data && typeof res.water_data === 'object') ? res.water_data : null;
    var readings = Array.isArray(res && res.normalized_readings) ? res.normalized_readings : [];

    var soilCard = document.getElementById('iot-card-soil');
    var depthBar = document.getElementById('iot-soil-depth-bar');
    var depthKeys = fmt.getSoilDepthKeys(soil);
    var hasSoil = hasSoilBucketValues(soil, fmt) || depthKeys.some(function (dk) { return hasSoilBucketValues(soil[dk], fmt); });

    if (soilCard) soilCard.style.display = hasSoil ? 'block' : 'none';
    var nextDepth = selectedDepth;
    if (depthBar) {
      depthBar.innerHTML = '';
      if (hasSoil && depthKeys.length > 0) {
        var availableDepths = depthKeys.map(function (dk) { return dk.replace(/^depth_/i, ''); });
        if (!nextDepth || availableDepths.indexOf(nextDepth) === -1) {
          nextDepth = availableDepths.indexOf('20cm') !== -1 ? '20cm' : availableDepths[0];
        }
        availableDepths.forEach(function (depthLabel) {
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.id = 'soil-depth-btn-' + depthLabel;
          btn.className = 'iot-soil-depth-btn' + (depthLabel === nextDepth ? ' active' : '');
          btn.setAttribute('data-depth', depthLabel);
          btn.textContent = 'Tầng ' + depthLabel;
          btn.addEventListener('click', function () { onSelectDepth(depthLabel); });
          depthBar.appendChild(btn);
        });
      }
    }
    if (hasSoil) nextDepth = applySoilDepthSelection(soil, readings, nextDepth || '');

    var wPh = water ? fmt.pickFiniteNumber(water.ph) : null;
    var wDo = water ? fmt.pickFiniteNumber(water.do) : null;
    var wTurb = water ? fmt.pickFiniteNumber(water.turbidity) : null;
    var wLevel = water ? fmt.pickFiniteNumber(water.level) : null;
    var wFullPct = water ? fmt.pickFiniteNumber(water.full_pct) : null;
    var wInstFlow = water ? fmt.pickFiniteNumber(water.instantaneous_flow) : null;
    var wFlowVol = water ? fmt.pickFiniteNumber(water.flow_volume) : null;
    var wCumul = water ? fmt.pickFiniteNumber(water.cumulative_water) : null;
    var wRawDist = water ? fmt.pickFiniteNumber(water.raw_distance) : null;
    var hasWater = Boolean(water && (
      wPh !== null || wDo !== null || wTurb !== null || wLevel !== null ||
      wFullPct !== null || wInstFlow !== null || wFlowVol !== null ||
      wCumul !== null || wRawDist !== null ||
      fmt.pickFiniteNumber(water.ec, water.temperature, water.orp) !== null
    ));

    var waterCard = document.getElementById('iot-card-water');
    if (waterCard) waterCard.style.display = hasWater ? 'block' : 'none';
    if (hasWater) {
      setMetricText('iot-water-ph', wPh !== null ? fmt.formatMetricValue(wPh) : '--');
      setMetricText('iot-water-do', wDo !== null ? fmt.formatMetricValue(wDo, 'mg/L') : '--');
      setMetricText('iot-water-turbidity', wTurb !== null ? fmt.formatMetricValue(wTurb, 'NTU') : '--');
      var levelText = '--';
      if (wLevel !== null) levelText = fmt.formatMetricValue(wLevel, 'm');
      else if (wFullPct !== null) levelText = fmt.formatMetricValue(wFullPct, '%');
      else if (wInstFlow !== null) levelText = fmt.formatMetricValue(wInstFlow, 'm³/h');
      else if (wFlowVol !== null) levelText = fmt.formatMetricValue(wFlowVol, 'L/min');
      else if (wCumul !== null) levelText = fmt.formatMetricValue(wCumul, 'm³');
      else if (wRawDist !== null) levelText = fmt.formatMetricValue(wRawDist, 'm');
      setMetricText('iot-water-level', levelText);
    }

    return { hasSoil: hasSoil, hasWater: hasWater, selectedDepth: nextDepth };
  }

  root.PBIotEnvCards = {
    applySoilDepthSelection: applySoilDepthSelection,
    renderSoilAndWaterCards: renderSoilAndWaterCards
  };
})(typeof window !== 'undefined' ? window : globalThis);
