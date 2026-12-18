const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const NODE_ENV = process.env.NODE_ENV || 'development';
if (NODE_ENV === 'production' && (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32)) {
  throw new Error('JWT_SECRET must be configured with at least 32 characters in production.');
}

const ROOT_DIR = path.resolve(__dirname, '../..');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const MEDIA_DIR = path.join(DATA_DIR, 'media');

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });
if (!fs.existsSync(MEDIA_DIR)) fs.mkdirSync(MEDIA_DIR, { recursive: true });

module.exports = {
  ROOT_DIR,
  DATA_DIR,
  UPLOAD_DIR,
  MEDIA_DIR,
  DB_PATH: path.join(DATA_DIR, 'quiz.db'), // Chỉ dùng cho script di trú dữ liệu cũ (migrateSqliteToPg.js)
  DATABASE_URL: (process.env.DATABASE_URL || '').trim(),
  DATABASE_SSL: (process.env.DATABASE_SSL || '').trim().toLowerCase(),
  PG_POOL_MAX: Math.max(2, Number(process.env.PG_POOL_MAX) || 15),
  PORT: Number(process.env.PORT) || 3000,
  NODE_ENV,
  JWT_SECRET: process.env.JWT_SECRET || 'local-development-only-secret-change-me-32chars',
  GEMINI_API_KEY: (process.env.GEMINI_API_KEY || '').trim(),
  GEMINI_MODEL: (process.env.GEMINI_MODEL || 'gemini-3.5-flash').trim(),
  GEMINI_FALLBACK_MODELS: (
    process.env.GEMINI_FALLBACK_MODELS || 'gemini-3.5-flash-lite,gemini-2.5-flash'
  )
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  GEMINI_THINKING_LEVEL: (process.env.GEMINI_THINKING_LEVEL || 'MEDIUM').trim().toUpperCase(),
  // Optional secondary AI providers (cross-provider fallback / active switch when configured in .env)
  // Hỗ trợ cả OpenAI chính thức (https://api.openai.com/v1), GitHub Models Free (https://models.inference.ai.azure.com),
  // hoặc OpenRouter Free (https://openrouter.ai/api/v1)
  AI_PRIMARY_PROVIDER: (process.env.AI_PRIMARY_PROVIDER || 'gemini').trim().toLowerCase(),
  OPENAI_API_KEY: (process.env.OPENAI_API_KEY || '').trim(),
  OPENAI_BASE_URL: (process.env.OPENAI_BASE_URL || 'https://models.github.ai/inference').trim().replace(/\/+$/, ''),
  OPENAI_MODEL: (process.env.OPENAI_MODEL || 'openai/gpt-4o-mini').trim(),
  GROQ_API_KEY: (process.env.GROQ_API_KEY || '').trim(),
  GROQ_MODEL: (process.env.GROQ_MODEL || 'llama-3.3-70b-versatile').trim(),
  PUBLIC_URL: (process.env.PUBLIC_URL || '').trim(),
  RENDER_EXTERNAL_URL: (process.env.RENDER_EXTERNAL_URL || '').trim(),
  PREPARE_DURATION_SEC:
    process.env.PREPARE_DURATION_SEC !== undefined
      ? Number(process.env.PREPARE_DURATION_SEC)
      : 3,
  DEFAULT_ANSWER_DURATION_SEC: Number(process.env.DEFAULT_ANSWER_DURATION_SEC) || 20,
  DEFAULT_REVEAL_DURATION_SEC: Number(process.env.DEFAULT_REVEAL_DURATION_SEC) || 5,
  MAX_UPLOAD_MB: Math.max(1, Number(process.env.MAX_UPLOAD_MB) || 100),
  // Billing, SePay VietQR & Admin Portal configuration
  // Bảo mật tối cao: KHÔNG tự phong Admin qua .env; chỉ cấp quyền qua CLI nội bộ (server/scripts/manageAdmin.js)
  // Tùy chọn khóa IP cho Admin (VD: 127.0.0.1,::1,203.113.x.x). Để trống = cho phép mọi IP nhưng vẫn bắt buộc 2FA.
  ADMIN_ALLOWED_IPS: (process.env.ADMIN_ALLOWED_IPS || '')
    .split(',')
    .map((ip) => ip.trim())
    .filter(Boolean),
  VIETQR_BANK_ID: (process.env.VIETQR_BANK_ID || 'MB').trim().toUpperCase(),
  VIETQR_ACCOUNT_NO: (process.env.VIETQR_ACCOUNT_NO || '0000000000').trim(),
  VIETQR_ACCOUNT_NAME: (process.env.VIETQR_ACCOUNT_NAME || 'AI QUIZ STUDIO').trim().toUpperCase(),
  SEPAY_WEBHOOK_SECRET: (process.env.SEPAY_WEBHOOK_SECRET || 'dev-sepay-secret-change-in-prod').trim(),
  PRICE_PER_EXAM_VND: Number(process.env.PRICE_PER_EXAM_VND) || 5000,
  MAX_PACK_PRICE_VND: Number(process.env.MAX_PACK_PRICE_VND) || 50000,
  // Email Verification & Promotional Event configuration
  // Tạm tắt bắt buộc kích hoạt email mặc định (false); bật thành true khi đã lên domain & mail server riêng
  REQUIRE_EMAIL_VERIFICATION: ['true', '1', 'yes'].includes(
    (process.env.REQUIRE_EMAIL_VERIFICATION || 'false').trim().toLowerCase()
  ),
  EMAIL_PROVIDER: (
    process.env.EMAIL_PROVIDER || (NODE_ENV === 'production' ? 'resend' : 'console')
  )
    .trim()
    .toLowerCase(),
  EMAIL_FROM: (
    process.env.EMAIL_FROM || 'AI Quiz Studio Pro <no-reply@aiquizstudio.vn>'
  ).trim(),
  RESEND_API_KEY: (process.env.RESEND_API_KEY || '').trim(),
  SMTP_HOST: (process.env.SMTP_HOST || '').trim(),
  SMTP_PORT: Number(process.env.SMTP_PORT) || 587,
  SMTP_USER: (process.env.SMTP_USER || '').trim(),
  SMTP_PASS: (process.env.SMTP_PASS || '').trim(),
  SMTP_SECURE: ['true', '1', 'yes'].includes(
    (process.env.SMTP_SECURE || '').trim().toLowerCase()
  )
};
