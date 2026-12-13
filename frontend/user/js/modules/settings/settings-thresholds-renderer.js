(function (root) {
  function renderEmptyState(container, h) {
    container.innerHTML =
      '<div style="background:#ffffff; border:1.5px dashed #cbd5e1; border-radius:18px; padding:32px 20px; text-align:center;">' +
      '<div style="width:48px; height:48px; border-radius:14px; background:#ecfdf5; color:#059669; display:inline-flex; align-items:center; justify-content:center; margin-bottom:12px;"><i data-lucide="bell-ring" class="lucide-sm" aria-hidden="true"></i></div>' +
      '<h4 style="margin:0 0 6px 0; color:#0f172a; font-size:16px; font-weight:800;">Chưa có quy tắc cảnh báo tự động nào</h4>' +
      '<p style="margin:0 0 16px 0; color:#475569; font-size:13px;">Chọn nhanh 1 mẫu chuẩn nông nghiệp bên dưới hoặc tự tạo quy tắc ngưỡng riêng.</p>' +
      '<div style="display:flex; justify-content:center; flex-wrap:wrap; gap:8px; margin-bottom:16px;">' +
      '<button type="button" data-quick-tpl="soil_dry" style="min-height:44px; padding:8px 14px; border-radius:10px; border:1.5px solid #fecaca; background:#fef2f2; color:#b91c1c; font-size:12.5px; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; gap:6px;"><i data-lucide="droplets" class="lucide-sm" aria-hidden="true"></i> Độ ẩm đất &lt; 50%</button>' +
      '<button type="button" data-quick-tpl="air_humid" style="min-height:44px; padding:8px 14px; border-radius:10px; border:1.5px solid #fed7aa; background:#fff7ed; color:#c2410c; font-size:12.5px; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; gap:6px;"><i data-lucide="cloud-rain" class="lucide-sm" aria-hidden="true"></i> Độ ẩm không khí &ge; 80%</button>' +
      '<button type="button" data-quick-tpl="heat_stress" style="min-height:44px; padding:8px 14px; border-radius:10px; border:1.5px solid #fecaca; background:#fef2f2; color:#b91c1c; font-size:12.5px; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; gap:6px;"><i data-lucide="thermometer" class="lucide-sm" aria-hidden="true"></i> Nhiệt độ cao &ge; 38°C</button>' +
      '</div>' +
      '<button type="button" data-rule-action="open-add" style="min-height:44px; background:linear-gradient(135deg, #10b981, #047857); color:white; border:none; padding:10px 22px; font-size:13.5px; font-weight:800; border-radius:12px; cursor:pointer; box-shadow:0 4px 14px rgba(16,185,129,0.3); display:inline-flex; align-items:center; gap:8px;"><i data-lucide="plus-circle" class="lucide-sm" aria-hidden="true"></i> Thêm quy tắc đầu tiên</button>' +
      '</div>';
    h.refreshIcons();
  }

  function _parseRuleConditions(r) {
    var conditions = [];
    if (r.conditions_json) {
      try { conditions = typeof r.conditions_json === 'string' ? JSON.parse(r.conditions_json) : r.conditions_json; } catch (_) { conditions = []; }
    }
    if ((!Array.isArray(conditions) || conditions.length === 0) && r.metric_name && r.operator) {
      conditions = [{ metric_name: r.metric_name, operator: r.operator, threshold_value: r.threshold_value, unit: r.unit }];
    }
    return Array.isArray(conditions) ? conditions : [];
  }

  function _buildRuleCardHtml(r, h, escFn) {
    var cat = r.category_type || r.alert_level || 'warning';
    var st = h.CATEGORY_STYLES[cat] || h.CATEGORY_STYLES.info;
    var isEnabled = r.is_enabled;
    var ruleTitle = r.title || r.metric_name || 'Quy tắc Cài đặt Ngưỡng';
    var conditions = _parseRuleConditions(r);
    var matchWord = r.match_type === 'OR' ? 'HOẶC' : 'VÀ';
    var freqLabel = r.frequency === 'hourly' ? 'Cooldown 1 giờ' : ((r.frequency === 'once_per_day' || r.frequency === 'daily') ? 'Cooldown 1 ngày' : 'Cooldown 60s');
    var condHtml = conditions.length > 0 ? (
      '<div style="display:flex; flex-wrap:wrap; gap:6px; margin-bottom:10px; align-items:center;">' +
      '<span style="font-size:12px; font-weight:700; color:#475569;">Điều kiện kích hoạt:</span>' +
      conditions.map(function (c, i) {
        var cLabel = c.metric_name || c.metric_key || c.metric || r.metric_name || r.metric_key || 'Chỉ số cảm biến';
        var cOp = c.operator || c.op || r.operator || '<';
        var cVal = c.threshold_value != null ? c.threshold_value : (c.threshold != null ? c.threshold : (c.value != null ? c.value : (r.threshold_value != null ? r.threshold_value : '—')));
        var cUnit = c.unit || r.unit || '';
        return (i > 0 ? '<span style="font-size:11px; font-weight:800; color:#6366f1; background:#e0e7ff; padding:2px 6px; border-radius:4px;">' + matchWord + '</span>' : '') +
          '<span class="badge" style="background:#f1f5f9; color:#0f172a; border:1px solid #cbd5e1; font-weight:700; font-size:11.5px;">' + h.escHtml(String(cLabel), escFn) + ': ' + h.escHtml(String(cOp), escFn) + ' ' + h.escHtml(String(cVal), escFn) + ' ' + h.escHtml(String(cUnit), escFn) + '</span>';
      }).join('') + '</div>'
    ) : '';

    return '<div style="background:#ffffff; border:1.5px solid ' + (isEnabled ? st.border : '#e2e8f0') + '; border-radius:18px; padding:20px; box-shadow:0 3px 12px rgba(0,0,0,0.03); opacity:' + (isEnabled ? 1 : 0.65) + '; transition:all 0.25s ease; position:relative; overflow:hidden;">' +
      '<div style="position:absolute; top:0; left:0; width:5px; height:100%; background:' + st.badgeText + ';"></div>' +
      '<div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:12px; padding-left:6px;">' +
      '<div style="flex:1; min-width:280px;">' +
      '<div style="display:flex; align-items:center; gap:8px; margin-bottom:8px; flex-wrap:wrap;">' +
      '<span class="badge" style="background:' + st.badgeBg + '; color:' + st.badgeText + '; border:1px solid ' + st.border + '; font-size:11.5px; font-weight:800; display:inline-flex; align-items:center; gap:5px;"><i data-lucide="' + st.icon + '" class="lucide-sm"></i> ' + st.label + '</span>' +
      '<span class="badge" style="background:#e0f2fe; color:#0369a1; border:1px solid #bae6fd; font-size:11px; font-weight:700;"><i data-lucide="sprout" class="lucide-sm" aria-hidden="true"></i> ' + h.escHtml(r.action_type || 'Canh tác', escFn) + '</span>' +
      '<span class="badge" style="background:#f1f5f9; color:#334155; border:1px solid #cbd5e1; font-size:11px; font-weight:700;"><i data-lucide="timer" class="lucide-sm" aria-hidden="true"></i> ' + freqLabel + '</span>' +
      (r.check_offline_iot ? '<span class="badge" style="background:#fee2e2; color:#991b1b; border:1px solid #fca5a5; font-size:10.5px; font-weight:800;"><i data-lucide="radio" class="lucide-sm"></i> Quét IoT Offline/0</span>' : '') +
      (r.check_disease_history ? '<span class="badge" style="background:#fef3c7; color:#92400e; border:1px solid #fde68a; font-size:10.5px; font-weight:800;"><i data-lucide="bug" class="lucide-sm"></i> Tra lịch sử bệnh cây</span>' : '') +
      (r.reconfirm_event_type ? '<span class="badge" style="background:#dcfce7; color:#166534; border:1px solid #86efac; font-size:10.5px; font-weight:800;"><i data-lucide="check-square" class="lucide-sm"></i> Reconfirm Hệ thống</span>' : '') +
      '<span style="font-size:12px; color:#64748b; font-weight:600;">Tạo lúc: ' + new Date(r.created_at || Date.now()).toLocaleDateString('vi-VN') + '</span>' +
      '</div>' +
      '<h4 style="margin:0 0 8px 0; font-size:16px; font-weight:800; color:#0f172a;">' + h.escHtml(ruleTitle, escFn) + '</h4>' +
      condHtml +
      '<p style="margin:6px 0 0 0; font-size:13px; color:#334155; line-height:1.55; background:' + st.bg + '; padding:10px 14px; border-radius:12px; border:1px solid ' + st.border + '; border-left:4px solid ' + st.badgeText + ';"><strong>Nội dung thông báo tự động:</strong> ' + h.escHtml(r.action_recommendation || '', escFn) + '</p>' +
      '</div>' +
      '<div style="display:flex; align-items:center; gap:10px;">' +
      '<label data-ux-tooltip="' + (isEnabled ? 'Tạm tắt quy tắc' : 'Bật quy tắc cảnh báo') + '" style="display:inline-flex; align-items:center; gap:6px; cursor:pointer; font-size:12px; font-weight:800; color:' + (isEnabled ? '#059669' : '#94a3b8') + '; background:#f8fafc; padding:6px 12px; border-radius:10px; border:1px solid #e2e8f0;">' +
      '<input type="checkbox" data-rule-toggle="' + r.id + '" ' + (isEnabled ? 'checked' : '') + ' style="width:18px; height:18px; accent-color:#059669; cursor:pointer;" />' + (isEnabled ? 'Đang kích hoạt' : 'Tắt quy tắc') + '</label>' +
      '<button type="button" data-rule-action="edit" data-rule-id="' + r.id + '" data-ux-tooltip="Chỉnh sửa quy tắc" style="background:#ffffff; border:1.5px solid #cbd5e1; color:#334155; padding:7px 14px; border-radius:10px; font-size:12px; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; gap:5px;"><i data-lucide="edit-3" class="lucide-sm"></i> Sửa</button>' +
      '<button type="button" data-rule-action="delete" data-rule-id="' + r.id + '" data-ux-tooltip="Xóa quy tắc vĩnh viễn" style="background:#fef2f2; border:1.5px solid #fecaca; color:#dc2626; padding:7px 14px; border-radius:10px; font-size:12px; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; gap:5px;"><i data-lucide="trash-2" class="lucide-sm"></i> Xóa</button>' +
      '</div></div></div>';
  }

  function renderThresholdRulesUI(container, rules, deps) {
    var h = root.PBSettingsHelpers;
    if (!rules || rules.length === 0) { renderEmptyState(container, h); return; }
    var escFn = deps && deps.esc;
    container.innerHTML = rules.map(function (r) { return _buildRuleCardHtml(r, h, escFn); }).join('');
    h.initTooltips(container);
    h.refreshIcons();
  }

  root.PBSettingsThresholdRenderer = { renderThresholdRulesUI: renderThresholdRulesUI };
})(typeof window !== 'undefined' ? window : globalThis);
