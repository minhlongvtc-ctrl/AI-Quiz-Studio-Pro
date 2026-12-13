const { computeCognitiveMatrix, buildMathAnswerKey } = require('./mathGenerators');

/**
 * Trích xuất tất cả token số (nguyên, thập phân, phân số) trong chuỗi văn bản
 */
function extractNumericTokens(text) {
  const s = String(text || '');
  const matches = s.match(/\d+(?:[.,/]\d+)?/g);
  return matches ? matches.map((m) => m.replace('.', ',')) : [];
}

/**
 * Kiểm tra xem văn bản sau khi AI Micro-Skinning có giữ nguyên toàn bộ số liệu gốc hay không.
 * Nếu AI làm thay đổi hoặc làm mất bất kỳ con số nào → trả false để fallback bản gốc 100% chính xác.
 */
function validateSkinnedTextNumbers(originalText, skinnedText) {
  if (!skinnedText || typeof skinnedText !== 'string' || skinnedText.trim().length < 15) {
    return false;
  }
  const origNums = extractNumericTokens(originalText);
  const nextNums = extractNumericTokens(skinnedText);
  if (origNums.length !== nextNums.length) return false;

  const sortedOrig = [...origNums].sort();
  const sortedNext = [...nextNums].sort();
  for (let i = 0; i < sortedOrig.length; i += 1) {
    if (sortedOrig[i] !== sortedNext[i]) return false;
  }
  return true;
}

/**
 * Kiểm định toàn vẹn 1 đề Toán Tiểu học (Lớp 1–5):
 * - Đảm bảo mỗi câu MCQ có đủ đáp án phân biệt & correctIndex hợp lệ
 * - Tự tính lại điểm phần I, phần II, ma trận nhận thức TT27 và bảng đáp án
 * - Cảnh báo nếu tổng điểm khác 10
 */
function validateMathExam(examDoc) {
  const doc = JSON.parse(JSON.stringify(examDoc));
  const warnings = [];

  const mcqSection = doc.sections?.[0];
  const essaySection = doc.sections?.[1];
  const mcqs = Array.isArray(mcqSection?.items) ? mcqSection.items : [];
  const essays = Array.isArray(essaySection?.items) ? essaySection.items : [];

  mcqs.forEach((q, idx) => {
    if (!Array.isArray(q.options) || q.options.length < 2) {
      warnings.push(`Câu ${idx + 1} trắc nghiệm thiếu đáp án.`);
      return;
    }
    const maxIdx = q.options.length - 1;
    if (!Number.isInteger(q.correctIndex) || q.correctIndex < 0 || q.correctIndex > maxIdx) {
      q.correctIndex = 0;
      warnings.push(`Câu ${idx + 1} có correctIndex ngoài biên, đã đặt về 0.`);
    }

    // Kiểm tra trùng đáp án (hỗ trợ cả string và { text, visual })
    const seen = new Set();
    const dupIndices = [];
    q.options.forEach((opt, oi) => {
      const key =
        opt && typeof opt === 'object'
          ? (opt.visual ? JSON.stringify(opt.visual) : String(opt.text ?? '').trim().toLowerCase())
          : String(opt ?? '').trim().toLowerCase();
      if (key && seen.has(key)) dupIndices.push(oi);
      else if (key) seen.add(key);
    });
    if (dupIndices.length > 0) {
      warnings.push(`Câu ${idx + 1} có đáp án trùng lặp.`);
    }
  });

  const mcqPts = Number(mcqs.reduce((s, q) => s + (Number(q.points) || 0.5), 0).toFixed(2));
  const essayPts = Number(essays.reduce((s, e) => s + (Number(e.points) || 0), 0).toFixed(2));
  const totalPts = Number((mcqPts + essayPts).toFixed(2));

  if (mcqSection) {
    mcqSection.points = mcqPts;
    mcqSection.title = `PHẦN I. TRẮC NGHIỆM (${String(mcqPts).replace('.', ',')} điểm)`;
  }
  if (essaySection) {
    essaySection.points = essayPts;
    essaySection.title = `PHẦN II. TỰ LUẬN (${String(essayPts).replace('.', ',')} điểm)`;
  }

  if (Math.abs(totalPts - 10) > 0.01) {
    warnings.push(`Tổng điểm hiện tại là ${totalPts}đ (chuẩn TT27 là 10đ).`);
  }

  doc.cognitiveMatrix = computeCognitiveMatrix(mcqs, essays);
  doc.answerKey = buildMathAnswerKey(mcqs, essays);

  return {
    exam: doc,
    valid: warnings.length === 0,
    totalPoints: totalPts,
    warnings
  };
}

module.exports = {
  extractNumericTokens,
  validateSkinnedTextNumbers,
  validateMathExam
};
