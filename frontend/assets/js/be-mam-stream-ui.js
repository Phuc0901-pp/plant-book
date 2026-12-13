(function initBeMamStreamUI() {
  if (typeof window === 'undefined') return;

  function formatStatusLabel(statusPayload) {
    if (!statusPayload) return 'Bé Mầm đang xử lý...';
    if (statusPayload.step === 'offline_fallback') return 'Đang tra cứu chế độ Ngoại tuyến...';
    if (statusPayload.step === 'cached') return 'Đang tổng hợp kết quả tức thì...';
    if (statusPayload.model) return `Bé Mầm (${statusPayload.model}) đang phân tích...`;
    return 'Bé Mầm đang suy nghĩ...';
  }

  function dispatchSseFrame(rawFrame, handlers) {
    const lines = String(rawFrame || '').split(/\r?\n/);
    let eventName = 'message';
    const dataLines = [];
    for (const line of lines) {
      if (line.startsWith('event:')) eventName = line.slice(6).trim();
      else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
    }
    if (dataLines.length === 0) return null;
    let payload = null;
    try {
      payload = JSON.parse(dataLines.join('\n'));
    } catch (_) {
      return null;
    }
    if (eventName === 'status' && typeof handlers.onStatus === 'function') handlers.onStatus(payload);
    else if (eventName === 'delta' && typeof handlers.onDelta === 'function') handlers.onDelta(String(payload.text || ''));
    else if (eventName === 'done') return payload;
    else if (eventName === 'error' && typeof handlers.onError === 'function') handlers.onError(new Error(payload.error || 'SSE stream error'));
    return null;
  }

  async function fallbackJsonChat(reqBody, token) {
    const res = await fetch('/api/ai/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token || ''}` },
      body: JSON.stringify(reqBody)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  }

  async function streamChat(opts) {
    const { message, history = [], userRole = 'user', activeFarmId = null, activePlantId = null, onStatus, onDelta, onDone, onError } = opts || {};
    const token = localStorage.getItem('pb_token') || '';
    const reqBody = {
      message,
      history: Array.isArray(history) ? history.slice(-8) : [],
      userRole,
      active_farm_id: activeFarmId,
      active_plant_id: activePlantId
    };
    try {
      const res = await fetch('/api/ai/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify(reqBody)
      });
      const contentType = String(res.headers.get('content-type') || '');
      if (!res.ok || !res.body || typeof res.body.getReader !== 'function' || !contentType.includes('text/event-stream')) {
        const jsonFallback = await fallbackJsonChat(reqBody, token);
        if (typeof onDone === 'function') onDone(jsonFallback);
        return jsonFallback;
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let donePayload = null;
      let accumulatedText = '';
      const handlers = {
        onStatus: (st) => { if (typeof onStatus === 'function') onStatus(formatStatusLabel(st), st); },
        onDelta: (chunk) => {
          accumulatedText += chunk;
          if (typeof onDelta === 'function') onDelta(chunk, accumulatedText);
        },
        onError
      };
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split(/\r?\n\r?\n/);
        buffer = parts.pop() || '';
        for (const frame of parts) {
          const parsedDone = dispatchSseFrame(frame, handlers);
          if (parsedDone) donePayload = parsedDone;
        }
      }
      if (buffer.trim()) {
        const parsedDone = dispatchSseFrame(buffer, handlers);
        if (parsedDone) donePayload = parsedDone;
      }
      const finalPayload = donePayload || { success: true, reply: accumulatedText || 'Dạ, Bé Mầm đã nhận được thông tin!', followUpSuggestions: [] };
      if (typeof onDone === 'function') onDone(finalPayload);
      return finalPayload;
    } catch (err) {
      if (typeof onError === 'function') onError(err);
      const fallbackData = await fallbackJsonChat(reqBody, token).catch(() => null);
      if (fallbackData && typeof onDone === 'function') onDone(fallbackData);
      return fallbackData;
    }
  }

  function renderFollowUpChips(containerEl, suggestions, onSelect) {
    if (!containerEl) return;
    containerEl.textContent = '';
    if (!Array.isArray(suggestions) || suggestions.length === 0) return;
    suggestions.slice(0, 3).forEach((label) => {
      const text = String(label || '').trim();
      if (!text) return;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pb-ai-followup-chip';
      btn.textContent = text;
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (typeof onSelect === 'function') onSelect(text);
      });
      containerEl.appendChild(btn);
    });
  }

  window.BeMamStreamUI = { streamChat, renderFollowUpChips, formatStatusLabel };
})();
