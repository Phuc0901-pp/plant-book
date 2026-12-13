(function (root) {
  var _currentRules = [];

  function getRules() { return _currentRules; }
  function setRules(rules) { _currentRules = Array.isArray(rules) ? rules : []; }

  function _bindListEvents(container, deps) {
    if (!container || (container.dataset && container.dataset.pbThresholdListBound === '1')) return;
    if (container.dataset) container.dataset.pbThresholdListBound = '1';
    container.addEventListener('click', function (e) {
      var tplBtn = e.target && e.target.closest ? e.target.closest('[data-quick-tpl]') : null;
      if (tplBtn) { applyQuickThresholdTemplate(tplBtn.getAttribute('data-quick-tpl'), deps); return; }
      var actBtn = e.target && e.target.closest ? e.target.closest('[data-rule-action]') : null;
      if (!actBtn) return;
      var act = actBtn.getAttribute('data-rule-action');
      var rid = Number(actBtn.getAttribute('data-rule-id'));
      if (act === 'open-add' && typeof root.openAddThresholdRuleModal === 'function') root.openAddThresholdRuleModal();
      else if (act === 'edit' && typeof root.editThresholdRule === 'function') root.editThresholdRule(rid);
      else if (act === 'delete') deleteThresholdRule(rid, deps);
    });
    container.addEventListener('change', function (e) {
      var chk = e.target && e.target.closest ? e.target.closest('[data-rule-toggle]') : null;
      if (!chk) return;
      toggleThresholdRuleEnabled(Number(chk.getAttribute('data-rule-toggle')), chk.checked, deps);
    });
  }

  function renderThresholdRulesUI(rules, deps) {
    var container = document.getElementById('threshold-rules-list');
    if (!container) return;
    _bindListEvents(container, deps);
    if (root.PBSettingsThresholdRenderer) {
      root.PBSettingsThresholdRenderer.renderThresholdRulesUI(container, rules, deps);
    }
  }

  async function loadThresholdRules(deps) {
    var container = document.getElementById('threshold-rules-list');
    if (!container) return;
    try {
      var res = await deps.api('/notifications/rules');
      if (res && res.success) {
        _currentRules = res.rules || [];
        renderThresholdRulesUI(_currentRules, deps);
      }
    } catch (err) {
      console.warn('Lỗi tải quy tắc ngưỡng:', err);
      container.innerHTML = '<div style="text-align:center; padding:24px; color:#ef4444; font-size:13px;">Không thể tải danh sách quy tắc cài đặt ngưỡng.</div>';
    }
  }

  async function applyQuickThresholdTemplate(tplKey, deps) {
    var h = root.PBSettingsHelpers;
    var tpl = h.QUICK_THRESHOLD_TEMPLATES[tplKey];
    if (!tpl) return;
    try {
      var res = await deps.api('/notifications/rules', { method: 'POST', body: JSON.stringify(tpl) });
      if (res && res.success) {
        h.notify(deps, 'Đã khởi tạo quy tắc mẫu thành công!', 'success');
        loadThresholdRules(deps);
      }
    } catch (err) {
      h.notify(deps, 'Không thể khởi tạo quy tắc mẫu: ' + err.message, 'error');
    }
  }

  async function toggleThresholdRuleEnabled(id, isEnabled, deps) {
    var h = root.PBSettingsHelpers;
    try {
      await deps.api('/notifications/rules/' + id, { method: 'PUT', body: JSON.stringify({ is_enabled: isEnabled }) });
      h.notify(deps, isEnabled ? 'Đã bật quy tắc cảnh báo.' : 'Đã tắt quy tắc cảnh báo.', 'info');
      loadThresholdRules(deps);
    } catch (err) {
      h.notify(deps, 'Lỗi cập nhật trạng thái quy tắc: ' + err.message, 'error');
    }
  }

  async function deleteThresholdRule(id, deps) {
    var h = root.PBSettingsHelpers;
    if (!confirm('Bạn có chắc chắn muốn xóa quy tắc cài đặt ngưỡng này?\n\nLưu ý: Sau khi xóa, quy tắc sẽ bị xóa vĩnh viễn và không được tạo lại tự động.')) return;
    var ruleIndex = _currentRules.findIndex(function (r) { return r.id === id; });
    var removedRule = ruleIndex !== -1 ? _currentRules[ruleIndex] : null;
    if (ruleIndex !== -1) { _currentRules.splice(ruleIndex, 1); renderThresholdRulesUI(_currentRules, deps); }
    try {
      var res = await deps.api('/notifications/rules/' + id, { method: 'DELETE' });
      if (res && res.success) h.notify(deps, 'Đã xóa quy tắc thành công.', 'success');
      else throw new Error((res && res.error) || 'Phản hồi không hợp lệ từ server.');
    } catch (err) {
      if (removedRule) { _currentRules.splice(ruleIndex, 0, removedRule); renderThresholdRulesUI(_currentRules, deps); }
      h.notify(deps, 'Lỗi xóa quy tắc: ' + (err.message || 'Lỗi không xác định'), 'error');
    }
  }

  root.PBSettingsThresholdList = {
    getRules: getRules,
    setRules: setRules,
    loadThresholdRules: loadThresholdRules,
    renderThresholdRulesUI: renderThresholdRulesUI,
    applyQuickThresholdTemplate: applyQuickThresholdTemplate,
    toggleThresholdRuleEnabled: toggleThresholdRuleEnabled,
    deleteThresholdRule: deleteThresholdRule
  };
})(typeof window !== 'undefined' ? window : globalThis);
