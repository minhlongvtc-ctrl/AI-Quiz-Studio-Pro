const express = require('express');
const { z } = require('zod');
const { query, queryOne, queryAll, withTransaction, newId, computeEstimatedDuration } = require('../db/database');
const { requireAuth } = require('../middleware/auth');
const { rateLimit } = require('../middleware/security');
const { sendPrivateWithEtag } = require('../middleware/privateCache');
const {
  resolveHighSchoolPolicy,
  listHighSchoolMetadata,
  HIGHSCHOOL_SUBJECTS
} = require('../highschool/policyEngine');
const { buildHighSchoolMatrixAndSpec } = require('../highschool/matrixPlanner');
const { generateHighSchoolBatch, rerollHighSchoolQuestion } = require('../highschool/highschoolGenerator');
const { validateSecondaryExam } = require('../secondary/secondaryValidator');
const { exportSecondaryExamsBundle } = require('../secondary/secondaryDocxExporter');
const { normalizeQuestionOptions } = require('../services/antiCheatShuffle');
const {
  persistDiagramSpecToMedia,
  persistTableToMedia,
  persistPrimaryVisualToMedia
} = require('../services/quizMediaPersister');
const billing = require('../services/billingService');
const { runWithTelemetryContext } = require('../services/tokenTelemetryService');

const router = express.Router();

const generateRateLimit = rateLimit({
  windowMs: 60_000,
  max: 6,
  key: (req) => `hs_gen:${req.user?.id || req.ip}`
});

const exportRateLimit = rateLimit({
  windowMs: 60_000,
  max: 15,
  key: (req) => `hs_exp:${req.user?.id || req.ip}`
});

const GenerateBodySchema = z.object({
  subject: z.enum(Object.keys(HIGHSCHOOL_SUBJECTS)).default('math'),
  grade: z.coerce.number().int().min(10).max(12).default(12),
  term: z.enum(['gk1', 'ck1', 'gk2', 'ck2', 'graduation_764']).default('ck1'),
  examMode: z.enum(['periodic_7991', 'graduation_764', 'rubric_comment']).default('periodic_7991'),
  orientation: z.string().trim().max(32).optional().default(''),
  durationMinutes: z.coerce.number().int().min(30).max(150).optional(),
  count: z.coerce.number().int().min(1).max(10).default(1),
  schoolName: z.string().trim().max(120).optional().default(''),
  academicYear: z.string().trim().max(32).optional().default('2026 – 2027'),
  prompt: z.string().trim().max(1500).optional().default('')
});

const RerollBodySchema = z.object({
  examIndex: z.coerce.number().int().min(0).max(9),
  section: z.enum(['mcq4', 'tf4', 'short_answer', 'essay']),
  questionIndex: z.coerce.number().int().min(0).max(50),
  note: z.string().trim().max(400).optional().default('')
});

const ExportBodySchema = z.object({
  includeAnswers: z.boolean().optional().default(true),
  includeMatrix: z.boolean().optional().default(true),
  examIndex: z.coerce.number().int().min(0).max(9).optional()
});

function formatSetSummary(row) {
  let examCount = Number(row.exam_count) || 0;
  try {
    const arr = JSON.parse(row.exams_json || '[]');
    if (Array.isArray(arr)) examCount = arr.length;
  } catch {
    // keep stored count
  }
  const policy = resolveHighSchoolPolicy({
    subject: row.subject,
    grade: row.grade,
    term: row.term,
    examMode: row.exam_mode,
    orientation: row.orientation,
    durationMinutes: row.duration_minutes
  });

  return {
    id: row.id,
    subject: row.subject,
    subjectName: policy.subjectName,
    assessmentType: policy.assessmentType,
    grade: row.grade,
    term: row.term,
    termLabel: policy.termLabel,
    examMode: row.exam_mode,
    orientation: row.orientation || '',
    orientationLabel: policy.orientationLabel || '',
    durationMinutes: row.duration_minutes,
    schoolName: row.school_name || '',
    academicYear: row.academic_year || '2026 – 2027',
    title: row.title,
    promptUsed: row.prompt_used || '',
    tokensUsed: Number(row.tokens_used) || 0,
    examCount,
    regulations: policy.regulations,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function formatSetDetail(row) {
  let exams = [];
  let matrix = {};
  let specification = {};
  try {
    exams = JSON.parse(row.exams_json || '[]');
  } catch {
    exams = [];
  }
  try {
    matrix = JSON.parse(row.matrix_json || '{}');
  } catch {
    matrix = {};
  }
  try {
    specification = JSON.parse(row.spec_json || '{}');
  } catch {
    specification = {};
  }
  return {
    ...formatSetSummary(row),
    matrix,
    specification,
    exams
  };
}

/**
 * GET /api/highschool-exams/meta — Danh mục 12 nhóm môn THPT, khối lớp 10–12 & quy chuẩn QĐ 764 / CV 7991
 */
router.get('/meta', (_req, res) => {
  return res.json({ ok: true, ...listHighSchoolMetadata() });
});

/**
 * GET /api/highschool-exams — Danh sách bộ đề THPT đã lưu (Tenant-isolated)
 */
router.get('/', requireAuth, async (req, res) => {
  try {
    const rows = await queryAll(
      'SELECT * FROM highschool_exam_sets WHERE user_id = $1 ORDER BY updated_at DESC',
      [req.user.id]
    );
    return sendPrivateWithEtag(req, res, { ok: true, sets: rows.map(formatSetSummary) }, 20);
  } catch (err) {
    console.error('List highschool exams error:', err);
    return res.status(500).json({ error: 'Không thể tải danh sách bộ đề THPT.', requestId: req.requestId });
  }
});

/**
 * GET /api/highschool-exams/:id — Chi tiết 1 bộ đề THPT (Tenant-isolated)
 */
router.get('/:id', requireAuth, async (req, res) => {
  try {
    const row = await queryOne(
      'SELECT * FROM highschool_exam_sets WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user.id]
    );
    if (!row) {
      return res.status(404).json({ error: 'Không tìm thấy bộ đề THPT này.', requestId: req.requestId });
    }
    return sendPrivateWithEtag(req, res, { ok: true, set: formatSetDetail(row) }, 20);
  } catch (err) {
    console.error('Get highschool exam error:', err);
    return res.status(500).json({ error: 'Không thể tải chi tiết bộ đề THPT.', requestId: req.requestId });
  }
});

/**
 * POST /api/highschool-exams/generate — Sinh bộ 1–10 đề THPT chuẩn TT 22, CV 7991 & QĐ 764
 */
router.post('/generate', requireAuth, generateRateLimit, async (req, res) => {
  req.setTimeout(180000);
  res.setTimeout(180000);

  const parsed = GenerateBodySchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Tham số tạo đề THPT không hợp lệ.',
      code: 'VALIDATION_ERROR',
      requestId: req.requestId
    });
  }

  const input = parsed.data;
  const policy = resolveHighSchoolPolicy(input);
  const { matrix, specification } = buildHighSchoolMatrixAndSpec(policy);

  const fullPackCost = billing.calculateExamPackCost(input.count, { useFreeTrial: false });
  let hold;
  try {
    hold = await billing.beginBillableOperation(req.user.id, {
      allowFreeTrial: input.count === 1,
      costVnd: fullPackCost,
      referenceType: 'highschool_exam_generate',
      referenceId: '',
      note: `Tạo bộ ${input.count} đề THPT ${policy.shortName} Lớp ${policy.grade}`
    });
  } catch (billErr) {
    if (billErr.code === 'INSUFFICIENT_BALANCE') {
      return res.status(402).json({
        error: `Cần ${fullPackCost.toLocaleString('vi-VN')}đ để tạo bộ ${input.count} đề (số dư hiện tại: ${billErr.currentBalance.toLocaleString('vi-VN')}đ).`,
        code: 'INSUFFICIENT_BALANCE',
        requiredAmount: fullPackCost,
        currentBalance: billErr.currentBalance,
        shortfall: billErr.shortfall,
        requestId: req.requestId
      });
    }
    console.error(`[${req.requestId}] HighSchool pre-billing error:`, billErr.message);
    return res.status(500).json({ error: 'Không thể xử lý giao dịch ví.', requestId: req.requestId });
  }

  const usedFreeTrial = hold.usedFreeTrial;
  let chargedAmount = hold.chargedAmount;

  try {
    const genRes = await runWithTelemetryContext(
      { userId: req.user.id, featureAgent: 'highschool_generate', metadata: { subject: policy.subject, grade: policy.grade, count: input.count } },
      () =>
        generateHighSchoolBatch({
          policy,
          matrix,
          count: input.count,
          userNote: input.prompt
        })
    );

    if (!Array.isArray(genRes?.exams) || genRes.exams.length === 0) {
      const emptyErr = new Error('Hệ thống AI không trả về được bộ đề THPT hợp lệ.');
      emptyErr.statusCode = 503;
      throw emptyErr;
    }

    const id = newId('hsx');
    const now = new Date().toISOString();
    const title = `Đề ${policy.shortName} Lớp ${policy.grade} — ${policy.termLabel} (${genRes.exams.length} đề)`;

    await query(
      `INSERT INTO highschool_exam_sets (
        id, user_id, subject, grade, term, exam_mode, orientation, duration_minutes,
        school_name, academic_year, title, prompt_used,
        matrix_json, spec_json, exams_json, exam_count, tokens_used,
        schema_version, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, 1, $18, $19)`,
      [
        id,
        req.user.id,
        policy.subject,
        policy.grade,
        policy.term,
        policy.examMode,
        policy.orientation,
        policy.durationMinutes,
        input.schoolName,
        input.academicYear,
        title,
        input.prompt,
        JSON.stringify(matrix),
        JSON.stringify(specification),
        JSON.stringify(genRes.exams),
        genRes.exams.length,
        genRes.tokensUsed,
        now,
        now
      ]
    );

    const actualCost = usedFreeTrial
      ? 0
      : billing.calculateExamPackCost(genRes.exams.length, { useFreeTrial: false });
    const settled = await billing.settleBillableOperation(hold.holdId, {
      actualCostVnd: actualCost,
      referenceId: id,
      note:
        !usedFreeTrial && genRes.exams.length < input.count
          ? `Hoàn chênh lệch tự động THPT (${genRes.exams.length}/${input.count} đề)`
          : ''
    });
    chargedAmount = settled.settledAmount;

    const [savedRow, freeTrials, walletBalance] = await Promise.all([
      queryOne('SELECT * FROM highschool_exam_sets WHERE id = $1 AND user_id = $2', [id, req.user.id]),
      billing.getUserFreeTrialInfo(req.user.id),
      billing.getUserWalletBalance(req.user.id)
    ]);

    return res.status(201).json({
      ok: true,
      set: formatSetDetail(savedRow),
      warnings: genRes.warnings || [],
      chargedAmount,
      usedFreeTrial,
      freeTrials,
      walletBalance
    });
  } catch (err) {
    try {
      await billing.releaseBillableOperation(hold.holdId, {
        reason: `Hoàn tự động 100% do lỗi sinh đề THPT ${policy.shortName} Lớp ${policy.grade}`
      });
    } catch (refundErr) {
      console.error(`[${req.requestId}] HighSchool release hold error:`, refundErr.message);
    }
    const walletNote = billing.buildFailureWalletNote(hold);
    console.error(`[${req.requestId}] HighSchool generate error:`, err.message);
    return res.status(err.statusCode || 503).json({
      error: `Không thể tạo bộ đề THPT lúc này. ${walletNote}`,
      walletNote,
      code: 'HIGHSCHOOL_GENERATE_FAILED',
      requestId: req.requestId
    });
  }
});

/**
 * POST /api/highschool-exams/:id/reroll-question — Đổi riêng 1 câu hỏi THPT (1.000đ/lượt)
 */
router.post('/:id/reroll-question', requireAuth, generateRateLimit, async (req, res) => {
  let row;
  try {
    row = await queryOne(
      'SELECT * FROM highschool_exam_sets WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user.id]
    );
  } catch (err) {
    console.error(`[${req.requestId}] HighSchool reroll load error:`, err.message);
    return res.status(500).json({ error: 'Không thể tải bộ đề THPT.', requestId: req.requestId });
  }
  if (!row) {
    return res.status(404).json({ error: 'Không tìm thấy bộ đề THPT này.', requestId: req.requestId });
  }

  const parsed = RerollBodySchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'Thông tin câu hỏi cần đổi không hợp lệ.', requestId: req.requestId });
  }

  const { examIndex, section, questionIndex, note } = parsed.data;
  const exams = JSON.parse(row.exams_json || '[]');
  const targetExam = exams[examIndex];
  const existingQ = targetExam?.[section]?.[questionIndex];
  if (!existingQ) {
    return res.status(404).json({ error: 'Không tìm thấy câu hỏi cần đổi.', requestId: req.requestId });
  }

  const rerollCost = billing.calculateHighSchoolRerollCost();
  let hold;
  try {
    hold = await billing.beginBillableOperation(req.user.id, {
      allowFreeTrial: false,
      costVnd: rerollCost,
      referenceType: 'highschool_reroll',
      referenceId: row.id,
      note: `Đổi 1 câu THPT ${row.subject} Lớp ${row.grade} (${section} #${questionIndex + 1})`
    });
  } catch (billErr) {
    if (billErr.code === 'INSUFFICIENT_BALANCE') {
      return res.status(402).json({
        error: `Cần ${rerollCost.toLocaleString('vi-VN')}đ để đổi câu hỏi này (số dư hiện tại: ${billErr.currentBalance.toLocaleString('vi-VN')}đ).`,
        code: 'INSUFFICIENT_BALANCE',
        requiredAmount: rerollCost,
        currentBalance: billErr.currentBalance,
        shortfall: billErr.shortfall,
        requestId: req.requestId
      });
    }
    return res.status(500).json({ error: 'Không thể xử lý giao dịch ví.', requestId: req.requestId });
  }
  const chargedAmount = hold.chargedAmount;

  try {
    const policy = resolveHighSchoolPolicy({
      subject: row.subject,
      grade: row.grade,
      term: row.term,
      examMode: row.exam_mode,
      orientation: row.orientation,
      durationMinutes: row.duration_minutes
    });

    const rerollRes = await runWithTelemetryContext(
      { userId: req.user.id, featureAgent: 'highschool_reroll', metadata: { setId: row.id, section } },
      () =>
        rerollHighSchoolQuestion({
          policy,
          section,
          existingQuestion: existingQ,
          userNote: note
        })
    );

    if (!rerollRes?.question) {
      throw new Error('AI không trả về câu hỏi thay thế hợp lệ.');
    }

    targetExam[section][questionIndex] = rerollRes.question;
    const validation = validateSecondaryExam(targetExam, policy);
    exams[examIndex] = validation.exam;

    const now = new Date().toISOString();
    await query(
      'UPDATE highschool_exam_sets SET exams_json = $1, tokens_used = COALESCE(tokens_used, 0) + $2, updated_at = $3 WHERE id = $4 AND user_id = $5',
      [JSON.stringify(exams), rerollRes.tokensUsed, now, row.id, req.user.id]
    );

    await billing.settleBillableOperation(hold.holdId, { referenceId: row.id });

    const [updated, walletBalance] = await Promise.all([
      queryOne('SELECT * FROM highschool_exam_sets WHERE id = $1 AND user_id = $2', [row.id, req.user.id]),
      billing.getUserWalletBalance(req.user.id)
    ]);

    return res.json({
      ok: true,
      set: formatSetDetail(updated),
      warnings: validation.warnings || [],
      chargedAmount,
      walletBalance
    });
  } catch (err) {
    try {
      await billing.releaseBillableOperation(hold.holdId, {
        reason: `Hoàn tiền tự động 100% do lỗi đổi câu THPT ${row.subject} Lớp ${row.grade}`
      });
    } catch (refundErr) {
      console.error(`[${req.requestId}] HighSchool reroll release error:`, refundErr.message);
    }
    const walletNote = billing.buildFailureWalletNote(hold);
    console.error(`[${req.requestId}] HighSchool reroll error:`, err.message);
    return res.status(503).json({
      error: `Không thể đổi câu hỏi lúc này. ${walletNote}`,
      walletNote,
      requestId: req.requestId
    });
  }
});

/**
 * POST /api/highschool-exams/:id/export — Xuất file .docx / .zip chuẩn A4 THPT (Word OMML native)
 */
router.post('/:id/export', requireAuth, exportRateLimit, async (req, res) => {
  try {
    const row = await queryOne(
      'SELECT * FROM highschool_exam_sets WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user.id]
    );
    if (!row) {
      return res.status(404).json({ error: 'Không tìm thấy bộ đề THPT này.', requestId: req.requestId });
    }

    const parsed = ExportBodySchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'Tuỳ chọn xuất file không hợp lệ.', requestId: req.requestId });
    }

    const detail = formatSetDetail(row);
    const { includeAnswers, includeMatrix, examIndex } = parsed.data;
    const examsToExport =
      typeof examIndex === 'number' && detail.exams[examIndex]
        ? [detail.exams[examIndex]]
        : detail.exams;

    if (!examsToExport || examsToExport.length === 0) {
      return res.status(400).json({ error: 'Bộ đề chưa có dữ liệu để xuất.', requestId: req.requestId });
    }

    const bundle = await exportSecondaryExamsBundle({
      exams: examsToExport,
      meta: {
        filePrefix: 'De_THPT',
        departmentLabel: 'SỞ GIÁO DỤC VÀ ĐÀO TẠO',
        defaultSchoolLabel: 'TRƯỜNG THPT ............................',
        subject: detail.subject,
        subjectName: detail.subjectName,
        assessmentType: detail.assessmentType,
        grade: detail.grade,
        term: detail.term,
        termLabel: detail.termLabel,
        durationMinutes: detail.durationMinutes,
        schoolName: detail.schoolName,
        academicYear: detail.academicYear
      },
      matrix: detail.matrix,
      specification: detail.specification,
      includeAnswers,
      includeMatrix
    });

    res.setHeader('Content-Type', bundle.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${bundle.filename}"`);
    return res.send(bundle.buffer);
  } catch (err) {
    console.error(`[${req.requestId}] HighSchool export error:`, err.message);
    return res.status(500).json({
      error: 'Không thể xuất file Word cho bộ đề này.',
      requestId: req.requestId
    });
  }
});

/**
 * POST /api/highschool-exams/:id/convert-to-quiz — Chuyển Phần I (MCQ) sang Phòng thi QR chống gian lận
 */
router.post('/:id/convert-to-quiz', requireAuth, async (req, res) => {
  try {
    const row = await queryOne(
      'SELECT * FROM highschool_exam_sets WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user.id]
    );
    if (!row) {
      return res.status(404).json({ error: 'Không tìm thấy bộ đề THPT này.', requestId: req.requestId });
    }

    const detail = formatSetDetail(row);
    const examIdx = Math.max(0, Math.min(detail.exams.length - 1, Number(req.body?.examIndex) || 0));
    const exam = detail.exams[examIdx];
    const mcqs = exam?.mcq4 || [];

    if (mcqs.length === 0) {
      return res.status(400).json({
        error: 'Đề này không có câu Trắc nghiệm nhiều lựa chọn (Phần I) để chuyển sang phòng thi QR.',
        requestId: req.requestId
      });
    }

    const quizId = newId('quiz');
    const now = new Date().toISOString();
    const questions = [];
    for (let idx = 0; idx < mcqs.length; idx += 1) {
      const q = mcqs[idx];
      const qId = newId('q');
      const diagSpec = q.diagramSpec || q.diagram || null;
      let questionImage = diagSpec ? await persistDiagramSpecToMedia(req.user.id, diagSpec) : '';
      if (!questionImage && q.table) {
        questionImage = await persistTableToMedia(req.user.id, q.table);
      }
      const rawOpts = [];
      for (let oi = 0; oi < (q.options || []).length; oi += 1) {
        const o = q.options[oi];
        if (o && typeof o === 'object') {
          const optDiag = o.diagramSpec || o.diagram || null;
          const optImg = optDiag
            ? await persistDiagramSpecToMedia(req.user.id, optDiag)
            : o.visual || o.image
              ? await persistPrimaryVisualToMedia(req.user.id, o.visual || o.image, { targetWidth: 200 })
              : '';
          rawOpts.push({ text: String(o.text ?? o.label ?? '').trim(), image: optImg });
        } else {
          rawOpts.push(o);
        }
      }
      const fullStem = [q.stem, q.stemAfterVisual].map((s) => String(s || '').trim()).filter(Boolean).join('\n');
      questions.push({
        id: qId,
        orderIndex: idx,
        section: q.topic || detail.subjectName,
        difficulty: q.level === 'apply' ? 'hard' : q.level === 'understand' ? 'medium' : 'easy',
        timeLimitSec: q.level === 'apply' ? 45 : q.level === 'understand' ? 30 : 20,
        revealDurationSec: 5,
        questionText: fullStem || q.stem || `(Câu ${idx + 1})`,
        questionImage,
        options: normalizeQuestionOptions(rawOpts, q.correctIndex, qId),
        correctIndex: q.correctIndex,
        explanation: q.explanation || ''
      });
    }

    const estSec = computeEstimatedDuration(questions);

    await withTransaction(async (tx) => {
      await tx.query(
        `INSERT INTO quiz_sets (
          id, user_id, title, description, goal_type, total_questions,
          estimated_duration_sec, status, is_template, created_at, updated_at
        ) VALUES ($1, $2, $3, $4, 'assessment', $5, $6, 'ready', 0, $7, $8)`,
        [
          quizId,
          req.user.id,
          `${detail.title} — Mã đề ${exam.examCode || 101 + examIdx} (Thi QR)`,
          `Chuyển đổi từ Đề THPT ${detail.subjectName} Lớp ${detail.grade} (${detail.regulations.join(', ')})`,
          questions.length,
          estSec,
          now,
          now
        ]
      );

      for (const q of questions) {
        await tx.query(
          `INSERT INTO questions (
            id, quiz_set_id, order_index, section, source_ref, difficulty,
            time_limit_sec, reveal_duration_sec, question_text, question_image, options_json,
            correct_index, explanation
          ) VALUES ($1, $2, $3, $4, '', $5, $6, $7, $8, $9, $10, $11, $12)`,
          [
            q.id,
            quizId,
            q.orderIndex,
            q.section,
            q.difficulty,
            q.timeLimitSec,
            q.revealDurationSec,
            q.questionText,
            q.questionImage || '',
            JSON.stringify(q.options),
            q.correctIndex,
            q.explanation
          ]
        );
      }
    });

    return res.status(201).json({ ok: true, quizId, totalQuestions: questions.length });
  } catch (err) {
    console.error(`[${req.requestId}] HighSchool convert-to-quiz error:`, err.message);
    return res.status(500).json({ error: 'Không thể chuyển sang phòng thi QR.', requestId: req.requestId });
  }
});

/**
 * DELETE /api/highschool-exams/:id — Xóa bộ đề THPT (Tenant-isolated)
 */
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const result = await query(
      'DELETE FROM highschool_exam_sets WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user.id]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Không tìm thấy bộ đề THPT để xóa.', requestId: req.requestId });
    }
    return res.json({ ok: true });
  } catch (err) {
    console.error(`[${req.requestId}] HighSchool delete error:`, err.message);
    return res.status(500).json({ error: 'Không thể xóa bộ đề THPT.', requestId: req.requestId });
  }
});

module.exports = router;
