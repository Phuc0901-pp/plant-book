let _isChatOpen = false;
let _chatHistory = [];
let _isAiResponding = false;
const ADMIN_MASCOT_POS_KEY = 'tanbao_mascot_pos_admin';

function _getAdminChibiIcon(name, size = 18) {
  if (typeof window !== 'undefined' && window.ChibiIcons && typeof window.ChibiIcons.get === 'function') {
    const svg = window.ChibiIcons.get(name, size);
    if (svg) return svg;
  }
  return '';
}

function _escapeAdminChatHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function _formatAdminAiChatHtml(rawText) {
  if (!rawText) return '';

  function formatInline(text) {
    let html = _escapeAdminChatHtml(text);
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
      const iconHtml = _getAdminChibiIcon(chibiName, 17);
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

function isAdminLoggedIn() {
  const token = localStorage.getItem('pb_token');
  if (!token) return false;
  const loginPage = document.getElementById('login-page');
  if (loginPage && loginPage.style.display !== 'none' && getComputedStyle(loginPage).display !== 'none') {
    return false;
  }
  return true;
}

function attachAdminMascotDraggable(container, storageKey) {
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
        const containerW = rect.width > 0 ? rect.width : 105;
        const containerH = rect.height > 0 ? rect.height : 120;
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
      e.target.closest('#admin-ai-chat-box') ||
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

    if (!hasMoved && Math.hypot(deltaX, deltaY) > 5) {
      hasMoved = true;
      container.classList.add('is-dragging');
    }

    if (hasMoved) {
      if (e.cancelable) e.preventDefault();

      const newLeft = initialLeft + deltaX;
      const newTop = initialTop + deltaY;

      const rect = container.getBoundingClientRect();
      const containerW = rect.width > 0 ? rect.width : 105;
      const containerH = rect.height > 0 ? rect.height : 120;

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

      window.__adminMascotJustDragged = true;
      setTimeout(() => {
        window.__adminMascotJustDragged = false;
      }, 150);
    }
  }

  container.addEventListener('mousedown', onPointerDown);
  container.addEventListener('touchstart', onPointerDown, { passive: true });

  window.addEventListener('resize', () => {
    const rect = container.getBoundingClientRect();
    const containerW = rect.width > 0 ? rect.width : 105;
    const containerH = rect.height > 0 ? rect.height : 120;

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

function initAdminChibiMascot() {
  let mascotContainer = document.getElementById('admin-chibi-mascot-widget');
  if (!mascotContainer) {
    mascotContainer = document.createElement('div');
    mascotContainer.id = 'admin-chibi-mascot-widget';
    mascotContainer.className = 'admin-unified-mascot-container';
    document.body.appendChild(mascotContainer);
    attachAdminMascotDraggable(mascotContainer, ADMIN_MASCOT_POS_KEY);
  }

  if (!document.getElementById('admin-chibi-clean-style')) {
    const style = document.createElement('style');
    style.id = 'admin-chibi-clean-style';
    style.textContent = `
      .admin-unified-mascot-container {
        position: fixed;
        bottom: 24px;
        right: 24px;
        width: 105px;
        height: 120px;
        z-index: 9999;
        pointer-events: auto;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        user-select: none;
        touch-action: none;
      }
      .admin-unified-mascot-container.is-dragging {
        cursor: grabbing !important;
        opacity: 0.92;
        transform: scale(1.06);
        transition: none !important;
      }
      .admin-unified-mascot-container.is-dragging * {
        cursor: grabbing !important;
      }
      @media (max-width: 768px) {
        .admin-unified-mascot-container:not([style*="left"]) {
          bottom: 20px;
          right: 16px;
        }
      }
      @keyframes mascot-float-bounce {
        0%, 100% { transform: translateY(0) rotate(0deg); }
        50% { transform: translateY(-10px) rotate(2.5deg); }
      }
      @keyframes leaf-gentle-sway {
        0%, 100% { transform: rotate(0deg); }
        50% { transform: rotate(14deg); }
      }
      @keyframes chat-pop-in {
        0% { transform: scale(0.85) translateY(20px); opacity: 0; }
        100% { transform: scale(1) translateY(0); opacity: 1; }
      }
      .admin-clean-avatar {
        width: 100%;
        height: 100%;
        cursor: grab;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: transform 0.25s cubic-bezier(0.175, 0.885, 0.32, 1.275);
      }
      .admin-clean-avatar:hover {
        transform: scale(1.15) translateY(-8px) !important;
      }
      .ai-chat-prompt-pill {
        transition: all 0.2s ease;
      }
      .ai-chat-prompt-pill:hover {
        background: #e0f2fe !important;
        border-color: #0284c7 !important;
        color: #0369a1 !important;
        transform: translateY(-1px);
      }
    `;
    document.head.appendChild(style);
  }

  const loginObserver = new MutationObserver(() => {
    renderAdminMascot();
  });
  const loginPage = document.getElementById('login-page');
  const app = document.getElementById('app');
  if (loginPage) loginObserver.observe(loginPage, { attributes: true, attributeFilter: ['style', 'class'] });
  if (app) loginObserver.observe(app, { attributes: true, attributeFilter: ['style', 'class'] });

  renderAdminMascot();
}

function onAdminMascotClick(e) {
  if (e) e.stopPropagation();
  if (window.__adminMascotJustDragged) return;
  if (_isChatOpen) {
    toggleAdminAiChat(e);
    return;
  }
  const container = document.getElementById('admin-chibi-mascot-widget');
  if (container && container.__u460Controller) {
    container.__u460Controller.toggle();
    return;
  }
  toggleAdminAiChat(e);
}

function toggleAdminAiChat(e) {
  if (e) e.stopPropagation();
  if (window.__adminMascotJustDragged) return;
  _isChatOpen = !_isChatOpen;
  renderAdminMascot();
  if (_isChatOpen) {
    setTimeout(() => {
      const input = document.getElementById('admin-ai-chat-input');
      if (input) input.focus();
      const messagesBox = document.getElementById('admin-ai-chat-messages');
      if (messagesBox) messagesBox.scrollTop = messagesBox.scrollHeight;
    }, 100);
  }
}

function _renderCleanAnimeMascotSVG() {
  return `
    <svg width="105" height="120" viewBox="0 0 120 135" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter: drop-shadow(0 12px 22px rgba(0,0,0,0.25));">
      <defs>
        <radialGradient id="cleanBodyLight" cx="38%" cy="28%" r="70%">
          <stop offset="0%" stop-color="#86efac" />
          <stop offset="35%" stop-color="#34d399" />
          <stop offset="75%" stop-color="#10b981" />
          <stop offset="100%" stop-color="#047857" />
        </radialGradient>
        <radialGradient id="cleanBellyLight" cx="50%" cy="35%" r="65%">
          <stop offset="0%" stop-color="#ffffff" />
          <stop offset="60%" stop-color="#f0fdf4" />
          <stop offset="100%" stop-color="#dcfce7" />
        </radialGradient>
        <radialGradient id="cleanEyeIris" cx="40%" cy="35%" r="60%">
          <stop offset="0%" stop-color="#38bdf8" />
          <stop offset="45%" stop-color="#0284c7" />
          <stop offset="85%" stop-color="#0f172a" />
        </radialGradient>
        <radialGradient id="cleanLeafLight" cx="30%" cy="25%" r="70%">
          <stop offset="0%" stop-color="#bbf7d0" />
          <stop offset="50%" stop-color="#4ade80" />
          <stop offset="100%" stop-color="#15803d" />
        </radialGradient>
      </defs>

      <!-- Sprout Leaves on Head with Physics Sway -->
      <g style="transform-origin: 60px 32px; animation: leaf-gentle-sway 2s infinite ease-in-out;">
        <path d="M60 30 C56 12 38 10 42 22 C45 30 56 28 60 30Z" fill="url(#cleanLeafLight)" stroke="#15803d" stroke-width="1.2" />
        <path d="M60 30 C64 12 82 10 78 22 C75 30 64 28 60 30Z" fill="url(#cleanLeafLight)" stroke="#15803d" stroke-width="1.2" />
        <circle cx="60" cy="18" r="3.5" fill="#fef08a" />
      </g>

      <!-- Chubby Pear-shaped Sprout Body -->
      <path d="M60 28 C90 28 102 60 98 90 C95 116 78 126 60 126 C42 126 25 116 22 90 C18 60 30 28 60 28Z" fill="url(#cleanBodyLight)" stroke="#ffffff" stroke-width="2.5" />

      <!-- Soft Belly -->
      <ellipse cx="60" cy="94" rx="26" ry="22" fill="url(#cleanBellyLight)" opacity="0.9" />

      <!-- Big Sparkling Anime Left Eye -->
      <g transform="translate(42, 66)">
        <ellipse cx="0" cy="0" rx="9" ry="12" fill="#ffffff" stroke="#0f172a" stroke-width="1.2" />
        <ellipse cx="1" cy="1" rx="7.5" ry="10" fill="url(#cleanEyeIris)" />
        <ellipse cx="1" cy="2" rx="4.5" ry="6.5" fill="#020617" />
        <circle cx="-2" cy="-3" r="3.5" fill="#ffffff" />
        <circle cx="2.5" cy="4" r="1.5" fill="#ffffff" />
        <path d="M-9 -8 Q0 -14 9 -8" stroke="#0f172a" stroke-width="2.5" stroke-linecap="round" fill="none" />
      </g>

      <!-- Big Sparkling Anime Right Eye -->
      <g transform="translate(78, 66)">
        <ellipse cx="0" cy="0" rx="9" ry="12" fill="#ffffff" stroke="#0f172a" stroke-width="1.2" />
        <ellipse cx="-1" cy="1" rx="7.5" ry="10" fill="url(#cleanEyeIris)" />
        <ellipse cx="-1" cy="2" rx="4.5" ry="6.5" fill="#020617" />
        <circle cx="-3.5" cy="-3" r="3.5" fill="#ffffff" />
        <circle cx="1" cy="4" r="1.5" fill="#ffffff" />
        <path d="M-9 -8 Q0 -14 9 -8" stroke="#0f172a" stroke-width="2.5" stroke-linecap="round" fill="none" />
      </g>

      <!-- Soft Rosy Cheeks -->
      <ellipse cx="32" cy="80" rx="7" ry="4" fill="#fb7185" opacity="0.6" />
      <ellipse cx="88" cy="80" rx="7" ry="4" fill="#fb7185" opacity="0.6" />

      <!-- Cute Smiling Mouth -->
      <path d="M55 80 Q60 88 65 80" stroke="#0f172a" stroke-width="2.2" stroke-linecap="round" fill="#fda4af" />

      <!-- High-tech HUD Visor -->
      <rect x="28" y="58" width="28" height="16" rx="5" fill="rgba(14,165,233,0.18)" stroke="#38bdf8" stroke-width="1.5" />
      <rect x="64" y="58" width="28" height="16" rx="5" fill="rgba(14,165,233,0.18)" stroke="#38bdf8" stroke-width="1.5" />
      <line x1="56" y1="66" x2="64" y2="66" stroke="#38bdf8" stroke-width="2" />

      <!-- Tiny Cute Hands -->
      <circle cx="26" cy="94" r="6.5" fill="#34d399" stroke="#059669" stroke-width="1.2" />
      <circle cx="94" cy="94" r="6.5" fill="#34d399" stroke="#059669" stroke-width="1.2" />

      <!-- Tiny Cute Boots -->
      <ellipse cx="48" cy="126" rx="8" ry="5.5" fill="#0f172a" stroke="#ffffff" stroke-width="1.2" />
      <ellipse cx="72" cy="126" rx="8" ry="5.5" fill="#0f172a" stroke="#ffffff" stroke-width="1.2" />
    </svg>
  `;
}

function renderAdminMascot() {
  const container = document.getElementById('admin-chibi-mascot-widget');
  if (!container) return;

  if (!isAdminLoggedIn()) {
    container.style.display = 'none';
    return;
  } else {
    container.style.display = 'block';
  }

  let innerHTML = '';

  if (_isChatOpen) {
    innerHTML = `
      <div id="admin-ai-chat-box" onclick="event.stopPropagation()" style="
        position: absolute;
        width: 380px;
        max-width: calc(100vw - 28px);
        height: 520px;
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
              ${_renderCleanAnimeMascotSVG()}
            </div>
            <div>
              <div style="font-size: 14.5px; font-weight: 800; display: flex; align-items: center; gap: 6px;">
                Bé Mầm AI AgTech
                <span style="background: #fbbf24; color: #78350f; font-size: 9.5px; font-weight: 900; padding: 1px 6px; border-radius: 8px;">GEMINI AI</span>
              </div>
              <div style="font-size: 11px; color: #a7f3d0; font-weight: 600;">Hỏi đáp mọi kiến thức & quản trị trang trại</div>
            </div>
          </div>
          <button onclick="toggleAdminAiChat(event)" style="background: rgba(255,255,255,0.2); border: none; color: white; width: 28px; height: 28px; border-radius: 50%; cursor: pointer; font-size: 14px; display: flex; align-items: center; justify-content: center;">
            <i data-lucide="x" class="lucide-sm"></i>
          </button>
        </div>

        <!-- Chat Messages Container -->
        <div id="admin-ai-chat-messages" style="flex: 1; padding: 14px; overflow-y: auto; display: flex; flex-direction: column; gap: 10px; background: #f8fafc;">
          <!-- Welcome Message -->
          <div style="display: flex; gap: 8px; align-items: flex-start;">
            <div style="width: 30px; height: 30px; border-radius: 50%; display: flex; align-items: center; justify-content: center; flex-shrink: 0;">${_getAdminChibiIcon('chibi-bot', 30) || '🌱'}</div>
            <div style="background: #ffffff; border: 1px solid #e2e8f0; padding: 10px 14px; border-radius: 14px; font-size: 13px; line-height: 1.5; color: #1e293b; max-width: 85%; box-shadow: 0 2px 6px rgba(0,0,0,0.04);">
              Xin chào Admin! Em là <strong style="color:#065f46;">Bé Mầm AI Agent</strong>. Admin có thể hỏi em về danh mục trang trại, sức khỏe cây trồng, cảm biến IoT hay chi phí vật tư ạ!
            </div>
          </div>

          <!-- History Render -->
          ${_chatHistory.map(item => `
            <div style="display: flex; gap: 8px; align-items: flex-start; justify-content: ${item.role === 'user' ? 'flex-end' : 'flex-start'};">
              ${item.role !== 'user' ? `<div style="width: 30px; height: 30px; border-radius: 50%; display: flex; align-items: center; justify-content: center; flex-shrink: 0;">${_getAdminChibiIcon('chibi-bot', 30) || '🌱'}</div>` : ''}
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
              ">${item.role === 'user' ? _escapeAdminChatHtml(item.text) : `${_formatAdminAiChatHtml(item.text)}<div style="margin-top:8px; padding-top:5px; border-top:1px dashed #e2e8f0; display:flex; align-items:center; justify-content:space-between; font-size:10.5px; color:#64748b; font-weight:600;"><span>✓ Chuẩn ISO 26514${item.offline ? ' · Ngoại tuyến' : ''}</span><span>Bé Mầm AgTech Agent</span></div>`}</div>
            </div>
          `).join('')}

          ${!_isAiResponding && _chatHistory.length > 0 && Array.isArray(_chatHistory[_chatHistory.length - 1]?.followUps) && _chatHistory[_chatHistory.length - 1].followUps.length > 0 ? `<div id="admin-ai-followup-slot" class="pb-ai-followup-wrap"></div>` : ''}

          ${_isAiResponding ? `
            <div style="display: flex; gap: 8px; align-items: flex-start;">
              <div style="width: 30px; height: 30px; border-radius: 50%; display: flex; align-items: center; justify-content: center; flex-shrink: 0;">${_getAdminChibiIcon('chibi-bot', 30) || '🌱'}</div>
              <div style="background: #ffffff; border: 1px solid #e2e8f0; padding: 10px 14px; border-radius: 14px; max-width: 85%; box-shadow: 0 2px 6px rgba(0,0,0,0.04);">
                <div id="admin-ai-stream-status" class="pb-ai-status-pill"><span class="pb-ai-dot-pulse"></span><span>Bé Mầm đang tra cứu...</span></div>
                <div id="admin-ai-stream-text" class="pb-ai-stream-body"><span class="pb-ai-stream-cursor"></span></div>
              </div>
            </div>
          ` : ''}
        </div>

        <!-- Suggested Prompt Chips (Chibi ISO Icons) -->
        <div style="padding: 6px 12px; background: #ffffff; border-top: 1px solid #f1f5f9; display: flex; gap: 6px; overflow-x: auto; white-space: nowrap;">
          <button class="ai-chat-prompt-pill" onclick="sendAdminPrompt('Tôi đang quản lý bao nhiêu trang trại và bao nhiêu cây?')" style="background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 14px; padding: 4px 10px; font-size: 11.5px; font-weight: 700; color: #334155; cursor: pointer; display:inline-flex; align-items:center; gap:5px;">${_getAdminChibiIcon('chibi-farm', 16)} Danh mục vườn</button>
          <button class="ai-chat-prompt-pill" onclick="sendAdminPrompt('Tổng số cây trồng toàn hệ thống và tình trạng sinh trưởng')" style="background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 14px; padding: 4px 10px; font-size: 11.5px; font-weight: 700; color: #334155; cursor: pointer; display:inline-flex; align-items:center; gap:5px;">${_getAdminChibiIcon('chibi-fertilize', 16)} Thống kê cây trồng</button>
          <button class="ai-chat-prompt-pill" onclick="sendAdminPrompt('Kiểm tra trạng thái cảm biến IoT đất và hướng dẫn quét thẻ NFC')" style="background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 14px; padding: 4px 10px; font-size: 11.5px; font-weight: 700; color: #334155; cursor: pointer; display:inline-flex; align-items:center; gap:5px;">${_getAdminChibiIcon('chibi-iot', 16)} Cảm biến IoT &amp; NFC</button>
          <button class="ai-chat-prompt-pill" onclick="sendAdminPrompt('Gợi ý xử lý các cây đang ủ bệnh')" style="background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 14px; padding: 4px 10px; font-size: 11.5px; font-weight: 700; color: #334155; cursor: pointer; display:inline-flex; align-items:center; gap:5px;">${_getAdminChibiIcon('chibi-disease', 16)} Cây bệnh</button>
          <button class="ai-chat-prompt-pill" onclick="sendAdminPrompt('Tổng chi phí vật tư toàn hệ thống là bao nhiêu?')" style="background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 14px; padding: 4px 10px; font-size: 11.5px; font-weight: 700; color: #334155; cursor: pointer; display:inline-flex; align-items:center; gap:5px;">${_getAdminChibiIcon('chibi-cost', 16)} Chi phí vật tư</button>
          <button class="ai-chat-prompt-pill" onclick="sendAdminPrompt('Trích xuất nhật ký canh tác thực địa gần nhất của hệ thống')" style="background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 14px; padding: 4px 10px; font-size: 11.5px; font-weight: 700; color: #334155; cursor: pointer; display:inline-flex; align-items:center; gap:5px;">${_getAdminChibiIcon('chibi-log', 16)} Nhật ký canh tác</button>
        </div>

        <!-- Chat Input Bar -->
        <form onsubmit="handleAdminAiSubmit(event)" style="padding: 10px 14px; background: #ffffff; border-top: 1px solid #e2e8f0; display: flex; gap: 8px; align-items: center;">
          <input type="text" id="admin-ai-chat-input" placeholder="Nhập câu hỏi bất kỳ cho Bé Mầm AI..." autocomplete="off" style="flex: 1; border: 1.5px solid #cbd5e1; border-radius: 20px; padding: 9px 16px; font-size: 13px; outline: none; transition: border 0.2s;" onfocus="this.style.borderColor='#10b981'" onblur="this.style.borderColor='#cbd5e1'">
          <button type="submit" style="background: #10b981; color: white; border: none; width: 38px; height: 38px; border-radius: 50%; cursor: pointer; display: flex; align-items: center; justify-content: center; font-size: 14px; box-shadow: 0 4px 10px rgba(16,185,129,0.3);">
            <i data-lucide="send" class="lucide-sm"></i>
          </button>
        </form>
      </div>

      <!-- Avatar Anchor -->
      <div onclick="toggleAdminAiChat(event)" class="admin-clean-avatar" title="Nhấn vào để chat hoặc KÉO THẢ di chuyển Bé Mầm!" style="animation: mascot-float-bounce 2.5s infinite ease-in-out;">
        ${_renderCleanAnimeMascotSVG()}
      </div>
    `;
  } else {
    innerHTML = `
      <div onclick="onAdminMascotClick(event)" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();onAdminMascotClick(event);}" tabindex="0" role="button" class="admin-clean-avatar" title="Nhấn vào để mở menu Bé Mầm hoặc KÉO THẢ di chuyển!" style="animation: mascot-float-bounce 2.5s infinite ease-in-out;">
        ${_renderCleanAnimeMascotSVG()}
      </div>
    `;
  }

  if (container.__u460Controller) {
    container.__u460Controller.destroy();
  }

  container.innerHTML = innerHTML;

  if (!_isChatOpen && window.U460MascotMenu) {
    window.U460MascotMenu.mount(container, {
      triggerSelector: '.admin-clean-avatar',
      actions: [
        {
          icon: 'chat',
          label: 'Hỏi đáp Bé Mầm AI',
          onClick: () => toggleAdminAiChat()
        },
        {
          icon: 'dashboard',
          label: 'Tổng quan hệ thống',
          onClick: () => {
            if (typeof window.showPage === 'function') window.showPage('dashboard');
          }
        },
        {
          icon: 'database',
          label: 'Cơ sở dữ liệu',
          onClick: () => {
            if (typeof window.showPage === 'function') window.showPage('database');
          }
        },
        {
          icon: 'ai',
          label: 'Huấn luyện AI',
          onClick: () => {
            if (typeof window.showPage === 'function') window.showPage('ai-training');
          }
        }
      ]
    });
  }

  if (_isChatOpen) {
    const chatEl = document.getElementById('admin-ai-chat-box');
    _adjustPopupPlacement(chatEl, container);
    const slotEl = document.getElementById('admin-ai-followup-slot');
    const lastMsg = _chatHistory[_chatHistory.length - 1];
    if (slotEl && lastMsg && Array.isArray(lastMsg.followUps) && window.BeMamStreamUI) {
      window.BeMamStreamUI.renderFollowUpChips(slotEl, lastMsg.followUps, (q) => sendAdminPrompt(q));
    }
  }
}

async function sendAdminPrompt(promptText) {
  const input = document.getElementById('admin-ai-chat-input');
  if (input) input.value = promptText;
  await handleAdminAiSubmit();
}

async function handleAdminAiSubmit(e) {
  if (e) e.preventDefault();
  const input = document.getElementById('admin-ai-chat-input');
  if (!input) return;
  const userText = input.value.trim();
  if (!userText || _isAiResponding) return;

  _chatHistory.push({ role: 'user', text: userText });
  input.value = '';
  _isAiResponding = true;
  renderAdminMascot();

  try {
    let finalData = null;
    if (window.BeMamStreamUI && typeof window.BeMamStreamUI.streamChat === 'function') {
      let pendingRaf = 0;
      let latestText = '';
      finalData = await window.BeMamStreamUI.streamChat({
        message: userText,
        history: _chatHistory.slice(-8),
        userRole: 'admin',
        onStatus: (label) => {
          const stEl = document.getElementById('admin-ai-stream-status');
          const txtNode = stEl && stEl.querySelector('span:last-child');
          if (txtNode) txtNode.textContent = label;
        },
        onDelta: (_chunk, accum) => {
          latestText = accum;
          if (!pendingRaf) {
            pendingRaf = requestAnimationFrame(() => {
              pendingRaf = 0;
              const bodyEl = document.getElementById('admin-ai-stream-text');
              if (bodyEl) {
                bodyEl.innerHTML = `${_formatAdminAiChatHtml(latestText)}<span class="pb-ai-stream-cursor"></span>`;
              }
              const box = document.getElementById('admin-ai-chat-messages');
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
          history: _chatHistory.slice(-8),
          userRole: 'admin'
        })
      });
      finalData = await res.json();
    }

    const botReply = (finalData && finalData.reply) || 'Dạ, Bé Mầm đã nhận được thông tin!';
    _chatHistory.push({
      role: 'model',
      text: botReply,
      followUps: (finalData && finalData.followUpSuggestions) || [],
      offline: Boolean(finalData && finalData.offlineMode)
    });
  } catch (err) {
    _chatHistory.push({ role: 'model', text: 'Dạ, có gián đoạn kết nối tới máy chủ AI. Bé Mầm vẫn đang giám sát hệ thống bình thường ạ! 🌱' });
  } finally {
    _isAiResponding = false;
    renderAdminMascot();
    setTimeout(() => {
      const messagesBox = document.getElementById('admin-ai-chat-messages');
      if (messagesBox) messagesBox.scrollTop = messagesBox.scrollHeight;
    }, 50);
  }
}

window.renderAdminMascot = renderAdminMascot;
window.onAdminMascotClick = onAdminMascotClick;
window.toggleAdminAiChat = toggleAdminAiChat;
window.initAdminChibiMascot = initAdminChibiMascot;
window.sendAdminPrompt = sendAdminPrompt;
window.handleAdminAiSubmit = handleAdminAiSubmit;
window.isAdminLoggedIn = isAdminLoggedIn;
