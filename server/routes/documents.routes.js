const express = require('express');
const fs = require('fs');
const crypto = require('crypto');
const { db, newId } = require('../db/database');
const { requireAuth } = require('../middleware/auth');
const {
  upload,
  uploadManyMedia,
  isImageExtension,
  hasValidFileSignature,
  formatUploadError
} = require('../middleware/upload');
const { parseDocumentImagesToMarkdown } = require('../services/imageVisionService');
const { runWithTelemetryContext } = require('../services/tokenTelemetryService');
const billing = require('../services/billingService');
const { consumeCompletedUpload, decodeUtf8Filename } = require('../services/chunkUploadService');

function hashFileSha256(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', reject);
  });
}
const { sendPrivateWithEtag } = require('../middleware/privateCache');
const { parseDocumentFile } = require('../services/documentParser');

const router = express.Router();

function formatDocRow(row, includeContent = false, cacheHit = false) {
  const base = {
    id: row.id,
    originalName: row.original_name,
    fileType: row.file_type,
    fileSize: row.file_size,
    unitCount: row.unit_count,
    unitLabel: row.unit_label,
    charCount: row.char_count,
    summaryCharCount: row.summary_markdown ? row.summary_markdown.length : 0,
    contentHash: row.content_hash || '',
    aiSummarized: Boolean(row.ai_summarized),
    cacheHit: Boolean(cacheHit),
    outline: JSON.parse(row.outline_json || '[]'),
    createdAt: row.created_at
  };
  if (includeContent) {
    base.summaryMarkdown = row.summary_markdown;
    base.extractedMarkdown = row.extracted_markdown;
  }
  return base;
}

async function processUploadedDocumentFiles(userId, files) {
  const savedDocs = [];
  const errors = [];

  for (const file of files) {
    try {
      const originalName = decodeUtf8Filename(file.originalname || 'document');
      const ext = String(originalName).slice(String(originalName).lastIndexOf('.')).toLowerCase();
      if (!hasValidFileSignature(file.path, ext)) throw new Error('Nội dung file không khớp định dạng đã chọn.');
      const contentHash = await hashFileSha256(file.path);

      const cachedRow = db
        .prepare('SELECT * FROM documents WHERE user_id = ? AND content_hash = ? LIMIT 1')
        .get(userId, contentHash);

      if (cachedRow) {
        savedDocs.push(formatDocRow(cachedRow, true, true));
        continue;
      }

      const parsed = await parseDocumentFile(file.path, originalName);
      const id = newId('doc');
      const now = new Date().toISOString();

      db.prepare(
        `INSERT INTO documents (id, user_id, original_name, file_type, file_size, unit_count, unit_label, extracted_markdown, summary_markdown, outline_json, char_count, content_hash, ai_summarized, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        userId,
        originalName,
        parsed.fileType,
        file.size,
        parsed.unitCount,
        parsed.unitLabel,
        parsed.extractedMarkdown,
        parsed.summaryMarkdown,
        JSON.stringify(parsed.outline),
        parsed.charCount,
        contentHash,
        parsed.aiSummarized ? 1 : 0,
        now
      );

      const row = db.prepare('SELECT * FROM documents WHERE id = ?').get(id);
      savedDocs.push(formatDocRow(row, true, false));
    } catch (err) {
      errors.push({ file: file.originalname, error: err.message || 'Không thể xử lý file.' });
    } finally {
      fs.unlink(file.path, () => {});
    }
  }

  return { savedDocs, errors };
}

router.post('/upload', requireAuth, (req, res) => {
  upload.array('files', 5)(req, res, async (uploadErr) => {
    if (uploadErr) {
      const { status, message } = formatUploadError(uploadErr, 'Lỗi tải lên tệp tin.');
      return res.status(status).json({ error: message });
    }
    const files = req.files || [];
    if (files.length === 0) {
      return res.status(400).json({ error: 'Vui lòng chọn ít nhất 1 tệp (.pptx, .pdf, .docx, .xlsx).' });
    }

    const { savedDocs, errors } = await processUploadedDocumentFiles(req.user.id, files);

    if (savedDocs.length === 0) {
      return res.status(400).json({
        error: errors[0]?.error || 'Không thể đọc nội dung tệp tải lên.',
        details: errors
      });
    }

    return res.status(201).json({
      ok: true,
      documents: savedDocs,
      errors
    });
  });
});

// Tiếp nhận tài liệu đã tải lên bằng cơ chế chia mảnh (chunked upload -> uploadToken)
router.post('/from-uploads', requireAuth, async (req, res) => {
  const tokens = Array.isArray(req.body?.uploadTokens) ? req.body.uploadTokens.slice(0, 5) : [];
  if (tokens.length === 0) {
    return res.status(400).json({ error: 'Thiếu danh sách mã tệp đã tải lên (uploadTokens).' });
  }

  const files = [];
  try {
    for (const token of tokens) {
      const f = consumeCompletedUpload(token, req.user.id);
      if (f) files.push(f);
    }
  } catch (err) {
    for (const f of files) {
      if (f?.path) fs.unlink(f.path, () => {});
    }
    return res.status(err.statusCode || 400).json({ error: err.message || 'Mã tệp tải lên không hợp lệ.' });
  }

  const { savedDocs, errors } = await processUploadedDocumentFiles(req.user.id, files);
  if (savedDocs.length === 0) {
    return res.status(400).json({
      error: errors[0]?.error || 'Không thể đọc nội dung tệp tải lên.',
      details: errors
    });
  }

  return res.status(201).json({
    ok: true,
    documents: savedDocs,
    errors
  });
});

// Upload 1..100 ảnh chụp trang tài liệu/sách -> AI Vision OCR gộp thành 1 tài liệu Markdown hoàn chỉnh
router.post('/upload-images', requireAuth, (req, res) => {
  req.setTimeout(300000);
  res.setTimeout(300000);
  uploadManyMedia.array('images', 100)(req, res, async (uploadErr) => {
    if (uploadErr) {
      const { status, message } = formatUploadError(uploadErr, 'Lỗi tải lên ảnh tài liệu.');
      return res.status(status).json({ error: message });
    }

    const files = req.files || [];
    const cleanup = () => {
      for (const f of files) {
        if (f?.path) fs.unlink(f.path, () => {});
      }
    };

    try {
      if (files.length === 0) {
        return res.status(400).json({ error: 'Vui lòng chọn ít nhất 1 ảnh chụp tài liệu (.jpg, .jpeg, .png, .webp).' });
      }
      if (files.length > 100) {
        return res.status(400).json({ error: 'Tối đa 100 trang ảnh trong mỗi lượt xử lý.' });
      }

      const totalSize = files.reduce((s, f) => s + (Number(f.size) || 0), 0);
      const hashBuilder = crypto.createHash('sha256');
      for (const f of files) {
        const name = decodeUtf8Filename(f.originalname || 'page.jpg');
        const ext = String(name).slice(String(name).lastIndexOf('.')).toLowerCase();
        if (!isImageExtension(ext) || !hasValidFileSignature(f.path, ext)) {
          return res.status(400).json({
            error: `Tệp "${name}" không phải là định dạng ảnh hợp lệ (.jpg, .jpeg, .png, .webp).`
          });
        }
        const fileHash = await hashFileSha256(f.path);
        hashBuilder.update(fileHash);
      }

      const combinedHash = hashBuilder.digest('hex');
      const cachedRow = db
        .prepare('SELECT * FROM documents WHERE user_id = ? AND content_hash = ? LIMIT 1')
        .get(req.user.id, combinedHash);

      if (cachedRow) {
        return res.status(200).json({
          ok: true,
          document: formatDocRow(cachedRow, true, true),
          cacheHit: true,
          chargedAmount: 0,
          usedFreeTrial: false,
          freeTrials: billing.getUserFreeTrialInfo(req.user.id),
          walletBalance: billing.getUserWalletBalance(req.user.id)
        });
      }

      // Tính phí ví nguyên tử theo số trang ảnh (chung công thức: 1-5 trang = 5.000đ hoặc dùng thử miễn phí; từ trang 6 +1.000đ/trang)
      const pageCount = files.length;
      let usedFreeTrial = false;
      if (pageCount <= billing.IMAGE_BASE_PAGES_INCLUDED) {
        const trialRes = billing.consumeFreeTrialAtomic(req.user.id);
        usedFreeTrial = trialRes.consumed;
      }
      const requiredCost = billing.calculateImagePagesCost(pageCount, { useFreeTrial: usedFreeTrial });
      let chargedAmount = 0;

      if (requiredCost > 0) {
        try {
          billing.chargeWalletAtomic(req.user.id, requiredCost, {
            referenceType: 'image_document_ocr',
            referenceId: '',
            note: `OCR tài liệu từ ${pageCount} trang ảnh sang Markdown`
          });
          chargedAmount = requiredCost;
        } catch (billErr) {
          if (billErr.code === 'INSUFFICIENT_BALANCE') {
            return res.status(402).json({
              error: `Cần ${requiredCost.toLocaleString('vi-VN')}đ để đọc ${pageCount} trang ảnh tài liệu (số dư hiện tại: ${billErr.currentBalance.toLocaleString('vi-VN')}đ).`,
              code: 'INSUFFICIENT_BALANCE',
              requiredAmount: requiredCost,
              currentBalance: billErr.currentBalance,
              shortfall: billErr.shortfall,
              pageCount
            });
          }
          throw billErr;
        }
      }

      const customTitle = String(req.body?.title || '').trim();
      let parsed;
      try {
        parsed = await runWithTelemetryContext(
          { userId: req.user.id, featureAgent: 'image_document_ocr', metadata: { pageCount } },
          () => parseDocumentImagesToMarkdown(files, { titleHint: customTitle })
        );
      } catch (ocrErr) {
        if (usedFreeTrial) {
          try {
            billing.restoreFreeTrialAtomic(req.user.id);
          } catch {
            // ignore
          }
        }
        if (chargedAmount > 0) {
          try {
            billing.refundWalletAtomic(req.user.id, chargedAmount, {
              referenceType: 'image_document_ocr_refund',
              referenceId: '',
              note: `Hoàn tiền tự động 100% do lỗi OCR ${pageCount} trang ảnh`
            });
          } catch {
            // ignore
          }
        }
        throw ocrErr;
      }

      const id = newId('doc');
      const now = new Date().toISOString();
      const docName = customTitle || parsed.title || `Tài liệu ảnh (${files.length} trang)`;

      db.prepare(
        `INSERT INTO documents (id, user_id, original_name, file_type, file_size, unit_count, unit_label, extracted_markdown, summary_markdown, outline_json, char_count, content_hash, ai_summarized, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
      ).run(
        id,
        req.user.id,
        docName,
        'image',
        totalSize,
        parsed.unitCount,
        parsed.unitLabel,
        `# ${docName}\n\n${parsed.extractedMarkdown}`,
        parsed.summaryMarkdown,
        JSON.stringify(parsed.outline),
        parsed.charCount,
        combinedHash,
        now
      );

      const row = db.prepare('SELECT * FROM documents WHERE id = ?').get(id);
      return res.status(201).json({
        ok: true,
        document: formatDocRow(row, true, false),
        tokensUsed: parsed.tokensUsed || 0,
        chargedAmount,
        usedFreeTrial,
        freeTrials: billing.getUserFreeTrialInfo(req.user.id),
        walletBalance: billing.getUserWalletBalance(req.user.id)
      });
    } catch (err) {
      console.error('Upload image documents error:', err);
      return res.status(err.statusCode || 503).json({
        error: err.message || 'Không thể đọc nội dung ảnh tài liệu lúc này. Vui lòng thử lại.',
        code: err.code || 'AI_BUSY'
      });
    } finally {
      cleanup();
    }
  });
});

router.get('/', requireAuth, (req, res) => {
  const rows = db
    .prepare('SELECT * FROM documents WHERE user_id = ? ORDER BY created_at DESC LIMIT 50')
    .all(req.user.id);
  return sendPrivateWithEtag(
    req,
    res,
    { ok: true, documents: rows.map((r) => formatDocRow(r, false)) },
    60
  );
});

router.get('/:id', requireAuth, (req, res) => {
  const row = db
    .prepare('SELECT * FROM documents WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id);
  if (!row) {
    return res.status(404).json({ error: 'Không tìm thấy tài liệu.' });
  }
  return sendPrivateWithEtag(req, res, { ok: true, document: formatDocRow(row, true) }, 300);
});

router.delete('/:id', requireAuth, (req, res) => {
  const info = db
    .prepare('DELETE FROM documents WHERE id = ? AND user_id = ?')
    .run(req.params.id, req.user.id);
  if (info.changes === 0) {
    return res.status(404).json({ error: 'Không tìm thấy tài liệu để xóa.' });
  }
  res.json({ ok: true });
});

module.exports = router;
