(function (root) {
  function renderPlantRow(p, folderId, opts) {
    var tableUi = root.PBAdminPlantsTable;
    var esc = opts.esc || (tableUi ? tableUi.defaultEsc : function (v) { return String(v == null ? '' : v); });
    var urls = typeof opts.buildPlantUrls === 'function' ? opts.buildPlantUrls(p) : { publicUrl: '', nfcUrl: '', gs1CopyUrl: '' };
    var isChecked = root.PBAdminPlantsBulk && root.PBAdminPlantsBulk.isSelected(p.id);
    var gpsHtml = tableUi
      ? tableUi.renderGpsChip(p.latitude, p.longitude, esc, true)
      : (p.latitude && p.longitude ? esc(Number(p.latitude).toFixed(4) + ', ' + Number(p.longitude).toFixed(4)) : '<span style="color:#cbd5e1;">Chưa định vị</span>');
    var nfcHtml = p.nfc_uid && tableUi
      ? '<div style="margin-top:4px;">' + tableUi.renderNfcUidChip(p.nfc_uid, esc) + '</div>'
      : '';
    var gs1CopyBtn = urls.gs1CopyUrl && tableUi
      ? tableUi.makeCopyButton(urls.gs1CopyUrl, 'Sao chép GS1 Digital Link', '<i data-lucide="copy" class="lucide-xs"></i>', esc)
      : '';
    var publicActions = p.is_public
      ? '<a href="' + esc(urls.publicUrl) + '" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm" title="Trang công khai"><i data-lucide="external-link" class="lucide-sm"></i></a>' +
        '<a href="' + esc(urls.nfcUrl) + '" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm" title="Mở GS1 Digital Link">GS1</a>' +
        gs1CopyBtn
      : '';
    var healthHtml = typeof opts.healthBadge === 'function' ? opts.healthBadge(p.health_status) : esc(p.health_status || '');

    return '<tr data-plant-id="' + Number(p.id) + '" style="border-bottom:1px solid #f1f5f9;font-size:13px;">' +
      '<td style="padding:12px 16px;">' +
        '<div style="display:flex;align-items:center;gap:10px;">' +
          '<input type="checkbox" class="pb-admin-plant-cb" data-plant-id="' + Number(p.id) + '" data-folder-id="' + esc(folderId) + '" ' + (isChecked ? 'checked' : '') + ' aria-label="Chọn cây ' + esc(p.tree_code || p.id) + '" style="accent-color:#059669;width:15px;height:15px;cursor:pointer;flex-shrink:0;">' +
          '<div style="width:34px;height:34px;background:#ecfdf5;color:#10b981;border-radius:8px;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;"><i data-lucide="trees" class="lucide-sm"></i></div>' +
          '<div>' +
            '<strong class="tabular-nums" style="color:#0f172a;font-size:13.5px;">#' + esc(p.tree_code || p.id) + '</strong>' +
            '<div class="tabular-nums" style="font-size:10.5px;color:#94a3b8;">ID: ' + Number(p.id) + '</div>' +
            nfcHtml +
          '</div>' +
        '</div>' +
      '</td>' +
      '<td><strong style="color:#0f172a;">' + esc(p.plant_type) + '</strong>' + (p.plant_variety ? '<div style="font-size:11.5px;color:#64748b;">Giống: ' + esc(p.plant_variety) + '</div>' : '') + '</td>' +
      '<td>' + healthHtml + '</td>' +
      '<td class="tabular-nums" style="color:#475569;">' + esc(p.plant_age || '—') + '</td>' +
      '<td style="font-size:11.5px;color:#64748b;">' + gpsHtml + '</td>' +
      '<td style="text-align:center;">' +
        '<div style="display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap;justify-content:center;">' +
          '<button type="button" class="btn btn-secondary btn-sm" data-admin-plant-action="edit" data-plant-id="' + Number(p.id) + '" title="Chỉnh sửa"><i data-lucide="edit-3" class="lucide-sm"></i></button>' +
          publicActions +
          '<button type="button" class="btn btn-danger btn-sm" data-admin-plant-action="delete" data-plant-id="' + Number(p.id) + '" data-plant-name="' + esc(p.plant_type || '') + '" title="Xóa"><i data-lucide="trash-2" class="lucide-sm"></i></button>' +
        '</div>' +
      '</td>' +
    '</tr>';
  }

  root.PBAdminPlantsRow = { renderPlantRow: renderPlantRow };
})(typeof window !== 'undefined' ? window : globalThis);
