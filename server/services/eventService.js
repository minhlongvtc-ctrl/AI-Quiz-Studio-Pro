const env = require('../config/env');
const { query, queryOne, queryAll, withTransaction, newId } = require('../db/database');
const billing = require('./billingService');
const {
  sanitizeCustomHtml,
  sanitizeCustomCss,
  sanitizeCsvCell
} = require('./popupSanitizer');
const {
  MAX_OTP_ATTEMPTS,
  normalizeEmail,
  sha256Hex,
  timingSafeHexEqual
} = require('./emailVerificationService');

// Quản lý kênh SSE public (/api/events/active/stream) kèm giới hạn kết nối theo IP
const MAX_SSE_PER_IP = 8;
const sseClients = new Set(); // Set<{ res, ip }>
const sseCountByIp = new Map();
let lastBroadcastSignature = null;
let scheduleWatcherTimer = null;

const DEFAULT_POPUP_CONFIG = {
  badgeText: 'Chương trình Trải nghiệm',
  headline: 'Nhận ngay 50.000đ Ví & 3 lượt tạo đề AI miễn phí',
  description:
    'Đăng ký bằng email thật và kích hoạt trong 1 phút để hệ thống tự động cộng 50.000đ vào ví cùng 3 lượt tạo đề trải nghiệm.',
  ctaLabel: 'Đăng ký nhận ưu đãi',
  ctaColor: '#0D9488',
  trustItems: ['Cộng ví tự động', '3 cấp TH–THCS–THPT', 'Xuất Word chuẩn'],
  illustrationPreset: 'wallet_gift_3d',
  imageUrl: ''
};

function sanitizePopupConfig(rawConfig) {
  const src = rawConfig && typeof rawConfig === 'object' ? rawConfig : {};
  const validCtaColors = /^#[0-9a-fA-F]{6}$/;
  const validPresets = ['wallet_gift_3d', 'exam_studio_pack', 'live_qr_trophy'];

  let imageUrl = String(src.imageUrl || '').trim().slice(0, 500);
  if (imageUrl && !/^(\/api\/media\/|\/|https:\/\/)/i.test(imageUrl)) {
    imageUrl = '';
  }

  const rawTrust = Array.isArray(src.trustItems) ? src.trustItems : DEFAULT_POPUP_CONFIG.trustItems;
  const trustItems = rawTrust
    .map((item) => String(item || '').trim().slice(0, 60))
    .filter(Boolean)
    .slice(0, 4);

  return {
    badgeText: String(src.badgeText ?? DEFAULT_POPUP_CONFIG.badgeText).trim().slice(0, 80),
    headline: String(src.headline ?? DEFAULT_POPUP_CONFIG.headline).trim().slice(0, 180) || DEFAULT_POPUP_CONFIG.headline,
    description: String(src.description ?? DEFAULT_POPUP_CONFIG.description).trim().slice(0, 360),
    ctaLabel: String(src.ctaLabel ?? DEFAULT_POPUP_CONFIG.ctaLabel).trim().slice(0, 60) || DEFAULT_POPUP_CONFIG.ctaLabel,
    ctaColor: validCtaColors.test(String(src.ctaColor || '').trim())
      ? String(src.ctaColor).trim()
      : DEFAULT_POPUP_CONFIG.ctaColor,
    trustItems: trustItems.length ? trustItems : DEFAULT_POPUP_CONFIG.trustItems,
    illustrationPreset: validPresets.includes(src.illustrationPreset)
      ? src.illustrationPreset
      : 'wallet_gift_3d',
    imageUrl
  };
}

function formatPublicEvent(row) {
  if (!row) return null;
  const popupConfig = sanitizePopupConfig(row.popup_config_json);
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    rewardVnd: Number(row.reward_vnd) || 0,
    requireEmailVerification: Boolean(env.REQUIRE_EMAIL_VERIFICATION),
    showFrequency: row.show_frequency || 'once_per_day',
    popupMode: row.popup_mode === 'custom_code' ? 'custom_code' : 'template',
    popupConfig,
    sanitizedCustomHtml:
      row.popup_mode === 'custom_code' ? sanitizeCustomHtml(row.custom_html || '') : '',
    sanitizedCustomCss:
      row.popup_mode === 'custom_code' ? sanitizeCustomCss(row.custom_css || '') : '',
    version: Number(row.version) || 1
  };
}

function computeEffectiveStatus(row, nowMs = Date.now()) {
  if (!Number(row.is_enabled)) return 'disabled';
  const maxClaims = row.max_claims === null || row.max_claims === undefined ? null : Number(row.max_claims);
  const claimedCount = Number(row.claimed_count) || 0;
  if (maxClaims !== null && claimedCount >= maxClaims) return 'ended';

  if (row.schedule_mode === 'scheduled') {
    const startMs = row.start_at ? new Date(row.start_at).getTime() : null;
    const endMs = row.end_at ? new Date(row.end_at).getTime() : null;
    if (endMs !== null && !Number.isNaN(endMs) && nowMs > endMs) return 'ended';
    if (startMs !== null && !Number.isNaN(startMs) && nowMs < startMs) return 'scheduled';
  }
  return 'live';
}

function formatAdminEventRow(row) {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description || '',
    isEnabled: Boolean(Number(row.is_enabled)),
    scheduleMode: row.schedule_mode || 'manual',
    startAt: row.start_at ? new Date(row.start_at).toISOString() : null,
    endAt: row.end_at ? new Date(row.end_at).toISOString() : null,
    priority: Number(row.priority) || 10,
    rewardVnd: Number(row.reward_vnd) || 0,
    ledgerNote: row.ledger_note || 'Tặng chương trình testing app',
    maxClaims: row.max_claims === null || row.max_claims === undefined ? null : Number(row.max_claims),
    claimedCount: Number(row.claimed_count) || 0,
    pendingCount: Number(row.pending_count) || 0,
    totalRewardVnd: Number(row.total_reward_vnd) || 0,
    maxClaimsPerIp: Number(row.max_claims_per_ip) || 3,
    applyToDirectSignup: Boolean(Number(row.apply_to_direct_signup)),
    showFrequency: row.show_frequency || 'once_per_day',
    popupMode: row.popup_mode === 'custom_code' ? 'custom_code' : 'template',
    popupConfig: sanitizePopupConfig(row.popup_config_json),
    customHtml: row.custom_html || '',
    customCss: row.custom_css || '',
    version: Number(row.version) || 1,
    effectiveStatus: computeEffectiveStatus(row),
    createdBy: row.created_by || 'admin',
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

/**
 * Truy vấn sự kiện đang hoạt động có priority cao nhất theo đồng hồ PostgreSQL NOW()
 */
async function getActiveEventRow() {
  return queryOne(
    `SELECT *
     FROM promotional_events
     WHERE is_enabled = 1
       AND (
         schedule_mode = 'manual'
         OR (
           schedule_mode = 'scheduled'
           AND (start_at IS NULL OR start_at <= NOW())
           AND (end_at IS NULL OR end_at >= NOW())
         )
       )
       AND (max_claims IS NULL OR claimed_count < max_claims)
     ORDER BY priority DESC, updated_at DESC
     LIMIT 1`
  );
}

async function getActivePublicEvent() {
  const row = await getActiveEventRow();
  return formatPublicEvent(row);
}

function buildSignature(pubEvent) {
  if (!pubEvent) return 'none';
  return `${pubEvent.id}:v${pubEvent.version}:${pubEvent.rewardVnd}`;
}

async function broadcastActiveEvent() {
  try {
    const activeEvent = await getActivePublicEvent();
    lastBroadcastSignature = buildSignature(activeEvent);
    const payload = `event: events_updated\ndata: ${JSON.stringify({
      ok: true,
      activeEvent,
      requireEmailVerification: Boolean(env.REQUIRE_EMAIL_VERIFICATION)
    })}\n\n`;
    for (const entry of sseClients) {
      try {
        entry.res.write(payload);
      } catch {
        unregisterSseClient(entry);
      }
    }
  } catch (err) {
    console.error('[EventService SSE Broadcast Error]', err?.message || err);
  }
}

function registerSseClient(res, ip) {
  const cleanIp = String(ip || 'unknown');
  const currentCount = sseCountByIp.get(cleanIp) || 0;
  if (currentCount >= MAX_SSE_PER_IP) {
    return null;
  }
  const entry = { res, ip: cleanIp };
  sseClients.add(entry);
  sseCountByIp.set(cleanIp, currentCount + 1);
  ensureScheduleWatcher();
  return entry;
}

function unregisterSseClient(entry) {
  if (!entry || !sseClients.has(entry)) return;
  sseClients.delete(entry);
  const prev = sseCountByIp.get(entry.ip) || 1;
  if (prev <= 1) {
    sseCountByIp.delete(entry.ip);
  } else {
    sseCountByIp.set(entry.ip, prev - 1);
  }
}

/**
 * Tự động phát hiện thời điểm sự kiện scheduled bắt đầu hoặc hết hạn (end_at < NOW())
 * để ẩn/hiện Popup tức thì qua SSE mà không cần cron bên ngoài.
 */
function ensureScheduleWatcher() {
  if (scheduleWatcherTimer) return;
  scheduleWatcherTimer = setInterval(async () => {
    if (sseClients.size === 0) return;
    try {
      const activeEvent = await getActivePublicEvent();
      const sig = buildSignature(activeEvent);
      if (lastBroadcastSignature !== null && sig !== lastBroadcastSignature) {
        await broadcastActiveEvent();
      } else if (lastBroadcastSignature === null) {
        lastBroadcastSignature = sig;
      }
    } catch {
      // ignore transient DB check error
    }
  }, 15_000);
  if (typeof scheduleWatcherTimer.unref === 'function') {
    scheduleWatcherTimer.unref();
  }
}

/**
 * Xác định sự kiện hợp lệ để gắn pending_verification khi người dùng đăng ký tài khoản mới
 */
async function resolveEventForSignup({ requestedSlug = '', signupIp = '' }) {
  let eventRow = null;
  const cleanSlug = String(requestedSlug || '').trim().toLowerCase();

  if (cleanSlug) {
    eventRow = await queryOne(
      `SELECT *
       FROM promotional_events
       WHERE slug = $1
         AND is_enabled = 1
         AND (
           schedule_mode = 'manual'
           OR (
             schedule_mode = 'scheduled'
             AND (start_at IS NULL OR start_at <= NOW())
             AND (end_at IS NULL OR end_at >= NOW())
           )
         )
         AND (max_claims IS NULL OR claimed_count < max_claims)
       LIMIT 1`,
      [cleanSlug]
    );
  }

  if (!eventRow) {
    eventRow = await queryOne(
      `SELECT *
       FROM promotional_events
       WHERE is_enabled = 1
         AND apply_to_direct_signup = 1
         AND (
           schedule_mode = 'manual'
           OR (
             schedule_mode = 'scheduled'
             AND (start_at IS NULL OR start_at <= NOW())
             AND (end_at IS NULL OR end_at >= NOW())
           )
         )
         AND (max_claims IS NULL OR claimed_count < max_claims)
       ORDER BY priority DESC, updated_at DESC
       LIMIT 1`
    );
  }

  if (!eventRow) {
    return { event: null, ipAllowed: true };
  }

  const maxPerIp = Number(eventRow.max_claims_per_ip) || 0;
  if (signupIp && maxPerIp > 0) {
    const ipRow = await queryOne(
      `SELECT COUNT(*) AS c
       FROM event_claims
       WHERE event_id = $1 AND signup_ip = $2 AND status = 'credited'`,
      [eventRow.id, signupIp]
    );
    if ((Number(ipRow?.c) || 0) >= maxPerIp) {
      return { event: null, ipAllowed: false };
    }
  }

  return { event: eventRow, ipAllowed: true };
}

/**
 * Cộng thưởng ví sự kiện ngay lập tức trong cùng transaction đăng ký
 * khi chế độ REQUIRE_EMAIL_VERIFICATION đang tạm tắt (false).
 * Vẫn khóa dòng FOR UPDATE, kiểm tra hạn mức max_claims & max_claims_per_ip và ghi wallet_ledger chuẩn.
 */
async function creditEventOnInstantSignupInTx(
  tx,
  { userId, emailNormalized, eventId, signupIp = '', deviceHash = '' }
) {
  if (!eventId) {
    return { bonusCreditedVnd: 0, claimStatus: 'none', quotaJustExhausted: false };
  }

  const ev = await tx.queryOne(
    `SELECT *,
       (
         is_enabled = 1
         AND (
           schedule_mode = 'manual'
           OR (
             schedule_mode = 'scheduled'
             AND (start_at IS NULL OR start_at <= NOW())
             AND (end_at IS NULL OR end_at >= NOW())
           )
         )
       ) AS is_currently_live
     FROM promotional_events
     WHERE id = $1
     FOR UPDATE`,
    [eventId]
  );

  if (!ev || !ev.is_currently_live) {
    return { bonusCreditedVnd: 0, claimStatus: 'event_ended', quotaJustExhausted: false };
  }

  if (ev.max_claims !== null && Number(ev.claimed_count) >= Number(ev.max_claims)) {
    return { bonusCreditedVnd: 0, claimStatus: 'expired_quota', quotaJustExhausted: false };
  }

  const maxPerIp = Number(ev.max_claims_per_ip) || 0;
  if (signupIp && maxPerIp > 0) {
    const ipCountRow = await tx.queryOne(
      `SELECT COUNT(*) AS c
       FROM event_claims
       WHERE event_id = $1 AND signup_ip = $2 AND status = 'credited'`,
      [ev.id, signupIp]
    );
    if ((Number(ipCountRow?.c) || 0) >= maxPerIp) {
      return { bonusCreditedVnd: 0, claimStatus: 'rejected_ip_limit', quotaJustExhausted: false };
    }
  }

  const rewardVnd = Math.max(0, Number(ev.reward_vnd) || 0);
  if (rewardVnd <= 0) {
    return { bonusCreditedVnd: 0, claimStatus: 'none', quotaJustExhausted: false };
  }

  const userRow = await tx.queryOne('SELECT id, wallet_balance FROM users WHERE id = $1 FOR UPDATE', [
    userId
  ]);
  const balanceBefore = Number(userRow?.wallet_balance) || 0;
  const balanceAfter = balanceBefore + rewardVnd;
  const ledgerId = newId('ldg');
  const claimId = newId('evclm');
  const nowIso = new Date().toISOString();
  const ledgerNote = String(ev.ledger_note || 'Tặng chương trình testing app').trim();

  await tx.query('UPDATE users SET wallet_balance = $1 WHERE id = $2', [balanceAfter, userId]);

  await tx.query(
    `INSERT INTO wallet_ledger (
      id, user_id, order_id, type, amount_vnd, balance_before, balance_after,
      reference_type, reference_id, note, actor_id, created_at
    ) VALUES ($1, $2, NULL, 'event_bonus', $3, $4, $5, 'promotional_event', $6, $7, 'system', $8)`,
    [ledgerId, userId, rewardVnd, balanceBefore, balanceAfter, ev.id, ledgerNote, nowIso]
  );

  await tx.query(
    `INSERT INTO event_claims (
      id, event_id, user_id, email_normalized, reward_vnd, ledger_id,
      signup_ip, device_hash, status, created_at, credited_at
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'credited', NOW(), NOW())`,
    [
      claimId,
      ev.id,
      userId,
      emailNormalized,
      rewardVnd,
      ledgerId,
      String(signupIp || ''),
      String(deviceHash || '')
    ]
  );

  await tx.query(
    `UPDATE promotional_events
     SET claimed_count = claimed_count + 1,
         updated_at = NOW()
     WHERE id = $1`,
    [ev.id]
  );

  const quotaJustExhausted =
    ev.max_claims !== null && Number(ev.claimed_count) + 1 >= Number(ev.max_claims);

  return {
    bonusCreditedVnd: rewardVnd,
    claimStatus: 'credited',
    quotaJustExhausted
  };
}

/**
 * Xác thực Email (qua Link Token hoặc Email + OTP 6 số) và tự động cộng thưởng ví
 * trong 1 Transaction PostgreSQL nguyên tử (FOR UPDATE chống race condition 100%).
 */
async function verifyEmailAndCreditEvent({ token = '', email = '', otp = '' }) {
  const cleanToken = String(token || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanOtp = String(otp || '').trim();

  if (!cleanToken && (!cleanEmail || !cleanOtp)) {
    const err = new Error('Thiếu mã xác thực hoặc liên kết kích hoạt.');
    err.statusCode = 400;
    throw err;
  }

  let quotaJustExhausted = false;

  const txOutcome = await withTransaction(async (tx) => {
    let userRow = null;
    let tokenRow = null;

    if (cleanToken) {
      const tokenHash = sha256Hex(cleanToken);
      tokenRow = await tx.queryOne(
        'SELECT * FROM email_verification_tokens WHERE token_hash = $1 FOR UPDATE',
        [tokenHash]
      );
      if (!tokenRow) {
        return { errorStatus: 400, errorMessage: 'Liên kết kích hoạt không hợp lệ hoặc không tồn tại.' };
      }

      userRow = await tx.queryOne('SELECT * FROM users WHERE id = $1 FOR UPDATE', [tokenRow.user_id]);
      if (!userRow) {
        return { errorStatus: 404, errorMessage: 'Không tìm thấy tài khoản người dùng.' };
      }

      if (Number(userRow.email_verified) === 1 && tokenRow.consumed_at) {
        return {
          alreadyVerified: true,
          user: userRow,
          bonusCreditedVnd: 0,
          claimStatus: 'already_verified',
          claimMessage: 'Tài khoản của bạn đã được kích hoạt trước đó.'
        };
      }

      if (tokenRow.consumed_at) {
        return {
          errorStatus: 400,
          errorMessage: 'Liên kết kích hoạt này đã được sử dụng hoặc đã bị thay thế bởi mã mới.'
        };
      }

      if (new Date(tokenRow.expires_at).getTime() < Date.now()) {
        return {
          errorStatus: 400,
          errorMessage: 'Liên kết kích hoạt đã hết hạn (quá 15 phút). Vui lòng yêu cầu gửi lại mã mới.'
        };
      }
    } else {
      const emailNorm = normalizeEmail(cleanEmail);
      userRow = await tx.queryOne(
        'SELECT * FROM users WHERE LOWER(email) = $1 OR email_normalized = $2 FOR UPDATE',
        [cleanEmail, emailNorm]
      );
      if (!userRow) {
        return { errorStatus: 400, errorMessage: 'Email hoặc mã OTP không chính xác.' };
      }

      if (Number(userRow.email_verified) === 1) {
        return {
          alreadyVerified: true,
          user: userRow,
          bonusCreditedVnd: 0,
          claimStatus: 'already_verified',
          claimMessage: 'Email này đã được kích hoạt trước đó.'
        };
      }

      tokenRow = await tx.queryOne(
        `SELECT * FROM email_verification_tokens
         WHERE user_id = $1 AND consumed_at IS NULL
         ORDER BY created_at DESC
         LIMIT 1
         FOR UPDATE`,
        [userRow.id]
      );

      if (!tokenRow) {
        return {
          errorStatus: 400,
          errorMessage: 'Không tìm thấy mã OTP còn hiệu lực. Vui lòng bấm gửi lại mã kích hoạt.'
        };
      }

      if (
        new Date(tokenRow.expires_at).getTime() < Date.now() ||
        Number(tokenRow.attempt_count) >= MAX_OTP_ATTEMPTS
      ) {
        await tx.query(
          'UPDATE email_verification_tokens SET consumed_at = NOW() WHERE id = $1',
          [tokenRow.id]
        );
        return {
          errorStatus: 400,
          errorMessage: 'Mã OTP đã hết hạn hoặc vượt quá 5 lần nhập sai. Vui lòng gửi lại mã mới.'
        };
      }

      const providedOtpHash = sha256Hex(cleanOtp);
      if (!timingSafeHexEqual(providedOtpHash, tokenRow.otp_hash)) {
        const nextAttempts = (Number(tokenRow.attempt_count) || 0) + 1;
        const exhausted = nextAttempts >= MAX_OTP_ATTEMPTS;
        await tx.query(
          `UPDATE email_verification_tokens
           SET attempt_count = $1,
               consumed_at = CASE WHEN $2 THEN NOW() ELSE consumed_at END
           WHERE id = $3`,
          [nextAttempts, exhausted, tokenRow.id]
        );
        const remaining = Math.max(0, MAX_OTP_ATTEMPTS - nextAttempts);
        return {
          errorStatus: 400,
          errorMessage: exhausted
            ? 'Bạn đã nhập sai mã OTP 5 lần. Mã này đã bị hủy, vui lòng bấm gửi lại mã mới.'
            : `Mã OTP chưa chính xác (còn ${remaining} lần thử).`
        };
      }
    }

    if (userRow.is_locked) {
      return {
        errorStatus: 403,
        errorMessage: 'Tài khoản này đang bị tạm khóa. Vui lòng liên hệ quản trị viên.'
      };
    }

    // 1. Đánh dấu toàn bộ token chưa dùng của user là đã tiêu thụ & kích hoạt tài khoản
    await tx.query(
      'UPDATE email_verification_tokens SET consumed_at = NOW() WHERE user_id = $1 AND consumed_at IS NULL',
      [userRow.id]
    );

    if (Number(userRow.email_verified) === 0) {
      await tx.query(
        'UPDATE users SET email_verified = 1, email_verified_at = NOW() WHERE id = $1',
        [userRow.id]
      );
    }

    let currentBalance = Number(userRow.wallet_balance) || 0;
    let bonusCreditedVnd = 0;
    let claimStatus = 'none';
    let claimMessage = '';

    // 2. Kiểm tra bản ghi nhận thưởng sự kiện đang chờ (pending_verification)
    const pendingClaim = await tx.queryOne(
      `SELECT * FROM event_claims
       WHERE user_id = $1 AND status = 'pending_verification'
       ORDER BY created_at DESC
       LIMIT 1
       FOR UPDATE`,
      [userRow.id]
    );

    if (pendingClaim) {
      const ev = await tx.queryOne(
        `SELECT *,
           (
             is_enabled = 1
             AND (
               schedule_mode = 'manual'
               OR (
                 schedule_mode = 'scheduled'
                 AND (start_at IS NULL OR start_at <= NOW())
                 AND (end_at IS NULL OR end_at >= NOW())
               )
             )
           ) AS is_currently_live
         FROM promotional_events
         WHERE id = $1
         FOR UPDATE`,
        [pendingClaim.event_id]
      );

      const alreadyCredited = await tx.queryOne(
        `SELECT id FROM event_claims
         WHERE event_id = $1
           AND (user_id = $2 OR email_normalized = $3)
           AND status = 'credited'
         LIMIT 1`,
        [pendingClaim.event_id, userRow.id, pendingClaim.email_normalized]
      );

      if (alreadyCredited) {
        await tx.query(
          `UPDATE event_claims
           SET status = 'rejected', reject_reason = 'Tài khoản hoặc email đã nhận thưởng sự kiện này'
           WHERE id = $1`,
          [pendingClaim.id]
        );
        claimStatus = 'already_claimed';
      } else if (!ev || !ev.is_currently_live) {
        await tx.query(
          `UPDATE event_claims
           SET status = 'rejected', reject_reason = 'Chương trình ưu đãi đã kết thúc hoặc tạm dừng'
           WHERE id = $1`,
          [pendingClaim.id]
        );
        claimStatus = 'event_ended';
        claimMessage = 'Email đã kích hoạt thành công (3 lượt miễn phí). Chương trình thưởng ví đã kết thúc.';
      } else if (ev.max_claims !== null && Number(ev.claimed_count) >= Number(ev.max_claims)) {
        await tx.query(
          `UPDATE event_claims
           SET status = 'expired_quota', reject_reason = 'Chương trình thưởng ví đã đủ số suất'
           WHERE id = $1`,
          [pendingClaim.id]
        );
        claimStatus = 'expired_quota';
        claimMessage = 'Email đã kích hoạt thành công để dùng 3 lượt miễn phí (chương trình thưởng ví đã đủ suất).';
      } else {
        let ipExceeded = false;
        const maxPerIp = Number(ev.max_claims_per_ip) || 0;
        if (pendingClaim.signup_ip && maxPerIp > 0) {
          const ipCountRow = await tx.queryOne(
            `SELECT COUNT(*) AS c
             FROM event_claims
             WHERE event_id = $1 AND signup_ip = $2 AND status = 'credited'`,
            [ev.id, pendingClaim.signup_ip]
          );
          if ((Number(ipCountRow?.c) || 0) >= maxPerIp) {
            ipExceeded = true;
          }
        }

        if (ipExceeded) {
          await tx.query(
            `UPDATE event_claims
             SET status = 'rejected', reject_reason = 'Vượt giới hạn số tài khoản nhận thưởng trên cùng địa chỉ IP'
             WHERE id = $1`,
            [pendingClaim.id]
          );
          claimStatus = 'rejected_ip_limit';
          claimMessage = 'Email đã kích hoạt thành công (3 lượt miễn phí). Đã đạt giới hạn suất thưởng ví trên cùng mạng/IP.';
        } else {
          const rewardVnd = Math.max(0, Number(ev.reward_vnd) || 0);
          if (rewardVnd > 0) {
            const balanceBefore = currentBalance;
            const balanceAfter = balanceBefore + rewardVnd;
            const ledgerId = newId('ldg');
            const nowIso = new Date().toISOString();
            const ledgerNote = String(ev.ledger_note || 'Tặng chương trình testing app').trim();

            await tx.query('UPDATE users SET wallet_balance = $1 WHERE id = $2', [
              balanceAfter,
              userRow.id
            ]);

            await tx.query(
              `INSERT INTO wallet_ledger (
                id, user_id, order_id, type, amount_vnd, balance_before, balance_after,
                reference_type, reference_id, note, actor_id, created_at
              ) VALUES ($1, $2, NULL, 'event_bonus', $3, $4, $5, 'promotional_event', $6, $7, 'system', $8)`,
              [
                ledgerId,
                userRow.id,
                rewardVnd,
                balanceBefore,
                balanceAfter,
                ev.id,
                ledgerNote,
                nowIso
              ]
            );

            await tx.query(
              `UPDATE event_claims
               SET status = 'credited',
                   reward_vnd = $1,
                   ledger_id = $2,
                   credited_at = NOW()
               WHERE id = $3`,
              [rewardVnd, ledgerId, pendingClaim.id]
            );

            await tx.query(
              `UPDATE promotional_events
               SET claimed_count = claimed_count + 1,
                   updated_at = NOW()
               WHERE id = $1`,
              [ev.id]
            );

            currentBalance = balanceAfter;
            bonusCreditedVnd = rewardVnd;
            claimStatus = 'credited';
            claimMessage = `Chúc mừng! Tài khoản đã kích hoạt và được cộng +${rewardVnd.toLocaleString('vi-VN')}đ vào ví cùng 3 lượt tạo đề miễn phí.`;

            if (ev.max_claims !== null && Number(ev.claimed_count) + 1 >= Number(ev.max_claims)) {
              quotaJustExhausted = true;
            }
          }
        }
      }
    }

    return {
      alreadyVerified: false,
      user: {
        ...userRow,
        wallet_balance: currentBalance,
        email_verified: 1
      },
      bonusCreditedVnd,
      claimStatus,
      claimMessage:
        claimMessage ||
        'Kích hoạt email thành công! Bạn đã sẵn sàng sử dụng 3 lượt tạo đề AI miễn phí.'
    };
  });

  if (txOutcome.errorStatus) {
    const err = new Error(txOutcome.errorMessage);
    err.statusCode = txOutcome.errorStatus;
    throw err;
  }

  if (quotaJustExhausted) {
    broadcastActiveEvent().catch(() => {});
  }

  const u = txOutcome.user;
  return {
    alreadyVerified: Boolean(txOutcome.alreadyVerified),
    bonusCreditedVnd: Number(txOutcome.bonusCreditedVnd) || 0,
    claimStatus: txOutcome.claimStatus,
    claimMessage: txOutcome.claimMessage,
    user: {
      id: u.id,
      email: u.email,
      fullName: u.full_name,
      role: u.role || 'user',
      walletBalance: Number(u.wallet_balance) || 0,
      freeTrialsUsed: Number(u.free_trials_used) || 0,
      emailVerified: true,
      createdAt: u.created_at
    }
  };
}

// ==================== ADMIN MANAGEMENT ====================

async function listAdminEvents() {
  const rows = await queryAll(
    `SELECT e.*,
       (SELECT COUNT(*) FROM event_claims c WHERE c.event_id = e.id AND c.status = 'pending_verification') AS pending_count,
       (SELECT COALESCE(SUM(c.reward_vnd), 0) FROM event_claims c WHERE c.event_id = e.id AND c.status = 'credited') AS total_reward_vnd
     FROM promotional_events e
     ORDER BY e.priority DESC, e.created_at DESC`
  );
  return rows.map(formatAdminEventRow);
}

async function createAdminEvent({ payload, adminUser, ipAddress = '' }) {
  const slug = String(payload.slug || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');

  if (!slug || slug.length < 3) {
    const err = new Error('Slug sự kiện phải có ít nhất 3 ký tự (chữ thường, số, dấu gạch ngang).');
    err.statusCode = 400;
    throw err;
  }

  const dup = await queryOne('SELECT id FROM promotional_events WHERE slug = $1', [slug]);
  if (dup) {
    const err = new Error(`Slug "${slug}" đã tồn tại. Vui lòng chọn slug khác.`);
    err.statusCode = 409;
    throw err;
  }

  const id = newId('evt');
  const popupConfig = sanitizePopupConfig(payload.popupConfig);
  const cleanHtml = sanitizeCustomHtml(payload.customHtml || '');
  const cleanCss = sanitizeCustomCss(payload.customCss || '');
  const maxClaims =
    payload.maxClaims === null || payload.maxClaims === '' || payload.maxClaims === undefined
      ? null
      : Math.max(1, Math.floor(Number(payload.maxClaims)));

  await query(
    `INSERT INTO promotional_events (
      id, slug, name, description, is_enabled, schedule_mode, start_at, end_at,
      priority, reward_vnd, ledger_note, max_claims, claimed_count, max_claims_per_ip,
      apply_to_direct_signup, show_frequency, popup_mode, popup_config_json,
      custom_html, custom_css, version, created_by, created_at, updated_at
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8,
      $9, $10, $11, $12, 0, $13,
      $14, $15, $16, $17::jsonb,
      $18, $19, 1, $20, NOW(), NOW()
    )`,
    [
      id,
      slug,
      String(payload.name || '').trim(),
      String(payload.description || '').trim(),
      payload.isEnabled ? 1 : 0,
      payload.scheduleMode === 'scheduled' ? 'scheduled' : 'manual',
      payload.startAt || null,
      payload.endAt || null,
      Number(payload.priority) || 10,
      Math.max(0, Math.round(Number(payload.rewardVnd) || 0)),
      String(payload.ledgerNote || 'Tặng chương trình testing app').trim(),
      maxClaims,
      Math.max(1, Math.floor(Number(payload.maxClaimsPerIp) || 3)),
      payload.applyToDirectSignup === false ? 0 : 1,
      ['once_per_session', 'once_per_day', 'until_registered'].includes(payload.showFrequency)
        ? payload.showFrequency
        : 'once_per_day',
      payload.popupMode === 'custom_code' ? 'custom_code' : 'template',
      JSON.stringify(popupConfig),
      cleanHtml,
      cleanCss,
      adminUser.email || adminUser.id || 'admin'
    ]
  );

  const created = await queryOne('SELECT * FROM promotional_events WHERE id = $1', [id]);

  await billing.recordAdminAudit({
    adminId: adminUser.id,
    action: 'create_promotional_event',
    targetType: 'promotional_event',
    targetId: id,
    reason: `Tạo sự kiện "${created.name}" (${created.reward_vnd.toLocaleString('vi-VN')}đ)`,
    before: null,
    after: formatAdminEventRow(created),
    ipAddress
  });

  await broadcastActiveEvent();
  return formatAdminEventRow(created);
}

async function updateAdminEvent({ eventId, payload, adminUser, ipAddress = '' }) {
  const existing = await queryOne('SELECT * FROM promotional_events WHERE id = $1', [eventId]);
  if (!existing) {
    const err = new Error('Không tìm thấy sự kiện.');
    err.statusCode = 404;
    throw err;
  }

  const slug = payload.slug
    ? String(payload.slug)
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-+|-+$/g, '')
    : existing.slug;

  if (slug !== existing.slug) {
    const dup = await queryOne('SELECT id FROM promotional_events WHERE slug = $1 AND id <> $2', [
      slug,
      eventId
    ]);
    if (dup) {
      const err = new Error(`Slug "${slug}" đã được dùng cho sự kiện khác.`);
      err.statusCode = 409;
      throw err;
    }
  }

  const popupConfig = sanitizePopupConfig(payload.popupConfig ?? existing.popup_config_json);
  const cleanHtml =
    payload.customHtml !== undefined
      ? sanitizeCustomHtml(payload.customHtml)
      : sanitizeCustomHtml(existing.custom_html);
  const cleanCss =
    payload.customCss !== undefined
      ? sanitizeCustomCss(payload.customCss)
      : sanitizeCustomCss(existing.custom_css);

  const maxClaims =
    payload.maxClaims === null || payload.maxClaims === ''
      ? null
      : payload.maxClaims !== undefined
        ? Math.max(1, Math.floor(Number(payload.maxClaims)))
        : existing.max_claims;

  const nextVersion = (Number(existing.version) || 1) + 1;

  await query(
    `UPDATE promotional_events
     SET slug = $1,
         name = $2,
         description = $3,
         is_enabled = $4,
         schedule_mode = $5,
         start_at = $6,
         end_at = $7,
         priority = $8,
         reward_vnd = $9,
         ledger_note = $10,
         max_claims = $11,
         max_claims_per_ip = $12,
         apply_to_direct_signup = $13,
         show_frequency = $14,
         popup_mode = $15,
         popup_config_json = $16::jsonb,
         custom_html = $17,
         custom_css = $18,
         version = $19,
         updated_at = NOW()
     WHERE id = $20`,
    [
      slug,
      String(payload.name ?? existing.name).trim(),
      String(payload.description ?? existing.description).trim(),
      payload.isEnabled !== undefined ? (payload.isEnabled ? 1 : 0) : existing.is_enabled,
      payload.scheduleMode === 'scheduled' ? 'scheduled' : payload.scheduleMode === 'manual' ? 'manual' : existing.schedule_mode,
      payload.startAt !== undefined ? payload.startAt || null : existing.start_at,
      payload.endAt !== undefined ? payload.endAt || null : existing.end_at,
      payload.priority !== undefined ? Number(payload.priority) || 10 : existing.priority,
      payload.rewardVnd !== undefined
        ? Math.max(0, Math.round(Number(payload.rewardVnd) || 0))
        : existing.reward_vnd,
      String(payload.ledgerNote ?? existing.ledger_note).trim() || 'Tặng chương trình testing app',
      maxClaims,
      payload.maxClaimsPerIp !== undefined
        ? Math.max(1, Math.floor(Number(payload.maxClaimsPerIp) || 3))
        : existing.max_claims_per_ip,
      payload.applyToDirectSignup !== undefined
        ? payload.applyToDirectSignup
          ? 1
          : 0
        : existing.apply_to_direct_signup,
      ['once_per_session', 'once_per_day', 'until_registered'].includes(payload.showFrequency)
        ? payload.showFrequency
        : existing.show_frequency,
      payload.popupMode === 'custom_code'
        ? 'custom_code'
        : payload.popupMode === 'template'
          ? 'template'
          : existing.popup_mode,
      JSON.stringify(popupConfig),
      cleanHtml,
      cleanCss,
      nextVersion,
      eventId
    ]
  );

  const updated = await queryOne(
    `SELECT e.*,
       (SELECT COUNT(*) FROM event_claims c WHERE c.event_id = e.id AND c.status = 'pending_verification') AS pending_count,
       (SELECT COALESCE(SUM(c.reward_vnd), 0) FROM event_claims c WHERE c.event_id = e.id AND c.status = 'credited') AS total_reward_vnd
     FROM promotional_events e
     WHERE e.id = $1`,
    [eventId]
  );

  await billing.recordAdminAudit({
    adminId: adminUser.id,
    action: 'update_promotional_event',
    targetType: 'promotional_event',
    targetId: eventId,
    reason: `Cập nhật sự kiện "${updated.name}" (v${nextVersion})`,
    before: formatAdminEventRow(existing),
    after: formatAdminEventRow(updated),
    ipAddress
  });

  await broadcastActiveEvent();
  return formatAdminEventRow(updated);
}

async function toggleAdminEvent({ eventId, isEnabled, adminUser, ipAddress = '' }) {
  const existing = await queryOne('SELECT * FROM promotional_events WHERE id = $1', [eventId]);
  if (!existing) {
    const err = new Error('Không tìm thấy sự kiện.');
    err.statusCode = 404;
    throw err;
  }

  const nextEnabled =
    typeof isEnabled === 'boolean' ? (isEnabled ? 1 : 0) : Number(existing.is_enabled) ? 0 : 1;
  const nextVersion = (Number(existing.version) || 1) + 1;

  await query(
    'UPDATE promotional_events SET is_enabled = $1, version = $2, updated_at = NOW() WHERE id = $3',
    [nextEnabled, nextVersion, eventId]
  );

  const updated = await queryOne(
    `SELECT e.*,
       (SELECT COUNT(*) FROM event_claims c WHERE c.event_id = e.id AND c.status = 'pending_verification') AS pending_count,
       (SELECT COALESCE(SUM(c.reward_vnd), 0) FROM event_claims c WHERE c.event_id = e.id AND c.status = 'credited') AS total_reward_vnd
     FROM promotional_events e
     WHERE e.id = $1`,
    [eventId]
  );

  await billing.recordAdminAudit({
    adminId: adminUser.id,
    action: nextEnabled ? 'enable_promotional_event' : 'disable_promotional_event',
    targetType: 'promotional_event',
    targetId: eventId,
    reason: `${nextEnabled ? 'Bật' : 'Tắt'} sự kiện "${updated.name}"`,
    before: { isEnabled: Boolean(Number(existing.is_enabled)) },
    after: { isEnabled: Boolean(nextEnabled) },
    ipAddress
  });

  await broadcastActiveEvent();
  return formatAdminEventRow(updated);
}

async function deleteOrArchiveAdminEvent({ eventId, adminUser, ipAddress = '' }) {
  const existing = await queryOne('SELECT * FROM promotional_events WHERE id = $1', [eventId]);
  if (!existing) {
    const err = new Error('Không tìm thấy sự kiện.');
    err.statusCode = 404;
    throw err;
  }

  const totalClaimsRow = await queryOne(
    'SELECT COUNT(*) AS c FROM event_claims WHERE event_id = $1',
    [eventId]
  );
  const totalClaims = Number(totalClaimsRow?.c) || 0;

  if (Number(existing.claimed_count) > 0 || totalClaims > 0) {
    // Bảo toàn lịch sử đối soát: chuyển sang tắt sự kiện thay vì xóa cứng
    await query(
      'UPDATE promotional_events SET is_enabled = 0, version = version + 1, updated_at = NOW() WHERE id = $1',
      [eventId]
    );
    await billing.recordAdminAudit({
      adminId: adminUser.id,
      action: 'archive_promotional_event',
      targetType: 'promotional_event',
      targetId: eventId,
      reason: `Sự kiện "${existing.name}" đã có người tham gia nên được chuyển sang trạng thái tắt/lưu trữ để bảo toàn đối soát.`,
      before: formatAdminEventRow(existing),
      after: { isEnabled: false, archived: true },
      ipAddress
    });
    await broadcastActiveEvent();
    return {
      deleted: false,
      archived: true,
      message:
        'Sự kiện đã có dữ liệu nhận thưởng nên hệ thống chuyển sang trạng thái Tắt (Lưu trữ) để bảo toàn lịch sử đối soát ví.'
    };
  }

  await query('DELETE FROM promotional_events WHERE id = $1', [eventId]);

  await billing.recordAdminAudit({
    adminId: adminUser.id,
    action: 'delete_promotional_event',
    targetType: 'promotional_event',
    targetId: eventId,
    reason: `Xóa sự kiện chưa phát sinh giao dịch "${existing.name}"`,
    before: formatAdminEventRow(existing),
    after: null,
    ipAddress
  });

  await broadcastActiveEvent();
  return { deleted: true, archived: false, message: 'Đã xóa sự kiện thành công.' };
}

async function listEventClaims(eventId, { status = 'all', q = '', page = 1, limit = 50, forCsv = false } = {}) {
  const ev = await queryOne('SELECT id, slug, name FROM promotional_events WHERE id = $1', [eventId]);
  if (!ev) {
    const err = new Error('Không tìm thấy sự kiện.');
    err.statusCode = 404;
    throw err;
  }

  const conditions = ['c.event_id = $1'];
  const params = [eventId];

  if (status && status !== 'all') {
    params.push(status);
    conditions.push(`c.status = $${params.length}`);
  }

  const search = String(q || '').trim().toLowerCase();
  if (search) {
    params.push(`%${search}%`);
    const idx = params.length;
    conditions.push(
      `(LOWER(COALESCE(u.email, '')) LIKE $${idx} OR LOWER(c.email_normalized) LIKE $${idx} OR LOWER(COALESCE(u.full_name, '')) LIKE $${idx} OR LOWER(c.signup_ip) LIKE $${idx})`
    );
  }

  const whereClause = conditions.join(' AND ');

  if (forCsv) {
    const rows = await queryAll(
      `SELECT c.*, u.email AS user_email, u.full_name AS user_name, u.email_verified
       FROM event_claims c
       LEFT JOIN users u ON u.id = c.user_id
       WHERE ${whereClause}
       ORDER BY c.created_at DESC
       LIMIT 5000`,
      params
    );

    const header = [
      'Thoi_Gian_Dang_Ky',
      'Thoi_Gian_Cong_Vi',
      'Ho_Ten',
      'Email',
      'Email_Chuan_Hoa',
      'Da_Xac_Thuc_Email',
      'Trang_Thai',
      'So_Tien_Thuong_VND',
      'Ma_So_Cai_Ledger',
      'IP_Dang_Ky',
      'Ghi_Chu'
    ];

    const lines = [
      '\uFEFF' + header.join(','),
      ...rows.map((r) =>
        [
          r.created_at ? new Date(r.created_at).toISOString() : '',
          r.credited_at ? new Date(r.credited_at).toISOString() : '',
          r.user_name || '',
          r.user_email || '',
          r.email_normalized || '',
          Number(r.email_verified) === 1 ? 'Da_xac_thuc' : 'Chua_xac_thuc',
          r.status || '',
          Number(r.reward_vnd) || 0,
          r.ledger_id || '',
          r.signup_ip || '',
          r.reject_reason || ''
        ]
          .map(sanitizeCsvCell)
          .join(',')
      )
    ];

    return {
      event: ev,
      csv: lines.join('\n')
    };
  }

  const safePage = Math.max(1, Math.floor(Number(page) || 1));
  const safeLimit = Math.min(200, Math.max(10, Math.floor(Number(limit) || 50)));
  const offset = (safePage - 1) * safeLimit;

  const countRow = await queryOne(
    `SELECT COUNT(*) AS c
     FROM event_claims c
     LEFT JOIN users u ON u.id = c.user_id
     WHERE ${whereClause}`,
    params
  );

  const listParams = [...params, safeLimit, offset];
  const rows = await queryAll(
    `SELECT c.*, u.email AS user_email, u.full_name AS user_name, u.email_verified
     FROM event_claims c
     LEFT JOIN users u ON u.id = c.user_id
     WHERE ${whereClause}
     ORDER BY c.created_at DESC
     LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    listParams
  );

  return {
    event: { id: ev.id, slug: ev.slug, name: ev.name },
    pagination: {
      page: safePage,
      limit: safeLimit,
      total: Number(countRow?.c) || 0
    },
    claims: rows.map((r) => ({
      id: r.id,
      eventId: r.event_id,
      userId: r.user_id,
      userName: r.user_name || '',
      userEmail: r.user_email || '',
      emailNormalized: r.email_normalized,
      emailVerified: Boolean(Number(r.email_verified)),
      rewardVnd: Number(r.reward_vnd) || 0,
      ledgerId: r.ledger_id || null,
      signupIp: r.signup_ip || '',
      status: r.status,
      rejectReason: r.reject_reason || '',
      createdAt: r.created_at,
      creditedAt: r.credited_at || null
    }))
  };
}

module.exports = {
  DEFAULT_POPUP_CONFIG,
  sanitizePopupConfig,
  getActivePublicEvent,
  broadcastActiveEvent,
  registerSseClient,
  unregisterSseClient,
  resolveEventForSignup,
  creditEventOnInstantSignupInTx,
  verifyEmailAndCreditEvent,
  listAdminEvents,
  createAdminEvent,
  updateAdminEvent,
  toggleAdminEvent,
  deleteOrArchiveAdminEvent,
  listEventClaims
};
