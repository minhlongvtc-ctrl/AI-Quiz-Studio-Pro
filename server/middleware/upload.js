const multer = require('multer');
const path = require('path');
const crypto = require('crypto');
const env = require('../config/env');

const ALLOWED_EXTENSIONS = new Set([
  '.pptx',
  '.pdf',
  '.docx',
  '.xlsx',
  '.xls',
  '.csv',
  '.md',
  '.txt'
]);

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, env.UPLOAD_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    cb(null, `${Date.now()}_${crypto.randomBytes(6).toString('hex')}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: {
    fileSize: env.MAX_UPLOAD_MB * 1024 * 1024,
    files: 5
  },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return cb(
        new Error(
          `Định dạng ${ext || 'không xác định'} chưa được hỗ trợ. Vui lòng tải lên .pptx, .pdf, .docx, .xlsx, .xls, .csv, .md hoặc .txt.`
        )
      );
    }
    cb(null, true);
  }
});

module.exports = { upload, ALLOWED_EXTENSIONS };
