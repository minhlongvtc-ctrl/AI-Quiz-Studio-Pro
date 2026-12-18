const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { queryOne } = require('../db/database');
const {
  isIpAllowedForAdmin,
  verifyAdminMfaCookie,
  getClientIp,
  logAdminSecurityEvent
} = require('../services/adminSecurity');

const COOKIE_NAME = env.NODE_ENV === 'production' ? '__Host-quiz_studio_token' : 'quiz_studio_token';

function signToken(user) {
  return jwt.sign(
    { sub: user.id, email: user.email, fullName: user.full_name || user.fullName },
    env.JWT_SECRET,
    { algorithm: 'HS256', expiresIn: '7d' }
  );
}

function setAuthCookie(res, token) {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000
  });
}

function clearAuthCookie(res) {
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    path: '/'
  });
}

function extractToken(req) {
  if (req.cookies && req.cookies[COOKIE_NAME]) {
    return req.cookies[COOKIE_NAME];
  }
  const authHeader = req.get('authorization') || '';
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

async function attachUser(req, res, next) {
  const token = extractToken(req);
  if (!token) {
    req.user = null;
    return next();
  }
  try {
    const payload = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] });
    const row = await queryOne(
      `SELECT id, email, full_name, role, wallet_balance, free_trials_used,
              email_verified, is_locked, totp_enabled, admin_token_version, created_at
       FROM users WHERE id = $1`,
      [payload.sub]
    );
    if (!row || (env.REQUIRE_EMAIL_VERIFICATION && Number(row.email_verified) === 0)) {
      req.user = null;
      return next();
    }
    req.user = {
      id: row.id,
      email: row.email,
      fullName: row.full_name,
      role: row.role || 'user',
      walletBalance: Number(row.wallet_balance) || 0,
      freeTrialsUsed: Number(row.free_trials_used) || 0,
      emailVerified: Boolean(Number(row.email_verified)),
      isLocked: Boolean(row.is_locked),
      totpEnabled: Boolean(row.totp_enabled),
      adminTokenVersion: Number(row.admin_token_version) || 1,
      createdAt: row.created_at
    };
  } catch {
    req.user = null;
  }
  return next();
}

function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Vui lòng đăng nhập để tiếp tục.' });
  }
  if (req.user.isLocked) {
    return res.status(403).json({ error: 'Tài khoản của bạn đang tạm khóa. Vui lòng liên hệ quản trị viên.' });
  }
  return next();
}

/**
 * Kiểm tra quyền Admin cơ bản (Role + IP Whitelist) — dùng cho các route thiết lập/xác thực 2FA
 */
function requireAdminBase(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Vui lòng đăng nhập.' });
  }
  if (req.user.isLocked) {
    return res.status(403).json({ error: 'Tài khoản đang bị khóa.' });
  }
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Bạn không có quyền truy cập trang Quản trị.' });
  }
  if (!isIpAllowedForAdmin(req)) {
    const ip = getClientIp(req);
    logAdminSecurityEvent(
      req.user.id,
      'admin_ip_blocked',
      req.user.id,
      `Chặn truy cập Admin từ IP không nằm trong whitelist: ${ip}`,
      ip
    ).catch(() => {});
    return res.status(403).json({
      code: 'ADMIN_IP_NOT_ALLOWED',
      error: 'Địa chỉ IP hiện tại không được phép truy cập trang Quản trị.'
    });
  }
  return next();
}

/**
 * Kiểm tra quyền Admin tối cao (Role + IP Whitelist + BẮT BUỘC 2FA TOTP đã xác thực trong phiên 30 phút)
 */
function requireAdmin(req, res, next) {
  return requireAdminBase(req, res, () => {
    if (!req.user.totpEnabled) {
      return res.status(403).json({
        code: 'ADMIN_2FA_SETUP_REQUIRED',
        error: 'Tài khoản Quản trị bắt buộc phải kích hoạt xác thực 2 lớp (2FA) trước khi truy cập.'
      });
    }
    const mfa = verifyAdminMfaCookie(req, req.user);
    if (!mfa.valid) {
      return res.status(403).json({
        code: 'ADMIN_2FA_VERIFY_REQUIRED',
        error: 'Vui lòng nhập mã xác thực 2 lớp (2FA) để mở khóa phiên Quản trị (hiệu lực 30 phút).'
      });
    }
    req.adminMfaExpiresAt = mfa.expiresAt;
    return next();
  });
}

module.exports = {
  COOKIE_NAME,
  signToken,
  setAuthCookie,
  clearAuthCookie,
  attachUser,
  requireAuth,
  requireAdminBase,
  requireAdmin
};
