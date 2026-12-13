(function (root) {
  function hasValidGps(t) {
    return t && t.latitude != null && t.longitude != null &&
      !isNaN(Number(t.latitude)) && !isNaN(Number(t.longitude)) &&
      (Number(t.latitude) !== 0 || Number(t.longitude) !== 0);
  }

  function filterAndSortTags(tags, state) {
    var st = state || {};
    var q = String(st.query || '').trim().toLowerCase();
    var statusFilter = st.statusFilter || 'all';
    var sortField = st.sortField || 'time';
    var sortOrder = st.sortOrder || 'desc';
    var list = (Array.isArray(tags) ? tags : []).slice();

    if (statusFilter === 'unassigned') list = list.filter(function (t) { return t.status !== 'assigned' && t.plant_id == null; });
    else if (statusFilter === 'assigned') list = list.filter(function (t) { return t.status === 'assigned' || t.plant_id != null; });
    else if (statusFilter === 'has_gps') list = list.filter(function (t) { return (t.status === 'assigned' || t.plant_id != null) && hasValidGps(t); });
    else if (statusFilter === 'no_gps') list = list.filter(function (t) { return (t.status === 'assigned' || t.plant_id != null) && !hasValidGps(t); });

    if (q) {
      list = list.filter(function (t) {
        return (t.nfc_uid && t.nfc_uid.toLowerCase().indexOf(q) !== -1) ||
          (t.tree_code && String(t.tree_code).toLowerCase().indexOf(q) !== -1) ||
          (t.plant_id && String(t.plant_id).indexOf(q) !== -1) ||
          (t.plant_type && t.plant_type.toLowerCase().indexOf(q) !== -1) ||
          (t.plant_variety && t.plant_variety.toLowerCase().indexOf(q) !== -1) ||
          (t.location && t.location.toLowerCase().indexOf(q) !== -1) ||
          (t.latitude && String(t.latitude).indexOf(q) !== -1) ||
          (t.longitude && String(t.longitude).indexOf(q) !== -1);
      });
    }

    list.sort(function (a, b) {
      var cmp = 0;
      if (sortField === 'id') cmp = (a.id || 0) - (b.id || 0);
      else if (sortField === 'uid') cmp = String(a.nfc_uid || '').localeCompare(String(b.nfc_uid || ''));
      else if (sortField === 'status') {
        var aVal = (a.status === 'assigned' || a.plant_id != null) ? 1 : 0;
        var bVal = (b.status === 'assigned' || b.plant_id != null) ? 1 : 0;
        cmp = aVal - bVal;
      } else if (sortField === 'tree') {
        var aTree = a.tree_code != null ? a.tree_code : (a.plant_id || '');
        var bTree = b.tree_code != null ? b.tree_code : (b.plant_id || '');
        var aNum = parseInt(String(aTree).replace(/\D/g, ''), 10);
        var bNum = parseInt(String(bTree).replace(/\D/g, ''), 10);
        cmp = (!isNaN(aNum) && !isNaN(bNum)) ? (aNum - bNum) : String(aTree).localeCompare(String(bTree));
      } else if (sortField === 'time') {
        var aRaw = a.tagged_at || a.assigned_at || a.scanned_at || a.created_at;
        var bRaw = b.tagged_at || b.assigned_at || b.scanned_at || b.created_at;
        var aTime = aRaw ? new Date(aRaw).getTime() : (a.id || 0);
        var bTime = bRaw ? new Date(bRaw).getTime() : (b.id || 0);
        cmp = aTime - bTime;
      }
      return sortOrder === 'asc' ? cmp : -cmp;
    });
    return list;
  }

  function updateSortIconsDom(sortField, sortOrder) {
    ['id', 'uid', 'status', 'tree', 'time'].forEach(function (col) {
      var iconEl = document.getElementById('sort-icon-' + col);
      if (!iconEl) return;
      if (sortField === col) {
        iconEl.style.opacity = '1';
        iconEl.style.color = '#059669';
        iconEl.innerHTML = sortOrder === 'asc' ? '<i data-lucide="arrow-up" class="lucide-sm"></i>' : '<i data-lucide="arrow-down" class="lucide-sm"></i>';
      } else {
        iconEl.style.opacity = '0.4';
        iconEl.style.color = '#94a3b8';
        iconEl.innerHTML = '<i data-lucide="arrow-up-down" class="lucide-sm"></i>';
      }
    });
    if (root.lucide) root.lucide.createIcons();
  }

  root.PBAdminPlantsNfcFilter = {
    hasValidGps: hasValidGps,
    filterAndSortTags: filterAndSortTags,
    updateSortIconsDom: updateSortIconsDom
  };
})(typeof window !== 'undefined' ? window : globalThis);
