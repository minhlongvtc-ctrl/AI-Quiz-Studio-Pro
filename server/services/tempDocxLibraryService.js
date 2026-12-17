const fs = require('fs');
const { query, queryOne, queryAll, newId } = require('../db/database');

const TTL_HOURS = 24;
const TTL_MS = TTL_HOURS * 60 * 60 * 1000;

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
 * Xóa mọi file .docx đã quá hạn 24 giờ khỏi PostgreSQL (không còn phụ thuộc ổ đĩa tạm)
 */
async function cleanupExpiredTempDocxFiles(nowDate = new Date()) {
  const nowIso = nowDate.toISOString();
  const res = await query('DELETE FROM saved_image_exam_files WHERE expires_at <= $1', [nowIso]);
  return Number(res.rowCount) || 0;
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
 * Lưu file .docx tạm thời cho người dùng trong đúng 24 giờ trực tiếp vào PostgreSQL (BYTEA)
 */
async function saveTempDocxFile({
  userId,
  title,
  docxBuffer,
  pageCount = 1,
  questionCount = 0,
  includeAnswers = true,
  ttlMs = TTL_MS
}) {
  await cleanupExpiredTempDocxFiles();
  const id = newId('doc24');
  const fileName = sanitizeSafeDownloadName(title, includeAnswers);
  const buf = Buffer.isBuffer(docxBuffer) ? docxBuffer : Buffer.from(docxBuffer || '');

  const now = Date.now();
  const createdAt = new Date(now).toISOString();
  const expiresAt = new Date(now + Math.max(1000, Number(ttlMs) || TTL_MS)).toISOString();

  await query(
    `INSERT INTO saved_image_exam_files (
      id, user_id, title, file_name, file_path, file_data, file_size, page_count, question_count, include_answers, created_at, expires_at
    ) VALUES ($1, $2, $3, $4, '', $5, $6, $7, $8, $9, $10, $11)`,
    [
      id,
      userId,
      String(title || 'Đề thi số hóa từ ảnh').trim(),
      fileName,
      buf,
      buf.length,
      Math.max(1, Number(pageCount) || 1),
      Math.max(0, Number(questionCount) || 0),
      includeAnswers ? 1 : 0,
      createdAt,
      expiresAt
    ]
  );

  const row = await queryOne(
    `SELECT id, user_id, title, file_name, file_size, page_count, question_count, include_answers, created_at, expires_at
     FROM saved_image_exam_files WHERE id = $1`,
    [id]
  );
  return formatSavedFileRow(row, now);
}

async function listUserTempDocxFiles(userId) {
  await cleanupExpiredTempDocxFiles();
  const nowIso = new Date().toISOString();
  const rows = await queryAll(
    `SELECT id, user_id, title, file_name, file_size, page_count, question_count, include_answers, created_at, expires_at
     FROM saved_image_exam_files
     WHERE user_id = $1 AND expires_at > $2
     ORDER BY created_at DESC`,
    [userId, nowIso]
  );
  const nowMs = Date.now();
  return rows.map((r) => formatSavedFileRow(r, nowMs));
}

async function getUserTempDocxFile(userId, fileId) {
  await cleanupExpiredTempDocxFiles();
  const row = await queryOne(
    'SELECT * FROM saved_image_exam_files WHERE id = $1 AND user_id = $2',
    [fileId, userId]
  );
  if (!row) return null;
  if (Date.parse(row.expires_at) <= Date.now()) {
    await cleanupExpiredTempDocxFiles();
    return null;
  }

  let buffer = row.file_data ? Buffer.from(row.file_data) : null;
  if ((!buffer || buffer.length === 0) && row.file_path && fs.existsSync(row.file_path)) {
    buffer = fs.readFileSync(row.file_path);
  }
  if (!buffer || buffer.length === 0) {
    await query('DELETE FROM saved_image_exam_files WHERE id = $1', [row.id]);
    return null;
  }

  return {
    meta: formatSavedFileRow(row),
    buffer
  };
}

async function deleteUserTempDocxFile(userId, fileId) {
  const res = await query(
    'DELETE FROM saved_image_exam_files WHERE id = $1 AND user_id = $2',
    [fileId, userId]
  );
  return Number(res.rowCount) > 0;
}

// Chạy dọn dẹp file quá 24h mỗi 15 phút (chỉ chạy sau khi DB đã khởi tạo)
const cleanupTimer = setInterval(() => {
  cleanupExpiredTempDocxFiles().catch(() => {});
}, 15 * 60 * 1000);
if (typeof cleanupTimer.unref === 'function') {
  cleanupTimer.unref();
}

module.exports = {
  TTL_HOURS,
  TTL_MS,
  cleanupExpiredTempDocxFiles,
  saveTempDocxFile,
  listUserTempDocxFiles,
  getUserTempDocxFile,
  deleteUserTempDocxFile
};
