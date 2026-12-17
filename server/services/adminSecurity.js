const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const QRCode = require('qrcode');
const env = require('../config/env');
const { query } = require('../db/database');

const ADMIN_MFA_COOKIE =
  env.NODE_ENV === 'production' ? '__Host-quiz_admin_mfa' : 'quiz_admin_mfa';
const ADMIN_MFA_TTL_MS = 30 * 60 * 1000; // 30 phút
const ADMIN_MFA_JWT_SECRET = crypto
  .createHash('sha256')
  .update(`aiquiz-admin-mfa-jwt-v1:${env.JWT_SECRET}`)
  .digest('hex');

const TOTP_ENC_KEY = crypto
  .createHash('sha256')
  .update(`aiquiz-admin-totp-aes256-v1:${env.JWT_SECRET}`)
  .digest(); // 32 bytes for AES-256-GCM

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

// Chống dùng lại mã 6 số trong cùng khung 30s (anti-replay)
const usedTotpSteps = new Map(); // userId -> lastAcceptedStep
// Chống dò mã 2FA (brute-force protection): tối đa 5 lần sai / 15 phút
const mfaFailures = new Map(); // key -> { count, lockedUntil, resetAt }
const MAX_MFA_FAILURES = 5;
const MFA_LOCK_MS = 15 * 60 * 1000;

function base32Encode(buffer) {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function base32Decode(str) {
  const clean = String(str || '')
    .toUpperCase()
    .replace(/=+$/g, '')
    .replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out = [];
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

function generateTotpSecret() {
  return base32Encode(crypto.randomBytes(20)); // 160-bit RFC 6238 secret
}

function hotp(secretBase32, counter) {
  const key = base32Decode(secretBase32);
  const buf = Buffer.alloc(8);
  let tmp = BigInt(counter);
  for (let i = 7; i >= 0; i -= 1) {
    buf[i] = Number(tmp & 0xffn);
    tmp >>= 8n;
  }
  const hmac = crypto.createHmac('sha1', key).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    (((hmac[offset] & 0x7f) << 24) |
      ((hmac[offset + 1] & 0xff) << 16) |
      ((hmac[offset + 2] & 0xff) << 8) |
      (hmac[offset + 3] & 0xff)) %
    1000000;
  return String(code).padStart(6, '0');
}

function verifyTotpCode(secretBase32, rawCode, { userId = null, window = 1 } = {}) {
  const code = String(rawCode || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(code)) return false;

  const currentStep = Math.floor(Date.now() / 1000 / 30);
  const lastStep = userId ? usedTotpSteps.get(userId) : null;

  for (let delta = -window; delta <= window; delta += 1) {
    const step = currentStep + delta;
    if (lastStep !== null && lastStep !== undefined && step <= lastStep) {
      continue; // Chống replay cùng mã 6 số
    }
    const expected = hotp(secretBase32, step);
    const a = Buffer.from(code, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      if (userId) usedTotpSteps.set(userId, step);
      return true;
    }
  }
  return false;
}

function encryptSecret(plaintext) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', TOTP_ENC_KEY, iv);
  const encrypted = Buffer.concat([cipher.update(String(plaintext), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

function decryptSecret(payload) {
  if (!payload) return null;
  const parts = String(payload).split(':');
  if (parts.length !== 3) return null;
  const [ivHex, tagHex, encHex] = parts;
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    TOTP_ENC_KEY,
    Buffer.from(ivHex, 'hex')
  );
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const plain = Buffer.concat([
    decipher.update(Buffer.from(encHex, 'hex')),
    decipher.final()
  ]);
  return plain.toString('utf8');
}

function hashRecoveryCode(userId, code) {
  const normalized = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return crypto
    .createHash('sha256')
    .update(`aiquiz-recovery-v1:${userId}:${normalized}`)
    .digest('hex');
}

function generateRecoveryCodes(userId, count = 8) {
  const codes = [];
  const hashes = [];
  for (let i = 0; i < count; i += 1) {
    const raw = crypto.randomBytes(4).toString('hex').toUpperCase();
    const formatted = `${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
    codes.push(formatted);
    hashes.push(hashRecoveryCode(userId, formatted));
  }
  return { codes, hashes };
}

function checkMfaRateLimit(userId) {
  const now = Date.now();
  const entry = mfaFailures.get(userId);
  if (!entry) return { blocked: false };
  if (entry.lockedUntil && entry.lockedUntil > now) {
    const waitSec = Math.ceil((entry.lockedUntil - now) / 1000);
    return {
      blocked: true,
      waitSeconds: waitSec,
      message: `Nhập sai mã 2FA quá ${MAX_MFA_FAILURES} lần. Vui lòng thử lại sau ${Math.ceil(waitSec / 60)} phút.`
    };
  }
  if (entry.resetAt && entry.resetAt <= now) {
    mfaFailures.delete(userId);
  }
  return { blocked: false };
}

function recordMfaFailure(userId) {
  const now = Date.now();
  const prev = mfaFailures.get(userId);
  const count = prev && prev.resetAt > now ? prev.count + 1 : 1;
  const lockedUntil = count >= MAX_MFA_FAILURES ? now + MFA_LOCK_MS : 0;
  mfaFailures.set(userId, {
    count,
    lockedUntil,
    resetAt: now + MFA_LOCK_MS
  });
  return { count, locked: Boolean(lockedUntil) };
}

function clearMfaFailures(userId) {
  mfaFailures.delete(userId);
}

function getClientIp(req) {
  const raw = String(req.ip || req.socket?.remoteAddress || '').trim();
  return raw.replace(/^::ffff:/, '');
}

function isIpAllowedForAdmin(req) {
  const allowed = env.ADMIN_ALLOWED_IPS || [];
  if (allowed.length === 0) return true;
  const ip = getClientIp(req);
  if (allowed.includes(ip)) return true;
  // Normalize IPv6 loopback vs IPv4 loopback
  if ((ip === '::1' || ip === '127.0.0.1') && (allowed.includes('127.0.0.1') || allowed.includes('::1'))) {
    return true;
  }
  return false;
}

function signAdminMfaToken(user) {
  const ver = Number(user.adminTokenVersion ?? user.admin_token_version ?? 1);
  return jwt.sign(
    {
      sub: user.id,
      scope: 'admin_mfa',
      ver
    },
    ADMIN_MFA_JWT_SECRET,
    { algorithm: 'HS256', expiresIn: '30m' }
  );
}

function setAdminMfaCookie(res, token) {
  res.cookie(ADMIN_MFA_COOKIE, token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: env.NODE_ENV === 'production',
    path: '/',
    maxAge: ADMIN_MFA_TTL_MS
  });
}

function clearAdminMfaCookie(res) {
  res.clearCookie(ADMIN_MFA_COOKIE, {
    httpOnly: true,
    sameSite: 'strict',
    secure: env.NODE_ENV === 'production',
    path: '/'
  });
}

function verifyAdminMfaCookie(req, user) {
  const token = req.cookies?.[ADMIN_MFA_COOKIE];
  if (!token) return { valid: false, reason: 'missing' };
  try {
    const payload = jwt.verify(token, ADMIN_MFA_JWT_SECRET, { algorithms: ['HS256'] });
    const currentVer = Number(user.adminTokenVersion ?? user.admin_token_version ?? 1);
    if (payload.scope !== 'admin_mfa' || payload.sub !== user.id || Number(payload.ver) !== currentVer) {
      return { valid: false, reason: 'mismatch' };
    }
    return {
      valid: true,
      expiresAt: payload.exp ? new Date(payload.exp * 1000).toISOString() : null
    };
  } catch {
    return { valid: false, reason: 'expired' };
  }
}

async function logAdminSecurityEvent(adminId, action, targetId, reason, ipAddress, details = {}) {
  try {
    await query(
      `INSERT INTO admin_audit_logs (id, admin_id, action, target_type, target_id, reason, before_json, after_json, ip_address, created_at)
       VALUES ($1, $2, $3, 'admin_security', $4, $5, '{}', $6, $7, $8)`,
      [
        `aud_${crypto.randomBytes(6).toString('hex')}`,
        adminId,
        action,
        String(targetId || adminId),
        String(reason || action),
        JSON.stringify(details || {}),
        String(ipAddress || ''),
        new Date().toISOString()
      ]
    );
  } catch (err) {
    console.error('[adminSecurity] logAdminSecurityEvent error:', err?.message);
  }
}

async function buildTotpSetupPayload(user) {
  const secret = generateTotpSecret();
  const issuer = 'AI Quiz Studio Admin';
  const label = encodeURIComponent(`${issuer}:${user.email}`);
  const otpauthUrl = `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
  const qrDataUrl = await QRCode.toDataURL(otpauthUrl, {
    width: 240,
    margin: 2,
    color: { dark: '#0E2841', light: '#FFFFFF' }
  });
  return { secret, otpauthUrl, qrDataUrl };
}

module.exports = {
  ADMIN_MFA_COOKIE,
  ADMIN_MFA_TTL_MS,
  generateTotpSecret,
  hotp,
  verifyTotpCode,
  encryptSecret,
  decryptSecret,
  hashRecoveryCode,
  generateRecoveryCodes,
  checkMfaRateLimit,
  recordMfaFailure,
  clearMfaFailures,
  getClientIp,
  isIpAllowedForAdmin,
  signAdminMfaToken,
  setAdminMfaCookie,
  clearAdminMfaCookie,
  verifyAdminMfaCookie,
  logAdminSecurityEvent,
  buildTotpSetupPayload
};
