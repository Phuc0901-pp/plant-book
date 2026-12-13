let _isUserChatOpen = false;
let _isActionMenuOpen = false;
let _userChatHistory = [];
let _isUserAiResponding = false;
const USER_MASCOT_POS_KEY = 'tanbao_mascot_pos_user';

function _getChibiIcon(name, size = 18) {
  if (typeof window !== 'undefined' && window.ChibiIcons && typeof window.ChibiIcons.get === 'function') {
    const svg = window.ChibiIcons.get(name, size);
    if (svg) return svg;
  }
  return '';
}

function _escapeChatHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function _formatAiChatMessageHtml(rawText) {
  if (!rawText) return '';

  function formatInline(text) {
    let html = _escapeChatHtml(text);
    html = html.replace(/\*\*(.+?)\*\*/g, '<strong style="color:#065f46;font-weight:700;">$1</strong>');
    html = html.replace(/\*([^*]+?)\*/g, '<em style="color:#0f172a;font-style:italic;">$1</em>');
    const emojiMap = [
      ['🏡', 'chibi-farm'],
      ['🌳', 'chibi-fertilize'],
      ['🩺', 'chibi-disease'],
      ['💰', 'chibi-cost'],
      ['📝', 'chibi-log'],
      ['📘', 'chibi-log'],
      ['🧮', 'chibi-calc'],
      ['🛡️', 'chibi-login'],
      ['💧', 'chibi-water'],
      ['🌿', 'chibi-fertilize'],
      ['🌱', 'chibi-bot'],
      ['📍', 'chibi-farm'],
      ['📦', 'chibi-cost'],
      ['💡', 'chibi-bot'],
      ['📡', 'chibi-iot']
    ];
    for (const [emo, chibiName] of emojiMap) {
      const iconHtml = _getChibiIcon(chibiName, 17);
      if (iconHtml) {
        html = html.split(emo).join(`<span style="display:inline-flex;vertical-align:-3px;margin-right:3px;">${iconHtml}</span>`);
      }
    }
    return html;
  }

  const normalized = String(rawText).replace(/\r\n/g, '\n');
  const blocks = normalized.split(/\n+\s*---\s*\n+/);
  const renderedBlocks = [];

  for (let i = 0; i < blocks.length; i++) {
    const lines = blocks[i].split('\n');
    const renderedLines = [];

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;

      const kpiMatch = trimmed.match(/^\[KPI:\s*(.+?)\]$/);
      if (kpiMatch) {
        const items = kpiMatch[1].split('|').map(s => s.trim()).filter(Boolean);
        const pillsHtml = items.map(item => {
          return `<span style="background:#ecfdf5; border:1px solid #6ee7b7; color:#065f46; font-size:11.5px; font-weight:800; padding:3px 9px; border-radius:8px; display:inline-flex; align-items:center;">${formatInline(item)}</span>`;
        }).join('');
        renderedLines.push(`<div style="display:flex; flex-wrap:wrap; gap:6px; margin:6px 0 8px 0;">${pillsHtml}</div>`);
        continue;
      }

      const bulletMatch = trimmed.match(/^[•\-]\s+(.*)$/);
      if (bulletMatch) {
        renderedLines.push(`<div style="background:#f8fafc; border:1px solid #e2e8f0; border-left:3px solid #10b981; border-radius:8px; padding:6px 10px; margin-top:5px; font-size:12.5px; line-height:1.45;">${formatInline(bulletMatch[1])}</div>`);
        continue;
      }

      const numMatch = trimmed.match(/^(\d+\.\s+.*)$/);
      if (numMatch) {
        renderedLines.push(`<div style="background:#f8fafc; border:1px solid #e2e8f0; border-left:3px solid #10b981; border-radius:8px; padding:6px 10px; margin-top:5px; font-size:12.5px; line-height:1.45;">${formatInline(numMatch[1])}</div>`);
        continue;
      }

      renderedLines.push(`<div style="margin-bottom:4px; font-size:13px; line-height:1.5;">${formatInline(trimmed)}</div>`);
    }

    if (renderedLines.length > 0) {
      const blockHtml = renderedLines.join('');
      const separator = (renderedBlocks.length > 0) ? '<hr style="border:none;border-top:1px dashed #cbd5e1;margin:8px 0;">' : '';
      renderedBlocks.push(`${separator}<div style="margin-bottom:8px;">${blockHtml}</div>`);
    }
  }

  return renderedBlocks.join('');
}

export function isUserLoggedIn() {
  const token = localStorage.getItem('pb_token');
  if (!token) return false;
  const loginPage = document.getElementById('login-page');
  if (loginPage && loginPage.style.display !== 'none' && getComputedStyle(loginPage).display !== 'none') {
    return false;
  }
  return true;
}

function attachMascotDraggable(container, storageKey) {
  let isDragging = false;
  let hasMoved = false;
  let startX = 0, startY = 0;
  let initialLeft = 0, initialTop = 0;

  try {
    const saved = localStorage.getItem(storageKey);
    if (saved) {
      const pos = JSON.parse(saved);
      if (typeof pos.left === 'number' && typeof pos.top === 'number') {
        const rect = container.getBoundingClientRect();
        const containerW = rect.width > 0 ? rect.width : 100;
        const containerH = rect.height > 0 ? rect.height : 115;
        const maxLeft = Math.max(4, window.innerWidth - containerW - 4);
        const maxTop = Math.max(4, window.innerHeight - containerH - 4);
        const clampedLeft = Math.min(Math.max(4, pos.left), maxLeft);
        const clampedTop = Math.min(Math.max(4, pos.top), maxTop);
        container.style.left = clampedLeft + 'px';
        container.style.top = clampedTop + 'px';
        container.style.right = 'auto';
        container.style.bottom = 'auto';
      }
    }
  } catch (_) {}

  function onPointerDown(e) {
    if (
      e.target.closest('#user-ai-chat-box') ||
      e.target.closest('#mascot-action-menu-box') ||
      e.target.closest('.u460') ||
      e.target.closest('input') ||
      e.target.closest('button') ||
      e.target.closest('textarea')
    ) {
      return;
    }

    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;

    const rect = container.getBoundingClientRect();
    startX = clientX;
    startY = clientY;
    initialLeft = rect.left;
    initialTop = rect.top;
    isDragging = true;
    hasMoved = false;

    window.addEventListener('mousemove', onPointerMove, { passive: false });
    window.addEventListener('mouseup', onPointerUp);
    window.addEventListener('touchmove', onPointerMove, { passive: false });
    window.addEventListener('touchend', onPointerUp);
    window.addEventListener('touchcancel', onPointerUp);
  }

  function onPointerMove(e) {
    if (!isDragging) return;

    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;

    const deltaX = clientX - startX;
    const deltaY = clientY - startY;

    if (!hasMoved && Math.hypot(deltaX, deltaY) > 6) {
      hasMoved = true;
      container.classList.add('is-dragging');
    }

    if (hasMoved) {
      if (e.cancelable) e.preventDefault();

      const newLeft = initialLeft + deltaX;
      const newTop = initialTop + deltaY;

      const rect = container.getBoundingClientRect();
      const containerW = rect.width > 0 ? rect.width : 100;
      const containerH = rect.height > 0 ? rect.height : 115;

      const maxLeft = Math.max(4, window.innerWidth - containerW - 4);
      const maxTop = Math.max(4, window.innerHeight - containerH - 4);

      const clampedLeft = Math.min(Math.max(4, newLeft), maxLeft);
      const clampedTop = Math.min(Math.max(4, newTop), maxTop);

      container.style.left = clampedLeft + 'px';
      container.style.top = clampedTop + 'px';
      container.style.right = 'auto';
      container.style.bottom = 'auto';
    }
  }

  function onPointerUp() {
    if (!isDragging) return;
    isDragging = false;
    container.classList.remove('is-dragging');

    window.removeEventListener('mousemove', onPointerMove);
    window.removeEventListener('mouseup', onPointerUp);
    window.removeEventListener('touchmove', onPointerMove);
    window.removeEventListener('touchend', onPointerUp);
    window.removeEventListener('touchcancel', onPointerUp);

    if (hasMoved) {
      const rect = container.getBoundingClientRect();
      try {
        localStorage.setItem(storageKey, JSON.stringify({ left: rect.left, top: rect.top }));
      } catch (_) {}

      window.__userMascotJustDragged = true;
      setTimeout(() => {
        window.__userMascotJustDragged = false;
      }, 150);
    }
  }

  container.addEventListener('mousedown', onPointerDown);
  container.addEventListener('touchstart', onPointerDown, { passive: true });

  window.addEventListener('resize', () => {
    const rect = container.getBoundingClientRect();
    const containerW = rect.width > 0 ? rect.width : 100;
    const containerH = rect.height > 0 ? rect.height : 115;

    const maxLeft = Math.max(4, window.innerWidth - containerW - 4);
    const maxTop = Math.max(4, window.innerHeight - containerH - 4);

    if (container.style.left && container.style.left !== 'auto') {
      const currentLeft = parseFloat(container.style.left) || rect.left;
      const currentTop = parseFloat(container.style.top) || rect.top;
      const clampedLeft = Math.min(Math.max(4, currentLeft), maxLeft);
      const clampedTop = Math.min(Math.max(4, currentTop), maxTop);
      container.style.left = clampedLeft + 'px';
      container.style.top = clampedTop + 'px';
    }
  });
}

function _adjustPopupPlacement(popupEl, containerEl) {
  if (!popupEl || !containerEl) return;
  const rect = containerEl.getBoundingClientRect();
  const isTopHalf = rect.top < window.innerHeight / 2;
  const isLeftHalf = rect.left < window.innerWidth / 2;

  if (isTopHalf) {
    popupEl.style.top = 'calc(100% + 10px)';
    popupEl.style.bottom = 'auto';
  } else {
    popupEl.style.bottom = 'calc(100% + 10px)';
    popupEl.style.top = 'auto';
  }

  if (isLeftHalf) {
    popupEl.style.left = '0px';
    popupEl.style.right = 'auto';
  } else {
    popupEl.style.right = '0px';
    popupEl.style.left = 'auto';
  }

  requestAnimationFrame(() => {
    const pRect = popupEl.getBoundingClientRect();
    if (pRect.left < 10) {
      popupEl.style.left = `${10 - rect.left}px`;
      popupEl.style.right = 'auto';
    } else if (pRect.right > window.innerWidth - 10) {
      popupEl.style.right = `${rect.right - window.innerWidth + 10}px`;
      popupEl.style.left = 'auto';
    }
  });
}

export function initChibiMascot() {
  let mascotContainer = document.getElementById('chibi-mascot-widget');
  if (!mascotContainer) {
    mascotContainer = document.createElement('div');
    mascotContainer.id = 'chibi-mascot-widget';
    mascotContainer.className = 'user-unified-mascot-container';
    document.body.appendChild(mascotContainer);
    attachMascotDraggable(mascotContainer, USER_MASCOT_POS_KEY);
  }

  const oldFab = document.getElementById('fab-btn');
  if (oldFab) {
    oldFab.style.display = 'none';
  }

  if (!document.getElementById('user-chibi-unified-style')) {
    const style = document.createElement('style');
    style.id = 'user-chibi-unified-style';
    style.textContent = `
      #fab-btn {
        display: none !important;
      }
      .user-unified-mascot-container {
        position: fixed;
        bottom: 24px;
        right: 24px;
        width: 100px;
        height: 115px;
        z-index: 9999;
        pointer-events: auto;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        user-select: none;
        touch-action: none;
      }
      .user-unified-mascot-container.is-dragging {
        cursor: grabbing !important;
        opacity: 0.92;
        transform: scale(1.06);
        transition: none !important;
      }
      .user-unified-mascot-container.is-dragging * {
        cursor: grabbing !important;
      }
      @media (max-width: 768px) {
        .user-unified-mascot-container:not([style*="left"]) {
          bottom: 80px;
          right: 16px;
        }
      }
      @keyframes mascot-hugging-pulse {
        0%, 100% { transform: translateY(0) scale(1); filter: drop-shadow(0 10px 18px rgba(16,185,129,0.3)); }
        50% { transform: translateY(-8px) scale(1.04); filter: drop-shadow(0 16px 26px rgba(16,185,129,0.5)); }
      }
      @keyframes leaf-gentle-sway {
        0%, 100% { transform: rotate(0deg); }
        50% { transform: rotate(14deg); }
      }
      @keyframes menu-pop-up {
        0% { transform: scale(0.85) translateY(14px); opacity: 0; }
        100% { transform: scale(1) translateY(0); opacity: 1; }
      }
      @keyframes chat-pop-in {
        0% { transform: scale(0.85) translateY(20px); opacity: 0; }
        100% { transform: scale(1) translateY(0); opacity: 1; }
      }
      .chibi-hugging-avatar {
        width: 100%;
        height: 100%;
        cursor: grab;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: transform 0.25s cubic-bezier(0.175, 0.885, 0.32, 1.275);
      }
      .chibi-hugging-avatar:hover {
        transform: scale(1.12) translateY(-4px) !important;
      }
      .chibi-action-item {
        transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
      }
      .chibi-action-item:hover {
        transform: translateY(-2px) scale(1.02);
        box-shadow: 0 8px 20px -4px rgba(16,185,129,0.25) !important;
      }
      .ai-user-prompt-pill {
        transition: all 0.2s ease;
      }
      .ai-user-prompt-pill:hover {
        background: #ecfdf5 !important;
        border-color: #10b981 !important;
        color: #047857 !important;
        transform: translateY(-1px);
      }
    `;
    document.head.appendChild(style);
  }

  document.addEventListener('click', (e) => {
    const widget = document.getElementById('chibi-mascot-widget');
    if (!widget) return;
    if (_isActionMenuOpen && !widget.contains(e.target)) {
      _isActionMenuOpen = false;
      renderMascot();
    }
  });

  const loginObserver = new MutationObserver(() => {
    renderMascot();
  });
  const loginPage = document.getElementById('login-page');
  const app = document.getElementById('app');
  if (loginPage) loginObserver.observe(loginPage, { attributes: true, attributeFilter: ['style', 'class'] });
  if (app) loginObserver.observe(app, { attributes: true, attributeFilter: ['style', 'class'] });

  renderMascot();
}

export function onMascotClick(e) {
  if (e) e.stopPropagation();
  if (window.__userMascotJustDragged) return;
  if (_isUserChatOpen) return;
  const container = document.getElementById('chibi-mascot-widget');
  if (container && container.__u460Controller) {
    container.__u460Controller.toggle();
    return;
  }
  _isActionMenuOpen = !_isActionMenuOpen;
  renderMascot();
}

export function toggleUserAiChat(e) {
  if (e) e.stopPropagation();
  if (window.__userMascotJustDragged) return;
  _isActionMenuOpen = false;
  _isUserChatOpen = !_isUserChatOpen;
  renderMascot();
  if (_isUserChatOpen) {
    setTimeout(() => {
      const input = document.getElementById('user-ai-chat-input');
      if (input) input.focus();
      const messagesBox = document.getElementById('user-ai-chat-messages');
      if (messagesBox) messagesBox.scrollTop = messagesBox.scrollHeight;
    }, 100);
  }
}

export function selectAction(actionType, e) {
  if (e) e.stopPropagation();
  _isActionMenuOpen = false;
  renderMascot();
  if (actionType === 'log') {
    if (typeof window.openCareModal === 'function') {
      window.openCareModal();
    }
  } else if (actionType === 'chat') {
    toggleUserAiChat();
  }
}

export function setMascotState(stateKey) {
  if (stateKey) renderMascot();
}

function _renderChibiHuggingPlusSVG() {
  return `
    <svg width="100" height="115" viewBox="0 0 100 115" fill="none" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <!-- 3D Body Lighting -->
        <radialGradient id="hugBodyGrad" cx="36%" cy="28%" r="72%">
          <stop offset="0%" stop-color="#86efac" />
          <stop offset="35%" stop-color="#34d399" />
          <stop offset="75%" stop-color="#10b981" />
          <stop offset="100%" stop-color="#047857" />
        </radialGradient>

        <!-- Soft Belly -->
        <radialGradient id="hugBellyGrad" cx="50%" cy="35%" r="65%">
          <stop offset="0%" stop-color="#ffffff" />
          <stop offset="60%" stop-color="#f0fdf4" />
          <stop offset="100%" stop-color="#dcfce7" />
        </radialGradient>

        <!-- Big Sparkling Anime Eyes -->
        <radialGradient id="hugEyeIris" cx="40%" cy="35%" r="60%">
          <stop offset="0%" stop-color="#38bdf8" />
          <stop offset="45%" stop-color="#0284c7" />
          <stop offset="85%" stop-color="#0f172a" />
        </radialGradient>

        <!-- Leaves -->
        <radialGradient id="hugLeafGrad" cx="30%" cy="25%" r="70%">
          <stop offset="0%" stop-color="#bbf7d0" />
          <stop offset="50%" stop-color="#4ade80" />
          <stop offset="100%" stop-color="#15803d" />
        </radialGradient>

        <!-- 3D Circular Green Plus Button Gradient -->
        <radialGradient id="hugPlusBtnGrad" cx="35%" cy="30%" r="75%">
          <stop offset="0%" stop-color="#34d399" />
          <stop offset="40%" stop-color="#10b981" />
          <stop offset="85%" stop-color="#059669" />
          <stop offset="100%" stop-color="#047857" />
        </radialGradient>
      </defs>

      <!-- 🌿 Sprout Leaves on Head -->
      <g style="transform-origin: 50px 24px; animation: leaf-gentle-sway 2s infinite ease-in-out;">
        <path d="M50 24 C46 10 32 8 36 18 C38 24 47 22 50 24Z" fill="url(#hugLeafGrad)" stroke="#15803d" stroke-width="1.2" />
        <path d="M50 24 C54 10 68 8 64 18 C62 24 53 22 50 24Z" fill="url(#hugLeafGrad)" stroke="#15803d" stroke-width="1.2" />
        <circle cx="50" cy="14" r="3" fill="#fef08a" />
      </g>

      <!-- 🍐 Chubby Sprout Body -->
      <path d="M50 22 C75 22 86 48 83 75 C80 96 66 105 50 105 C34 105 20 96 17 75 C14 48 25 22 50 22Z" fill="url(#hugBodyGrad)" stroke="#ffffff" stroke-width="2" />

      <!-- Soft Belly -->
      <ellipse cx="50" cy="74" rx="22" ry="18" fill="url(#hugBellyGrad)" opacity="0.9" />

      <!-- 👀 Big Anime Left Eye with Star Highlights -->
      <g transform="translate(36, 52)">
        <ellipse cx="0" cy="0" rx="7.5" ry="10" fill="#ffffff" stroke="#0f172a" stroke-width="1" />
        <ellipse cx="1" cy="1" rx="6.2" ry="8.5" fill="url(#hugEyeIris)" />
        <ellipse cx="1" cy="2" rx="3.8" ry="5.5" fill="#020617" />
        <circle cx="-1.8" cy="-2.5" r="2.8" fill="#ffffff" />
        <circle cx="2" cy="3" r="1.2" fill="#ffffff" />
        <path d="M-7 -7 Q0 -11 7 -7" stroke="#0f172a" stroke-width="2.2" stroke-linecap="round" fill="none" />
      </g>

      <!-- 👀 Big Anime Right Eye with Star Highlights -->
      <g transform="translate(64, 52)">
        <ellipse cx="0" cy="0" rx="7.5" ry="10" fill="#ffffff" stroke="#0f172a" stroke-width="1" />
        <ellipse cx="-1" cy="1" rx="6.2" ry="8.5" fill="url(#hugEyeIris)" />
        <ellipse cx="-1" cy="2" rx="3.8" ry="5.5" fill="#020617" />
        <circle cx="-2.8" cy="-2.5" r="2.8" fill="#ffffff" />
        <circle cx="1" cy="3" r="1.2" fill="#ffffff" />
        <path d="M-7 -7 Q0 -11 7 -7" stroke="#0f172a" stroke-width="2.2" stroke-linecap="round" fill="none" />
      </g>

      <!-- 🌸 Rosy Cheeks -->
      <ellipse cx="27" cy="62" rx="6" ry="3.5" fill="#fb7185" opacity="0.65" />
      <ellipse cx="73" cy="62" rx="6" ry="3.5" fill="#fb7185" opacity="0.65" />

      <!-- Cute Smiling Mouth -->
      <path d="M46 63 Q50 69 54 63" stroke="#0f172a" stroke-width="1.8" stroke-linecap="round" fill="#fda4af" />

      <!-- 🟢 THE 3D CIRCULAR PLUS BUTTON BEING HUGGED IN FRONT -->
      <g transform="translate(50, 84)">
        <circle cx="0" cy="4" r="26" fill="rgba(0,0,0,0.18)" />
        <circle cx="0" cy="0" r="26" fill="url(#hugPlusBtnGrad)" stroke="#ffffff" stroke-width="3" />
        <rect x="-3.5" y="-14" width="7" height="28" rx="3.5" fill="#ffffff" filter="drop-shadow(0 2px 4px rgba(0,0,0,0.2))" />
        <rect x="-14" y="-3.5" width="28" height="7" rx="3.5" fill="#ffffff" filter="drop-shadow(0 2px 4px rgba(0,0,0,0.2))" />
      </g>

      <!-- 🤗 Chubby Green Arms Hugging the Button Left & Right -->
      <g>
        <path d="M22 68 C15 76 18 88 28 88 C32 88 34 83 34 80" fill="#34d399" stroke="#047857" stroke-width="1.5" stroke-linecap="round" />
        <ellipse cx="28" cy="85" rx="5" ry="4" fill="#86efac" />
        <path d="M78 68 C85 76 82 88 72 88 C68 88 66 83 66 80" fill="#34d399" stroke="#047857" stroke-width="1.5" stroke-linecap="round" />
        <ellipse cx="72" cy="85" rx="5" ry="4" fill="#86efac" />
      </g>

      <!-- 🥾 Tiny Cute Boots -->
      <ellipse cx="38" cy="106" rx="7.5" ry="5" fill="#d97706" stroke="#78350f" stroke-width="1.2" />
      <ellipse cx="62" cy="106" rx="7.5" ry="5" fill="#d97706" stroke="#78350f" stroke-width="1.2" />
    </svg>
  `;
}

export function renderMascot() {
  const container = document.getElementById('chibi-mascot-widget');
  if (!container) return;

  if (!isUserLoggedIn()) {
    container.style.display = 'none';
    return;
  } else {
    container.style.display = 'block';
  }

  let innerHTML = '';

  if (_isUserChatOpen) {
    innerHTML = `
      <div id="user-ai-chat-box" onclick="event.stopPropagation()" style="
        position: absolute;
        width: 360px;
        max-width: calc(100vw - 28px);
        height: 500px;
        max-height: calc(100vh - 110px);
        background: #ffffff;
        border: 2px solid #10b981;
        border-radius: 20px;
        box-shadow: 0 20px 40px -10px rgba(0,0,0,0.3), 0 8px 16px rgba(16,185,129,0.15);
        display: flex;
        flex-direction: column;
        overflow: hidden;
        z-index: 10000;
        animation: chat-pop-in 0.25s cubic-bezier(0.175, 0.885, 0.32, 1.275);
      ">
        <!-- Chat Header -->
        <div style="background: linear-gradient(135deg, #065f46 0%, #047857 50%, #059669 100%); color: white; padding: 12px 16px; display: flex; align-items: center; justify-content: space-between;">
          <div style="display: flex; align-items: center; gap: 10px;">
            <div style="width: 36px; height: 36px; border-radius: 50%; background: #ffffff; display: flex; align-items: center; justify-content: center; overflow: hidden; border: 2px solid #a7f3d0;">
              ${_renderChibiHuggingPlusSVG()}
            </div>
            <div>
              <div style="font-size: 14.5px; font-weight: 800; display: flex; align-items: center; gap: 6px;">
                Bé Mầm AI AgTech
                <span style="background: #fbbf24; color: #78350f; font-size: 9.5px; font-weight: 900; padding: 1px 6px; border-radius: 8px;">GEMINI AI</span>
              </div>
              <div style="font-size: 11px; color: #a7f3d0; font-weight: 600;">Tư vấn canh tác, sâu bệnh & kỹ thuật vườn</div>
            </div>
          </div>
          <button onclick="toggleUserAiChat(event)" style="background: rgba(255,255,255,0.2); border: none; color: white; width: 28px; height: 28px; border-radius: 50%; cursor: pointer; font-size: 14px; display: flex; align-items: center; justify-content: center;">
            <i data-lucide="x" class="lucide-sm"></i>
          </button>
        </div>

        <!-- Chat Messages Container -->
        <div id="user-ai-chat-messages" style="flex: 1; padding: 14px; overflow-y: auto; display: flex; flex-direction: column; gap: 10px; background: #f8fafc;">
          <!-- Welcome Message -->
          <div style="display: flex; gap: 8px; align-items: flex-start;">
            <div style="width: 30px; height: 30px; border-radius: 50%; display: flex; align-items: center; justify-content: center; flex-shrink: 0;">${_getChibiIcon('chibi-bot', 30) || '🌱'}</div>
            <div style="background: #ffffff; border: 1px solid #e2e8f0; padding: 10px 14px; border-radius: 14px; font-size: 13px; line-height: 1.5; color: #1e293b; max-width: 85%; box-shadow: 0 2px 6px rgba(0,0,0,0.04);">
              Dạ chào Bác! Em là <strong style="color:#065f46;">Bé Mầm AI</strong>. Bác có thể hỏi em về số lượng vườn, cây trồng, sâu bệnh, liều lượng pha thuốc hay chi phí vật tư nhé!
            </div>
          </div>

          <!-- History Render -->
          ${_userChatHistory.map(item => `
            <div style="display: flex; gap: 8px; align-items: flex-start; justify-content: ${item.role === 'user' ? 'flex-end' : 'flex-start'};">
              ${item.role !== 'user' ? `<div style="width: 30px; height: 30px; border-radius: 50%; display: flex; align-items: center; justify-content: center; flex-shrink: 0;">${_getChibiIcon('chibi-bot', 30) || '🌱'}</div>` : ''}
              <div style="
                background: ${item.role === 'user' ? 'linear-gradient(135deg, #047857, #10b981)' : '#ffffff'};
                color: ${item.role === 'user' ? '#ffffff' : '#1e293b'};
                border: ${item.role === 'user' ? 'none' : '1px solid #e2e8f0'};
                padding: 10px 14px;
                border-radius: 14px;
                font-size: 13px;
                line-height: 1.55;
                max-width: 85%;
                box-shadow: 0 2px 6px rgba(0,0,0,0.04);
                white-space: ${item.role === 'user' ? 'pre-wrap' : 'normal'};
                word-break: break-word;
              ">${item.role === 'user' ? _escapeChatHtml(item.text) : `${_formatAiChatMessageHtml(item.text)}<div style="margin-top:8px; padding-top:5px; border-top:1px dashed #e2e8f0; display:flex; align-items:center; justify-content:space-between; font-size:10.5px; color:#64748b; font-weight:600;"><span>✓ Chuẩn ISO 26514${item.offline ? ' · Ngoại tuyến' : ''}</span><span>Bé Mầm AgTech Agent</span></div>`}</div>
            </div>
          `).join('')}

          ${!_isUserAiResponding && _userChatHistory.length > 0 && Array.isArray(_userChatHistory[_userChatHistory.length - 1]?.followUps) && _userChatHistory[_userChatHistory.length - 1].followUps.length > 0 ? `<div id="user-ai-followup-slot" class="pb-ai-followup-wrap"></div>` : ''}

          ${_isUserAiResponding ? `
            <div style="display: flex; gap: 8px; align-items: flex-start;">
              <div style="width: 30px; height: 30px; border-radius: 50%; display: flex; align-items: center; justify-content: center; flex-shrink: 0;">${_getChibiIcon('chibi-bot', 30) || '🌱'}</div>
              <div style="background: #ffffff; border: 1px solid #e2e8f0; padding: 10px 14px; border-radius: 14px; max-width: 85%; box-shadow: 0 2px 6px rgba(0,0,0,0.04);">
                <div id="user-ai-stream-status" class="pb-ai-status-pill"><span class="pb-ai-dot-pulse"></span><span>Bé Mầm đang tra cứu...</span></div>
                <div id="user-ai-stream-text" class="pb-ai-stream-body"><span class="pb-ai-stream-cursor"></span></div>
              </div>
            </div>
          ` : ''}
        </div>

        <!-- Suggested Prompt Chips (Chibi ISO Icons) -->
        <div style="padding: 6px 12px; background: #ffffff; border-top: 1px solid #f1f5f9; display: flex; gap: 6px; overflow-x: auto; white-space: nowrap;">
          <button class="ai-user-prompt-pill" onclick="sendUserPrompt('Tôi đang có những trang trại nào và trồng cây gì?')" style="background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 14px; padding: 4px 10px; font-size: 11.5px; font-weight: 700; color: #334155; cursor: pointer; display:inline-flex; align-items:center; gap:5px;">${_getChibiIcon('chibi-farm', 16)} Trang trại của tôi</button>
          <button class="ai-user-prompt-pill" onclick="sendUserPrompt('Tổng số cây trồng trong vườn và tình trạng sức khỏe hiện tại?')" style="background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 14px; padding: 4px 10px; font-size: 11.5px; font-weight: 700; color: #334155; cursor: pointer; display:inline-flex; align-items:center; gap:5px;">${_getChibiIcon('chibi-fertilize', 16)} Cây trồng</button>
          <button class="ai-user-prompt-pill" onclick="sendUserPrompt('Kiểm tra cảm biến IoT đất và hướng dẫn quét thẻ NFC định danh cây')" style="background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 14px; padding: 4px 10px; font-size: 11.5px; font-weight: 700; color: #334155; cursor: pointer; display:inline-flex; align-items:center; gap:5px;">${_getChibiIcon('chibi-iot', 16)} Cảm biến IoT &amp; NFC</button>
          <button class="ai-user-prompt-pill" onclick="sendUserPrompt('Nhật ký chăm sóc gần đây của vườn tôi')" style="background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 14px; padding: 4px 10px; font-size: 11.5px; font-weight: 700; color: #334155; cursor: pointer; display:inline-flex; align-items:center; gap:5px;">${_getChibiIcon('chibi-log', 16)} Nhật ký gần đây</button>
          <button class="ai-user-prompt-pill" onclick="sendUserPrompt('Tổng chi phí vật tư tôi đã dùng là bao nhiêu?')" style="background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 14px; padding: 4px 10px; font-size: 11.5px; font-weight: 700; color: #334155; cursor: pointer; display:inline-flex; align-items:center; gap:5px;">${_getChibiIcon('chibi-cost', 16)} Chi phí vật tư</button>
          <button class="ai-user-prompt-pill" onclick="sendUserPrompt('Cách xử lý khi cây bị vàng lá thối rễ')" style="background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 14px; padding: 4px 10px; font-size: 11.5px; font-weight: 700; color: #334155; cursor: pointer; display:inline-flex; align-items:center; gap:5px;">${_getChibiIcon('chibi-disease', 16)} Trị vàng lá</button>
        </div>

        <!-- Chat Input Bar -->
        <form onsubmit="handleUserAiSubmit(event)" style="padding: 10px 14px; background: #ffffff; border-top: 1px solid #e2e8f0; display: flex; gap: 8px; align-items: center;">
          <input type="text" id="user-ai-chat-input" placeholder="Hỏi Bé Mầm về cây trồng, sâu bệnh, chi phí..." autocomplete="off" style="flex: 1; border: 1.5px solid #cbd5e1; border-radius: 20px; padding: 9px 16px; font-size: 13px; outline: none; transition: border 0.2s;" onfocus="this.style.borderColor='#10b981'" onblur="this.style.borderColor='#cbd5e1'">
          <button type="submit" style="background: #10b981; color: white; border: none; width: 38px; height: 38px; border-radius: 50%; cursor: pointer; display: flex; align-items: center; justify-content: center; font-size: 14px; box-shadow: 0 4px 10px rgba(16,185,129,0.3);">
            <i data-lucide="send" class="lucide-sm"></i>
          </button>
        </form>
      </div>

      <!-- Avatar Anchor -->
      <div onclick="onMascotClick(event)" class="chibi-hugging-avatar" title="Bấm vào để mở menu hoặc KÉO THẢ di chuyển Bé Mầm!" style="animation: mascot-hugging-pulse 2.5s infinite ease-in-out;">
        ${_renderChibiHuggingPlusSVG()}
      </div>
    `;
  } else if (_isActionMenuOpen) {
    innerHTML = `
      <div id="mascot-action-menu-box" onclick="event.stopPropagation()" style="
        position: absolute;
        width: 290px;
        max-width: calc(100vw - 28px);
        background: #ffffff;
        border: 2.5px solid #10b981;
        border-radius: 20px;
        padding: 14px;
        box-shadow: 0 20px 40px -6px rgba(0,0,0,0.3), 0 8px 16px rgba(16,185,129,0.2);
        display: flex;
        flex-direction: column;
        gap: 10px;
        z-index: 10000;
        animation: menu-pop-up 0.22s cubic-bezier(0.175, 0.885, 0.32, 1.275);
      ">
        <div style="font-size: 12px; font-weight: 800; color: #047857; text-transform: uppercase; letter-spacing: 0.5px; display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid #f1f5f9; padding-bottom: 8px;">
          <span style="display:inline-flex;align-items:center;gap:6px;">${_getChibiIcon('chibi-bot', 20)} BÉ MẦM AGTECH</span>
          <span style="background: #ecfdf5; color: #10b981; font-size: 10px; padding: 2px 8px; border-radius: 8px; font-weight: 800;">Chọn thao tác</span>
        </div>

        <!-- Option 1: Ghi nhật ký chăm sóc -->
        <div onclick="selectAction('log', event)" class="chibi-action-item" style="
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 12px 14px;
          background: linear-gradient(135deg, #f0fdf4 0%, #ecfdf5 100%);
          border: 1.5px solid #86efac;
          border-radius: 14px;
          cursor: pointer;
        ">
          <div style="width: 40px; height: 40px; border-radius: 12px; background: #ffffff; border: 1px solid #bbf7d0; display: flex; align-items: center; justify-content: center; flex-shrink: 0; box-shadow: 0 4px 10px rgba(16,185,129,0.2);">
            ${_getChibiIcon('chibi-log', 30) || '<i data-lucide="edit" class="lucide-sm"></i>'}
          </div>
          <div>
            <div style="font-size: 14px; font-weight: 800; color: #065f46;">Ghi nhật ký chăm sóc</div>
            <div style="font-size: 11px; color: #475569; font-weight: 600;">Tưới nước, bón phân, xịt thuốc</div>
          </div>
        </div>

        <!-- Option 2: Bé Mầm tư vấn & hỏi đáp (Gemini AI) -->
        <div onclick="selectAction('chat', event)" class="chibi-action-item" style="
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 12px 14px;
          background: linear-gradient(135deg, #f0f9ff 0%, #e0f2fe 100%);
          border: 1.5px solid #7dd3fc;
          border-radius: 14px;
          cursor: pointer;
        ">
          <div style="width: 40px; height: 40px; border-radius: 12px; background: #ffffff; border: 1px solid #bae6fd; display: flex; align-items: center; justify-content: center; flex-shrink: 0; box-shadow: 0 4px 10px rgba(2,132,199,0.2);">
            ${_getChibiIcon('chibi-bot', 30) || '<i data-lucide="sparkles" class="lucide-sm"></i>'}
          </div>
          <div>
            <div style="font-size: 14px; font-weight: 800; color: #075985;">Bé Mầm tư vấn & hỏi đáp</div>
            <div style="font-size: 11px; color: #475569; font-weight: 600;">Hỏi sâu bệnh, thời tiết & chi phí AI</div>
          </div>
        </div>
      </div>

      <!-- Avatar Anchor -->
      <div onclick="onMascotClick(event)" class="chibi-hugging-avatar" title="Bấm vào để mở menu hoặc KÉO THẢ di chuyển Bé Mầm!" style="animation: mascot-hugging-pulse 2.5s infinite ease-in-out;">
        ${_renderChibiHuggingPlusSVG()}
      </div>
    `;
  } else {
    innerHTML = `
      <div onclick="onMascotClick(event)" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();onMascotClick(event);}" tabindex="0" role="button" class="chibi-hugging-avatar" title="Bấm vào để mở menu hoặc KÉO THẢ di chuyển Bé Mầm!" style="animation: mascot-hugging-pulse 2.5s infinite ease-in-out;">
        ${_renderChibiHuggingPlusSVG()}
      </div>
    `;
  }

  if (container.__u460Controller) {
    container.__u460Controller.destroy();
  }

  container.innerHTML = innerHTML;

  if (!_isUserChatOpen && !_isActionMenuOpen && window.U460MascotMenu) {
    window.U460MascotMenu.mount(container, {
      triggerSelector: '.chibi-hugging-avatar',
      actions: [
        {
          icon: 'log',
          label: 'Ghi nhật ký chăm sóc',
          onClick: () => selectAction('log')
        },
        {
          icon: 'chat',
          label: 'Hỏi đáp Bé Mầm AI',
          onClick: () => selectAction('chat')
        },
        {
          icon: 'farm',
          label: 'Trang trại & Cây trồng',
          onClick: () => {
            if (typeof window.showPage === 'function') window.showPage('myplants');
          }
        },
        {
          icon: 'supply',
          label: 'Kho vật tư',
          onClick: () => {
            if (typeof window.showPage === 'function') window.showPage('supplies');
          }
        }
      ]
    });
  }

  if (_isActionMenuOpen) {
    const menuEl = document.getElementById('mascot-action-menu-box');
    _adjustPopupPlacement(menuEl, container);
  } else if (_isUserChatOpen) {
    const chatEl = document.getElementById('user-ai-chat-box');
    _adjustPopupPlacement(chatEl, container);
    const slotEl = document.getElementById('user-ai-followup-slot');
    const lastMsg = _userChatHistory[_userChatHistory.length - 1];
    if (slotEl && lastMsg && Array.isArray(lastMsg.followUps) && window.BeMamStreamUI) {
      window.BeMamStreamUI.renderFollowUpChips(slotEl, lastMsg.followUps, (q) => sendUserPrompt(q));
    }
  }
}

export async function sendUserPrompt(promptText) {
  const input = document.getElementById('user-ai-chat-input');
  if (input) input.value = promptText;
  await handleUserAiSubmit();
}

export async function handleUserAiSubmit(e) {
  if (e) e.preventDefault();
  const input = document.getElementById('user-ai-chat-input');
  if (!input) return;
  const userText = input.value.trim();
  if (!userText || _isUserAiResponding) return;

  _userChatHistory.push({ role: 'user', text: userText });
  input.value = '';
  _isUserAiResponding = true;
  renderMascot();

  try {
    let finalData = null;
    if (window.BeMamStreamUI && typeof window.BeMamStreamUI.streamChat === 'function') {
      let pendingRaf = 0;
      let latestText = '';
      finalData = await window.BeMamStreamUI.streamChat({
        message: userText,
        history: _userChatHistory.slice(-8),
        userRole: 'user',
        onStatus: (label) => {
          const stEl = document.getElementById('user-ai-stream-status');
          const txtNode = stEl && stEl.querySelector('span:last-child');
          if (txtNode) txtNode.textContent = label;
        },
        onDelta: (_chunk, accum) => {
          latestText = accum;
          if (!pendingRaf) {
            pendingRaf = requestAnimationFrame(() => {
              pendingRaf = 0;
              const bodyEl = document.getElementById('user-ai-stream-text');
              if (bodyEl) {
                bodyEl.innerHTML = `${_formatAiChatMessageHtml(latestText)}<span class="pb-ai-stream-cursor"></span>`;
              }
              const box = document.getElementById('user-ai-chat-messages');
              if (box) box.scrollTop = box.scrollHeight;
            });
          }
        }
      });
    } else {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('pb_token') || ''}`
        },
        body: JSON.stringify({
          message: userText,
          history: _userChatHistory.slice(-8),
          userRole: 'user'
        })
      });
      finalData = await res.json();
    }

    const botReply = (finalData && finalData.reply) || 'Dạ, Bé Mầm đã nhận được thông tin!';
    _userChatHistory.push({
      role: 'model',
      text: botReply,
      followUps: (finalData && finalData.followUpSuggestions) || [],
      offline: Boolean(finalData && finalData.offlineMode)
    });
  } catch (err) {
    _userChatHistory.push({ role: 'model', text: 'Dạ, có gián đoạn kết nối tới máy chủ AI. Bé Mầm vẫn đang đồng hành cùng vườn cây của bác ạ! 🌱' });
  } finally {
    _isUserAiResponding = false;
    renderMascot();
    setTimeout(() => {
      const messagesBox = document.getElementById('user-ai-chat-messages');
      if (messagesBox) messagesBox.scrollTop = messagesBox.scrollHeight;
    }, 50);
  }
}

window.renderMascot = renderMascot;
window.onMascotClick = onMascotClick;
window.selectAction = selectAction;
window.toggleUserAiChat = toggleUserAiChat;
window.initChibiMascot = initChibiMascot;
window.sendUserPrompt = sendUserPrompt;
window.handleUserAiSubmit = handleUserAiSubmit;
window.setMascotState = setMascotState;
window.isUserLoggedIn = isUserLoggedIn;
