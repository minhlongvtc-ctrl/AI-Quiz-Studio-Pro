const express = require('express');
const { query, queryOne } = require('../db/database');
const { requireAdminBase } = require('../middleware/auth');
const sec = require('../services/adminSecurity');

const router = express.Router();

// Bảo vệ tất cả route thiết lập/xác thực 2FA bằng requireAdminBase (Role Admin + IP Whitelist)
router.use(requireAdminBase);

/**
 * GET /api/admin/security/status — Kiểm tra trạng thái 2FA & phiên MFA 30 phút của Admin
 */
router.get('/status', (req, res) => {
  const mfa = sec.verifyAdminMfaCookie(req, req.user);
  return res.json({
    ok: true,
    email: req.user.email,
    totpEnabled: Boolean(req.user.totpEnabled),
    mfaVerified: Boolean(req.user.totpEnabled && mfa.valid),
    mfaExpiresAt: mfa.valid ? mfa.expiresAt : null,
    ipAddress: sec.getClientIp(req)
  });
});

/**
 * POST /api/admin/security/2fa/setup — Tạo bí mật TOTP mới & mã QR (chỉ khi chưa kích hoạt 2FA)
 */
router.post('/2fa/setup', async (req, res) => {
  try {
    const row = await queryOne(
      'SELECT id, email, totp_enabled FROM users WHERE id = $1',
      [req.user.id]
    );
    if (!row) return res.status(404).json({ error: 'Không tìm thấy tài khoản.' });
    if (row.totp_enabled) {
      return res.status(409).json({
        error: 'Tài khoản này đã bật 2FA. Nếu cần đặt lại, hãy dùng lệnh CLI trên máy chủ: npm run admin:manage -- reset-2fa <email>.'
      });
    }

    const { secret, qrDataUrl } = await sec.buildTotpSetupPayload(row);
    const encSecret = sec.encryptSecret(secret);
    await query(
      'UPDATE users SET totp_secret_enc = $1, totp_enabled = 0 WHERE id = $2',
      [encSecret, row.id]
    );

    return res.json({
      ok: true,
      qrDataUrl,
      manualSecret: secret,
      issuer: 'AI Quiz Studio Admin',
      email: row.email
    });
  } catch (err) {
    console.error('Admin 2FA setup error:', err);
    return res.status(500).json({ error: 'Không thể khởi tạo mã QR 2FA.' });
  }
});

/**
 * POST /api/admin/security/2fa/enable — Xác nhận mã 6 số lần đầu để kích hoạt 2FA + cấp 8 mã khôi phục
 */
router.post('/2fa/enable', async (req, res) => {
  try {
    const ip = sec.getClientIp(req);
    const code = String(req.body?.code || '').trim();
    const row = await queryOne(
      'SELECT id, email, totp_secret_enc, totp_enabled, admin_token_version FROM users WHERE id = $1',
      [req.user.id]
    );

    if (!row || !row.totp_secret_enc) {
      return res.status(400).json({ error: 'Chưa khởi tạo mã QR 2FA. Vui lòng bấm Tạo mã QR trước.' });
    }
    if (row.totp_enabled) {
      return res.status(409).json({ error: 'Tài khoản đã kích hoạt 2FA trước đó.' });
    }

    const secret = sec.decryptSecret(row.totp_secret_enc);
    if (!secret || !sec.verifyTotpCode(secret, code, { userId: row.id })) {
      await sec.logAdminSecurityEvent(row.id, 'admin_2fa_enable_failed', row.id, 'Nhập sai mã 6 số khi kích hoạt 2FA', ip);
      return res.status(400).json({ error: 'Mã 6 số chưa chính xác hoặc đã hết hạn. Vui lòng thử mã mới nhất trên ứng dụng.' });
    }

    const { codes, hashes } = sec.generateRecoveryCodes(row.id, 8);
    const nextVer = (Number(row.admin_token_version) || 1) + 1;
    await query(
      `UPDATE users
       SET totp_enabled = 1, totp_recovery_hashes = $1, admin_token_version = $2
       WHERE id = $3`,
      [JSON.stringify(hashes), nextVer, row.id]
    );

    const mfaToken = sec.signAdminMfaToken({ id: row.id, adminTokenVersion: nextVer });
    sec.setAdminMfaCookie(res, mfaToken);
    sec.clearMfaFailures(row.id);
    await sec.logAdminSecurityEvent(row.id, 'admin_2fa_enabled', row.id, 'Kích hoạt thành công xác thực 2 lớp (TOTP 2FA)', ip);

    return res.json({
      ok: true,
      recoveryCodes: codes,
      mfaExpiresAt: new Date(Date.now() + sec.ADMIN_MFA_TTL_MS).toISOString()
    });
  } catch (err) {
    console.error('Admin 2FA enable error:', err);
    return res.status(500).json({ error: 'Không thể kích hoạt xác thực 2 lớp.' });
  }
});

/**
 * POST /api/admin/security/2fa/verify — Xác thực mã 6 số TOTP hoặc mã khôi phục để mở phiên Admin 30 phút
 */
router.post('/2fa/verify', async (req, res) => {
  try {
    const ip = sec.getClientIp(req);
    const limit = sec.checkMfaRateLimit(req.user.id);
    if (limit.blocked) {
      return res.status(429).json({ error: limit.message, waitSeconds: limit.waitSeconds });
    }

    const code = String(req.body?.code || '').trim();
    const isRecovery = Boolean(req.body?.useRecoveryCode);

    const row = await queryOne(
      'SELECT id, email, totp_secret_enc, totp_enabled, totp_recovery_hashes, admin_token_version FROM users WHERE id = $1',
      [req.user.id]
    );

    if (!row || !row.totp_enabled || !row.totp_secret_enc) {
      return res.status(400).json({
        code: 'ADMIN_2FA_SETUP_REQUIRED',
        error: 'Tài khoản chưa kích hoạt 2FA.'
      });
    }

    let verified = false;
    let usedRecoveryCode = false;
    let remainingRecoveryCodes = null;

    if (isRecovery || /^[A-Za-z0-9]{4}-[A-Za-z0-9]{4}$/.test(code)) {
      const hashes = JSON.parse(row.totp_recovery_hashes || '[]');
      const targetHash = sec.hashRecoveryCode(row.id, code);
      const idx = hashes.indexOf(targetHash);
      if (idx !== -1) {
        hashes.splice(idx, 1); // Dùng 1 lần duy nhất -> đốt mã ngay
        await query(
          'UPDATE users SET totp_recovery_hashes = $1 WHERE id = $2',
          [JSON.stringify(hashes), row.id]
        );
        verified = true;
        usedRecoveryCode = true;
        remainingRecoveryCodes = hashes.length;
      }
    } else {
      const secret = sec.decryptSecret(row.totp_secret_enc);
      verified = Boolean(secret && sec.verifyTotpCode(secret, code, { userId: row.id }));
    }

    if (!verified) {
      const fail = sec.recordMfaFailure(row.id);
      await sec.logAdminSecurityEvent(
        row.id,
        'admin_2fa_verify_failed',
        row.id,
        `Sai mã 2FA (lần ${fail.count}${fail.locked ? ' - ĐÃ KHÓA TẠM 15 PHÚT' : ''})`,
        ip
      );
      return res.status(401).json({
        error: fail.locked
          ? 'Nhập sai mã 2FA quá 5 lần. Tài khoản tạm khóa xác thực 2FA trong 15 phút.'
          : `Mã xác thực không đúng (${fail.count}/5 lần thử).`
      });
    }

    sec.clearMfaFailures(row.id);
    const mfaToken = sec.signAdminMfaToken(row);
    sec.setAdminMfaCookie(res, mfaToken);
    await sec.logAdminSecurityEvent(
      row.id,
      'admin_2fa_verified',
      row.id,
      usedRecoveryCode ? 'Mở khóa phiên Admin bằng mã khôi phục dùng 1 lần' : 'Mở khóa phiên Admin bằng TOTP 2FA',
      ip
    );

    return res.json({
      ok: true,
      usedRecoveryCode,
      remainingRecoveryCodes,
      mfaExpiresAt: new Date(Date.now() + sec.ADMIN_MFA_TTL_MS).toISOString()
    });
  } catch (err) {
    console.error('Admin 2FA verify error:', err);
    return res.status(500).json({ error: 'Không thể xác thực mã 2FA.' });
  }
});

/**
 * POST /api/admin/security/lock-session — Khóa phiên Admin ngay lập tức & vô hiệu hóa toàn bộ cookie Admin MFA cũ
 */
router.post('/lock-session', async (req, res) => {
  try {
    const ip = sec.getClientIp(req);
    await query(
      'UPDATE users SET admin_token_version = COALESCE(admin_token_version, 1) + 1 WHERE id = $1',
      [req.user.id]
    );
    sec.clearAdminMfaCookie(res);
    await sec.logAdminSecurityEvent(req.user.id, 'admin_session_locked', req.user.id, 'Admin chủ động khóa toàn bộ phiên quản trị', ip);
    return res.json({ ok: true });
  } catch (err) {
    console.error('Admin lock-session error:', err);
    return res.status(500).json({ error: 'Không thể khóa phiên quản trị.' });
  }
});

module.exports = router;
