(function (root) {
  function csvCell(val) {
    if (val === null || val === undefined) return '""';
    var s = String(val);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }

  function triggerCsvDownload(filename, rows) {
    var blob = new Blob(['\uFEFF' + rows.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  function exportNfcInventoryCsv(tags, farmName) {
    if (!tags || !tags.length) return false;
    var cleanFarm = String(farmName || 'TrangTrai').replace(/[^a-zA-Z0-9\u00C0-\u1EF9]/g, '_').replace(/_+/g, '_');
    var headers = ['STT', 'Mã Thẻ NFC (UID)', 'Trạng Thái', 'Mã Cây Gắn', 'Loại Cây / Giống', 'Vị Trí', 'Vĩ Độ (Lat)', 'Kinh Độ (Lng)', 'Link Public URL', 'Thời Gian Nhập Kho'];
    var csvRows = [headers.map(csvCell).join(',')];
    tags.forEach(function (t, idx) {
      var isAssigned = t.status === 'assigned' || t.plant_id != null;
      var hasGps = t.latitude != null && t.longitude != null && !isNaN(Number(t.latitude)) && !isNaN(Number(t.longitude)) && (Number(t.latitude) !== 0 || Number(t.longitude) !== 0);
      var pubUrl = t.public_url || '';
      if (pubUrl && pubUrl.indexOf('http') !== 0 && root.location) pubUrl = root.location.origin + pubUrl;
      csvRows.push([
        idx + 1, t.nfc_uid || '', isAssigned ? 'Đã gán cây' : 'Còn trống (Sẵn sàng)',
        t.tree_code != null ? String(t.tree_code) : (t.plant_id ? String(t.plant_id) : ''),
        t.plant_variety ? ((t.plant_type || '') + ' (' + t.plant_variety + ')') : (t.plant_type || ''),
        t.location || (t.plant_data && (t.plant_data.tag_position || t.plant_data.location)) || '',
        hasGps ? Number(t.latitude).toFixed(6) : '', hasGps ? Number(t.longitude).toFixed(6) : '',
        pubUrl, t.scanned_at ? new Date(t.scanned_at).toLocaleString('vi-VN') : ''
      ].map(csvCell).join(','));
    });
    var now = new Date(), pad = function (n) { return String(n).padStart(2, '0'); };
    var dateStr = now.getFullYear() + pad(now.getMonth() + 1) + pad(now.getDate()) + '_' + pad(now.getHours()) + pad(now.getMinutes());
    triggerCsvDownload('Kho_The_NFC_' + cleanFarm + '_' + dateStr + '.csv', csvRows);
    return true;
  }

  function downloadNfcSampleCsv() {
    var headers = ['STT', 'Mã Thẻ NFC (UID)', 'Trạng Thái', 'Mã Cây Gắn', 'Loại Cây / Giống', 'Vị Trí', 'Vĩ Độ (Lat)', 'Kinh Độ (Lng)', 'Link Public URL', 'Thời Gian Nhập Kho'];
    var rows = [
      ['1', '04:20:CF:5A:25:20:91', 'Đã gán cây', '1', 'Sầu riêng (Ri6)', 'Hàng 1 Cây 1', '10.762622', '106.660172', '', ''],
      ['2', '04:21:D1:5A:25:20:92', 'Đã gán cây', '2', 'Sầu riêng (Ri6)', 'Hàng 1 Cây 2', '10.762635', '106.660190', '', ''],
      ['3', '04:22:E3:5A:25:20:93', 'Còn trống (Sẵn sàng)', '', '', '', '', '', '', ''],
      ['4', '04:23:F4:5A:25:20:94', 'Còn trống (Sẵn sàng)', '', '', '', '', '', '', ''],
      ['5', '04:24:A5:5A:25:20:95', 'Còn trống (Sẵn sàng)', '', '', '', '', '', '', '']
    ];
    triggerCsvDownload('Mau_Import_Kho_The_NFC_Chuan.csv', [headers.map(csvCell).join(',')].concat(rows.map(function (r) { return r.map(csvCell).join(','); })));
  }

  function parseNfcCsvContent(text) {
    if (!text || typeof text !== 'string') return { totalRows: 0, items: [], validTags: [], duplicates: [], treeCount: 0 };
    var cleanText = text.replace(/^\uFEFF/, '').trim();
    if (!cleanText) return { totalRows: 0, items: [], validTags: [], duplicates: [], treeCount: 0 };
    var lines = cleanText.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
    if (!lines.length) return { totalRows: 0, items: [], validTags: [], duplicates: [], treeCount: 0 };

    var firstLine = lines[0], delimiter = ',';
    if ((firstLine.match(/;/g) || []).length > (firstLine.match(/,/g) || []).length) delimiter = ';';
    else if ((firstLine.match(/\t/g) || []).length > (firstLine.match(/,/g) || []).length) delimiter = '\t';

    var parseRow = function (line) {
      var cells = [], cur = '', inQuote = false;
      for (var i = 0; i < line.length; i++) {
        var c = line[i];
        if (c === '"') { if (inQuote && line[i + 1] === '"') { cur += '"'; i++; } else inQuote = !inQuote; }
        else if (c === delimiter && !inQuote) { cells.push(cur.trim()); cur = ''; }
        else cur += c;
      }
      cells.push(cur.trim());
      return cells;
    };

    var headerCells = parseRow(firstLine).map(function (c) { return c.toLowerCase().trim(); });
    var uidIdx = -1, treeIdx = -1, latIdx = -1, lngIdx = -1, locIdx = -1, hasHeader = false;
    headerCells.forEach(function (h, idx) {
      if (h.indexOf('mã thẻ') !== -1 || h.indexOf('uid') !== -1 || h.indexOf('nfc') !== -1 || h === 'tag' || h === 'mã uid') { if (uidIdx === -1) uidIdx = idx; hasHeader = true; }
      else if ((h.indexOf('mã cây') !== -1 || h.indexOf('số cây') !== -1 || h.indexOf('tree_code') !== -1 || h.indexOf('plant_id') !== -1 || h === 'cây' || h === 'tree') && h.indexOf('loại cây') === -1 && h.indexOf('giống') === -1) { if (treeIdx === -1) treeIdx = idx; hasHeader = true; }
      else if (h.indexOf('vĩ độ') !== -1 || h.indexOf('latitude') !== -1 || h === 'lat') { if (latIdx === -1) latIdx = idx; hasHeader = true; }
      else if (h.indexOf('kinh độ') !== -1 || h.indexOf('longitude') !== -1 || h === 'lng' || h === 'lon') { if (lngIdx === -1) lngIdx = idx; hasHeader = true; }
      else if (h.indexOf('vị trí') !== -1 || h.indexOf('location') !== -1 || h.indexOf('khu') !== -1) { if (locIdx === -1) locIdx = idx; hasHeader = true; }
    });
    if (uidIdx === -1) uidIdx = (headerCells.length > 1 && /^\d+$/.test(headerCells[0])) ? 1 : 0;

    var items = [], seen = new Set(), duplicates = [], treeCount = 0;
    for (var r = hasHeader ? 1 : 0; r < lines.length; r++) {
      var row = parseRow(lines[r]);
      if (!row.length || row.every(function (c) { return !c; })) continue;
      var rawUid = String(row[uidIdx] || row[0] || '').replace(/["']/g, '').trim().toUpperCase();
      var okHex = /^[0-9A-F]{2}([:\-\s][0-9A-F]{2}){3,9}$/i.test(rawUid) || /^[0-9A-F]{8,20}$/i.test(rawUid) || (rawUid.length >= 8 && /^[0-9A-F:\-\s]+$/i.test(rawUid));
      if (!rawUid || !okHex) {
        var m = rawUid.match(/[0-9A-Fa-f]{2}(:[0-9A-Fa-f]{2}){3,7}/);
        if (m) rawUid = m[0].toUpperCase();
        else continue;
      }
      var uid = /^[0-9A-F]{14}$/i.test(rawUid) ? rawUid.match(/.{2}/g).join(':').toUpperCase() : rawUid.replace(/[-\s]+/g, ':').toUpperCase();
      if (seen.has(uid)) { duplicates.push(uid); continue; }
      seen.add(uid);
      var rawTree = treeIdx !== -1 && row[treeIdx] ? row[treeIdx].replace(/["']/g, '').trim() : '';
      if (rawTree) treeCount++;
      items.push({ uid: uid, tree_code: rawTree, latitude: latIdx !== -1 && row[latIdx] ? row[latIdx].replace(/["']/g, '').trim() : null, longitude: lngIdx !== -1 && row[lngIdx] ? row[lngIdx].replace(/["']/g, '').trim() : null, location: locIdx !== -1 && row[locIdx] ? row[locIdx].replace(/["']/g, '').trim() : '', row_num: r + 1 });
    }
    return { totalRows: lines.length - (hasHeader ? 1 : 0), items: items, validTags: items, duplicates: duplicates, treeCount: treeCount };
  }

  function renderNfcImportPreviewDom(parsed, escFn) {
    var previewSec = document.getElementById('nfc-import-preview-section');
    var tbody = document.getElementById('nfc-import-preview-tbody');
    var submitBtn = document.getElementById('btn-submit-nfc-import');
    if (!previewSec || !tbody) return;
    if (root.PBAdminPlantsTable) root.PBAdminPlantsTable.ensureTableChrome(tbody);
    var setText = function (id, v) { var el = document.getElementById(id); if (el) el.textContent = v; };
    setText('nfc-preview-total-rows', parsed.totalRows);
    setText('nfc-preview-valid-tags', parsed.items.length);
    setText('nfc-preview-tree-count', parsed.treeCount);
    setText('nfc-preview-duplicate-tags', parsed.duplicates.length);
    setText('nfc-preview-table-note', 'Hiển thị ' + Math.min(10, parsed.items.length) + ' / ' + parsed.items.length + ' thẻ hợp lệ');
    if (!parsed.items.length) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:20px;color:#dc2626;font-weight:700;"><i data-lucide="alert-triangle" class="lucide-sm"></i> Không phát hiện mã UID thẻ NFC hợp lệ nào trong file!</td></tr>';
      if (submitBtn) { submitBtn.disabled = true; submitBtn.style.background = '#cbd5e1'; submitBtn.style.color = '#64748b'; submitBtn.style.cursor = 'not-allowed'; }
    } else {
      tbody.innerHTML = parsed.items.slice(0, 10).map(function (it, idx) {
        var gpsText = it.latitude && it.longitude ? escFn(it.latitude + ', ' + it.longitude) : '<span style="color:#94a3b8;">—</span>';
        var treeText = it.tree_code ? ('<span style="background:#ecfdf5;color:#065f46;font-weight:800;padding:2px 8px;border-radius:4px;border:1px solid #a7f3d0;display:inline-flex;align-items:center;gap:4px;"><i data-lucide="trees" class="lucide-sm"></i> Cây #' + escFn(it.tree_code) + '</span>') : '<span style="color:#94a3b8;">— Còn trống —</span>';
        return '<tr style="border-bottom:1px solid #f1f5f9;"><td class="tabular-nums" style="padding:8px 12px;text-align:center;font-weight:700;color:#64748b;">' + (idx + 1) + '</td><td style="padding:8px 12px;"><code style="background:#ecfdf5;color:#065f46;border:1px solid #a7f3d0;padding:2px 8px;border-radius:4px;font-weight:800;font-family:monospace;">' + escFn(it.uid) + '</code></td><td style="padding:8px 12px;">' + treeText + '</td><td class="tabular-nums" style="padding:8px 12px;font-size:11.5px;color:#475569;">' + gpsText + '</td><td style="padding:8px 12px;font-size:11.5px;color:#475569;">' + (it.location ? escFn(it.location) : '<span style="color:#94a3b8;">—</span>') + '</td><td style="padding:8px 12px;text-align:center;"><span style="background:#dcfce7;color:#15803d;border:1px solid #86efac;font-size:11px;font-weight:800;padding:2px 8px;border-radius:10px;display:inline-flex;align-items:center;gap:4px;"><i data-lucide="check" class="lucide-sm"></i> Sẵn sàng</span></td></tr>';
      }).join('');
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.style.background = 'linear-gradient(135deg,#10b981,#047857)';
        submitBtn.style.color = '#ffffff';
        submitBtn.style.cursor = 'pointer';
        submitBtn.innerHTML = '<i data-lucide="upload-cloud" class="lucide-sm"></i> Bắt Đầu Import Vào Kho (' + parsed.items.length + ' Thẻ)';
      }
    }
    previewSec.style.display = 'flex';
    if (root.lucide) root.lucide.createIcons();
  }

  root.PBAdminPlantsNfcCsv = {
    exportNfcInventoryCsv: exportNfcInventoryCsv,
    downloadNfcSampleCsv: downloadNfcSampleCsv,
    parseNfcCsvContent: parseNfcCsvContent,
    renderNfcImportPreviewDom: renderNfcImportPreviewDom
  };
})(typeof window !== 'undefined' ? window : globalThis);
