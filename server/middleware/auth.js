const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { db } = require('../db/database');

const COOKIE_NAME = env.NODE_ENV === 'production' ? '__Host-quiz_studio_token' : 'quiz_studio_token';

function signToken(user) {
  return jwt.sign(
    { sub: user.id, email: user.email, fullName: user.full_name || user.fullName },
    env.JWT_SECRET,
    { expiresIn: '7d' }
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

function attachUser(req, res, next) {
  const token = extractToken(req);
  if (!token) {
    req.user = null;
    return next();
  }
  try {
    const payload = jwt.verify(token, env.JWT_SECRET);
    const row = db
      .prepare('SELECT id, email, full_name, created_at FROM users WHERE id = ?')
      .get(payload.sub);
    req.user = row
      ? {
          id: row.id,
          email: row.email,
          fullName: row.full_name,
          createdAt: row.created_at
        }
      : null;
  } catch {
    req.user = null;
  }
  return next();
}

function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Vui lòng đăng nhập để tiếp tục.' });
  }
  return next();
}

module.exports = {
  COOKIE_NAME,
  signToken,
  setAuthCookie,
  clearAuthCookie,
  attachUser,
  requireAuth
};
