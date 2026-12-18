const express = require('express');
const { query, queryOne, queryAll, withTransaction, newId, computeEstimatedDuration } = require('../db/database');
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
const { persistPrimaryVisualToMedia } = require('../services/quizMediaPersister');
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
router.get('/', requireAuth, async (req, res) => {
  try {
    const rows = await queryAll(
      'SELECT * FROM primary_exam_sets WHERE user_id = $1 ORDER BY updated_at DESC',
      [req.user.id]
    );
    return sendPrivateWithEtag(req, res, { ok: true, sets: rows.map(formatSetSummary) }, 20);
  } catch (err) {
    console.error('List primary exams error:', err);
    return res.status(500).json({ error: 'Không thể tải danh sách bộ đề Tiểu học.' });
  }
});

/**
 * GET /api/primary-exams/:id — Chi tiết 1 bộ đề Tiểu học
 */
router.get('/:id', requireAuth, async (req, res) => {
  try {
    const row = await queryOne(
      'SELECT * FROM primary_exam_sets WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user.id]
    );
    if (!row) return res.status(404).json({ error: 'Không tìm thấy bộ đề Tiểu học này.' });
    return sendPrivateWithEtag(req, res, { ok: true, set: formatSetDetail(row) }, 20);
  } catch (err) {
    console.error('Get primary exam error:', err);
    return res.status(500).json({ error: 'Không thể tải chi tiết bộ đề Tiểu học.' });
  }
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

    // Tạm giữ nguyên tử qua wallet_holds (khóa cứng phân tách free_trial 0đ vs wallet >0đ)
    const fullPackCost = billing.calculateExamPackCost(rawCount, { useFreeTrial: false });
    let hold;
    try {
      hold = await billing.beginBillableOperation(req.user.id, {
        allowFreeTrial: rawCount === 1,
        costVnd: fullPackCost,
        referenceType: 'primary_exam_generate',
        referenceId: '',
        note: `Tạo bộ ${rawCount} đề ${subject === 'vietnamese' ? 'Tiếng Việt' : 'Toán'} Lớp ${rawGrade}`
      });
    } catch (billErr) {
      if (billErr.code === 'INSUFFICIENT_BALANCE') {
        return res.status(402).json({
          error: `Cần ${fullPackCost.toLocaleString('vi-VN')}đ để tạo bộ ${rawCount} đề (số dư hiện tại: ${billErr.currentBalance.toLocaleString('vi-VN')}đ).`,
          code: 'INSUFFICIENT_BALANCE',
          requiredAmount: fullPackCost,
          currentBalance: billErr.currentBalance,
          shortfall: billErr.shortfall,
          examCount: rawCount
        });
      }
      throw billErr;
    }

    const usedFreeTrial = hold.usedFreeTrial;
    let chargedAmount = hold.chargedAmount;

    let exams = [];
    let tokensUsed = 0;
    let finalGrade = rawGrade;
    let finalTerm = rawTerm;
    let notes = [];
    let setId = '';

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

      if (!Array.isArray(exams) || exams.length === 0) {
        const emptyErr = new Error('Hệ thống AI không trả về được đề thi hợp lệ.');
        emptyErr.statusCode = 503;
        emptyErr.code = 'EMPTY_EXAM_RESULT';
        throw emptyErr;
      }

      const profile = getCurriculumProfile(subject, finalGrade, finalTerm);
      const subjName = subject === 'vietnamese' ? 'Tiếng Việt' : 'Toán';
      const title =
        String(req.body?.title || '').trim() ||
        `Bộ ${exams.length} đề ${subjName} Lớp ${finalGrade} – ${profile.termShort}`;

      setId = newId('pex');
      const now = new Date().toISOString();
      const finalSchoolName = String(exams[0]?.meta?.schoolName || schoolName || '').trim();
      const finalAcademicYear = String(exams[0]?.meta?.academicYear || academicYear || '2026 – 2027').trim();
      const finalDuration = Number(exams[0]?.meta?.durationMinutes || profile.durationMinutes) || 40;

      await query(
        `INSERT INTO primary_exam_sets (
          id, user_id, subject, grade, term, exam_term_code, schema_version,
          title, exam_term, academic_year, duration_minutes, school_name,
          exam_count, exams_json, prompt_used, tokens_used, created_at, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)`,
        [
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
        ]
      );

      // Chốt hold sau khi đã lưu đề thành công (tự động hoàn chênh lệch nếu trả ít đề hơn số đặt)
      const actualCost = usedFreeTrial
        ? 0
        : billing.calculateExamPackCost(exams.length, { useFreeTrial: false });
      const settled = await billing.settleBillableOperation(hold.holdId, {
        actualCostVnd: actualCost,
        referenceId: setId,
        note:
          !usedFreeTrial && exams.length < rawCount
            ? `Hoàn chênh lệch tự động (tạo thành công ${exams.length}/${rawCount} đề)`
            : ''
      });
      chargedAmount = settled.settledAmount;
      if (settled.refundedAmount > 0) {
        notes.push(
          `Đã tự động hoàn lại ${settled.refundedAmount.toLocaleString('vi-VN')}đ vào ví cho các đề chưa tạo được.`
        );
      }
    } catch (genErr) {
      // Lỗi AI / đề rỗng / lỗi lưu DB -> tự động nhả hold (free_trial chỉ hoàn lượt 0đ; wallet hoàn 100% tiền)
      try {
        await billing.releaseBillableOperation(hold.holdId, {
          reason: `Hoàn tự động 100% do lỗi tạo bộ ${rawCount} đề ${subject === 'vietnamese' ? 'Tiếng Việt' : 'Toán'} Lớp ${rawGrade}`
        });
      } catch (relErr) {
        console.error('Primary release hold error:', relErr?.message || relErr);
      }
      genErr.walletNote = billing.buildFailureWalletNote(hold);
      throw genErr;
    }

    const [saved, freeTrials, walletBalance] = await Promise.all([
      queryOne('SELECT * FROM primary_exam_sets WHERE id = $1', [setId]),
      billing.getUserFreeTrialInfo(req.user.id),
      billing.getUserWalletBalance(req.user.id)
    ]);
    return res.status(201).json({
      ok: true,
      set: formatSetDetail(saved),
      tokensUsed,
      chargedAmount,
      usedFreeTrial,
      freeTrials,
      walletBalance,
      notes
    });
  } catch (err) {
    console.error('Primary exam generate error:', err);
    return res.status(err.statusCode || 500).json({
      error: err.message || 'Hệ thống AI tạm thời chưa phản hồi. Vui lòng bấm Thử lại.',
      walletNote: err.walletNote || 'Tác vụ chưa hoàn tất — số dư ví & lượt dùng thử của bạn được bảo toàn.',
      retryable: err.retryable !== false,
      code: err.code || 'PRIMARY_GENERATE_ERROR'
    });
  }
});

/**
 * PUT /api/primary-exams/:id — Lưu chỉnh sửa trực tiếp từ Live A4 Preview
 */
router.put('/:id', requireAuth, async (req, res) => {
  try {
    const row = await queryOne(
      'SELECT * FROM primary_exam_sets WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user.id]
    );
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
    await query(
      `UPDATE primary_exam_sets
       SET title = $1, exam_count = $2, exams_json = $3, updated_at = $4
       WHERE id = $5 AND user_id = $6`,
      [nextTitle, nextExams.length, JSON.stringify(nextExams), now, row.id, req.user.id]
    );

    const updated = await queryOne('SELECT * FROM primary_exam_sets WHERE id = $1', [row.id]);
    return res.json({ ok: true, set: formatSetDetail(updated) });
  } catch (err) {
    console.error('Update primary exam error:', err);
    return res.status(500).json({ error: 'Không thể lưu chỉnh sửa bộ đề Tiểu học.' });
  }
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
    const row = await queryOne(
      'SELECT * FROM primary_exam_sets WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user.id]
    );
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

    let hold;
    try {
      hold = await billing.beginBillableOperation(req.user.id, {
        allowFreeTrial: false,
        costVnd: rerollCost,
        referenceType: 'primary_reroll',
        referenceId: row.id,
        note:
          row.subject === 'math'
            ? `Đổi bài Toán Lớp ${row.grade} (lượt #${currentMathRerolls + 1})`
            : `AI viết lại Tiếng Việt Lớp ${row.grade} (${scope})`
      });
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

    const chargedAmount = hold.chargedAmount;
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
        if (!result?.exam) {
          throw new Error('AI không trả về nội dung đổi đề hợp lệ.');
        }
        exams[examIndex] = result.exam;
        tokensAdded = result.tokensUsed || 0;
      }

      const now = new Date().toISOString();
      await query(
        `UPDATE primary_exam_sets
         SET exams_json = $1, tokens_used = COALESCE(tokens_used, 0) + $2, updated_at = $3
         WHERE id = $4 AND user_id = $5`,
        [JSON.stringify(exams), tokensAdded, now, row.id, req.user.id]
      );

      await billing.settleBillableOperation(hold.holdId, { referenceId: row.id });
    } catch (rerollErr) {
      try {
        await billing.releaseBillableOperation(hold.holdId, {
          reason: `Hoàn tiền tự động 100% do lỗi đổi nội dung ${row.subject}`
        });
      } catch {
        // ignore
      }
      rerollErr.walletNote = billing.buildFailureWalletNote(hold);
      throw rerollErr;
    }

    const [updated, walletBalance] = await Promise.all([
      queryOne('SELECT * FROM primary_exam_sets WHERE id = $1', [row.id]),
      billing.getUserWalletBalance(req.user.id)
    ]);
    return res.json({
      ok: true,
      set: formatSetDetail(updated),
      tokensAdded,
      chargedAmount,
      walletBalance
    });
  } catch (err) {
    console.error('Primary reroll error:', err);
    return res.status(err.statusCode || 500).json({
      error: err.message || 'Hệ thống AI tạm thời chưa phản hồi. Vui lòng thử lại.',
      walletNote: err.walletNote || 'Tác vụ chưa hoàn tất — số dư ví của bạn được bảo toàn.',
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
    const row = await queryOne(
      'SELECT * FROM primary_exam_sets WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user.id]
    );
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
router.post('/:id/to-live-quiz', requireAuth, async (req, res) => {
  try {
    const row = await queryOne(
      'SELECT * FROM primary_exam_sets WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user.id]
    );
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
    const roomTheme = req.body?.roomTheme === 'default' ? 'default' : 'cute-alism';
    const subjLabel = row.subject === 'vietnamese' ? 'Tiếng Việt' : 'Toán';
    const quizTitle = `${subjLabel} Lớp ${targetExam.grade} – Đề số ${targetExam.examNumber} (Trắc nghiệm)`;

    const shapeVnMap = {
      circle: 'Hình tròn',
      triangle: 'Hình tam giác',
      square: 'Hình vuông',
      rectangle: 'Hình chữ nhật',
      cube: 'Khối lập phương',
      box: 'Khối hộp chữ nhật'
    };

    const mapped = [];
    for (let idx = 0; idx < mcqs.length; idx += 1) {
      const q = mcqs[idx];
      const qId = newId('q');
      const questionImage = q.visual
        ? await persistPrimaryVisualToMedia(req.user.id, q.visual, { targetWidth: 440 })
        : q.questionImage
          ? await persistPrimaryVisualToMedia(req.user.id, q.questionImage, { targetWidth: 440 })
          : '';

      const rawOptionsArr = Array.isArray(q.options) ? q.options : [];
      const optVisualsArr = Array.isArray(q.optionVisuals) ? q.optionVisuals : [];
      const optCount = Math.max(rawOptionsArr.length, optVisualsArr.length);

      const opts = [];
      for (let oi = 0; oi < optCount; oi += 1) {
        const o = rawOptionsArr[oi];
        const parallelVisual = optVisualsArr[oi] || null;
        const rawOptVisual =
          (o && typeof o === 'object' ? o.visual || o.image : null) || parallelVisual;

        const optImage = rawOptVisual
          ? await persistPrimaryVisualToMedia(req.user.id, rawOptVisual, { targetWidth: 180 })
          : '';

        let optText = '';
        if (typeof o === 'string') {
          optText = o.trim();
        } else if (o && typeof o === 'object') {
          optText = String(o.text ?? o.label ?? '').trim();
        }

        if (!optText && !optImage && rawOptVisual?.shape) {
          optText = shapeVnMap[rawOptVisual.shape] || `Hình ${rawOptVisual.shape}`;
        }
        if (!optText && !optImage) {
          optText = `Đáp án ${String.fromCharCode(65 + oi)}`;
        }

        opts.push({ text: optText, image: optImage });
      }

      // Live Quiz hỗ trợ tốt cả 3 hoặc 4 đáp án (kèm ảnh đáp án nếu có)
      const normalizedOpts = normalizeQuestionOptions(opts, q.correctIndex || 0, qId);
      const correctIdx = Math.max(0, normalizedOpts.findIndex((o) => o.isCorrect));
      mapped.push({
        id: qId,
        orderIndex: idx,
        section: q.strand || `Phần I • ${subjLabel} Lớp ${targetExam.grade}`,
        sourceRef: `Đề số ${targetExam.examNumber}`,
        difficulty: q.level === 3 ? 'hard' : q.level === 2 ? 'medium' : 'easy',
        timeLimitSec: targetExam.grade <= 2 ? 25 : 20,
        revealDurationSec: 5,
        question: q.question || '',
        questionImage,
        options: normalizedOpts,
        correctIndex: correctIdx,
        explanation: q.explanation || ''
      });
    }

    const estSec = computeEstimatedDuration(mapped);
    const now = new Date().toISOString();

    await withTransaction(async (tx) => {
      await tx.query(
        `INSERT INTO quiz_sets (
          id, user_id, title, description, goal_type, room_theme,
          total_questions, estimated_duration_sec, status, created_at, updated_at
        ) VALUES ($1, $2, $3, $4, 'assessment', $5, $6, $7, 'ready', $8, $9)`,
        [
          quizId,
          req.user.id,
          quizTitle,
          `Chuyển đổi từ Primary Exam Studio (${row.title})`,
          roomTheme,
          mapped.length,
          estSec,
          now,
          now
        ]
      );

      for (const q of mapped) {
        await tx.query(
          `INSERT INTO questions
            (id, quiz_set_id, order_index, section, source_ref, difficulty, time_limit_sec, reveal_duration_sec, question_text, question_image, question_type, options_json, correct_index, explanation)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'mcq', $11, $12, $13)`,
          [
            q.id,
            quizId,
            q.orderIndex,
            q.section,
            q.sourceRef,
            q.difficulty,
            q.timeLimitSec,
            q.revealDurationSec,
            q.question,
            q.questionImage || '',
            JSON.stringify(q.options),
            q.correctIndex,
            q.explanation
          ]
        );
      }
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
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const info = await query(
      'DELETE FROM primary_exam_sets WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user.id]
    );
    if (!info.rowCount) return res.status(404).json({ error: 'Không tìm thấy bộ đề Tiểu học.' });
    return res.json({ ok: true });
  } catch (err) {
    console.error('Delete primary exam error:', err);
    return res.status(500).json({ error: 'Không thể xóa bộ đề Tiểu học.' });
  }
});

module.exports = router;
