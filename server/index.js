const express = require('express');
const cookieParser = require('cookie-parser');
const path = require('path');
const fs = require('fs');
const env = require('./config/env');
const { attachUser, requireAdmin } = require('./middleware/auth');
const dbApi = require('./db/database');
const { initDatabase, closeDatabase, query } = dbApi;
const { requestId, securityHeaders, csrfProtection, rateLimit, errorHandler } = require('./middleware/security');
const roomMgr = require('./services/roomManager');
const billing = require('./services/billingService');

const authRoutes = require('./routes/auth.routes');
const uploadsRoutes = require('./routes/uploads.routes');
const documentsRoutes = require('./routes/documents.routes');
const aiRoutes = require('./routes/ai.routes');
const quizzesRoutes = require('./routes/quizzes.routes');
const roomsRoutes = require('./routes/rooms.routes');
const mediaRoutes = require('./routes/media.routes');
const primaryExamsRoutes = require('./routes/primaryExams.routes');
const secondaryExamsRoutes = require('./routes/secondaryExams.routes');
const highschoolExamsRoutes = require('./routes/highschoolExams.routes');
const billingRoutes = require('./routes/billing.routes');
const adminSecurityRoutes = require('./routes/adminSecurity.routes');
const adminRoutes = require('./routes/admin.routes');
const imageExamsRoutes = require('./routes/imageExams.routes');
const eventsRoutes = require('./routes/events.routes');
const createAnimationSettingsRouter = require('./routes/animationSettings.routes');
const createTypographySettingsRouter = require('./routes/typographySettings.routes');

const app = express();
app.set('trust proxy', 1);

app.use(express.json({ limit: '10mb' }));
app.use(cookieParser());
app.use(requestId);
app.use(securityHeaders);
app.use(csrfProtection);
app.use(attachUser);

// Bảo mật & Chống công cụ tìm kiếm lập chỉ mục (Anti-Indexing)
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive, nosnippet');
  if (req.path.startsWith('/api/')) {
    // Mặc định cấm cache công cộng cho toàn bộ API (các endpoint đọc riêng tư sẽ ghi đè bằng private + ETag)
    res.setHeader('Cache-Control', 'private, no-store');
  }
  next();
});

// robots.txt chặn bot tìm kiếm truy cập các đường dẫn tài liệu / phòng thi
app.get('/robots.txt', (req, res) => {
  res.type('text/plain');
  res.send(
    [
      'User-agent: *',
      'Disallow: /api/',
      'Disallow: /studio',
      'Disallow: /import',
      'Disallow: /quizzes/',
      'Disallow: /dashboard',
      'Disallow: /primary-studio',
      'Disallow: /secondary-studio',
      'Disallow: /highschool-studio',
      'Disallow: /account',
      'Disallow: /admin',
      'Disallow: /verify-email',
      'Disallow: /host/',
      'Disallow: /play/'
    ].join('\n')
  );
});

// Healthcheck (kiểm tra cả kết nối PostgreSQL)
app.get('/healthz', async (req, res) => {
  try {
    await query('SELECT 1');
    return res.json({ ok: true, service: 'ai-quiz-studio', database: 'postgresql' });
  } catch (err) {
    console.error('[Healthz DB Error]', err?.message || err);
    return res.status(503).json({ ok: false, service: 'ai-quiz-studio', database: 'disconnected' });
  }
});

// API Routes
app.use('/api/auth', rateLimit({ windowMs: 60_000, max: 30, key: (req) => `auth:${req.ip}` }), authRoutes);
app.use('/api/uploads', uploadsRoutes);
app.use('/api/documents', documentsRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/quizzes', quizzesRoutes);
app.use('/api/rooms', rateLimit({ windowMs: 60_000, max: 240, key: (req) => `room:${req.ip}` }), roomsRoutes);
app.use('/api/media', mediaRoutes);
app.use('/api/primary-exams', primaryExamsRoutes);
app.use('/api/secondary-exams', secondaryExamsRoutes);
app.use('/api/highschool-exams', highschoolExamsRoutes);
app.use('/api/billing', billingRoutes);
app.use('/api', eventsRoutes);
app.use('/api', createAnimationSettingsRouter(dbApi, requireAdmin));
app.use('/api', createTypographySettingsRouter(dbApi, requireAdmin));
app.use('/api/admin/security', adminSecurityRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/image-exams', imageExamsRoutes);

// Trả JSON 404 chuẩn cho mọi API không tồn tại (tránh trả HTML Express mặc định)
app.all('/api/*', (req, res) => {
  res.status(404).json({
    error: `Không tìm thấy API ${req.method} ${req.path}.`
  });
});

// Serve built React Frontend (client/dist)
const clientDistDir = path.join(env.ROOT_DIR, 'client', 'dist');
if (fs.existsSync(clientDistDir)) {
  app.use(express.static(clientDistDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    return res.sendFile(path.join(clientDistDir, 'index.html'));
  });
} else {
  app.get('/', (req, res) => {
    res.send(
      '<h1>AI Quiz Studio Backend đang chạy!</h1><p>Chưa build frontend (<code>client/dist</code>). Hãy chạy <code>npm run build</code> hoặc mở Vite dev server.</p>'
    );
  });
}

// Global error handler
app.use(errorHandler);
/*
app.use((err, req, res, _next) => {
  console.error('Unhandled API error:', err);
  res.status(err.statusCode || 500).json({ error: err.message || 'Lỗi máy chủ nội bộ.' });
});
*/

async function startServer() {
  await initDatabase();

  // Tự động quét hoàn mọi lệnh tạm giữ bị treo từ phiên chạy trước (nếu server từng restart/OOM giữa chừng)
  try {
    const recovered = await billing.recoverExpiredWalletHolds();
    if (recovered.releasedCount > 0) {
      console.log(
        `[WalletHolds] Đã tự động hoàn ${recovered.releasedCount} lệnh treo (${recovered.refundedVndTotal.toLocaleString('vi-VN')}đ, ${recovered.restoredTrialsCount} lượt miễn phí).`
      );
    }
  } catch (err) {
    console.warn('[WalletHolds] Startup recovery warning:', err?.message || err);
  }

  const server = app.listen(env.PORT, '0.0.0.0', () => {
    const ip = roomMgr.getLocalIPv4();
    const publicBase = roomMgr.normalizeBaseUrl(env.PUBLIC_URL || env.RENDER_EXTERNAL_URL);
    console.log('\n======================================================');
    console.log('  AI QUIZ STUDIO & LIVE QUIZ SERVER');
    console.log('======================================================');
    console.log(`  Database       : PostgreSQL (Pool max=${env.PG_POOL_MAX})`);
    console.log(`  Local Webapp   : http://localhost:${env.PORT}`);
    console.log(`  LAN Network    : http://${ip}:${env.PORT}`);
    console.log(`  Max Upload     : ${env.MAX_UPLOAD_MB}MB / file`);
    console.log(`  Gemini API Key : ${env.GEMINI_API_KEY ? 'Configured (' + env.GEMINI_MODEL + ')' : 'Not set in .env (can set in Studio UI)'}`);
    if (publicBase) {
      console.log(`  Public URL     : ${publicBase}`);
    }
    console.log('======================================================\n');
  });

  // Tăng thời gian chờ request để hỗ trợ tải lên các tệp dung lượng lớn trên đường truyền chậm
  server.requestTimeout = 10 * 60 * 1000;
  server.keepAliveTimeout = 65 * 1000;
  server.headersTimeout = 66 * 1000;

  let shuttingDown = false;
  const gracefulShutdown = (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`\n[Server] Nhận tín hiệu ${signal}, đang đóng kết nối...`);
    server.close(async () => {
      try {
        await closeDatabase();
      } catch (err) {
        console.error('[Server] Lỗi đóng PostgreSQL pool:', err?.message || err);
      }
      process.exit(0);
    });
  };
  process.once('SIGINT', () => gracefulShutdown('SIGINT'));
  process.once('SIGTERM', () => gracefulShutdown('SIGTERM'));

  return server;
}

if (require.main === module) {
  startServer().catch((err) => {
    console.error('[Startup Fatal] Không thể khởi động máy chủ PostgreSQL:', err?.message || err);
    process.exit(1);
  });
}

module.exports = { app, startServer };
