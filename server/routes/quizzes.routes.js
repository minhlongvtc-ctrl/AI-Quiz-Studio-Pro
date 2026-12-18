const express = require('express');
const fs = require('fs');
const { z } = require('zod');
const { query, queryOne, queryAll, withTransaction, newId, computeEstimatedDuration } = require('../db/database');
const { requireAuth } = require('../middleware/auth');
const { upload, hasValidFileSignature, formatUploadError } = require('../middleware/upload');
const { consumeCompletedUpload } = require('../services/chunkUploadService');
const { sendPrivateWithEtag } = require('../middleware/privateCache');
const { parseDocumentFile } = require('../services/documentParser');
const aiService = require('../services/aiService');
const { runWithTelemetryContext } = require('../services/tokenTelemetryService');
const { normalizeQuestionOptions } = require('../services/antiCheatShuffle');
const { generateExamZipBundle } = require('../services/examExportService');
const { shuffleUploadedExamToZip } = require('../services/docxTemplateShuffle');
const { normalizeOrPersistMediaRef } = require('../services/quizMediaPersister');
const {
  normalizeRoomThemeValue,
  normalizeGoalTypeValue,
  backfillQuizMediaIfNeeded
} = require('../services/quizMediaBackfill');
const roomMgr = require('../services/roomManager');

const router = express.Router();

function formatQuestionRow(r) {
  const rawOptions = JSON.parse(r.options_json || '[]');
  const options = normalizeQuestionOptions(rawOptions, r.correct_index, r.id);
  const correctIdx = Math.max(0, options.findIndex((o) => o.isCorrect));
  return roomMgr.signQuestionMedia({
    id: r.id,
    orderIndex: r.order_index,
    section: r.section,
    sourceRef: r.source_ref,
    difficulty: r.difficulty,
    timeLimitSec: r.time_limit_sec,
    revealDurationSec: r.reveal_duration_sec,
    question: r.question_text,
    questionImage: r.question_image || '',
    questionType: r.question_type || 'mcq',
    options,
    correctIndex: correctIdx,
    explanation: r.explanation
  });
}

function formatQuizRow(r) {
  return {
    id: r.id,
    sourceProposalId: r.source_proposal_id,
    title: r.title,
    description: r.description,
    goalType: normalizeGoalTypeValue(r.goal_type),
    roomTheme: normalizeRoomThemeValue(r.room_theme),
    totalQuestions: r.total_questions,
    estimatedDurationSec: r.estimated_duration_sec,
    status: r.status,
    isTemplate: Boolean(r.is_template),
    createdAt: r.created_at,
    updatedAt: r.updated_at
  };
}

async function prepareQuestionsMediaForDb(userId, rawQuestions = []) {
  const prepared = [];
  for (let idx = 0; idx < rawQuestions.length; idx += 1) {
    const q = rawQuestions[idx];
    const cleanQImg = await normalizeOrPersistMediaRef(userId, q.questionImage, { maxWidthPx: 460 });
    const rawOpts = Array.isArray(q.options) ? q.options : [];
    const cleanedOpts = [];
    for (let oi = 0; oi < rawOpts.length; oi += 1) {
      const opt = rawOpts[oi];
      if (typeof opt === 'string') {
        cleanedOpts.push(opt);
      } else if (opt && typeof opt === 'object') {
        const cleanOptImg = await normalizeOrPersistMediaRef(userId, opt.image, { maxWidthPx: 220 });
        cleanedOpts.push({
          ...opt,
          image: cleanOptImg
        });
      } else {
        cleanedOpts.push('');
      }
    }
    const qText = String(q.question || '').trim() || (cleanQImg ? 'Quan sát hình minh họa và chọn đáp án đúng:' : `(Câu ${idx + 1})`);
    prepared.push({
      ...q,
      question: qText,
      questionImage: cleanQImg,
      options: cleanedOpts
    });
  }
  return prepared;
}

router.get('/', requireAuth, async (req, res) => {
  try {
    const rows = await queryAll(
      'SELECT * FROM quiz_sets WHERE user_id = $1 ORDER BY updated_at DESC',
      [req.user.id]
    );
    return sendPrivateWithEtag(req, res, { ok: true, quizzes: rows.map(formatQuizRow) }, 30);
  } catch (err) {
    console.error('List quizzes error:', err);
    return res.status(500).json({ error: 'Không thể tải danh sách bộ đề.' });
  }
});

// Xáo đề trực tiếp từ file có sẵn (giữ đúng mẫu .docx người dùng tải lên) -> Xuất file .zip tối đa 30 mã đề
router.post('/shuffle-file', requireAuth, (req, res) => {
  upload.single('examFile')(req, res, async (uploadErr) => {
    if (uploadErr) {
      const { status, message } = formatUploadError(uploadErr, 'Lỗi tải lên file bộ đề.');
      return res.status(status).json({ error: message });
    }
    let examFile = req.file;
    const cleanup = () => {
      if (examFile?.path) fs.unlink(examFile.path, () => {});
    };

    try {
      if (!examFile && req.body?.examUploadToken) {
        examFile = consumeCompletedUpload(req.body.examUploadToken, req.user.id);
      }
      if (!examFile) {
        return res.status(400).json({
          error: 'Vui lòng chọn file bộ đề cần xáo (.docx, .pdf, .xlsx, .txt).'
        });
      }

      const variantCount = Number(req.body?.variantCount) || 4;
      if (!Number.isInteger(variantCount) || variantCount < 1 || variantCount > 30) {
        return res.status(400).json({ error: 'Số lượng mã đề phải từ 1 đến 30.' });
      }

      const startCode = Math.max(1, Number(req.body?.startCode) || 101);
      const answerKeyText = String(req.body?.answerKeyText || '').trim();
      const schoolName = String(req.body?.schoolName || '').trim();
      const educationLevel = String(req.body?.educationLevel || 'thpt').trim();
      const examTerm = String(req.body?.examTerm || 'Kiểm tra Học kỳ I').trim();
      const durationMinutes = Number(req.body?.durationMinutes) || 45;

      let originalName = examFile.originalname || 'Bo_De.docx';
      try {
        const decoded = Buffer.from(originalName, 'latin1').toString('utf8');
        if (
          !decoded.includes('\ufffd') &&
          /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(decoded)
        ) {
          originalName = decoded;
        }
      } catch {
        // keep originalName
      }

      const result = await shuffleUploadedExamToZip({
        filePath: examFile.path,
        originalName,
        variantCount,
        startCode,
        answerKeyText,
        schoolName,
        educationLevel,
        examTerm,
        durationMinutes
      });

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="${result.fileName}"`);
      res.setHeader('X-Shuffle-Mode', result.mode || 'template-preserved');
      res.setHeader('Content-Length', result.zipBuffer.length);
      return res.send(result.zipBuffer);
    } catch (err) {
      console.error('Shuffle uploaded exam error:', err);
      return res
        .status(err.statusCode || 500)
        .json({ error: err.message || 'Không thể xáo trộn file bộ đề này.' });
    } finally {
      cleanup();
    }
  });
});

// Nhập & render bộ đề có sẵn từ file tải lên (BẮT BUỘC kèm đáp án)
router.post('/import', requireAuth, (req, res) => {
  upload.fields([
    { name: 'quizFile', maxCount: 1 },
    { name: 'answerFile', maxCount: 1 }
  ])(req, res, async (uploadErr) => {
    if (uploadErr) {
      const { status, message } = formatUploadError(uploadErr, 'Lỗi tải lên tệp bộ đề.');
      return res.status(status).json({ error: message });
    }

    let quizFile = req.files?.quizFile?.[0];
    let answerFile = req.files?.answerFile?.[0];
    const answerMode = String(req.body?.answerMode || 'inline').trim();
    const answerKeyText = String(req.body?.answerKeyText || '').trim();
    const customTitle = String(req.body?.title || '').trim();
    const roomTheme = req.body?.roomTheme === 'cute-alism' ? 'cute-alism' : 'default';

    const cleanup = () => {
      if (quizFile?.path) fs.unlink(quizFile.path, () => {});
      if (answerFile?.path) fs.unlink(answerFile.path, () => {});
    };

    try {
      if (!quizFile && req.body?.quizUploadToken) {
        quizFile = consumeCompletedUpload(req.body.quizUploadToken, req.user.id);
      }
      if (!answerFile && req.body?.answerUploadToken) {
        answerFile = consumeCompletedUpload(req.body.answerUploadToken, req.user.id);
      }
      if (!quizFile) {
        return res.status(400).json({
          error: 'Vui lòng tải lên file bộ đề (.docx, .pdf, .xlsx, .pptx, .txt, .md).'
        });
      }

      if (answerMode === 'file' && !answerFile) {
        return res.status(400).json({
          error: 'Bạn đã chọn tải file đáp án riêng. Vui lòng chọn file đáp án đi kèm!'
        });
      }
      if (answerMode === 'text' && !answerKeyText) {
        return res.status(400).json({
          error: 'Bạn đã chọn nhập bảng đáp án. Vui lòng nhập đáp án đi kèm (VD: 1A, 2C, 3B...).'
        });
      }

      // Fix UTF-8 filename if latin1 encoded
      let originalName = quizFile.originalname || 'Bo_De';
      try {
        const decoded = Buffer.from(originalName, 'latin1').toString('utf8');
        if (
          !decoded.includes('\ufffd') &&
          /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(decoded)
        ) {
          originalName = decoded;
        }
      } catch {
        // keep originalName
      }

      const quizExt = originalName.slice(originalName.lastIndexOf('.')).toLowerCase();
      if (!hasValidFileSignature(quizFile.path, quizExt)) {
        throw new Error('Nội dung file đề không khớp định dạng đã chọn.');
      }
      const parsedQuiz = await parseDocumentFile(quizFile.path, originalName, {
        userId: req.user.id,
        extractExamMedia: true
      });
      let answerMarkdown = '';
      if (answerFile) {
        const answerExt = String(answerFile.originalname || '').slice(String(answerFile.originalname || '').lastIndexOf('.')).toLowerCase();
        if (!hasValidFileSignature(answerFile.path, answerExt)) {
          throw new Error('Nội dung file đáp án không khớp định dạng đã chọn.');
        }
        const parsedAns = await parseDocumentFile(
          answerFile.path,
          answerFile.originalname || 'Dap_An'
        );
        answerMarkdown = parsedAns.extractedMarkdown;
      }

      const extracted = await runWithTelemetryContext(
        { userId: req.user.id, featureAgent: 'studio_import', metadata: { originalName } },
        () =>
          aiService.extractQuizFromUploadedFile({
            quizMarkdown: parsedQuiz.extractedMarkdown,
            answerMarkdown,
            answerKeyText,
            originalName,
            customTitle
          })
      );

      const preparedImportQuestions = await prepareQuestionsMediaForDb(
        req.user.id,
        extracted.questions
      );
      const quizId = newId('quiz');
      const now = new Date().toISOString();
      const estSec = computeEstimatedDuration(preparedImportQuestions);

      await withTransaction(async (tx) => {
        await tx.query(
          `INSERT INTO quiz_sets (id, user_id, source_proposal_id, title, description, goal_type, room_theme, total_questions, estimated_duration_sec, status, is_template, created_at, updated_at)
           VALUES ($1, $2, NULL, $3, $4, 'custom_prompt', $5, $6, $7, 'ready', 0, $8, $9)`,
          [
            quizId,
            req.user.id,
            extracted.title,
            extracted.description,
            roomTheme,
            preparedImportQuestions.length,
            estSec,
            now,
            now
          ]
        );

        for (let idx = 0; idx < preparedImportQuestions.length; idx += 1) {
          const q = preparedImportQuestions[idx];
          const qId = newId('q');
          const safeCorrect = Math.min(Math.max(0, Number(q.correctIndex) || 0), q.options.length - 1);
          const normalizedOpts = normalizeQuestionOptions(q.options, safeCorrect, qId).map(
            (o, oIdx) => ({ ...o, isCorrect: oIdx === safeCorrect })
          );
          await tx.query(
            `INSERT INTO questions (id, quiz_set_id, order_index, section, source_ref, difficulty, time_limit_sec, reveal_duration_sec, question_text, question_image, options_json, correct_index, explanation)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
            [
              qId,
              quizId,
              idx,
              q.section || '',
              q.sourceRef || `Câu ${idx + 1}`,
              q.difficulty || 'medium',
              Number(q.timeLimitSec) || 20,
              Number(q.revealDurationSec) || 5,
              q.question,
              q.questionImage || '',
              JSON.stringify(normalizedOpts),
              safeCorrect,
              q.explanation || ''
            ]
          );
        }
      });

      const [saved, qRows] = await Promise.all([
        queryOne('SELECT * FROM quiz_sets WHERE id = $1', [quizId]),
        queryAll('SELECT * FROM questions WHERE quiz_set_id = $1 ORDER BY order_index ASC', [quizId])
      ]);

      return res.status(201).json({
        ok: true,
        quiz: { ...formatQuizRow(saved), questions: qRows.map(formatQuestionRow) }
      });
    } catch (err) {
      console.error('Import quiz error:', err);
      const isBusy = err.code === 'AI_BUSY' || err.statusCode === 429 || err.statusCode === 503;
      return res.status(err.statusCode || 500).json({
        error: isBusy ? 'Hệ thống đang bận, vui lòng thử lại sau ít phút.' : err.message || 'Không thể đọc và render bộ đề tải lên.',
        code: isBusy ? 'AI_BUSY' : err.code || 'IMPORT_ERROR',
        retryAfterSec: isBusy ? err.retryAfterSec || 60 : 0,
        walletNote: 'Tác vụ chưa hoàn tất — số dư ví của bạn không bị trừ.'
      });
    } finally {
      cleanup();
    }
  });
});

router.get('/:id', requireAuth, async (req, res) => {
  try {
    const row = await queryOne(
      'SELECT * FROM quiz_sets WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user.id]
    );
    if (!row) {
      return res.status(404).json({ error: 'Không tìm thấy bộ đề.' });
    }
    const qRows = await queryAll(
      'SELECT * FROM questions WHERE quiz_set_id = $1 ORDER BY order_index ASC',
      [row.id]
    );

    await backfillQuizMediaIfNeeded(row, qRows);

    return sendPrivateWithEtag(
      req,
      res,
      {
        ok: true,
        quiz: {
          ...formatQuizRow(row),
          questions: qRows.map(formatQuestionRow)
        }
      },
      30
    );
  } catch (err) {
    console.error('Get quiz error:', err);
    return res.status(500).json({ error: 'Không thể tải chi tiết bộ đề.' });
  }
});

const optionInputSchema = z.union([
  z.string().trim(),
  z.object({
    id: z.string().optional(),
    text: z.string().trim().optional().default(''),
    image: z.string().trim().optional().default(''),
    isCorrect: z.boolean().optional(),
    pinToBottom: z.boolean().optional()
  })
]);

const saveQuizSchema = z.object({
  title: z.string().trim().min(2, 'Tên bộ đề phải có ít nhất 2 ký tự.').max(200),
  description: z.string().max(1000).optional().default(''),
  goalType: z
    .enum(['icebreaker', 'minigame', 'assessment', 'custom_prompt', 'imported'])
    .optional()
    .default('minigame')
    .transform((v) => normalizeGoalTypeValue(v)),
  roomTheme: z
    .enum(['default', 'cute-alism', 'cute'])
    .optional()
    .default('default')
    .transform((v) => normalizeRoomThemeValue(v)),
  questions: z
    .array(
      z
        .object({
          id: z.string().optional(),
          section: z.string().optional().default(''),
          sourceRef: z.string().optional().default(''),
          difficulty: z.enum(['easy', 'medium', 'hard']).optional().default('medium'),
          timeLimitSec: z.number().int().min(5).max(180),
          revealDurationSec: z.number().int().min(2).max(20).optional().default(5),
          question: z.string().trim().optional().default(''),
          questionImage: z.string().trim().optional().default(''),
          questionType: z.enum(['mcq', 'essay']).optional().default('mcq'),
          options: z.array(optionInputSchema).min(0).max(6).default([]),
          correctIndex: z.number().int().min(0).optional().default(0),
          explanation: z.string().optional().default('')
        })
        .refine((q) => q.question.length >= 1 || q.questionImage.length > 0, {
          message: 'Nội dung câu hỏi không được để trống.'
        })
    )
    .min(1, 'Bộ đề phải có ít nhất 1 câu hỏi.')
});

router.post('/', requireAuth, async (req, res) => {
  try {
    const parsed = saveQuizSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Dữ liệu bộ đề không hợp lệ.' });
    }

    const data = parsed.data;
    const preparedQuestions = await prepareQuestionsMediaForDb(req.user.id, data.questions);
    const quizId = newId('quiz');
    const now = new Date().toISOString();
    const estSec = computeEstimatedDuration(preparedQuestions);

    await withTransaction(async (tx) => {
      await tx.query(
        `INSERT INTO quiz_sets (id, user_id, source_proposal_id, title, description, goal_type, room_theme, total_questions, estimated_duration_sec, status, is_template, created_at, updated_at)
         VALUES ($1, $2, NULL, $3, $4, $5, $6, $7, $8, 'ready', 0, $9, $10)`,
        [
          quizId,
          req.user.id,
          data.title,
          data.description,
          data.goalType,
          data.roomTheme,
          preparedQuestions.length,
          estSec,
          now,
          now
        ]
      );

      for (let idx = 0; idx < preparedQuestions.length; idx += 1) {
        const q = preparedQuestions[idx];
        const qId = newId('q');
        const safeCorrect = q.options.length > 0 ? Math.min(q.correctIndex, q.options.length - 1) : 0;
        const normalizedOpts = normalizeQuestionOptions(q.options, safeCorrect, qId).map((o, oIdx) => ({
          ...o,
          isCorrect: oIdx === safeCorrect
        }));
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
            safeCorrect,
            q.explanation
          ]
        );
      }
    });

    const [saved, qRows] = await Promise.all([
      queryOne('SELECT * FROM quiz_sets WHERE id = $1', [quizId]),
      queryAll('SELECT * FROM questions WHERE quiz_set_id = $1 ORDER BY order_index ASC', [quizId])
    ]);
    return res.status(201).json({
      ok: true,
      quiz: { ...formatQuizRow(saved), questions: qRows.map(formatQuestionRow) }
    });
  } catch (err) {
    console.error('Create quiz error:', err);
    return res.status(500).json({ error: 'Không thể tạo bộ đề.' });
  }
});

router.put('/:id', requireAuth, async (req, res) => {
  try {
    const existing = await queryOne(
      'SELECT * FROM quiz_sets WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user.id]
    );
    if (!existing) {
      return res.status(404).json({ error: 'Không tìm thấy bộ đề để cập nhật.' });
    }

    const parsed = saveQuizSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Dữ liệu bộ đề không hợp lệ.' });
    }

    const data = parsed.data;
    const preparedQuestions = await prepareQuestionsMediaForDb(req.user.id, data.questions);
    const now = new Date().toISOString();
    const estSec = computeEstimatedDuration(preparedQuestions);

    await withTransaction(async (tx) => {
      await tx.query(
        `UPDATE quiz_sets
         SET title = $1, description = $2, goal_type = $3, room_theme = $4, total_questions = $5, estimated_duration_sec = $6, updated_at = $7
         WHERE id = $8`,
        [
          data.title,
          data.description,
          data.goalType,
          data.roomTheme,
          preparedQuestions.length,
          estSec,
          now,
          existing.id
        ]
      );

      await tx.query('DELETE FROM questions WHERE quiz_set_id = $1', [existing.id]);

      for (let idx = 0; idx < preparedQuestions.length; idx += 1) {
        const q = preparedQuestions[idx];
        const qId = q.id || newId('q');
        const safeCorrect = q.options.length > 0 ? Math.min(q.correctIndex, q.options.length - 1) : 0;
        const normalizedOpts = normalizeQuestionOptions(q.options, safeCorrect, qId).map((o, oIdx) => ({
          ...o,
          isCorrect: oIdx === safeCorrect
        }));
        await tx.query(
          `INSERT INTO questions (id, quiz_set_id, order_index, section, source_ref, difficulty, time_limit_sec, reveal_duration_sec, question_text, question_image, question_type, options_json, correct_index, explanation)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
          [
            qId,
            existing.id,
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
            safeCorrect,
            q.explanation
          ]
        );
      }
    });

    await roomMgr.syncWaitingRoomsForQuiz(existing.id);

    const [saved, qRows] = await Promise.all([
      queryOne('SELECT * FROM quiz_sets WHERE id = $1', [existing.id]),
      queryAll('SELECT * FROM questions WHERE quiz_set_id = $1 ORDER BY order_index ASC', [existing.id])
    ]);
    return res.json({
      ok: true,
      quiz: { ...formatQuizRow(saved), questions: qRows.map(formatQuestionRow) }
    });
  } catch (err) {
    console.error('Update quiz error:', err);
    return res.status(500).json({ error: 'Không thể cập nhật bộ đề.' });
  }
});

const exportZipSchema = z.object({
  schoolName: z.string().trim().min(2, 'Vui lòng nhập Tên trường.').max(160),
  governingBody: z.string().trim().max(160).optional().default(''),
  educationLevel: z.enum(['tieu_hoc', 'thcs', 'thpt', 'dai_hoc']).optional().default('thpt'),
  examTerm: z.string().trim().min(2, 'Vui lòng nhập Kỳ thi.').max(120),
  subject: z.string().trim().max(140).optional().default(''),
  academicYear: z.string().trim().max(40).optional().default('2026 - 2027'),
  durationMinutes: z.number().int().min(5).max(300).optional().default(45),
  variantCount: z.number().int().min(1, 'Tối thiểu 1 mã đề.').max(30, 'Tối đa 30 mã đề.'),
  startCode: z.number().int().min(1).max(9900).optional().default(101),
  includeAnswerKey: z.boolean().optional().default(true)
});

// Xuất bộ đề chuẩn trường học Việt Nam (.docx) với tối đa 30 mã đề nén vào 1 file .zip
router.post('/:id/export-zip', requireAuth, async (req, res) => {
  try {
    const row = await queryOne(
      'SELECT * FROM quiz_sets WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user.id]
    );
    if (!row) {
      return res.status(404).json({ error: 'Không tìm thấy bộ đề.' });
    }

    const parsed = exportZipSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res
        .status(400)
        .json({ error: parsed.error.issues[0]?.message || 'Thông tin xuất đề không hợp lệ.' });
    }

    const qRows = await queryAll(
      'SELECT * FROM questions WHERE quiz_set_id = $1 ORDER BY order_index ASC',
      [row.id]
    );
    if (qRows.length === 0) {
      return res.status(400).json({ error: 'Bộ đề chưa có câu hỏi nào để xuất.' });
    }

    const formattedQuiz = formatQuizRow(row);
    const formattedQuestions = qRows.map(formatQuestionRow);

    const { zipBuffer, fileName } = await generateExamZipBundle(
      formattedQuiz,
      formattedQuestions,
      parsed.data
    );

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.setHeader('Content-Length', zipBuffer.length);
    return res.send(zipBuffer);
  } catch (err) {
    console.error('Export exam zip error:', err);
    return res
      .status(500)
      .json({ error: err.message || 'Không thể tạo gói file đề thi (.zip).' });
  }
});

router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const info = await query(
      'DELETE FROM quiz_sets WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user.id]
    );
    if (info.rowCount === 0) {
      return res.status(404).json({ error: 'Không tìm thấy bộ đề để xóa.' });
    }
    return res.json({ ok: true });
  } catch (err) {
    console.error('Delete quiz error:', err);
    return res.status(500).json({ error: 'Không thể xóa bộ đề.' });
  }
});

module.exports = router;
