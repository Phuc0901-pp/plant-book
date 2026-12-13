(function (root) {
  function defaultEsc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function exportNfcInventoryCsv(tags, farmName) {
    var cleanFarmName = String(farmName || 'TrangTrai').replace(/[^a-zA-Z0-9\u00C0-\u1EF9]/g, '_').replace(/_+/g, '_');
    var headers = ['STT', 'Mã Thẻ NFC (UID)', 'Trạng Thái', 'Cây Gán Thực Địa', 'Loại Cây / Giống', 'Vị Trí', 'Vĩ Độ (Lat)', 'Kinh Độ (Lng)', 'Thời Gian Cấp'];
    var escapeCsv = function (val) {
      if (val === null || val === undefined) return '""';
      return '"' + String(val).replace(/"/g, '""') + '"';
    };
    var csvRows = [headers.map(escapeCsv).join(',')];
    tags.forEach(function (t, idx) {
      var isAssigned = t.status === 'assigned';
      var statusText = isAssigned ? 'Đã gán cây' : 'Chưa gán';
      var treeText = (isAssigned && (t.tree_code || t.plant_id)) ? (t.tree_code ? ('Cây #' + t.tree_code) : ('Cây #' + t.plant_id)) : '—';
      var plantTypeDesc = t.plant_variety ? ((t.plant_type || 'Cây') + ' (' + t.plant_variety + ')') : (t.plant_type || '');
      var locationText = t.location || (t.plant_data && (t.plant_data.tag_position || t.plant_data.location)) || '';
      var hasGps = t.latitude != null && t.longitude != null && !isNaN(Number(t.latitude)) && !isNaN(Number(t.longitude)) && (Number(t.latitude) !== 0 || Number(t.longitude) !== 0);
      var latStr = hasGps ? Number(t.latitude).toFixed(6) : '';
      var lngStr = hasGps ? Number(t.longitude).toFixed(6) : '';
      var timeStr = t.scanned_at ? new Date(t.scanned_at).toLocaleString('vi-VN') : '';
      csvRows.push([idx + 1, t.nfc_uid || '', statusText, treeText, plantTypeDesc, locationText, latStr, lngStr, timeStr].map(escapeCsv).join(','));
    });

    var csvContent = '\uFEFF' + csvRows.join('\r\n');
    var blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    var now = new Date();
    var dateStr = '' + now.getFullYear() + String(now.getMonth() + 1).padStart(2, '0') + String(now.getDate()).padStart(2, '0');
    link.setAttribute('href', url);
    link.setAttribute('download', 'Danh_Sach_The_NFC_' + cleanFarmName + '_' + dateStr + '.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  function renderFieldTreeDom(plants, index, farmId, escFn) {
    var esc = typeof escFn === 'function' ? escFn : defaultEsc;
    if (!plants || !plants.length) {
      var treeDisplay = document.getElementById('field-tag-current-tree-display');
      if (treeDisplay) treeDisplay.innerHTML = '<span style="color:#ef4444; font-size:14px; font-weight:700;">Trang trại chưa có cây nào. Hãy tạo cây trước!</span>';
      return;
    }
    var p = plants[index];
    if (!p) return;
    var total = plants.length;
    var assignedCount = plants.filter(function (item) { return item.nfc_uid; }).length;
    var progressBadgeEl = document.getElementById('field-tag-progress-badge');
    if (progressBadgeEl) progressBadgeEl.innerHTML = 'Cây ' + (index + 1) + '/' + total + ' &nbsp;·&nbsp; Đã gán: <strong>' + assignedCount + '/' + total + '</strong>';

    var prevBtn = document.getElementById('btn-field-prev-tree');
    var nextBtn = document.getElementById('btn-field-next-tree');
    if (prevBtn) {
      prevBtn.disabled = index === 0;
      prevBtn.style.opacity = index === 0 ? '0.4' : '1';
      prevBtn.style.cursor = index === 0 ? 'not-allowed' : 'pointer';
    }
    if (nextBtn) {
      nextBtn.disabled = index >= total - 1;
      nextBtn.style.opacity = index >= total - 1 ? '0.4' : '1';
      nextBtn.style.cursor = index >= total - 1 ? 'not-allowed' : 'pointer';
    }

    var treeCodeEl = document.getElementById('field-tag-tree-code');
    if (treeCodeEl) treeCodeEl.textContent = p.tree_code || p.id;
    var plantTypeEl = document.getElementById('field-tag-plant-type');
    if (plantTypeEl) {
      var typeStr = p.plant_type || 'Cây ăn trái';
      var varietyStr = p.plant_variety ? (' — Giống: ' + String(p.plant_variety).replace(/\(durian\)|\(mango\)|\(avocado\)/gi, '').trim()) : '';
      plantTypeEl.textContent = typeStr + varietyStr;
    }

    var currentUidEl = document.getElementById('field-tag-current-uid');
    if (currentUidEl) {
      if (p.nfc_uid) {
        currentUidEl.innerHTML = '<span style="color:#059669; font-weight:800; font-family:ui-monospace, monospace;">' + esc(p.nfc_uid) + '</span>' +
          '<button type="button" class="u008" data-copy-text="' + esc(p.nfc_uid) + '" title="Sao chép UID" style="margin-left:6px;background:#f8fafc;border:1px solid #cbd5e1;color:#475569;padding:2px 6px;border-radius:6px;font-size:11px;cursor:pointer;"><i data-lucide="copy" class="lucide-xs"></i></button>';
      } else {
        currentUidEl.innerHTML = '<span style="color:#94a3b8; font-style:italic; font-weight:600;">Chưa liên kết thẻ NFC</span>';
      }
    }

    var statusPillEl = document.getElementById('field-tag-status-pill');
    if (statusPillEl) {
      statusPillEl.style.display = 'inline-flex';
      statusPillEl.style.alignItems = 'center';
      statusPillEl.style.gap = '4px';
      if (p.nfc_uid) {
        statusPillEl.innerHTML = '<i data-lucide="check-circle-2" class="lucide-xs"></i> ĐÃ GÁN THẺ';
        statusPillEl.style.background = '#ecfdf5';
        statusPillEl.style.color = '#047857';
        statusPillEl.style.border = '1px solid #a7f3d0';
      } else {
        statusPillEl.innerHTML = '<i data-lucide="circle-dashed" class="lucide-xs"></i> CHƯA GÁN';
        statusPillEl.style.background = '#f1f5f9';
        statusPillEl.style.color = '#64748b';
        statusPillEl.style.border = '1px solid #e2e8f0';
      }
    }

    var urls = root.PBPlantsTable
      ? root.PBPlantsTable.resolvePlantUrls(p, farmId)
      : { pubUrl: p.public_url || '', copyUrl: p.public_url || '' };
    var urlPreviewEl = document.getElementById('field-tag-public-url-preview');
    if (urlPreviewEl) {
      if (p.nfc_uid && urls.pubUrl) {
        urlPreviewEl.innerHTML = '<div style="display:flex; align-items:center; gap:6px;">' +
          '<a href="' + esc(urls.pubUrl) + '" target="_blank" rel="noopener noreferrer" style="color:#4f46e5; text-decoration:none; font-weight:700; font-size:11.5px; display:inline-flex; align-items:center; gap:4px; background:#eef2ff; padding:3px 8px; border-radius:6px; border:1px solid #c7d2fe;" title="Mở trang nhật ký công khai"><i data-lucide="external-link" class="lucide-sm"></i> Xem Web Public</a>' +
          '<button type="button" class="u008" data-action="copy-plant-url" data-url="' + esc(urls.copyUrl) + '" data-copy-text="' + esc(urls.copyUrl) + '" style="background:#f8fafc; border:1px solid #cbd5e1; color:#475569; padding:3px 8px; border-radius:6px; font-size:11px; font-weight:700; cursor:pointer;" title="Sao chép link"><i data-lucide="copy" class="lucide-sm"></i></button></div>';
      } else {
        urlPreviewEl.innerHTML = '<span style="color:#94a3b8; font-size:11px;">Sẵn sàng gán URL NDEF</span>';
      }
    }

    var nextPlant = plants[index + 1];
    var nextCodeEl = document.getElementById('field-tag-next-code');
    if (nextCodeEl) nextCodeEl.textContent = nextPlant ? (nextPlant.tree_code || nextPlant.id) : 'Hết vườn';
    if (root.PBPlantsTable) root.PBPlantsTable.bindCopyControls(document.getElementById('field-tagging-modal'));
    if (root.lucide && typeof root.lucide.createIcons === 'function') { try { root.lucide.createIcons(); } catch (_) {} }
  }

  function renderReorderPreviewRows(list, escFn) {
    var esc = typeof escFn === 'function' ? escFn : defaultEsc;
    var wrap = document.getElementById('reorder-gps-preview-table-wrap');
    if (wrap) {
      wrap.classList.add('pb-table-scroll');
      var tbl = wrap.querySelector('table');
      if (tbl) tbl.classList.add('tabular-nums');
    }
    return list.map(function (item, idx) {
      return '<tr style="border-bottom:1px solid #f1f5f9; ' + (idx % 2 === 1 ? 'background:#f8fafc;' : '') + '">' +
        '<td class="tabular-nums" style="padding:7px 10px; text-align:center; font-weight:700; color:#64748b;">' + (idx + 1) + '</td>' +
        '<td style="padding:7px 10px;"><span style="color:#94a3b8; text-decoration:line-through; font-size:11px;">#' + esc(item.old_tree_code) + '</span>' +
        '<i data-lucide="arrow-right" class="lucide-sm" style="font-size:10px; color:#10b981; margin:0 4px;"></i>' +
        '<strong style="color:#047857; font-size:13px;">#' + esc(item.new_tree_code) + '</strong></td>' +
        '<td class="tabular-nums" style="padding:7px 10px; font-family:monospace; font-size:11px; color:#0284c7;">' + Number(item.latitude).toFixed(6) + ', ' + Number(item.longitude).toFixed(6) + '</td>' +
        '<td style="padding:7px 10px; font-size:11.5px; color:#475569;">' + esc(item.location || '—') + '</td></tr>';
    }).join('');
  }

  root.PBPlantsFieldNfc = {
    exportNfcInventoryCsv: exportNfcInventoryCsv,
    renderFieldTreeDom: renderFieldTreeDom,
    renderReorderPreviewRows: renderReorderPreviewRows
  };
})(typeof window !== 'undefined' ? window : globalThis);
