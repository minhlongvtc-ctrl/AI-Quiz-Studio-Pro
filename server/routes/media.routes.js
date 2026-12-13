const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const env = require('../config/env');
const { db, newId } = require('../db/database');
const { requireAuth } = require('../middleware/auth');
const { verifyMediaToken } = require('../services/mediaAccess');

const router = express.Router();

const ALLOWED_IMAGE_MIMES = new Map([
  ['image/png', '.png'],
  ['image/jpeg', '.jpg'],
  ['image/jpg', '.jpg'],
  ['image/webp', '.webp'],
  ['image/gif', '.gif']
]);

const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_IMAGE_MIMES.has(file.mimetype)) {
      return cb(new Error('Chỉ hỗ trợ ảnh PNG, JPG, WEBP hoặc GIF (tối đa 5MB).'));
    }
    cb(null, true);
  }
});

/**
 * Đọc nhanh kích thước gốc (width x height) từ buffer PNG/JPEG/GIF (pure JS, không cần native lib)
 */
function readImageDimensions(buf, mimeType) {
  try {
    if (!Buffer.isBuffer(buf) || buf.length < 24) return { width: 0, height: 0 };

    // PNG: width at bytes 16..19, height at 20..23
    if (mimeType === 'image/png' || (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47)) {
      return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
    }

    // GIF: width at 6..7 LE, height at 8..9 LE
    if (mimeType === 'image/gif' || (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46)) {
      return { width: buf.readUInt16LE(6), height: buf.readUInt16LE(8) };
    }

    // JPEG: scan SOF0..SOF3 markers
    if (buf[0] === 0xff && buf[1] === 0xd8) {
      let offset = 2;
      while (offset + 9 < buf.length) {
        if (buf[offset] !== 0xff) break;
        const marker = buf[offset + 1];
        const segLen = buf.readUInt16BE(offset + 2);
        if (
          marker === 0xc0 ||
          marker === 0xc1 ||
          marker === 0xc2 ||
          marker === 0xc3
        ) {
          return {
            height: buf.readUInt16BE(offset + 5),
            width: buf.readUInt16BE(offset + 7)
          };
        }
        offset += 2 + segLen;
      }
    }
  } catch {
    // ignore
  }
  return { width: 0, height: 0 };
}

function hasValidImageSignature(buf, mimeType) {
  if (mimeType === 'image/png') return buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (mimeType === 'image/jpeg' || mimeType === 'image/jpg') return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  if (mimeType === 'image/gif') return buf.subarray(0, 6).toString('ascii') === 'GIF89a' || buf.subarray(0, 6).toString('ascii') === 'GIF87a';
  if (mimeType === 'image/webp') return buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP';
  return false;
}

router.post('/upload', requireAuth, (req, res) => {
  imageUpload.single('image')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message || 'Lỗi tải ảnh lên.' });
    }
    if (!req.file || !req.file.buffer) {
      return res.status(400).json({ error: 'Vui lòng chọn file ảnh.' });
    }

    try {
      const buf = req.file.buffer;
      const mimeType = req.file.mimetype;
      if (!hasValidImageSignature(buf, mimeType)) {
        return res.status(400).json({ error: 'Nội dung ảnh không hợp lệ.' });
      }
      const ext = ALLOWED_IMAGE_MIMES.get(mimeType) || '.png';
      const contentHash = crypto.createHash('sha256').update(buf).digest('hex');

      // SHA-256 dedup per user
      const existing = db
        .prepare('SELECT * FROM media_assets WHERE user_id = ? AND content_hash = ? LIMIT 1')
        .get(req.user.id, contentHash);
      if (existing) {
        const diskPath = path.join(env.MEDIA_DIR, existing.file_name);
        if (fs.existsSync(diskPath)) {
          return res.json({
            ok: true,
            cacheHit: true,
            media: {
              id: existing.id,
              url: `/api/media/${existing.id}`,
              mimeType: existing.mime_type,
              width: existing.width,
              height: existing.height
            }
          });
        }
      }

      const id = newId('img');
      const fileName = `${id}${ext}`;
      const diskPath = path.join(env.MEDIA_DIR, fileName);
      fs.writeFileSync(diskPath, buf);

      const dims = readImageDimensions(buf, mimeType);
      const now = new Date().toISOString();

      db.prepare(
        `INSERT INTO media_assets (id, user_id, file_name, mime_type, file_size, width, height, content_hash, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(id, req.user.id, fileName, mimeType, buf.length, dims.width, dims.height, contentHash, now);

      return res.status(201).json({
        ok: true,
        cacheHit: false,
        media: {
          id,
          url: `/api/media/${id}`,
          mimeType,
          width: dims.width,
          height: dims.height
        }
      });
    } catch (e) {
      console.error('Media upload error:', e);
      return res.status(500).json({ error: 'Không thể lưu hình ảnh.' });
    }
  });
});

// Phục vụ ảnh riêng tư (có X-Robots-Tag: noindex & Cache-Control: private + ETag)
router.get('/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM media_assets WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).end();
  const ownerAccess = req.user && req.user.id === row.user_id;
  const signedAccess = verifyMediaToken(row.id, req.query.token);
  if (!ownerAccess && !signedAccess) return res.status(404).end();

  const diskPath = path.join(env.MEDIA_DIR, row.file_name);
  if (!fs.existsSync(diskPath)) return res.status(404).end();

  const etag = `W/"${row.content_hash.slice(0, 16)}"`;
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
  res.setHeader('Cache-Control', 'private, max-age=86400, must-revalidate');
  res.setHeader('ETag', etag);

  if (req.get('if-none-match') === etag) {
    return res.status(304).end();
  }

  res.setHeader('Content-Type', row.mime_type);
  return res.sendFile(diskPath);
});

module.exports = router;
module.exports.readImageDimensions = readImageDimensions;
