const crypto = require('crypto');

const CSRF_COOKIE = '__Host-quiz_csrf';
const buckets = new Map();

function requestId(req, res, next) {
  const id = String(req.get('x-request-id') || crypto.randomUUID()).slice(0, 80);
  req.requestId = id;
  res.setHeader('X-Request-Id', id);
  next();
}

function securityHeaders(req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive, nosnippet');
  if (req.secure) res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  if (req.path.startsWith('/api/')) res.setHeader('Cache-Control', 'private, no-store');
  next();
}

function csrfProtection(req, res, next) {
  const csrfCookieName = req.secure ? CSRF_COOKIE : 'quiz_csrf';
  if (!req.cookies?.[csrfCookieName]) {
    res.cookie(csrfCookieName, crypto.randomBytes(32).toString('hex'), {
      httpOnly: false,
      secure: Boolean(req.secure),
      sameSite: 'lax',
      path: '/'
    });
  }

  const mutating = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method);
  const authenticated = Boolean(req.cookies?.['__Host-quiz_studio_token'] || req.cookies?.quiz_studio_token);
  if (!mutating || !authenticated || !req.path.startsWith('/api/') || req.path === '/api/billing/sepay-webhook') {
    return next();
  }

  const origin = req.get('origin');
  const host = req.get('host');
  if (origin) {
    try {
      if (new URL(origin).host !== host) return res.status(403).json({ error: 'Origin không hợp lệ.' });
    } catch {
      return res.status(403).json({ error: 'Origin không hợp lệ.' });
    }
  }

  const cookieToken = req.cookies[csrfCookieName];
  const headerToken = req.get('x-csrf-token');
  if (!cookieToken || !headerToken || cookieToken.length !== headerToken.length ||
      !crypto.timingSafeEqual(Buffer.from(cookieToken), Buffer.from(headerToken))) {
    return res.status(403).json({ error: 'CSRF token không hợp lệ.' });
  }
  next();
}

function rateLimit({ windowMs = 60_000, max = 120, key = (req) => req.ip } = {}) {
  return (req, res, next) => {
    const now = Date.now();
    const bucketKey = String(key(req));
    const current = buckets.get(bucketKey);
    if (!current || now - current.startedAt >= windowMs) {
      buckets.set(bucketKey, { startedAt: now, count: 1 });
      return next();
    }
    current.count += 1;
    if (current.count > max) {
      res.setHeader('Retry-After', Math.ceil((windowMs - (now - current.startedAt)) / 1000));
      return res.status(429).json({ error: 'Quá nhiều yêu cầu. Vui lòng thử lại sau.' });
    }
    next();
  };
}

function errorHandler(err, req, res, _next) {
  console.error(JSON.stringify({ event: 'request_error', requestId: req.requestId, status: err.statusCode || 500, message: err.message }));
  res.status(err.statusCode || 500).json({ error: 'Yêu cầu không thể xử lý.', requestId: req.requestId });
}

module.exports = { CSRF_COOKIE, requestId, securityHeaders, csrfProtection, rateLimit, errorHandler };
