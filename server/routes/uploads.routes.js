const express = require('express');
const multer = require('multer');
const { requireAuth } = require('../middleware/auth');
const { saveChunk, completeChunkedUpload } = require('../services/chunkUploadService');

const router = express.Router();

// Mỗi mảnh tối đa 10MB (frontend gửi 5MB/mảnh) -> luôn nằm an toàn dưới giới hạn của Cloudflare / Render / Nginx
const chunkMulter = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024,
    files: 1
  }
});

router.post('/chunk', requireAuth, (req, res) => {
  chunkMulter.single('chunk')(req, res, (err) => {
    if (err) {
      return res.status(err.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({
        error: err.code === 'LIMIT_FILE_SIZE' ? 'Mảnh tệp vượt quá kích thước cho phép (10MB).' : err.message || 'Lỗi nhận mảnh tệp.'
      });
    }
    try {
      const result = saveChunk({
        userId: req.user.id,
        uploadId: req.body?.uploadId,
        chunkIndex: req.body?.chunkIndex,
        totalChunks: req.body?.totalChunks,
        fileName: req.body?.fileName,
        totalSize: req.body?.totalSize,
        buffer: req.file?.buffer
      });
      return res.json({ ok: true, ...result });
    } catch (e) {
      return res.status(e.statusCode || 400).json({ error: e.message || 'Không thể lưu mảnh tệp.' });
    }
  });
});

router.post('/complete', requireAuth, async (req, res) => {
  try {
    const result = await completeChunkedUpload({
      userId: req.user.id,
      uploadId: req.body?.uploadId,
      totalChunks: req.body?.totalChunks,
      fileName: req.body?.fileName
    });
    return res.json({ ok: true, ...result });
  } catch (e) {
    return res.status(e.statusCode || 400).json({ error: e.message || 'Không thể ghép mảnh tệp.' });
  }
});

module.exports = router;
