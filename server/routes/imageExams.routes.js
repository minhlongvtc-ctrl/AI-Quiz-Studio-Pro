const express = require('express');
const fs = require('fs');
const path = require('path');
const { withTransaction, newId, computeEstimatedDuration } = require('../db/database');
const { requireAuth } = require('../middleware/auth');
const {
  uploadManyMedia,
  isImageExtension,
  hasValidFileSignature,
  formatUploadError
} = require('../middleware/upload');
const { decodeUtf8Filename } = require('../services/chunkUploadService');
const { parseDocumentFile } = require('../services/documentParser');
const {
  parseExamImagesToAst,
  reconcileAnswersWithExamAst,
  redetectSingleFigure
} = require('../services/imageVisionService');
const { exportImageExamAstToDocx } = require('../services/imageExamDocxExporter');
const { normalizeQuestionOptions } = require('../services/antiCheatShuffle');
const {
  persistImageExamFigureToMedia,
  persistTableToMedia
} = require('../services/quizMediaPersister');
const { runWithTelemetryContext } = require('../services/tokenTelemetryService');
const billing = require('../services/billingService');
const {
  saveTempDocxFile,
  listUserTempDocxFiles,
  getUserTempDocxFile,
  deleteUserTempDocxFile
} = require('../services/tempDocxLibraryService');

const router = express.Router();

function computeAnswerStats(ast) {
  const qs = (ast?.blocks || []).filter((b) => b.type === 'question');
  let uploadedKeyCount = 0;
  let inlineCount = 0;
  let aiInferredCount = 0;
  let userVerifiedCount = 0;
  qs.forEach((q) => {
    if (q.answerSource === 'uploaded_key') uploadedKeyCount += 1;
    else if (q.answerSource === 'inline') inlineCount += 1;
    else if (q.answerSource === 'user_verified') userVerifiedCount += 1;
    else aiInferredCount += 1;
  });
  return {
    totalQuestions: qs.length,
    uploadedKeyCount,
    inlineCount,
    aiInferredCount,
    userVerifiedCount
  };
}

/**
 * Trích xuất văn bản / danh sách ảnh từ các file đáp án người dùng tải lên
 * (hỗ trợ .docx, .pdf, .xlsx, .xls, .csv, .txt, .md, .jpg, .jpeg, .png, .webp)
 */
async function extractAnswerSources(answerFiles = []) {
  const textParts = [];
  const imageFiles = [];

  for (const f of answerFiles) {
    const origName = decodeUtf8Filename(f.originalname || 'answer');
    const ext = path.extname(origName).toLowerCase();
    if (!hasValidFileSignature(f.path, ext)) {
      throw new Error(`File đáp án "${origName}" không khớp định dạng thực tế.`);
    }
    if (isImageExtension(ext)) {
      imageFiles.push({ ...f, originalname: origName });
    } else {
      const parsed = await parseDocumentFile(f.path, origName);
      textParts.push(`--- FILE ĐÁP ÁN: ${origName} ---\n${parsed.extractedMarkdown}`);
    }
  }

  return {
    answerMarkdown: textParts.join('\n\n'),
    answerImageFiles: imageFiles
  };
}

/**
 * POST /api/image-exams/parse
 * Nhận 1..100 trang ảnh đề thi (+ tùy chọn file đáp án: Word/PDF/Excel/TXT/Ảnh hoặc text dán)
 * -> AI Vision dựng lại DocumentLayoutAST giữ nguyên bố cục + SVG vector + đối chiếu đáp án
 */
router.post('/parse', requireAuth, (req, res) => {
  req.setTimeout(360000);
  res.setTimeout(360000);

  uploadManyMedia.fields([
    { name: 'examImages', maxCount: 100 },
    { name: 'answerFiles', maxCount: 10 }
  ])(req, res, async (uploadErr) => {
    if (uploadErr) {
      const { status, message } = formatUploadError(uploadErr, 'Lỗi tải lên ảnh đề thi.');
      return res.status(status).json({ error: message });
    }

    const examImages = req.files?.examImages || [];
    const answerFiles = req.files?.answerFiles || [];
    const cleanup = () => {
      for (const f of [...examImages, ...answerFiles]) {
        if (f?.path) fs.unlink(f.path, () => {});
      }
    };

    try {
      if (examImages.length === 0) {
        return res.status(400).json({ error: 'Vui lòng chọn ít nhất 1 ảnh chụp đề thi (.jpg, .jpeg, .png, .webp).' });
      }

      for (const f of examImages) {
        const origName = decodeUtf8Filename(f.originalname || 'exam.jpg');
        const ext = path.extname(origName).toLowerCase();
        if (!isImageExtension(ext) || !hasValidFileSignature(f.path, ext)) {
          return res.status(400).json({
            error: `Tệp "${origName}" không phải là định dạng ảnh hợp lệ (.jpg, .jpeg, .png, .webp).`
          });
        }
      }

      const customTitle = String(req.body?.title || '').trim();
      const answerKeyText = String(req.body?.answerKeyText || '').trim();

      // Tạm giữ nguyên tử qua wallet_holds:
      // - 1–5 trang: miễn phí nếu còn lượt trong 3 lượt dùng thử đầu tiên (free_trial -> 0đ), hết lượt tính 5.000đ
      // - Từ trang 6 trở đi: 5.000đ + (số trang - 5) × 1.000đ
      const pageCount = examImages.length;
      const fullCost = billing.calculateImagePagesCost(pageCount, { useFreeTrial: false });
      let hold;
      try {
        hold = await billing.beginBillableOperation(req.user.id, {
          allowFreeTrial: pageCount <= billing.IMAGE_BASE_PAGES_INCLUDED,
          costVnd: fullCost,
          referenceType: 'image_exam_parse',
          referenceId: '',
          note: `Số hóa đề thi từ ${pageCount} trang ảnh`
        });
      } catch (billErr) {
        if (billErr.code === 'INSUFFICIENT_BALANCE') {
          return res.status(402).json({
            error: `Cần ${fullCost.toLocaleString('vi-VN')}đ để số hóa ${pageCount} trang ảnh đề thi (số dư hiện tại: ${billErr.currentBalance.toLocaleString('vi-VN')}đ).`,
            code: 'INSUFFICIENT_BALANCE',
            requiredAmount: fullCost,
            currentBalance: billErr.currentBalance,
            shortfall: billErr.shortfall,
            pageCount
          });
        }
        throw billErr;
      }

      const usedFreeTrial = hold.usedFreeTrial;
      const chargedAmount = hold.chargedAmount;

      let finalAst;
      let totalTokens = 0;
      let matchedCount = 0;
      let missingQuestionIds = [];

      try {
        const parsedRes = await runWithTelemetryContext(
          { userId: req.user.id, featureAgent: 'image_exam_digitize', metadata: { pageCount } },
          () => parseExamImagesToAst(examImages, { customTitle })
        );

        finalAst = parsedRes.ast;
        totalTokens = parsedRes.tokensUsed || 0;

        if (!finalAst || !Array.isArray(finalAst.blocks) || finalAst.blocks.length === 0) {
          const emptyErr = new Error('AI không nhận diện được nội dung đề thi hợp lệ từ ảnh tải lên.');
          emptyErr.statusCode = 503;
          emptyErr.code = 'EMPTY_EXAM_AST';
          throw emptyErr;
        }

        if (answerFiles.length > 0 || answerKeyText) {
          const { answerMarkdown, answerImageFiles } = await extractAnswerSources(answerFiles);
          const recRes = await runWithTelemetryContext(
            { userId: req.user.id, featureAgent: 'image_exam_reconcile_answers', metadata: { answerFileCount: answerFiles.length } },
            () =>
              reconcileAnswersWithExamAst({
                ast: finalAst,
                answerMarkdown,
                answerImageFiles,
                answerKeyText
              })
          );
          finalAst = recRes.ast;
          totalTokens += recRes.tokensUsed || 0;
          matchedCount = recRes.matchedCount;
          missingQuestionIds = recRes.missingQuestionIds;
        }

        await billing.settleBillableOperation(hold.holdId);
      } catch (aiErr) {
        // Lỗi AI / AST rỗng -> tự động nhả hold (free_trial chỉ hoàn lượt 0đ; wallet hoàn 100% tiền)
        try {
          await billing.releaseBillableOperation(hold.holdId, {
            reason: `Hoàn tự động 100% do lỗi số hóa ${pageCount} trang ảnh đề thi`
          });
        } catch (relErr) {
          console.error('Image exam release hold error:', relErr?.message || relErr);
        }
        aiErr.walletNote = billing.buildFailureWalletNote(hold);
        throw aiErr;
      }

      const [freeTrials, walletBalance] = await Promise.all([
        billing.getUserFreeTrialInfo(req.user.id),
        billing.getUserWalletBalance(req.user.id)
      ]);

      return res.json({
        ok: true,
        ast: finalAst,
        answerStats: computeAnswerStats(finalAst),
        matchedCount,
        missingQuestionIds,
        tokensUsed: totalTokens,
        chargedAmount,
        usedFreeTrial,
        freeTrials,
        walletBalance
      });
    } catch (err) {
      console.error('Parse image exam error:', err);
      return res.status(err.statusCode || 503).json({
        error: err.message || 'Không thể số hóa ảnh đề thi lúc này. Vui lòng thử lại.',
        walletNote: err.walletNote || 'Tác vụ chưa hoàn tất — số dư ví & lượt dùng thử của bạn được bảo toàn.',
        code: err.code || 'AI_BUSY'
      });
    } finally {
      cleanup();
    }
  });
});

/**
 * POST /api/image-exams/apply-answers
 * Upload bổ sung file đáp án (Word/PDF/Excel/TXT/Ảnh) hoặc dán bảng đáp án ngay tại màn hình Review
 * -> AI tự động nhận diện và điều chỉnh trên bản Web App cho người dùng xác nhận lần cuối
 */
router.post('/apply-answers', requireAuth, (req, res) => {
  req.setTimeout(180000);
  res.setTimeout(180000);

  uploadManyMedia.fields([{ name: 'answerFiles', maxCount: 10 }])(req, res, async (uploadErr) => {
    if (uploadErr) {
      const { status, message } = formatUploadError(uploadErr, 'Lỗi tải lên file đáp án.');
      return res.status(status).json({ error: message });
    }

    const answerFiles = req.files?.answerFiles || [];
    const cleanup = () => {
      for (const f of answerFiles) {
        if (f?.path) fs.unlink(f.path, () => {});
      }
    };

    try {
      const rawAst = req.body?.astJson;
      if (!rawAst) {
        return res.status(400).json({ error: 'Thiếu dữ liệu đề thi hiện tại (astJson).' });
      }
      const ast = typeof rawAst === 'string' ? JSON.parse(rawAst) : rawAst;
      const answerKeyText = String(req.body?.answerKeyText || '').trim();

      if (answerFiles.length === 0 && !answerKeyText) {
        return res.status(400).json({
          error: 'Vui lòng tải lên ít nhất 1 file đáp án (.docx, .pdf, .xlsx, .txt, .jpg, .png...) hoặc dán bảng đáp án.'
        });
      }

      const { answerMarkdown, answerImageFiles } = await extractAnswerSources(answerFiles);
      const recRes = await runWithTelemetryContext(
        { userId: req.user.id, featureAgent: 'image_exam_reconcile_answers', metadata: { answerFileCount: answerFiles.length } },
        () =>
          reconcileAnswersWithExamAst({
            ast,
            answerMarkdown,
            answerImageFiles,
            answerKeyText
          })
      );

      return res.json({
        ok: true,
        ast: recRes.ast,
        answerStats: computeAnswerStats(recRes.ast),
        matchedCount: recRes.matchedCount,
        missingQuestionIds: recRes.missingQuestionIds,
        tokensUsed: recRes.tokensUsed || 0
      });
    } catch (err) {
      console.error('Apply image exam answers error:', err);
      return res.status(err.statusCode || 503).json({
        error: err.message || 'Không thể đối chiếu file đáp án lúc này. Vui lòng thử lại.',
        code: err.code || 'AI_BUSY'
      });
    } finally {
      cleanup();
    }
  });
});

/**
 * POST /api/image-exams/redetect-figure
 * Cho phép giáo viên yêu cầu AI đọc cận cảnh & vẽ lại 1 hình/đồ thị/BBT từ ảnh gốc kèm ghi chú (Miễn phí 0đ)
 */
router.post('/redetect-figure', requireAuth, async (req, res) => {
  try {
    const { originalCropDataUri, figureKindHint = '', questionStem = '', userHint = '' } = req.body || {};
    if (!originalCropDataUri || !String(originalCropDataUri).startsWith('data:image/')) {
      return res.status(400).json({ error: 'Thiếu ảnh cắt gốc để AI phân tích lại hình vẽ.' });
    }
    const result = await runWithTelemetryContext(
      { userId: req.user.id, featureAgent: 'diagram_redetect_single', metadata: { figureKindHint } },
      () =>
        redetectSingleFigure({
          originalCropDataUri,
          figureKindHint,
          questionStem,
          userHint
        })
    );
    return res.json({
      ok: true,
      figure: result.figure,
      tokensUsed: result.tokensUsed
    });
  } catch (err) {
    console.error('Redetect figure error:', err);
    return res.status(err.statusCode || 500).json({
      error: err.message || 'Không thể đọc lại hình vẽ này lúc này.'
    });
  }
});

/**
 * POST /api/image-exams/export-docx
 * Xuất file .docx giữ nguyên bố cục, công thức OMML và hình vẽ SVG→PNG từ AST đã xác nhận
 */
router.post('/export-docx', requireAuth, async (req, res) => {
  try {
    const ast = req.body?.ast;
    const includeAnswers = req.body?.includeAnswers !== false;
    if (!ast || !Array.isArray(ast.blocks)) {
      return res.status(400).json({ error: 'Thiếu dữ liệu đề thi hợp lệ để xuất file Word.' });
    }

    const docxBuffer = await exportImageExamAstToDocx(ast, { includeAnswers });
    const safeTitle = String(ast.title || 'De_Thi_So_Hoa')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 60) || 'De_Thi_So_Hoa';

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${safeTitle}${includeAnswers ? '_KemDapAn' : ''}.docx"`
    );
    res.setHeader('Content-Length', docxBuffer.length);
    return res.send(docxBuffer);
  } catch (err) {
    console.error('Export image exam docx error:', err);
    return res.status(500).json({ error: err.message || 'Không thể xuất file .docx từ đề thi.' });
  }
});

/**
 * POST /api/image-exams/save-quiz
 * Lưu đề thi số hóa từ ảnh (sau khi người dùng xác nhận lần cuối) vào thư viện quiz_sets + questions
 */
router.post('/save-quiz', requireAuth, async (req, res) => {
  try {
    const ast = req.body?.ast;
    const roomTheme = req.body?.roomTheme === 'cute-alism' ? 'cute-alism' : 'default';
    if (!ast || !Array.isArray(ast.blocks)) {
      return res.status(400).json({ error: 'Thiếu dữ liệu đề thi cần lưu.' });
    }

    const allBlocks = Array.isArray(ast.blocks) ? ast.blocks : [];
    const questionEntries = [];
    for (let bi = 0; bi < allBlocks.length; bi += 1) {
      if (allBlocks[bi]?.type === 'question') {
        const nextBlk = allBlocks[bi + 1];
        const prevBlk = bi > 0 ? allBlocks[bi - 1] : null;
        questionEntries.push({
          qb: allBlocks[bi],
          adjacentFigure:
            nextBlk?.type === 'figure'
              ? nextBlk
              : prevBlk?.type === 'figure' && (bi < 2 || allBlocks[bi - 2]?.type !== 'question')
                ? prevBlk
                : null,
          adjacentTable: nextBlk?.type === 'table' ? nextBlk : null
        });
      }
    }
    if (questionEntries.length === 0) {
      return res.status(400).json({ error: 'Đề thi chưa có câu hỏi nào để lưu vào thư viện.' });
    }

    const quizId = newId('quiz');
    const now = new Date().toISOString();
    const title = String(req.body?.title || ast.title || 'Đề thi số hóa từ ảnh').trim();

    const mappedQuestions = [];
    for (let idx = 0; idx < questionEntries.length; idx += 1) {
      const { qb, adjacentFigure, adjacentTable } = questionEntries[idx];
      const rawOpts = [];
      if (Array.isArray(qb.options) && qb.options.length >= 2) {
        for (let oi = 0; oi < qb.options.length; oi += 1) {
          const o = qb.options[oi];
          const optText = String(o?.contentMarkdown || o?.text || '').trim();
          const optFig =
            o?.figure ||
            (Array.isArray(o?.inlineFigures) && o.inlineFigures.length > 0 ? o.inlineFigures : null) ||
            o?.image ||
            null;
          const optImage = optFig
            ? await persistImageExamFigureToMedia(req.user.id, optFig, { maxWidthPx: 220 })
            : '';
          rawOpts.push({
            text: optText || (optImage ? '' : `Đáp án ${String.fromCharCode(65 + oi)}`),
            image: optImage
          });
        }
      } else {
        rawOpts.push({ text: 'Đáp án đúng', image: '' }, { text: 'Phương án khác', image: '' });
      }

      let correctIndex = 0;
      if (qb.questionType === 'multiple_choice' && Array.isArray(qb.options) && qb.options.length > 0) {
        const ansStr = String(qb.correctAnswer || '').trim().toUpperCase();
        const foundIdx = qb.options.findIndex(
          (o) => String(o.label || '').trim().toUpperCase() === ansStr
        );
        if (foundIdx >= 0) {
          correctIndex = foundIdx;
        } else if (/^[A-F]$/.test(ansStr)) {
          correctIndex = Math.min(rawOpts.length - 1, ansStr.charCodeAt(0) - 65);
        }
      }

      const inlineFigs =
        Array.isArray(qb.inlineFigures) && qb.inlineFigures.length > 0
          ? qb.inlineFigures
          : Array.isArray(qb.figures) && qb.figures.length > 0
            ? qb.figures
            : adjacentFigure
              ? [adjacentFigure]
              : [];
      let questionImage =
        inlineFigs.length > 0
          ? await persistImageExamFigureToMedia(req.user.id, inlineFigs, { maxWidthPx: 460 })
          : '';
      if (!questionImage && (qb.table || adjacentTable)) {
        questionImage = await persistTableToMedia(req.user.id, qb.table || adjacentTable);
      }

      const fullStem = [qb.stemMarkdown, qb.stemAfterVisual]
        .map((s) => String(s || '').trim())
        .filter(Boolean)
        .join('\n');

      mappedQuestions.push({
        section: qb.questionType === 'essay' ? 'Tự luận' : qb.questionType === 'true_false' ? 'Đúng / Sai' : 'Trắc nghiệm',
        sourceRef: qb.questionNumber || `Câu ${idx + 1}`,
        difficulty: 'medium',
        timeLimitSec: qb.questionType === 'essay' ? 60 : 25,
        revealDurationSec: 5,
        question: fullStem || `(Câu ${idx + 1})`,
        questionImage,
        questionType: qb.questionType === 'essay' ? 'essay' : 'mcq',
        options: rawOpts,
        correctIndex,
        explanation:
          qb.explanationMarkdown ||
          (qb.correctAnswer ? `Đáp án: ${Array.isArray(qb.correctAnswer) ? qb.correctAnswer.join(', ') : qb.correctAnswer}` : '')
      });
    }

    const estSec = computeEstimatedDuration(mappedQuestions);

    await withTransaction(async (tx) => {
      await tx.query(
        `INSERT INTO quiz_sets (id, user_id, source_proposal_id, title, description, goal_type, room_theme, total_questions, estimated_duration_sec, status, is_template, created_at, updated_at)
         VALUES ($1, $2, NULL, $3, $4, 'assessment', $5, $6, $7, 'ready', 0, $8, $9)`,
        [
          quizId,
          req.user.id,
          title,
          `Đề thi số hóa giữ nguyên bố cục từ ${ast.pageCount || 1} trang ảnh chụp`,
          roomTheme,
          mappedQuestions.length,
          estSec,
          now,
          now
        ]
      );

      for (let idx = 0; idx < mappedQuestions.length; idx += 1) {
        const q = mappedQuestions[idx];
        const qId = newId('q');
        const normalizedOpts = normalizeQuestionOptions(q.options, q.correctIndex, qId);
        await tx.query(
          `INSERT INTO questions (id, quiz_set_id, order_index, section, source_ref, difficulty, time_limit_sec, reveal_duration_sec, question_text, question_image, question_type, options_json, correct_index, explanation)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
          [
            qId,
            quizId,
            idx,
            q.section,
            q.sourceRef,
            q.difficulty,
            q.timeLimitSec,
            q.revealDurationSec,
            q.question,
            q.questionImage || '',
            q.questionType || 'mcq',
            JSON.stringify(normalizedOpts),
            q.correctIndex,
            q.explanation
          ]
        );
      }
    });

    return res.status(201).json({
      ok: true,
      quiz: {
        id: quizId,
        title,
        totalQuestions: mappedQuestions.length
      }
    });
  } catch (err) {
    console.error('Save image exam quiz error:', err);
    return res.status(500).json({ error: err.message || 'Không thể lưu đề thi vào thư viện.' });
  }
});

/**
 * POST /api/image-exams/save-docx
 * Lưu file .docx đã xác nhận vào "Thư viện của tôi" (PostgreSQL BYTEA, tồn tại tối đa 24 giờ, tự động xóa khi hết hạn)
 */
router.post('/save-docx', requireAuth, async (req, res) => {
  try {
    const ast = req.body?.ast;
    const includeAnswers = req.body?.includeAnswers !== false;
    if (!ast || !Array.isArray(ast.blocks)) {
      return res.status(400).json({ error: 'Thiếu dữ liệu đề thi hợp lệ để lưu file .docx.' });
    }

    const title = String(req.body?.title || ast.title || 'Đề thi số hóa từ ảnh').trim();
    const questionCount = ast.blocks.filter((b) => b.type === 'question').length;
    const docxBuffer = await exportImageExamAstToDocx({ ...ast, title }, { includeAnswers });

    const saved = await saveTempDocxFile({
      userId: req.user.id,
      title,
      docxBuffer,
      pageCount: Number(ast.pageCount) || 1,
      questionCount,
      includeAnswers
    });

    return res.status(201).json({
      ok: true,
      file: saved
    });
  } catch (err) {
    console.error('Save temp image exam docx error:', err);
    return res.status(500).json({ error: err.message || 'Không thể lưu file .docx vào Thư viện của tôi.' });
  }
});

/**
 * GET /api/image-exams/saved-files
 * Lấy danh sách các file .docx còn hạn 24 giờ trong "Thư viện của tôi"
 */
router.get('/saved-files', requireAuth, async (req, res) => {
  try {
    const files = await listUserTempDocxFiles(req.user.id);
    return res.json({
      ok: true,
      serverNow: new Date().toISOString(),
      files
    });
  } catch (err) {
    console.error('List saved temp docx error:', err);
    return res.status(500).json({ error: 'Không thể tải danh sách file trong Thư viện của tôi.' });
  }
});

/**
 * GET /api/image-exams/saved-files/:id/download
 * Tải trực tiếp file .docx đã lưu (còn hạn 24h) từ PostgreSQL BYTEA
 */
router.get('/saved-files/:id/download', requireAuth, async (req, res) => {
  try {
    const found = await getUserTempDocxFile(req.user.id, req.params.id);
    if (!found || !found.buffer) {
      return res.status(404).json({ error: 'File đã hết hạn lưu trữ 24 giờ hoặc không tồn tại.' });
    }
    const buf = found.buffer;
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${found.meta.fileName}"`);
    res.setHeader('Content-Length', buf.length);
    return res.send(buf);
  } catch (err) {
    console.error('Download saved temp docx error:', err);
    return res.status(500).json({ error: 'Không thể tải file .docx lúc này.' });
  }
});

/**
 * DELETE /api/image-exams/saved-files/:id
 * Xóa thủ công 1 file .docx trong Thư viện của tôi
 */
router.delete('/saved-files/:id', requireAuth, async (req, res) => {
  try {
    const deleted = await deleteUserTempDocxFile(req.user.id, req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Không tìm thấy file cần xóa.' });
    }
    return res.json({ ok: true });
  } catch (err) {
    console.error('Delete saved temp docx error:', err);
    return res.status(500).json({ error: 'Không thể xóa file này.' });
  }
});

module.exports = router;
