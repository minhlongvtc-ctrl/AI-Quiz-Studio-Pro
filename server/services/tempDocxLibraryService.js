const fs = require('fs');
const path = require('path');
const env = require('../config/env');
const { db, newId } = require('../db/database');

const TEMP_DOCX_DIR = path.join(env.DATA_DIR, 'temp_exams');
const TTL_HOURS = 24;
const TTL_MS = TTL_HOURS * 60 * 60 * 1000;

if (!fs.existsSync(TEMP_DOCX_DIR)) {
  fs.mkdirSync(TEMP_DOCX_DIR, { recursive: true });
}

function sanitizeSafeDownloadName(title, includeAnswers = true) {
  const base =
    String(title || 'De_Thi_So_Hoa')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 64) || 'De_Thi_So_Hoa';
  return `${base}${includeAnswers ? '_KemDapAn' : ''}.docx`;
}

/**
 * Xóa mọi file .docx đã quá hạn 24 giờ khỏi cả ổ đĩa và cơ sở dữ liệu
 */
function cleanupExpiredTempDocxFiles(nowDate = new Date()) {
  const nowIso = nowDate.toISOString();
  const expired = db
    .prepare('SELECT id, file_path FROM saved_image_exam_files WHERE expires_at <= ?')
    .all(nowIso);

  for (const row of expired) {
    if (row.file_path && fs.existsSync(row.file_path)) {
      try {
        fs.unlinkSync(row.file_path);
      } catch {
        // ignore unlink error
      }
    }
  }

  if (expired.length > 0) {
    db.prepare('DELETE FROM saved_image_exam_files WHERE expires_at <= ?').run(nowIso);
  }
  return expired.length;
}

function formatSavedFileRow(row, nowMs = Date.now()) {
  const createdMs = Date.parse(row.created_at) || nowMs;
  const expiresMs = Date.parse(row.expires_at) || createdMs + TTL_MS;
  const remainingMs = Math.max(0, expiresMs - nowMs);
  return {
    id: row.id,
    title: row.title,
    fileName: row.file_name,
    fileSize: Number(row.file_size) || 0,
    pageCount: Number(row.page_count) || 1,
    questionCount: Number(row.question_count) || 0,
    includeAnswers: Boolean(row.include_answers),
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    remainingMs,
    totalLifetimeMs: TTL_MS
  };
}

/**
 * Lưu file .docx tạm thời cho người dùng trong đúng 24 giờ
 */
function saveTempDocxFile({
  userId,
  title,
  docxBuffer,
  pageCount = 1,
  questionCount = 0,
  includeAnswers = true,
  ttlMs = TTL_MS
}) {
  cleanupExpiredTempDocxFiles();
  const id = newId('doc24');
  const fileName = sanitizeSafeDownloadName(title, includeAnswers);
  const filePath = path.join(TEMP_DOCX_DIR, `${id}.docx`);

  fs.writeFileSync(filePath, docxBuffer);

  const now = Date.now();
  const createdAt = new Date(now).toISOString();
  const expiresAt = new Date(now + Math.max(1000, Number(ttlMs) || TTL_MS)).toISOString();

  db.prepare(
    `INSERT INTO saved_image_exam_files (
      id, user_id, title, file_name, file_path, file_size, page_count, question_count, include_answers, created_at, expires_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    userId,
    String(title || 'Đề thi số hóa từ ảnh').trim(),
    fileName,
    filePath,
    docxBuffer.length,
    Math.max(1, Number(pageCount) || 1),
    Math.max(0, Number(questionCount) || 0),
    includeAnswers ? 1 : 0,
    createdAt,
    expiresAt
  );

  const row = db.prepare('SELECT * FROM saved_image_exam_files WHERE id = ?').get(id);
  return formatSavedFileRow(row, now);
}

function listUserTempDocxFiles(userId) {
  cleanupExpiredTempDocxFiles();
  const nowIso = new Date().toISOString();
  const rows = db
    .prepare(
      `SELECT * FROM saved_image_exam_files
       WHERE user_id = ? AND expires_at > ?
       ORDER BY created_at DESC`
    )
    .all(userId, nowIso);
  const nowMs = Date.now();
  return rows.map((r) => formatSavedFileRow(r, nowMs));
}

function getUserTempDocxFile(userId, fileId) {
  cleanupExpiredTempDocxFiles();
  const row = db
    .prepare('SELECT * FROM saved_image_exam_files WHERE id = ? AND user_id = ?')
    .get(fileId, userId);
  if (!row) return null;
  if (Date.parse(row.expires_at) <= Date.now()) {
    cleanupExpiredTempDocxFiles();
    return null;
  }
  if (!row.file_path || !fs.existsSync(row.file_path)) {
    db.prepare('DELETE FROM saved_image_exam_files WHERE id = ?').run(row.id);
    return null;
  }
  return {
    meta: formatSavedFileRow(row),
    filePath: row.file_path
  };
}

function deleteUserTempDocxFile(userId, fileId) {
  const row = db
    .prepare('SELECT id, file_path FROM saved_image_exam_files WHERE id = ? AND user_id = ?')
    .get(fileId, userId);
  if (!row) return false;
  if (row.file_path && fs.existsSync(row.file_path)) {
    try {
      fs.unlinkSync(row.file_path);
    } catch {
      // ignore
    }
  }
  db.prepare('DELETE FROM saved_image_exam_files WHERE id = ? AND user_id = ?').run(fileId, userId);
  return true;
}

// Chạy dọn dẹp file quá 24h mỗi 15 phút (unref để không chặn tắt tiến trình)
const cleanupTimer = setInterval(() => {
  try {
    cleanupExpiredTempDocxFiles();
  } catch {
    // ignore background cleanup error
  }
}, 15 * 60 * 1000);
if (typeof cleanupTimer.unref === 'function') {
  cleanupTimer.unref();
}

module.exports = {
  TTL_HOURS,
  TTL_MS,
  TEMP_DOCX_DIR,
  cleanupExpiredTempDocxFiles,
  saveTempDocxFile,
  listUserTempDocxFiles,
  getUserTempDocxFile,
  deleteUserTempDocxFile
};
