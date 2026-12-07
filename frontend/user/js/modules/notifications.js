import { api } from '../core/api.js';
import { esc } from '../core/utils.js';

let _notificationsCache = [];
let _activeNotifFilter = 'all';
let _notifPrefs = { sound_enabled: true, sound_profile: 'chime', quiet_hours_enabled: false, quiet_start: '22:00', quiet_end: '06:00' };

function isInUserQuietHours() {
  if (!_notifPrefs.quiet_hours_enabled) return false;
  const now = new Date();
  const nowM = now.getHours() * 60 + now.getMinutes();
  const [sh, sm] = String(_notifPrefs.quiet_start || '22:00').split(':').map(Number);
  const [eh, em] = String(_notifPrefs.quiet_end || '06:00').split(':').map(Number);
  const sM = sh * 60 + sm;
  const eM = eh * 60 + em;
  return sM < eM ? (nowM >= sM && nowM < eM) : (nowM >= sM || nowM < eM);
}

export async function loadNotificationPreferences() {
  try {
    const res = await api('/notifications/preferences');
    if (res && res.success && res.preferences) {
      _notifPrefs = { ..._notifPrefs, ...res.preferences };
      updatePrefButtonsUi();
    }
  } catch (_) {}
}
window.loadNotificationPreferences = loadNotificationPreferences;

function updatePrefButtonsUi() {
  const muteBtn = document.getElementById('user-notif-mute-btn');
  const quietBtn = document.getElementById('user-notif-quiet-btn');
  if (muteBtn) {
    muteBtn.textContent = _notifPrefs.sound_enabled ? 'Chuông: Bật' : 'Chuông: Tắt';
    muteBtn.style.opacity = _notifPrefs.sound_enabled ? '1' : '0.65';
  }
  if (quietBtn) {
    quietBtn.textContent = _notifPrefs.quiet_hours_enabled ? 'Yên lặng 22-6h: Bật' : 'Yên lặng 22-6h: Tắt';
    quietBtn.style.background = _notifPrefs.quiet_hours_enabled ? '#eff6ff' : '#f8fafc';
  }
}

export async function saveNotificationPreferences(patch) {
  _notifPrefs = { ..._notifPrefs, ...(patch || {}) };
  updatePrefButtonsUi();
  try {
    await api('/notifications/preferences', {
      method: 'PUT',
      body: JSON.stringify(_notifPrefs)
    });
  } catch (_) {}
}
window.saveNotificationPreferences = saveNotificationPreferences;

export function toggleUserNotifSound() {
  const next = !_notifPrefs.sound_enabled;
  saveNotificationPreferences({ sound_enabled: next });
  if (window.toast) window.toast(next ? 'Đã bật âm thanh thông báo.' : 'Đã tắt tiếng thông báo (trừ khẩn cấp).', 'info');
}
window.toggleUserNotifSound = toggleUserNotifSound;

export function toggleUserQuietHours() {
  const next = !_notifPrefs.quiet_hours_enabled;
  saveNotificationPreferences({ quiet_hours_enabled: next });
  if (window.toast) window.toast(next ? 'Đã bật Giờ yên lặng 22:00–06:00.' : 'Đã tắt Giờ yên lặng.', 'info');
}
window.toggleUserQuietHours = toggleUserQuietHours;

export async function loadNotifications() {
  try {
    const res = await api('/notifications');
    if (res && res.success) {
      _notificationsCache = res.notifications || [];
      renderNotificationsUI(res.unread_count || 0, _notificationsCache, _activeNotifFilter);
    }
  } catch (err) {
    console.warn('Lỗi tải thông báo:', err);
  }
}
window.loadNotifications = loadNotifications;

export function filterNotifications(filterType) {
  _activeNotifFilter = filterType;
  const unreadCount = _notificationsCache.filter(n => !n.is_read).length;
  renderNotificationsUI(unreadCount, _notificationsCache, filterType);
}
window.filterNotifications = filterNotifications;

function formatTimeAgo(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  const now = new Date();
  const diffSec = Math.floor((now - d) / 1000);

  if (diffSec < 60) return 'Vừa xong';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} phút trước`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} giờ trước`;

  const isToday = d.toDateString() === now.toDateString();
  const timePart = d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  if (isToday) return `Hôm nay ${timePart}`;
  return `${d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })} ${timePart}`;
}

export function renderNotificationsUI(unreadCount, list, activeFilter = 'all') {
  const badge = document.getElementById('notif-badge');
  const container = document.getElementById('notif-list');

  if (badge) {
    if (unreadCount > 0) {
      badge.textContent = unreadCount > 99 ? '99+' : unreadCount;
      badge.style.display = 'inline-block';
    } else {
      badge.style.display = 'none';
    }
  }

  document.querySelectorAll('.notif-filter-tab').forEach(tab => {
    if (tab.dataset.filter === activeFilter) {
      tab.classList.add('active');
    } else {
      tab.classList.remove('active');
    }
  });

  if (!container) return;

  let displayList = list || [];
  if (activeFilter === 'unread') {
    displayList = displayList.filter(n => !n.is_read);
  } else if (activeFilter === 'danger') {
    displayList = displayList.filter(n => n.type === 'danger');
  }

  if (displayList.length === 0) {
    const emptyMsg = activeFilter === 'unread' ? 'Không có thông báo chưa đọc nào.' : (activeFilter === 'danger' ? 'Hiện không có cảnh báo khẩn cấp nào.' : 'Chưa có thông báo nào.');
    container.innerHTML = `
      <div style="text-align:center; padding:32px 16px; color:#64748b; font-size:13px; background:#ffffff; border-radius:14px; border:1px dashed #cbd5e1; margin:8px 0;">
        <div style="width:48px; height:48px; border-radius:50%; background:#f1f5f9; display:flex; align-items:center; justify-content:center; margin:0 auto 10px auto;">
          <i data-lucide="bell-off" style="width:24px; height:24px; color:#94a3b8;"></i>
        </div>
        <div style="font-weight:700; color:#1e293b; margin-bottom:3px;">${esc(emptyMsg)}</div>
        <div style="font-size:11.5px; color:#94a3b8;">Hệ thống sẽ gửi cảnh báo tự động khi có biến động môi trường.</div>
      </div>
    `;
    if (window.lucide) lucide.createIcons();
    return;
  }

  const typeConfig = {
    danger: {
      tag: 'Cảnh Báo Khẩn',
      tagBg: '#fef2f2',
      tagColor: '#dc2626',
      tagBorder: '#fecaca',
      icon: 'shield-alert',
      iconBg: '#fef2f2',
      iconColor: '#dc2626',
      borderLeft: '4px solid #dc2626',
      cardBg: '#fffbfb'
    },
    warning: {
      tag: 'Khí Tượng & Phòng Ngừa',
      tagBg: '#fffbeb',
      tagColor: '#d97706',
      tagBorder: '#fde68a',
      icon: 'cloud-sun-rain',
      iconBg: '#fffbeb',
      iconColor: '#d97706',
      borderLeft: '4px solid #d97706',
      cardBg: '#fffdf5'
    },
    info: {
      tag: 'Lịch Canh Tác',
      tagBg: '#ecfdf5',
      tagColor: '#059669',
      tagBorder: '#a7f3d0',
      icon: 'sprout',
      iconBg: '#ecfdf5',
      iconColor: '#059669',
      borderLeft: '4px solid #059669',
      cardBg: '#f6fdf9'
    },
    success: {
      tag: 'Hệ Thống IoT',
      tagBg: '#f0f9ff',
      tagColor: '#0284c7',
      tagBorder: '#bae6fd',
      icon: 'check-circle-2',
      iconBg: '#f0f9ff',
      iconColor: '#0284c7',
      borderLeft: '4px solid #0284c7',
      cardBg: '#f8fcff'
    }
  };

  container.innerHTML = displayList.map(n => {
    const cfg = typeConfig[n.type] || typeConfig.info;
    const isUnread = !n.is_read;
    const timeAgo = formatTimeAgo(n.created_at);

    return `
      <div id="notif-item-${Number(n.id) || 0}" onclick="readSingleNotification(${Number(n.id) || 0})"
        style="background:${isUnread ? cfg.cardBg : '#ffffff'};
               border: 1px solid ${isUnread ? cfg.tagBorder : '#e2e8f0'};
               border-left: ${cfg.borderLeft};
               border-radius: 14px;
               padding: 12px 14px;
               cursor: pointer;
               transition: all 0.25s cubic-bezier(0.16, 1, 0.3, 1);
               box-shadow: ${isUnread ? '0 2px 8px rgba(0,0,0,0.04)' : '0 1px 2px rgba(0,0,0,0.02)'};
               position: relative;"
        onmouseenter="this.style.transform='translateY(-1.5px)'; this.style.boxShadow='0 6px 16px rgba(0,0,0,0.06)';"
        onmouseleave="this.style.transform='translateY(0)'; this.style.boxShadow='${isUnread ? '0 2px 8px rgba(0,0,0,0.04)' : '0 1px 2px rgba(0,0,0,0.02)'}';"
      >
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
          <div style="display:flex; align-items:center; gap:6px;">
            <span style="display:inline-flex; align-items:center; gap:4px; padding:3px 8px; border-radius:20px; font-size:10.5px; font-weight:800; text-transform:uppercase; letter-spacing:0.3px; background:${cfg.tagBg}; color:${cfg.tagColor}; border:1px solid ${cfg.tagBorder};">
              <i data-lucide="${esc(cfg.icon)}" style="width:12px; height:12px;"></i> ${esc(cfg.tag)}
            </span>
            ${isUnread ? `<span style="display:inline-flex; align-items:center; gap:3px; font-size:10.5px; font-weight:700; color:#dc2626; background:#fee2e2; padding:2px 6px; border-radius:12px;"><span style="width:5px; height:5px; border-radius:50%; background:#dc2626;"></span> Mới</span>` : ''}
          </div>

          <button onclick="dismissSingleNotification(event, ${Number(n.id) || 0})" title="Xóa thông báo này"
            style="background:transparent; border:none; color:#94a3b8; cursor:pointer; width:24px; height:24px; border-radius:6px; display:flex; align-items:center; justify-content:center; transition:all 0.2s;"
            onmouseenter="this.style.color='#dc2626'; this.style.background='#fee2e2';"
            onmouseleave="this.style.color='#94a3b8'; this.style.background='transparent';"
          >
            <i data-lucide="x" style="width:14px; height:14px;"></i>
          </button>
        </div>

        <div style="display:flex; align-items:flex-start; gap:12px;">
          <div style="width:36px; height:36px; border-radius:10px; background:${cfg.iconBg}; border:1px solid ${cfg.tagBorder}; display:flex; align-items:center; justify-content:center; flex-shrink:0;">
            <i data-lucide="${esc(cfg.icon)}" style="width:18px; height:18px; color:${cfg.iconColor};"></i>
          </div>
          <div style="flex:1; min-width:0;">
            <div style="font-size:13px; font-weight:800; color:#0f172a; margin-bottom:3px; line-height:1.35; letter-spacing:-0.2px;">
              ${esc(n.title)}
            </div>
            <div style="font-size:12px; color:#334155; line-height:1.45; font-weight:500;">
              ${esc(n.message)}
            </div>
            <div style="display:flex; align-items:center; gap:5px; font-size:11px; color:#64748b; margin-top:6px; font-weight:600;">
              <i data-lucide="clock" style="width:12px; height:12px;"></i>
              <span>${esc(timeAgo)}</span>
            </div>
          </div>
        </div>
      </div>
    `;
  }).join('');

  if (window.lucide) lucide.createIcons();
}

export async function dismissSingleNotification(e, id) {
  if (e) e.stopPropagation();
  const itemEl = document.getElementById(`notif-item-${id}`);
  if (itemEl) {
    itemEl.style.opacity = '0';
    itemEl.style.transform = 'scale(0.95)';
  }
  try {
    await api(`/notifications/${id}`, { method: 'DELETE' });
    if (window.toast) window.toast('Đã gỡ thông báo.', 'info');
    loadNotifications();
  } catch (err) {
    console.warn('Lỗi xóa thông báo:', err);
  }
}
window.dismissSingleNotification = dismissSingleNotification;
window.dismissSingleNotification = dismissSingleNotification;

export function toggleNotificationDropdown() {
  const panel = document.getElementById('notif-dropdown');
  const overlay = document.getElementById('notif-overlay');
  if (!panel) return;
  const isHidden = panel.style.display === 'none' || !panel.style.display;
  panel.style.display = isHidden ? 'flex' : 'none';
  if (overlay) overlay.style.display = isHidden ? 'block' : 'none';
  if (isHidden) {
    loadNotifications();
  }
}
window.toggleNotificationDropdown = toggleNotificationDropdown;

export function closeNotificationDropdown() {
  const panel = document.getElementById('notif-dropdown');
  const overlay = document.getElementById('notif-overlay');
  if (panel) panel.style.display = 'none';
  if (overlay) overlay.style.display = 'none';
}
window.closeNotificationDropdown = closeNotificationDropdown;

export async function markAllNotificationsRead() {
  try {
    await api('/notifications/read-all', { method: 'PUT' });
    loadNotifications();
    if (window.toast) window.toast('Đã đánh dấu đọc tất cả thông báo.', 'success');
  } catch (err) {
    console.warn('Lỗi đánh dấu thông báo:', err);
  }
}
window.markAllNotificationsRead = markAllNotificationsRead;

export function playCheerfulChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99, 1046.50];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.08);
      gain.gain.setValueAtTime(0.25, ctx.currentTime + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.08 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.08);
      osc.stop(ctx.currentTime + idx * 0.08 + 0.35);
    });
  } catch (e) {
    console.warn('Audio play prevented:', e);
  }
}
window.playCheerfulChime = playCheerfulChime;

export function playStrongAlert() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    [0, 0.15, 0.3].forEach((delay) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(880, ctx.currentTime + delay);
      osc.frequency.exponentialRampToValueAtTime(1174, ctx.currentTime + delay + 0.1);
      gain.gain.setValueAtTime(0.35, ctx.currentTime + delay);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + 0.12);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + delay);
      osc.stop(ctx.currentTime + delay + 0.12);
    });
  } catch (e) {
    console.warn('Audio play prevented:', e);
  }
}
window.playStrongAlert = playStrongAlert;

export function playDoubleAlert() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    [0, 0.18].forEach((delay) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(784, ctx.currentTime + delay);
      osc.frequency.setValueAtTime(987.77, ctx.currentTime + delay + 0.07);
      gain.gain.setValueAtTime(0.26, ctx.currentTime + delay);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + 0.15);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + delay);
      osc.stop(ctx.currentTime + delay + 0.15);
    });
  } catch (e) {
    console.warn('Audio play prevented:', e);
  }
}
window.playDoubleAlert = playDoubleAlert;

export function playNotificationSound(typeOrProfile = 'info') {
  const key = String(typeOrProfile || 'info').toLowerCase();
  if (key === 'silent' || key === 'audit_silent') return;
  const isDanger = key === 'danger' || key === 'siren';
  if (!isDanger && (!_notifPrefs.sound_enabled || isInUserQuietHours())) return;
  if (isDanger) {
    playStrongAlert();
  } else if (key === 'warning' || key === 'alert_double') {
    playDoubleAlert();
  } else {
    playCheerfulChime();
  }
}
window.playNotificationSound = playNotificationSound;

export function handleIncomingRealtimeNotification(payload) {
  const row = payload && payload.notification ? payload.notification : payload;
  if (!row) return;
  const idx = _notificationsCache.findIndex(n => n.id === row.id);
  if (idx >= 0) _notificationsCache[idx] = row;
  else _notificationsCache.unshift(row);

  const unreadCount = _notificationsCache.filter(n => !n.is_read).length;
  renderNotificationsUI(unreadCount, _notificationsCache, _activeNotifFilter);

  const soundProfile = (payload && payload.sound_profile) || row.sound_profile || row.severity || row.type || 'info';
  playNotificationSound(soundProfile);

  if (window.toast && row.severity !== 'audit_silent') {
    window.toast(`${row.title}: ${row.message}`, row.type === 'danger' ? 'error' : 'info');
  }
  if ('Notification' in window && Notification.permission === 'granted' && document.hidden && row.severity !== 'audit_silent') {
    try {
      new Notification(row.title || 'Sổ Nông Nhàn TBSG', {
        body: row.message || '',
        icon: '/assets/logo.png',
        tag: row.event_code || 'tbsg-live'
      });
    } catch (_) {}
  }
}
window.handleIncomingRealtimeNotification = handleIncomingRealtimeNotification;

export async function readSingleNotification(id) {
  try {
    const item = _notificationsCache.find(n => n.id === id);
    if (item) {
      playNotificationSound(item.sound_profile || item.type);
    }
    await api(`/notifications/${id}/read`, { method: 'PUT' });
    loadNotifications();
  } catch (err) {
    console.warn('Lỗi đọc thông báo:', err);
  }
}
window.readSingleNotification = readSingleNotification;

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function ensureWebPushSubscribed() {
  try {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return false;
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return false;
    const vapidRes = await api('/notifications/vapid-public-key');
    if (!vapidRes || !vapidRes.configured || !vapidRes.publicKey) return false;
    const reg = await navigator.serviceWorker.ready;
    if (!reg || !reg.pushManager) return false;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidRes.publicKey)
      });
    }
    if (sub) {
      await api('/notifications/push-token', {
        method: 'POST',
        body: JSON.stringify({
          platform: 'web_push',
          subscription: sub.toJSON(),
          device_label: navigator.userAgent.slice(0, 80)
        })
      });
      return true;
    }
  } catch (_) {}
  return false;
}
window.ensureWebPushSubscribed = ensureWebPushSubscribed;

export function requestWebPushPermission() {
  if (!('Notification' in window)) {
    if (window.toast) window.toast('Trình duyệt của bạn không hỗ trợ thông báo màn hình.', 'warning');
    return;
  }

  Notification.requestPermission().then(async (permission) => {
    if (permission === 'granted') {
      playCheerfulChime();
      await ensureWebPushSubscribed();
      new Notification('🌱 Tân Bảo AgTech - Đã bật Thông báo Đẩy', {
        body: 'Bạn sẽ nhận được cảnh báo trực tiếp về Độ ẩm đất, Sâu bệnh và Dự báo thời tiết nông nghiệp!',
        icon: '/assets/logo.png'
      });
      if (window.toast) window.toast('🔔 Đã bật thông báo màn hình thiết bị thành công!', 'success');
    } else {
      if (window.toast) window.toast('Bạn đã từ chối quyền thông báo. Vui lòng cấp quyền trong cài đặt trình duyệt.', 'warning');
    }
  });
}
window.requestWebPushPermission = requestWebPushPermission;

window.addEventListener('DOMContentLoaded', () => {
  if (localStorage.getItem('pb_token')) {
    setTimeout(() => {
      loadNotifications();
      loadNotificationPreferences();
      ensureWebPushSubscribed();
    }, 1000);
  }
});
