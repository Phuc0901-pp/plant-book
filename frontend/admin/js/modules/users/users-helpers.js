(function (root) {
  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function formatRelativeTime(dateString) {
    if (!dateString) return 'Chưa từng hoạt động';
    const date = new Date(dateString);
    const diffMins = Math.floor((new Date() - date) / (60 * 1000));
    if (diffMins < 1) return 'Vừa mới hoạt động';
    if (diffMins < 60) return `${diffMins} phút trước`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours} giờ trước`;
    return date.toLocaleString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function notify(msg, type) {
    const kind = type || 'success';
    if (typeof root.LucianToast435 === 'function') { root.LucianToast435(msg, kind); return; }
    if (root.LucianToast435 && typeof root.LucianToast435.show === 'function') { root.LucianToast435.show(msg, kind); return; }
    if (typeof root.__lucianToast === 'function') { root.__lucianToast(msg, kind); return; }
    if (typeof root.toast === 'function') root.toast(msg, kind);
  }

  function refreshIcons() {
    if (root.lucide && typeof root.lucide.createIcons === 'function') root.lucide.createIcons();
  }

  function rollKpiDigit(el, value) {
    if (!el) return;
    if (el.classList) el.classList.add('tabular-nums');
    const str = String(value == null ? 0 : value);
    if (root.LucianDigits098 && typeof root.LucianDigits098.roll === 'function') {
      root.LucianDigits098.roll(el, str);
      return;
    }
    el.textContent = str;
  }

  function setTextById(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = String(value == null ? 0 : value);
  }

  function updateUserCounters(users) {
    const list = Array.isArray(users) ? users : [];
    const cntAll = list.length;
    const cntAdmin = list.filter((u) => u.role === 'admin').length;
    const cntPro = list.filter((u) => u.role !== 'admin' && u.account_tier === 'pro').length;
    const cntNormal = list.filter((u) => u.role !== 'admin' && u.account_tier !== 'pro').length;

    setTextById('cnt-user-all', cntAll);
    rollKpiDigit(document.getElementById('cnt-user-all-kpi'), cntAll);
    setTextById('cnt-user-admin', cntAdmin);
    rollKpiDigit(document.getElementById('cnt-user-admin-kpi'), cntAdmin);
    setTextById('cnt-user-pro', cntPro);
    rollKpiDigit(document.getElementById('cnt-user-pro-kpi'), cntPro);
    setTextById('cnt-user-normal', cntNormal);
  }

  root.PBAdminUsersHelpers = {
    escapeHtml,
    formatRelativeTime,
    notify,
    refreshIcons,
    rollKpiDigit,
    updateUserCounters
  };
})(typeof window !== 'undefined' ? window : globalThis);
