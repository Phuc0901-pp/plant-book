(function (root) {
  function getStoredAuth() {
    const token = localStorage.getItem('pb_token') || localStorage.getItem('token') || '';
    let user = null;
    try {
      const rawUser = localStorage.getItem('user');
      if (rawUser) user = JSON.parse(rawUser);
    } catch (e) {}
    return { token, user };
  }

  function userHasFarmAccess(user, farmId, farmObj = null) {
    if (!user || !user.id) return false;
    if (user.role === 'admin') return true;
    const targetFarmId = Number(farmId);
    if (user.farm_id && Number(user.farm_id) === targetFarmId) return true;
    if (Array.isArray(user.owned_farm_ids) && user.owned_farm_ids.map(Number).includes(targetFarmId)) return true;

    if (farmObj) {
      if (farmObj.user_id && Number(farmObj.user_id) === Number(user.id)) return true;
      if (farmObj.farm_owner_user_id && Number(farmObj.farm_owner_user_id) === Number(user.id)) return true;
      if (farmObj.owner_id && Number(farmObj.owner_id) === Number(user.id)) return true;
      if (farmObj.userId && Number(farmObj.userId) === Number(user.id)) return true;
      if (farmObj.farmOwnerUserId && Number(farmObj.farmOwnerUserId) === Number(user.id)) return true;
    }

    const currentFarm = root._currentFarmPortalData?.farm;
    if (currentFarm && (!targetFarmId || Number(currentFarm.id) === targetFarmId)) {
      if (currentFarm.user_id && Number(currentFarm.user_id) === Number(user.id)) return true;
      if (currentFarm.owner_id && Number(currentFarm.owner_id) === Number(user.id)) return true;
    }
    return false;
  }

  function userHasPlantAccess(user, plant) {
    if (!user || !user.id || !plant) return false;
    if (user.role === 'admin') return true;
    if (plant.farm_id && userHasFarmAccess(user, plant.farm_id, plant)) return true;
    if (user.farm_id && plant.farm_id && Number(user.farm_id) === Number(plant.farm_id)) return true;
    if (Array.isArray(user.owned_farm_ids) && plant.farm_id && user.owned_farm_ids.map(Number).includes(Number(plant.farm_id))) return true;
    if (plant.assigned_to_user_id && Number(user.id) === Number(plant.assigned_to_user_id)) return true;
    if (plant.farm_owner_user_id && Number(user.id) === Number(plant.farm_owner_user_id)) return true;
    if (plant.farm_owner_id && Number(user.id) === Number(plant.farm_owner_id)) return true;
    if (plant.farm_user_id && Number(user.id) === Number(plant.farm_user_id)) return true;
    if (plant.created_by && Number(user.id) === Number(plant.created_by)) return true;
    return false;
  }

  function populateGateInfo(plant) {
    if (!plant) return;
    const imgEl = document.getElementById('gate-plant-img');
    const typeEl = document.getElementById('gate-plant-type');
    const nameEl = document.getElementById('gate-plant-name');
    const codeEl = document.getElementById('gate-plant-code');
    const farmEl = document.getElementById('gate-plant-farm');

    if (imgEl) {
      const cropType = plant.plant_type || 'durian';
      const eng = root.resolveCropEnglishName ? root.resolveCropEnglishName(cropType) : 'durian';
      imgEl.onerror = function () {
        if (this.src.endsWith('/assets/crop/' + eng + '.png')) {
          this.src = '/assets/' + eng + '.png';
        } else if (this.src.endsWith('/assets/' + eng + '.png')) {
          this.src = '/assets/crop/durian.png';
        } else if (this.src.endsWith('/assets/crop/durian.png')) {
          this.src = '/assets/durian.png';
        } else {
          this.onerror = null;
          this.src = '/assets/crop/durian.png';
        }
      };
      imgEl.src = root.getCropImageSrc ? root.getCropImageSrc(plant) : '/assets/crop/durian.png';
      imgEl.alt = plant.plant_type || 'Cây trồng';
    }
    if (typeEl) {
      typeEl.textContent = plant.plant_variety ? `Giống: ${plant.plant_variety}` : (plant.plant_type || 'Cây trồng');
    }
    if (nameEl) {
      nameEl.textContent = plant.plant_type || 'Hồ sơ cây trồng';
    }
    if (codeEl) {
      codeEl.textContent = plant.tree_code || `#${plant.id}`;
    }
    if (farmEl) {
      farmEl.textContent = plant.farm_name || 'Hệ thống Nông trại';
    }
  }

  function logoutGate() {
    localStorage.removeItem('pb_token');
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    if (root.showPublicToast) root.showPublicToast('Đã đăng xuất.');
    if (root.showAuthGateView) root.showAuthGateView();
  }

  root.PBPlantAuth = {
    getStoredAuth: getStoredAuth,
    userHasFarmAccess: userHasFarmAccess,
    userHasPlantAccess: userHasPlantAccess,
    populateGateInfo: populateGateInfo,
    logoutGate: logoutGate
  };
})(typeof window !== 'undefined' ? window : globalThis);
