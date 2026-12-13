(function (root) {
  function renderPlantMetadata(plantData, activeConfig, h) {
    var now = new Date();
    var timeEl = document.getElementById('report-time');
    if (timeEl) timeEl.textContent = 'Trích xuất lúc: ' + h.formatDate(now) + ' ' + h.formatTime(now);
    var stdSubEl = document.getElementById('report-standard-subtitle');
    if (stdSubEl) stdSubEl.textContent = h.getReportStandardLabel(activeConfig.standard);

    document.getElementById('plant-id').textContent = '#' + (plantData.tree_code || plantData.id);
    document.getElementById('plant-type').textContent = plantData.plant_type || '—';
    document.getElementById('plant-variety').textContent = plantData.plant_variety || '—';
    document.getElementById('plant-age').textContent = h.computeReportTreeAge(plantData);
    document.getElementById('plant-location').textContent = plantData.location || plantData.plot_code || '—';
    document.getElementById('plant-farm').textContent = plantData.farm_name || '—';

    var pucEl = document.getElementById('plant-puc-code');
    if (pucEl) pucEl.textContent = plantData.puc_code || 'Chưa cấp mã PUC';
    var certEl = document.getElementById('plant-vietgap-cert');
    if (certEl) certEl.textContent = plantData.vietgap_cert_number ? plantData.vietgap_cert_number + (plantData.vietgap_cert_org ? ' (' + plantData.vietgap_cert_org + ')' : '') : 'TCVN 11892-1:2017 / GlobalG.A.P.';
    var nfcEl = document.getElementById('plant-nfc-uid');
    if (nfcEl) nfcEl.textContent = plantData.nfc_uid || 'Chưa gắn thẻ NFC';

    var hasCoords = plantData.latitude && plantData.longitude;
    document.getElementById('plant-gps').textContent = hasCoords
      ? Number(plantData.latitude).toFixed(6) + ', ' + Number(plantData.longitude).toFixed(6)
      : '—';
  }

  function renderStatsAndAuditChain(filteredLogs, h) {
    var statsStrip = document.getElementById('report-stats-strip');
    if (statsStrip) {
      var aliases = h.LEGACY_LABOR_ALIASES || [];
      var countByCat = new Map();
      filteredLogs.forEach(function (l) {
        var catKey = aliases.includes(l.log_type) ? 'Nhân công' : (l.log_type || 'Khác');
        countByCat.set(catKey, (countByCat.get(catKey) || 0) + 1);
      });
      var totalCard = '<div class="report-stat-card"><div class="report-stat-val">' + filteredLogs.length + '</div><div class="report-stat-lbl">Tổng bản ghi xuất</div></div>';
      var catCards = Array.from(countByCat.entries()).map(function (entry) {
        var lbl = entry[0] === 'Nhân công' ? 'Thuê nhân công' : entry[0];
        return '<div class="report-stat-card"><div class="report-stat-val">' + entry[1] + '</div><div class="report-stat-lbl">' + h.esc(lbl) + '</div></div>';
      }).join('');
      statsStrip.innerHTML = totalCard + catCards;
    }

    var auditChainBox = document.getElementById('report-fruit-audit-chain');
    if (auditChainBox) {
      var auditItems = filteredLogs.filter(function (l) { return l.log_type === 'Kiểm toán quả' || l.log_type === 'Thu hoạch'; });
      var chainLines = auditItems.map(function (l) {
        var txt = (l.details && (l.details.comparison_text || l.details.harvest_comparison_text)) || '';
        if (!txt) return '';
        return '<div class="report-audit-step"><strong>' + h.esc(h.formatDate(l.log_date)) + ' (' + h.esc(l.log_type) + '):</strong> ' + h.esc(txt) + '</div>';
      }).filter(Boolean);
      if (chainLines.length > 0) {
        auditChainBox.style.display = 'block';
        auditChainBox.innerHTML = '<div class="report-audit-chain-title">Chuỗi Theo Dõi Kiểm Toán Quả &amp; Đối Soát Thu Hoạch (' + chainLines.length + ' mốc)</div>' + chainLines.join('');
      } else {
        auditChainBox.style.display = 'none';
        auditChainBox.innerHTML = '';
      }
    }
  }

  function renderReportView(plantData, activeConfig, resolvePhiBadgeHtml) {
    if (!plantData) return;
    var h = root.PBReportHelpers || {};
    var ac = root.PBReportAuditChain || {};
    var tbl = root.PBReportTable || {};
    var cfg = activeConfig || {};

    renderPlantMetadata(plantData, cfg, h);

    var logs = ac.enrichReportLogsWithFruitAuditChain(plantData.logs || []);
    var phi = ac.computeReportPhiStatus(logs, plantData.farm_supplies);
    var phiEl = document.getElementById('plant-phi-status');
    if (phiEl) {
      phiEl.textContent = phi.text;
      phiEl.classList.toggle('is-quarantine', !phi.isSafe);
    }

    var filteredLogs = h.filterReportLogsByConfig(logs, cfg);
    renderStatsAndAuditChain(filteredLogs, h);

    var activeCatLabels = cfg.explicitCats && cfg.checkedCats && cfg.checkedCats.length > 0
      ? cfg.checkedCats.map(function (c) { return c === 'Nhân công' ? 'Thuê nhân công' : c; }).join(', ')
      : 'Tất cả hạng mục canh tác';

    document.getElementById('report-summary').innerHTML =
      'Thời gian báo cáo: từ <strong>' + (cfg.fromDate ? h.formatDate(cfg.fromDate) : 'ngày đầu số hóa') +
      '</strong> đến <strong>' + (cfg.toDate ? h.formatDate(cfg.toDate) : 'hiện tại') +
      '</strong> · Hạng mục: <strong>' + h.esc(activeCatLabels) +
      '</strong> · Đã lọc <strong>' + filteredLogs.length + '</strong> nhật ký hoạt động.';

    var sigOp = document.getElementById('report-sig-operator');
    if (sigOp && filteredLogs.length > 0) sigOp.textContent = h.getReportOperatorName(filteredLogs[filteredLogs.length - 1]);
    var sigOwner = document.getElementById('report-sig-owner');
    if (sigOwner) sigOwner.textContent = plantData.owner_name || plantData.farm_name || 'Chủ trang trại';

    var hashSeal = document.getElementById('report-hash-seal');
    if (hashSeal) {
      var latestLog = filteredLogs[filteredLogs.length - 1];
      var shortHash = latestLog && latestLog.record_hash ? String(latestLog.record_hash).slice(0, 16) : (plantData.nfc_uid || ('PLANT-' + plantData.id));
      hashSeal.textContent = 'ISO-22005 SEAL: ' + shortHash;
    }

    if (tbl.renderReportLogsTable) {
      tbl.renderReportLogsTable(document.getElementById('table-container'), filteredLogs, plantData, resolvePhiBadgeHtml);
    }

    if (window.lucide && typeof window.lucide.createIcons === 'function') window.lucide.createIcons();
    if (window.PlantBookI18n && typeof window.PlantBookI18n.applyDomTranslations === 'function') {
      window.PlantBookI18n.applyDomTranslations();
    }
  }

  async function fetchReportPlantData(slug) {
    var res = await fetch('/api/plants/public/' + encodeURIComponent(slug));
    if (!res.ok) {
      var pathParts = window.location.pathname.split('/').filter(function (p) { return p.length > 0; });
      var farmId = (!isNaN(parseInt(pathParts[0], 10))) ? pathParts[0] : null;
      if (farmId && slug) {
        res = await fetch('/api/plants/public-by-farm-uid/' + farmId + '/' + encodeURIComponent(slug));
      }
    }
    if (!res.ok) {
      var errData = await res.json().catch(function () { return {}; });
      throw new Error(errData.error || 'Không tìm thấy thông tin hồ sơ cây trồng.');
    }
    return res.json();
  }

  root.PBReportView = {
    renderReportView: renderReportView,
    fetchReportPlantData: fetchReportPlantData
  };
})(typeof window !== 'undefined' ? window : globalThis);
