(function () {
  let _ssotModulesCache = [];
  let _activeSubtab = 'ssot';
  let _soilSensorsByFarm = {};

  function safeEsc(val) {
    if (typeof window.esc === 'function') return window.esc(val);
    return String(val ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }

  function isModuleOnline(m) {
    if (!m || m.is_active === false) return false;
    const st = String(m.last_pull_status || '').toLowerCase();
    return st !== 'error' && st !== 'failed';
  }

  function formatRelativePull(ts) {
    if (!ts) return 'Chưa kéo dữ liệu';
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return 'Chưa rõ';
    return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) + ' ' + d.toLocaleDateString('vi-VN');
  }

  function updateUnifiedKpis(modules, legacyDevices) {
    const mods = Array.isArray(modules) ? modules : [];
    const devs = Array.isArray(legacyDevices) ? legacyDevices : [];
    const total = mods.length + devs.length;
    const online = mods.filter(isModuleOnline).length + devs.filter(d => d.status !== 'Mất kết nối').length;
    const offline = Math.max(0, total - online);
    const battGood = mods.filter(isModuleOnline).length + devs.filter(d => d.battery_level === null || d.battery_level === undefined || Number(d.battery_level) >= 80).length;
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    set('kpi-iot-total', String(total));
    set('kpi-iot-online', String(online));
    set('kpi-iot-offline', String(offline));
    set('kpi-iot-battery', `${battGood}/${total}`);
  }

  function renderLoadingSkeleton() {
    const host = document.getElementById('ssot-iot-unified-host');
    if (!host) return;
    host.innerHTML = `<div style="display:grid;gap:10px;padding:12px 0;" aria-busy="true">${[1, 2, 3].map(() => '<div class="u439-sk" style="height:56px;border-radius:10px;"></div>').join('')}</div>`;
  }

  function switchSsotDeviceSubtab(subtab) {
    _activeSubtab = subtab === 'legacy' ? 'legacy' : 'ssot';
    const ssotPane = document.getElementById('ssot-iot-modules-pane');
    const legacyWrap = document.getElementById('legacy-devices-table-wrap');
    if (ssotPane) ssotPane.style.display = _activeSubtab === 'ssot' ? 'block' : 'none';
    if (legacyWrap) legacyWrap.style.display = _activeSubtab === 'legacy' ? 'block' : 'none';
    const btnSsot = document.getElementById('iot-subtab-ssot');
    const btnLeg = document.getElementById('iot-subtab-legacy');
    if (btnSsot) btnSsot.classList.toggle('active', _activeSubtab === 'ssot');
    if (btnLeg) btnLeg.classList.toggle('active', _activeSubtab === 'legacy');
    if (window.LucianTabs039 && typeof window.LucianTabs039.sync === 'function') window.LucianTabs039.sync();
  }

  function renderUnifiedIotPanel() {
    const host = document.getElementById('ssot-iot-unified-host');
    if (!host) return;
    const legacyCount = Array.isArray(window.devicesCache) ? window.devicesCache.length : 0;
    const farmFilter = document.getElementById('db-iot-filter-farm')?.value || 'all';
    const searchVal = (document.getElementById('db-iot-search-input')?.value || '').trim().toLowerCase();
    const filtered = _ssotModulesCache.filter(m => {
      const okFarm = farmFilter === 'all' || String(m.farm_id) === String(farmFilter);
      const okSearch = !searchVal || `${m.name || ''} ${m.farm_name || ''} ${m.device_type || ''} ${m.customer_name || ''}`.toLowerCase().includes(searchVal);
      return okFarm && okSearch;
    });

    const rowsHtml = filtered.length === 0
      ? `<tr><td colspan="6" style="padding:28px;text-align:center;color:#64748b;font-size:13px;">Chưa có Module IoT nào khớp bộ lọc. Hãy cấu hình ở mục <strong>Tích hợp Module</strong>.</td></tr>`
      : filtered.map(m => {
          const online = isModuleOnline(m);
          const badgeStyle = online ? 'background:#ecfdf5;color:#15803d;border:1px solid #a7f3d0;' : 'background:#fef2f2;color:#b91c1c;border:1px solid #fecaca;';
          const uidCount = Array.isArray(m.uid_bindings) ? m.uid_bindings.length : 0;
          return `<tr style="border-bottom:1px solid #f1f5f9;font-size:13px;">
            <td style="padding:12px 14px;"><strong style="color:#0f172a;">${safeEsc(m.name || 'Module IoT')}</strong><div style="font-size:11px;color:#64748b;">#${m.id} · ${uidCount} thẻ UID gắn</div></td>
            <td><span style="font-size:11.5px;font-weight:700;padding:3px 8px;border-radius:6px;background:#f8fafc;border:1px solid #e2e8f0;color:#334155;">${safeEsc(m.device_type || 'multi_sensor')}</span></td>
            <td><strong style="color:#15803d;">${safeEsc(m.farm_name || 'N/A')}</strong><div style="font-size:11px;color:#64748b;">${safeEsc(m.customer_name || '')}</div></td>
            <td><span class="badge" style="font-size:11px;font-weight:800;padding:3px 10px;border-radius:20px;${badgeStyle}">${online ? 'Đang hoạt động' : 'Tạm ngưng / Lỗi'}</span></td>
            <td style="font-size:11.5px;color:#64748b;">${safeEsc(formatRelativePull(m.last_pulled_at))}</td>
            <td style="text-align:center;"><button type="button" class="btn btn-sm" onclick="showPage('iot-modules')" style="min-height:36px;padding:6px 10px;font-size:11.5px;font-weight:700;background:#ecfdf5;color:#15803d;border:1px solid #a7f3d0;border-radius:8px;cursor:pointer;display:inline-flex;align-items:center;gap:4px;"><i data-lucide="plug-zap" class="lucide-xs"></i> Cấu hình</button></td>
          </tr>`;
        }).join('');

    host.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:14px;">
        <div class="u039-tabs" style="display:flex;gap:8px;align-items:center;">
          <button type="button" id="iot-subtab-ssot" class="${_activeSubtab === 'ssot' ? 'active' : ''}" onclick="PBAdminDevicesSsot.switchSsotDeviceSubtab('ssot')" style="min-height:44px;padding:8px 14px;background:none;border:none;font-size:13px;font-weight:800;color:#15803d;cursor:pointer;display:inline-flex;align-items:center;gap:6px;"><i data-lucide="cpu" class="lucide-sm"></i> Module IoT Khách hàng (SSOT · ${filtered.length})</button>
          <button type="button" id="iot-subtab-legacy" class="${_activeSubtab === 'legacy' ? 'active' : ''}" onclick="PBAdminDevicesSsot.switchSsotDeviceSubtab('legacy')" style="min-height:44px;padding:8px 14px;background:none;border:none;font-size:13px;font-weight:700;color:#475569;cursor:pointer;display:inline-flex;align-items:center;gap:6px;"><i data-lucide="radio" class="lucide-sm"></i> Thiết bị Push Legacy (${legacyCount})</button>
        </div>
        <button type="button" class="btn btn-primary btn-sm" onclick="showPage('iot-modules')" style="min-height:40px;padding:8px 14px;background:#15803d;color:#fff;border:none;border-radius:8px;font-size:12px;font-weight:800;cursor:pointer;display:inline-flex;align-items:center;gap:6px;"><i data-lucide="external-link" class="lucide-xs"></i> Mở Tích hợp Module</button>
      </div>
      <div id="ssot-iot-modules-pane" style="display:${_activeSubtab === 'ssot' ? 'block' : 'none'};overflow-x:auto;">
        <table style="width:100%;border-collapse:collapse;">
          <thead><tr style="background:#f8fafc;font-size:12px;color:#64748b;text-align:left;"><th style="padding:10px 14px;">Tên Module IoT</th><th>Phân loại</th><th>Trang trại &amp; Chủ hộ</th><th>Trạng thái SSOT</th><th>Cập nhật gần nhất</th><th style="text-align:center;">Điều hướng</th></tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>`;
    switchSsotDeviceSubtab(_activeSubtab);
    if (window.lucide && typeof window.lucide.createIcons === 'function') window.lucide.createIcons();
  }

  async function loadUnifiedIotInventory(showToastNotice = false) {
    renderLoadingSkeleton();
    try {
      const [modulesRes, devicesRes] = await Promise.all([
        typeof api === 'function' ? api('/admin/iot-modules').catch(() => ({ modules: [] })) : Promise.resolve({ modules: [] }),
        typeof api === 'function' ? api('/devices').catch(() => []) : Promise.resolve([])
      ]);
      _ssotModulesCache = Array.isArray(modulesRes) ? modulesRes : (Array.isArray(modulesRes?.modules) ? modulesRes.modules : []);
      const devs = Array.isArray(devicesRes) ? devicesRes : [];
      window.devicesCache = devs;
      updateUnifiedKpis(_ssotModulesCache, devs);
      renderUnifiedIotPanel();
      if (showToastNotice && typeof window.toast === 'function') window.toast(`Đã đồng bộ ${_ssotModulesCache.length} Module IoT SSOT`, 'success');
    } catch (err) {
      console.error('loadUnifiedIotInventory error:', err);
    }
  }

  async function getRealSoilMetricsForFarm(farmId) {
    if (!farmId || farmId === 'all') return null;
    if (_soilSensorsByFarm[farmId]) return _soilSensorsByFarm[farmId];
    try {
      const res = typeof api === 'function' ? await api(`/farms/${farmId}/iot-data`) : null;
      const soil = res?.soil_data || res?.sensors?.soil_data || null;
      if (soil) _soilSensorsByFarm[farmId] = soil;
      return soil;
    } catch (_) {
      return null;
    }
  }

  window.PBAdminDevicesSsot = { loadUnifiedIotInventory, renderUnifiedIotPanel, switchSsotDeviceSubtab, getRealSoilMetricsForFarm };
})();
