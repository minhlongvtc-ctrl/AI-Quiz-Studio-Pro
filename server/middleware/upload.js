const multer = require('multer');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const env = require('../config/env');

const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

const ALLOWED_EXTENSIONS = new Set([
  '.pptx',
  '.pdf',
  '.docx',
  '.xlsx',
  '.xls',
  '.csv',
  '.md',
  '.txt',
  ...IMAGE_EXTENSIONS
]);

function isImageExtension(ext) {
  return IMAGE_EXTENSIONS.has(String(ext || '').toLowerCase());
}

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
    // Cho phép biên độ +2MB cho sai số làm tròn dung lượng 100MB giữa HĐH (decimal MB vs binary MiB)
    fileSize: (env.MAX_UPLOAD_MB + 2) * 1024 * 1024,
    files: 5
  },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return cb(
        new Error(
          `Định dạng ${ext || 'không xác định'} chưa được hỗ trợ. Vui lòng tải lên .pptx, .pdf, .docx, .xlsx, .xls, .csv, .md, .txt hoặc ảnh .jpg, .jpeg, .png, .webp.`
        )
      );
    }
    cb(null, true);
  }
});

// Upload nhiều ảnh chụp (tối đa 100 trang ảnh + tối đa 10 file đáp án đi kèm)
const uploadManyMedia = multer({
  storage,
  limits: {
    fileSize: 25 * 1024 * 1024, // 25MB/file ảnh hoặc file đáp án
    files: 110
  },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return cb(
        new Error(
          `Định dạng ${ext || 'không xác định'} chưa được hỗ trợ. Chỉ chấp nhận ảnh (.jpg, .jpeg, .png, .webp) hoặc tài liệu (.docx, .pdf, .xlsx, .xls, .csv, .txt, .md, .pptx).`
        )
      );
    }
    cb(null, true);
  }
});

/**
 * Đọc đúng 12 byte đầu để kiểm tra chữ ký định dạng (magic bytes) mà không nạp toàn bộ file vào RAM.
 */
function hasValidFileSignature(filePath, ext) {
  let fd;
  try {
    fd = fs.openSync(filePath, 'r');
    const header = Buffer.alloc(12);
    const bytesRead = fs.readSync(fd, header, 0, 12, 0);
    if (bytesRead === 0) return false;
    const lowerExt = String(ext || '').toLowerCase();
    if (['.docx', '.pptx', '.xlsx'].includes(lowerExt)) return header[0] === 0x50 && header[1] === 0x4b;
    if (lowerExt === '.pdf') return header.toString('ascii', 0, 5) === '%PDF-';
    if (lowerExt === '.xls') return header[0] === 0xd0 && header[1] === 0xcf && header[2] === 0x11 && header[3] === 0xe0;
    if (lowerExt === '.jpg' || lowerExt === '.jpeg') {
      return bytesRead >= 3 && header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
    }
    if (lowerExt === '.png') {
      return (
        bytesRead >= 8 &&
        header[0] === 0x89 &&
        header[1] === 0x50 &&
        header[2] === 0x4e &&
        header[3] === 0x47 &&
        header[4] === 0x0d &&
        header[5] === 0x0a &&
        header[6] === 0x1a &&
        header[7] === 0x0a
      );
    }
    if (lowerExt === '.webp') {
      return (
        bytesRead >= 12 &&
        header.toString('ascii', 0, 4) === 'RIFF' &&
        header.toString('ascii', 8, 12) === 'WEBP'
      );
    }
    return ['.csv', '.md', '.txt'].includes(lowerExt);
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
      message: `Tệp vượt quá dung lượng cho phép. Vui lòng chọn tệp nhỏ hơn.`
    };
  }
  if (err.code === 'LIMIT_FILE_COUNT') {
    return {
      status: 400,
      message: 'Số lượng tệp vượt quá giới hạn cho phép trong mỗi lượt.'
    };
  }
  return { status: 400, message: err.message || fallback };
}

module.exports = {
  upload,
  uploadManyMedia,
  IMAGE_EXTENSIONS,
  ALLOWED_EXTENSIONS,
  isImageExtension,
  hasValidFileSignature,
  formatUploadError
};
