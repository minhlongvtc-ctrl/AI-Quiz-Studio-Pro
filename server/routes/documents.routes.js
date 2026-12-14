const express = require('express');
const fs = require('fs');
const crypto = require('crypto');
const { db, newId } = require('../db/database');
const { requireAuth } = require('../middleware/auth');
const { upload, hasValidFileSignature, formatUploadError } = require('../middleware/upload');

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

    const savedDocs = [];
    const errors = [];

    for (const file of files) {
      try {
        // Fix UTF-8 filenames from multer (latin1 -> utf8 when needed)
        let originalName = file.originalname || 'document';
        try {
          const decoded = Buffer.from(originalName, 'latin1').toString('utf8');
          if (!decoded.includes('\ufffd') && /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(decoded)) {
            originalName = decoded;
          }
        } catch {
          // keep originalName
        }

        // Kiểm tra chữ ký file (8 byte đầu) & tính SHA-256 theo luồng (stream) để không ngốn RAM với file tới 100MB
        const ext = String(file.originalname || '').slice(String(file.originalname || '').lastIndexOf('.')).toLowerCase();
        if (!hasValidFileSignature(file.path, ext)) throw new Error('Nội dung file không khớp định dạng đã chọn.');
        const contentHash = await hashFileSha256(file.path);

        const cachedRow = db
          .prepare('SELECT * FROM documents WHERE user_id = ? AND content_hash = ? LIMIT 1')
          .get(req.user.id, contentHash);

        if (cachedRow) {
          savedDocs.push(formatDocRow(cachedRow, true, true));
          continue;
        }

        const parsed = await parseDocumentFile(file.path, originalName);
        const id = newId('doc');
        const now = new Date().toISOString();

        db.prepare(
          `INSERT INTO documents (id, user_id, original_name, file_type, file_size, unit_count, unit_label, extracted_markdown, summary_markdown, outline_json, char_count, content_hash, ai_summarized, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
        ).run(
          id,
          req.user.id,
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
          now
        );

        const row = db.prepare('SELECT * FROM documents WHERE id = ?').get(id);
        savedDocs.push(formatDocRow(row, true, false));
      } catch (err) {
        errors.push({ file: file.originalname, error: 'Không thể xử lý file.' });
      } finally {
        // Remove temp uploaded file to keep disk clean
        fs.unlink(file.path, () => {});
      }
    }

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
