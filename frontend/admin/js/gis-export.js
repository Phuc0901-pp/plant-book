function addContourLinesToMap(map, options) {
  var runner = window.PBAdminGisExportContourRunner;
  if (runner && typeof runner.setupContoursOnMap === 'function') {
    runner.setupContoursOnMap(map, options || {});
  }
}
window.addContourLinesToMap = addContourLinesToMap;

async function openAdminFarmA4ExportModal(map) {
  var a4CtxMod = window.PBAdminGisExportA4Context;
  var a4Tpl = window.PBAdminGisExportA4Template;
  var a4Maps = window.PBAdminGisExportA4Maps;
  var a4Tools = window.PBAdminGisExportA4Tools;
  var a4Print = window.PBAdminGisExportA4Print;
  if (!a4CtxMod || !a4Tpl || !a4Maps || !a4Tools || !a4Print) return;

  var farmCtx = a4CtxMod.resolveFarmContext(map);
  var edgeMetrics = a4CtxMod.computeEdgeMetrics(farmCtx.farmCoords, farmCtx.areaSqM);
  var eleRange = a4CtxMod.readElevationFromLegend(map);

  var ctx = Object.assign({}, farmCtx, edgeMetrics, eleRange, {
    exportDate: new Date().toLocaleDateString('vi-VN')
  });
  var alertItems = a4CtxMod.buildExportAlerts(ctx, map);
  var modal = a4Tpl.createA4ModalElement(ctx, alertItems);
  var maps = a4Maps.initA4MapInstances(map, ctx, addContourLinesToMap);
  var cleanupTools = a4Tools.initA4InteractiveWidgets(maps);
  a4Print.bindExportButtons(modal, ctx, maps, cleanupTools);
}
window.openAdminFarmA4ExportModal = openAdminFarmA4ExportModal;

window.showPlantTooltip = function (el, plant, event) {
  var mod = window.PBAdminGisExportTooltip;
  if (mod && typeof mod.showPlantTooltip === 'function') {
    mod.showPlantTooltip(el, plant, event);
  }
};

window.hidePlantTooltip = function () {
  var mod = window.PBAdminGisExportTooltip;
  if (mod && typeof mod.hidePlantTooltip === 'function') {
    mod.hidePlantTooltip();
  }
};

function syncFarmApiStatusUI(farm) {
  var mod = window.PBAdminGisExportFarmApi;
  if (mod && typeof mod.syncFarmApiStatusUI === 'function') {
    mod.syncFarmApiStatusUI(farm);
  }
}
window.syncFarmApiStatusUI = syncFarmApiStatusUI;

async function copyFarmLiveDatasetApiLink(farmId) {
  var mod = window.PBAdminGisExportFarmApi;
  if (mod && typeof mod.copyFarmLiveDatasetApiLink === 'function') {
    return mod.copyFarmLiveDatasetApiLink(farmId);
  }
}
window.copyFarmLiveDatasetApiLink = copyFarmLiveDatasetApiLink;

async function toggleFarmLiveApiAccess(farmId) {
  var mod = window.PBAdminGisExportFarmApi;
  if (mod && typeof mod.toggleFarmLiveApiAccess === 'function') {
    return mod.toggleFarmLiveApiAccess(farmId);
  }
}
window.toggleFarmLiveApiAccess = toggleFarmLiveApiAccess;

async function rotateFarmLiveApiKey(farmId) {
  var mod = window.PBAdminGisExportFarmApi;
  if (mod && typeof mod.rotateFarmLiveApiKey === 'function') {
    return mod.rotateFarmLiveApiKey(farmId);
  }
}
window.rotateFarmLiveApiKey = rotateFarmLiveApiKey;

async function openLiveApiGuidelineModal(farmId, preloadedRes) {
  var mod = window.PBAdminGisExportApiModal;
  if (mod && typeof mod.openLiveApiGuidelineModal === 'function') {
    return mod.openLiveApiGuidelineModal(farmId, preloadedRes);
  }
}
window.openLiveApiGuidelineModal = openLiveApiGuidelineModal;
