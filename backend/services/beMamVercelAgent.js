const { generateText, streamText, stepCountIs } = require('ai');
const { createGoogleGenerativeAI } = require('@ai-sdk/google');
const { scanAndSanitizeAgentOutput, verifyAgronomySafetyReply } = require('./aiAgentSecurity');
const {
  detectGeminiProviders,
  getModelFailoverChain,
  createNormalizedFetch,
  buildBeMamProSystemPrompt,
  createVercelTools,
  buildFollowUpSuggestions,
  mapChatMessages
} = require('./beMamPromptAndTools');

globalThis.AI_SDK_LOG_WARNINGS = false;

async function generateBeMamReply({ apiKeys, queryComplexity, systemPrompt, history, userMessage, toolCtx, modelCircuitBreaker, isAdmin }) {
  const models = getModelFailoverChain(queryComplexity);
  const customFetch = createNormalizedFetch();
  for (const apiKey of apiKeys) {
    for (const ep of detectGeminiProviders(apiKey)) {
      const google = createGoogleGenerativeAI({ apiKey, baseURL: ep.baseURL, fetch: customFetch });
      for (const modelName of models) {
        if (modelCircuitBreaker && !modelCircuitBreaker.canAttempt(modelName)) continue;
        const trackers = { toolsTriggered: [], toolContexts: [] };
        try {
          const result = await generateText({
            model: google(modelName),
            system: systemPrompt,
            messages: mapChatMessages(history, userMessage),
            tools: createVercelTools(toolCtx, trackers),
            stopWhen: stepCountIs(4),
            temperature: 0.3,
            maxOutputTokens: 1200,
            maxRetries: 0
          });
          const rawReply = String(result?.text || '').trim();
          if (!rawReply) continue;
          if (modelCircuitBreaker) modelCircuitBreaker.recordSuccess(modelName);
          const dlpOut = scanAndSanitizeAgentOutput(rawReply);
          const safeOut = verifyAgronomySafetyReply(dlpOut.reply, userMessage, trackers.toolContexts);
          return {
            reply: safeOut.reply,
            modelName,
            provider: ep.name,
            toolsTriggered: trackers.toolsTriggered,
            leakedPatterns: dlpOut.leakedPatterns,
            safetyFlags: safeOut.safetyFlags,
            reactRounds: Array.isArray(result?.steps) ? result.steps.length : 1,
            followUpSuggestions: buildFollowUpSuggestions({ message: userMessage, triggeredTools: trackers.toolsTriggered, isAdmin })
          };
        } catch (err) {
          if (modelCircuitBreaker) modelCircuitBreaker.recordFailure(modelName);
        }
      }
    }
  }
  return null;
}

async function streamBeMamReply({ apiKeys, queryComplexity, systemPrompt, history, userMessage, toolCtx, modelCircuitBreaker, isAdmin, onStatus, onDelta }) {
  const models = getModelFailoverChain(queryComplexity);
  const customFetch = createNormalizedFetch();
  for (const apiKey of apiKeys) {
    for (const ep of detectGeminiProviders(apiKey)) {
      const google = createGoogleGenerativeAI({ apiKey, baseURL: ep.baseURL, fetch: customFetch });
      for (const modelName of models) {
        if (modelCircuitBreaker && !modelCircuitBreaker.canAttempt(modelName)) continue;
        const trackers = { toolsTriggered: [], toolContexts: [] };
        let chunkCount = 0;
        let fullText = '';
        try {
          if (typeof onStatus === 'function') onStatus({ step: 'thinking', model: modelName, provider: ep.name });
          const result = streamText({
            model: google(modelName),
            system: systemPrompt,
            messages: mapChatMessages(history, userMessage),
            tools: createVercelTools(toolCtx, trackers),
            stopWhen: stepCountIs(4),
            temperature: 0.3,
            maxOutputTokens: 1200,
            maxRetries: 0
          });
          for await (const chunk of result.textStream) {
            if (!chunk) continue;
            chunkCount += 1;
            fullText += chunk;
            if (typeof onDelta === 'function') onDelta(chunk);
          }
          const clean = fullText.trim();
          if (!clean) continue;
          if (modelCircuitBreaker) modelCircuitBreaker.recordSuccess(modelName);
          const dlpOut = scanAndSanitizeAgentOutput(clean);
          const safeOut = verifyAgronomySafetyReply(dlpOut.reply, userMessage, trackers.toolContexts);
          return {
            reply: safeOut.reply,
            modelName,
            provider: ep.name,
            toolsTriggered: trackers.toolsTriggered,
            leakedPatterns: dlpOut.leakedPatterns,
            safetyFlags: safeOut.safetyFlags,
            followUpSuggestions: buildFollowUpSuggestions({ message: userMessage, triggeredTools: trackers.toolsTriggered, isAdmin })
          };
        } catch (err) {
          if (modelCircuitBreaker) modelCircuitBreaker.recordFailure(modelName);
          if (chunkCount > 0) return null;
        }
      }
    }
  }
  return null;
}

module.exports = {
  detectGeminiProviders,
  getModelFailoverChain,
  buildBeMamProSystemPrompt,
  buildFollowUpSuggestions,
  generateBeMamReply,
  streamBeMamReply
};
