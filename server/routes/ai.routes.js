const express = require('express');
const { z } = require('zod');
const env = require('../config/env');
const { query, queryOne, queryAll, withTransaction, newId, computeEstimatedDuration } = require('../db/database');
const { requireAuth } = require('../middleware/auth');
const aiService = require('../services/aiService');
const {
  getProviderStatus,
  setActiveProvider
} = require('../services/aiProviderRuntime');
const { normalizeQuestionOptions } = require('../services/antiCheatShuffle');
const { runWithTelemetryContext } = require('../services/tokenTelemetryService');

const router = express.Router();

// Trạng thái cấu hình AI (không lộ API key)
router.get('/config', requireAuth, (req, res) => {
  res.json({
    ok: true,
    hasServerApiKey: Boolean(env.GEMINI_API_KEY),
    defaultModel: env.GEMINI_MODEL,
    defaultThinkingLevel: env.GEMINI_THINKING_LEVEL,
    availableModels: aiService.ALLOWED_MODELS,
    availableThinkingLevels: aiService.ALLOWED_THINKING_LEVELS,
    ...getProviderStatus()
  });
});

// Lấy trạng thái các nhà cung cấp AI (Gemini Free / OpenAI Free) — không lộ API key
router.get('/providers', requireAuth, (req, res) => {
  return res.json({
    ok: true,
    ...getProviderStatus()
  });
});

// Chuyển đổi qua lại giữa Gemini Free và OpenAI Free
router.post('/provider', requireAuth, (req, res) => {
  try {
    const requested = String(req.body?.provider || '').trim().toLowerCase();
    if (requested === 'openai' && !env.OPENAI_API_KEY) {
      return res.status(400).json({
        error:
          'Chưa cấu hình OPENAI_API_KEY trong file .env. Hãy thêm OPENAI_API_KEY (từ GitHub Models Free / OpenRouter Free / OpenAI) vào .env rồi khởi động lại server.',
        ...getProviderStatus()
      });
    }
    if (requested === 'gemini' && !env.GEMINI_API_KEY) {
      return res.status(400).json({
        error: 'Chưa cấu hình GEMINI_API_KEY trong file .env.',
        ...getProviderStatus()
      });
    }
    setActiveProvider(requested);
    return res.json({
      ok: true,
      ...getProviderStatus()
    });
  } catch (err) {
    return res.status(err.statusCode || 400).json({ error: err.message });
  }
});

// Tóm tắt sâu 1 tài liệu bằng Gemini -> lưu lại dưới dạng Markdown tiết kiệm token (có cache tránh gọi trùng)
router.post('/summarize-document', requireAuth, async (req, res) => {
  try {
    const { documentId, force, apiKey, model, thinkingLevel } = req.body || {};
    if (!documentId) {
      return res.status(400).json({ error: 'Thiếu documentId.' });
    }
    const doc = await queryOne(
      'SELECT * FROM documents WHERE id = $1 AND user_id = $2',
      [documentId, req.user.id]
    );
    if (!doc) {
      return res.status(404).json({ error: 'Không tìm thấy tài liệu.' });
    }

    // Cache hit: nếu tài liệu đã được Gemini tóm tắt Markdown trước đó -> trả ngay (0 token)
    if (doc.ai_summarized === 1 && !force && doc.summary_markdown) {
      return res.json({
        ok: true,
        cacheHit: true,
        documentId: doc.id,
        summaryMarkdown: doc.summary_markdown,
        originalChars: doc.char_count,
        summaryChars: doc.summary_markdown.length,
        savedPercent:
          doc.char_count > 0
            ? Math.max(0, Math.round((1 - doc.summary_markdown.length / doc.char_count) * 100))
            : 0
      });
    }

    const result = await runWithTelemetryContext(
      { userId: req.user.id, featureAgent: 'studio_summarize', metadata: { documentId: doc.id } },
      () =>
        aiService.summarizeDocumentMarkdown({
          originalName: doc.original_name,
          extractedMarkdown: doc.extracted_markdown,
          apiKey,
          model,
          thinkingLevel
        })
    );

    await query(
      'UPDATE documents SET summary_markdown = $1, ai_summarized = 1 WHERE id = $2',
      [result.summaryMarkdown, doc.id]
    );

    return res.json({
      ok: true,
      cacheHit: false,
      documentId: doc.id,
      summaryMarkdown: result.summaryMarkdown,
      originalChars: doc.char_count,
      summaryChars: result.summaryMarkdown.length,
      savedPercent:
        doc.char_count > 0
          ? Math.max(0, Math.round((1 - result.summaryMarkdown.length / doc.char_count) * 100))
          : 0
    });
  } catch (err) {
    console.error('Summarize error:', err);
    const isBusy = err.code === 'AI_BUSY' || err.statusCode === 429 || err.statusCode === 503;
    return res.status(err.statusCode || 503).json({
      error: isBusy ? 'Hệ thống đang bận, vui lòng thử lại sau ít phút.' : err.message || 'Hệ thống đang bận, vui lòng thử lại sau ít phút.',
      code: isBusy ? 'AI_BUSY' : err.code || 'AI_ERROR',
      retryAfterSec: isBusy ? err.retryAfterSec || 60 : 0,
      walletNote: 'Tác vụ chưa hoàn tất — số dư ví của bạn không bị trừ.'
    });
  }
});

// Bước 1: Phân tích tài liệu + Prompt -> Đề xuất 3-4 phương án bộ đề theo các mục tiêu khác nhau
const proposeSchema = z.object({
  documentIds: z.array(z.string().min(1)).min(1, 'Vui lòng chọn ít nhất 1 tài liệu.'),
  prompt: z.string().max(2000).optional().default(''),
  apiKey: z.string().optional(),
  model: z.string().optional(),
  thinkingLevel: z.string().optional()
});

router.post('/propose-sets', requireAuth, async (req, res) => {
  try {
    const parsed = proposeSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Dữ liệu yêu cầu không hợp lệ.' });
    }

    const { documentIds, prompt, apiKey, model, thinkingLevel } = parsed.data;
    const docs = await queryAll(
      'SELECT * FROM documents WHERE user_id = $1 AND id = ANY($2::text[])',
      [req.user.id, documentIds]
    );

    if (docs.length === 0) {
      return res.status(404).json({ error: 'Không tìm thấy tài liệu đã chọn.' });
    }

    const result = await runWithTelemetryContext(
      { userId: req.user.id, featureAgent: 'studio_propose', metadata: { docCount: docs.length } },
      () =>
        aiService.proposeQuizSets({
          documents: docs,
          userPrompt: prompt,
          apiKey,
          model,
          thinkingLevel
        })
    );

    const proposalId = newId('prop');
    const now = new Date().toISOString();
    await query(
      `INSERT INTO ai_proposals (id, user_id, document_ids_json, user_prompt, proposals_json, model_used, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        proposalId,
        req.user.id,
        JSON.stringify(docs.map((d) => d.id)),
        prompt,
        JSON.stringify({ documentOverview: result.documentOverview, proposals: result.proposals }),
        result.modelUsed,
        now
      ]
    );

    return res.json({
      ok: true,
      proposalId,
      documentOverview: result.documentOverview,
      proposals: result.proposals
    });
  } catch (err) {
    console.error('Propose sets error:', err);
    const isBusy = err.code === 'AI_BUSY' || err.statusCode === 429 || err.statusCode === 503;
    return res.status(err.statusCode || 503).json({
      error: isBusy ? 'Hệ thống đang bận, vui lòng thử lại sau ít phút.' : err.message || 'Hệ thống đang bận, vui lòng thử lại sau ít phút.',
      code: isBusy ? 'AI_BUSY' : err.code || 'AI_ERROR',
      retryAfterSec: isBusy ? err.retryAfterSec || 60 : 0,
      walletNote: 'Tác vụ chưa hoàn tất — số dư ví của bạn không bị trừ.'
    });
  }
});

// Bước 2: Chọn 1 phương án đề xuất -> Sinh bộ đề chi tiết & lưu vào thư viện
const generateSchema = z.object({
  proposalId: z.string().min(1),
  selectedKey: z.string().min(1),
  questionCount: z.number().int().min(3).max(40).optional(),
  prompt: z.string().max(2000).optional(),
  extraPrompt: z.string().max(1000).optional(),
  apiKey: z.string().optional(),
  model: z.string().optional(),
  thinkingLevel: z.string().optional()
});

router.post('/generate-quiz', requireAuth, async (req, res) => {
  try {
    const parsed = generateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Thiếu thông tin phương án.' });
    }

    const { proposalId, selectedKey, questionCount, prompt: latestPrompt, extraPrompt, apiKey, model, thinkingLevel } = parsed.data;
    const propRow = await queryOne(
      'SELECT * FROM ai_proposals WHERE id = $1 AND user_id = $2',
      [proposalId, req.user.id]
    );

    if (!propRow) {
      return res.status(404).json({ error: 'Không tìm thấy phiên đề xuất AI.' });
    }

    const storedPayload = JSON.parse(propRow.proposals_json || '{}');
    const selectedProposal = (storedPayload.proposals || []).find((p) => p.key === selectedKey);
    if (!selectedProposal) {
      return res.status(404).json({ error: 'Không tìm thấy phương án bộ đề đã chọn.' });
    }

    const docIds = JSON.parse(propRow.document_ids_json || '[]');
    const docs = docIds.length
      ? await queryAll(
          'SELECT * FROM documents WHERE user_id = $1 AND id = ANY($2::text[])',
          [req.user.id, docIds]
        )
      : [];

    if (docs.length === 0) {
      return res.status(404).json({ error: 'Tài liệu nguồn của đề xuất này đã bị xóa.' });
    }

    const generated = await runWithTelemetryContext(
      { userId: req.user.id, featureAgent: 'studio_generate', metadata: { proposalId, selectedKey } },
      () =>
        aiService.generateQuizFromProposal({
          documents: docs,
          userPrompt: (latestPrompt && latestPrompt.trim()) || propRow.user_prompt,
          selectedProposal,
          customOverrides: { questionCount, extraPrompt },
          apiKey,
          model,
          thinkingLevel
        })
    );

    const quizId = newId('quiz');
    const now = new Date().toISOString();
    const estSec = computeEstimatedDuration(generated.questions);
    const savedQuestions = [];

    await withTransaction(async (tx) => {
      await tx.query(
        `INSERT INTO quiz_sets (id, user_id, source_proposal_id, title, description, goal_type, total_questions, estimated_duration_sec, status, is_template, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'ready', 0, $9, $10)`,
        [
          quizId,
          req.user.id,
          proposalId,
          generated.title,
          generated.description || selectedProposal.rationale,
          generated.goalType || selectedProposal.goalType,
          generated.questions.length,
          estSec,
          now,
          now
        ]
      );

      for (let idx = 0; idx < generated.questions.length; idx += 1) {
        const q = generated.questions[idx];
        const qId = newId('q');
        const normalizedOpts = normalizeQuestionOptions(q.options, q.correctIndex, qId);
        await tx.query(
          `INSERT INTO questions (id, quiz_set_id, order_index, section, source_ref, difficulty, time_limit_sec, reveal_duration_sec, question_text, options_json, correct_index, explanation)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
          [
            qId,
            quizId,
            idx,
            q.section || '',
            q.sourceRef || '',
            q.difficulty || 'medium',
            Number(q.timeLimitSec) || 20,
            Number(q.revealDurationSec) || 5,
            q.question,
            JSON.stringify(normalizedOpts),
            Number(q.correctIndex),
            q.explanation || ''
          ]
        );
        savedQuestions.push({ id: qId, orderIndex: idx, ...q, options: normalizedOpts });
      }
    });

    return res.status(201).json({
      ok: true,
      quiz: {
        id: quizId,
        title: generated.title,
        description: generated.description || selectedProposal.rationale,
        goalType: generated.goalType || selectedProposal.goalType,
        totalQuestions: savedQuestions.length,
        estimatedDurationSec: estSec,
        questions: savedQuestions
      }
    });
  } catch (err) {
    console.error('Generate quiz error:', err);
    const isBusy = err.code === 'AI_BUSY' || err.statusCode === 429 || err.statusCode === 503;
    return res.status(err.statusCode || 503).json({
      error: isBusy ? 'Hệ thống đang bận, vui lòng thử lại sau ít phút.' : err.message || 'Hệ thống đang bận, vui lòng thử lại sau ít phút.',
      code: isBusy ? 'AI_BUSY' : err.code || 'AI_ERROR',
      retryAfterSec: isBusy ? err.retryAfterSec || 60 : 0,
      walletNote: 'Tác vụ chưa hoàn tất — số dư ví của bạn không bị trừ.'
    });
  }
});

// Tạo lại 1 câu hỏi trong Editor
router.post('/regenerate-question', requireAuth, async (req, res) => {
  try {
    const { currentQuestion, instruction, quizId, apiKey, model, thinkingLevel } = req.body || {};
    if (!currentQuestion) {
      return res.status(400).json({ error: 'Thiếu dữ liệu câu hỏi hiện tại.' });
    }

    let contextMarkdown = '';
    if (quizId) {
      const quiz = await queryOne(
        'SELECT source_proposal_id FROM quiz_sets WHERE id = $1 AND user_id = $2',
        [quizId, req.user.id]
      );
      if (quiz?.source_proposal_id) {
        const prop = await queryOne(
          'SELECT document_ids_json FROM ai_proposals WHERE id = $1',
          [quiz.source_proposal_id]
        );
        const docIds = JSON.parse(prop?.document_ids_json || '[]');
        if (docIds.length > 0) {
          const docs = await queryAll(
            'SELECT summary_markdown FROM documents WHERE id = ANY($1::text[])',
            [docIds]
          );
          contextMarkdown = docs.map((d) => d.summary_markdown).join('\n\n');
        }
      }
    }

    const result = await runWithTelemetryContext(
      { userId: req.user.id, featureAgent: 'studio_regenerate_question', metadata: { quizId: quizId || '' } },
      () =>
        aiService.regenerateSingleQuestion({
          currentQuestion,
          instruction,
          contextMarkdown,
          apiKey,
          model,
          thinkingLevel
        })
    );

    return res.json({ ok: true, question: result.question });
  } catch (err) {
    console.error('Regenerate question error:', err);
    const isBusy = err.code === 'AI_BUSY' || err.statusCode === 429 || err.statusCode === 503;
    return res.status(err.statusCode || 503).json({
      error: isBusy ? 'Hệ thống đang bận, vui lòng thử lại sau ít phút.' : err.message || 'Hệ thống đang bận, vui lòng thử lại sau ít phút.',
      code: isBusy ? 'AI_BUSY' : err.code || 'AI_ERROR',
      retryAfterSec: isBusy ? err.retryAfterSec || 60 : 0,
      walletNote: 'Tác vụ chưa hoàn tất — số dư ví của bạn không bị trừ.'
    });
  }
});

module.exports = router;
