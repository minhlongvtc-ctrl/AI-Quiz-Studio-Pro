const env = require('../config/env');
const { extractOpenAIUsage, recordAiUsage } = require('./tokenTelemetryService');

const ALLOWED_PROVIDERS = ['gemini', 'openai'];

let runtimePrimaryProvider = ALLOWED_PROVIDERS.includes(env.AI_PRIMARY_PROVIDER)
  ? env.AI_PRIMARY_PROVIDER
  : 'gemini';

function getActiveProvider() {
  return runtimePrimaryProvider;
}

/**
 * Trả về thứ tự nhà cung cấp AI ưu tiên theo cấu hình runtime (`getActiveProvider()`),
 * tự động fallback sang nhà cung cấp còn lại nếu cả hai đều có API key.
 */
function getPreferredProviderOrder(preferredOverride = null) {
  const configured = [];
  if (env.GEMINI_API_KEY) configured.push('gemini');
  if (env.OPENAI_API_KEY) configured.push('openai');
  if (configured.length === 0) return ['gemini'];
  if (configured.length === 1) return configured;

  const target = String(preferredOverride || runtimePrimaryProvider || 'gemini')
    .trim()
    .toLowerCase();
  if (target === 'openai') return ['openai', 'gemini'];
  return ['gemini', 'openai'];
}

/**
 * Chọn nhà cung cấp AI ưu tiên hiện tại (tương thích ngược với các caller cũ).
 */
function pickRandomConfiguredProvider() {
  return getPreferredProviderOrder()[0];
}

function setActiveProvider(nextProvider) {
  const clean = String(nextProvider || '').trim().toLowerCase();
  if (!ALLOWED_PROVIDERS.includes(clean)) {
    const err = new Error('Nhà cung cấp AI không hợp lệ. Chỉ hỗ trợ "gemini" hoặc "openai".');
    err.statusCode = 400;
    throw err;
  }
  runtimePrimaryProvider = clean;
  return runtimePrimaryProvider;
}

function getOpenAICompletionsEndpoint() {
  const base = String(env.OPENAI_BASE_URL || 'https://models.github.ai/inference')
    .trim()
    .replace(/\/+$/, '');
  if (base.endsWith('/chat/completions')) return base;
  return `${base}/chat/completions`;
}

function getProviderStatus() {
  return {
    activeProvider: runtimePrimaryProvider,
    providers: {
      gemini: {
        id: 'gemini',
        label: 'Gemini Free',
        configured: Boolean(env.GEMINI_API_KEY),
        model: env.GEMINI_MODEL,
        fallbackModels: env.GEMINI_FALLBACK_MODELS || []
      },
      openai: {
        id: 'openai',
        label: 'OpenAI Free',
        configured: Boolean(env.OPENAI_API_KEY),
        model: env.OPENAI_MODEL,
        baseUrl: env.OPENAI_BASE_URL
      }
    }
  };
}

function extractJsonFromText(rawText) {
  const trimmed = String(rawText || '').trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) return fenced[1].trim();
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

/**
 * Gọi OpenAI-compatible Chat Completions (hỗ trợ OpenAI API, GitHub Models Free gpt-4o-mini, OpenRouter Free)
 */
async function callOpenAIChat({
  systemInstruction,
  prompt,
  userContent,
  images = [],
  temperature = 0.45,
  jsonMode = true,
  apiKeyOverride,
  modelOverride,
  baseUrlOverride
}) {
  const apiKey = String(apiKeyOverride || env.OPENAI_API_KEY || '').trim();
  if (!apiKey) {
    const err = new Error(
      'Chưa cấu hình OPENAI_API_KEY trong file .env (hỗ trợ GitHub Models Free, OpenRouter Free hoặc OpenAI API).'
    );
    err.statusCode = 400;
    err.retryable = false;
    throw err;
  }

  const finalPrompt = String(prompt !== undefined ? prompt : userContent || '').trim();
  if (!finalPrompt) {
    const err = new Error('Nội dung prompt gửi tới OpenAI/OpenRouter bị rỗng.');
    err.statusCode = 400;
    err.retryable = false;
    throw err;
  }

  const model = String(modelOverride || env.OPENAI_MODEL || 'gpt-4o-mini').trim();
  const endpoint = baseUrlOverride
    ? `${String(baseUrlOverride).replace(/\/+$/, '')}/chat/completions`
    : getOpenAICompletionsEndpoint();

  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${apiKey}`
  };
  // OpenRouter khuyến nghị thêm HTTP-Referer / X-Title cho gói free
  if (endpoint.includes('openrouter.ai')) {
    headers['HTTP-Referer'] = env.PUBLIC_URL || 'http://localhost:3000';
    headers['X-Title'] = 'AI Quiz Studio';
  }

  const buildPayload = (useResponseFormat) => {
    const userMessageContent =
      Array.isArray(images) && images.length > 0
        ? [
            { type: 'text', text: finalPrompt },
            ...images.map((img) => ({
              type: 'image_url',
              image_url: {
                url: `data:${img.mimeType || 'image/jpeg'};base64,${img.base64}`
              }
            }))
          ]
        : finalPrompt;

    const p = {
      model,
      temperature,
      messages: [
        ...(systemInstruction ? [{ role: 'system', content: String(systemInstruction) }] : []),
        { role: 'user', content: userMessageContent }
      ]
    };
    if (useResponseFormat) {
      p.response_format = { type: 'json_object' };
    }
    return p;
  };

  const startedAt = Date.now();
  let res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify(buildPayload(Boolean(jsonMode)))
  });

  // Một số model free trên OpenRouter không hỗ trợ response_format: json_object -> tự thử lại không gắn response_format
  if (!res.ok && jsonMode && res.status === 400) {
    const firstErrText = await res.text().catch(() => '');
    if (/response_format|json_object|unsupported/i.test(firstErrText)) {
      console.warn(`[aiProviderRuntime] Model ${model} không hỗ trợ response_format, tự thử lại chế độ JSON thuần...`);
      res = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(buildPayload(false))
      });
    } else {
      recordAiUsage({
        provider: 'openai',
        model,
        latencyMs: Date.now() - startedAt,
        status: 'error',
        errorMessage: `HTTP ${res.status}: ${firstErrText.slice(0, 180)}`
      });
      const err = new Error(`OpenAI HTTP ${res.status}: ${firstErrText.slice(0, 220)}`);
      err.status = res.status;
      err.statusCode = res.status;
      throw err;
    }
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    recordAiUsage({
      provider: 'openai',
      model,
      latencyMs: Date.now() - startedAt,
      status: 'error',
      errorMessage: `HTTP ${res.status}: ${errText.slice(0, 180)}`
    });
    const err = new Error(`OpenAI HTTP ${res.status}: ${errText.slice(0, 220)}`);
    err.status = res.status;
    err.statusCode = res.status;
    throw err;
  }

  const json = await res.json();
  const rawText = json?.choices?.[0]?.message?.content || '';
  const usage = extractOpenAIUsage(json);
  const tokensUsed = usage.totalTokens;

  recordAiUsage({
    provider: 'openai',
    model,
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
    cachedTokens: usage.cachedTokens,
    totalTokens: usage.totalTokens,
    latencyMs: Date.now() - startedAt,
    status: 'success'
  });

  if (!jsonMode) {
    return { text: rawText, tokensUsed, usage, modelUsed: `openai:${model}` };
  }

  const jsonText = extractJsonFromText(rawText);
  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch (parseErr) {
    parseErr.isJsonParse = true;
    throw parseErr;
  }

  return { data: parsed, text: rawText, tokensUsed, usage, modelUsed: `openai:${model}` };
}

module.exports = {
  ALLOWED_PROVIDERS,
  getActiveProvider,
  getPreferredProviderOrder,
  pickRandomConfiguredProvider,
  setActiveProvider,
  getProviderStatus,
  getOpenAICompletionsEndpoint,
  callOpenAIChat
};
