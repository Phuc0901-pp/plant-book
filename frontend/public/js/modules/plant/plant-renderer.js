(function (root) {
  async function renderPlant(plant, isEditable) {
    document.title = `Sổ Nông Nhàn - TBSG Agtech - Hồ sơ cây ${plant.tree_code || plant.id} - Vườn ${plant.farm_name || 'Tân Bảo'}`;
    const logs = plant.logs || [];
    const { user } = root.getStoredAuth();
    if (isEditable === undefined) isEditable = root.userHasPlantAccess(user, plant);

    root._publicLogsGrouped = {};
    root._publicLogDates = [];
    root._publicLogCurrentPage = 1;
    root._publicLogPageSize = 5;
    root._publicLogIsExpanded = false;
    root._plantSuppliesData = plant.farm_supplies || [];
    root._plantSuppliesCurrentPage = 1;
    root._plantSuppliesPageSize = 10;

    if (typeof root.enrichPublicPlantLogsWithAuditChain === 'function') {
      root.enrichPublicPlantLogsWithAuditChain(logs);
    }

    logs.forEach(log => {
      const dateStr = root.fmtDate(log.log_date);
      if (!root._publicLogsGrouped[dateStr]) {
        root._publicLogsGrouped[dateStr] = [];
        root._publicLogDates.push(dateStr);
      }
      root._publicLogsGrouped[dateStr].push(log);
    });

    const ctx = root.PBPlantRenderCtx.buildRenderContext(plant);
    root._allPublicMedia = ctx.allMediaList;
    root.PBPlantRenderCtx.renderHeaderSlots(plant, ctx, isEditable, user);

    const html = [
      root.PBPlantRenderPassport.renderCoreSectionHtml(plant, ctx, isEditable),
      root.PBPlantRenderExtended.renderExtendedSectionHtml(plant, ctx),
      root.PBPlantRenderTimeline.renderTimelineSectionHtml(plant, logs),
      root.PBPlantRenderActionsFooter.renderQuickActionsSectionHtml(isEditable),
      root.PBPlantRenderActionsFooter.renderFooterHtml(plant)
    ].join('');

    document.getElementById('loader').style.display = 'none';
    const view = document.getElementById('plant-view');
    view.innerHTML = html;
    view.style.display = 'block';
    if (root.lucide) root.lucide.createIcons();

    const mediaCardsContainer = document.getElementById('public-media-cards-container');
    if (mediaCardsContainer && root.renderMediaItemsHtml) {
      mediaCardsContainer.innerHTML = root.renderMediaItemsHtml(ctx.allMediaList);
    }

    root.populateCareSuppliesDropdowns(plant.farm_supplies || []);
    root._allPublicPlantLogs = logs;
    if (typeof root._populatePublicTimelineSupplyOptions === 'function') {
      root._populatePublicTimelineSupplyOptions(logs);
    }
    if (typeof root.renderPublicLogTimeline === 'function') {
      root.renderPublicLogTimeline(1, false);
    }
    if (root.PlantBookI18n && typeof root.PlantBookI18n.applyDomTranslations === 'function') {
      root.PlantBookI18n.applyDomTranslations();
    }

    root._currentPlantSatSource = 'google';
    root.switchPlantSatelliteSource = root.PBPlantMap.switchPlantSatelliteSource;
    if (ctx.hasMap) {
      root.PBPlantMap.initPlantLocationMap(plant);
    }
  }

  function toggleTimelineItem(event, el) {
    if (event.target.closest('.log-media-item') || event.target.closest('.remove-preview') || event.target.tagName === 'BUTTON') {
      return;
    }
    const item = el.closest('.timeline-item');
    const details = item.querySelector('.timeline-details');
    item.classList.toggle('expanded');
    if (item.classList.contains('expanded')) {
      details.style.maxHeight = (details.scrollHeight + 150) + 'px';
      details.style.opacity = '1';
    } else {
      details.style.maxHeight = '0';
      details.style.opacity = '0';
    }
  }

  async function toggleHealthStatus() {
    if (!root.currentPlantData) return;
    const { token, user } = root.getStoredAuth();
    if (!root.userHasPlantAccess(user, root.currentPlantData)) {
      root.openPublicAuthModal();
      return;
    }
    const current = root.currentPlantData.health_status;
    const nextStatus = current === 'Bệnh' ? 'Tốt' : 'Bệnh';
    if (!confirm(`Bạn có chắc chắn muốn thay đổi trạng thái sức khỏe cây trồng này thành "${nextStatus}" không?`)) return;

    try {
      const targetId = root.currentPlantData.public_slug || root.currentPlantData.id || root.slug;
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;
      const res = await fetch(`/api/plants/public/${encodeURIComponent(targetId)}/health`, {
        method: 'PATCH',
        headers: headers,
        body: JSON.stringify({ health_status: nextStatus })
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        if (res.status === 401 || res.status === 403) {
          alert(errData.error || 'Bạn không có quyền thay đổi trạng thái sức khỏe cây trồng này.');
          root.openPublicAuthModal();
          return;
        }
        throw new Error(errData.error || 'Lỗi hệ thống');
      }

      root.showPublicToast(`Đã chuyển trạng thái sức khỏe thành: ${nextStatus}`);
      try {
        const fetchKey = root.currentPlantData?.id || targetId;
        const refRes = await fetch(`/api/plants/public/${encodeURIComponent(fetchKey)}`);
        if (refRes.ok) {
          const updatedPlant = await refRes.json();
          root.currentPlantData = updatedPlant;
          const auth = root.getStoredAuth();
          await root.renderPlant(updatedPlant, root.userHasPlantAccess(auth.user, updatedPlant));
        } else {
          await root.loadPlant();
        }
      } catch (_) {
        await root.loadPlant();
      }
    } catch (err) {
      alert('Không thể cập nhật trạng thái sức khỏe: ' + err.message);
    }
  }

  root.PBPlantRenderer = {
    renderPlant: renderPlant,
    toggleTimelineItem: toggleTimelineItem,
    toggleHealthStatus: toggleHealthStatus
  };
})(typeof window !== 'undefined' ? window : globalThis);
