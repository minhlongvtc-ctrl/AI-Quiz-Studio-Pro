const multer = require('multer');
const fs = require('fs');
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

/**
 * Đọc đúng 8 byte đầu để kiểm tra chữ ký định dạng (magic bytes) mà không nạp toàn bộ file (tới 100MB) vào RAM.
 */
function hasValidFileSignature(filePath, ext) {
  let fd;
  try {
    fd = fs.openSync(filePath, 'r');
    const header = Buffer.alloc(8);
    const bytesRead = fs.readSync(fd, header, 0, 8, 0);
    if (bytesRead === 0) return false;
    if (['.docx', '.pptx', '.xlsx'].includes(ext)) return header[0] === 0x50 && header[1] === 0x4b;
    if (ext === '.pdf') return header.toString('ascii', 0, 5) === '%PDF-';
    if (ext === '.xls') return header[0] === 0xd0 && header[1] === 0xcf && header[2] === 0x11 && header[3] === 0xe0;
    return ['.csv', '.md', '.txt'].includes(ext);
  } catch {
    return false;
  } finally {
    if (fd !== undefined) {
      try {
        fs.closeSync(fd);
      } catch {
        // ignore
      }
    }
  }
}

/**
 * Chuẩn hóa lỗi upload từ Multer sang thông báo tiếng Việt thân thiện + HTTP status phù hợp.
 */
function formatUploadError(err, fallback = 'Lỗi tải lên tệp tin.') {
  if (!err) return { status: 400, message: fallback };
  if (err.code === 'LIMIT_FILE_SIZE') {
    return {
      status: 413,
      message: `Tệp vượt quá dung lượng tối đa ${env.MAX_UPLOAD_MB}MB. Vui lòng chọn tệp nhỏ hơn.`
    };
  }
  if (err.code === 'LIMIT_FILE_COUNT') {
    return {
      status: 400,
      message: 'Chỉ được tải lên tối đa 5 tệp trong mỗi lượt.'
    };
  }
  return { status: 400, message: err.message || fallback };
}

module.exports = { upload, ALLOWED_EXTENSIONS, hasValidFileSignature, formatUploadError };
