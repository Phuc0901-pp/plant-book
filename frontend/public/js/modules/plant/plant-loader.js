(function (root) {
  async function loadPlant() {
    const slugInfo = root.slugInfo || {};
    const slug = root.slug || '';
    try {
      if (slugInfo.isFarmPortalRoute && slugInfo.farmId) {
        await root.loadFarmPortal(slugInfo.farmId);
        return;
      }

      if (slugInfo.farmId && (slugInfo.isDirectNfcRoute || slugInfo.nfcUid)) {
        const farmId = slugInfo.farmId;
        const nfcUid = slugInfo.nfcUid || slugInfo.slug;
        const tagRes = await fetch(`/api/plants/public-by-farm-uid/${encodeURIComponent(farmId)}/${encodeURIComponent(nfcUid)}`);
        const tagData = await tagRes.json();

        if (tagRes.status === 410 || tagData.is_revoked) {
          root.renderRevokedTagView(nfcUid, tagData.error);
          return;
        }
        if (!tagRes.ok) throw new Error(tagData.error || 'Không tìm thấy thông tin thẻ hoặc nông trại.');

        if (tagData.assigned && tagData.plant) {
          const plant = tagData.plant;
          root.currentPlantData = plant;
          document.title = `Sổ Nông Nhàn - TBSG Agtech - Hồ sơ cây ${plant.tree_code || plant.id} - Vườn ${plant.farm_name || 'Tân Bảo'}`;
          root.populateGateInfo(plant);
          const { user } = root.getStoredAuth();
          await root.renderPlant(plant, Boolean(root.userHasPlantAccess(user, plant)));
          return;
        }

        const { user } = root.getStoredAuth();
        const isFarmAuthorized = user && (user.role === 'admin' || Number(user.farm_id) === Number(farmId));
        if (isFarmAuthorized) {
          root.initFieldBindingModule(farmId, tagData.farm_name, tagData.puc_code, nfcUid, tagData.in_inventory, tagData.inventory_warning);
        } else {
          root.pendingBindingFarm = {
            farmId, farmName: tagData.farm_name, pucCode: tagData.puc_code, nfcUid,
            inInventory: tagData.in_inventory, inventoryWarning: tagData.inventory_warning
          };
          document.getElementById('loader').style.display = 'none';
          document.getElementById('auth-gate-view').style.display = 'block';
          document.getElementById('plant-view').style.display = 'none';
          if (document.getElementById('field-binding-view')) document.getElementById('field-binding-view').style.display = 'none';
          const gateTitle = document.getElementById('gate-plant-name');
          if (gateTitle) gateTitle.textContent = `Thẻ NFC: ${nfcUid}`;
          const gateCode = document.getElementById('gate-plant-code');
          if (gateCode) gateCode.textContent = 'Chưa gắn vào cây';
          const gateFarm = document.getElementById('gate-plant-farm');
          if (gateFarm) gateFarm.textContent = tagData.farm_name || `Trang trại #${farmId}`;
          const gateType = document.getElementById('gate-plant-type');
          if (gateType) gateType.textContent = 'NTAG213 Chưa kích hoạt';
        }
        return;
      }

      const primarySlug = slugInfo.slug || slug;
      let res = await fetch(`/api/plants/public/${encodeURIComponent(primarySlug)}`);
      let plant = await res.json();

      if (res.status === 410 || plant.is_revoked) {
        root.renderRevokedTagView(slugInfo.nfcUid || primarySlug, plant.error);
        return;
      }
      if (!res.ok && slugInfo.plantId && slugInfo.plantId !== primarySlug) {
        const fallbackRes = await fetch(`/api/plants/public/${encodeURIComponent(slugInfo.plantId)}`);
        if (fallbackRes.ok) {
          res = fallbackRes;
          plant = await fallbackRes.json();
        }
      }
      if (!res.ok) throw new Error(plant.error || 'Không tìm thấy hồ sơ cây trồng.');

      const activeNfcUid = slugInfo.nfcUid || (root.isFullNfcUid(slugInfo.slug) ? slugInfo.slug : '');
      if (activeNfcUid && (!plant.nfc_uid || plant.nfc_uid.toUpperCase() !== activeNfcUid.toUpperCase())) {
        root.renderRevokedTagView(activeNfcUid, 'Thẻ NFC này đã bị thay thế hoặc hủy kích hoạt.');
        return;
      }

      root.currentPlantData = plant;
      document.title = `Sổ Nông Nhàn - TBSG Agtech - Hồ sơ cây ${plant.tree_code || plant.id} - Vườn ${plant.farm_name || 'Tân Bảo'}`;
      root.populateGateInfo(plant);

      const { user } = root.getStoredAuth();
      if (root.userHasPlantAccess(user, plant)) {
        await root.renderPlant(plant, true);
      } else {
        document.getElementById('loader').style.display = 'none';
        document.getElementById('auth-gate-view').style.display = 'block';
        document.getElementById('plant-view').style.display = 'none';
      }
    } catch (err) {
      document.getElementById('loader').style.display = 'none';
      document.getElementById('error-view').style.display = 'block';
      document.getElementById('error-msg').textContent = err.message;
    }
  }

  root.PBPlantLoader = {
    loadPlant: loadPlant
  };
})(typeof window !== 'undefined' ? window : globalThis);
