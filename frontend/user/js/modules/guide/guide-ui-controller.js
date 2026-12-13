(function (root) {
  var bound = false;
  var lastQuery = '';
  var PAGE_MAP = { farms: 'myplants', plants: 'myplants', myplants: 'myplants', supplies: 'supplies', logs: 'logs', settings: 'settings', wiki: 'wiki', home: 'home' };

  function getRbac() {
    if (typeof root.getCurrentUserRbac === 'function') {
      try { var r = root.getCurrentUserRbac(); if (r) return r; } catch (_) {}
    }
    try {
      var u = JSON.parse((root.localStorage && root.localStorage.getItem('user')) || 'null');
      if (u && root.PBUserGuideProgress && typeof root.PBUserGuideProgress.fromUser === 'function') return root.PBUserGuideProgress.fromUser(u);
    } catch (_) {}
    return { isOwner: true, subRole: 'farm_owner' };
  }

  function readUserState() {
    var farms = (typeof root.getFarmsCache === 'function' ? root.getFarmsCache() : root._allFarmsCache) || [];
    var plants = (typeof root.getPlantsCache === 'function' ? root.getPlantsCache() : root._allPlantsCache) || [];
    var logs = (typeof root.getLogsCache === 'function' ? root.getLogsCache() : root._allLogsCache) || [];
    var supplies = root._allSuppliesCache || root.pbSuppliesCache || [];
    var rules = root._allThresholdRulesCache || [];
    var rulesDom = 0;
    try { if (root.document) rulesDom = root.document.querySelectorAll('#threshold-rules-list > div').length; } catch (_) {}
    var reviewed = false;
    try { reviewed = Boolean(root.localStorage && root.localStorage.getItem('pb_guide_reviewed_v1') === '1'); } catch (_) {}
    return {
      farmsCount: Array.isArray(farms) ? farms.length : 0,
      plantsCount: Array.isArray(plants) ? plants.length : 0,
      logsCount: Array.isArray(logs) ? logs.length : 0,
      suppliesCount: Array.isArray(supplies) ? supplies.length : 0,
      alertRulesCount: Math.max(Array.isArray(rules) ? rules.length : 0, rulesDom),
      exportedOrReviewedProfile: reviewed
    };
  }

  function markReviewed() { try { if (root.localStorage) root.localStorage.setItem('pb_guide_reviewed_v1', '1'); } catch (_) {} }

  function handleCta(item) {
    if (!item) return;
    if (item.id === 'step_gs1_privacy' || item.id === 'faq_decree13_privacy') markReviewed();
    var target = PAGE_MAP[item.ctaPage] || item.ctaPage;
    if (item.ctaAction === 'openAddThresholdRuleModal') {
      var owner = root.PBUserGuideProgress ? root.PBUserGuideProgress.isOwnerRole(getRbac()) : true;
      if (owner && typeof root.openAddThresholdRuleModal === 'function') {
        if (typeof root.showPage === 'function') root.showPage('settings');
        setTimeout(function () { root.openAddThresholdRuleModal(); }, 80);
        return;
      }
    }
    if (target && typeof root.showPage === 'function') root.showPage(target);
  }

  function renderSummary(summary) {
    var doc = root.document;
    if (!doc || !summary) return;
    var pct = doc.getElementById('user-guide-sop-percent');
    var cnt = doc.getElementById('user-guide-sop-count');
    var fill = doc.getElementById('user-guide-sop-fill');
    var bar = doc.getElementById('user-guide-sop-bar');
    if (pct) pct.textContent = summary.percent + '%';
    if (cnt) cnt.textContent = summary.completedCount + '/' + summary.totalSteps + ' bước hoàn thành';
    if (fill) fill.style.width = summary.percent + '%';
    if (bar) bar.setAttribute('aria-valuenow', String(summary.percent));
  }

  function startInteractiveTour() {
    bindEvents();
    if (!root.PBUserGuideTour || typeof root.PBUserGuideTour.startTour !== 'function') return false;
    return root.PBUserGuideTour.startTour({
      rbac: getRbac(),
      onComplete: function () { refreshProgress(); },
      onEmpty: function () { if (typeof root.toast === 'function') root.toast('Không tìm thấy điểm ghim hiển thị trên màn hình hiện tại.', 'info'); }
    });
  }

  function printQuickSheet() {
    if (!root.PBUserGuidePrint || typeof root.PBUserGuidePrint.openPrintableA4Guide !== 'function') return false;
    markReviewed(); refreshProgress();
    return root.PBUserGuidePrint.openPrintableA4Guide(getRbac());
  }

  function renderWizard() {
    var wizEl = root.document ? root.document.getElementById('user-guide-sop-wizard') : null;
    if (!wizEl || !root.PBUserGuideProgress) return null;
    var summary = root.PBUserGuideProgress.computeUserOnboardingProgress(readUserState(), getRbac());
    renderSummary(summary);
    if (root.LucianWizard042 && typeof root.LucianWizard042.mount === 'function' && summary.steps.length) {
      var initIdx = 0;
      for (var i = 0; i < summary.steps.length; i += 1) { if (!summary.steps[i].completed) { initIdx = i; break; } }
      root.LucianWizard042.mount(wizEl, summary.steps, { initialStep: initIdx, finishLabel: 'Chạy Tour 60s', onAction: handleCta, onFinish: startInteractiveTour });
    }
    return summary;
  }

  function renderFaq(query) {
    var faqEl = root.document ? root.document.getElementById('user-guide-faq-root') : null;
    if (!faqEl || !root.PBUserGuideData || !Array.isArray(root.PBUserGuideData.FAQ_ITEMS)) return;
    lastQuery = String(query || '').trim().toLowerCase();
    var items = root.PBUserGuideData.FAQ_ITEMS.filter(function (it) {
      return !lastQuery || ((it.question || '') + ' ' + (it.answer || '') + ' ' + (it.actionLabel || '')).toLowerCase().indexOf(lastQuery) !== -1;
    });
    if (!items.length) {
      faqEl.innerHTML = '<div style="padding:14px 16px; border:1px dashed #cbd5e1; border-radius:12px; color:#64748b; font-size:13px;">Không tìm thấy mục xử lý sự cố khớp từ khóa.</div>';
      return;
    }
    if (root.LucianFaq044 && typeof root.LucianFaq044.mount === 'function') root.LucianFaq044.mount(faqEl, items, { defaultOpenIndex: 0, onAction: handleCta });
  }

  function bindEvents() {
    if (bound || !root.document) return;
    bound = true;
    root.document.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('[data-pb-guide-action]') : null;
      if (!btn) return;
      var act = btn.getAttribute('data-pb-guide-action');
      if (act === 'start-tour') startInteractiveTour();
      else if (act === 'print-a4') printQuickSheet();
    });
  }

  function refreshProgress() { renderWizard(); }

  function filterGuide(query) {
    renderFaq(query);
    var q = String(query || '').trim().toLowerCase();
    if (!q || !root.PBUserGuideProgress || !root.LucianWizard042 || typeof root.LucianWizard042.goTo !== 'function') return;
    var steps = root.PBUserGuideProgress.getVisibleSteps(getRbac());
    for (var i = 0; i < steps.length; i += 1) {
      if (((steps[i].title || '') + ' ' + (steps[i].description || '') + ' ' + (steps[i].action || '')).toLowerCase().indexOf(q) !== -1) {
        root.LucianWizard042.goTo(i);
        break;
      }
    }
  }

  function init() {
    bindEvents();
    renderWizard();
    renderFaq(lastQuery);
    if (root.LucianTooltip076 && typeof root.LucianTooltip076.refresh === 'function') root.LucianTooltip076.refresh();
  }

  bindEvents();
  if (root.document && root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', bindEvents);
  root.PBUserGuideUI = { init: init, refreshProgress: refreshProgress, filterGuide: filterGuide, startInteractiveTour: startInteractiveTour, printQuickSheet: printQuickSheet };
})(typeof window !== 'undefined' ? window : globalThis);
