const crypto = require('crypto');
const dns = require('dns');
const { query, queryOne, newId } = require('../db/database');
const {
  normalizeEmail,
  extractEmailDomain,
  isDisposableEmail
} = require('../config/disposableDomains');

const TOKEN_TTL_MS = 15 * 60 * 1000; // 15 phút
const RESEND_COOLDOWN_MS = 60 * 1000; // 60 giây
const MAX_RESENDS_PER_DAY = 5;
const MAX_OTP_ATTEMPTS = 5;
const MX_LOOKUP_TIMEOUT_MS = 3000; // 3 giây
const MX_CACHE_TTL_MS = 10 * 60 * 1000; // Cache MX hợp lệ 10 phút

const mxCache = new Map();

function sha256Hex(input) {
  return crypto.createHash('sha256').update(String(input || '')).digest('hex');
}

function timingSafeHexEqual(hexA, hexB) {
  const a = String(hexA || '');
  const b = String(hexB || '');
  if (!a || a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

function maskEmail(rawEmail) {
  const clean = String(rawEmail || '').trim();
  const atIdx = clean.lastIndexOf('@');
  if (atIdx <= 0) return clean;
  const local = clean.slice(0, atIdx);
  const domain = clean.slice(atIdx + 1);
  if (local.length <= 2) {
    return `${local[0] || '*'}***@${domain}`;
  }
  return `${local.slice(0, 2)}***${local.slice(-1)}@${domain}`;
}

/**
 * Lớp 3: Kiểm tra bản ghi DNS MX thật của tên miền email (timeout 3 giây)
 */
async function verifyDomainHasMx(rawEmail) {
  const domain = extractEmailDomain(rawEmail);
  if (!domain || !domain.includes('.') || /[^a-z0-9.-]/i.test(domain)) {
    return { ok: false, reason: 'Định dạng tên miền email không hợp lệ.' };
  }

  const now = Date.now();
  const cached = mxCache.get(domain);
  if (cached && cached.expiresAt > now) {
    return cached.result;
  }

  let timeoutHandle = null;
  try {
    const mxPromise = dns.promises.resolveMx(domain);
    const timeoutPromise = new Promise((_, reject) => {
      timeoutHandle = setTimeout(() => {
        const err = new Error('DNS MX lookup timeout');
        err.code = 'ETIMEOUT';
        reject(err);
      }, MX_LOOKUP_TIMEOUT_MS);
    });

    const records = await Promise.race([mxPromise, timeoutPromise]);
    const validRecords = Array.isArray(records)
      ? records.filter((r) => r && typeof r.exchange === 'string' && r.exchange.replace(/\./g, '').trim().length > 0)
      : [];

    if (validRecords.length === 0) {
      const result = {
        ok: false,
        reason: 'Tên miền email này không có máy chủ nhận thư (MX). Vui lòng dùng địa chỉ email thật.'
      };
      mxCache.set(domain, { result, expiresAt: now + 60_000 });
      return result;
    }

    const result = { ok: true };
    mxCache.set(domain, { result, expiresAt: now + MX_CACHE_TTL_MS });
    return result;
  } catch {
    const result = {
      ok: false,
      reason: 'Tên miền email không tồn tại hoặc không thể nhận thư xác thực. Vui lòng kiểm tra lại email.'
    };
    mxCache.set(domain, { result, expiresAt: now + 30_000 });
    return result;
  } finally {
    if (timeoutHandle) clearTimeout(timeoutHandle);
  }
}

/**
 * Chạy kiểm tra 3 lớp đầu vào email trước khi tạo tài khoản:
 * Lớp 1 (Normalize) + Lớp 2 (Disposable blocklist) + Lớp 3 (DNS MX)
 */
async function validateRealEmailForSignup(rawEmail) {
  const email = String(rawEmail || '').trim().toLowerCase();
  const emailNormalized = normalizeEmail(email);

  if (isDisposableEmail(email) || isDisposableEmail(emailNormalized)) {
    const err = new Error(
      'Hệ thống không hỗ trợ đăng ký bằng dịch vụ email tạm thời / email dùng 1 lần. Vui lòng sử dụng hộp thư thật.'
    );
    err.statusCode = 400;
    err.code = 'DISPOSABLE_EMAIL_BLOCKED';
    throw err;
  }

  const mxCheck = await verifyDomainHasMx(email);
  if (!mxCheck.ok) {
    const err = new Error(mxCheck.reason);
    err.statusCode = 400;
    err.code = 'INVALID_EMAIL_MX';
    throw err;
  }

  return { email, emailNormalized };
}

/**
 * Lớp 4: Sinh Token kích hoạt 32-byte + OTP 6 số, chỉ lưu SHA-256 hash vào PostgreSQL.
 * Vô hiệu hóa các mã cũ chưa dùng của user trước khi phát hành mã mới.
 */
async function issueVerificationCredentials({
  txOrDb,
  userId,
  email,
  eventId = null,
  sentIp = ''
}) {
  const runner = txOrDb || { query };
  const rawToken = crypto.randomBytes(32).toString('hex');
  const otp = String(crypto.randomInt(100000, 1000000));
  const tokenHash = sha256Hex(rawToken);
  const otpHash = sha256Hex(otp);
  const expiresAt = new Date(Date.now() + TOKEN_TTL_MS).toISOString();
  const id = newId('evtkn');

  await runner.query(
    'UPDATE email_verification_tokens SET consumed_at = NOW() WHERE user_id = $1 AND consumed_at IS NULL',
    [userId]
  );

  await runner.query(
    `INSERT INTO email_verification_tokens (
      id, user_id, email, token_hash, otp_hash, event_id, expires_at, attempt_count, sent_ip, created_at
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, 0, $8, NOW())`,
    [id, userId, email, tokenHash, otpHash, eventId || null, expiresAt, String(sentIp || '')]
  );

  return {
    id,
    rawToken,
    otp,
    expiresAt
  };
}

/**
 * Kiểm tra giới hạn gửi lại mã kích hoạt (cooldown 60 giây, tối đa 5 lần / 24 giờ)
 */
async function checkResendQuota(userId) {
  const latest = await queryOne(
    `SELECT created_at FROM email_verification_tokens
     WHERE user_id = $1
     ORDER BY created_at DESC
     LIMIT 1`,
    [userId]
  );

  if (latest?.created_at) {
    const elapsedMs = Date.now() - new Date(latest.created_at).getTime();
    if (elapsedMs < RESEND_COOLDOWN_MS) {
      const waitSec = Math.max(1, Math.ceil((RESEND_COOLDOWN_MS - elapsedMs) / 1000));
      const err = new Error(`Vui lòng đợi ${waitSec} giây trước khi yêu cầu gửi lại mã kích hoạt.`);
      err.statusCode = 429;
      err.retryAfterSec = waitSec;
      throw err;
    }
  }

  const dayCountRow = await queryOne(
    `SELECT COUNT(*) AS c FROM email_verification_tokens
     WHERE user_id = $1 AND created_at >= NOW() - INTERVAL '24 hours'`,
    [userId]
  );
  const sentToday = Number(dayCountRow?.c) || 0;
  if (sentToday >= MAX_RESENDS_PER_DAY) {
    const err = new Error('Bạn đã yêu cầu gửi lại mã kích hoạt tối đa 5 lần trong 24 giờ qua. Vui lòng thử lại vào ngày mai.');
    err.statusCode = 429;
    throw err;
  }
}

module.exports = {
  TOKEN_TTL_MS,
  RESEND_COOLDOWN_MS,
  MAX_RESENDS_PER_DAY,
  MAX_OTP_ATTEMPTS,
  normalizeEmail,
  isDisposableEmail,
  verifyDomainHasMx,
  validateRealEmailForSignup,
  issueVerificationCredentials,
  checkResendQuota,
  sha256Hex,
  timingSafeHexEqual,
  maskEmail
};
