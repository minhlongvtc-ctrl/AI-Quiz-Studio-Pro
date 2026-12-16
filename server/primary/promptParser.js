const { GoogleGenAI } = require('@google/genai');
const env = require('../config/env');
const { getPreferredProviderOrder, callOpenAIChat } = require('../services/aiProviderRuntime');
const { extractGeminiUsage, recordAiUsage } = require('../services/tokenTelemetryService');
const { getCurriculumProfile } = require('./curriculumMatrix');
const { VIET_ILLUS_IDS } = require('./vectorRenderer');
const { validateSkinnedTextNumbers } = require('./mathValidator');
const { validateAndBuildVietnameseExam } = require('./vietnameseValidator');

const BACKOFF_DELAYS_MS = [1500, 3000, 5000, 8000];

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getGeminiClient() {
  const apiKey = String(env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    const err = new Error('Hệ thống AI chưa được cấu hình khóa API.');
    err.statusCode = 400;
    err.retryable = false;
    throw err;
  }
  const primaryModel = String(env.GEMINI_MODEL || 'gemini-3.5-flash').trim();
  const fallbacks = Array.isArray(env.GEMINI_FALLBACK_MODELS) ? env.GEMINI_FALLBACK_MODELS : [];
  const modelChain = Array.from(new Set([primaryModel, ...fallbacks].filter(Boolean)));
  return { ai: new GoogleGenAI({ apiKey }), primaryModel, modelChain };
}

function extractJsonString(rawText) {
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
 * Phân loại lỗi gọi AI tách bạch hoàn toàn với lỗi parse JSON
 */
function classifyAiError(err) {
  if (err?.isJsonParse) {
    return { kind: 'json_parse', statusCode: 502, retryable: true, skipModel: false };
  }
  const status = Number(err?.status || err?.statusCode || 0);
  const raw = String(err?.message || err || '');
  const lower = raw.toLowerCase();

  if (
    status === 401 ||
    status === 403 ||
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('invalid_api_key')
  ) {
    return { kind: 'auth', statusCode: 401, retryable: false, skipModel: true };
  }

  if (
    status === 404 ||
    lower.includes('not_found') ||
    lower.includes('no longer available') ||
    (lower.includes('limit: 0') && lower.includes('free tier'))
  ) {
    return { kind: 'model_unavailable', statusCode: 503, retryable: true, skipModel: true };
  }

  if (
    status === 503 ||
    lower.includes('503') ||
    lower.includes('unavailable') ||
    lower.includes('overloaded') ||
    lower.includes('high demand')
  ) {
    return { kind: 'overloaded', statusCode: 503, retryable: true, skipModel: false };
  }

  if (
    status === 429 ||
    lower.includes('429') ||
    lower.includes('resource_exhausted') ||
    lower.includes('rate limit') ||
    lower.includes('quota')
  ) {
    return { kind: 'rate_limit', statusCode: 429, retryable: true, skipModel: false };
  }

  if (
    status === 500 ||
    status === 502 ||
    status === 504 ||
    lower.includes('fetch failed') ||
    lower.includes('econnreset') ||
    lower.includes('etimedout') ||
    lower.includes('socket hang up') ||
    lower.includes('network')
  ) {
    return { kind: 'network', statusCode: 503, retryable: true, skipModel: false };
  }

  return { kind: 'unknown', statusCode: status || 502, retryable: true, skipModel: false };
}

/**
 * Fallback chéo sang provider OpenAI-compatible (OpenAI / Groq) nếu được cấu hình trong .env
 */
async function callOpenAICompatibleFallback({
  providerName,
  endpoint,
  apiKey,
  model,
  systemInstruction,
  prompt,
  temperature = 0.45
}) {
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model,
      temperature,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemInstruction },
        { role: 'user', content: prompt }
      ]
    })
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    const err = new Error(`${providerName} HTTP ${res.status}: ${errText.slice(0, 180)}`);
    err.status = res.status;
    throw err;
  }

  const json = await res.json();
  const rawText = json?.choices?.[0]?.message?.content || '';
  const jsonText = extractJsonString(rawText);
  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch (parseErr) {
    parseErr.isJsonParse = true;
    throw parseErr;
  }

  const tokensUsed = Number(json?.usage?.total_tokens) || 0;
  return { data: parsed, tokensUsed, modelUsed: `${providerName}:${model}` };
}

/**
 * Gọi AI kiên cường (Resilient AI Caller):
 * - Tách bạch lỗi API (503/429/network) khỏi lỗi parse JSON
 * - Tự động retry theo backoff tăng dần: 1.5s -> 3s -> 5s -> 8s
 * - Tự động chuyển sang model dự phòng ổn định khi model chính quá tải hoặc không khả dụng
 * - Hỗ trợ fallback chéo sang Groq / OpenAI nếu người dùng đã cấu hình API key trong .env
 */
async function callAiWithResilience({
  systemInstruction,
  prompt,
  thinkingLevel = 'MEDIUM',
  temperature = 0.45,
  preferredProvider = null
}) {
  const providerOrder = getPreferredProviderOrder(preferredProvider);
  const activeProv = providerOrder[0] || 'gemini';
  const hasGemini = Boolean(env.GEMINI_API_KEY);
  const hasOpenAI = Boolean(env.OPENAI_API_KEY);

  if (!hasGemini && !hasOpenAI) {
    const err = new Error('Chưa cấu hình GEMINI_API_KEY hoặc OPENAI_API_KEY trong file .env.');
    err.statusCode = 400;
    err.retryable = false;
    throw err;
  }

  let lastErr = null;
  let lastClass = { kind: 'unknown', statusCode: 503, retryable: true };

  // Helper chạy OpenAI (hỗ trợ OpenAI API / GitHub Models Free / OpenRouter Free)
  const tryOpenAIProvider = async () => {
    if (!hasOpenAI) return null;
    let jsonHint = '';
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const finalPrompt = jsonHint ? `${prompt}\n\n${jsonHint}` : prompt;
        return await callOpenAIChat({
          systemInstruction,
          prompt: finalPrompt,
          temperature,
          jsonMode: true
        });
      } catch (err) {
        lastErr = err;
        lastClass = classifyAiError(err);
        if (lastClass.kind === 'json_parse') {
          jsonHint =
            '[LƯU Ý ĐỊNH DẠNG]: Lần trả lời trước bị lỗi cú pháp JSON. Hãy CHỈ trả về JSON hợp lệ 100%, không thêm chữ ngoài dấu ngoặc nhọn.';
        } else {
          jsonHint = '';
        }
        if (lastClass.skipModel || lastClass.kind === 'auth') break;
        if (attempt === 0 && lastClass.retryable) {
          console.warn(`[AI Resilience] OpenAI (${env.OPENAI_MODEL}) gặp ${lastClass.kind}, thử lại sau 1500ms...`);
          await sleep(1500);
        }
      }
    }
    return null;
  };

  // Helper chạy chuỗi Gemini (model chính -> các model dự phòng)
  const tryGeminiProvider = async () => {
    if (!hasGemini) return null;
    const { ai, modelChain } = getGeminiClient();
    let backoffStep = 0;

    for (let mIdx = 0; mIdx < modelChain.length; mIdx += 1) {
      const modelName = modelChain[mIdx];
      const maxAttemptsForModel = 2;
      let jsonHint = '';

      for (let attempt = 0; attempt < maxAttemptsForModel; attempt += 1) {
        try {
          const contents = jsonHint ? `${prompt}\n\n${jsonHint}` : prompt;
          const config = {
            systemInstruction,
            responseMimeType: 'application/json',
            temperature
          };
          if (/gemini-(3|4)/i.test(modelName) && thinkingLevel) {
            config.thinkingConfig = { thinkingLevel };
          }

          const startedAt = Date.now();
          const response = await ai.models.generateContent({
            model: modelName,
            contents,
            config
          });

          const usage = extractGeminiUsage(response);
          recordAiUsage({
            provider: 'gemini',
            model: modelName,
            ...usage,
            latencyMs: Date.now() - startedAt,
            status: 'success'
          });

          const rawText = response.text || '';
          const jsonText = extractJsonString(rawText);
          let parsed;
          try {
            parsed = JSON.parse(jsonText);
          } catch (parseErr) {
            parseErr.isJsonParse = true;
            throw parseErr;
          }

          const tokensUsed = usage.totalTokens;
          return { data: parsed, tokensUsed, modelUsed: modelName };
        } catch (err) {
          if (!err?.isJsonParse) {
            recordAiUsage({
              provider: 'gemini',
              model: modelName,
              status: 'error',
              errorMessage: err?.message || 'Gemini primary error'
            });
          }
          lastErr = err;
          lastClass = classifyAiError(err);

          if (lastClass.kind === 'json_parse') {
            jsonHint =
              '[LƯU Ý ĐỊNH DẠNG]: Lần trả lời trước bị lỗi cú pháp JSON. Hãy CHỈ trả về JSON hợp lệ 100%, không thêm ký tự ngoài dấu ngoặc nhọn.';
          } else {
            jsonHint = '';
          }

          if (lastClass.skipModel) {
            break;
          }

          const delay = BACKOFF_DELAYS_MS[Math.min(backoffStep, BACKOFF_DELAYS_MS.length - 1)];
          backoffStep += 1;

          if ((lastClass.kind === 'overloaded' || lastClass.kind === 'rate_limit') && mIdx < modelChain.length - 1) {
            console.warn(
              `[AI Resilience] Model "${modelName}" gặp ${lastClass.kind}, chuyển sang model dự phòng sau ${delay}ms...`
            );
            await sleep(Math.min(delay, 2000));
            break;
          }

          const isLastTryOverall =
            mIdx === modelChain.length - 1 && attempt === maxAttemptsForModel - 1;
          if (!isLastTryOverall && lastClass.retryable) {
            const jitter = Math.floor(Math.random() * 250);
            console.warn(
              `[AI Resilience] Model "${modelName}" thử lại lần ${attempt + 2} sau ${delay + jitter}ms (${lastClass.kind})`
            );
            await sleep(delay + jitter);
          }
        }
      }
    }
    return null;
  };

  // Thứ tự ưu tiên 2 chiều theo lựa chọn người dùng (Gemini ↔ OpenAI)
  if (activeProv === 'openai' && hasOpenAI) {
    const openAiRes = await tryOpenAIProvider();
    if (openAiRes) return openAiRes;
    if (hasGemini) {
      console.warn('[AI Resilience] OpenAI gặp sự cố, tự động chuyển dự phòng sang Gemini...');
      const gemRes = await tryGeminiProvider();
      if (gemRes) return gemRes;
    }
  } else {
    const gemRes = await tryGeminiProvider();
    if (gemRes) return gemRes;
    if (hasOpenAI) {
      console.warn('[AI Resilience] Gemini gặp sự cố, tự động chuyển dự phòng sang OpenAI...');
      const openAiRes = await tryOpenAIProvider();
      if (openAiRes) return openAiRes;
    }
  }

  // Fallback bổ sung sang Groq nếu được cấu hình trong .env
  if (env.GROQ_API_KEY) {
    try {
      console.warn(`[AI Resilience] Đang chuyển dự phòng sang Groq (${env.GROQ_MODEL})...`);
      return await callOpenAICompatibleFallback({
        providerName: 'groq',
        endpoint: 'https://api.groq.com/openai/v1/chat/completions',
        apiKey: env.GROQ_API_KEY,
        model: env.GROQ_MODEL,
        systemInstruction,
        prompt,
        temperature
      });
    } catch (extErr) {
      lastErr = extErr;
      lastClass = classifyAiError(extErr);
    }
  }

  // Tạo thông báo thân thiện, không lộ chi tiết kỹ thuật/model ra frontend
  let userMessage = 'Hệ thống đang bận, vui lòng thử lại sau ít phút.';
  let code = 'AI_BUSY';
  let retryAfterSec = 60;
  if (lastClass.kind === 'network') {
    userMessage = 'Kết nối tới máy chủ tạm thời bị gián đoạn. Vui lòng kiểm tra mạng và thử lại sau ít phút.';
  } else if (lastClass.kind === 'json_parse') {
    userMessage = 'Hệ thống đang bận, vui lòng thử lại sau ít phút.';
  }

  const finalErr = new Error(userMessage);
  finalErr.statusCode = lastClass.statusCode || 503;
  finalErr.retryable = true;
  finalErr.code = code;
  finalErr.retryAfterSec = retryAfterSec;
  finalErr.causeMessage = lastErr?.message || '';
  throw finalErr;
}

// Giữ alias nội bộ để các hàm gọi bên dưới gọn gàng
const callGeminiStrictJson = callAiWithResilience;

/**
 * BƯỚC 1 CHO MÔN TOÁN: Phân tích Prompt người dùng (~150 tokens).
 * Nếu prompt rỗng -> 0 token, trả ngay defaults!
 */
async function parseMathPromptSpec(prompt, defaults = {}) {
  const cleanPrompt = String(prompt || '').trim();
  const base = {
    grade: Math.min(5, Math.max(1, Number(defaults.grade) || 1)),
    term: defaults.term || 'ck1',
    count: Math.min(10, Math.max(1, Number(defaults.count) || 1)),
    theme: '',
    focusNotes: cleanPrompt,
    schoolName: defaults.schoolName || '',
    academicYear: defaults.academicYear || '2026 – 2027',
    enableSkinning: Boolean(cleanPrompt)
  };

  if (!cleanPrompt) {
    return { spec: base, tokensUsed: 0, usedAi: false };
  }

  try {
    const { data, tokensUsed } = await callGeminiStrictJson({
      thinkingLevel: 'LOW',
      temperature: 0.1,
      systemInstruction:
        'Bạn là bộ phân tích yêu cầu soạn đề Toán Tiểu học (Lớp 1-5) siêu gọn. Chỉ trích xuất JSON cấu hình từ prompt giáo viên.',
      prompt: `Phân tích yêu cầu sau thành JSON:
Prompt: "${cleanPrompt}"
Mặc định hiện tại: grade=${base.grade}, term="${base.term}", count=${base.count}.

Trả về JSON đúng các trường:
{
  "grade": 1..5 (giữ mặc định nếu prompt không nêu rõ lớp),
  "term": "gk1" | "ck1" | "gk2" | "ck2" (giữ mặc định nếu không nêu rõ),
  "count": 1..10 (giữ mặc định nếu không nêu rõ số đề),
  "theme": "chủ đề bối cảnh bài toán có lời văn nếu giáo viên yêu cầu (vd: ngày Tết, nông trại, thể thao, môi trường), nếu không có thì để chuỗi rỗng",
  "focusNotes": "tóm tắt các yêu cầu chuyên môn / dạng bài / độ khó cụ thể trong prompt (vd: tăng bài toán tìm quy luật, tập trung phép nhân, nhiều bài thực tế), nếu không có để chuỗi rỗng",
  "schoolName": "tên trường nếu có trong prompt, không thì chuỗi rỗng",
  "academicYear": "năm học nếu có, không thì giữ nguyên",
  "enableSkinning": true nếu có theme hoặc yêu cầu tùy biến nội dung, ngược lại false
}`
    });

    const termAllowed = ['gk1', 'ck1', 'gk2', 'ck2'];
    const parsedTheme = String(data.theme || '').trim();
    const parsedFocus = String(data.focusNotes || '').trim() || cleanPrompt;
    return {
      spec: {
        grade: Math.min(5, Math.max(1, Number(data.grade) || base.grade)),
        term: termAllowed.includes(data.term) ? data.term : base.term,
        count: Math.min(10, Math.max(1, Number(data.count) || base.count)),
        theme: parsedTheme,
        focusNotes: parsedFocus,
        schoolName: String(data.schoolName || base.schoolName || '').trim(),
        academicYear: String(data.academicYear || base.academicYear || '2026 – 2027').trim(),
        enableSkinning: Boolean(data.enableSkinning || parsedTheme || cleanPrompt)
      },
      tokensUsed,
      usedAi: true
    };
  } catch (_err) {
    // Fallback an toàn nhưng vẫn GIỮ NGUYÊN cleanPrompt để bước tùy biến AI phía sau thực thi
    return { spec: base, tokensUsed: 0, usedAi: false };
  }
}

/**
 * BƯỚC 3 TÙY CHỌN CHO MÔN TOÁN: Micro-Skinning (~120 tokens/đề)
 * Chỉ bọc ngữ cảnh câu chuyện theo chủ đề cho bài toán có lời văn, giữ nguyên 100% số liệu & đáp số.
 */
async function skinMathWordProblems(exams, theme) {
  const cleanTheme = String(theme || '').trim();
  if (!cleanTheme || !Array.isArray(exams) || exams.length === 0) {
    return { exams, tokensUsed: 0, skinnedCount: 0 };
  }

  const targets = [];
  exams.forEach((ex, exIdx) => {
    const essays = ex.sections?.[1]?.items || [];
    essays.forEach((es, esIdx) => {
      const origText = es.prompt || es.problemText;
      if (es.type === 'math_word_problem' && origText) {
        targets.push({ exIdx, esIdx, original: origText });
      }
    });
  });

  if (targets.length === 0) {
    return { exams, tokensUsed: 0, skinnedCount: 0 };
  }

  try {
    const { data, tokensUsed } = await callGeminiStrictJson({
      thinkingLevel: 'LOW',
      temperature: 0.6,
      systemInstruction:
        'Bạn là giáo viên Toán Tiểu học Việt Nam. Viết lại bối cảnh câu chuyện của bài toán theo chủ đề yêu cầu, NHƯNG BẮT BUỘC GIỮ NGUYÊN 100% MỌI CON SỐ, ĐƠN VỊ VÀ PHÉP TÍNH GỐC.',
      prompt: `Chủ đề mong muốn: "${cleanTheme}".
Hãy viết lại bối cảnh tự nhiên, trong sáng cho học sinh Tiểu học đối với danh sách bài toán sau (KHÔNG ĐƯỢC thay đổi bất kỳ con số nào):
${JSON.stringify(targets.map((t, i) => ({ id: i, text: t.original })), null, 2)}

Trả về JSON:
{
  "rewritten": [
    { "id": 0, "text": "..." }
  ]
}`
    });

    let skinnedCount = 0;
    const list = Array.isArray(data?.rewritten) ? data.rewritten : [];
    list.forEach((row) => {
      const target = targets[Number(row?.id)];
      if (!target) return;
      const candidate = String(row?.text || '').trim();
      if (validateSkinnedTextNumbers(target.original, candidate)) {
        const targetItem = exams[target.exIdx].sections[1].items[target.esIdx];
        if (targetItem.prompt !== undefined) targetItem.prompt = candidate;
        else targetItem.problemText = candidate;
        skinnedCount += 1;
      }
    });

    return { exams, tokensUsed, skinnedCount };
  } catch (_err) {
    return { exams, tokensUsed: 0, skinnedCount: 0 };
  }
}

/**
 * BƯỚC 3 NÂNG CAO CHO MÔN TOÁN: Thực thi trực tiếp Prompt yêu cầu của giáo viên bằng AI
 * - Cá nhân hóa bối cảnh tất cả bài toán có lời văn theo chủ đề/yêu cầu (bảo toàn 100% số liệu & đáp số)
 * - Tùy biến tới 2 câu trắc nghiệm không dùng hình vẽ (text-only) mỗi đề theo đúng dạng bài/yêu cầu chuyên môn trong prompt
 *   (VD: tăng bài toán tìm quy luật, bài thực tế, câu hỏi vận dụng, phép tính đặc thù...) nhưng vẫn đảm bảo chuẩn lớp 1–5 & đúng đáp án.
 */
async function applyMathPromptCustomizations(exams, userPrompt, spec = {}) {
  const cleanPrompt = String(userPrompt || '').trim();
  const cleanTheme = String(spec?.theme || '').trim();
  if (!cleanPrompt || !Array.isArray(exams) || exams.length === 0) {
    return { exams, tokensUsed: 0, skinnedCount: 0, customizedMcqCount: 0 };
  }

  const grade = Number(spec?.grade || exams[0]?.grade || 1);
  const wordTargets = [];
  const mcqTargets = [];

  exams.forEach((ex, exIdx) => {
    const essays = ex.sections?.[1]?.items || [];
    essays.forEach((es, esIdx) => {
      const origText = es.prompt || es.problemText;
      if (es.type === 'math_word_problem' && origText) {
        wordTargets.push({ id: wordTargets.length, exIdx, esIdx, original: origText });
      }
    });

    const mcqs = ex.sections?.[0]?.items || [];
    // Chọn tối đa 2 câu trắc nghiệm không có hình vẽ (visual) ở cuối phần trắc nghiệm để AI tùy biến sát prompt
    const textOnlyIndices = [];
    mcqs.forEach((q, qIdx) => {
      const hasOptionVisual = Array.isArray(q.options) && q.options.some((o) => o && typeof o === 'object' && o.visual);
      if (!q.visual && !hasOptionVisual && typeof q.question === 'string' && q.question.trim()) {
        textOnlyIndices.push(qIdx);
      }
    });
    const pickedMcqIndices = textOnlyIndices.slice(-2);
    pickedMcqIndices.forEach((qIdx) => {
      const q = mcqs[qIdx];
      mcqTargets.push({
        id: mcqTargets.length,
        exIdx,
        qIdx,
        optionCount: Array.isArray(q.options) ? q.options.length : 4,
        level: q.level || 2,
        strand: q.strand || 'Số và phép tính',
        question: q.question,
        options: (q.options || []).map((o) => (typeof o === 'object' ? String(o.text ?? '') : String(o ?? ''))),
        correctIndex: q.correctIndex
      });
    });
  });

  if (wordTargets.length === 0 && mcqTargets.length === 0) {
    return { exams, tokensUsed: 0, skinnedCount: 0, customizedMcqCount: 0 };
  }

  try {
    const { data, tokensUsed } = await callAiWithResilience({
      thinkingLevel: 'MEDIUM',
      temperature: 0.45,
      systemInstruction: `Bạn là chuyên gia biên soạn đề Toán Tiểu học Lớp ${grade} chuẩn CTGDPT 2018 & Thông tư 27.
Nhiệm vụ của bạn là THỰC THI TRỰC TIẾP yêu cầu Prompt của giáo viên lên các câu hỏi được cung cấp, đồng thời đảm bảo độ chính xác toán học 100%.
QUY TẮC BẮT BUỘC:
1. Với danh sách "wordProblems": viết lại bối cảnh câu chuyện theo đúng chủ đề/yêu cầu trong Prompt giáo viên, nhưng BẮT BUỘC GIỮ NGUYÊN 100% MỌI CON SỐ, ĐƠN VỊ VÀ PHÉP TÍNH GỐC để đáp số không thay đổi.
2. Với danh sách "mcqs": tùy biến hoặc viết mới câu hỏi trắc nghiệm sao cho phản ánh rõ nhất yêu cầu trong Prompt giáo viên (VD: dạng bài tìm quy luật, bối cảnh chủ đề yêu cầu, phép tính trọng tâm, tình huống thực tế phù hợp Lớp ${grade}). Giữ đúng số lượng phương án (optionCount), các phương án KHÔNG được trùng nhau, và kiểm tra tính toán thật kỹ để "correctIndex" (0-based) chính xác tuyệt đối 100%.
3. Chỉ trả về JSON hợp lệ theo schema yêu cầu.`,
      prompt: `=== YÊU CẦU BẮT BUỘC CỦA GIÁO VIÊN (PROMPT) ===
"${cleanPrompt}"
${cleanTheme ? `Chủ đề nổi bật: "${cleanTheme}"` : ''}
Khối lớp: Toán Lớp ${grade}.

DANH SÁCH BÀI TOÁN LỜI VĂN CẦN VIẾT LẠI BỐI CẢNH (GIỮ NGUYÊN 100% SỐ LIỆU):
${JSON.stringify(wordTargets.map((t) => ({ id: t.id, text: t.original })), null, 2)}

DANH SÁCH CÂU TRẮC NGHIỆM CÓ THỂ TÙY BIẾN THEO PROMPT:
${JSON.stringify(
  mcqTargets.map((m) => ({
    id: m.id,
    optionCount: m.optionCount,
    level: m.level,
    strand: m.strand,
    currentQuestion: m.question
  })),
  null,
  2
)}

TRẢ VỀ JSON ĐÚNG SCHEMA:
{
  "wordProblems": [
    { "id": 0, "text": "Đề bài lời văn đã viết lại đúng chủ đề, giữ nguyên 100% con số gốc" }
  ],
  "mcqs": [
    {
      "id": 0,
      "question": "Nội dung câu hỏi trắc nghiệm bám sát prompt giáo viên?",
      "options": ["Đáp án 1", "Đáp án 2", "Đáp án 3", "Đáp án 4"],
      "correctIndex": 0,
      "explanation": "Giải thích ngắn gọn, chính xác"
    }
  ]
}`
    });

    let skinnedCount = 0;
    const rewrittenWords = Array.isArray(data?.wordProblems) ? data.wordProblems : [];
    rewrittenWords.forEach((row) => {
      const target = wordTargets[Number(row?.id)];
      if (!target) return;
      const candidate = String(row?.text || '').trim();
      if (validateSkinnedTextNumbers(target.original, candidate)) {
        const targetItem = exams[target.exIdx].sections[1].items[target.esIdx];
        if (targetItem.prompt !== undefined) targetItem.prompt = candidate;
        else targetItem.problemText = candidate;
        skinnedCount += 1;
      }
    });

    let customizedMcqCount = 0;
    const rewrittenMcqs = Array.isArray(data?.mcqs) ? data.mcqs : [];
    rewrittenMcqs.forEach((row) => {
      const target = mcqTargets[Number(row?.id)];
      if (!target) return;
      const nextQ = String(row?.question || '').trim();
      const rawOpts = Array.isArray(row?.options) ? row.options.map((o) => String(o || '').trim()).filter(Boolean) : [];
      const uniqueOpts = Array.from(new Set(rawOpts.map((o) => o.toLowerCase())));
      const nextCorrect = Number(row?.correctIndex);

      if (
        nextQ.length >= 8 &&
        rawOpts.length === target.optionCount &&
        uniqueOpts.length === target.optionCount &&
        Number.isInteger(nextCorrect) &&
        nextCorrect >= 0 &&
        nextCorrect < rawOpts.length
      ) {
        const mcqItem = exams[target.exIdx].sections[0].items[target.qIdx];
        mcqItem.question = nextQ;
        mcqItem.options = rawOpts;
        mcqItem.correctIndex = nextCorrect;
        if (row?.explanation && String(row.explanation).trim()) {
          mcqItem.explanation = String(row.explanation).trim();
        }
        customizedMcqCount += 1;
      }
    });

    return { exams, tokensUsed, skinnedCount, customizedMcqCount };
  } catch (err) {
    console.warn('[applyMathPromptCustomizations] Fallback to base math exams:', err?.message || err);
    return { exams, tokensUsed: 0, skinnedCount: 0, customizedMcqCount: 0 };
  }
}

/**
 * Xây dựng prompt Shared-Passage Micro-JSON cho môn Tiếng Việt theo đúng chuẩn CTGDPT 2018 & TT27 (Lớp 1–5)
 */
function buildVietnamesePrompt({ grade, term, batchCount, startNumber, userPrompt }) {
  const profile = getCurriculumProfile('vietnamese', grade, term);
  const sc = profile.scoring;
  const readCompPts = sc.readComprehension;
  const illusList = VIET_ILLUS_IDS.join(', ');

  let gradeSpecText = '';
  if (grade === 1) {
    gradeSpecText = `
- **Lớp 1 (${profile.termLabel})** — Tổng điểm Đọc hiểu = ${readCompPts} điểm (+ ${sc.readAloud} điểm đọc thành tiếng = 10đ); Viết = 10 điểm (${sc.writingMain}đ tập chép + ${sc.writingExercise}đ bài tập):
  - Bài đọc ngắn 40–70 chữ, trong sáng, giàu tính giáo dục, phù hợp trẻ 6–7 tuổi (chia 2–3 đoạn ngắn).
  - readingMcqs: ĐÚNG 3 câu trắc nghiệm, mỗi câu ĐÚNG 3 phương án ["...", "...", "..."] (A, B, C), điểm lần lượt [0.5, 0.5, 1] (tổng 2 điểm).
  - readingOpenQuestions: ĐÚNG 1 câu tự luận đọc hiểu (1 điểm, level 3, lineCount: 2). Tổng Đọc hiểu = ĐÚNG ${readCompPts} điểm.
  - writing:
    - copyTitle: tiêu đề đoạn tập chép.
    - copyText: 1 đoạn ngắn 25–35 chữ (có thể lấy từ bài đọc hoặc liên quan cùng chủ đề).
    - orthography: { pairLabel: chọn 1 cặp chuẩn trong "c/k", "g/gh", "ng/ngh", items: ĐÚNG 4 cụm từ ngắn có dấu "..." ở vị trí âm đầu (vd: "con ...á", "...ế gỗ") và "answer" đúng quy tắc chính tả tiếng Việt! }
    - rhymes: { items: ĐÚNG 4 cụm từ có chỗ chấm "...", "correct" là vần đúng, "distractor" là vần dễ nhầm (vd: "an/ang", "ăt/ăc", "uôn/uông", "iên/iêng"). }
    - matchSentences: { left: 3 cụm chủ ngữ, right: 3 cụm vị ngữ tương ứng theo đúng thứ tự index 0,1,2 (hệ thống sẽ tự xáo). }`;
  } else if (grade <= 3) {
    const mcqCount = grade === 2 ? 5 : 6;
    const passageWords = grade === 2 ? '110–150 chữ' : '150–200 chữ';
    const pairHint = grade === 2 ? 'c/k, g/gh, ng/ngh hoặc s/x, ch/tr' : 'l/n, s/x, ch/tr hoặc dấu hỏi/ngã';
    gradeSpecText = `
- **Lớp ${grade} (${profile.termLabel})** — Tổng điểm Đọc hiểu = ${readCompPts} điểm (+ ${sc.readAloud} điểm đọc thành tiếng = 10đ); Viết = 10 điểm (${sc.dictation}đ chính tả + ${sc.composition}đ viết đoạn văn):
  - Bài đọc dài ${passageWords}, câu chuyện gần gũi, nhân văn (3–4 đoạn).
  - readingMcqs: ĐÚNG ${mcqCount} câu trắc nghiệm (mỗi câu ĐÚNG 4 phương án A, B, C, D), trong đó 2 câu cuối hỏi Kiến thức tiếng Việt (từ chỉ sự vật/hoạt động/đặc điểm, câu nêu hoạt động/đặc điểm, biện pháp so sánh/dấu câu tùy lớp ${grade}).
  - readingOpenQuestions: ĐÚNG 2 câu tự luận đọc hiểu / luyện từ và câu. Tổng điểm toàn bộ phần Đọc hiểu (readingMcqs + readingOpenQuestions) PHẢI ĐÚNG BẰNG ${readCompPts} điểm.
  - writing:
    - dictationTitle: tên đoạn nghe – viết (có thể trích từ bài đọc hoặc cùng chủ đề).
    - dictationText: đoạn văn khoảng ${grade === 2 ? '50–60 chữ' : '65–75 chữ'} để giáo viên đọc cho HS nghe – viết.
    - orthography: { pairLabel: "${pairHint.split(',')[0]}", items: 4 cụm từ điền chính tả có "..." và "answer". }
    - essayPrompt: đề bài viết đoạn văn ${grade === 2 ? '4–5 câu' : '6–8 câu'} liên quan chủ đề bài đọc.
    - essayHints: 3 câu hỏi gợi ý ngắn giúp HS triển khai đoạn văn.`;
  } else {
    const passageWords = grade === 4 ? '200–250 chữ' : '240–300 chữ';
    const ltvcHint =
      grade === 4
        ? 'danh từ/động từ/tính từ, chủ ngữ/vị ngữ, nhân hóa, dấu ngoặc kép/gạch ngang'
        : 'từ đồng nghĩa/đa nghĩa, kết từ, đại từ, câu ghép, liên kết câu bằng lặp từ/thay thế';
    gradeSpecText = `
- **Lớp ${grade} (${profile.termLabel})** — Tổng điểm Đọc hiểu = ${readCompPts} điểm (+ ${sc.readAloud} điểm đọc thành tiếng = 10đ); Viết = ${sc.essay} điểm (bài văn hoàn chỉnh):
  - Bài đọc văn học/thông tin dài ${passageWords} (3–4 đoạn giàu hình ảnh).
  - readingMcqs: ĐÚNG 6 câu trắc nghiệm (mỗi câu ĐÚNG 4 phương án A, B, C, D, mỗi câu 0.5 hoặc 1 điểm), gồm 3–4 câu đọc hiểu + 2–3 câu Luyện từ và câu (${ltvcHint}).
  - readingOpenQuestions: ĐÚNG 2 câu tự luận (1 câu cảm thụ/nêu ý nghĩa bài đọc, 1 câu thực hành LTVC như đặt câu/xác định CN-VN/tìm từ). Tổng điểm toàn bộ phần Đọc hiểu (readingMcqs + readingOpenQuestions) PHẢI ĐÚNG BẰNG ${readCompPts} điểm.
  - writing:
    - essayChoices: mảng 1 hoặc 2 đề bài Tập làm văn chuẩn lớp ${grade} (${grade === 4 ? 'tả cây cối / tả con vật / kể lại câu chuyện' : 'tả phong cảnh / tả người / nêu ý kiến'}).
    - essayHints: 3 gợi ý bố cục Mở bài – Thân bài – Kết bài ngắn gọn.`;
  }

  const userNote = userPrompt
    ? `\n=== YÊU CẦU BẮT BUỘC CỦA GIÁO VIÊN (ƯU TIÊN SỐ 1 — PHẢI THỰC THI ĐẦY ĐỦ) ===\n"${userPrompt}"\n(Bài đọc, hệ thống câu hỏi đọc hiểu, bài tập luyện từ và câu, chính tả và đề tập làm văn PHẢI bám sát tuyệt đối chủ đề, thể loại và yêu cầu riêng của giáo viên ở trên!)\n`
    : '\nChọn các chủ đề đa dạng, trong sáng (gia đình, mái trường, thiên nhiên, loài vật, lòng nhân ái), KHÔNG trùng lặp giữa các đề.';

  return `Hãy tạo ĐÚNG ${batchCount} đề kiểm tra Tiếng Việt lớp ${grade} (${profile.termLabel}) đánh số từ Đề ${startNumber} đến Đề ${startNumber + batchCount - 1}.
${userNote}
${gradeSpecText}

Quy định minh họa: BẮT BUỘC chọn 1 "illustrationId" phù hợp sát nhất với nội dung bài đọc từ danh sách cố định: [${illusList}].
(VD: mái trường/cây phượng/lớp học -> "school_tree"; gia đình/ngôi nhà -> "house"; hoa/mùa xuân -> "flower"; mèo/thú cưng -> "cat"; sách/học tập -> "open_book"; diều -> "kite").

Trả về JSON theo cấu trúc chính xác:
{
  "exams": [
    {
      "examNumber": ${startNumber},
      "passage": {
        "title": "Tên bài đọc",
        "paragraphs": ["Đoạn 1...", "Đoạn 2..."],
        "author": "(Theo ... hoặc Sưu tầm)",
        "illustrationId": "school_tree"
      },
      "readingLoud": {
        "excerpt": "Đoạn trích đọc thành tiếng lấy từ bài đọc",
        "oralQuestion": "1 câu hỏi vấn đáp ngắn về đoạn đọc",
        "oralAnswer": "Gợi ý trả lời ngắn"
      },
      "readingMcqs": [
        {
          "question": "Nội dung câu hỏi?",
          "options": ["A...", "B...", "C..."],
          "correctIndex": 0,
          "points": 1,
          "level": 1,
          "strand": "Đọc hiểu văn bản",
          "explanation": "Giải thích ngắn"
        }
      ],
      "readingOpenQuestions": [
        {
          "question": "Câu hỏi tự luận?",
          "sampleAnswer": "Gợi ý đáp án",
          "points": 1,
          "level": 3,
          "strand": "Đọc hiểu văn bản"
        }
      ],
      "writing": {
        "copyTitle": "...",
        "copyText": "...",
        "dictationTitle": "...",
        "dictationText": "...",
        "orthography": {
          "pairLabel": "c/k",
          "items": [{ "prompt": "con ...á", "answer": "c" }]
        },
        "rhymes": {
          "items": [{ "prompt": "con v...", "correct": "oi", "distractor": "ôi" }]
        },
        "matchSentences": {
          "left": ["..."],
          "right": ["..."]
        },
        "essayPrompt": "...",
        "essayChoices": ["..."],
        "essayHints": ["..."]
      }
    }
  ]
}`;
}

/**
 * Sinh hàng loạt 1–10 đề Tiếng Việt (Lớp 1–5) qua Shared-Passage Micro-JSON + Vietnamese Validator
 * Hỗ trợ giãn cách nhẹ (~300ms), concurrency tối đa 2 và retry độc lập từng đề hỏng thay vì làm sập cả bộ đề.
 */
async function generateVietnameseBatch({
  grade = 1,
  term = 'ck1',
  count = 1,
  prompt = '',
  schoolName = '',
  academicYear = '2026 – 2027',
  authorHeader = ''
}) {
  const g = Math.min(5, Math.max(1, Number(grade) || 1));
  const totalCount = Math.min(10, Math.max(1, Number(count) || 1));

  // Chia nhỏ mỗi lần gọi AI tối đa 2 đề để JSON không bị dài/cắt cụt
  const chunks = [];
  for (let start = 1; start <= totalCount; start += 2) {
    const batchCount = Math.min(2, totalCount - start + 1);
    chunks.push({ startNumber: start, batchCount });
  }

  let totalTokens = 0;
  const examMap = new Map();
  const allFixes = [];
  const failedExamNums = [];
  let lastChunkErr = null;

  const systemInstruction =
    'Bạn là chuyên gia biên soạn đề kiểm tra môn Tiếng Việt bậc Tiểu học theo CTGDPT 2018 và Thông tư 27/2020/TT-BGDĐT (sửa đổi theo TT 89/2026). Ngôn ngữ trong sáng, chuẩn chính tả tiếng Việt tuyệt đối. Khi có mục "YÊU CẦU BẮT BUỘC CỦA GIÁO VIÊN", BẮT BUỘC ưu tiên thực thi đầy đủ mọi yêu cầu về chủ đề bài đọc, thể loại, trọng tâm kiến thức và đề viết. Chỉ trả về JSON.';

  // Chạy concurrency tối đa 2 chunk đồng thời kèm giãn cách nhẹ 300ms
  for (let i = 0; i < chunks.length; i += 2) {
    const pair = chunks.slice(i, i + 2);
    const settled = await Promise.allSettled(
      pair.map(async (ch, idxInPair) => {
        if (idxInPair > 0) await sleep(300);
        const userPromptText = buildVietnamesePrompt({
          grade: g,
          term,
          batchCount: ch.batchCount,
          startNumber: ch.startNumber,
          userPrompt: prompt
        });

        const { data, tokensUsed } = await callAiWithResilience({
          thinkingLevel: 'MEDIUM',
          temperature: 0.6,
          systemInstruction,
          prompt: userPromptText
        });

        return { ch, data, tokensUsed };
      })
    );

    settled.forEach((outcome, idxInPair) => {
      const ch = pair[idxInPair];
      if (outcome.status === 'fulfilled') {
        const { data, tokensUsed } = outcome.value;
        totalTokens += tokensUsed;
        const rawList = Array.isArray(data?.exams) ? data.exams : [];
        for (let k = 0; k < ch.batchCount; k += 1) {
          const examNum = ch.startNumber + k;
          const rawExam = rawList[k];
          if (rawExam && rawExam.passage) {
            const { exam, fixes } = validateAndBuildVietnameseExam(rawExam, {
              grade: g,
              term,
              examNumber: examNum,
              schoolName,
              academicYear,
              authorHeader
            });
            examMap.set(examNum, exam);
            allFixes.push(...fixes);
          } else {
            failedExamNums.push(examNum);
          }
        }
      } else {
        lastChunkErr = outcome.reason;
        for (let k = 0; k < ch.batchCount; k += 1) {
          failedExamNums.push(ch.startNumber + k);
        }
      }
    });

    if (i + 2 < chunks.length) {
      await sleep(300);
    }
  }

  // Retry độc lập từng đề bị hỏng (nếu có) thay vì làm sập cả bộ đề
  for (const examNum of failedExamNums) {
    try {
      await sleep(350);
      const singlePrompt = buildVietnamesePrompt({
        grade: g,
        term,
        batchCount: 1,
        startNumber: examNum,
        userPrompt: prompt
      });
      const { data, tokensUsed } = await callAiWithResilience({
        thinkingLevel: 'MEDIUM',
        temperature: 0.6,
        systemInstruction,
        prompt: singlePrompt
      });
      totalTokens += tokensUsed;
      const rawExam = Array.isArray(data?.exams) ? data.exams[0] : data;
      const { exam, fixes } = validateAndBuildVietnameseExam(rawExam || {}, {
        grade: g,
        term,
        examNumber: examNum,
        schoolName,
        academicYear,
        authorHeader
      });
      examMap.set(examNum, exam);
      allFixes.push(...fixes);
    } catch (singleErr) {
      lastChunkErr = singleErr;
    }
  }

  const allExams = Array.from(examMap.values()).sort((a, b) => a.examNumber - b.examNumber);
  if (allExams.length === 0) {
    throw lastChunkErr || new Error('Hệ thống AI tạm thời quá tải, chưa tạo được đề. Vui lòng thử lại.');
  }

  return {
    exams: allExams,
    tokensUsed: totalTokens,
    fixes: allFixes
  };
}

/**
 * Đổi nhanh 1 phần của đề Tiếng Việt (VD: đổi bài đọc + câu hỏi đọc hiểu, hoặc đổi riêng phần viết)
 */
async function rerollVietnameseBlock(examDoc, blockScope = 'reading', instruction = '') {
  const { exams, tokensUsed } = await generateVietnameseBatch({
    grade: examDoc.grade,
    term: examDoc.term,
    count: 1,
    prompt:
      instruction ||
      `Tạo nội dung hoàn toàn mới, khác chủ đề với bài "${examDoc.sections?.[0]?.passage?.title || ''}".`,
    schoolName: examDoc.meta?.schoolName || '',
    academicYear: examDoc.meta?.academicYear || '2026 – 2027',
    authorHeader: examDoc.meta?.authorHeader || ''
  });

  const fresh = exams[0];
  const nextDoc = JSON.parse(JSON.stringify(examDoc));

  if (blockScope === 'reading') {
    nextDoc.sections[0] = fresh.sections[0];
    nextDoc.teacherPack.readingSlip = fresh.teacherPack.readingSlip;
    nextDoc.answerKey.readingMcqs = fresh.answerKey.readingMcqs;
    nextDoc.answerKey.readingOpen = fresh.answerKey.readingOpen;
  } else if (blockScope === 'writing') {
    nextDoc.sections[1] = fresh.sections[1];
    nextDoc.teacherPack.dictationSlip = fresh.teacherPack.dictationSlip;
    nextDoc.teacherPack.essayRubric = fresh.teacherPack.essayRubric;
    nextDoc.answerKey.writing = fresh.answerKey.writing;
  } else {
    fresh.examNumber = examDoc.examNumber;
    return { exam: fresh, tokensUsed };
  }

  nextDoc.cognitiveMatrix = fresh.cognitiveMatrix;
  return { exam: nextDoc, tokensUsed };
}

module.exports = {
  callAiWithResilience,
  classifyAiError,
  parseMathPromptSpec,
  skinMathWordProblems,
  applyMathPromptCustomizations,
  generateVietnameseBatch,
  rerollVietnameseBlock
};
