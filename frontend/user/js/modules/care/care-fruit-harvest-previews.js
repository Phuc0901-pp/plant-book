(function (root) {
  function selectFruitAuditStage(stage, btnEl) {
    var hiddenEl = document.getElementById('c-detail-audit-stage');
    if (hiddenEl) hiddenEl.value = stage;
    if (btnEl && btnEl.parentElement) {
      btnEl.parentElement.querySelectorAll('.fruit-stage-pill').forEach(function (b) {
        b.style.borderColor = '#cbd5e1';
        b.style.background = '#ffffff';
        b.style.color = '#334155';
        b.style.fontWeight = '600';
        b.style.boxShadow = 'none';
      });
      btnEl.style.borderColor = '#0d9488';
      btnEl.style.background = '#ccfbf1';
      btnEl.style.color = '#0f766e';
      btnEl.style.fontWeight = '800';
      btnEl.style.boxShadow = '0 2px 6px rgba(13,148,136,0.18)';
    }
    if (typeof root.calculateFruitAuditPreview === 'function') root.calculateFruitAuditPreview();
  }

  function selectFruitAuditReason(val, btnEl) {
    var el = document.getElementById('c-detail-audit-reason');
    if (el) { el.value = val; el.focus(); }
    if (btnEl && btnEl.parentElement) {
      btnEl.parentElement.querySelectorAll('button').forEach(function (b) {
        b.style.borderColor = '#cbd5e1';
        b.style.background = '#f8fafc';
        b.style.color = '#334155';
      });
      btnEl.style.borderColor = '#0d9488';
      btnEl.style.background = '#f0fdfa';
      btnEl.style.color = '#0f766e';
    }
  }

  function calculateFruitAuditPreview(logs, escFn) {
    var boxEl = document.getElementById('fruit-audit-comparison-box');
    if (!boxEl) return;
    var helpers = root.PBCareHelpers;
    var esc = typeof escFn === 'function' ? escFn : (helpers ? helpers.escFallback : function (v) { return String(v || ''); });

    var currStage = (document.getElementById('c-detail-audit-stage') || {}).value || 'Đậu quả';
    var rawCount = parseInt((document.getElementById('c-detail-audit-fruit-count') || {}).value, 10);
    var hasCount = !isNaN(rawCount) && rawCount >= 0;
    var logDateStr = (document.getElementById('c-log-date') || {}).value || new Date().toISOString().slice(0, 10);

    var meta = helpers ? helpers.getSelectedPlantMeta() : { treeCount: 1, firstPlantId: null };
    var prevLog = helpers ? helpers.findLatestFruitAuditForPlant(logs, meta.firstPlantId, logDateStr, root._activeEditLogId) : null;
    var prevDetails = (prevLog && prevLog.details) || {};
    var prevCount = parseInt(prevDetails.fruit_count != null ? prevDetails.fruit_count : prevDetails.amount, 10);
    var prevStage = prevDetails.audit_stage || 'Kiểm toán trước';
    var prevDateFmt = prevLog && prevLog.log_date ? new Date(prevLog.log_date).toLocaleDateString('vi-VN') : '';
    var currDateFmt = logDateStr ? new Date(logDateStr).toLocaleDateString('vi-VN') : '';

    var prevSummaryEl = document.getElementById('audit-calc-prev-summary');
    var deltaBadgeEl = document.getElementById('audit-calc-delta-badge');
    var noteEl = document.getElementById('audit-calc-multi-note');

    if (prevLog && !isNaN(prevCount)) {
      if (prevSummaryEl) {
        prevSummaryEl.innerHTML = 'Mốc trước: <strong>' + esc(prevStage) + '</strong> (' + esc(prevDateFmt) + ') = <strong style="color:#0f172a;">' + prevCount + ' quả</strong>';
      }
      if (hasCount && deltaBadgeEl) {
        var diff = helpers.computeFruitDeltaSummary(prevCount, rawCount);
        deltaBadgeEl.style.background = diff.bg;
        deltaBadgeEl.style.color = diff.color;
        deltaBadgeEl.textContent = currStage + ' (' + currDateFmt + '): ' + rawCount + ' quả · ' + diff.label;
      } else if (deltaBadgeEl) {
        deltaBadgeEl.style.background = '#f1f5f9';
        deltaBadgeEl.style.color = '#475569';
        deltaBadgeEl.textContent = 'Nhập số quả hiện tại để tính chênh lệch';
      }
    } else {
      if (prevSummaryEl) {
        prevSummaryEl.innerHTML = 'Mốc khởi tạo đầu tiên: <strong>' + esc(currStage) + '</strong> (' + esc(currDateFmt) + ')';
      }
      if (deltaBadgeEl) {
        deltaBadgeEl.style.background = '#ccfbf1';
        deltaBadgeEl.style.color = '#0f766e';
        deltaBadgeEl.textContent = hasCount ? currStage + ': ' + rawCount + ' quả (Mốc chuẩn ban đầu)' : 'Chưa có lịch sử kiểm toán trước';
      }
    }

    if (noteEl) {
      noteEl.textContent = meta.treeCount > 1
        ? 'Đang áp dụng cho ' + meta.treeCount + ' cây — hệ thống sẽ tự đối chiếu riêng với mốc trước của từng cây.'
        : 'Hệ thống tự động lưu vết so sánh với lần kiểm toán trước của cây.';
    }
  }

  function calculateHarvestEconomicsPreview(logs, escFn) {
    var fruitCount = parseFloat((document.getElementById('c-detail-harvest-fruit-count') || {}).value) || 0;
    var singleTreeRev = parseFloat((document.getElementById('c-detail-harvest-tree-revenue') || {}).value) || 0;
    var harvestKg = parseFloat((document.getElementById('c-detail-harvest-amount') || {}).value) || 0;
    var harvestUnit = (document.getElementById('c-detail-harvest-unit') || {}).value || 'kg';

    var helpers = root.PBCareHelpers;
    var esc = typeof escFn === 'function' ? escFn : (helpers ? helpers.escFallback : function (v) { return String(v || ''); });
    var fmtVND = helpers ? helpers.fmtVND : function (v) { return Math.round(v) + ' VNĐ'; };
    var meta = helpers ? helpers.getSelectedPlantMeta() : { treeCount: 1, firstPlantId: null };

    var avgFruitEl = document.getElementById('harvest-calc-avg-fruit');
    var weightFruitEl = document.getElementById('harvest-calc-weight-fruit');
    var totalRevEl = document.getElementById('harvest-calc-total-rev');
    var treeNoteEl = document.getElementById('harvest-calc-tree-note');
    var multiHintEl = document.getElementById('harvest-multi-tree-hint');
    var auditCompareEl = document.getElementById('harvest-audit-compare-line');

    var totalRev = singleTreeRev * meta.treeCount;
    var avgPerFruit = fruitCount > 0 ? Math.round(singleTreeRev / fruitCount) : 0;

    if (avgFruitEl) avgFruitEl.textContent = fruitCount > 0 ? fmtVND(avgPerFruit) + ' / quả' : '0 VNĐ / quả';

    if (weightFruitEl) {
      if (fruitCount > 0 && harvestKg > 0) {
        if (harvestUnit === 'kg') {
          var gramsPerFruit = Math.round((harvestKg * 1000) / fruitCount);
          weightFruitEl.textContent = '~ ' + (gramsPerFruit >= 1000 ? (gramsPerFruit / 1000).toFixed(2) + ' kg' : gramsPerFruit + ' g') + ' / quả';
        } else {
          weightFruitEl.textContent = '~ ' + (harvestKg / fruitCount).toFixed(2) + ' ' + harvestUnit + ' / quả';
        }
        weightFruitEl.style.display = 'block';
      } else {
        weightFruitEl.style.display = 'none';
      }
    }

    if (totalRevEl) totalRevEl.textContent = fmtVND(totalRev);
    if (treeNoteEl) treeNoteEl.textContent = meta.treeCount > 1 ? meta.treeCount + ' cây (x ' + fmtVND(singleTreeRev) + ')' : '1 cây thu hoạch';

    if (auditCompareEl) {
      var logDateStr = (document.getElementById('c-log-date') || {}).value || new Date().toISOString().slice(0, 10);
      var prevAudit = helpers ? helpers.findLatestFruitAuditForPlant(logs, meta.firstPlantId, logDateStr, null) : null;
      if (prevAudit && prevAudit.details && fruitCount > 0) {
        var prevCount = parseInt(prevAudit.details.fruit_count != null ? prevAudit.details.fruit_count : prevAudit.details.amount, 10);
        if (!isNaN(prevCount)) {
          var diff = helpers.computeFruitDeltaSummary(prevCount, fruitCount);
          var prevStage = prevAudit.details.audit_stage || 'Kiểm toán quả';
          var prevDate = prevAudit.log_date ? new Date(prevAudit.log_date).toLocaleDateString('vi-VN') : '';
          auditCompareEl.style.display = 'block';
          auditCompareEl.innerHTML = '<i data-lucide="git-compare" class="lucide-xs" style="color:' + diff.color + ';"></i> Đối chiếu <strong>Kiểm toán gần nhất (' + esc(prevStage) + (prevDate ? ' - ' + esc(prevDate) : '') + ': ' + prevCount + ' quả)</strong>: Thu <strong>' + fruitCount + ' quả</strong> → <span style="color:' + diff.color + '; font-weight:800;">' + esc(diff.label) + '</span>';
        } else {
          auditCompareEl.style.display = 'none';
        }
      } else {
        auditCompareEl.style.display = 'none';
      }
    }

    if (multiHintEl) {
      if (meta.treeCount > 1) {
        multiHintEl.style.display = 'block';
        multiHintEl.innerHTML = '<i data-lucide="info" class="lucide-xs"></i> Đang chọn <strong>' + meta.treeCount + ' cây</strong>: Tổng doanh thu toàn đợt là <strong>' + fmtVND(totalRev) + '</strong>.';
        if (root.lucide && typeof root.lucide.createIcons === 'function') root.lucide.createIcons();
      } else {
        multiHintEl.style.display = 'none';
      }
    }
  }

  root.PBCareFruitHarvest = {
    selectFruitAuditStage: selectFruitAuditStage,
    selectFruitAuditReason: selectFruitAuditReason,
    calculateFruitAuditPreview: calculateFruitAuditPreview,
    calculateHarvestEconomicsPreview: calculateHarvestEconomicsPreview
  };
})(typeof window !== 'undefined' ? window : globalThis);
