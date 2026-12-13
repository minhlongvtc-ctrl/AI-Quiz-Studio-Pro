const crypto = require('crypto');
const env = require('../config/env');

function signMediaToken(id, expiresAt = Math.floor(Date.now() / 1000) + 7200) {
  const payload = `${id}.${expiresAt}`;
  const signature = crypto.createHmac('sha256', env.JWT_SECRET).update(payload).digest('base64url');
  return `${expiresAt}.${signature}`;
}

function verifyMediaToken(id, token) {
  const [expires, signature] = String(token || '').split('.');
  const expiresAt = Number(expires);
  if (!expiresAt || expiresAt < Math.floor(Date.now() / 1000) || !signature) return false;
  const expected = signMediaToken(id, expiresAt).split('.')[1];
  return signature.length === expected.length && crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
}

function signedMediaUrl(id) {
  return `/api/media/${encodeURIComponent(id)}?token=${encodeURIComponent(signMediaToken(id))}`;
}

module.exports = { signMediaToken, verifyMediaToken, signedMediaUrl };
