const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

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
  DB_PATH: path.join(DATA_DIR, 'quiz.db'),
  PORT: Number(process.env.PORT) || 3000,
  NODE_ENV: process.env.NODE_ENV || 'development',
  JWT_SECRET: process.env.JWT_SECRET || 'dev-secret-dat-quiz-studio-change-in-prod',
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
  OPENAI_BASE_URL: (process.env.OPENAI_BASE_URL || 'https://models.inference.ai.azure.com').trim().replace(/\/+$/, ''),
  OPENAI_MODEL: (process.env.OPENAI_MODEL || 'gpt-4o-mini').trim(),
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
  MAX_UPLOAD_MB: 25
};
