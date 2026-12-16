/**
 * Bộ nhận diện ngôn ngữ tài liệu nguồn & kiểm tra hậu kỳ (Language Guard)
 * Đảm bảo tài liệu tiếng Việt -> 100% bộ đề tiếng Việt, tài liệu tiếng Anh -> 100% bộ đề tiếng Anh,
 * không bao giờ lẫn lộn câu hỏi tiếng Anh với giải thích tiếng Việt.
 */

const VI_DIACRITIC_RE =
  /[ăâđêôơưàáạảãằắặẳẵầấậẩẫèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/gi;

const VI_STOPWORDS = new Set([
  'của', 'và', 'các', 'trong', 'được', 'cho', 'với', 'là', 'này', 'không',
  'từ', 'theo', 'khi', 'để', 'như', 'một', 'những', 'có', 'tại', 'về',
  'nào', 'sau', 'đây', 'giúp', 'dùng', 'bằng', 'trên', 'dưới', 'giữa',
  'nhất', 'phần', 'câu', 'đáp', 'án', 'giải', 'thích', 'quy', 'trình',
  'chức', 'năng', 'mục', 'đích', 'thiết', 'bị', 'hệ', 'thống', 'máy'
]);

const EN_STOPWORDS = new Set([
  'the', 'and', 'of', 'to', 'in', 'is', 'for', 'with', 'that', 'are',
  'from', 'which', 'what', 'how', 'why', 'when', 'where', 'who', 'does',
  'do', 'can', 'will', 'should', 'would', 'this', 'these', 'those', 'into',
  'main', 'purpose', 'following', 'correct', 'statement', 'process', 'used',
  'between', 'about', 'during', 'through', 'because', 'while', 'both', 'each'
]);

function stripNoise(text) {
  return String(text || '')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\b[A-Z]{2,}[0-9A-Z/-]*\b/g, ' ') // Bỏ mã thiết bị / từ viết tắt (PLC, HMI, GD200A, INVT...)
    .replace(/[0-9_#*=|~`<>[\](){}\\/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function countLanguageSignals(rawText) {
  const cleaned = stripNoise(rawText);
  const letters = (cleaned.match(/[a-zA-Z\u00C0-\u024F\u1E00-\u1EFF]/g) || []).length;
  const viDiacritics = (cleaned.match(VI_DIACRITIC_RE) || []).length;
  const words = cleaned
    .toLowerCase()
    .split(/[^a-zA-Z\u00C0-\u024F\u1E00-\u1EFF]+/)
    .filter((w) => w.length >= 2);

  let viStopCount = 0;
  let enStopCount = 0;
  for (const w of words) {
    if (VI_STOPWORDS.has(w)) viStopCount += 1;
    if (EN_STOPWORDS.has(w)) enStopCount += 1;
  }

  const diacriticRatio = letters > 0 ? viDiacritics / letters : 0;
  return {
    letters,
    wordCount: words.length,
    viDiacritics,
    diacriticRatio,
    viStopCount,
    enStopCount
  };
}

/**
 * Xác định ngôn ngữ chính của tài liệu nguồn.
 * @returns {{ code: 'vi' | 'en' | 'other', label: string, englishLabel: string }}
 */
function detectDocumentLanguage(text) {
  const sample = String(text || '').slice(0, 30000);
  const sig = countLanguageSignals(sample);

  // Tiếng Việt có mật độ dấu đặc trưng rất rõ (thường 8%–22% tổng chữ cái)
  if (sig.diacriticRatio >= 0.015 || (sig.viDiacritics >= 15 && sig.viStopCount >= sig.enStopCount)) {
    return { code: 'vi', label: 'Tiếng Việt', englishLabel: 'Vietnamese' };
  }

  // Tiếng Anh: hầu như không có dấu tiếng Việt và có mật độ stopword tiếng Anh rõ rệt
  if (sig.wordCount >= 10 && sig.diacriticRatio < 0.008 && sig.enStopCount >= 3 && sig.enStopCount > sig.viStopCount * 2) {
    return { code: 'en', label: 'Tiếng Anh', englishLabel: 'English' };
  }

  // Fallback nếu mẫu rất ngắn nhưng có dấu tiếng Việt
  if (sig.viDiacritics >= 3) {
    return { code: 'vi', label: 'Tiếng Việt', englishLabel: 'Vietnamese' };
  }

  // Nếu hoàn toàn Latin không dấu và có ít nhất 2 từ tiếng Anh phổ biến
  if (sig.viDiacritics === 0 && sig.enStopCount >= 2) {
    return { code: 'en', label: 'Tiếng Anh', englishLabel: 'English' };
  }

  return { code: 'other', label: 'Ngôn ngữ gốc của tài liệu', englishLabel: 'the primary language of the source document' };
}

/**
 * Chỉ ghi đè ngôn ngữ khi người dùng ghi RÕ yêu cầu đổi ngôn ngữ trong Prompt / Extra Instruction.
 * (VD: "tạo đề bằng tiếng Anh", "in English", "dịch sang tiếng Việt", "write in Vietnamese")
 */
function detectExplicitLanguageOverride(promptText) {
  const s = String(promptText || '').toLowerCase();
  if (!s.trim()) return null;

  const explicitEn =
    /(bằng|sang|dùng|viết|tạo|soạn|dịch|xuất|ngôn ngữ|language)[^.\n]{0,25}(tiếng anh|english)|\b(in|to|using)\s+english\b|\benglish\s+(only|version|questions|quiz)\b/i;
  const explicitVi =
    /(bằng|sang|dùng|viết|tạo|soạn|dịch|xuất|ngôn ngữ|language)[^.\n]{0,25}(tiếng việt|vietnamese)|\b(in|to|using)\s+vietnamese\b|\bvietnamese\s+(only|version|questions|quiz)\b/i;

  if (explicitEn.test(s) && !explicitVi.test(s)) {
    return { code: 'en', label: 'Tiếng Anh', englishLabel: 'English', isOverride: true };
  }
  if (explicitVi.test(s) && !explicitEn.test(s)) {
    return { code: 'vi', label: 'Tiếng Việt', englishLabel: 'Vietnamese', isOverride: true };
  }
  return null;
}

function resolveTargetLanguage({ sourceText = '', userPrompt = '', extraInstruction = '' } = {}) {
  const override = detectExplicitLanguageOverride(`${userPrompt}\n${extraInstruction}`);
  if (override) return override;
  return { ...detectDocumentLanguage(sourceText), isOverride: false };
}

/**
 * Sinh chỉ thị khóa ngôn ngữ nghiêm ngặt, viết bằng chính ngôn ngữ đích để tránh hiện tượng trôi ngôn ngữ.
 */
function buildLanguageLockRule(lang) {
  if (lang.code === 'vi') {
    return `QUY TẮC KHÓA NGÔN NGỮ TUYỆT ĐỐI (BẮT BUỘC 100%):
- Toàn bộ nội dung đầu ra ("title", "description", "section", "question", TẤT CẢ 4 phương án trong "options", và "explanation") PHẢI viết 100% bằng TIẾNG VIỆT tự nhiên, chuẩn xác.
- TUYỆT ĐỐI KHÔNG viết câu hỏi hay đáp án bằng tiếng Anh rồi giải thích bằng tiếng Việt.
- Chỉ giữ nguyên tên riêng, mã thiết bị, ký hiệu kỹ thuật quốc tế có trong tài liệu (VD: PLC, HMI, INVT GD200A, Modbus/Profinet, Slide 8); mọi cấu trúc câu, động từ, câu hỏi và lựa chọn phải hoàn toàn là tiếng Việt.`;
  }

  if (lang.code === 'en') {
    return `STRICT LANGUAGE LOCK (100% MANDATORY):
- EVERY output field ("title", "description", "section", "question", ALL 4 choices in "options", and "explanation") MUST be written 100% in natural, accurate ENGLISH.
- NEVER mix Vietnamese and English in any field (even if system instructions or user prompts mention Vietnamese).
- Keep proper nouns, model codes, and technical acronyms from the source document intact, while writing 100% of the sentences, questions, options, section names, and explanations in English.`;
  }

  return `STRICT LANGUAGE LOCK (100% MANDATORY):
- Match 100% the primary language of the source document across EVERY output field ("title", "description", "section", "question", all 4 "options", and "explanation").
- NEVER mix two languages between questions, options, and explanations.`;
}

/**
 * Kiểm tra 1 đoạn văn bản có bị trôi sang ngôn ngữ khác so với targetLang hay không.
 */
function isTextMismatchedLanguage(text, targetLang) {
  if (!text || !targetLang || targetLang.code === 'other') return false;
  const sig = countLanguageSignals(text);
  if (sig.wordCount < 3) return false;

  if (targetLang.code === 'vi') {
    // Một câu hỏi/đáp án tiếng Anh trên tài liệu tiếng Việt: 0 dấu tiếng Việt + >= 2 từ tiếng Anh phổ biến
    if (sig.viDiacritics === 0 && sig.enStopCount >= 2) return true;
    // Hoặc câu dài >= 6 từ mà hầu như không có dấu tiếng Việt và stopword tiếng Anh áp đảo
    if (sig.wordCount >= 6 && sig.diacriticRatio < 0.01 && sig.enStopCount >= 3 && sig.enStopCount > sig.viStopCount * 2) {
      return true;
    }
    return false;
  }

  if (targetLang.code === 'en') {
    // Tài liệu tiếng Anh nhưng đầu ra lại chứa nhiều dấu tiếng Việt
    if (sig.viDiacritics >= 3 && sig.diacriticRatio >= 0.025) return true;
    if (sig.viStopCount >= 2 && sig.viDiacritics >= 2) return true;
    return false;
  }

  return false;
}

/**
 * Quét toàn bộ bộ đề sau khi AI sinh ra để phát hiện mọi câu hỏi/đáp án/giải thích/tiêu đề bị lệch ngôn ngữ.
 */
function inspectQuizLanguageMismatch(quizData, targetLang) {
  if (!quizData || !targetLang || targetLang.code === 'other') {
    return { hasMismatch: false, badQuestionIndices: [], badHeader: false };
  }

  const badHeader =
    isTextMismatchedLanguage(quizData.title, targetLang) ||
    isTextMismatchedLanguage(quizData.description, targetLang);

  const badQuestionIndices = [];
  const questions = Array.isArray(quizData.questions) ? quizData.questions : [];
  questions.forEach((q, idx) => {
    const optionsJoined = Array.isArray(q.options) ? q.options.join(' ') : '';
    const bad =
      isTextMismatchedLanguage(q.question, targetLang) ||
      isTextMismatchedLanguage(optionsJoined, targetLang) ||
      isTextMismatchedLanguage(q.explanation, targetLang) ||
      isTextMismatchedLanguage(q.section, targetLang);
    if (bad) badQuestionIndices.push(idx);
  });

  return {
    hasMismatch: badHeader || badQuestionIndices.length > 0,
    badQuestionIndices,
    badHeader
  };
}

module.exports = {
  detectDocumentLanguage,
  detectExplicitLanguageOverride,
  resolveTargetLanguage,
  buildLanguageLockRule,
  isTextMismatchedLanguage,
  inspectQuizLanguageMismatch
};
