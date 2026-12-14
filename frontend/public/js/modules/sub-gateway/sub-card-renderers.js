import { escHtml } from './sub-utils.js';

export function syncStepperUI(app, stepNumber) {
  app.state.currentStep = stepNumber;
  for (let i = 1; i <= 4; i++) {
    const node = document.getElementById(`step-node-${i}`);
    const line = document.getElementById(`step-line-${i}`);
    if (!node) continue;
    const circle = node.querySelector('.step-circle');
    if (i < stepNumber) {
      node.classList.remove('active');
      node.classList.add('completed');
      if (circle) circle.innerHTML = '<i data-lucide="check" class="lucide-xs"></i>';
      if (line) line.classList.add('active');
    } else if (i === stepNumber) {
      node.classList.add('active');
      node.classList.remove('completed');
      if (circle) circle.innerText = `${i}`;
      if (line) line.classList.remove('active');
    } else {
      node.classList.remove('active', 'completed');
      if (circle) circle.innerText = `${i}`;
      if (line) line.classList.remove('active');
    }
  }
  app.renderIcons();
}

export function updateFarmSummaryBarUI(app) {
  const bar = document.getElementById('active-farm-summary-bar');
  if (!bar) return;
  if (!app.state.token || !app.state.user || app.state.currentStep === 1) {
    bar.style.display = 'none';
    return;
  }

  const currentFarm = (app.state.farms || []).find(f => f.id === app.state.selectedFarmId) || (app.state.farms && app.state.farms[0]);
  const farmName = currentFarm ? currentFarm.name : 'Trang trại của bạn';
  const pucCode = currentFarm && currentFarm.puc_code ? currentFarm.puc_code : `Lô #${app.state.selectedFarmId || 'A1'}`;
  const isAdmin = app.state.user && app.state.user.role === 'admin';
  const ownerName = currentFarm?.user_name || (app.state.user && (app.state.user.full_name || app.state.user.name)) || 'Chủ Vườn';
  const treeCount = (currentFarm && currentFarm.plant_count !== undefined) ? ` · Quy mô: ${currentFarm.plant_count} cây` : '';

  const nameEl = document.getElementById('summary-farm-name');
  const metaEl = document.getElementById('summary-farm-meta');
  if (nameEl) nameEl.innerText = farmName;
  if (metaEl) {
    metaEl.innerText = isAdmin
      ? `Quản trị hệ thống · Chủ: ${ownerName} · Mã PUC: ${pucCode}${treeCount}`
      : `Chủ vườn: ${ownerName} · Mã Lô: ${pucCode}${treeCount}`;
  }
  bar.style.display = 'flex';
}

export async function loadUserFarmsFlow(app) {
  if (!app.state.token) return;
  try {
    const res = await fetch('/api/farms', {
      headers: { 'Authorization': `Bearer ${app.state.token}` }
    });
    if (!res.ok) return;
    const farms = await res.json();
    app.state.farms = Array.isArray(farms) ? farms : [];

    const select = document.getElementById('select-farm-hub');
    const label = document.getElementById('label-farm-hub-select');
    const isAdmin = app.state.user && app.state.user.role === 'admin';

    if (label) {
      label.innerHTML = isAdmin
        ? `<i data-lucide="shield-check" class="lucide-xs"></i>  [QUẢN TRỊ VIÊN] Danh Sách Toàn Bộ Trang Trại (${app.state.farms.length} vườn)`
        : `<i data-lucide="trees" class="lucide-xs"></i> Trang Trại Của Bạn (${app.state.farms.length} vườn)`;
    }

    if (select) {
      if (app.state.farms.length === 0) {
        select.innerHTML = '<option value="">Không có trang trại nào</option>';
      } else {
        select.innerHTML = app.state.farms.map(f => {
          const owner = f.user_name || (f.user && f.user.full_name) || '';
          const ownerInfo = (isAdmin && owner) ? ` · Chủ: ${escHtml(owner)}` : '';
          const treeCount = f.plant_count !== undefined ? ` · ${Number(f.plant_count) || 0} cây` : '';
          const puc = f.puc_code ? `Mã PUC: ${escHtml(f.puc_code)}` : `Lô #${Number(f.id) || 0}`;
          return `<option value="${Number(f.id) || 0}" ${f.id === app.state.selectedFarmId ? 'selected' : ''}>${escHtml(f.name)} (${puc}${ownerInfo}${treeCount})</option>`;
        }).join('');
      }
    }

    if (app.state.farms.length > 0 && !app.state.selectedFarmId) {
      app.state.selectedFarmId = app.state.farms[0].id;
    }
    if (app.state.selectedFarmId) {
      await app.loadFarmPlantsList(app.state.selectedFarmId);
      app.updateFarmSummaryBar();
    }
    app.renderIcons();
  } catch (_) {}
}

export async function loadFarmPlantsListUI(app, farmId) {
  const listEl = document.getElementById('list-existing-plants');
  if (!listEl || !app.state.token) return;

  try {
    listEl.innerHTML = '<div style="padding:14px; text-align:center; color:#64748b;"><i data-lucide="loader-2" class="lucide-spin lucide-xs"></i> Đang tải danh sách cây trong trang trại...</div>';
    app.renderIcons();

    const res = await fetch(`/api/plants?farm_id=${farmId}`, {
      headers: { 'Authorization': `Bearer ${app.state.token}` }
    });
    if (!res.ok) {
      listEl.innerHTML = '<div style="padding:14px; text-align:center; color:#dc2626;">Không thể tải danh sách cây.</div>';
      return;
    }
    const plants = await res.json();
    const plantArray = Array.isArray(plants) ? plants : (plants.data || []);

    if (plantArray.length === 0) {
      listEl.innerHTML = '<div style="padding:14px; text-align:center; color:#64748b;">Chưa có cây nào trong vườn này. Hãy bấm "+ Khai báo cây trồng mới".</div>';
      return;
    }

    listEl.innerHTML = plantArray.map(p => {
      const treeCode = escHtml(p.tree_code || `#${p.id}`);
      const variety = escHtml(p.plant_variety || p.plant_type || 'Cây trồng');
      const plot = escHtml(p.plot_code || 'A1');
      const row = escHtml(p.row_number || 1);
      const nfcBadge = p.nfc_uid
        ? `<span style="display:inline-flex; align-items:center; gap:3px; background:#e0f2fe; color:#0369a1; padding:2px 6px; border-radius:4px; font-weight:700; font-size:11px;"><i data-lucide="radio" style="width:11px; height:11px;"></i> ${escHtml(p.nfc_uid)}</span>`
        : `<span style="background:#f1f5f9; color:#64748b; padding:2px 6px; border-radius:4px; font-size:11px;">Chưa gắn thẻ</span>`;
      const healthBadge = p.health_status === 'Kém'
        ? `<span style="display:inline-flex; align-items:center; gap:3px; background:#fef2f2; color:#dc2626; padding:2px 6px; border-radius:4px; font-size:11px; font-weight:600;"><i data-lucide="alert-triangle" style="width:11px; height:11px;"></i> ${escHtml(p.health_status)}</span>`
        : `<span style="display:inline-flex; align-items:center; gap:3px; background:#ecfdf5; color:#059669; padding:2px 6px; border-radius:4px; font-size:11px; font-weight:600;"><i data-lucide="sprout" style="width:11px; height:11px;"></i> ${escHtml(p.health_status || 'Tốt')}</span>`;

      return `
        <div class="tree-select-item" data-id="${Number(p.id) || 0}" data-code="${treeCode}">
          <div>
            <strong style="color:#059669; font-size:14px;">${treeCode}</strong>
            <span style="color:#0f172a; font-weight:700;">· ${variety}</span>
            <div style="font-size:12px; color:#475569; margin-top:4px; display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
              <span>Lô ${plot} · Hàng ${row}</span>
              ${nfcBadge}
              ${healthBadge}
            </div>
          </div>
          <button class="btn btn-sm btn-outline-green btn-bind-existing-tree" data-id="${Number(p.id) || 0}">
            <i data-lucide="link" class="lucide-xs"></i> Chọn Gán Thẻ
          </button>
        </div>
      `;
    }).join('');
    app.renderIcons();

    listEl.querySelectorAll('.btn-bind-existing-tree').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const plantId = parseInt(e.currentTarget.dataset.id);
        const found = plantArray.find(x => x.id === plantId);
        if (found) {
          app.prepareExistingPlantBind(found);
        }
      });
    });
  } catch (err) {
    listEl.innerHTML = `<div style="padding:14px; text-align:center; color:#dc2626;">Lỗi tải danh sách cây: ${escHtml(err.message)}</div>`;
  }
}
