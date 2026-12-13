const { getCurriculumProfile } = require('../curriculumMatrix');
const { generateGrade1Math } = require('./grade1');
const { generateGrade2Math } = require('./grade2');
const { generateGrade3Math } = require('./grade3');
const { generateGrade4Math } = require('./grade4');
const { generateGrade5Math } = require('./grade5');

const GRADE_GENERATORS = {
  1: generateGrade1Math,
  2: generateGrade2Math,
  3: generateGrade3Math,
  4: generateGrade4Math,
  5: generateGrade5Math
};

function computeCognitiveMatrix(mcqs, essays) {
  const levels = { m1: 0, m2: 0, m3: 0 };
  const strandMap = new Map();

  const register = (item) => {
    const pts = Number(item.points) || 0;
    const lvl = Number(item.level) || 1;
    if (lvl === 1) levels.m1 += pts;
    else if (lvl === 2) levels.m2 += pts;
    else levels.m3 += pts;

    const strandName = item.strand || 'Số và phép tính';
    if (!strandMap.has(strandName)) {
      strandMap.set(strandName, { name: strandName, m1: 0, m2: 0, m3: 0 });
    }
    const row = strandMap.get(strandName);
    if (lvl === 1) row.m1 += pts;
    else if (lvl === 2) row.m2 += pts;
    else row.m3 += pts;
  };

  mcqs.forEach(register);
  essays.forEach(register);

  const round1 = (v) => Number(v.toFixed(2));
  return {
    levels: { m1: round1(levels.m1), m2: round1(levels.m2), m3: round1(levels.m3) },
    strands: Array.from(strandMap.values()).map((r) => ({
      name: r.name,
      m1: round1(r.m1),
      m2: round1(r.m2),
      m3: round1(r.m3)
    }))
  };
}

function buildMathAnswerKey(mcqs, essays) {
  const mcqAnswers = mcqs.map((q, idx) => ({
    index: idx + 1,
    letter: String.fromCharCode(65 + (Number(q.correctIndex) || 0)),
    points: q.points || 0.5
  }));

  const essayAnswers = essays.map((e) => {
    let lines = [];
    if (e.type === 'math_calc_grid') {
      lines = [e.items.map((it) => `${it.expr} = ${it.answer}`).join(';   ')];
    } else if (e.type === 'math_number_strip') {
      lines = e.answers || [];
    } else if (e.type === 'math_compare') {
      lines = [e.items.map((it) => `${it.label} ${it.left} ${it.answer} ${it.right}`).join(';   ')];
    } else if (e.type === 'math_matching') {
      lines = [e.pairs.map((p) => `${p.left} → ${p.right}`).join(';   ')];
    } else if (e.type === 'math_missing_operand') {
      lines = [e.items.map((it) => `${it.label} ${it.answer}`).join(';   ')];
    } else if (e.type === 'math_sort_numbers') {
      lines = [`a) ${e.ascAnswer}`, `b) ${e.descAnswer}`];
    } else if (e.type === 'math_count_shapes' || e.type === 'math_fact_family' || e.type === 'math_picture_equation') {
      lines = [e.answer];
    } else if (e.type === 'math_number_bond') {
      lines = [e.items.map((it) => it.answer).join(';   ')];
    } else if (e.type === 'math_spatial_fill' || e.type === 'math_count_solids') {
      lines = [e.items.map((it) => `${it.label} ${it.answer}`).join(';   ')];
    } else if (e.type === 'math_vertical_calc') {
      lines = [e.items.map((it) => `${it.a} ${it.op} ${it.b} = ${it.answer}`).join(';   ')];
    } else if (e.type === 'math_expression_value') {
      lines = e.items.map((it) => `${it.label} ${it.expr} ${(it.steps || []).join(' ')}`);
    } else if (e.type === 'math_unit_convert') {
      lines = [e.items.map((it) => `${it.label} ${it.leftExpr} = ${it.answer} ${it.targetUnit}`).join(';   ')];
    } else if (e.type === 'math_word_problem' || e.type === 'math_geometry_problem') {
      lines = [
        ...(e.solutionSteps || []).map((s) => `${s.statement} ${s.calculation}`),
        `Đáp số: ${e.finalAnswer}`
      ];
    } else if (e.type === 'math_chart_analysis') {
      lines = (e.subQuestions || []).map((sq) => `${sq.label} ${sq.answer}`);
    }
    return {
      title: e.title,
      points: e.points,
      rubricNote: e.rubricNote || '',
      lines
    };
  });

  return { mcqAnswers, essayAnswers };
}

function generateSingleMathExam({
  grade = 1,
  term = 'ck1',
  examNumber = 1,
  seed = null,
  schoolName = '',
  academicYear = '2026 – 2027',
  authorHeader = ''
}) {
  const g = Math.min(5, Math.max(1, Number(grade) || 1));
  const profile = getCurriculumProfile('math', g, term);
  const genFn = GRADE_GENERATORS[g] || generateGrade1Math;
  const effectiveSeed = seed || `math_g${g}_${term}_ex${examNumber}_${Date.now()}`;

  const { mcqs, essays } = genFn({
    seed: effectiveSeed,
    term: profile.term,
    examIndex: examNumber - 1
  });

  const mcqPts = Number(mcqs.reduce((s, q) => s + (Number(q.points) || 0.5), 0).toFixed(2));
  const essayPts = Number(essays.reduce((s, e) => s + (Number(e.points) || 0), 0).toFixed(2));

  return {
    schemaVersion: 2,
    subject: 'math',
    grade: g,
    term: profile.term,
    examNumber,
    meta: {
      title: `PHIẾU ${profile.termLabel}`,
      academicYear,
      durationMinutes: profile.durationMinutes,
      schoolName,
      authorHeader
    },
    paperConfig: profile.paperConfig,
    cognitiveMatrix: computeCognitiveMatrix(mcqs, essays),
    sections: [
      {
        id: 'part_1_mcq',
        title: `PHẦN I. TRẮC NGHIỆM (${String(mcqPts).replace('.', ',')} điểm)`,
        instruction: 'Khoanh vào chữ cái đặt trước câu trả lời đúng.',
        points: mcqPts,
        kind: 'mcq_list',
        items: mcqs
      },
      {
        id: 'part_2_essay',
        title: `PHẦN II. TỰ LUẬN (${String(essayPts).replace('.', ',')} điểm)`,
        instruction: '',
        points: essayPts,
        kind: 'essay_list',
        items: essays
      }
    ],
    answerKey: buildMathAnswerKey(mcqs, essays)
  };
}

function generateMathBatch({
  grade = 1,
  term = 'ck1',
  count = 1,
  schoolName = '',
  academicYear = '2026 – 2027',
  authorHeader = '',
  baseSeed = ''
}) {
  const n = Math.min(10, Math.max(1, Number(count) || 1));
  const rootSeed = baseSeed || `batch_${Date.now()}`;
  const exams = [];
  for (let i = 0; i < n; i += 1) {
    exams.push(
      generateSingleMathExam({
        grade,
        term,
        examNumber: i + 1,
        seed: `${rootSeed}_v${i + 1}`,
        schoolName,
        academicYear,
        authorHeader
      })
    );
  }
  return exams;
}

/**
 * Đổi nhanh 1 câu trắc nghiệm hoặc 1 bài tự luận Toán bằng seed mới (0 token, <10ms!)
 */
function rerollMathBlock(examDoc, sectionKind, itemIndex) {
  const newSeed = `reroll_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const randomExamIdx = Math.floor(Math.random() * 10);
  const fresh = generateSingleMathExam({
    grade: examDoc.grade,
    term: examDoc.term,
    examNumber: randomExamIdx + 1,
    seed: newSeed,
    schoolName: examDoc.meta?.schoolName || '',
    academicYear: examDoc.meta?.academicYear || '2026 – 2027'
  });

  const nextDoc = JSON.parse(JSON.stringify(examDoc));
  const secIdx = sectionKind === 'mcq' ? 0 : 1;
  const targetSec = nextDoc.sections[secIdx];
  const freshSec = fresh.sections[secIdx];

  if (targetSec && freshSec && freshSec.items[itemIndex]) {
    targetSec.items[itemIndex] = freshSec.items[itemIndex];
  }

  const mcqs = nextDoc.sections[0]?.items || [];
  const essays = nextDoc.sections[1]?.items || [];
  nextDoc.cognitiveMatrix = computeCognitiveMatrix(mcqs, essays);
  nextDoc.answerKey = buildMathAnswerKey(mcqs, essays);
  return nextDoc;
}

module.exports = {
  generateSingleMathExam,
  generateMathBatch,
  rerollMathBlock,
  computeCognitiveMatrix,
  buildMathAnswerKey
};
