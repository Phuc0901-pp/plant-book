const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const auth = require('../middleware/auth');
const memoryCache = require('../config/cache');
const {
  checkPromptInjection,
  loadKnowledgeBaseCached,
  matchTrainingQA,
  rankKnowledgeArticles,
  executeAgentTools,
  synthesizeGroundedAgentReply
} = require('../services/beMamAgentEngine');
const {
  encryptAgentPayload,
  redactPiiForLlm,
  scanAndSanitizeAgentOutput,
  verifyAgronomySafetyReply,
  AgentRateLimiter,
  AgentBulkhead,
  ModelCircuitBreaker,
  trimHistoryToBudget,
  buildSemanticCacheKey
} = require('../services/aiAgentSecurity');
const {
  buildBeMamProSystemPrompt,
  buildFollowUpSuggestions,
  generateBeMamReply,
  streamBeMamReply
} = require('../services/beMamVercelAgent');

const agentRateLimiter = new AgentRateLimiter();
const agentBulkhead = new AgentBulkhead({ maxConcurrent: 25 });
const modelCircuitBreaker = new ModelCircuitBreaker({ failureThreshold: 3, cooldownMs: 60000 });

function classifyQueryComplexity(message) {
  const lower = String(message || '').toLowerCase().trim();

  const complexKeywords = [
    'nguyên nhân', 'tại sao', 'phác đồ', 'kết hợp', 'ra hoa nghịch vụ', 'trái vụ',
    'cháy múi', 'sượng cơm', 'vừa bị', 'triệu chứng', 'phèn mặn', 'hoạt chất',
    'nồng độ', 'kế hoạch', 'tối ưu', 'phân tích', 'xuất khẩu', 'globalgap', 'lập bảng',
    'tính toán', 'phối trộn', 'ủ phân', 'ức chế đọt', 'nứt thân xì mủ diện rộng', 'vàng lá'
  ];
  const hasComplexKeywords = complexKeywords.some(k => lower.includes(k));
  const isLongQuery = lower.split(/\s+/).length >= 18;

  if (hasComplexKeywords || isLongQuery) {
    return 'complex';
  }

  return 'standard';
}

function isFarmSpecificQuery(message, activeFarmId, activePlantId) {
  if (activeFarmId || activePlantId) return true;
  const lower = String(message || '').toLowerCase();
  return /(\bvườn\s*(của\s*)?(tôi|mình|nhà|a|b|c)\b|\bcây\s*#|\bcây\s*\d+\b|\btồn\s*kho\b|\bchi\s*phí\b|\bnhật\s*ký\b|\bhôm\s*nay\b|\bthời\s*tiết\b|\btrang\s*trại\b|\bbao\s*nhiêu\s*cây\b|\bcảm\s*biến\b|\biot\b|\bđộ\s*ẩm\s*đất\b)/i.test(lower);
}

async function loadAllowedFarmScope(poolConn, currentUser, isAdmin) {
  const scopeCacheKey = `ai_scope_v3_${currentUser.id}_${isAdmin ? 'adm' : 'usr'}`;
  const cached = memoryCache.get(scopeCacheKey);
  if (cached) return cached;

  const execRead = typeof poolConn.readQuery === 'function'
    ? poolConn.readQuery.bind(poolConn)
    : poolConn.query.bind(poolConn);

  let farmsRows = [];
  try {
    if (isAdmin) {
      const res = await execRead(
        `SELECT f.id, f.name, f.area, f.latitude, f.longitude, f.total_plants
         FROM farms f
         WHERE COALESCE(f.is_deleted, false) = false
         ORDER BY f.id ASC
         LIMIT 100`
      );
      farmsRows = res.rows || [];
    } else {
      const res = await execRead(
        `SELECT f.id, f.name, f.area, f.latitude, f.longitude, f.total_plants
         FROM farms f
         WHERE COALESCE(f.is_deleted, false) = false
           AND (f.user_id = $1 OR f.created_by = $1 OR f.id = (SELECT farm_id FROM users WHERE id = $1))
         ORDER BY f.id ASC
         LIMIT 50`,
        [currentUser.id]
      );
      farmsRows = res.rows || [];
    }
  } catch (err) {
    console.warn('AI scope load warning:', err.message);
  }

  const scopeData = {
    farms: farmsRows,
    allowedFarmIds: farmsRows.map(f => Number(f.id)).filter(Number.isFinite)
  };
  memoryCache.set(scopeCacheKey, scopeData, 60);
  return scopeData;
}

async function runFallbackEngine({ message, isAdmin, currentUser, scopeData, activeFarmId, hideFinance, matchedQAResult, ragResult, extraFlags = [] }) {
  const execRead = typeof pool.readQuery === 'function'
    ? pool.readQuery.bind(pool)
    : pool.query.bind(pool);

  let userPlants = [];
  let userLogs = [];
  let userSuppliesInventory = [];

  try {
    const allowedIds = scopeData.allowedFarmIds || [];
    const targetFarmId = activeFarmId ? parseInt(activeFarmId, 10) : null;
    if (isAdmin || allowedIds.length > 0) {
      const [pRes, lRes, sRes] = await Promise.all([
        execRead(
          `SELECT p.id, p.tree_code, p.nfc_uid, p.plot_code, p.plant_type, p.plant_variety, p.health_status, p.farm_id, f.name as farm_name
           FROM plants p
           LEFT JOIN farms f ON p.farm_id = f.id
           WHERE p.deleted_at IS NULL AND COALESCE(p.is_deleted, false) = false
             AND ($1::int IS NULL OR p.farm_id = $1)
             AND ($2::int[] IS NULL OR p.farm_id = ANY($2::int[]))
           LIMIT 200`,
          [targetFarmId, isAdmin ? null : allowedIds]
        ).catch(() => ({ rows: [] })),
        execRead(
          `SELECT pl.log_date, pl.log_type, pl.note, pl.details, p.tree_code, p.plant_type, f.name as farm_name
           FROM plant_logs pl
           JOIN plants p ON pl.plant_id = p.id
           LEFT JOIN farms f ON p.farm_id = f.id
           WHERE (pl.is_deleted IS NOT TRUE) AND p.deleted_at IS NULL
             AND ($1::int IS NULL OR p.farm_id = $1)
             AND ($2::int[] IS NULL OR p.farm_id = ANY($2::int[]))
           ORDER BY pl.log_date DESC, pl.created_at DESC
           LIMIT 15`,
          [targetFarmId, isAdmin ? null : allowedIds]
        ).catch(() => ({ rows: [] })),
        execRead(
          `SELECT s.id, s.name, s.category, s.stock_quantity, s.unit, s.package_price, s.unit_price, f.name as farm_name
           FROM supplies s
           LEFT JOIN farms f ON s.farm_id = f.id
           WHERE ($1::int IS NULL OR s.farm_id = $1)
             AND ($2::int[] IS NULL OR s.farm_id = ANY($2::int[]))
           LIMIT 30`,
          [targetFarmId, isAdmin ? null : allowedIds]
        ).catch(() => ({ rows: [] }))
      ]);
      userPlants = pRes.rows || [];
      userLogs = lRes.rows || [];
      userSuppliesInventory = hideFinance
        ? (sRes.rows || []).map(s => ({ ...s, package_price: 0, unit_price: 0, finance_redacted: true }))
        : (sRes.rows || []);
    }
  } catch (_) {}

  const normalizedFarms = (scopeData.farms || []).map(f => ({
    id: f.id,
    name: f.name,
    area: f.area,
    total: f.total_plants || 0,
    crops: 'Đang cập nhật'
  }));

  const toolExecResult = executeAgentTools(message, {
    isAdmin,
    currentUser,
    userFarms: normalizedFarms,
    userPlants,
    userLogs,
    userSuppliesCost: 0,
    userRecentSupplies: [],
    userSuppliesInventory,
    userIotSensors: []
  });

  const synthesized = synthesizeGroundedAgentReply({
    rawQuery: message,
    isAdmin,
    userName: currentUser.name || currentUser.full_name || 'Nông hộ',
    matchedQAResult,
    ragResult,
    toolExecResult
  });

  const dlpOut = scanAndSanitizeAgentOutput(synthesized.reply);
  const safeOut = verifyAgronomySafetyReply(dlpOut.reply, message, userPlants);

  if (synthesized.needsAutoLearning && pool && typeof pool.query === 'function') {
    const redactedForDb = redactPiiForLlm(message.trim().slice(0, 500)).sanitizedText;
    const encryptedEnvelope = encryptAgentPayload({
      query: redactedForDb,
      userId: currentUser.id || null,
      ts: new Date().toISOString()
    });
    pool.query(
      `INSERT INTO ai_unanswered_queries (user_id, user_query, bot_response, user_feedback, status)
       VALUES ($1, $2, $3, 'unanswered', 'pending')`,
      [currentUser.id || null, redactedForDb, safeOut.reply.slice(0, 1000)]
    ).catch(() => {});
    synthesized.agentMetadata.encryptedAuditRef = encryptedEnvelope.slice(0, 32);
  }

  return {
    reply: safeOut.reply,
    source: matchedQAResult ? 'trained_qa' : 'grounded_agent_engine',
    agentMetadata: {
      ...synthesized.agentMetadata,
      leakedPatterns: dlpOut.leakedPatterns,
      safetyFlags: [...safeOut.safetyFlags, ...extraFlags]
    }
  };
}

async function prepareChatRequest(req, res) {
  const { message, history = [], active_farm_id = null, active_plant_id = null } = req.body || {};
  const currentUser = req.user || {};

  if (!message || !String(message).trim()) {
    return { errorStatus: 400, errorBody: { error: 'Nội dung tin nhắn không được để trống' } };
  }
  const cleanMessage = String(message).trim();
  if (cleanMessage.length > 2000) {
    return { errorStatus: 400, errorBody: { error: 'Tin nhắn quá dài (tối đa 2000 ký tự).' } };
  }

  const isAdmin = currentUser.role === 'admin';
  const rateTier = isAdmin ? 'admin' : (currentUser.account_tier === 'pro' ? 'pro' : 'normal');
  const rateStatus = agentRateLimiter.check(currentUser.id || req.ip, rateTier);
  if (!rateStatus.allowed) {
    res.setHeader('Retry-After', String(rateStatus.retryAfterSec));
    return {
      errorStatus: 429,
      errorBody: {
        error: `Bạn đã vượt giới hạn hỏi AI (${rateStatus.limitType}). Vui lòng thử lại sau ${rateStatus.retryAfterSec} giây.`,
        code: rateStatus.limitType,
        retryAfterSec: rateStatus.retryAfterSec
      }
    };
  }

  const guardCheck = checkPromptInjection(cleanMessage);
  if (!guardCheck.safe) {
    return {
      instantResponse: {
        success: true,
        reply: guardCheck.safeReply,
        model: 'owasp_llm01_guardrail',
        source: 'security_guardrail',
        agentMetadata: { blockedReason: guardCheck.reason }
      }
    };
  }

  const hideFinance = !isAdmin && (currentUser.allow_view_finance === false || ['care_worker', 'auditor_readonly'].includes(currentUser.sub_role));
  const scopeData = await loadAllowedFarmScope(pool, currentUser, isAdmin);

  let kbBundle = { qaRows: [], articleRows: [] };
  let matchedQAResult = null;
  let ragResult = { topArticles: [], matchedSynonyms: [], maxScore: 0 };

  try {
    kbBundle = await loadKnowledgeBaseCached(pool);
    matchedQAResult = matchTrainingQA(cleanMessage, kbBundle.qaRows);
    ragResult = rankKnowledgeArticles(cleanMessage, kbBundle.articleRows);
  } catch (ragErr) {
    console.warn('Lỗi tra cứu RAG KB:', ragErr.message);
  }

  const personalOrScoped = isFarmSpecificQuery(cleanMessage, active_farm_id, active_plant_id);
  const cacheKeyL0 = !personalOrScoped
    ? buildSemanticCacheKey(cleanMessage, isAdmin ? 'adm' : (hideFinance ? 'red' : 'usr'))
    : null;

  if (cacheKeyL0) {
    const cachedL0 = memoryCache.get(cacheKeyL0);
    if (cachedL0 && cachedL0.reply) {
      return {
        instantResponse: {
          success: true,
          reply: cachedL0.reply,
          model: cachedL0.model,
          provider: cachedL0.provider || 'cache',
          source: 'semantic_l0_cache',
          followUpSuggestions: cachedL0.followUpSuggestions || buildFollowUpSuggestions({ message: cleanMessage, isAdmin }),
          agentMetadata: {
            ...(cachedL0.agentMetadata || {}),
            cacheHit: true
          }
        }
      };
    }
  }

  if (matchedQAResult && matchedQAResult.score >= 0.85 && !personalOrScoped) {
    const qaSafe = verifyAgronomySafetyReply(matchedQAResult.qa.expected_answer, cleanMessage, []);
    return {
      instantResponse: {
        success: true,
        reply: qaSafe.reply,
        source: 'trained_qa',
        model: 'trained-qa-instant',
        modelUsed: 'trained-qa-instant',
        followUpSuggestions: buildFollowUpSuggestions({ message: cleanMessage, isAdmin }),
        agentMetadata: {
          confidenceScore: matchedQAResult.score,
          matchedQAId: matchedQAResult.qa.id,
          toolsTriggered: [],
          safetyFlags: qaSafe.safetyFlags,
          cacheHit: false
        }
      }
    };
  }

  const redactionResult = redactPiiForLlm(cleanMessage);
  const redactedUserMsg = redactionResult.sanitizedText;
  const trimmedHistory = trimHistoryToBudget(history, 10, 4000);
  const redactedHistory = trimmedHistory.map(h => ({
    role: h.role,
    text: redactPiiForLlm(h.text).sanitizedText
  }));

  const systemPrompt = buildBeMamProSystemPrompt({
    isAdmin,
    currentUser,
    scopeData,
    activeFarmId: active_farm_id,
    activePlantId: active_plant_id,
    hideFinance,
    ragResult,
    matchedQAResult
  });

  const queryComplexity = classifyQueryComplexity(cleanMessage);
  const rawKeys = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';
  const apiKeys = rawKeys.split(/[,;\s]+/).map(k => k.trim()).filter(Boolean);

  return {
    ctx: {
      cleanMessage,
      currentUser,
      isAdmin,
      hideFinance,
      scopeData,
      active_farm_id,
      kbBundle,
      matchedQAResult,
      ragResult,
      cacheKeyL0,
      redactionResult,
      redactedUserMsg,
      redactedHistory,
      systemPrompt,
      queryComplexity,
      apiKeys,
      toolCtx: {
        pool,
        isAdmin,
        currentUser,
        allowedFarmIds: scopeData.allowedFarmIds,
        activeFarmId: active_farm_id,
        hideFinance,
        kbBundle
      }
    }
  };
}

function buildLlmResponsePayload(aiRes, ctx) {
  const responsePayload = {
    success: true,
    reply: aiRes.reply,
    model: `${aiRes.modelName} (${ctx.queryComplexity})`,
    provider: aiRes.provider,
    source: 'gemini_ai_agent',
    followUpSuggestions: aiRes.followUpSuggestions,
    agentMetadata: {
      toolsTriggered: aiRes.toolsTriggered,
      matchedArticles: (ctx.ragResult.topArticles || []).map(a => a.title),
      redactionCount: ctx.redactionResult.redactionCount,
      leakedPatterns: aiRes.leakedPatterns,
      safetyFlags: aiRes.safetyFlags,
      reactRounds: aiRes.reactRounds || 1,
      cacheHit: false
    }
  };
  const isOnlyGlobalTools = aiRes.toolsTriggered.every(t => t === 'search_agronomy_kb');
  if (ctx.cacheKeyL0 && isOnlyGlobalTools) {
    memoryCache.set(ctx.cacheKeyL0, {
      reply: responsePayload.reply,
      model: responsePayload.model,
      provider: responsePayload.provider,
      followUpSuggestions: responsePayload.followUpSuggestions,
      agentMetadata: responsePayload.agentMetadata
    }, 300);
  }
  return responsePayload;
}

router.post('/chat', auth, async (req, res) => {
  try {
    const prep = await prepareChatRequest(req, res);
    if (prep.errorStatus) return res.status(prep.errorStatus).json(prep.errorBody);
    if (prep.instantResponse) return res.json(prep.instantResponse);

    const ctx = prep.ctx;
    if (ctx.apiKeys.length > 0) {
      if (!agentBulkhead.acquire()) {
        const degraded = await runFallbackEngine({
          message: ctx.cleanMessage,
          isAdmin: ctx.isAdmin,
          currentUser: ctx.currentUser,
          scopeData: ctx.scopeData,
          activeFarmId: ctx.active_farm_id,
          hideFinance: ctx.hideFinance,
          matchedQAResult: ctx.matchedQAResult,
          ragResult: ctx.ragResult,
          extraFlags: ['BULKHEAD_DEGRADED']
        });
        return res.json({
          success: true,
          reply: degraded.reply,
          model: 'be_mam_hybrid_agent_v2',
          provider: 'offline_fallback',
          source: degraded.source,
          followUpSuggestions: buildFollowUpSuggestions({ message: ctx.cleanMessage, isAdmin: ctx.isAdmin }),
          agentMetadata: {
            ...degraded.agentMetadata,
            bulkheadDegraded: true,
            redactionCount: ctx.redactionResult.redactionCount
          }
        });
      }

      try {
        const aiRes = await generateBeMamReply({
          apiKeys: ctx.apiKeys,
          queryComplexity: ctx.queryComplexity,
          systemPrompt: ctx.systemPrompt,
          history: ctx.redactedHistory,
          userMessage: ctx.redactedUserMsg,
          toolCtx: ctx.toolCtx,
          modelCircuitBreaker,
          isAdmin: ctx.isAdmin
        });
        if (aiRes && aiRes.reply) {
          return res.json(buildLlmResponsePayload(aiRes, ctx));
        }
      } finally {
        agentBulkhead.release();
      }
    }

    const fallbackResult = await runFallbackEngine({
      message: ctx.cleanMessage,
      isAdmin: ctx.isAdmin,
      currentUser: ctx.currentUser,
      scopeData: ctx.scopeData,
      activeFarmId: ctx.active_farm_id,
      hideFinance: ctx.hideFinance,
      matchedQAResult: ctx.matchedQAResult,
      ragResult: ctx.ragResult
    });

    const fallbackFollowUps = buildFollowUpSuggestions({
      message: ctx.cleanMessage,
      triggeredTools: fallbackResult.agentMetadata?.toolsTriggered || [],
      isAdmin: ctx.isAdmin
    });

    if (ctx.cacheKeyL0) {
      memoryCache.set(ctx.cacheKeyL0, {
        reply: fallbackResult.reply,
        model: 'be_mam_hybrid_agent_v2',
        provider: 'offline_fallback',
        followUpSuggestions: fallbackFollowUps,
        agentMetadata: fallbackResult.agentMetadata
      }, 300);
    }

    return res.json({
      success: true,
      reply: fallbackResult.reply,
      model: 'be_mam_hybrid_agent_v2',
      provider: 'offline_fallback',
      source: fallbackResult.source,
      followUpSuggestions: fallbackFollowUps,
      agentMetadata: {
        ...fallbackResult.agentMetadata,
        redactionCount: ctx.redactionResult.redactionCount,
        cacheHit: false
      }
    });
  } catch (err) {
    console.error('Lỗi API Chat Bé Mầm Agent:', err);
    res.status(500).json({ error: 'Lỗi máy chủ AI: ' + err.message });
  }
});

router.post('/chat/stream', auth, async (req, res) => {
  try {
    const prep = await prepareChatRequest(req, res);
    if (prep.errorStatus) return res.status(prep.errorStatus).json(prep.errorBody);

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof res.flushHeaders === 'function') res.flushHeaders();

    const sendSse = (event, payload) => {
      if (!res.writableEnded) {
        res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
      }
    };

    if (prep.instantResponse) {
      sendSse('status', { step: 'cached', source: prep.instantResponse.source });
      sendSse('delta', { text: prep.instantResponse.reply });
      sendSse('done', prep.instantResponse);
      return res.end();
    }

    const ctx = prep.ctx;
    if (ctx.apiKeys.length > 0 && agentBulkhead.acquire()) {
      try {
        const aiRes = await streamBeMamReply({
          apiKeys: ctx.apiKeys,
          queryComplexity: ctx.queryComplexity,
          systemPrompt: ctx.systemPrompt,
          history: ctx.redactedHistory,
          userMessage: ctx.redactedUserMsg,
          toolCtx: ctx.toolCtx,
          modelCircuitBreaker,
          isAdmin: ctx.isAdmin,
          onStatus: (st) => sendSse('status', st),
          onDelta: (text) => sendSse('delta', { text })
        });
        if (aiRes && aiRes.reply) {
          sendSse('done', buildLlmResponsePayload(aiRes, ctx));
          return res.end();
        }
      } finally {
        agentBulkhead.release();
      }
    }

    sendSse('status', { step: 'offline_fallback' });
    const fallbackResult = await runFallbackEngine({
      message: ctx.cleanMessage,
      isAdmin: ctx.isAdmin,
      currentUser: ctx.currentUser,
      scopeData: ctx.scopeData,
      activeFarmId: ctx.active_farm_id,
      hideFinance: ctx.hideFinance,
      matchedQAResult: ctx.matchedQAResult,
      ragResult: ctx.ragResult
    });
    const followUpSuggestions = buildFollowUpSuggestions({
      message: ctx.cleanMessage,
      triggeredTools: fallbackResult.agentMetadata?.toolsTriggered || [],
      isAdmin: ctx.isAdmin
    });
    sendSse('delta', { text: fallbackResult.reply });
    sendSse('done', {
      success: true,
      reply: fallbackResult.reply,
      model: 'be_mam_hybrid_agent_v2',
      provider: 'offline_fallback',
      offlineMode: true,
      source: fallbackResult.source,
      followUpSuggestions,
      agentMetadata: {
        ...fallbackResult.agentMetadata,
        redactionCount: ctx.redactionResult.redactionCount,
        cacheHit: false
      }
    });
    return res.end();
  } catch (err) {
    console.error('Lỗi API Stream Bé Mầm Agent:', err);
    if (!res.headersSent) {
      return res.status(500).json({ error: 'Lỗi máy chủ AI: ' + err.message });
    }
    if (!res.writableEnded) {
      res.write(`event: error\ndata: ${JSON.stringify({ error: err.message })}\n\n`);
      res.end();
    }
  }
});

router._agentInternals = {
  agentRateLimiter,
  agentBulkhead,
  modelCircuitBreaker
};

module.exports = router;
