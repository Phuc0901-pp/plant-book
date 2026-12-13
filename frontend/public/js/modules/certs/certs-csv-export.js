(function (root) {
  function translateDynamic(text) {
    if (root.PlantBookI18n && typeof root.PlantBookI18n.translateDynamicTerm === 'function') {
      const lang = root.PlantBookI18n.getLanguage ? root.PlantBookI18n.getLanguage() : 'vi';
      if (lang && lang !== 'vi') return root.PlantBookI18n.translateDynamicTerm(String(text), lang);
    }
    return String(text);
  }

  function escapeCsvCell(val) {
    if (val === null || val === undefined) return '""';
    const str = String(val).replace(/"/g, '""');
    return `"${str}"`;
  }

  function formatCsvLogDetails(log) {
    const d = log.details || {};
    const rawQty = d.quantity != null ? d.quantity : (d.amount != null ? d.amount : (d.qty != null ? d.qty : (d.dosage != null ? d.dosage : d.volume)));
    const qty = rawQty != null ? rawQty : '';
    if (log.log_type === 'Tưới nước') {
      const wQty = d.water_liters ? `${d.water_liters} Lít` : (qty ? `${qty} ${d.unit || 'm³'}` : 'Định mức chuẩn');
      return `Cách: ${d.method || log.equipment_used || 'Tự động'}, Lượng: ${wQty}`;
    }
    if (log.log_type === 'Bón phân') {
      return `Loại: ${d.type || d.method || '—'}, Tên phân: ${d.supply_name || d.fertilizer_name || d.material_name || '—'}, Lượng: ${qty || '—'} ${d.unit || 'kg'}`;
    }
    if (log.log_type === 'Phun thuốc') {
      return `Loại: ${d.type || d.method || '—'}, Thuốc: ${d.supply_name || d.pesticide_name || d.material_name || '—'}, Liều lượng: ${qty || '—'}${d.active_ingredient ? ', Hoạt chất: ' + d.active_ingredient : ''}${d.phi_days ? ', PHI: ' + d.phi_days + ' ngày' : ''}${d.reason ? ', Lý do: ' + d.reason : ''}`;
    }
    if (log.log_type === 'Nhân công') {
      return `Công việc: ${d.work_content || d.reason || 'Chăm sóc'}, Số công: ${d.worker_count || d.amount || 1} người`;
    }
    if (log.log_type === 'Kiểm toán quả') {
      const fruitCount = d.fruit_count != null ? d.fruit_count : (d.amount != null ? d.amount : 0);
      return `Giai đoạn: ${d.audit_stage || d.fruit_stage || 'Đậu quả'}, Số quả: ${fruitCount} quả${d.audit_time ? ' (' + d.audit_time + ')' : ''}${d.comparison_text ? ', ' + d.comparison_text : ''}${d.reason ? ', Ghi nhận: ' + d.reason : ''}`;
    }
    if (log.log_type === 'Thu hoạch') {
      return `Sản lượng: ${d.amount || d.yield_kg || '—'} ${d.unit || 'kg'}${d.fruit_count ? ', Số trái: ' + d.fruit_count : ''}${d.harvest_comparison_text ? ', ' + d.harvest_comparison_text : ''}`;
    }
    if (log.log_type === 'Cắt lá' || log.log_type === 'Cắt tỉa') {
      return `Số cành/lá tỉa: ${qty || '—'}, Lý do: ${d.reason || '—'}`;
    }
    if (log.log_type === 'Tỉa hoa') {
      return `Số bông/trái tỉa: ${qty || '—'}, Lý do: ${d.reason || '—'}`;
    }
    if (log.log_type === 'Bệnh cây') {
      return `Bệnh: ${d.disease_name || 'Chưa rõ'}, Mức độ: ${d.severity || '—'}, Mô tả: ${d.description || '—'}`;
    }
    return d.method || qty || '';
  }

  function exportPublicLogsCsv() {
    const helpers = root.PBCertsHelpers;
    const modal = root.PBCertsExportModal;
    const plant = helpers.getPlantData();
    if (!plant) {
      helpers.notify('Dữ liệu cây trồng chưa được nạp xong.', 'warning');
      return;
    }

    const fromDate = (document.getElementById('export-from-date') || {}).value || '';
    const toDate = (document.getElementById('export-to-date') || {}).value || '';
    const standard = (document.getElementById('export-standard-select') || {}).value || 'vietgap_globalgap_iso';
    const checkedCats = modal.getCheckedExportCategories();

    if (checkedCats.length === 0) {
      helpers.notify('Vui lòng chọn ít nhất một hạng mục nhật ký để xuất.', 'warning');
      return;
    }

    let logs = (plant.logs || []).slice();
    if (typeof enrichPublicPlantLogsWithAuditChain === 'function') {
      logs = enrichPublicPlantLogsWithAuditChain(logs);
    } else if (typeof root.enrichPublicPlantLogsWithAuditChain === 'function') {
      logs = root.enrichPublicPlantLogsWithAuditChain(logs);
    }

    const filteredLogs = logs.filter(log => {
      const logDateStr = helpers.toPublicLocalYmd(log.log_date || log.created_at);
      const isWithinDate = (!fromDate || !logDateStr || logDateStr >= fromDate) && (!toDate || !logDateStr || logDateStr <= toDate);
      return isWithinDate && helpers.matchesExportCategory(checkedCats, log);
    });
    filteredLogs.sort((a, b) => new Date(a.log_date || a.created_at) - new Date(b.log_date || b.created_at));

    if (filteredLogs.length === 0) {
      helpers.notify('Không có nhật ký canh tác nào khớp với khoảng thời gian và hạng mục đã chọn.', 'warning');
      return;
    }

    const headers = [
      'STT', 'Tiêu Chuẩn Hồ Sơ', 'Mã Cây', 'Loại Cây', 'Giống Cây',
      'Mã Vùng Trồng (PUC)', 'Trang Trại', 'Ngày Thực Hiện', 'Hạng Mục Canh Tác',
      'Chi Tiết Hoạt Động / Vật Tư / Kiểm Toán', 'Thiết Bị & Mã Lô',
      'Người Thực Hiện', 'Ghi Chú', 'Hình Ảnh / Video'
    ].map(translateDynamic);

    const rows = [headers.map(escapeCsvCell).join(',')];
    filteredLogs.forEach((log, index) => {
      const d = log.details || {};
      const mediaUrls = (log.media_urls && Array.isArray(log.media_urls))
        ? log.media_urls.map(m => m.url || m).join('; ')
        : '';
      const equipBatch = [log.equipment_used, log.batch_code].filter(Boolean).join(' · ');
      const row = [
        index + 1,
        standard,
        plant.tree_code || plant.id || '',
        translateDynamic(plant.plant_type || ''),
        plant.plant_variety || '',
        plant.puc_code || '',
        plant.farm_name || '',
        new Date(log.log_date || log.created_at).toLocaleDateString('vi-VN'),
        translateDynamic(log.log_type || ''),
        translateDynamic(formatCsvLogDetails(log)),
        equipBatch,
        log.operator_name || log.creator_name || d.operator_name || 'Kỹ thuật viên trang trại',
        log.note || '',
        mediaUrls
      ];
      rows.push(row.map(escapeCsvCell).join(','));
    });

    const csvContent = '\uFEFF' + rows.join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const cleanPlantType = (plant.plant_type || 'Cay').replace(/[^a-zA-Z0-9_\u00C0-\u024F\u1E00-\u1EFF]/g, '_');
    const cleanTreeCode = (plant.tree_code || plant.id || 'Tree').toString().replace(/[^a-zA-Z0-9_]/g, '_');
    const dateSuffix = new Date().toISOString().slice(0, 10);
    link.setAttribute('href', url);
    link.setAttribute('download', `BaoCaoVietGAP_GlobalGAP_${cleanPlantType}_${cleanTreeCode}_${dateSuffix}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    modal.closeExportModal();
    helpers.notify(`Đã xuất ${filteredLogs.length} nhật ký ra CSV.`, 'success', true);
  }

  root.PBCertsCsvExport = {
    exportPublicLogsCsv: exportPublicLogsCsv
  };
})(typeof window !== 'undefined' ? window : globalThis);
