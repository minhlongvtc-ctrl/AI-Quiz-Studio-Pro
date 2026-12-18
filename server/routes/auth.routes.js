const express = require('express');
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const env = require('../config/env');
const {
  queryOne,
  withTransaction,
  newId,
  seedDefaultTemplateQuiz
} = require('../db/database');
const {
  signToken,
  setAuthCookie,
  clearAuthCookie,
  requireAuth
} = require('../middleware/auth');
const { rateLimit } = require('../middleware/security');
const { clearAdminMfaCookie, getClientIp } = require('../services/adminSecurity');
const {
  normalizeEmail,
  isDisposableEmail,
  validateRealEmailForSignup,
  issueVerificationCredentials,
  checkResendQuota,
  maskEmail
} = require('../services/emailVerificationService');
const { sendVerificationEmail } = require('../services/mailService');
const {
  resolveEventForSignup,
  creditEventOnInstantSignupInTx,
  broadcastActiveEvent,
  verifyEmailAndCreditEvent
} = require('../services/eventService');

const router = express.Router();

// Lớp 5: Rate limit chặt riêng cho từng hành động nhạy cảm theo IP
const registerRateLimiter = rateLimit({
  windowMs: 15 * 60_000,
  max: 5,
  key: (req) => `auth_register:${getClientIp(req)}`
});

const verifyRateLimiter = rateLimit({
  windowMs: 15 * 60_000,
  max: 20,
  key: (req) => `auth_verify:${getClientIp(req)}`
});

const resendRateLimiter = rateLimit({
  windowMs: 15 * 60_000,
  max: 10,
  key: (req) => `auth_resend:${getClientIp(req)}`
});

const registerSchema = z.object({
  email: z.string().trim().email('Email không hợp lệ.').max(160),
  password: z
    .string()
    .min(8, 'Mật khẩu phải có ít nhất 8 ký tự.')
    .max(128, 'Mật khẩu tối đa 128 ký tự.'),
  fullName: z
    .string()
    .trim()
    .min(2, 'Vui lòng nhập họ tên (ít nhất 2 ký tự).')
    .max(80, 'Họ tên tối đa 80 ký tự.'),
  eventSlug: z.string().trim().max(120).optional().default(''),
  deviceHash: z.string().trim().max(128).optional().default('')
});

const loginSchema = z.object({
  email: z.string().trim().email('Email không hợp lệ.').max(160),
  password: z.string().min(1, 'Vui lòng nhập mật khẩu.').max(128)
});

const verifyEmailBodySchema = z
  .object({
    token: z.string().trim().min(20).max(256).optional(),
    email: z.string().trim().email('Email không hợp lệ.').max(160).optional(),
    otp: z
      .string()
      .trim()
      .regex(/^\d{6}$/, 'Mã OTP phải gồm đúng 6 chữ số.')
      .optional()
  })
  .refine((data) => Boolean(data.token) || Boolean(data.email && data.otp), {
    message: 'Vui lòng nhập mã OTP 6 chữ số hoặc mở liên kết kích hoạt hợp lệ.'
  });

const resendSchema = z.object({
  email: z.string().trim().email('Email không hợp lệ.').max(160)
});

function resolveRequestOrigin(req) {
  const origin = req.get('origin');
  if (origin && /^https?:\/\//i.test(origin)) return origin;
  const proto = req.secure ? 'https' : req.protocol || 'http';
  const host = req.get('host');
  return host ? `${proto}://${host}` : '';
}

/**
 * POST /api/auth/register — Chạy 5 lớp chống tài khoản ảo, tạo tài khoản (email_verified = 0, wallet_balance = 0),
 * gắn event_claims (pending_verification) nếu có sự kiện đang chạy và gửi email kích hoạt (Link + OTP 6 số).
 */
router.post('/register', registerRateLimiter, async (req, res) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res
        .status(400)
        .json({ error: parsed.error.issues[0]?.message || 'Dữ liệu đăng ký không hợp lệ.' });
    }

    const requireVerify = Boolean(env.REQUIRE_EMAIL_VERIFICATION);

    // Khi bật xác thực email: chạy đủ 3 lớp (Normalize + Disposable + DNS MX 3s)
    // Khi tạm tắt bắt buộc kích hoạt: vẫn chuẩn hóa Gmail (+alias) & chặn email rác tức thì mà không phụ thuộc mail server
    let email;
    let emailNormalized;
    if (requireVerify) {
      const checked = await validateRealEmailForSignup(parsed.data.email);
      email = checked.email;
      emailNormalized = checked.emailNormalized;
    } else {
      email = parsed.data.email.trim().toLowerCase();
      emailNormalized = normalizeEmail(email);
      if (isDisposableEmail(email) || isDisposableEmail(emailNormalized)) {
        return res.status(400).json({
          code: 'DISPOSABLE_EMAIL_BLOCKED',
          error:
            'Hệ thống không hỗ trợ đăng ký bằng dịch vụ email tạm thời / email dùng 1 lần. Vui lòng sử dụng hộp thư thật.'
        });
      }
    }

    const existing = await queryOne(
      'SELECT id, email, email_normalized, email_verified FROM users WHERE LOWER(email) = $1 OR email_normalized = $2',
      [email, emailNormalized]
    );

    if (existing) {
      if (
        requireVerify &&
        existing.email.toLowerCase() === email &&
        Number(existing.email_verified) === 0
      ) {
        return res.status(409).json({
          code: 'EMAIL_NOT_VERIFIED',
          email: existing.email,
          emailMasked: maskEmail(existing.email),
          error:
            'Email này đã đăng ký nhưng chưa kích hoạt. Vui lòng kiểm tra hộp thư để nhập mã OTP hoặc bấm gửi lại mã.'
        });
      }
      return res.status(409).json({
        error: 'Email này đã được đăng ký trên hệ thống. Vui lòng đăng nhập hoặc sử dụng hộp thư khác.'
      });
    }

    const signupIp = getClientIp(req);
    const deviceHash = String(parsed.data.deviceHash || '').slice(0, 128);

    // Xác định sự kiện khuyến mãi đang chạy & kiểm tra hạn mức IP
    const { event: eligibleEvent } = await resolveEventForSignup({
      requestedSlug: parsed.data.eventSlug,
      signupIp
    });

    const passwordHash = await bcrypt.hash(parsed.data.password, 10);
    const userId = newId('usr');
    const nowIso = new Date().toISOString();
    const role = 'user';

    // NHÁNH A: Tạm tắt bắt buộc kích hoạt email -> Kích hoạt & đăng nhập ngay lập tức
    if (!requireVerify) {
      const instantOutcome = await withTransaction(async (tx) => {
        await tx.query(
          `INSERT INTO users (
            id, email, email_normalized, password_hash, full_name, role,
            wallet_balance, free_trials_used, email_verified, email_verified_at,
            signup_ip, signup_device_hash, pending_event_id, created_at
          ) VALUES ($1, $2, $3, $4, $5, $6, 0, 0, 1, NOW(), $7, $8, $9, $10)`,
          [
            userId,
            email,
            emailNormalized,
            passwordHash,
            parsed.data.fullName,
            role,
            signupIp,
            deviceHash,
            eligibleEvent ? eligibleEvent.id : null,
            nowIso
          ]
        );

        return creditEventOnInstantSignupInTx(tx, {
          userId,
          emailNormalized,
          eventId: eligibleEvent ? eligibleEvent.id : null,
          signupIp,
          deviceHash
        });
      });

      await seedDefaultTemplateQuiz(userId);

      if (instantOutcome.quotaJustExhausted) {
        broadcastActiveEvent().catch(() => {});
      }

      const user = {
        id: userId,
        email,
        fullName: parsed.data.fullName,
        role,
        walletBalance: Number(instantOutcome.bonusCreditedVnd) || 0,
        freeTrialsUsed: 0,
        emailVerified: true,
        createdAt: nowIso
      };
      const authToken = signToken(user);
      setAuthCookie(res, authToken);

      return res.status(201).json({
        ok: true,
        requiresVerification: false,
        user,
        bonusCreditedVnd: Number(instantOutcome.bonusCreditedVnd) || 0,
        claimStatus: instantOutcome.claimStatus
      });
    }

    // NHÁNH B: Khi REQUIRE_EMAIL_VERIFICATION=true -> Giữ nguyên luồng xác thực Email OTP + Link 5 lớp
    const issued = await withTransaction(async (tx) => {
      await tx.query(
        `INSERT INTO users (
          id, email, email_normalized, password_hash, full_name, role,
          wallet_balance, free_trials_used, email_verified,
          signup_ip, signup_device_hash, pending_event_id, created_at
        ) VALUES ($1, $2, $3, $4, $5, $6, 0, 0, 0, $7, $8, $9, $10)`,
        [
          userId,
          email,
          emailNormalized,
          passwordHash,
          parsed.data.fullName,
          role,
          signupIp,
          deviceHash,
          eligibleEvent ? eligibleEvent.id : null,
          nowIso
        ]
      );

      if (eligibleEvent) {
        const claimId = newId('evclm');
        await tx.query(
          `INSERT INTO event_claims (
            id, event_id, user_id, email_normalized, reward_vnd,
            signup_ip, device_hash, status, created_at
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending_verification', NOW())`,
          [
            claimId,
            eligibleEvent.id,
            userId,
            emailNormalized,
            Number(eligibleEvent.reward_vnd) || 0,
            signupIp,
            deviceHash
          ]
        );
      }

      return issueVerificationCredentials({
        txOrDb: tx,
        userId,
        email,
        eventId: eligibleEvent ? eligibleEvent.id : null,
        sentIp: signupIp
      });
    });

    // Khởi tạo sẵn 1 bộ đề mẫu để dùng ngay sau khi kích hoạt
    await seedDefaultTemplateQuiz(userId);

    // Gửi email kích hoạt (Link + OTP 6 số)
    await sendVerificationEmail({
      to: email,
      fullName: parsed.data.fullName,
      rawToken: issued.rawToken,
      otp: issued.otp,
      rewardVnd: eligibleEvent ? Number(eligibleEvent.reward_vnd) || 0 : 0,
      eventName: eligibleEvent ? eligibleEvent.name : '',
      reqOrigin: resolveRequestOrigin(req)
    });

    return res.status(201).json({
      ok: true,
      requiresVerification: true,
      email,
      emailMasked: maskEmail(email),
      resendCooldownSec: 60,
      eventPreview: eligibleEvent
        ? {
            id: eligibleEvent.id,
            slug: eligibleEvent.slug,
            name: eligibleEvent.name,
            rewardVnd: Number(eligibleEvent.reward_vnd) || 0
          }
        : null
    });
  } catch (err) {
    if (err?.code === '23505') {
      return res.status(409).json({
        error: 'Email này đã được đăng ký trên hệ thống. Vui lòng đăng nhập.'
      });
    }
    if (err?.statusCode && err.statusCode < 500) {
      return res.status(err.statusCode).json({
        error: err.message,
        code: err.code || undefined
      });
    }
    console.error('Register error:', err?.message || err);
    return res
      .status(err?.statusCode || 500)
      .json({ error: err?.statusCode === 502 ? err.message : 'Không thể tạo tài khoản. Vui lòng thử lại.' });
  }
});

/**
 * POST /api/auth/verify-email — Kích hoạt qua OTP 6 số hoặc Token, chạy transaction cộng ví sự kiện
 * và tự động cấp JWT cookie đăng nhập.
 */
router.post('/verify-email', verifyRateLimiter, async (req, res) => {
  try {
    const parsed = verifyEmailBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return res
        .status(400)
        .json({ error: parsed.error.issues[0]?.message || 'Thông tin xác thực không hợp lệ.' });
    }

    const outcome = await verifyEmailAndCreditEvent({
      token: parsed.data.token || '',
      email: parsed.data.email || '',
      otp: parsed.data.otp || ''
    });

    const authToken = signToken(outcome.user);
    setAuthCookie(res, authToken);

    return res.json({
      ok: true,
      alreadyVerified: outcome.alreadyVerified,
      user: outcome.user,
      bonusCreditedVnd: outcome.bonusCreditedVnd,
      claimStatus: outcome.claimStatus,
      message: outcome.claimMessage
    });
  } catch (err) {
    if (err?.statusCode && err.statusCode < 500) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    console.error('Verify email POST error:', err?.message || err);
    return res.status(500).json({ error: 'Không thể xác thực email. Vui lòng thử lại.' });
  }
});

/**
 * GET /api/auth/verify-email?token=... — Hỗ trợ bấm trực tiếp link kích hoạt từ email,
 * cấp cookie đăng nhập và chuyển hướng về /dashboard?verified=1&bonus=...
 */
router.get('/verify-email', verifyRateLimiter, async (req, res) => {
  const token = String(req.query?.token || '').trim();
  if (!token || token.length < 20) {
    return res.redirect('/verify-email?error=' + encodeURIComponent('Liên kết kích hoạt không hợp lệ.'));
  }

  try {
    const outcome = await verifyEmailAndCreditEvent({ token });
    const authToken = signToken(outcome.user);
    setAuthCookie(res, authToken);

    const params = new URLSearchParams({
      verified: '1',
      bonus: String(outcome.bonusCreditedVnd || 0)
    });
    if (outcome.claimStatus) {
      params.set('claimStatus', outcome.claimStatus);
    }
    return res.redirect(`/dashboard?${params.toString()}`);
  } catch (err) {
    const msg = err?.statusCode && err.statusCode < 500
      ? err.message
      : 'Không thể xác thực liên kết kích hoạt.';
    return res.redirect('/verify-email?error=' + encodeURIComponent(msg));
  }
});

/**
 * POST /api/auth/resend-verification — Gửi lại email kích hoạt (cooldown 60s, tối đa 5 lần/ngày),
 * vô hiệu hóa token cũ.
 */
router.post('/resend-verification', resendRateLimiter, async (req, res) => {
  try {
    const parsed = resendSchema.safeParse(req.body);
    if (!parsed.success) {
      return res
        .status(400)
        .json({ error: parsed.error.issues[0]?.message || 'Email không hợp lệ.' });
    }

    const email = parsed.data.email.toLowerCase();
    const emailNormalized = normalizeEmail(email);

    const userRow = await queryOne(
      'SELECT id, email, full_name, email_verified, is_locked, pending_event_id FROM users WHERE LOWER(email) = $1 OR email_normalized = $2',
      [email, emailNormalized]
    );

    // Chống dò danh sách email nếu không tồn tại
    if (!userRow) {
      return res.json({
        ok: true,
        emailMasked: maskEmail(email),
        resendCooldownSec: 60,
        message: 'Nếu email đang chờ kích hoạt, mã xác thực mới đã được gửi đi.'
      });
    }

    if (userRow.is_locked) {
      return res.status(403).json({ error: 'Tài khoản này đang bị tạm khóa.' });
    }

    if (Number(userRow.email_verified) === 1) {
      return res.status(400).json({
        error: 'Tài khoản này đã được kích hoạt. Vui lòng đăng nhập.'
      });
    }

    await checkResendQuota(userRow.id);

    let eventName = '';
    let rewardVnd = 0;
    if (userRow.pending_event_id) {
      const ev = await queryOne(
        'SELECT id, name, reward_vnd FROM promotional_events WHERE id = $1',
        [userRow.pending_event_id]
      );
      if (ev) {
        eventName = ev.name || '';
        rewardVnd = Number(ev.reward_vnd) || 0;
      }
    }

    const issued = await issueVerificationCredentials({
      userId: userRow.id,
      email: userRow.email,
      eventId: userRow.pending_event_id || null,
      sentIp: getClientIp(req)
    });

    await sendVerificationEmail({
      to: userRow.email,
      fullName: userRow.full_name,
      rawToken: issued.rawToken,
      otp: issued.otp,
      rewardVnd,
      eventName,
      reqOrigin: resolveRequestOrigin(req)
    });

    return res.json({
      ok: true,
      emailMasked: maskEmail(userRow.email),
      resendCooldownSec: 60,
      message: 'Đã gửi mã OTP và liên kết kích hoạt mới tới hộp thư của bạn.'
    });
  } catch (err) {
    if (err?.statusCode && err.statusCode < 500) {
      return res.status(err.statusCode).json({
        error: err.message,
        retryAfterSec: err.retryAfterSec || undefined
      });
    }
    console.error('Resend verification error:', err?.message || err);
    return res.status(500).json({ error: 'Không thể gửi lại email kích hoạt. Vui lòng thử lại sau.' });
  }
});

/**
 * POST /api/auth/login — Chặn đăng nhập nếu email_verified === 0 và trả mã EMAIL_NOT_VERIFIED
 * để giao diện cho phép nhập OTP hoặc gửi lại mã ngay lập tức.
 */
router.post('/login', async (req, res) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res
        .status(400)
        .json({ error: parsed.error.issues[0]?.message || 'Dữ liệu không hợp lệ.' });
    }

    const email = parsed.data.email.toLowerCase();
    const row = await queryOne(
      `SELECT id, email, password_hash, full_name, role, wallet_balance,
              free_trials_used, email_verified, is_locked, created_at
       FROM users
       WHERE LOWER(email) = $1`,
      [email]
    );

    if (!row) {
      return res.status(401).json({ error: 'Email hoặc mật khẩu không chính xác.' });
    }
    if (row.is_locked) {
      return res.status(403).json({
        error: 'Tài khoản này đang bị tạm khóa. Vui lòng liên hệ quản trị viên.'
      });
    }

    const match = await bcrypt.compare(parsed.data.password, row.password_hash);
    if (!match) {
      return res.status(401).json({ error: 'Email hoặc mật khẩu không chính xác.' });
    }

    if (env.REQUIRE_EMAIL_VERIFICATION && Number(row.email_verified) === 0) {
      return res.status(403).json({
        error: 'Vui lòng kích hoạt email trước khi đăng nhập.',
        code: 'EMAIL_NOT_VERIFIED',
        email: row.email,
        emailMasked: maskEmail(row.email)
      });
    }

    const user = {
      id: row.id,
      email: row.email,
      fullName: row.full_name,
      role: row.role || 'user',
      walletBalance: Number(row.wallet_balance) || 0,
      freeTrialsUsed: Number(row.free_trials_used) || 0,
      emailVerified: true,
      createdAt: row.created_at
    };
    const token = signToken(user);
    setAuthCookie(res, token);

    return res.json({ ok: true, user });
  } catch (err) {
    console.error('Login error:', err?.message || err);
    return res.status(500).json({ error: 'Lỗi đăng nhập. Vui lòng thử lại.' });
  }
});

router.post('/logout', (req, res) => {
  clearAuthCookie(res);
  clearAdminMfaCookie(res);
  return res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => {
  return res.json({ ok: true, user: req.user });
});

module.exports = router;
