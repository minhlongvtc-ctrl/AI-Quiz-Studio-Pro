const { z } = require('zod');
const temml = require('temml');

/**
 * Stage 3: Deterministic Validator cho Đề Thi THCS (Lớp 6–9)
 * 1. Validate cấu trúc JSON bằng Zod (chặn payload độc hại / thừa trường)
 * 2. Dry-run toàn bộ công thức LaTeX & \ce{...} bằng temml để phát hiện lỗi cú pháp
 * 3. Kiểm tra cân bằng phương trình hóa học cơ bản trong \ce{...}
 * 4. Xác minh tổng điểm = 10.00đ (với môn tính điểm), TF4 đủ 4 ý, MCQ đủ 4 đáp án không trùng
 */

const ALLOWED_DIAGRAM_TYPES = [
  'coord_graph',
  'geometry_2d',
  'geometry_3d',
  'circuit_dc',
  'optics_lens',
  'stat_chart',
  'cubic_graph',
  'rational_graph',
  'function_graph',
  'wave_oscillation',
  'variation_table'
];

const DiagramSpecSchema = z
  .object({
    type: z.enum(ALLOWED_DIAGRAM_TYPES),
    title: z.string().max(120).optional(),
    caption: z.string().max(200).optional(),
    params: z.record(z.string(), z.any()).optional()
  })
  .nullable()
  .optional();

const TableSpecSchema = z
  .object({
    caption: z.string().max(160).optional(),
    headers: z.array(z.string().max(120)).min(1).max(10),
    rows: z.array(z.array(z.string().max(160)).min(1).max(10)).min(1).max(15)
  })
  .nullable()
  .optional();

const McqQuestionSchema = z.object({
  id: z.string().max(40),
  topic: z.string().max(160).default(''),
  branch: z.string().max(40).optional(),
  level: z.enum(['know', 'understand', 'apply']).default('know'),
  points: z.number().min(0).max(10),
  stem: z.string().min(1).max(2000),
  stemAfterVisual: z.string().max(1000).optional(),
  competency: z.enum(['TD', 'GQ', 'MH']).optional(),
  options: z.array(z.string().min(1).max(600)).length(4),
  correctIndex: z.number().int().min(0).max(3),
  pinLastOption: z.boolean().optional(),
  explanation: z.string().max(2000).default(''),
  diagram: DiagramSpecSchema,
  table: TableSpecSchema
});

const Tf4StatementSchema = z.object({
  label: z.enum(['a', 'b', 'c', 'd']),
  text: z.string().min(1).max(800),
  isTrue: z.boolean(),
  level: z.enum(['know', 'understand', 'apply']).default('understand')
});

const Tf4QuestionSchema = z.object({
  id: z.string().max(40),
  topic: z.string().max(160).default(''),
  branch: z.string().max(40).optional(),
  points: z.number().min(0).max(10).default(1.0),
  stem: z.string().min(1).max(2500),
  stemAfterVisual: z.string().max(1000).optional(),
  competency: z.enum(['TD', 'GQ', 'MH']).optional(),
  statements: z.array(Tf4StatementSchema).length(4),
  explanation: z.string().max(2500).default(''),
  diagram: DiagramSpecSchema,
  table: TableSpecSchema
});

const ShortAnswerQuestionSchema = z.object({
  id: z.string().max(40),
  topic: z.string().max(160).default(''),
  branch: z.string().max(40).optional(),
  level: z.enum(['know', 'understand', 'apply']).default('understand'),
  points: z.number().min(0).max(10),
  stem: z.string().min(1).max(2000),
  stemAfterVisual: z.string().max(1000).optional(),
  competency: z.enum(['TD', 'GQ', 'MH']).optional(),
  correctAnswer: z.string().min(1).max(200),
  unit: z.string().max(40).optional(),
  explanation: z.string().max(2000).default(''),
  diagram: DiagramSpecSchema,
  table: TableSpecSchema
});

const EssayStepSchema = z.object({
  step: z.string().min(1).max(1500),
  points: z.number().min(0).max(10)
});

const EssayQuestionSchema = z.object({
  id: z.string().max(40),
  topic: z.string().max(160).default(''),
  branch: z.string().max(40).optional(),
  level: z.enum(['know', 'understand', 'apply']).default('apply'),
  points: z.number().min(0).max(10),
  stem: z.string().min(1).max(4000),
  passage: z.string().max(6000).optional(), // Dùng cho Ngữ văn (ngữ liệu ngoài SGK) hoặc Reading Tiếng Anh
  passageSource: z.string().max(200).optional(),
  solutionSteps: z.array(EssayStepSchema).min(1).max(12),
  rubric: z.array(z.string().max(400)).max(8).optional(),
  diagram: DiagramSpecSchema,
  table: TableSpecSchema
});

const RubricTaskSchema = z.object({
  id: z.string().max(40),
  title: z.string().min(1).max(300),
  requirement: z.string().min(1).max(2000),
  criteriaPass: z.array(z.string().min(1).max(400)).min(1).max(8),
  criteriaNotPass: z.string().max(400).optional()
});

const SecondaryExamSchema = z.object({
  examNumber: z.number().int().min(1).max(20),
  examCode: z.string().max(24).default('101'),
  title: z.string().max(240),
  mcq4: z.array(McqQuestionSchema).default([]),
  tf4: z.array(Tf4QuestionSchema).default([]),
  short_answer: z.array(ShortAnswerQuestionSchema).default([]),
  essay: z.array(EssayQuestionSchema).default([]),
  rubric_tasks: z.array(RubricTaskSchema).default([])
});

/**
 * Tự động phát hiện đáp án tổng hợp để ghim xuống cuối khi trộn đề (chống lỗi ngữ nghĩa)
 */
const PIN_LAST_REGEX = /(cả\s*[a-d]\s*(và|,)\s*[a-d]|tất cả\s*(các)?\s*(phương án|đáp án|ý|câu)\s*(trên)?\s*(đều)?\s*(đúng|sai)|all of the above|none of the above)/i;

/**
 * Tách tất cả các đoạn công thức $...$ và $$...$$ trong 1 chuỗi văn bản
 */
function extractMathSegments(text) {
  const src = String(text || '');
  const segments = [];
  const regex = /(\$\$[\s\S]+?\$\$|\$(?!\s)([^$\n]+?)(?<!\s)\$)/g;
  let m;
  while ((m = regex.exec(src)) !== null) {
    const raw = m[0];
    const displayMode = raw.startsWith('$$');
    const expr = displayMode ? raw.slice(2, -2).trim() : raw.slice(1, -1).trim();
    segments.push({ raw, expr, displayMode });
  }
  return segments;
}

/**
 * Tự sửa lỗi cú pháp LaTeX, ký hiệu vectơ, phân số \dfrac và làm sạch chuỗi theo Mục 5 TieuChuanDeThiTHPT.md
 */
function sanitizeLatexString(text) {
  let out = String(text || '');
  // Chặn các lệnh nguy hiểm tiềm tàng trong LaTeX (defense-in-depth cùng trust:false)
  out = out.replace(/\\(?:href|htmlClass|htmlId|htmlStyle|htmlData|includegraphics|url)\b/gi, '');
  // Mục 5.5.1: Chuyển chuỗi escape literal \n thành ngắt dòng thật (vẫn bảo vệ các lệnh LaTeX như \neq, \nu, \nabla, \notin, \neg)
  out = out.replace(/\\n(?!(?:eq|u\b|abla|ot|eg|atural|ewline|less|gtr|i\b|mid|parallel|sim|subset|supset|vdash|warrow))/g, '\n');
  // Mục 5.5.2: Xóa các nhãn điểm số tự sinh trong thân đề như (0.25 điểm), (0,25 điểm), (1.0 điểm), (0.5 điểm)
  out = out.replace(/\s*\(\s*\d+(?:[.,]\d+)?\s*(?:điểm|đ)\s*\)/gi, '');
  // Chuẩn hóa \[ ... \] và \( ... \) sang $$...$$ và $...$
  out = out.replace(/\\\[([\s\S]*?)\\\]/g, (_, inner) => `$$${inner.trim()}$$`);
  out = out.replace(/\\\(([\s\S]*?)\\\)/g, (_, inner) => `$${inner.trim()}$`);
  // Mục 5.1: Cấm \underrightarrow -> chuyển sang \overrightarrow; cấm \vec{AB} (2+ ký tự) -> \overrightarrow{AB}
  out = out.replace(/\\underrightarrow\{([^{}]+)\}/g, '\\overrightarrow{$1}');
  out = out.replace(/\\vec\{([A-Za-z0-9']{2,})\}/g, '\\overrightarrow{$1}');
  // Mục 5.2: Nâng \frac thành \dfrac trong công thức để phân số không bị thu nhỏ li ti
  out = out.replace(/(\$\$[\s\S]+?\$\$|\$(?!\s)([^$\n]+?)(?<!\s)\$)/g, (mathToken) =>
    mathToken.replace(/\\frac(?=\{)/g, '\\dfrac')
  );
  return out.trim();
}

function isRawVariationTable(table) {
  if (!table || typeof table !== 'object') return false;
  const serialized = JSON.stringify(table);
  return /f'\s*\(\s*x\s*\)|y'\s*|\+\\infty|-\\infty|\+∞|-∞|−∞/i.test(serialized);
}

function normalizeShortAnswerValue(val) {
  let s = String(val ?? '').trim();
  // Nếu là số thập phân dùng dấu chấm (VD: 2.25, -0.5) -> chuẩn hóa sang dấu phẩy tiếng Việt (2,25, -0,5)
  if (/^-?\d+\.\d+$/.test(s)) {
    s = s.replace('.', ',');
  }
  return s.replace(/\s+/g, '');
}

/**
 * Kiểm tra công thức LaTeX / \ce{...} bằng temml dry-run
 */
function validateFormulaText(text, fieldPath) {
  const issues = [];
  const segments = extractMathSegments(text);
  for (const seg of segments) {
    if (!seg.expr) continue;
    try {
      temml.renderToString(seg.expr, {
        displayMode: seg.displayMode,
        throwOnError: true,
        trust: false,
        maxExpand: 100
      });
    } catch (err) {
      issues.push({
        field: fieldPath,
        expr: seg.expr.slice(0, 120),
        message: `Lỗi cú pháp công thức LaTeX/mhchem: ${err.message}`
      });
    }
  }
  return issues;
}

/**
 * Parse công thức phân tử đơn giản để đếm nguyên tử (kiểm tra bảo toàn nguyên tố cho phương trình \ce{...})
 */
function countAtomsInFormula(formulaRaw) {
  // Bỏ trạng thái (s), (l), (g), (aq), dấu kết tủa/bay hơi v/^, điện tích đơn giản
  let s = String(formulaRaw || '')
    .replace(/\((s|l|g|aq)\)/g, '')
    .replace(/\^\{?[\d+-]+\}?/g, '')
    .replace(/\s+/g, '');

  const coeffMatch = s.match(/^(\d+)(.*)$/);
  const coeff = coeffMatch ? Number(coeffMatch[1]) : 1;
  s = coeffMatch ? coeffMatch[2] : s;
  if (!s) return null;

  const stack = [{}];
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (ch === '(' || ch === '[') {
      stack.push({});
      i += 1;
    } else if (ch === ')' || ch === ']') {
      i += 1;
      let numStr = '';
      while (i < s.length && /\d/.test(s[i])) {
        numStr += s[i++];
      }
      const mult = numStr ? Number(numStr) : 1;
      const top = stack.pop();
      if (!top || stack.length === 0) return null;
      const parent = stack[stack.length - 1];
      for (const [el, cnt] of Object.entries(top)) {
        parent[el] = (parent[el] || 0) + cnt * mult;
      }
    } else if (/[A-Z]/.test(ch)) {
      let el = ch;
      i += 1;
      while (i < s.length && /[a-z]/.test(s[i])) {
        el += s[i++];
      }
      let numStr = '';
      while (i < s.length && /\d/.test(s[i])) {
        numStr += s[i++];
      }
      const cnt = numStr ? Number(numStr) : 1;
      const cur = stack[stack.length - 1];
      cur[el] = (cur[el] || 0) + cnt;
    } else if (ch === '·' || ch === '.') {
      // hydrate e.g. CuSO4.5H2O — bỏ qua kiểm tra sâu để tránh false positive
      return null;
    } else {
      return null;
    }
  }

  if (stack.length !== 1) return null;
  const result = {};
  for (const [el, cnt] of Object.entries(stack[0])) {
    result[el] = cnt * coeff;
  }
  return result;
}

function checkChemicalEquations(text, fieldPath) {
  const warnings = [];
  const ceRegex = /\\ce\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}/g;
  let m;
  while ((m = ceRegex.exec(String(text || ''))) !== null) {
    const eq = m[1];
    // Chỉ kiểm tra khi có mũi tên phản ứng chuẩn -> hoặc <=> hoặc ->[...]
    const arrowParts = eq.split(/\s*(?:<=>|->(?:\[[^\]]*\])?)\s*/);
    if (arrowParts.length !== 2) continue;

    const sumSide = (sideStr) => {
      const terms = sideStr
        .replace(/\s+[v^](?=\s|$|\+)/g, '')
        .split(/\s+\+\s+/);
      const totals = {};
      for (const term of terms) {
        const cleaned = term.trim();
        if (!cleaned) continue;
        const atoms = countAtomsInFormula(cleaned);
        if (!atoms) return null; // Có ẩn số hoặc công thức hữu cơ phức tạp -> skip
        for (const [el, cnt] of Object.entries(atoms)) {
          totals[el] = (totals[el] || 0) + cnt;
        }
      }
      return totals;
    };

    const left = sumSide(arrowParts[0]);
    const right = sumSide(arrowParts[1]);
    if (!left || !right) continue;

    const allElements = new Set([...Object.keys(left), ...Object.keys(right)]);
    const mismatches = [];
    for (const el of allElements) {
      if ((left[el] || 0) !== (right[el] || 0)) {
        mismatches.push(`${el}: ${left[el] || 0} ≠ ${right[el] || 0}`);
      }
    }
    if (mismatches.length > 0) {
      warnings.push({
        field: fieldPath,
        equation: eq,
        message: `Phương trình hóa học có thể chưa cân bằng (${mismatches.join(', ')})`
      });
    }
  }
  return warnings;
}

function sanitizeDeepStrings(obj) {
  if (typeof obj === 'string') return sanitizeLatexString(obj);
  if (Array.isArray(obj)) return obj.map(sanitizeDeepStrings);
  if (obj && typeof obj === 'object') {
    const next = {};
    for (const [k, v] of Object.entries(obj)) {
      next[k] = sanitizeDeepStrings(v);
    }
    return next;
  }
  return obj;
}

/**
 * Validate hoàn chỉnh 1 đề thi THCS theo policy
 */
function validateSecondaryExam(rawExam, policy) {
  const cleaned = sanitizeDeepStrings(rawExam);
  const parsed = SecondaryExamSchema.safeParse(cleaned);

  if (!parsed.success) {
    return {
      ok: false,
      exam: cleaned,
      errors: parsed.error.issues.map((i) => ({
        field: i.path.join('.'),
        message: i.message
      })),
      warnings: []
    };
  }

  const exam = parsed.data;
  const errors = [];
  const warnings = [];

  // 1. Validate công thức & cân bằng hóa học cho tất cả các phần
  exam.mcq4.forEach((q, idx) => {
    const prefix = `mcq4[${idx}]`;
    q.options = q.options.map((o) =>
      String(o ?? '').trim().replace(/^(?:\(?[A-Da-d]\s*[.):]\s*)+/, '').trim()
    );
    errors.push(...validateFormulaText(q.stem, `${prefix}.stem`));
    if (q.stemAfterVisual) errors.push(...validateFormulaText(q.stemAfterVisual, `${prefix}.stemAfterVisual`));
    if (isRawVariationTable(q.table)) {
      errors.push({
        field: `${prefix}.table`,
        message: 'Cấm dùng bảng table thô cho Bảng biến thiên (chứa f\'(x)/∞). Bắt buộc dùng diagram.type = "variation_table".'
      });
    }
    warnings.push(...checkChemicalEquations(q.stem, `${prefix}.stem`));

    const normalizedOpts = q.options.map((o) => o.trim().toLowerCase());
    if (new Set(normalizedOpts).size < 4) {
      errors.push({ field: `${prefix}.options`, message: `Câu MCQ ${idx + 1} có đáp án bị trùng lặp.` });
    }
    if (PIN_LAST_REGEX.test(q.options[3])) {
      q.pinLastOption = true;
    }
    q.options.forEach((opt, oi) => {
      errors.push(...validateFormulaText(opt, `${prefix}.options[${oi}]`));
    });
    errors.push(...validateFormulaText(q.explanation, `${prefix}.explanation`));
    warnings.push(...checkChemicalEquations(q.explanation, `${prefix}.explanation`));
  });

  exam.tf4.forEach((q, idx) => {
    const prefix = `tf4[${idx}]`;
    errors.push(...validateFormulaText(q.stem, `${prefix}.stem`));
    if (q.stemAfterVisual) errors.push(...validateFormulaText(q.stemAfterVisual, `${prefix}.stemAfterVisual`));
    if (isRawVariationTable(q.table)) {
      errors.push({
        field: `${prefix}.table`,
        message: 'Cấm dùng bảng table thô cho Bảng biến thiên. Bắt buộc dùng diagram.type = "variation_table".'
      });
    }
    q.statements.forEach((st, si) => {
      errors.push(...validateFormulaText(st.text, `${prefix}.statements[${si}]`));
    });
    errors.push(...validateFormulaText(q.explanation, `${prefix}.explanation`));
    warnings.push(...checkChemicalEquations(q.explanation, `${prefix}.explanation`));
  });

  const enforce4CharShortAnswer =
    Boolean(policy?.blueprint?.isMath12Standard2025) || policy?.examMode === 'graduation_764';

  exam.short_answer.forEach((q, idx) => {
    const prefix = `short_answer[${idx}]`;
    q.correctAnswer = normalizeShortAnswerValue(q.correctAnswer);
    if (enforce4CharShortAnswer && q.correctAnswer.length > 4) {
      errors.push({
        field: `${prefix}.correctAnswer`,
        message: `Đáp án Phần III "${q.correctAnswer}" dài ${q.correctAnswer.length} ký tự (vượt tối đa 4 ký tự theo chuẩn phiếu tô TN THPT, tính cả dấu '-' và dấu ',').`
      });
    }
    if (isRawVariationTable(q.table)) {
      errors.push({
        field: `${prefix}.table`,
        message: 'Cấm dùng bảng table thô cho Bảng biến thiên. Bắt buộc dùng diagram.type = "variation_table".'
      });
    }
    errors.push(...validateFormulaText(q.stem, `${prefix}.stem`));
    if (q.stemAfterVisual) errors.push(...validateFormulaText(q.stemAfterVisual, `${prefix}.stemAfterVisual`));
    errors.push(...validateFormulaText(q.correctAnswer, `${prefix}.correctAnswer`));
    errors.push(...validateFormulaText(q.explanation, `${prefix}.explanation`));
    warnings.push(...checkChemicalEquations(q.explanation, `${prefix}.explanation`));
  });

  exam.essay.forEach((q, idx) => {
    const prefix = `essay[${idx}]`;
    errors.push(...validateFormulaText(q.stem, `${prefix}.stem`));
    q.solutionSteps.forEach((step, si) => {
      errors.push(...validateFormulaText(step.step, `${prefix}.solutionSteps[${si}]`));
      warnings.push(...checkChemicalEquations(step.step, `${prefix}.solutionSteps[${si}]`));
    });
  });

  // 2. Xác minh tổng điểm đối với môn đánh giá bằng điểm số
  if (policy && policy.assessmentType === 'score') {
    const totalPts =
      exam.mcq4.reduce((s, q) => s + q.points, 0) +
      exam.tf4.reduce((s, q) => s + q.points, 0) +
      exam.short_answer.reduce((s, q) => s + q.points, 0) +
      exam.essay.reduce((s, q) => s + q.points, 0);
    const roundedTotal = Math.round(totalPts * 100) / 100;
    if (Math.abs(roundedTotal - 10) > 0.05) {
      errors.push({
        field: 'totalPoints',
        message: `Tổng điểm của đề là ${roundedTotal}đ (yêu cầu bắt buộc 10,00đ theo Thông tư 22/CV 7991).`
      });
    }

    // 3. Kiểm tra đủ số lượng câu hỏi từng phần theo blueprint (đặc biệt chuẩn 22 câu Toán 12: 12 + 4 + 6)
    for (const part of policy.blueprint?.parts || []) {
      if (['mcq4', 'tf4', 'short_answer', 'essay'].includes(part.key)) {
        const actual = Array.isArray(exam[part.key]) ? exam[part.key].length : 0;
        if (actual !== part.count) {
          errors.push({
            field: part.key,
            message: `Phần "${part.key}" có ${actual} câu (yêu cầu đúng ${part.count} câu theo ma trận).`
          });
        }
      }
    }
  }

  return {
    ok: errors.length === 0,
    exam,
    errors,
    warnings
  };
}

module.exports = {
  ALLOWED_DIAGRAM_TYPES,
  SecondaryExamSchema,
  extractMathSegments,
  sanitizeLatexString,
  validateFormulaText,
  checkChemicalEquations,
  validateSecondaryExam
};
