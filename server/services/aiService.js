const { GoogleGenAI } = require('@google/genai');
const { z } = require('zod');
const env = require('../config/env');
const { getPreferredProviderOrder, callOpenAIChat } = require('./aiProviderRuntime');
const { extractGeminiUsage, recordAiUsage } = require('./tokenTelemetryService');
const {
  detectDocumentLanguage,
  resolveTargetLanguage,
  buildLanguageLockRule,
  inspectQuizLanguageMismatch,
  isTextMismatchedLanguage
} = require('./languageDetector');

const ALLOWED_MODELS = [
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite',
  'gemini-4-neon'
];

const ALLOWED_THINKING_LEVELS = ['LOW', 'MEDIUM', 'HIGH'];

const proposalItemSchema = z.object({
  key: z.string().min(1),
  title: z.string().min(3),
  goalType: z.enum(['icebreaker', 'minigame', 'assessment', 'custom_prompt']).catch('minigame'),
  goalLabel: z.string().min(2),
  recommended: z.boolean().optional().default(false),
  rationale: z.string().min(5),
  targetAudience: z.string().optional().default(''),
  questionCount: z.number().int().min(3).max(40),
  estimatedTotalSec: z.number().int().min(30),
  timePerQuestionRange: z.string().min(2),
  difficultyMix: z.object({
    easy: z.number().int().min(0),
    medium: z.number().int().min(0),
    hard: z.number().int().min(0)
  }),
  focusTopics: z.array(z.string()).min(1).max(10)
});

const proposalsResponseSchema = z.object({
  documentOverview: z.string().min(5),
  proposals: z.array(proposalItemSchema).min(2).max(4)
});

const questionSchema = z.object({
  section: z.string().default('Nội dung trọng tâm'),
  sourceRef: z.string().default('Tài liệu'),
  difficulty: z.enum(['easy', 'medium', 'hard']).catch('medium'),
  timeLimitSec: z.number().int().min(10).max(120),
  revealDurationSec: z.number().int().min(3).max(15).optional().default(5),
  question: z.string().min(5),
  options: z.array(z.string().min(1)).length(4),
  correctIndex: z.number().int().min(0).max(3),
  explanation: z.string().min(3)
});

const generatedQuizSchema = z.object({
  title: z.string().min(3),
  description: z.string().default(''),
  goalType: z.enum(['icebreaker', 'minigame', 'assessment', 'custom_prompt']).catch('minigame'),
  questions: z.array(questionSchema).min(1).max(40)
});

const importedOptionSchema = z.union([
  z.string(),
  z.object({
    text: z.string().optional().default(''),
    image: z.string().optional().default('')
  })
]);

const importedQuestionSchema = z.object({
  section: z.string().optional().default('Bộ đề nhập'),
  sourceRef: z.string().optional().default(''),
  difficulty: z.enum(['easy', 'medium', 'hard']).catch('medium'),
  timeLimitSec: z.number().int().min(10).max(120).optional().default(20),
  revealDurationSec: z.number().int().min(3).max(15).optional().default(5),
  question: z.string().min(1),
  questionImage: z.string().optional().default(''),
  options: z.array(importedOptionSchema).min(2).max(6),
  correctIndex: z.number().int().min(-1).max(5),
  explanation: z.string().optional().default('')
});

const importedQuizResponseSchema = z.object({
  hasAnswersProvided: z.boolean(),
  missingAnswerQuestions: z.array(z.number().int()).optional().default([]),
  title: z.string().min(2).optional().default('Bộ đề tải lên'),
  description: z.string().optional().default(''),
  questions: z.array(importedQuestionSchema).max(60)
});

function resolveClient(overrideApiKey, overrideModel, overrideThinkingLevel) {
  const apiKey = String(overrideApiKey || env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    console.error('[AI Config] Thiếu GEMINI_API_KEY trong môi trường máy chủ.');
    const err = new Error('Hệ thống đang bận, vui lòng thử lại sau ít phút.');
    err.statusCode = 503;
    err.code = 'AI_BUSY';
    err.retryAfterSec = 60;
    throw err;
  }
  const model = String(overrideModel || env.GEMINI_MODEL || 'gemini-3.5-flash').trim();
  const rawLevel = String(overrideThinkingLevel || env.GEMINI_THINKING_LEVEL || 'MEDIUM')
    .trim()
    .toUpperCase();
  const thinkingLevel = ALLOWED_THINKING_LEVELS.includes(rawLevel) ? rawLevel : 'MEDIUM';
  const ai = new GoogleGenAI({ apiKey });
  return { ai, model, thinkingLevel };
}

function extractJsonText(rawText) {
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

function formatGeminiError(err, model) {
  const raw = String(err?.message || err || '');
  console.error(`[AI Service Error] model=${model}:`, raw);

  if (
    raw.includes('RESOURCE_EXHAUSTED') ||
    raw.includes('"code":429') ||
    raw.includes('429') ||
    raw.includes('quota') ||
    raw.includes('UNAVAILABLE') ||
    raw.includes('overloaded') ||
    raw.includes('API_KEY_INVALID') ||
    raw.includes('API key not valid') ||
    err?.status === 429 ||
    err?.status === 503 ||
    err?.status === 401
  ) {
    const e = new Error('Hệ thống đang bận, vui lòng thử lại sau ít phút.');
    e.statusCode = err?.status === 429 || raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED') ? 429 : 503;
    e.code = 'AI_BUSY';
    e.retryAfterSec = 60;
    return e;
  }

  const fallbackErr = new Error('Hệ thống đang bận, vui lòng thử lại sau ít phút.');
  fallbackErr.statusCode = 503;
  fallbackErr.code = 'AI_BUSY';
  fallbackErr.retryAfterSec = 60;
  return fallbackErr;
}

async function callGeminiJson({
  ai,
  model,
  thinkingLevel = 'MEDIUM',
  systemInstruction,
  prompt,
  schema,
  temperature = 0.4
}) {
  const tryOpenAI = async () => {
    if (!env.OPENAI_API_KEY) return null;
    let lastErr = null;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const res = await callOpenAIChat({
          systemInstruction,
          prompt:
            attempt === 0
              ? prompt
              : `${prompt}\n\n[LƯU Ý SỬA LỖI]: Lần trước bị lỗi schema (${lastErr?.message}). Hãy CHỈ trả về JSON hợp lệ đúng schema.`,
          temperature,
          jsonMode: true
        });
        const validated = schema.safeParse(res.data);
        if (validated.success) return validated.data;
        lastErr = new Error(
          validated.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')
        );
      } catch (err) {
        lastErr = err;
        break;
      }
    }
    return null;
  };

  // Ưu tiên provider đang được cấu hình/chọn (mặc định Gemini hoặc OpenAI), tự động dự phòng chéo nếu lỗi
  const providerOrder = getPreferredProviderOrder();
  if (providerOrder[0] === 'openai' && env.OPENAI_API_KEY) {
    const openAiData = await tryOpenAI();
    if (openAiData) return openAiData;
    console.warn('[aiService] OpenAI không phản hồi, tự động chuyển dự phòng sang Gemini...');
  }

  const geminiModelChain = Array.from(
    new Set([model, ...(env.GEMINI_FALLBACK_MODELS || [])].filter(Boolean))
  );

  let lastError = null;
  for (let mIdx = 0; mIdx < geminiModelChain.length; mIdx += 1) {
    const activeModel = geminiModelChain[mIdx];
    for (let attempt = 0; attempt < 2; attempt += 1) {
      let response;
      const startedAt = Date.now();
      try {
        const config = {
          systemInstruction,
          responseMimeType: 'application/json',
          temperature
        };
        if (/gemini-(3|4)/i.test(activeModel) && thinkingLevel) {
          config.thinkingConfig = { thinkingLevel };
        }
        response = await ai.models.generateContent({
          model: activeModel,
          contents: attempt === 0
            ? prompt
            : `${prompt}\n\n[LƯU Ý SỬA LỖI]: Lần trả lời trước bị lỗi định dạng JSON (${lastError?.message}). Hãy CHỈ trả về JSON hợp lệ khớp đúng schema yêu cầu, không thêm giải thích bên ngoài.`,
          config
        });
        const usage = extractGeminiUsage(response);
        recordAiUsage({
          provider: 'gemini',
          model: activeModel,
          ...usage,
          latencyMs: Date.now() - startedAt,
          status: 'success'
        });
      } catch (apiErr) {
        recordAiUsage({
          provider: 'gemini',
          model: activeModel,
          latencyMs: Date.now() - startedAt,
          status: 'error',
          errorMessage: apiErr?.message || 'Gemini API error'
        });
        lastError = apiErr;
        const rawErr = String(apiErr?.message || '');
        const isTransient =
          apiErr?.status === 429 ||
          apiErr?.status === 503 ||
          apiErr?.status === 404 ||
          /429|503|404|quota|RESOURCE_EXHAUSTED|UNAVAILABLE|overloaded|NOT_FOUND/i.test(rawErr);
        // Nếu còn model dự phòng trong chuỗi Gemini -> chuyển sang model dự phòng trước khi đổi provider
        if (isTransient && mIdx < geminiModelChain.length - 1) {
          console.warn(`[aiService] Gemini model "${activeModel}" gặp lỗi tạm thời, thử model dự phòng tiếp theo...`);
          break;
        }
        // Nếu hết model Gemini và có OPENAI_API_KEY -> tự động fallback sang OpenAI
        if (env.OPENAI_API_KEY) {
          console.warn('[aiService] Gemini gặp sự cố, tự động chuyển dự phòng sang OpenAI...');
          const openAiData = await tryOpenAI();
          if (openAiData) return openAiData;
        }
        throw formatGeminiError(apiErr, activeModel);
      }

      const text = response.text || '';
      try {
        const parsedJson = JSON.parse(extractJsonText(text));
        const validated = schema.safeParse(parsedJson);
        if (validated.success) {
          return validated.data;
        }
        lastError = new Error(
          validated.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')
        );
      } catch (err) {
        lastError = err;
      }
    }
  }
  throw new Error(`Hệ thống AI trả về định dạng JSON chưa hợp lệ sau khi thử các model: ${lastError?.message}`);
}

/**
 * Tóm tắt tài liệu dài thành Markdown cô đọng bằng Gemini để tiết kiệm token tối đa
 */
async function summarizeDocumentMarkdown({
  originalName,
  extractedMarkdown,
  apiKey,
  model,
  thinkingLevel
}) {
  const { ai, model: resolvedModel, thinkingLevel: resolvedLevel } = resolveClient(
    apiKey,
    model,
    thinkingLevel
  );
  const clipped = String(extractedMarkdown || '').slice(0, 60000);
  const docLang = detectDocumentLanguage(clipped);
  const summarizeSystemInstruction =
    docLang.code === 'en'
      ? 'You are an expert educational content editor. Return pure concise Markdown organized clearly by ## Slide/Page/Sheet with high-density bullet points, preserving exact numbers, acronyms, technical terms, and key definitions. STRICT RULE: Write 100% in ENGLISH matching the source document.'
      : docLang.code === 'vi'
        ? 'Bạn là chuyên gia biên tập học liệu. Trả về thuần Markdown ngắn gọn, phân mục rõ theo ## Slide/Trang/Sheet, dùng gạch đầu dòng mật độ thông tin cao, giữ chính xác các con số, ký hiệu kỹ thuật và định nghĩa quan trọng. QUY TẮC BẮT BUỘC: Viết 100% bằng TIẾNG VIỆT khớp với tài liệu gốc (chỉ giữ nguyên tên riêng/mã thiết bị quốc tế như PLC, HMI...).'
        : 'You are an expert educational content editor. Return pure concise Markdown organized clearly by ## Slide/Page/Sheet, preserving exact numbers, terms, and definitions. STRICT RULE: Write 100% in the exact primary language of the source document.';

  const summarizePrompt =
    docLang.code === 'en'
      ? `Summarize the following source document into **concise Markdown** (100% in ENGLISH) for quiz generation context, without dropping figures, core concepts, workflows, comparisons, or Slide/Page/Sheet references.\n\nSource document (${originalName}):\n\n${clipped}`
      : `Hãy tóm tắt tài liệu sau thành định dạng **Markdown cô đọng** (100% bằng ${docLang.label}) để dùng làm ngữ cảnh sinh câu hỏi trắc nghiệm (tiết kiệm token tối đa nhưng KHÔNG bỏ sót số liệu, khái niệm cốt lõi, quy trình, so sánh và trích dẫn Slide/Trang/Sheet).\n\nTài liệu gốc (${originalName}):\n\n${clipped}`;

  const tryOpenAISummarize = async () => {
    if (!env.OPENAI_API_KEY) return null;
    try {
      const res = await callOpenAIChat({
        systemInstruction: summarizeSystemInstruction,
        prompt: summarizePrompt,
        temperature: 0.2,
        jsonMode: false
      });
      const md = String(res.text || '').trim();
      if (md) return { summaryMarkdown: md, modelUsed: res.modelUsed || env.OPENAI_MODEL };
    } catch (err) {
      console.warn('[aiService] OpenAI summarize fallback error:', err?.message);
    }
    return null;
  };

  if (getPreferredProviderOrder()[0] === 'openai' && env.OPENAI_API_KEY) {
    const openAiSum = await tryOpenAISummarize();
    if (openAiSum) return openAiSum;
  }

  const modelChain = Array.from(
    new Set([resolvedModel, ...(env.GEMINI_FALLBACK_MODELS || [])].filter(Boolean))
  );
  let lastApiErr = null;
  for (const activeModel of modelChain) {
    const startedAt = Date.now();
    try {
      const config = {
        systemInstruction: summarizeSystemInstruction,
        temperature: 0.2
      };
      if (/gemini-(3|4)/i.test(activeModel) && resolvedLevel) {
        config.thinkingConfig = { thinkingLevel: resolvedLevel };
      }
      const response = await ai.models.generateContent({
        model: activeModel,
        contents: summarizePrompt,
        config
      });
      const usage = extractGeminiUsage(response);
      recordAiUsage({
        featureAgent: 'studio_summarize',
        provider: 'gemini',
        model: activeModel,
        ...usage,
        latencyMs: Date.now() - startedAt,
        status: 'success'
      });
      const md = String(response.text || '').trim();
      if (md) {
        return { summaryMarkdown: md, modelUsed: activeModel };
      }
    } catch (apiErr) {
      lastApiErr = apiErr;
      recordAiUsage({
        featureAgent: 'studio_summarize',
        provider: 'gemini',
        model: activeModel,
        latencyMs: Date.now() - startedAt,
        status: 'error',
        errorMessage: apiErr?.message || 'Gemini summarize error'
      });
    }
  }

  const openAiFallback = await tryOpenAISummarize();
  if (openAiFallback) return openAiFallback;

  throw formatGeminiError(lastApiErr || new Error('Gemini không trả về nội dung tóm tắt.'), resolvedModel);
}

/**
 * Bước 1: Phân tích tóm tắt Markdown của các tài liệu + prompt -> Gợi ý 3-4 phương án bộ đề theo mục tiêu
 */
async function proposeQuizSets({ documents, userPrompt, apiKey, model, thinkingLevel }) {
  const { ai, model: resolvedModel, thinkingLevel: resolvedLevel } = resolveClient(
    apiKey,
    model,
    thinkingLevel
  );

  // Luôn dùng summary_markdown đã nén để tiết kiệm token ở bước đề xuất
  const contextMarkdown = documents
    .map((d, idx) => `--- TÀI LIỆU ${idx + 1}: ${d.original_name} (${d.unit_count} ${d.unit_label}) ---\n${d.summary_markdown}`)
    .join('\n\n')
    .slice(0, 28000);

  const rawSourceSample = documents
    .map((d) => d.extracted_markdown || d.summary_markdown || '')
    .join('\n')
    .slice(0, 25000);
  const targetLang = resolveTargetLanguage({ sourceText: rawSourceSample, userPrompt });
  const langRule = buildLanguageLockRule(targetLang);

  const systemInstruction = `Bạn là chuyên gia thiết kế bài kiểm tra & hoạt động tương tác sự kiện (Quiz Designer).
Nhiệm vụ của bạn là đọc bản tóm tắt Markdown của tài liệu người dùng tải lên kết hợp với Prompt yêu cầu, sau đó đề xuất 3 đến 4 phương án bộ đề trắc nghiệm phù hợp với các mục tiêu khác nhau.

${langRule}

Nguyên tắc bắt buộc:
0. ƯU TIÊN TUYỆT ĐỐI YÊU CẦU NGƯỜI DÙNG (USER PROMPT): Nếu người dùng nhập prompt cụ thể (đối tượng, mục tiêu, chủ đề trọng tâm, số câu hỏi, độ khó, phong cách, ngôn ngữ, hay yêu cầu thiết kế lại từ đề mẫu), TẤT CẢ các phương án đề xuất PHẢI phản ánh rõ yêu cầu đó, đặc biệt phương án "custom_prompt" (recommended: true) phải bám sát 100% từng ý trong prompt người dùng.
1. Mỗi phương án phải phục vụ một mục tiêu rõ ràng:
   - "icebreaker": Khởi động / Khuấy động nhanh (5-8 câu, 12-15s/câu, câu hỏi ngắn, dễ nhận diện).
   - "minigame": Mini-game Hội trường / Kiểm tra cốt lõi (10-12 câu, 15-25s/câu, cân bằng tốc độ & trọng tâm).
   - "assessment": Đánh giá chuyên sâu / Ôn tập học thuật (12-20 câu, 25-45s/câu, nhiều câu phân tích/tình huống/số liệu).
   - "custom_prompt": Nếu prompt người dùng chỉ định rõ yêu cầu đặc thù (số câu, chủ đề, đối tượng), tạo 1 phương án "custom_prompt" bám sát 100% prompt và đánh dấu recommended: true. Nếu prompt chung chung, đánh dấu recommended: true cho phương án phù hợp nhất.
2. "estimatedTotalSec" = tổng thời gian trả lời các câu + (số câu * 5 giây công bố đáp án) + 3 giây chuẩn bị.
3. "difficultyMix": tổng easy + medium + hard PHẢI bằng đúng "questionCount".
4. "focusTopics": nêu cụ thể các chủ đề / Slide / Trang / Sheet thực sự có trong tài liệu.
5. Trả về đúng JSON theo cấu trúc sau:
{
  "documentOverview": "Tóm tắt 2-3 câu về nội dung chính của bộ tài liệu",
  "proposals": [
    {
      "key": "opt_1",
      "title": "Tên phương án hấp dẫn",
      "goalType": "icebreaker | minigame | assessment | custom_prompt",
      "goalLabel": "Nhãn mục tiêu ngắn gọn (VD: Khởi động nhanh)",
      "recommended": true,
      "rationale": "Lý do cụ thể vì sao phương án này phù hợp dựa trên nội dung tài liệu",
      "targetAudience": "Đối tượng phù hợp",
      "questionCount": 10,
      "estimatedTotalSec": 253,
      "timePerQuestionRange": "15s – 25s",
      "difficultyMix": { "easy": 3, "medium": 5, "hard": 2 },
      "focusTopics": ["Chủ đề 1 (Slide 2-5)", "Chủ đề 2 (Slide 6-9)"]
    }
  ]
}`;

  const prompt = `YÊU CẦU CỦA NGƯỜI DÙNG (PROMPT):
${userPrompt || 'Hãy phân tích tài liệu và đề xuất các bộ đề phù hợp nhất cho nhiều mục tiêu khác nhau.'}

NỘI DUNG TÓM TẮT TÀI LIỆU (MARKDOWN):
${contextMarkdown}`;

  const data = await callGeminiJson({
    ai,
    model: resolvedModel,
    thinkingLevel: resolvedLevel,
    systemInstruction,
    prompt,
    schema: proposalsResponseSchema,
    temperature: 0.45
  });

  // Normalize difficultyMix sum just in case
  data.proposals = data.proposals.map((p, idx) => {
    const sum = p.difficultyMix.easy + p.difficultyMix.medium + p.difficultyMix.hard;
    if (sum !== p.questionCount) {
      const diff = p.questionCount - sum;
      p.difficultyMix.medium = Math.max(0, p.difficultyMix.medium + diff);
    }
    return { ...p, key: p.key || `opt_${idx + 1}` };
  });

  return { ...data, modelUsed: resolvedModel };
}

/**
 * Bước 2: Sinh bộ đề chi tiết (câu hỏi, 4 đáp án, giải thích, trích dẫn nguồn, thời lượng riêng từng câu)
 */
async function generateQuizFromProposal({
  documents,
  userPrompt,
  selectedProposal,
  customOverrides = {},
  apiKey,
  model,
  thinkingLevel
}) {
  const { ai, model: resolvedModel, thinkingLevel: resolvedLevel } = resolveClient(
    apiKey,
    model,
    thinkingLevel
  );

  const targetCount = Number(customOverrides.questionCount) || selectedProposal.questionCount || 10;
  const extraInstruction = String(customOverrides.extraPrompt || '').trim();

  // Ghép Markdown chi tiết (tự động fallback sang summary_markdown nếu tài liệu quá dài > 36k ký tự)
  let totalChars = 0;
  const docBlocks = documents.map((d, idx) => {
    const preferFull = (d.extracted_markdown || '').length <= 24000 && totalChars + (d.extracted_markdown || '').length <= 38000;
    const content = preferFull ? d.extracted_markdown : d.summary_markdown;
    totalChars += content.length;
    return `--- TÀI LIỆU ${idx + 1}: ${d.original_name} (${preferFull ? 'Chi tiết Markdown' : 'Tóm tắt Markdown'}) ---\n${content}`;
  });

  // Khóa ngôn ngữ theo tài liệu gốc (ưu tiên extracted_markdown nguyên bản) trừ khi prompt yêu cầu đổi ngôn ngữ rõ ràng
  const rawSourceSample = documents
    .map((d) => d.extracted_markdown || d.summary_markdown || '')
    .join('\n')
    .slice(0, 30000);
  const targetLang = resolveTargetLanguage({
    sourceText: rawSourceSample,
    userPrompt,
    extraInstruction
  });
  const langRule = buildLanguageLockRule(targetLang);

  const systemInstruction = `Bạn là chuyên gia biên soạn câu hỏi trắc nghiệm (Quiz Authoring AI) chính xác tuyệt đối theo tài liệu nguồn.

${langRule}

Quy tắc biên soạn:
0. ƯU TIÊN SỐ 1 — THỰC THI ĐẦY ĐỦ PROMPT NGƯỜI DÙNG: Nếu có "PROMPT BAN ĐẦU CỦA NGƯỜI DÙNG" hoặc "YÊU CẦU TINH CHỈNH BỔ SUNG", BẮT BUỘC tuân thủ tuyệt đối các chỉ dẫn cụ thể về chủ đề trọng tâm, đối tượng người học, văn phong, mức độ tư duy, loại tình huống/số liệu hoặc phạm vi loại trừ mà người dùng yêu cầu (nhưng vẫn bám sát nội dung tài liệu nguồn và đúng JSON schema).
1. Tạo CHÍNH XÁC ${targetCount} câu hỏi trắc nghiệm 4 lựa chọn (options.length === 4), chỉ có 1 đáp án đúng (correctIndex từ 0 đến 3).
2. Mọi câu hỏi PHẢI bám sát nội dung trong tài liệu được cung cấp, KHÔNG bịa đặt số liệu.
3. Gán "sourceRef" chính xác theo tiêu đề nguồn trong tài liệu (VD: "Slide 6", "Trang 4", "Sheet DoanhThu", "Mục 2").
4. Gán "timeLimitSec" (thời lượng trả lời riêng cho từng câu) hợp lý theo độ dài và độ khó của chính câu đó:
   - Câu "easy" (nhận diện nhanh, câu ngắn): 12–15 giây
   - Câu "medium" (hiểu khái niệm, đọc vừa): 20–25 giây
   - Câu "hard" (tình huống, số liệu, phân tích so sánh): 30–45 giây
5. Các đáp án nhiễu phải hợp lý, cùng văn phong, độ dài tương đương đáp án đúng (tránh lộ đáp án đúng vì quá dài).
6. Phân bổ đều vị trí đáp án đúng (0, 1, 2, 3), không dồn vào một đáp án duy nhất.
7. "explanation": giải thích ngắn gọn, rõ ràng kèm căn cứ từ tài liệu.
8. Trả về đúng JSON theo cấu trúc:
{
  "title": "Tên bộ đề",
  "description": "Mô tả ngắn mục tiêu & nội dung bộ đề",
  "goalType": "${selectedProposal.goalType}",
  "questions": [
    {
      "section": "Tên phần / chủ đề",
      "sourceRef": "Slide X / Trang Y / Sheet Z",
      "difficulty": "easy | medium | hard",
      "timeLimitSec": 20,
      "revealDurationSec": 5,
      "question": "Nội dung câu hỏi?",
      "options": ["Đáp án A", "Đáp án B", "Đáp án C", "Đáp án D"],
      "correctIndex": 0,
      "explanation": "Giải thích ngắn gọn dựa trên tài liệu."
    }
  ]
}`;

  const prompt = `NGÔN NGỮ BẮT BUỘC CHO TOÀN BỘ BỘ ĐỀ (100% KHÔNG LẪN LỘN): ${targetLang.label} (${targetLang.englishLabel})

=== YÊU CẦU BẮT BUỘC CỦA NGƯỜI DÙNG (ƯU TIÊN SỐ 1 — PHẢI THỰC THI ĐẦY ĐỦ) ===
- Prompt ban đầu: ${userPrompt || '(Không có yêu cầu thêm)'}
${extraInstruction ? `- Yêu cầu tinh chỉnh bổ sung: ${extraInstruction}\n` : ''}
PHƯƠNG ÁN BỘ ĐỀ ĐÃ CHỌN:
- Tên phương án: ${selectedProposal.title}
- Mục tiêu: ${selectedProposal.goalLabel} (${selectedProposal.goalType})
- Số lượng câu hỏi yêu cầu: ${targetCount}
- Phân bổ độ khó mong muốn: Dễ ${selectedProposal.difficultyMix?.easy ?? 3}, Trung bình ${selectedProposal.difficultyMix?.medium ?? 5}, Khó ${selectedProposal.difficultyMix?.hard ?? 2}
- Dải thời lượng mỗi câu: ${selectedProposal.timePerQuestionRange}
- Chủ đề trọng tâm: ${(selectedProposal.focusTopics || []).join(', ')}

TÀI LIỆU NGUỒN (MARKDOWN):
${docBlocks.join('\n\n')}`;

  let data = await callGeminiJson({
    ai,
    model: resolvedModel,
    thinkingLevel: resolvedLevel,
    systemInstruction,
    prompt,
    schema: generatedQuizSchema,
    temperature: 0.35
  });

  // Post-Generation Language Guard: tự động kiểm tra & sửa ngay nếu AI lỡ sinh lệch ngôn ngữ bất kỳ câu nào
  const check = inspectQuizLanguageMismatch(data, targetLang);
  if (check.hasMismatch) {
    try {
      const repairSystem =
        targetLang.code === 'vi'
          ? `Bạn là biên tập viên chuẩn hóa ngôn ngữ. Nhiệm vụ: chuyển đổi 100% các trường văn bản bị lệch sang TIẾNG VIỆT tự nhiên, chuẩn xác. Giữ NGUYÊN cấu trúc JSON, giữ NGUYÊN "correctIndex", "difficulty", "timeLimitSec", "revealDurationSec", "sourceRef", "goalType" và giữ nguyên mã thiết bị/tên riêng quốc tế (PLC, HMI, INVT GD200A...).`
          : `You are a language consistency editor. Rewrite all drifted text fields into 100% natural, accurate ENGLISH. Keep the EXACT JSON structure, keep "correctIndex", "difficulty", "timeLimitSec", "revealDurationSec", "sourceRef", "goalType", and keep proper nouns/model codes intact.`;

      const repairPrompt = `Ngôn ngữ bắt buộc (100%): ${targetLang.label} (${targetLang.englishLabel}).
Các câu bị phát hiện lệch ngôn ngữ (0-based): ${JSON.stringify(check.badQuestionIndices)}.
Hãy chuẩn hóa toàn bộ JSON bộ đề dưới đây về 100% ${targetLang.label} (không để sót câu hỏi/đáp án/giải thích nào khác ngôn ngữ):

${JSON.stringify(data, null, 2)}`;

      data = await callGeminiJson({
        ai,
        model: resolvedModel,
        thinkingLevel: resolvedLevel,
        systemInstruction: repairSystem,
        prompt: repairPrompt,
        schema: generatedQuizSchema,
        temperature: 0.1
      });
    } catch (repairErr) {
      console.warn('Language guard repair warning:', repairErr?.message);
    }
  }

  return { ...data, modelUsed: resolvedModel };
}

/**
 * Tạo lại 1 câu hỏi cụ thể trong Quiz Editor theo góp ý của người dùng
 */
async function regenerateSingleQuestion({
  currentQuestion,
  instruction,
  contextMarkdown,
  apiKey,
  model,
  thinkingLevel
}) {
  const { ai, model: resolvedModel, thinkingLevel: resolvedLevel } = resolveClient(
    apiKey,
    model,
    thinkingLevel
  );

  const currentText = [
    currentQuestion?.question,
    ...(Array.isArray(currentQuestion?.options) ? currentQuestion.options.map((o) => (typeof o === 'string' ? o : o?.text || '')) : []),
    currentQuestion?.explanation
  ].join(' ');
  const targetLang = resolveTargetLanguage({
    sourceText: contextMarkdown || currentText,
    userPrompt: instruction
  });
  const langRule = buildLanguageLockRule(targetLang);

  const systemInstruction = `Bạn là trợ lý biên soạn câu hỏi trắc nghiệm. Hãy viết lại 1 câu hỏi trắc nghiệm theo góp ý của người dùng, giữ đúng định dạng JSON 4 đáp án và thời lượng phù hợp (10-120 giây).

${langRule}

Trả về JSON:
{
  "section": "Tên phần",
  "sourceRef": "Slide/Trang/Sheet",
  "difficulty": "easy | medium | hard",
  "timeLimitSec": 20,
  "revealDurationSec": 5,
  "question": "Câu hỏi mới?",
  "options": ["A", "B", "C", "D"],
  "correctIndex": 0,
  "explanation": "Giải thích"
}`;

  const prompt = `CÂU HỎI HIỆN TẠI:
${JSON.stringify(currentQuestion, null, 2)}

YÊU CẦU CHỈNH SỬA / TẠO LẠI:
${instruction || 'Hãy viết lại câu hỏi này hay hơn, rõ ràng hơn và ít gây hiểu nhầm hơn.'}

${contextMarkdown ? `NGỮ CẢNH TÀI LIỆU (MARKDOWN):\n${contextMarkdown.slice(0, 12000)}` : ''}`;

  let data = await callGeminiJson({
    ai,
    model: resolvedModel,
    thinkingLevel: resolvedLevel,
    systemInstruction,
    prompt,
    schema: questionSchema,
    temperature: 0.5
  });

  const optionsJoined = Array.isArray(data.options) ? data.options.join(' ') : '';
  if (
    isTextMismatchedLanguage(data.question, targetLang) ||
    isTextMismatchedLanguage(optionsJoined, targetLang) ||
    isTextMismatchedLanguage(data.explanation, targetLang)
  ) {
    try {
      data = await callGeminiJson({
        ai,
        model: resolvedModel,
        thinkingLevel: resolvedLevel,
        systemInstruction: `Chuẩn hóa 100% các trường văn bản của câu hỏi trắc nghiệm sang ${targetLang.label} (${targetLang.englishLabel}), giữ nguyên correctIndex, difficulty, timeLimitSec, revealDurationSec, sourceRef và các mã kỹ thuật quốc tế.`,
        prompt: JSON.stringify(data, null, 2),
        schema: questionSchema,
        temperature: 0.1
      });
    } catch {
      // keep original data if repair fails
    }
  }

  return { question: data, modelUsed: resolvedModel };
}

function extractMediaMarkerFromText(rawStr) {
  let text = String(rawStr ?? '');
  let foundUrl = '';

  const tagRe = /\[\[IMG:(\/api\/media\/[A-Za-z0-9_-]+)\]\]/g;
  let m;
  while ((m = tagRe.exec(text)) !== null) {
    if (!foundUrl) foundUrl = m[1];
  }
  text = text.replace(tagRe, ' ');

  const mdImgRe = /!\[[^\]]*\]\((\/api\/media\/[A-Za-z0-9_-]+)(?:\?[^)]*)?\)/g;
  while ((m = mdImgRe.exec(text)) !== null) {
    if (!foundUrl) foundUrl = m[1];
  }
  text = text.replace(mdImgRe, ' ');

  const cleanUrl = (val) => {
    const match = String(val || '').match(/(\/api\/media\/[A-Za-z0-9_-]+)/);
    return match ? match[1] : '';
  };

  return {
    text: text.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim(),
    image: foundUrl || ''
  };
}

function parseSourceMarkdownMediaBlocks(quizMarkdown) {
  const lines = String(quizMarkdown || '').split(/\r?\n/);
  const qStartRe = /^\s*(?:\*{1,2})?(?:Câu|Bài|Question)\s*(\d+)\s*[:.)\-]/i;
  const optStartRe = /^\s*(?:\*{1,2})?\(?([A-Fa-f])\)?\s*[.):]\s*(.*)$/;
  const blocks = [];
  let cur = null;
  let activeOptIdx = -1;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (/^(-{2,}\s*HẾT\s*-{2,}|ĐÁP ÁN|BẢNG ĐÁP ÁN|HƯỚNG DẪN CHẤM)/i.test(line)) break;

    const qm = line.match(qStartRe);
    if (qm) {
      if (cur) blocks.push(cur);
      cur = { qNum: Number(qm[1]), stemImages: [], optImages: {} };
      activeOptIdx = -1;
      const imgs = Array.from(line.matchAll(/\[\[IMG:(\/api\/media\/[A-Za-z0-9_-]+)\]\]/g)).map((x) => x[1]);
      cur.stemImages.push(...imgs);
      continue;
    }

    if (!cur) continue;

    const om = line.match(optStartRe);
    if (om) {
      activeOptIdx = om[1].toUpperCase().charCodeAt(0) - 65;
      const imgs = Array.from(line.matchAll(/\[\[IMG:(\/api\/media\/[A-Za-z0-9_-]+)\]\]/g)).map((x) => x[1]);
      if (imgs.length > 0) {
        cur.optImages[activeOptIdx] = cur.optImages[activeOptIdx] || [];
        cur.optImages[activeOptIdx].push(...imgs);
      }
      continue;
    }

    const lineImgs = Array.from(line.matchAll(/\[\[IMG:(\/api\/media\/[A-Za-z0-9_-]+)\]\]/g)).map((x) => x[1]);
    if (lineImgs.length > 0) {
      if (activeOptIdx >= 0) {
        cur.optImages[activeOptIdx] = cur.optImages[activeOptIdx] || [];
        cur.optImages[activeOptIdx].push(...lineImgs);
      } else {
        cur.stemImages.push(...lineImgs);
      }
    }
  }
  if (cur) blocks.push(cur);
  return blocks;
}

function postProcessImportedQuestionsWithMedia(questions, quizMarkdown) {
  const sourceBlocks = parseSourceMarkdownMediaBlocks(quizMarkdown);
  const cleanDirectUrl = (v) => {
    const m = String(v || '').match(/(\/api\/media\/[A-Za-z0-9_-]+)/);
    return m ? m[1] : '';
  };

  return (questions || []).map((q, idx) => {
    const stemExtracted = extractMediaMarkerFromText(q.question);
    let questionImage = cleanDirectUrl(q.questionImage) || stemExtracted.image;

    const srcRefNumMatch = String(q.sourceRef || '').match(/(\d+)/);
    const qNum = srcRefNumMatch ? Number(srcRefNumMatch[1]) : idx + 1;
    const matchedSrc =
      sourceBlocks[idx] && sourceBlocks.length === questions.length
        ? sourceBlocks[idx]
        : sourceBlocks.find((b) => b.qNum === qNum) || null;

    if (!questionImage && matchedSrc && matchedSrc.stemImages.length > 0) {
      questionImage = matchedSrc.stemImages[0];
    }

    const normalizedOpts = (q.options || []).map((opt, oi) => {
      const rawText = typeof opt === 'string' ? opt : opt?.text ?? '';
      const rawImg = typeof opt === 'object' && opt ? opt.image || '' : '';
      const optExtracted = extractMediaMarkerFromText(rawText);
      const strippedPrefix = optExtracted.text.replace(/^(?:\(?[A-Fa-f]\)?\s*[.):]\s*)+/, '').trim();
      let optImage = cleanDirectUrl(rawImg) || optExtracted.image;
      if (!optImage && matchedSrc && matchedSrc.optImages[oi]?.length > 0) {
        optImage = matchedSrc.optImages[oi][0];
      }
      return {
        text: strippedPrefix || (optImage ? '' : `Phương án ${String.fromCharCode(65 + oi)}`),
        image: optImage
      };
    });

    return {
      ...q,
      question: stemExtracted.text || (questionImage ? 'Quan sát hình minh họa và chọn đáp án đúng:' : `(Câu ${idx + 1})`),
      questionImage,
      options: normalizedOpts
    };
  });
}

/**
 * Trích xuất & render nguyên bản bộ đề có sẵn từ file tải lên (BẮT BUỘC có đáp án đi kèm)
 */
async function extractQuizFromUploadedFile({
  quizMarkdown,
  answerMarkdown = '',
  answerKeyText = '',
  originalName = 'Bo_De',
  customTitle = '',
  apiKey,
  model,
  thinkingLevel
}) {
  const { ai, model: resolvedModel, thinkingLevel: resolvedLevel } = resolveClient(
    apiKey,
    model,
    thinkingLevel
  );

  const systemInstruction = `Bạn là bộ trích xuất dữ liệu đề thi trắc nghiệm chính xác tuyệt đối (Quiz Parser).
Nhiệm vụ của bạn là ĐỌC VÀ RENDER LẠI NGUYÊN VĂN các câu hỏi trắc nghiệm, hình ảnh đính kèm và phương án trả lời từ tài liệu người dùng tải lên, đối chiếu với đáp án đi kèm mà người dùng cung cấp.

QUY TẮC BẮT BUỘC:
1. KHÔNG tự bịa thêm câu hỏi mới, KHÔNG tự chế đáp án đúng nếu tài liệu/bảng đáp án không cung cấp!
2. Giữ nguyên văn nội dung câu hỏi và các phương án trả lời (cắt bỏ tiền tố "A.", "B.", "C.", "D." ở đầu mỗi option text để app tự đánh nhãn).
3. BẢO TOÀN 100% HÌNH ẢNH CÂU HỎI & ĐÁP ÁN (\`[[IMG:/api/media/...]]\`):
   - Nếu trong phần dẫn đề / thân câu hỏi có thẻ \`[[IMG:/api/media/img_xxx]]\`, hãy gán đúng đường dẫn \`"/api/media/img_xxx"\` vào trường \`"questionImage"\` của câu hỏi đó (và xóa thẻ \`[[IMG:...]]\` khỏi \`"question"\`).
   - Nếu trong từng phương án A, B, C, D có thẻ \`[[IMG:/api/media/img_yyy]]\`, hãy trả phương án đó dưới dạng object \`{ "text": "nội dung chữ nếu có (hoặc chuỗi rỗng)", "image": "/api/media/img_yyy" }\` (TUYỆT ĐỐI KHÔNG làm mất ảnh của đáp án!).
4. Xác định "correctIndex" (0-based: A=0, B=1, C=2, D=3...) DỰA HOÀN TOÀN vào đáp án người dùng cung cấp (trong file bộ đề, file đáp án riêng, hoặc bảng đáp án dán kèm).
5. QUAN TRỌNG VỀ KIỂM TRA ĐÁP ÁN:
   - Nếu KHÔNG tìm thấy đáp án cho câu hỏi nào, đặt "correctIndex": -1 cho câu đó và thêm số thứ tự câu (1-based) vào mảng "missingAnswerQuestions".
   - Chỉ đặt "hasAnswersProvided": true khi TẤT CẢ các câu hỏi trích xuất được đều có đáp án rõ ràng từ dữ liệu người dùng cung cấp (missingAnswerQuestions rỗng).
   - Nếu người dùng không cung cấp đáp án (tài liệu chỉ có câu hỏi, không có đáp án/key nào đi kèm), BẮT BUỘC đặt "hasAnswersProvided": false.
6. Tự động ước lượng "difficulty" ("easy" | "medium" | "hard") và "timeLimitSec" (15s cho câu ngắn/dễ, 20-25s cho câu trung bình, 30-45s cho câu dài/tính toán/tình huống) cho từng câu.
7. Nếu tài liệu có lời giải thích cho đáp án, trích xuất vào "explanation" (nếu không có thì để chuỗi rỗng "").
8. Trả về đúng JSON theo cấu trúc:
{
  "hasAnswersProvided": true,
  "missingAnswerQuestions": [],
  "title": "Tên bộ đề",
  "description": "Mô tả ngắn bộ đề",
  "questions": [
    {
      "section": "Phần / Chủ đề (nếu có)",
      "sourceRef": "Câu 1",
      "difficulty": "easy | medium | hard",
      "timeLimitSec": 20,
      "revealDurationSec": 5,
      "question": "Nội dung câu hỏi nguyên văn?",
      "questionImage": "/api/media/img_xxx hoặc chuỗi rỗng",
      "options": [
        { "text": "Phương án A", "image": "" },
        { "text": "Phương án B", "image": "" },
        { "text": "Phương án C", "image": "" },
        { "text": "Phương án D", "image": "" }
      ],
      "correctIndex": 0,
      "explanation": "Giải thích (nếu có)"
    }
  ]
}`;

  const prompt = `TÊN TỆP BỘ ĐỀ: ${originalName}
${customTitle ? `TÊN BỘ ĐỀ NGƯỜI DÙNG ĐẶT: ${customTitle}\n` : ''}
=== NỘI DUNG FILE BỘ ĐỀ ===
${String(quizMarkdown || '').slice(0, 42000)}

${answerMarkdown ? `=== NỘI DUNG FILE ĐÁP ÁN ĐI KÈM ===\n${String(answerMarkdown).slice(0, 14000)}\n` : ''}
${answerKeyText ? `=== BẢNG ĐÁP ÁN NGƯỜI DÙNG DÁN KÈM ===\n${String(answerKeyText).slice(0, 8000)}\n` : ''}`;

  const data = await callGeminiJson({
    ai,
    model: resolvedModel,
    thinkingLevel: resolvedLevel,
    systemInstruction,
    prompt,
    schema: importedQuizResponseSchema,
    temperature: 0.1
  });

  if (!data.questions || data.questions.length === 0) {
    const err = new Error(
      'Không trích xuất được câu hỏi trắc nghiệm nào từ file tải lên. Vui lòng kiểm tra lại định dạng bộ đề.'
    );
    err.statusCode = 400;
    throw err;
  }

  const missingFromQuestions = [];
  data.questions.forEach((q, idx) => {
    if (q.correctIndex < 0 || q.correctIndex >= q.options.length) {
      missingFromQuestions.push(idx + 1);
    }
  });
  const allMissing = Array.from(
    new Set([...(data.missingAnswerQuestions || []), ...missingFromQuestions])
  ).sort((a, b) => a - b);

  if (!data.hasAnswersProvided || allMissing.length > 0) {
    const missingHint =
      allMissing.length > 0 && allMissing.length <= 15
        ? ` (thiếu đáp án ở câu: ${allMissing.join(', ')})`
        : '';
    const err = new Error(
      `Bộ đề tải lên chưa có đầy đủ đáp án đi kèm${missingHint}. Tính năng này yêu cầu phải cung cấp đáp án của bộ đề (trong file, tải kèm file đáp án riêng, hoặc dán bảng đáp án như "1A, 2B, 3C...").`
    );
    err.statusCode = 400;
    throw err;
  }

  const cleanedQuestions = postProcessImportedQuestionsWithMedia(data.questions, quizMarkdown);

  return {
    title: customTitle || data.title || originalName.replace(/\.[^.]+$/, ''),
    description: data.description || `Bộ đề nhập trực tiếp từ tệp ${originalName}`,
    questions: cleanedQuestions,
    modelUsed: resolvedModel
  };
}

module.exports = {
  ALLOWED_MODELS,
  ALLOWED_THINKING_LEVELS,
  summarizeDocumentMarkdown,
  proposeQuizSets,
  generateQuizFromProposal,
  regenerateSingleQuestion,
  extractQuizFromUploadedFile
};
