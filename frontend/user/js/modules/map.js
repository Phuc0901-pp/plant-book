import { API } from '../core/api.js';
import { esc, sanitizeCoordinates, healthBadge, getCropImageSrc } from '../core/utils.js';

export let userMap = null;
export let userMarkers = [];
export let currentUserSatelliteSource = 'google';

let mapboxTokenFetched = false;

export function switchUserSatelliteSource(source) {
  currentUserSatelliteSource = source;
  if (window.PBUserMapCore) {
    window.PBUserMapCore.switchUserSatelliteSource(source, userMap);
  }
}
window.switchUserSatelliteSource = switchUserSatelliteSource;

export function getShortTreeCode(treeCode, plantId) {
  if (window.PBUserMapUtils) {
    return window.PBUserMapUtils.getShortTreeCode(treeCode, plantId);
  }
  const code = String(treeCode || plantId || '').trim();
  if (!code) return '';
  const match = code.match(/(\d+)$/);
  return match ? String(parseInt(match[1], 10)) : code;
}

export async function ensureUserMapboxToken() {
  if (mapboxTokenFetched && mapboxgl.accessToken) return;
  if (window.PBUserMapCore) {
    await window.PBUserMapCore.ensureUserMapboxToken(API);
  }
  mapboxTokenFetched = true;
}

export function initUserMap(farms, plants) {
  if (userMap) {
    try { userMap.remove(); } catch (_) {}
    userMap = null;
    window.userMap = null;
  }
  userMarkers = [];
  window.userMarkers = userMarkers;

  if (!window.PBUserMapCore) return;
  const map = window.PBUserMapCore.initUserMap(farms, plants, {
    sanitizeCoordinates,
    getSatelliteSource: () => currentUserSatelliteSource,
    getActiveMap: () => userMap,
    onUpdateMarkers: (targetPlants, flyToBounds) => updateUserMapMarkers(targetPlants, flyToBounds)
  });
  userMap = map;
  window.userMap = map;
}

export function buildPlantPopupHtml(plant, lat, lng) {
  if (window.PBUserMapPopup) {
    return window.PBUserMapPopup.buildPlantPopupHtml(plant, lat, lng, {
      esc,
      healthBadge,
      getCropImageSrc
    });
  }
  return '';
}

export function updateUserMapMarkers(plants, flyToBounds = false) {
  const targetMap = userMap || window.userMap;
  if (!targetMap || !window.PBUserMapMarkers) return;
  const nextMarkers = window.PBUserMapMarkers.updateUserMapMarkers(
    targetMap,
    userMarkers,
    plants,
    flyToBounds,
    {
      esc,
      healthBadge,
      getCropImageSrc,
      buildPlantPopupHtml
    }
  );
  userMarkers = nextMarkers;
  window.userMarkers = nextMarkers;
}
window.updateUserMapMarkers = updateUserMapMarkers;
window.renderUserMapMarkers = updateUserMapMarkers;

export function viewInternalPlantProfile(plantId) {
  if (window.PBUserMapCore) {
    window.PBUserMapCore.viewInternalPlantProfile(plantId);
  }
}
window.viewInternalPlantProfile = viewInternalPlantProfile;

export function addContourLinesToMap(map, options = {}) {
  if (window.PBUserMapContourRunner) {
    window.PBUserMapContourRunner.addContourLinesToMap(map, options, openFarmA4ExportModal);
  }
}

export function openFarmA4ExportModal(map) {
  if (window.PBUserMapA4Modal) {
    window.PBUserMapA4Modal.openFarmA4ExportModal(map, userMarkers);
  }
}
