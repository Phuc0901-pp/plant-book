(function (root) {
  function defaultEsc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  var BADGE_META = {
    'Tưới nước': { badgeClass: 'badge-blue', icon: 'droplets', tblBadgeClass: 'badge-blue', tblIcon: 'droplets' },
    'Bón phân': { badgeClass: 'badge-brown', icon: 'sprout', tblBadgeClass: 'badge-brown', tblIcon: 'sprout' },
    'Phun thuốc': { badgeClass: 'badge-orange', icon: 'flask-conical', tblBadgeClass: 'badge-purple', tblIcon: 'flask-conical' },
    'Nhân công': { badgeClass: 'badge-blue', icon: 'users', tblBadgeClass: 'badge-blue', tblIcon: 'users' },
    'Kiểm toán quả': { badgeClass: 'badge-green', icon: 'apple', tblBadgeClass: 'badge-green', tblIcon: 'apple' },
    'Cắt tỉa': { badgeClass: 'badge-gray', icon: 'scissors', tblBadgeClass: 'badge-gray', tblIcon: 'scissors' },
    'Cắt lá': { badgeClass: 'badge-green', icon: 'scissors', tblBadgeClass: 'badge-green', tblIcon: 'scissors' },
    'Tỉa hoa': { badgeClass: 'badge-amber', icon: 'scissors', tblBadgeClass: 'badge-amber', tblIcon: 'scissors' },
    'Làm cỏ': { badgeClass: 'badge-gray', icon: 'scissors', tblBadgeClass: 'badge-gray', tblIcon: 'scissors' },
    'Thu hoạch': { badgeClass: 'badge-yellow', icon: 'package-check', tblBadgeClass: 'badge-amber', tblIcon: 'wheat' },
    'Bệnh cây': { badgeClass: 'badge-red', icon: 'shield-alert', tblBadgeClass: 'badge-red', tblIcon: 'bug' }
  };

  function getBadgeMeta(logType) {
    return BADGE_META[logType] || { badgeClass: 'badge-green', icon: 'clipboard', tblBadgeClass: 'badge-gray', tblIcon: 'leaf' };
  }

  function extractMediaHtml(l, buildMediaFn, size) {
    if (typeof buildMediaFn !== 'function') return '';
    var mediaList = [];
    if (l.media_urls) {
      if (Array.isArray(l.media_urls)) mediaList = l.media_urls;
      else if (typeof l.media_urls === 'string') {
        try { mediaList = JSON.parse(l.media_urls); } catch (_) { mediaList = []; }
      }
    }
    if (mediaList.length === 0 && l.media_url) {
      mediaList = [{ url: l.media_url, type: /\.(mp4|mov|avi|mkv|webm)/i.test(l.media_url) ? 'video' : 'image' }];
    }
    return mediaList.length > 0 ? buildMediaFn(mediaList, size || 40) : '';
  }

  function buildLogDetailsHtml(l, opts) {
    var o = opts || {};
    var esc = o.esc || defaultEsc;
    var isRedacted = !!o.isFinanceRedacted;
    var isTable = o.mode === 'table';
    var d = l.details || {};
    var detailsStr = esc(l.note || '');
    var deltaHtml = '';
    var buildDelta = o.buildDeltaBadge || function (det, isH) {
      return root.PBLogsHash ? root.PBLogsHash.buildFruitDeltaBadgeHtml(det, isH, esc) : '';
    };

    if (d && Object.keys(d).length > 0) {
      var parts = [];
      var qtyVal = d.quantity != null ? d.quantity : (d.amount != null ? d.amount : (d.qty != null ? d.qty : (d.dosage != null ? d.dosage : (d.volume != null ? d.volume : d.yield_kg))));
      var unitVal = d.unit || d.package_unit || '';
      var supName = d.supply_name || d.fertilizer_name || d.pesticide_name || d.foliar_nutrition || d.fertilizer || d.pesticide;

      if (l.log_type === 'Nhân công') {
        if (d.work_content) parts.push('Nội dung: <strong style="color:#0f172a;">' + esc(d.work_content) + '</strong>');
        if (d.worker_count) parts.push('Số lượng: <strong class="tabular-nums" style="color:#0284c7;">' + esc(d.worker_count) + ' người</strong>');
        if (d.time_range) parts.push('Giờ làm: <strong class="tabular-nums">' + esc(d.time_range) + '</strong>');
      } else if (l.log_type === 'Kiểm toán quả') {
        if (d.audit_stage) parts.push('Giai đoạn: <strong style="color:#0f766e;">' + esc(d.audit_stage) + '</strong>');
        if (d.fruit_count !== undefined) parts.push((isTable ? 'Đếm thực tế: ' : 'Số quả đếm được: ') + '<strong class="tabular-nums" style="color:#0f172a;">' + esc(d.fruit_count) + ' quả</strong>');
        if (!isTable && d.audit_time) parts.push('Giờ đếm: <span class="tabular-nums">' + esc(d.audit_time) + '</span>');
        if (isTable && d.reason) parts.push('Nguyên nhân: ' + esc(d.reason));
        deltaHtml = buildDelta(d, false);
      } else {
        if (supName) parts.push('Vật tư: <strong style="color:#0f172a;">' + esc(supName) + '</strong>');
        if (qtyVal !== undefined && qtyVal !== null && qtyVal !== '' && (!isTable || qtyVal > 0)) {
          parts.push((isTable ? 'Tổng lượng: ' : 'Lượng: ') + '<strong class="tabular-nums" style="color:#059669;">' + esc(qtyVal) + ' ' + esc(unitVal) + '</strong>');
        }
      }
      if (l.log_type !== 'Kiểm toán quả' && d.fruit_count) parts.push('Số trái: <strong class="tabular-nums">' + esc(d.fruit_count) + '</strong>');
      if (l.log_type === 'Thu hoạch' && d.harvest_comparison_text) deltaHtml = buildDelta(d, true);
      if (d.total_revenue && !isRedacted) parts.push('Doanh thu: <strong class="tabular-nums" style="color:#059669;">' + Number(d.total_revenue).toLocaleString('vi-VN') + ' đ</strong>');
      if (d.total_cost && !isRedacted) parts.push('Chi phí: <strong class="tabular-nums" style="color:#dc2626;">' + Number(d.total_cost).toLocaleString('vi-VN') + ' đ</strong>');
      if (isTable && d.avg_price_per_fruit && !isRedacted) parts.push('TB/quả: <strong class="tabular-nums" style="color:#d97706;">' + Number(d.avg_price_per_fruit).toLocaleString('vi-VN') + ' đ</strong>');
      if (d.method) parts.push((isTable ? 'Cách thức: ' : 'Cách: ') + esc(d.method));
      if (!isTable && d.reason) parts.push('Lý do: ' + esc(d.reason));
      if (d.disease_name) parts.push('Bệnh: <strong style="color:#dc2626;">' + esc(d.disease_name) + '</strong>');
      if (d.severity) parts.push('Mức độ: ' + esc(d.severity));

      if (parts.length > 0) {
        detailsStr = isTable
          ? parts.join(' · ') + (l.note ? ' — <span style="color:#64748b;">' + esc(l.note) + '</span>' : '')
          : '[' + parts.join(', ') + ']' + (l.note ? ' - ' + esc(l.note) : '');
      }
    }
    if (isRedacted && detailsStr) {
      detailsStr = detailsStr.replace(/,?\s*(?:Doanh thu|Chi phí|Đơn giá|TB\/quả):[\s\S]*?(?:đ|VNĐ|vnd)(?:<\/strong>)?/gi, '');
    }
    return { detailsStr: detailsStr, auditDeltaHtml: deltaHtml };
  }

  function formatLogDetailsText(log) {
    var d = (log && log.details) || {};
    var parts = [];
    var qty = d.amount != null ? d.amount : (d.quantity != null ? d.quantity : (d.qty != null ? d.qty : (d.dosage != null ? d.dosage : (d.volume != null ? d.volume : ''))));
    var t = log && log.log_type;
    if (t === 'Tưới nước') {
      if (d.method || log.equipment_used) parts.push('Phương pháp: ' + (d.method || log.equipment_used));
      if (d.water_liters) parts.push('Lượng nước: ' + d.water_liters + ' Lít');
      else if (qty) parts.push('Lượng nước: ' + qty + ' ' + (d.unit || 'm³'));
    } else if (t === 'Bón phân') {
      if (d.supply_name || d.fertilizer_name || d.material_name) parts.push('Tên phân: ' + (d.supply_name || d.fertilizer_name || d.material_name));
      if (d.type) parts.push('Loại: ' + d.type);
      if (qty) parts.push('Lượng: ' + qty + ' ' + (d.unit || 'kg'));
    } else if (t === 'Phun thuốc') {
      if (d.supply_name || d.pesticide_name || d.material_name) parts.push('Tên thuốc: ' + (d.supply_name || d.pesticide_name || d.material_name));
      if (d.type) parts.push('Loại thuốc: ' + d.type);
      if (qty) parts.push(('Liều lượng: ' + qty + ' ' + (d.unit || '')).trim());
      if (d.active_ingredient) parts.push('Hoạt chất: ' + d.active_ingredient);
      if (d.phi_days || d.phi) parts.push('Cách ly PHI: ' + (d.phi_days || d.phi) + ' ngày');
      if (d.reason) parts.push('Đối tượng phòng trừ: ' + d.reason);
    } else if (t === 'Nhân công') {
      if (d.work_content) parts.push('Nội dung: ' + d.work_content);
      if (d.worker_count) parts.push('Số người: ' + d.worker_count + ' người');
      if (d.time_range) parts.push('Giờ làm: ' + d.time_range);
      if (d.batch_total_cost || d.total_cost) parts.push('Chi phí: ' + Number(d.batch_total_cost || d.total_cost).toLocaleString('vi-VN') + ' đ');
    } else if (t === 'Cắt lá' || t === 'Cắt tỉa') {
      if (qty) parts.push('Số lượng cành/lá: ' + qty);
      if (d.reason) parts.push('Mục đích: ' + d.reason);
    } else if (t === 'Tỉa hoa') {
      if (qty) parts.push('Số lượng hoa/quả: ' + qty);
      if (d.reason) parts.push('Mục đích: ' + d.reason);
    } else if (t === 'Kiểm toán quả') {
      if (d.audit_stage || d.fruit_stage) parts.push('Giai đoạn: ' + (d.audit_stage || d.fruit_stage));
      if (d.fruit_count !== undefined) parts.push('Số quả: ' + d.fruit_count + ' quả');
      if (d.dropped_or_culled_count > 0) parts.push('Rụng/Tỉa bỏ: ' + d.dropped_or_culled_count + ' quả');
      if (d.audit_time) parts.push('Giờ đếm: ' + d.audit_time);
      if (d.comparison_text) parts.push(d.comparison_text);
      if (d.reason) parts.push('Nguyên nhân/Ghi nhận: ' + d.reason);
    } else if (t === 'Thu hoạch') {
      if (d.amount || d.yield_kg) parts.push('Sản lượng: ' + (d.amount || d.yield_kg) + ' ' + (d.unit || 'kg'));
      if (d.fruit_count) parts.push('Số lượng trái: ' + d.fruit_count + ' trái');
      if (d.harvest_comparison_text) parts.push(d.harvest_comparison_text);
      if (d.total_revenue) parts.push('Doanh thu: ' + Number(d.total_revenue).toLocaleString('vi-VN') + ' đ');
      if (d.avg_price_per_fruit) parts.push('TB/quả: ' + Number(d.avg_price_per_fruit).toLocaleString('vi-VN') + ' đ');
      if (d.quality) parts.push('Chất lượng: ' + d.quality);
    } else if (t === 'Bệnh cây') {
      if (d.disease_name) parts.push('Tên bệnh/sâu hại: ' + d.disease_name);
      if (d.severity) parts.push('Mức độ: ' + d.severity);
      if (d.description) parts.push('Mô tả triệu chứng: ' + d.description);
    } else {
      if (d.method) parts.push(d.method);
      if (qty) parts.push((qty + ' ' + (d.unit || '')).trim());
    }
    return parts.join(' | ');
  }

  root.PBLogsFmt = {
    getBadgeMeta: getBadgeMeta,
    extractMediaHtml: extractMediaHtml,
    buildLogDetailsHtml: buildLogDetailsHtml,
    formatLogDetailsText: formatLogDetailsText
  };
})(typeof window !== 'undefined' ? window : globalThis);
