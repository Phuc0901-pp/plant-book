export function escHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getQueryParam(param) {
  const urlParams = new URLSearchParams(window.location.search);
  return urlParams.get(param) || '';
}

export function parseEncryptedUserIdFromUrl() {
  const path = window.location.pathname;
  const match = path.match(/\/sub\/(usr_[a-f0-9]+_[a-f0-9]+_[a-f0-9]+)/i);
  if (match) return match[1];
  const qToken = getQueryParam('enc_id') || getQueryParam('user_token');
  if (qToken && qToken.startsWith('usr_')) return qToken;
  return null;
}

export function updateEncryptedUrl(app, encId) {
  const token = encId || (app.state.user && app.state.user.encrypted_user_id) || app.state.encryptedUserId;
  if (token) {
    app.state.encryptedUserId = token;
    const targetUrl = `/sub/${token}/set_up`;
    if (window.location.pathname !== targetUrl) {
      window.history.pushState({ encrypted_user_id: token }, '', targetUrl);
    }
  }
}

export function renderIcons() {
  if (window.lucide) {
    window.lucide.createIcons();
  }
}

export function showToast(msg, type = 'info') {
  const toast = document.createElement('div');
  toast.style.position = 'fixed';
  toast.style.bottom = '24px';
  toast.style.left = '50%';
  toast.style.transform = 'translateX(-50%)';
  toast.style.background = type === 'error'
    ? 'rgba(220, 38, 38, 0.95)'
    : (type === 'warning' ? 'rgba(217, 119, 6, 0.95)' : (type === 'success' ? 'rgba(5, 150, 105, 0.95)' : 'rgba(15, 23, 42, 0.95)'));
  toast.style.color = '#ffffff';
  toast.style.padding = '12px 22px';
  toast.style.borderRadius = '30px';
  toast.style.fontSize = '13.5px';
  toast.style.fontWeight = '700';
  toast.style.boxShadow = '0 8px 24px rgba(0,0,0,0.18)';
  toast.style.zIndex = '9999';
  toast.style.display = 'flex';
  toast.style.alignItems = 'center';
  toast.style.gap = '8px';
  toast.style.backdropFilter = 'blur(8px)';
  toast.style.border = '1px solid rgba(255,255,255,0.2)';
  toast.style.transition = 'all 0.3s cubic-bezier(0.16, 1, 0.3, 1)';

  let iconName = 'info';
  if (type === 'success') iconName = 'check-circle-2';
  else if (type === 'error') iconName = 'alert-octagon';
  else if (type === 'warning') iconName = 'alert-triangle';

  const cleanMsg = (msg || '').replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '').trim();
  toast.innerHTML = `<i data-lucide="${iconName}" style="width:18px; height:18px; flex-shrink:0;"></i> <span>${escHtml(cleanMsg)}</span>`;

  document.body.appendChild(toast);
  renderIcons();

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translate(-50%, 10px)';
    setTimeout(() => toast.remove(), 300);
  }, 3200);
}

export function calculatePlantAge(dateStr) {
  if (!dateStr) return '';
  let plantingDate = null;
  if (dateStr.includes('/')) {
    const parts = dateStr.split('/');
    if (parts.length === 3) {
      plantingDate = new Date(`${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`);
    }
  } else {
    plantingDate = new Date(dateStr);
  }
  if (!plantingDate || isNaN(plantingDate.getTime())) return '';

  const today = new Date();
  if (plantingDate > today) return 'Mới ươm (Chưa đến ngày trồng)';

  let years = today.getFullYear() - plantingDate.getFullYear();
  let months = today.getMonth() - plantingDate.getMonth();
  let days = today.getDate() - plantingDate.getDate();

  if (days < 0) {
    months -= 1;
    const prevMonth = new Date(today.getFullYear(), today.getMonth(), 0);
    days += prevMonth.getDate();
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }

  const parts = [];
  if (years > 0) parts.push(`${years} năm`);
  if (months > 0) parts.push(`${months} tháng`);
  if (years === 0 && months === 0) {
    parts.push(`${days} ngày`);
  } else if (years === 0 && days > 0 && months < 3) {
    parts.push(`${days} ngày`);
  }

  return parts.join(' ') || '0 ngày';
}
