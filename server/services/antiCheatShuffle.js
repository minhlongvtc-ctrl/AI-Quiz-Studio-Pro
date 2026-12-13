const crypto = require('crypto');

const PIN_BOTTOM_REGEX =
  /^(tất cả (các )?(phương án|đáp án|ý|câu)( trên)? đều|cả [a-d] và [a-d]|cả (hai|ba|bốn|2|3|4) (phương án|đáp án|ý)|all of the above|none of the above|both [a-d] and [a-d])/i;

function makeOptionId(qId, idx) {
  const hash = crypto
    .createHash('sha1')
    .update(`${qId}_opt_${idx}`)
    .digest('hex')
    .slice(0, 8);
  return `opt_${hash}`;
}

function detectPinToBottom(text) {
  return PIN_BOTTOM_REGEX.test(String(text || '').trim());
}

/**
 * Chuẩn hóa options của 1 câu hỏi về dạng ID-based:
 * [{ id, text, isCorrect, pinToBottom }]
 * Tương thích ngược với dữ liệu cũ dạng string[] + correctIndex.
 */
function normalizeQuestionOptions(rawOptions, legacyCorrectIndex = 0, questionId = 'q') {
  if (!Array.isArray(rawOptions)) return [];

  const normalized = rawOptions.map((opt, idx) => {
    if (typeof opt === 'string') {
      return {
        id: makeOptionId(questionId, idx),
        text: opt.trim(),
        image: '',
        isCorrect: idx === Number(legacyCorrectIndex),
        pinToBottom: detectPinToBottom(opt)
      };
    }
    const text = String(opt?.text ?? opt?.label ?? '').trim();
    const image = String(opt?.image || '').trim();
    const id = String(opt?.id || '').trim() || makeOptionId(questionId, idx);
    const isCorrect =
      typeof opt?.isCorrect === 'boolean'
        ? opt.isCorrect
        : idx === Number(legacyCorrectIndex);
    const pinToBottom =
      typeof opt?.pinToBottom === 'boolean' ? opt.pinToBottom : detectPinToBottom(text);
    return { id, text, image, isCorrect, pinToBottom };
  });

  // Đảm bảo có đúng 1 đáp án đúng nếu chưa đánh dấu
  if (normalized.length > 0 && !normalized.some((o) => o.isCorrect)) {
    const safeIdx = Math.min(Math.max(0, Number(legacyCorrectIndex) || 0), normalized.length - 1);
    normalized[safeIdx].isCorrect = true;
  }

  return normalized;
}

/**
 * Bộ sinh số ngẫu nhiên cố định theo chuỗi seed (Deterministic PRNG)
 */
function createSeededRandom(seedStr) {
  let h = 2166136261 >>> 0;
  const s = String(seedStr || '');
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return function nextRandom() {
    h += h << 13;
    h ^= h >>> 7;
    h += h << 3;
    h ^= h >>> 17;
    h += h << 5;
    return (h >>> 0) / 4294967296;
  };
}

/**
 * Thuật toán Fisher-Yates Shuffle theo seed cố định
 */
function shuffleWithSeed(array, seedStr) {
  const result = [...array];
  const random = createSeededRandom(seedStr);
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Xáo trộn đáp án nhưng giữ nguyên các đáp án ghim cuối (pinToBottom: true)
 */
function shuffleOptions(options, seedStr) {
  const normalOptions = options.filter((opt) => !opt.pinToBottom);
  const pinnedOptions = options.filter((opt) => opt.pinToBottom);

  const shuffledNormal = shuffleWithSeed(normalOptions, seedStr);
  return [...shuffledNormal, ...pinnedOptions];
}

/**
 * Sinh mã đề ngắn cố định cho từng thí sinh trong phòng (VD: MD-7A3F)
 */
function generateExamCode(roomId, studentId) {
  const hash = crypto
    .createHash('sha256')
    .update(`${roomId}::${String(studentId || '').toUpperCase()}`)
    .digest('hex')
    .slice(0, 4)
    .toUpperCase();
  return `MD-${hash}`;
}

/**
 * Tạo đề thi cá nhân hóa cho từng thí sinh:
 * - Đảo thứ tự câu hỏi theo (roomId, studentId)
 * - Đảo thứ tự đáp án từng câu (giữ pinToBottom ở cuối)
 * - Cắt bỏ hoàn toàn isCorrect, correctOptionId, pinToBottom, explanation
 */
function generateStudentExam(rawQuestions, roomId, studentId) {
  const cleanStudent = String(studentId || '').trim().toUpperCase();
  const shuffledQuestions = shuffleWithSeed(
    rawQuestions,
    `${roomId}_${cleanStudent}_questions`
  );

  return shuffledQuestions.map((q) => {
    const qId = q.questionId || String(q.id);
    const normalizedOpts = normalizeQuestionOptions(q.options, q.correct, qId);
    const shuffledOpts = shuffleOptions(
      normalizedOpts,
      `${roomId}_${cleanStudent}_${qId}`
    );

    return {
      questionId: qId,
      section: q.section || '',
      sourceRef: q.sourceRef || q.slide || '',
      difficulty: q.difficulty || 'medium',
      timeLimitSec: Number(q.timeLimitSec) || 20,
      revealDurationSec: Number(q.revealDurationSec) || 5,
      content: q.content || q.question,
      question: q.content || q.question,
      questionImage: q.questionImage || '',
      questionType: q.questionType || 'mcq',
      options: shuffledOpts.map(({ id, text, image }) => ({ id, text, image: image || '' })) // TUYỆT ĐỐI KHÔNG TRẢ isCorrect / pinToBottom
    };
  });
}

/**
 * Chấm điểm hoàn toàn theo ID (questionId -> selectedOptionId)
 */
function gradeExamSubmission(rawQuestions, studentAnswers = {}) {
  let correctCount = 0;
  const totalQuestions = rawQuestions.length;

  for (const question of rawQuestions) {
    const qId = question.questionId || String(question.id);
    const normalizedOpts = normalizeQuestionOptions(question.options, question.correct, qId);
    const correctOption = normalizedOpts.find((opt) => opt.isCorrect);
    const selectedOptionId = studentAnswers[qId];

    if (correctOption && selectedOptionId && selectedOptionId === correctOption.id) {
      correctCount += 1;
    }
  }

  return {
    correctCount,
    totalQuestions,
    score10: totalQuestions > 0 ? Number(((correctCount / totalQuestions) * 10).toFixed(2)) : 0
  };
}

module.exports = {
  makeOptionId,
  detectPinToBottom,
  normalizeQuestionOptions,
  createSeededRandom,
  shuffleWithSeed,
  shuffleOptions,
  generateExamCode,
  generateStudentExam,
  gradeExamSubmission
};
