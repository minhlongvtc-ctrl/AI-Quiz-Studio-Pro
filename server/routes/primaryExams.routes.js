const express = require('express');
const { db, newId, computeEstimatedDuration } = require('../db/database');
const { requireAuth } = require('../middleware/auth');
const { sendPrivateWithEtag } = require('../middleware/privateCache');
const { getCurriculumProfile } = require('../primary/curriculumMatrix');
const { generateMathBatch, rerollMathBlock } = require('../primary/mathGenerators');
const { validateMathExam } = require('../primary/mathValidator');
const {
  parseMathPromptSpec,
  skinMathWordProblems,
  applyMathPromptCustomizations,
  generateVietnameseBatch,
  rerollVietnameseBlock
} = require('../primary/promptParser');
const { exportPrimaryExamsBundle } = require('../primary/primaryDocxExporter');
const { normalizeQuestionOptions } = require('../services/antiCheatShuffle');
const billing = require('../services/billingService');
const { runWithTelemetryContext } = require('../services/tokenTelemetryService');

const router = express.Router();

function formatSetSummary(row) {
  let examCount = Number(row.exam_count) || 0;
  try {
    const arr = JSON.parse(row.exams_json || '[]');
    if (Array.isArray(arr)) examCount = arr.length;
  } catch {
    // keep stored exam_count
  }
  const termCode = row.term || row.exam_term_code || 'ck1';
  return {
    id: row.id,
    subject: row.subject,
    grade: row.grade,
    term: termCode,
    examTermCode: termCode,
    examTerm: row.exam_term || '',
    schemaVersion: row.schema_version || 2,
    academicYear: row.academic_year || '2026 – 2027',
    durationMinutes: row.duration_minutes || 40,
    schoolName: row.school_name || '',
    title: row.title,
    promptUsed: row.prompt_used || '',
    tokensUsed: Number(row.tokens_used) || 0,
    examCount,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function formatSetDetail(row) {
  let exams = [];
  try {
    exams = JSON.parse(row.exams_json || '[]');
  } catch {
    exams = [];
  }
  return {
    ...formatSetSummary(row),
    exams
  };
}

/**
 * GET /api/primary-exams — Danh sách bộ đề Tiểu học đã lưu của giáo viên
 */
router.get('/', requireAuth, (req, res) => {
  const rows = db
    .prepare('SELECT * FROM primary_exam_sets WHERE user_id = ? ORDER BY updated_at DESC')
    .all(req.user.id);
  return sendPrivateWithEtag(req, res, { ok: true, sets: rows.map(formatSetSummary) }, 20);
});

/**
 * GET /api/primary-exams/:id — Chi tiết 1 bộ đề Tiểu học
 */
router.get('/:id', requireAuth, (req, res) => {
  const row = db
    .prepare('SELECT * FROM primary_exam_sets WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id);
  if (!row) return res.status(404).json({ error: 'Không tìm thấy bộ đề Tiểu học này.' });
  return sendPrivateWithEtag(req, res, { ok: true, set: formatSetDetail(row) }, 20);
});

/**
 * POST /api/primary-exams/generate — Sinh bộ 1–10 đề Toán hoặc Tiếng Việt Lớp 1–5
 */
router.post('/generate', requireAuth, async (req, res) => {
  // Mở rộng timeout lên 120 giây để hỗ trợ auto-retry + fallback mượt mà cho bộ nhiều đề
  req.setTimeout(120000);
  res.setTimeout(120000);
  try {
    const subject = req.body?.subject === 'vietnamese' ? 'vietnamese' : 'math';
    const rawGrade = Math.min(5, Math.max(1, Number(req.body?.grade) || 1));
    const rawTerm = ['gk1', 'ck1', 'gk2', 'ck2'].includes(req.body?.term) ? req.body.term : 'ck1';
    const rawCount = Math.min(10, Math.max(1, Number(req.body?.count) || 1));
    const prompt = String(req.body?.prompt || '').trim();
    const schoolName = String(req.body?.schoolName || '').trim();
    const academicYear = String(req.body?.academicYear || '2026 – 2027').trim();
    const enableSkinning = Boolean(req.body?.enableSkinning);

    // Kiểm tra phí ví theo quy mô bộ đề:
    // - 1 đề: miễn phí trong 3 lượt dùng thử đầu tiên của tài khoản; hết 3 lượt tính 5.000đ/đề
    // - 2–10 đề: 5.000đ/đề, tối đa 50.000đ
    let usedFreeTrial = false;
    if (rawCount === 1) {
      const trialRes = billing.consumeFreeTrialAtomic(req.user.id);
      usedFreeTrial = trialRes.consumed;
    }
    const requiredCost = billing.calculateExamPackCost(rawCount, { useFreeTrial: usedFreeTrial });
    let chargedAmount = 0;

    if (requiredCost > 0) {
      try {
        billing.chargeWalletAtomic(req.user.id, requiredCost, {
          referenceType: 'primary_exam_generate',
          referenceId: '',
          note: `Tạo bộ ${rawCount} đề ${subject === 'vietnamese' ? 'Tiếng Việt' : 'Toán'} Lớp ${rawGrade}`
        });
        chargedAmount = requiredCost;
      } catch (billErr) {
        if (billErr.code === 'INSUFFICIENT_BALANCE') {
          return res.status(402).json({
            error: `Cần ${requiredCost.toLocaleString('vi-VN')}đ để tạo bộ ${rawCount} đề (số dư hiện tại: ${billErr.currentBalance.toLocaleString('vi-VN')}đ).`,
            code: 'INSUFFICIENT_BALANCE',
            requiredAmount: requiredCost,
            currentBalance: billErr.currentBalance,
            shortfall: billErr.shortfall,
            examCount: rawCount
          });
        }
        throw billErr;
      }
    }

    let exams = [];
    let tokensUsed = 0;
    let finalGrade = rawGrade;
    let finalTerm = rawTerm;
    let notes = [];

    try {
      if (subject === 'math') {
        const parsed = await runWithTelemetryContext(
          { userId: req.user.id, featureAgent: 'primary_parse', metadata: { subject, grade: rawGrade } },
          () =>
            parseMathPromptSpec(prompt, {
              grade: rawGrade,
              term: rawTerm,
              count: rawCount,
              schoolName,
              academicYear
            })
        );
        tokensUsed += parsed.tokensUsed;
        finalGrade = parsed.spec.grade;
        finalTerm = parsed.spec.term;

        const rawBatch = generateMathBatch({
          grade: finalGrade,
          term: finalTerm,
          count: rawCount,
          schoolName: parsed.spec.schoolName || schoolName,
          academicYear: parsed.spec.academicYear || academicYear
        });

        if (prompt) {
          const customized = await runWithTelemetryContext(
            { userId: req.user.id, featureAgent: 'primary_skinning', metadata: { subject, grade: finalGrade } },
            () => applyMathPromptCustomizations(rawBatch, prompt, { ...parsed.spec, grade: finalGrade })
          );
          tokensUsed += customized.tokensUsed;
          if (customized.skinnedCount > 0 || customized.customizedMcqCount > 0) {
            const parts = [];
            if (customized.skinnedCount > 0) parts.push(`${customized.skinnedCount} bài toán lời văn`);
            if (customized.customizedMcqCount > 0) parts.push(`${customized.customizedMcqCount} câu trắc nghiệm`);
            notes.push(`AI đã áp dụng yêu cầu prompt vào ${parts.join(' và ')}.`);
          }
        } else if (enableSkinning && parsed.spec.theme) {
          const skinned = await runWithTelemetryContext(
            { userId: req.user.id, featureAgent: 'primary_skinning', metadata: { subject, grade: finalGrade } },
            () => skinMathWordProblems(rawBatch, parsed.spec.theme)
          );
          tokensUsed += skinned.tokensUsed;
          if (skinned.skinnedCount > 0) {
            notes.push(`Đã cá nhân hóa ${skinned.skinnedCount} bài toán lời văn theo chủ đề "${parsed.spec.theme}".`);
          }
        }

        exams = rawBatch.map((ex) => validateMathExam(ex).exam);
      } else {
        const result = await runWithTelemetryContext(
          { userId: req.user.id, featureAgent: 'primary_vietnamese', metadata: { subject, grade: rawGrade, count: rawCount } },
          () =>
            generateVietnameseBatch({
              grade: rawGrade,
              term: rawTerm,
              count: rawCount,
              prompt,
              schoolName,
              academicYear
            })
        );
        exams = result.exams;
        tokensUsed = result.tokensUsed;
        notes = result.fixes.slice(0, 6);
      }
    } catch (genErr) {
      // AI lỗi hoàn toàn -> Tự động hoàn 100% số tiền đã khấu trừ hoặc hoàn lượt dùng thử!
      if (usedFreeTrial) {
        try {
          billing.restoreFreeTrialAtomic(req.user.id);
        } catch {
          // ignore
        }
      }
      if (chargedAmount > 0) {
        billing.refundWalletAtomic(req.user.id, chargedAmount, {
          referenceType: 'primary_exam_generate',
          referenceId: '',
          note: `Hoàn tiền tự động 100% do lỗi tạo bộ ${rawCount} đề`
        });
      }
      throw genErr;
    }

    // Nếu AI chỉ tạo được một phần số đề đã trả tiền -> tự hoàn lại phần chênh lệch!
    if (chargedAmount > 0 && exams.length < rawCount) {
      const actualCost = billing.calculateExamPackCost(exams.length);
      const refundDiff = Math.max(0, chargedAmount - actualCost);
      if (refundDiff > 0) {
        billing.refundWalletAtomic(req.user.id, refundDiff, {
          referenceType: 'primary_exam_generate',
          referenceId: '',
          note: `Hoàn chênh lệch (tạo thành công ${exams.length}/${rawCount} đề)`
        });
        chargedAmount = actualCost;
        notes.push(`Đã tự động hoàn lại ${refundDiff.toLocaleString('vi-VN')}đ vào ví cho các đề chưa tạo được.`);
      }
    }

    const profile = getCurriculumProfile(subject, finalGrade, finalTerm);
    const subjName = subject === 'vietnamese' ? 'Tiếng Việt' : 'Toán';
    const title =
      String(req.body?.title || '').trim() ||
      `Bộ ${exams.length} đề ${subjName} Lớp ${finalGrade} – ${profile.termShort}`;

    const setId = newId('pex');
    const now = new Date().toISOString();
    const finalSchoolName = String(exams[0]?.meta?.schoolName || schoolName || '').trim();
    const finalAcademicYear = String(exams[0]?.meta?.academicYear || academicYear || '2026 – 2027').trim();
    const finalDuration = Number(exams[0]?.meta?.durationMinutes || profile.durationMinutes) || 40;

    db.prepare(
      `INSERT INTO primary_exam_sets (
        id, user_id, subject, grade, term, exam_term_code, schema_version,
        title, exam_term, academic_year, duration_minutes, school_name,
        exam_count, exams_json, prompt_used, tokens_used, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      setId,
      req.user.id,
      subject,
      finalGrade,
      finalTerm,
      finalTerm,
      2,
      title,
      profile.termLabel,
      finalAcademicYear,
      finalDuration,
      finalSchoolName,
      exams.length,
      JSON.stringify(exams),
      prompt,
      tokensUsed,
      now,
      now
    );

    const saved = db.prepare('SELECT * FROM primary_exam_sets WHERE id = ?').get(setId);
    return res.status(201).json({
      ok: true,
      set: formatSetDetail(saved),
      tokensUsed,
      chargedAmount,
      usedFreeTrial,
      freeTrials: billing.getUserFreeTrialInfo(req.user.id),
      walletBalance: billing.getUserWalletBalance(req.user.id),
      notes
    });
  } catch (err) {
    console.error('Primary exam generate error:', err);
    return res.status(err.statusCode || 500).json({
      error: err.message || 'Hệ thống AI tạm thời chưa phản hồi. Vui lòng bấm Thử lại.',
      retryable: err.retryable !== false,
      code: err.code || 'PRIMARY_GENERATE_ERROR'
    });
  }
});

/**
 * PUT /api/primary-exams/:id — Lưu chỉnh sửa trực tiếp từ Live A4 Preview
 */
router.put('/:id', requireAuth, (req, res) => {
  const row = db
    .prepare('SELECT * FROM primary_exam_sets WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id);
  if (!row) return res.status(404).json({ error: 'Không tìm thấy bộ đề Tiểu học.' });

  const nextTitle = String(req.body?.title || row.title).trim();
  let nextExams = Array.isArray(req.body?.exams) ? req.body.exams : null;
  if (!nextExams) {
    return res.status(400).json({ error: 'Thiếu danh sách exams cần lưu.' });
  }

  if (row.subject === 'math') {
    nextExams = nextExams.map((ex) => validateMathExam(ex).exam);
  }

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE primary_exam_sets
     SET title = ?, exam_count = ?, exams_json = ?, updated_at = ?
     WHERE id = ? AND user_id = ?`
  ).run(nextTitle, nextExams.length, JSON.stringify(nextExams), now, row.id, req.user.id);

  const updated = db.prepare('SELECT * FROM primary_exam_sets WHERE id = ?').get(row.id);
  return res.json({ ok: true, set: formatSetDetail(updated) });
});

/**
 * POST /api/primary-exams/:id/reroll-block — Đổi nhanh 1 câu / 1 bài trong 1 đề
 * - Toán: 0 token (<10ms)
 * - Tiếng Việt: AI sinh lại riêng phần Đọc hoặc phần Viết
 */
router.post('/:id/reroll-block', requireAuth, async (req, res) => {
  req.setTimeout(120000);
  res.setTimeout(120000);
  try {
    const row = db
      .prepare('SELECT * FROM primary_exam_sets WHERE id = ? AND user_id = ?')
      .get(req.params.id, req.user.id);
    if (!row) return res.status(404).json({ error: 'Không tìm thấy bộ đề Tiểu học.' });

    const exams = JSON.parse(row.exams_json || '[]');
    const examIndex = Number(req.body?.examIndex) || 0;
    if (!exams[examIndex]) {
      return res.status(400).json({ error: 'Chỉ số đề không hợp lệ.' });
    }

    const currentMathRerolls = Number(exams[examIndex]?.mathRerollsUsed) || 0;
    const scope = ['reading', 'writing', 'all'].includes(req.body?.scope) ? req.body.scope : 'reading';
    const rerollCost = billing.calculatePrimaryRerollCost({
      subject: row.subject,
      scope,
      mathRerollsUsed: currentMathRerolls
    });

    let chargedAmount = 0;
    if (rerollCost > 0) {
      try {
        billing.chargeWalletAtomic(req.user.id, rerollCost, {
          referenceType: 'primary_reroll',
          referenceId: row.id,
          note:
            row.subject === 'math'
              ? `Đổi bài Toán Lớp ${row.grade} (lượt #${currentMathRerolls + 1})`
              : `AI viết lại Tiếng Việt Lớp ${row.grade} (${scope})`
        });
        chargedAmount = rerollCost;
      } catch (billErr) {
        if (billErr.code === 'INSUFFICIENT_BALANCE') {
          return res.status(402).json({
            error: `Cần ${rerollCost.toLocaleString('vi-VN')}đ để đổi nội dung này (số dư hiện tại: ${billErr.currentBalance.toLocaleString('vi-VN')}đ).`,
            code: 'INSUFFICIENT_BALANCE',
            requiredAmount: rerollCost,
            currentBalance: billErr.currentBalance,
            shortfall: billErr.shortfall
          });
        }
        throw billErr;
      }
    }

    let tokensAdded = 0;
    try {
      if (row.subject === 'math') {
        const sectionKind = req.body?.sectionKind === 'essay' ? 'essay' : 'mcq';
        const itemIndex = Number(req.body?.itemIndex) || 0;
        const rerolled = rerollMathBlock(exams[examIndex], sectionKind, itemIndex);
        const validated = validateMathExam(rerolled).exam;
        validated.mathRerollsUsed = currentMathRerolls + 1;
        exams[examIndex] = validated;
      } else {
        const instruction = String(req.body?.instruction || '').trim();
        const result = await runWithTelemetryContext(
          { userId: req.user.id, featureAgent: 'primary_reroll', metadata: { setId: row.id, scope } },
          () => rerollVietnameseBlock(exams[examIndex], scope, instruction)
        );
        exams[examIndex] = result.exam;
        tokensAdded = result.tokensUsed || 0;
      }
    } catch (rerollErr) {
      if (chargedAmount > 0) {
        try {
          billing.refundWalletAtomic(req.user.id, chargedAmount, {
            referenceType: 'primary_reroll_refund',
            referenceId: row.id,
            note: `Hoàn tiền tự động 100% do lỗi đổi nội dung ${row.subject}`
          });
        } catch {
          // ignore
        }
      }
      throw rerollErr;
    }

    const now = new Date().toISOString();
    db.prepare(
      `UPDATE primary_exam_sets
       SET exams_json = ?, tokens_used = COALESCE(tokens_used, 0) + ?, updated_at = ?
       WHERE id = ? AND user_id = ?`
    ).run(JSON.stringify(exams), tokensAdded, now, row.id, req.user.id);

    const updated = db.prepare('SELECT * FROM primary_exam_sets WHERE id = ?').get(row.id);
    return res.json({
      ok: true,
      set: formatSetDetail(updated),
      tokensAdded,
      chargedAmount,
      walletBalance: billing.getUserWalletBalance(req.user.id)
    });
  } catch (err) {
    console.error('Primary reroll error:', err);
    return res.status(err.statusCode || 500).json({
      error: err.message || 'Hệ thống AI tạm thời chưa phản hồi. Vui lòng thử lại.',
      retryable: err.retryable !== false,
      code: err.code || 'PRIMARY_REROLL_ERROR'
    });
  }
});

/**
 * POST /api/primary-exams/:id/export-zip — Xuất .zip (từng đề + phiếu GV + đáp án) hoặc .docx gộp
 */
router.post('/:id/export-zip', requireAuth, async (req, res) => {
  try {
    const row = db
      .prepare('SELECT * FROM primary_exam_sets WHERE id = ? AND user_id = ?')
      .get(req.params.id, req.user.id);
    if (!row) return res.status(404).json({ error: 'Không tìm thấy bộ đề Tiểu học.' });

    const exams = JSON.parse(row.exams_json || '[]');
    const exportMode = req.body?.exportMode === 'merged_docx' ? 'merged_docx' : 'zip';
    const overrides = {
      schoolName: req.body?.schoolName,
      academicYear: req.body?.academicYear,
      durationMinutes: req.body?.durationMinutes
    };

    const { buffer, fileName, contentType } = await exportPrimaryExamsBundle({
      exams,
      title: row.title,
      exportMode,
      overrides
    });

    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.setHeader('Cache-Control', 'private, no-store');
    return res.send(buffer);
  } catch (err) {
    console.error('Primary export error:', err);
    return res.status(500).json({ error: err.message || 'Lỗi xuất file Word.' });
  }
});

/**
 * POST /api/primary-exams/:id/to-live-quiz — Chuyển 1-click phần Trắc nghiệm của 1 đề sang Live Quiz (Cute-alism QR!)
 */
router.post('/:id/to-live-quiz', requireAuth, (req, res) => {
  try {
    const row = db
      .prepare('SELECT * FROM primary_exam_sets WHERE id = ? AND user_id = ?')
      .get(req.params.id, req.user.id);
    if (!row) return res.status(404).json({ error: 'Không tìm thấy bộ đề Tiểu học.' });

    const exams = JSON.parse(row.exams_json || '[]');
    const examIndex = Number(req.body?.examIndex) || 0;
    const targetExam = exams[examIndex] || exams[0];
    if (!targetExam) return res.status(400).json({ error: 'Bộ đề rỗng.' });

    const mcqs =
      row.subject === 'vietnamese'
        ? targetExam.sections?.[0]?.mcqs || []
        : targetExam.sections?.[0]?.items || [];

    if (mcqs.length === 0) {
      return res.status(400).json({ error: 'Đề này không có câu hỏi trắc nghiệm để mở phòng thi trực tuyến.' });
    }

    const quizId = newId('quiz');
    const roomTheme = req.body?.roomTheme === 'default' ? 'default' : 'cute';
    const subjLabel = row.subject === 'vietnamese' ? 'Tiếng Việt' : 'Toán';
    const quizTitle = `${subjLabel} Lớp ${targetExam.grade} – Đề số ${targetExam.examNumber} (Trắc nghiệm)`;

    const mapped = mcqs.map((q, idx) => {
      const qId = newId('q');
      const shapeVnMap = {
        circle: 'Hình tròn',
        triangle: 'Hình tam giác',
        square: 'Hình vuông',
        rectangle: 'Hình chữ nhật',
        cube: 'Khối lập phương',
        box: 'Khối hộp chữ nhật'
      };
      const opts = (q.options || []).map((o, oi) => {
        if (typeof o === 'string') return o;
        if (o && typeof o === 'object') {
          if (o.text && String(o.text).trim()) return String(o.text).trim();
          if (o.visual?.shape) return shapeVnMap[o.visual.shape] || `Hình ${o.visual.shape}`;
        }
        return `Đáp án ${String.fromCharCode(65 + oi)}`;
      });
      // Live Quiz hỗ trợ tốt cả 3 hoặc 4 đáp án
      const normalizedOpts = normalizeQuestionOptions(opts, q.correctIndex || 0, qId);
      const correctIdx = Math.max(0, normalizedOpts.findIndex((o) => o.isCorrect));
      return {
        id: qId,
        orderIndex: idx,
        section: q.strand || `Phần I • ${subjLabel} Lớp ${targetExam.grade}`,
        sourceRef: `Đề số ${targetExam.examNumber}`,
        difficulty: q.level === 3 ? 'hard' : q.level === 2 ? 'medium' : 'easy',
        timeLimitSec: targetExam.grade <= 2 ? 25 : 20,
        revealDurationSec: 5,
        question: q.question || '',
        options: normalizedOpts,
        correctIndex: correctIdx,
        explanation: q.explanation || ''
      };
    });

    const estSec = computeEstimatedDuration(mapped);
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO quiz_sets (
        id, user_id, title, description, goal_type, room_theme,
        total_questions, estimated_duration_sec, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, 'assessment', ?, ?, ?, 'ready', ?, ?)`
    ).run(
      quizId,
      req.user.id,
      quizTitle,
      `Chuyển đổi từ Primary Exam Studio (${row.title})`,
      roomTheme,
      mapped.length,
      estSec,
      now,
      now
    );

    const insertQ = db.prepare(
      `INSERT INTO questions
        (id, quiz_set_id, order_index, section, source_ref, difficulty, time_limit_sec, reveal_duration_sec, question_text, question_image, question_type, options_json, correct_index, explanation)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '', 'mcq', ?, ?, ?)`
    );

    mapped.forEach((q) => {
      insertQ.run(
        q.id,
        quizId,
        q.orderIndex,
        q.section,
        q.sourceRef,
        q.difficulty,
        q.timeLimitSec,
        q.revealDurationSec,
        q.question,
        JSON.stringify(q.options),
        q.correctIndex,
        q.explanation
      );
    });

    return res.status(201).json({ ok: true, quizId, title: quizTitle, roomTheme });
  } catch (err) {
    console.error('Convert primary exam to live quiz error:', err);
    return res.status(500).json({ error: err.message || 'Không thể chuyển sang phòng thi Live QR.' });
  }
});

/**
 * DELETE /api/primary-exams/:id
 */
router.delete('/:id', requireAuth, (req, res) => {
  const info = db
    .prepare('DELETE FROM primary_exam_sets WHERE id = ? AND user_id = ?')
    .run(req.params.id, req.user.id);
  if (!info.changes) return res.status(404).json({ error: 'Không tìm thấy bộ đề Tiểu học.' });
  return res.json({ ok: true });
});

module.exports = router;
