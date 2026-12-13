const { tool } = require('ai');
const { z } = require('zod');
const { executeNativeToolCall } = require('./beMamAgentTools');

function detectGeminiProviders(apiKey) {
  const key = String(apiKey || '').trim();
  const isVertexPrefix = key.startsWith('AQ.');
  const list = [{
    name: isVertexPrefix ? 'google-gemini-aq-v1beta' : 'google-ai-studio',
    baseURL: 'https://generativelanguage.googleapis.com/v1beta'
  }];
  if (isVertexPrefix) {
    list.push({
      name: 'google-vertex-express',
      baseURL: 'https://aiplatform.googleapis.com/v1/publishers/google'
    });
  }
  return list;
}

function getModelFailoverChain(queryComplexity) {
  return queryComplexity === 'complex'
    ? ['gemini-3.8-flash', 'gemini-flash-latest', 'gemini-3.5-flash-lite']
    : ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-flash-latest'];
}

function createNormalizedFetch() {
  const baseFetch = global.fetch;
  if (typeof baseFetch !== 'function') return undefined;
  return async (url, opts) => {
    const res = await baseFetch(url, opts);
    if (res && typeof res.text === 'function' && res.headers) return res;
    const rawJson = res && typeof res.json === 'function' ? await res.json() : {};
    if (Array.isArray(rawJson?.candidates) && rawJson.candidates[0] && !rawJson.candidates[0].finishReason) {
      rawJson.candidates[0].finishReason = 'STOP';
    }
    return new Response(JSON.stringify(rawJson), {
      status: (res && res.status) || 200,
      headers: { 'Content-Type': 'application/json' }
    });
  };
}

function buildBeMamProSystemPrompt({ isAdmin, currentUser, scopeData, activeFarmId, activePlantId, hideFinance, ragResult, matchedQAResult }) {
  const userName = isAdmin ? 'Admin' : `Bác ${currentUser?.name || currentUser?.full_name || 'nông hộ'}`;
  const farmPreview = (scopeData?.farms || []).slice(0, 12).map(f => `- ID ${f.id}: ${f.name} (${f.total_plants || 0} cây)`).join('\n');
  const activeHint = [activeFarmId ? `active_farm_id=${activeFarmId}` : '', activePlantId ? `active_plant_id=${activePlantId}` : ''].filter(Boolean).join(', ');
  const ragBlock = ragResult?.topArticles?.length
    ? `\n[TÀI LIỆU TRI THỨC TÂN BẢO]:\n${ragResult.topArticles.map((a, i) => `(${i + 1}) ${a.title}: ${a.content}`).join('\n')}`
    : '';
  const qaBlock = matchedQAResult?.qa?.expected_answer ? `\n[Q&A THAM CHIẾU]:\n${matchedQAResult.qa.expected_answer}` : '';
  return `Bạn là "Bé Mầm AgTech Pro" — Trợ lý AI thông minh, thân thiện của Sổ Nông Tân Bảo AgTech (chuẩn ISO/IEC 42001 & 27001).
Xưng hô: xưng "Bé Mầm" hoặc "em", gọi người dùng là "${userName}".
[CHẾ ĐỘ THÔNG MINH TOÀN DIỆN]:
1. Câu hỏi phổ thông, toán học, logic, đổi đơn vị, khoa học hoặc trò chuyện tự nhiên (vd: "1+1 bằng mấy", "đổi ha sang m2"): trả lời trực tiếp, chính xác, súc tích bằng tiếng Việt dễ hiểu, KHÔNG từ chối vô lý.
2. [GIAO THỨC VẤN ĐÁP CHẨN ĐOÁN 3 BƯỚC BẮT BUỘC] cho câu hỏi về vườn cây, sâu bệnh, nhật ký, kho vật tư, thời tiết, cảm biến IoT:
- Bước 1: Gọi công cụ thực tế (get_farm_overview, get_plant_dossier, get_care_history, check_supply_inventory, get_farm_weather_forecast, get_farm_iot_readings, calculate_agro_dosage, search_agronomy_kb) để lấy số liệu thật trước khi kết luận.
- Bước 2: Nếu triệu chứng còn mơ hồ, nêu sơ cứu an toàn rồi hỏi lại 2-3 câu ngắn để khoanh vùng đúng nguyên nhân.
- Bước 3: Nêu chẩn đoán + phác đồ hành động rõ ràng + cảnh báo An toàn sinh học & PHI.
[NGUYÊN TẮC ZERO-HALLUCINATION & VIETGAP]:
- Số liệu vườn, tồn kho, cảm biến, ngày phun CHỈ lấy từ kết quả công cụ; thiếu thì nói rõ "Chưa có dữ liệu trong sổ vườn".
- Phun thuốc BVTV hóa học phải cách ly tối thiểu 10 - 15 ngày trước khi dùng vi sinh (Trichoderma, Bacillus, EM). Luôn kiểm tra phi_status trước khi khuyên thu hoạch.
- ${hideFinance ? 'Tài khoản hạn chế tài chính: tuyệt đối không tiết lộ đơn giá hay tổng chi phí.' : 'Được phép phân tích chi phí và định mức vật tư.'}
[PHẠM VI VƯỜN]:\n${farmPreview || '- Chưa có trang trại.'}${activeHint ? `\n[NGỮ CẢNH MÀN HÌNH]: ${activeHint}` : ''}${ragBlock}${qaBlock}`;
}

function createVercelTools(toolCtx, trackers) {
  const wrap = (name, inputSchema) => tool({
    description: name,
    inputSchema,
    execute: async (args) => {
      if (!trackers.toolsTriggered.includes(name)) trackers.toolsTriggered.push(name);
      const res = await executeNativeToolCall(name, args || {}, toolCtx);
      trackers.toolContexts.push(res);
      return res;
    }
  });
  return {
    get_farm_overview: wrap('get_farm_overview', z.object({ farm_id: z.number().int().optional() })),
    get_plant_dossier: wrap('get_plant_dossier', z.object({ farm_id: z.number().int().optional(), tree_code: z.string() })),
    get_care_history: wrap('get_care_history', z.object({ farm_id: z.number().int().optional(), days: z.number().int().optional(), log_type: z.string().optional() })),
    check_supply_inventory: wrap('check_supply_inventory', z.object({ farm_id: z.number().int().optional(), category: z.string().optional(), keyword: z.string().optional() })),
    get_farm_weather_forecast: wrap('get_farm_weather_forecast', z.object({ farm_id: z.number().int().optional() })),
    get_farm_iot_readings: wrap('get_farm_iot_readings', z.object({ farm_id: z.number().int().optional() })),
    calculate_agro_dosage: wrap('calculate_agro_dosage', z.object({
      rate_amount: z.number(),
      rate_unit: z.string(),
      base_water_liters: z.number(),
      container_count: z.number(),
      container_volume_liters: z.number()
    })),
    search_agronomy_kb: wrap('search_agronomy_kb', z.object({ query: z.string() }))
  };
}

function buildFollowUpSuggestions({ message = '', triggeredTools = [], isAdmin = false }) {
  const joined = `${message} ${triggeredTools.join(' ')}`.toLowerCase();
  if (joined.includes('iot') || joined.includes('weather') || joined.includes('cảm biến') || joined.includes('mưa')) {
    return ['Hôm nay phun thuốc được không?', 'Kiểm tra nhật ký 7 ngày gần nhất', 'Xem vật tư thuốc BVTV trong kho'];
  }
  if (joined.includes('plant') || joined.includes('sick') || joined.includes('bệnh') || joined.includes('vàng lá')) {
    return ['Kiểm tra thuốc sẵn có trong kho', 'Tính liều lượng pha cho 3 phuy 200L', 'Kiểm tra thời gian cách ly PHI'];
  }
  if (isAdmin) {
    return ['Tổng quan các trang trại hệ thống', 'Kiểm tra trạm cảm biến IoT', 'Vật tư sắp hết trong kho'];
  }
  return ['Tổng quan trang trại & số cây của tôi', 'Kiểm tra cảm biến IoT & thời tiết hôm nay', 'Tính liều lượng pha thuốc chuẩn phuy 200L'];
}

function mapChatMessages(history = [], userMessage = '') {
  const msgs = (Array.isArray(history) ? history : [])
    .filter(m => m && (m.text || m.content))
    .map(m => ({ role: m.role === 'model' || m.role === 'assistant' ? 'assistant' : 'user', content: String(m.text || m.content) }));
  msgs.push({ role: 'user', content: String(userMessage) });
  return msgs;
}

module.exports = {
  detectGeminiProviders,
  getModelFailoverChain,
  createNormalizedFetch,
  buildBeMamProSystemPrompt,
  createVercelTools,
  buildFollowUpSuggestions,
  mapChatMessages
};
