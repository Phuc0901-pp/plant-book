(function (root) {
  function renderFarmPolygons(map, farms, activeFarmId, bounds, onSelectFarm, getColorFn) {
    if (!map) return false;
    var hasBounds = false;
    (farms || []).forEach(function (farm) {
      var farmColor = typeof getColorFn === 'function' ? getColorFn(farm.user_id) : '#10b981';
      var coords = [];
      try {
        coords = typeof farm.polygon_coordinates === 'string'
          ? JSON.parse(farm.polygon_coordinates)
          : farm.polygon_coordinates;
      } catch (_) {}

      if (coords && Array.isArray(coords) && coords.length >= 3) {
        var srcId = 'gis-farm-src-' + farm.id;
        var layerId = 'gis-farm-layer-' + farm.id;
        var outlineId = 'gis-farm-outline-' + farm.id;
        var polyCoords = coords.slice();
        if (polyCoords.length > 0 &&
            (polyCoords[0][0] !== polyCoords[polyCoords.length - 1][0] ||
             polyCoords[0][1] !== polyCoords[polyCoords.length - 1][1])) {
          polyCoords.push(polyCoords[0]);
        }

        if (!map.getSource(srcId)) {
          map.addSource(srcId, {
            type: 'geojson',
            data: { type: 'Feature', geometry: { type: 'Polygon', coordinates: [polyCoords] } }
          });
          map.addLayer({
            id: layerId,
            type: 'fill',
            source: srcId,
            paint: { 'fill-color': farmColor, 'fill-opacity': activeFarmId === farm.id ? 0.5 : 0.28 }
          });
          map.addLayer({
            id: outlineId,
            type: 'line',
            source: srcId,
            paint: { 'line-color': farmColor, 'line-width': activeFarmId === farm.id ? 3.5 : 2 }
          });
          map.on('click', layerId, function () {
            if (typeof onSelectFarm === 'function') onSelectFarm(farm.id);
          });
          map.on('mouseenter', layerId, function () { map.getCanvas().style.cursor = 'pointer'; });
          map.on('mouseleave', layerId, function () { map.getCanvas().style.cursor = ''; });
        } else {
          if (map.getLayer(layerId)) {
            map.setPaintProperty(layerId, 'fill-color', farmColor);
            map.setPaintProperty(layerId, 'fill-opacity', activeFarmId === farm.id ? 0.5 : 0.28);
          }
          if (map.getLayer(outlineId)) {
            map.setPaintProperty(outlineId, 'line-color', farmColor);
            map.setPaintProperty(outlineId, 'line-width', activeFarmId === farm.id ? 3.5 : 2);
          }
        }
      }

      if (Array.isArray(coords) && bounds) {
        coords.forEach(function (pt) {
          if (Array.isArray(pt) && pt.length >= 2) {
            var lng = parseFloat(pt[0]);
            var lat = parseFloat(pt[1]);
            if (!isNaN(lng) && !isNaN(lat)) {
              if ((lat < -90 || lat > 90) && (lng >= -90 && lng <= 90)) {
                var tmp = lat; lat = lng; lng = tmp;
              }
              if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
                bounds.extend([lng, lat]);
                hasBounds = true;
              }
            }
          }
        });
      }
    });
    return hasBounds;
  }

  function syncPlantGpuClusters(map, displayPlants) {
    if (!map) return;
    try {
      var adminClusterSrcId = 'admin-plants-gpu-src';
      var adminClusterLayerId = 'admin-plants-gpu-clusters';
      var adminClusterCountId = 'admin-plants-gpu-cluster-count';

      if (displayPlants && displayPlants.length >= 250) {
        var validClusterFeatures = [];
        displayPlants.forEach(function (p) {
          if (!p || !p.latitude || !p.longitude) return;
          var lat = parseFloat(p.latitude);
          var lng = parseFloat(p.longitude);
          if (isNaN(lat) || isNaN(lng)) return;
          if ((lat < -90 || lat > 90) && (lng >= -90 && lng <= 90)) {
            var t = lat; lat = lng; lng = t;
          }
          if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return;
          validClusterFeatures.push({
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [lng, lat] },
            properties: {
              id: p.id,
              tree_code: p.tree_code || p.id,
              health_status: p.health_status || 'Tốt'
            }
          });
        });

        var clusterGeoJson = { type: 'FeatureCollection', features: validClusterFeatures };
        if (map.getSource(adminClusterSrcId)) {
          map.getSource(adminClusterSrcId).setData(clusterGeoJson);
        } else {
          map.addSource(adminClusterSrcId, {
            type: 'geojson',
            data: clusterGeoJson,
            cluster: true,
            clusterMaxZoom: 16,
            clusterRadius: 45
          });
          map.addLayer({
            id: adminClusterLayerId,
            type: 'circle',
            source: adminClusterSrcId,
            maxzoom: 16.2,
            filter: ['has', 'point_count'],
            paint: {
              'circle-color': ['step', ['get', 'point_count'], '#10b981', 25, '#0284c7', 100, '#f59e0b', 500, '#ef4444'],
              'circle-radius': ['step', ['get', 'point_count'], 18, 25, 22, 100, 27, 500, 33],
              'circle-stroke-width': 2.5,
              'circle-stroke-color': '#ffffff'
            }
          });
          map.addLayer({
            id: adminClusterCountId,
            type: 'symbol',
            source: adminClusterSrcId,
            maxzoom: 16.2,
            filter: ['has', 'point_count'],
            layout: {
              'text-field': '{point_count_abbreviated}',
              'text-font': ['DIN Offc Pro Medium', 'Arial Unicode MS Bold'],
              'text-size': 12
            },
            paint: { 'text-color': '#ffffff' }
          });
          map.on('click', adminClusterLayerId, function (e) {
            var features = map.queryRenderedFeatures(e.point, { layers: [adminClusterLayerId] });
            if (!features.length) return;
            var clusterId = features[0].properties.cluster_id;
            map.getSource(adminClusterSrcId).getClusterExpansionZoom(clusterId, function (err, zoom) {
              if (err) return;
              map.easeTo({ center: features[0].geometry.coordinates, zoom: Math.min(zoom + 1, 18) });
            });
          });
        }
      } else if (map.getSource(adminClusterSrcId)) {
        map.getSource(adminClusterSrcId).setData({ type: 'FeatureCollection', features: [] });
      }
    } catch (gpuClusterErr) {
      if (typeof console !== 'undefined') console.warn('[AdminGIS] GPU cluster sync warning:', gpuClusterErr.message);
    }
  }

  root.PBAdminGisMapLayers = {
    renderFarmPolygons: renderFarmPolygons,
    syncPlantGpuClusters: syncPlantGpuClusters
  };
})(typeof window !== 'undefined' ? window : globalThis);
