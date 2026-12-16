const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const env = require('../config/env');
const { ALLOWED_EXTENSIONS, hasValidFileSignature } = require('../middleware/upload');

const CHUNKS_ROOT = path.join(env.UPLOAD_DIR, 'chunks');
if (!fs.existsSync(CHUNKS_ROOT)) {
  fs.mkdirSync(CHUNKS_ROOT, { recursive: true });
}

// Cho phép biên độ 2MB so với MAX_UPLOAD_MB (VD: file Windows hiển thị "100 MB" nhưng thực tế 100.4 MB)
const MAX_UPLOAD_BYTES = (env.MAX_UPLOAD_MB + 2) * 1024 * 1024;
const TOKEN_TTL_MS = 15 * 60 * 1000; // 15 phút
const CHUNK_DIR_TTL_MS = 30 * 60 * 1000; // 30 phút

// Map<uploadToken, { userId, filePath, originalName, fileSize, ext, createdAt }>
const completedUploads = new Map();

function sanitizeUploadId(raw) {
  const cleaned = String(raw || '').replace(/[^a-zA-Z0-9_-]/g, '');
  if (cleaned.length < 8 || cleaned.length > 64) {
    throw Object.assign(new Error('Mã phiên tải lên (uploadId) không hợp lệ.'), { statusCode: 400 });
  }
  return cleaned;
}

function getChunkDir(userId, uploadId) {
  const safeUser = String(userId || '').replace(/[^a-zA-Z0-9_-]/g, '');
  const safeId = sanitizeUploadId(uploadId);
  return path.join(CHUNKS_ROOT, `${safeUser}_${safeId}`);
}

function decodeUtf8Filename(rawName) {
  let name = String(rawName || 'document');
  try {
    const decoded = Buffer.from(name, 'latin1').toString('utf8');
    if (
      !decoded.includes('\ufffd') &&
      /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(decoded)
    ) {
      name = decoded;
    }
  } catch {
    // keep rawName
  }
  return name;
}

function saveChunk({ userId, uploadId, chunkIndex, totalChunks, fileName, totalSize, buffer }) {
  const idx = Number(chunkIndex);
  const total = Number(totalChunks);
  const declaredSize = Number(totalSize || 0);

  if (!Number.isInteger(idx) || !Number.isInteger(total) || total < 1 || total > 40 || idx < 0 || idx >= total) {
    throw Object.assign(new Error('Chỉ số mảnh tệp (chunkIndex/totalChunks) không hợp lệ.'), { statusCode: 400 });
  }
  if (declaredSize > MAX_UPLOAD_BYTES) {
    throw Object.assign(
      new Error(`Tệp vượt quá dung lượng tối đa ${env.MAX_UPLOAD_MB}MB. Vui lòng chọn tệp nhỏ hơn.`),
      { statusCode: 413 }
    );
  }
  if (!buffer || !buffer.length) {
    throw Object.assign(new Error('Dữ liệu mảnh tệp trống.'), { statusCode: 400 });
  }

  const ext = path.extname(String(fileName || '')).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw Object.assign(
      new Error(
        `Định dạng ${ext || 'không xác định'} chưa được hỗ trợ. Vui lòng tải lên .pptx, .pdf, .docx, .xlsx, .xls, .csv, .md hoặc .txt.`
      ),
      { statusCode: 400 }
    );
  }

  const dir = getChunkDir(userId, uploadId);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const chunkPath = path.join(dir, `chunk_${String(idx).padStart(4, '0')}.part`);
  fs.writeFileSync(chunkPath, buffer);

  return { uploadId: sanitizeUploadId(uploadId), chunkIndex: idx, totalChunks: total };
}

function streamAppendFile(srcPath, destStream) {
  return new Promise((resolve, reject) => {
    const readStream = fs.createReadStream(srcPath);
    readStream.on('error', reject);
    readStream.on('end', resolve);
    readStream.pipe(destStream, { end: false });
  });
}

async function completeChunkedUpload({ userId, uploadId, totalChunks, fileName }) {
  const total = Number(totalChunks);
  if (!Number.isInteger(total) || total < 1 || total > 40) {
    throw Object.assign(new Error('Số lượng mảnh tệp không hợp lệ.'), { statusCode: 400 });
  }

  const originalName = decodeUtf8Filename(fileName);
  const ext = path.extname(originalName).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw Object.assign(new Error(`Định dạng ${ext || 'không xác định'} chưa được hỗ trợ.`), { statusCode: 400 });
  }

  const dir = getChunkDir(userId, uploadId);
  if (!fs.existsSync(dir)) {
    throw Object.assign(new Error('Không tìm thấy phiên tải lên. Vui lòng thử tải lại tệp.'), { statusCode: 404 });
  }

  const chunkPaths = [];
  let totalBytes = 0;
  for (let i = 0; i < total; i += 1) {
    const p = path.join(dir, `chunk_${String(i).padStart(4, '0')}.part`);
    if (!fs.existsSync(p)) {
      throw Object.assign(
        new Error(`Thiếu mảnh tệp ${i + 1}/${total}. Vui lòng tải lại tệp.`),
        { statusCode: 400 }
      );
    }
    const stat = fs.statSync(p);
    totalBytes += stat.size;
    if (totalBytes > MAX_UPLOAD_BYTES) {
      fs.rmSync(dir, { recursive: true, force: true });
      throw Object.assign(
        new Error(`Tệp vượt quá dung lượng tối đa ${env.MAX_UPLOAD_MB}MB. Vui lòng chọn tệp nhỏ hơn.`),
        { statusCode: 413 }
      );
    }
    chunkPaths.push(p);
  }

  const finalFileName = `${Date.now()}_${crypto.randomBytes(6).toString('hex')}${ext}`;
  const finalPath = path.join(env.UPLOAD_DIR, finalFileName);

  try {
    await new Promise((resolve, reject) => {
      const writeStream = fs.createWriteStream(finalPath);
      writeStream.on('error', reject);
      writeStream.on('finish', resolve);

      (async () => {
        try {
          for (const cp of chunkPaths) {
            await streamAppendFile(cp, writeStream);
          }
          writeStream.end();
        } catch (err) {
          writeStream.destroy(err);
        }
      })();
    });

    if (!hasValidFileSignature(finalPath, ext)) {
      fs.unlink(finalPath, () => {});
      throw Object.assign(new Error('Nội dung file không khớp định dạng đã chọn.'), { statusCode: 400 });
    }

    const uploadToken = `upl_${crypto.randomBytes(16).toString('hex')}`;
    completedUploads.set(uploadToken, {
      userId,
      filePath: finalPath,
      originalName,
      fileSize: totalBytes,
      ext,
      createdAt: Date.now()
    });

    return {
      uploadToken,
      fileName: originalName,
      fileSize: totalBytes
    };
  } finally {
    fs.rm(dir, { recursive: true, force: true }, () => {});
  }
}

/**
 * Lấy và tiêu thụ 1 tệp đã hoàn tất ghép mảnh (đảm bảo đúng chủ sở hữu userId).
 * Caller chịu trách nhiệm xóa filePath sau khi xử lý xong.
 */
function consumeCompletedUpload(uploadToken, userId) {
  const token = String(uploadToken || '').trim();
  if (!token) return null;
  const entry = completedUploads.get(token);
  if (!entry) {
    throw Object.assign(new Error('Phiên tải tệp đã hết hạn hoặc không tồn tại. Vui lòng tải lại tệp.'), {
      statusCode: 400
    });
  }
  if (entry.userId !== userId) {
    throw Object.assign(new Error('Bạn không có quyền sử dụng tệp tải lên này.'), { statusCode: 403 });
  }
  completedUploads.delete(token);
  if (!fs.existsSync(entry.filePath)) {
    throw Object.assign(new Error('Tệp tạm không còn tồn tại trên máy chủ. Vui lòng tải lại.'), { statusCode: 400 });
  }
  return {
    path: entry.filePath,
    originalname: entry.originalName,
    size: entry.fileSize,
    ext: entry.ext
  };
}

function cleanupExpiredUploads() {
  const now = Date.now();
  for (const [token, entry] of completedUploads.entries()) {
    if (now - entry.createdAt > TOKEN_TTL_MS) {
      completedUploads.delete(token);
      if (entry.filePath) fs.unlink(entry.filePath, () => {});
    }
  }
  try {
    if (fs.existsSync(CHUNKS_ROOT)) {
      for (const name of fs.readdirSync(CHUNKS_ROOT)) {
        const full = path.join(CHUNKS_ROOT, name);
        const stat = fs.statSync(full);
        if (now - stat.mtimeMs > CHUNK_DIR_TTL_MS) {
          fs.rm(full, { recursive: true, force: true }, () => {});
        }
      }
    }
  } catch {
    // ignore cleanup errors
  }
}

const cleanupTimer = setInterval(cleanupExpiredUploads, 10 * 60 * 1000);
if (cleanupTimer.unref) cleanupTimer.unref();

module.exports = {
  MAX_UPLOAD_BYTES,
  saveChunk,
  completeChunkedUpload,
  consumeCompletedUpload,
  decodeUtf8Filename
};
