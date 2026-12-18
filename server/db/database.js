const { Pool, types } = require('pg');
const crypto = require('crypto');
const env = require('../config/env');
const { DEFAULT_TEMPLATE_QUIZ } = require('./seedData');
const { normalizeQuestionOptions } = require('../services/antiCheatShuffle');

// Chuyển đổi an toàn BIGINT (OID 20) và NUMERIC (OID 1700) từ chuỗi PG sang Number JS
// (an toàn trong phạm vi 2^53 - 1 = 9e15, bao phủ mọi epoch ms, số dư VNĐ và tổng token)
types.setTypeParser(20, (val) => (val === null ? null : Number(val)));
types.setTypeParser(1700, (val) => (val === null ? null : Number(val)));

function resolveSslOption(connectionString) {
  if (env.DATABASE_SSL === 'true' || env.DATABASE_SSL === '1') {
    return { rejectUnauthorized: false };
  }
  if (env.DATABASE_SSL === 'false' || env.DATABASE_SSL === '0') {
    return false;
  }
  const urlStr = String(connectionString || '');
  if (!urlStr || /sslmode=disable/i.test(urlStr)) return false;
  if (/\/\/[^/]*@(localhost|127\.0\.0\.1|::1)(:|\/)/i.test(urlStr)) {
    return false;
  }
  return { rejectUnauthorized: false };
}

function createPgPool() {
  const connectionString = env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      'Thiếu biến môi trường DATABASE_URL cho PostgreSQL! Vui lòng cấu hình DATABASE_URL trong .env (VD: postgresql://user:pass@host:5432/dbname) trước khi khởi động server.'
    );
  }

  const p = new Pool({
    connectionString,
    ssl: resolveSslOption(connectionString),
    max: env.PG_POOL_MAX || 15,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 15_000
  });

  p.on('error', (err) => {
    console.error('[PostgreSQL Pool Error]', err?.message || err);
  });

  return p;
}

let activePool = null;
let initPromise = null;

function getPool() {
  if (!activePool) {
    activePool = createPgPool();
  }
  return activePool;
}

/**
 * Cho phép thay thế pool khi chạy kiểm thử tích hợp cách ly
 */
function setPool(customPool) {
  activePool = customPool;
  initPromise = null;
}

async function query(text, params = []) {
  return getPool().query(text, params);
}

async function queryOne(text, params = []) {
  const res = await getPool().query(text, params);
  return res.rows[0] || null;
}

async function queryAll(text, params = []) {
  const res = await getPool().query(text, params);
  return res.rows;
}

/**
 * Thực thi transaction PostgreSQL nguyên tử (BEGIN ... COMMIT / ROLLBACK) trên 1 client riêng
 */
async function withTransaction(fn) {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const tx = {
      client,
      query: (text, params = []) => client.query(text, params),
      queryOne: async (text, params = []) => {
        const res = await client.query(text, params);
        return res.rows[0] || null;
      },
      queryAll: async (text, params = []) => {
        const res = await client.query(text, params);
        return res.rows;
      }
    };
    const result = await fn(tx);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // ignore rollback error
    }
    throw err;
  } finally {
    client.release();
  }
}

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    full_name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user',
    wallet_balance BIGINT NOT NULL DEFAULT 0,
    free_trials_used INTEGER NOT NULL DEFAULT 0,
    is_locked INTEGER NOT NULL DEFAULT 0,
    totp_secret_enc TEXT NOT NULL DEFAULT '',
    totp_enabled INTEGER NOT NULL DEFAULT 0,
    totp_recovery_hashes TEXT NOT NULL DEFAULT '[]',
    admin_token_version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  )`,

  `CREATE TABLE IF NOT EXISTS documents (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    original_name TEXT NOT NULL,
    file_type TEXT NOT NULL,
    file_size BIGINT NOT NULL,
    unit_count INTEGER NOT NULL DEFAULT 0,
    unit_label TEXT NOT NULL DEFAULT 'Mục',
    extracted_markdown TEXT NOT NULL,
    summary_markdown TEXT NOT NULL,
    outline_json TEXT NOT NULL DEFAULT '[]',
    char_count INTEGER NOT NULL DEFAULT 0,
    content_hash TEXT NOT NULL DEFAULT '',
    ai_summarized INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  )`,

  `CREATE TABLE IF NOT EXISTS ai_proposals (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    document_ids_json TEXT NOT NULL,
    user_prompt TEXT NOT NULL,
    proposals_json TEXT NOT NULL,
    model_used TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,

  `CREATE TABLE IF NOT EXISTS quiz_sets (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    source_proposal_id TEXT,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    goal_type TEXT NOT NULL DEFAULT 'minigame',
    room_theme TEXT NOT NULL DEFAULT 'default',
    total_questions INTEGER NOT NULL DEFAULT 0,
    estimated_duration_sec INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'ready',
    is_template INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,

  `CREATE TABLE IF NOT EXISTS questions (
    id TEXT PRIMARY KEY,
    quiz_set_id TEXT NOT NULL REFERENCES quiz_sets(id) ON DELETE CASCADE,
    order_index INTEGER NOT NULL,
    section TEXT NOT NULL DEFAULT '',
    source_ref TEXT NOT NULL DEFAULT '',
    difficulty TEXT NOT NULL DEFAULT 'medium',
    time_limit_sec INTEGER NOT NULL DEFAULT 20,
    reveal_duration_sec INTEGER NOT NULL DEFAULT 5,
    question_text TEXT NOT NULL,
    question_image TEXT NOT NULL DEFAULT '',
    question_type TEXT NOT NULL DEFAULT 'mcq',
    options_json TEXT NOT NULL,
    correct_index INTEGER NOT NULL,
    explanation TEXT NOT NULL DEFAULT ''
  )`,

  `CREATE TABLE IF NOT EXISTS quiz_sessions (
    id TEXT PRIMARY KEY,
    room_code TEXT UNIQUE NOT NULL,
    host_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    quiz_set_id TEXT,
    title TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'WAITING',
    custom_base_url TEXT NOT NULL DEFAULT '',
    snapshot_json TEXT NOT NULL,
    started_at BIGINT,
    finished_at BIGINT,
    created_at TEXT NOT NULL
  )`,

  `CREATE TABLE IF NOT EXISTS session_participants (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL REFERENCES quiz_sessions(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    student_code TEXT NOT NULL,
    attempt_token_hash TEXT NOT NULL DEFAULT '',
    score INTEGER NOT NULL DEFAULT 0,
    correct_count INTEGER NOT NULL DEFAULT 0,
    total_questions INTEGER NOT NULL DEFAULT 0,
    total_time_sec DOUBLE PRECISION NOT NULL DEFAULT 0,
    submitted INTEGER NOT NULL DEFAULT 0,
    joined_order INTEGER NOT NULL DEFAULT 1,
    joined_at TEXT NOT NULL,
    finished_at TEXT,
    UNIQUE(session_id, student_code)
  )`,

  `CREATE TABLE IF NOT EXISTS participant_answers (
    id TEXT PRIMARY KEY,
    participant_id TEXT NOT NULL REFERENCES session_participants(id) ON DELETE CASCADE,
    question_index INTEGER NOT NULL,
    selected_index INTEGER NOT NULL,
    question_id TEXT NOT NULL DEFAULT '',
    selected_option_id TEXT NOT NULL DEFAULT '',
    is_correct INTEGER NOT NULL DEFAULT 0,
    spent_sec DOUBLE PRECISION NOT NULL DEFAULT 0,
    earned_score INTEGER NOT NULL DEFAULT 0,
    answered_at TEXT NOT NULL,
    UNIQUE(participant_id, question_index)
  )`,

  `CREATE TABLE IF NOT EXISTS media_assets (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    file_name TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    file_size BIGINT NOT NULL,
    width INTEGER NOT NULL DEFAULT 0,
    height INTEGER NOT NULL DEFAULT 0,
    content_hash TEXT NOT NULL,
    file_data BYTEA,
    created_at TEXT NOT NULL
  )`,

  `CREATE TABLE IF NOT EXISTS primary_exam_sets (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    subject TEXT NOT NULL,
    grade INTEGER NOT NULL DEFAULT 1,
    term TEXT NOT NULL DEFAULT 'ck1',
    exam_term_code TEXT NOT NULL DEFAULT 'ck1',
    schema_version INTEGER NOT NULL DEFAULT 2,
    title TEXT NOT NULL,
    exam_term TEXT NOT NULL DEFAULT 'KIỂM TRA ĐỊNH KÌ CUỐI HỌC KÌ I',
    academic_year TEXT NOT NULL DEFAULT '2026 – 2027',
    duration_minutes INTEGER NOT NULL DEFAULT 40,
    school_name TEXT NOT NULL DEFAULT '',
    exam_count INTEGER NOT NULL DEFAULT 1,
    exams_json TEXT NOT NULL,
    prompt_used TEXT NOT NULL DEFAULT '',
    tokens_used BIGINT NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT ''
  )`,

  `CREATE TABLE IF NOT EXISTS secondary_exam_sets (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    subject TEXT NOT NULL,
    grade INTEGER NOT NULL,
    term TEXT NOT NULL DEFAULT 'ck1',
    exam_mode TEXT NOT NULL DEFAULT 'periodic_7991',
    duration_minutes INTEGER NOT NULL DEFAULT 60,
    school_name TEXT NOT NULL DEFAULT '',
    academic_year TEXT NOT NULL DEFAULT '2026 – 2027',
    title TEXT NOT NULL,
    prompt_used TEXT NOT NULL DEFAULT '',
    matrix_json TEXT NOT NULL DEFAULT '{}',
    spec_json TEXT NOT NULL DEFAULT '{}',
    exams_json TEXT NOT NULL DEFAULT '[]',
    exam_count INTEGER NOT NULL DEFAULT 1,
    tokens_used BIGINT NOT NULL DEFAULT 0,
    schema_version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,

  `CREATE TABLE IF NOT EXISTS highschool_exam_sets (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    subject TEXT NOT NULL,
    grade INTEGER NOT NULL,
    term TEXT NOT NULL DEFAULT 'ck1',
    exam_mode TEXT NOT NULL DEFAULT 'periodic_7991',
    orientation TEXT NOT NULL DEFAULT '',
    duration_minutes INTEGER NOT NULL DEFAULT 60,
    school_name TEXT NOT NULL DEFAULT '',
    academic_year TEXT NOT NULL DEFAULT '2026 – 2027',
    title TEXT NOT NULL,
    prompt_used TEXT NOT NULL DEFAULT '',
    matrix_json TEXT NOT NULL DEFAULT '{}',
    spec_json TEXT NOT NULL DEFAULT '{}',
    exams_json TEXT NOT NULL DEFAULT '[]',
    exam_count INTEGER NOT NULL DEFAULT 1,
    tokens_used BIGINT NOT NULL DEFAULT 0,
    schema_version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,

  `CREATE TABLE IF NOT EXISTS payment_orders (
    id TEXT PRIMARY KEY,
    order_code TEXT UNIQUE NOT NULL,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    purpose TEXT NOT NULL DEFAULT 'topup',
    expected_amount BIGINT NOT NULL,
    received_amount BIGINT NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'pending',
    sepay_tx_id TEXT UNIQUE,
    transfer_content TEXT NOT NULL DEFAULT '',
    metadata_json TEXT NOT NULL DEFAULT '{}',
    raw_webhook_json TEXT NOT NULL DEFAULT '',
    expires_at TEXT NOT NULL,
    paid_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,

  `CREATE TABLE IF NOT EXISTS wallet_ledger (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    order_id TEXT REFERENCES payment_orders(id) ON DELETE SET NULL,
    type TEXT NOT NULL,
    amount_vnd BIGINT NOT NULL,
    balance_before BIGINT NOT NULL,
    balance_after BIGINT NOT NULL,
    reference_type TEXT NOT NULL DEFAULT '',
    reference_id TEXT NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT '',
    actor_id TEXT NOT NULL DEFAULT 'system',
    created_at TEXT NOT NULL
  )`,

  `CREATE TABLE IF NOT EXISTS unmatched_webhooks (
    id TEXT PRIMARY KEY,
    sepay_tx_id TEXT UNIQUE NOT NULL,
    gateway TEXT NOT NULL DEFAULT '',
    account_number TEXT NOT NULL DEFAULT '',
    amount_vnd BIGINT NOT NULL,
    transfer_content TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'unassigned',
    assigned_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    resolved_by TEXT,
    resolved_note TEXT NOT NULL DEFAULT '',
    raw_payload_json TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    resolved_at TEXT
  )`,

  `CREATE TABLE IF NOT EXISTS admin_audit_logs (
    id TEXT PRIMARY KEY,
    admin_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    action TEXT NOT NULL,
    target_type TEXT NOT NULL DEFAULT '',
    target_id TEXT NOT NULL DEFAULT '',
    reason TEXT NOT NULL DEFAULT '',
    before_json TEXT NOT NULL DEFAULT '{}',
    after_json TEXT NOT NULL DEFAULT '{}',
    ip_address TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  )`,

  `CREATE TABLE IF NOT EXISTS ai_token_usage (
    id TEXT PRIMARY KEY,
    user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    feature_agent TEXT NOT NULL,
    provider TEXT NOT NULL DEFAULT 'gemini',
    model TEXT NOT NULL DEFAULT '',
    input_tokens BIGINT NOT NULL DEFAULT 0,
    output_tokens BIGINT NOT NULL DEFAULT 0,
    cached_tokens BIGINT NOT NULL DEFAULT 0,
    total_tokens BIGINT NOT NULL DEFAULT 0,
    latency_ms BIGINT NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'success',
    error_message TEXT NOT NULL DEFAULT '',
    projected_cost_usd DOUBLE PRECISION NOT NULL DEFAULT 0,
    actual_cost_usd DOUBLE PRECISION NOT NULL DEFAULT 0,
    exchange_rate_vnd INTEGER NOT NULL DEFAULT 25500,
    source_ref TEXT UNIQUE,
    metadata_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL
  )`,

  `CREATE TABLE IF NOT EXISTS ai_model_pricing (
    model_key TEXT PRIMARY KEY,
    display_name TEXT NOT NULL,
    provider TEXT NOT NULL DEFAULT 'gemini',
    input_usd_per_1m DOUBLE PRECISION NOT NULL DEFAULT 0,
    output_usd_per_1m DOUBLE PRECISION NOT NULL DEFAULT 0,
    cached_input_usd_per_1m DOUBLE PRECISION NOT NULL DEFAULT 0,
    is_free_tier INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL
  )`,

  `CREATE TABLE IF NOT EXISTS ai_telemetry_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,

  `CREATE TABLE IF NOT EXISTS saved_image_exam_files (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    file_name TEXT NOT NULL,
    file_path TEXT NOT NULL DEFAULT '',
    file_data BYTEA,
    file_size BIGINT NOT NULL DEFAULT 0,
    page_count INTEGER NOT NULL DEFAULT 1,
    question_count INTEGER NOT NULL DEFAULT 0,
    include_answers INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL
  )`,

  `CREATE TABLE IF NOT EXISTS app_ui_settings (
    setting_key TEXT PRIMARY KEY,
    value_json JSONB NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    updated_by TEXT NOT NULL DEFAULT 'admin',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,

  `CREATE TABLE IF NOT EXISTS sepay_webhook_logs (
    id TEXT PRIMARY KEY,
    http_status INTEGER NOT NULL DEFAULT 200,
    auth_ok INTEGER NOT NULL DEFAULT 0,
    auth_scheme TEXT NOT NULL DEFAULT '',
    matched INTEGER NOT NULL DEFAULT 0,
    outcome TEXT NOT NULL DEFAULT '',
    error_message TEXT NOT NULL DEFAULT '',
    sepay_tx_id TEXT NOT NULL DEFAULT '',
    order_code TEXT NOT NULL DEFAULT '',
    amount_vnd BIGINT NOT NULL DEFAULT 0,
    gateway TEXT NOT NULL DEFAULT '',
    account_number TEXT NOT NULL DEFAULT '',
    transfer_content TEXT NOT NULL DEFAULT '',
    raw_payload_json TEXT NOT NULL DEFAULT '',
    ip_address TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  )`,

  `CREATE TABLE IF NOT EXISTS wallet_holds (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    hold_kind TEXT NOT NULL,
    held_amount_vnd BIGINT NOT NULL DEFAULT 0,
    settled_amount_vnd BIGINT NOT NULL DEFAULT 0,
    refunded_amount_vnd BIGINT NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'held',
    reference_type TEXT NOT NULL DEFAULT '',
    reference_id TEXT NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    resolved_at TEXT
  )`
];

const ALTER_AND_INDEX_STATEMENTS = [
  `ALTER TABLE media_assets ADD COLUMN IF NOT EXISTS file_data BYTEA`,
  `ALTER TABLE saved_image_exam_files ADD COLUMN IF NOT EXISTS file_data BYTEA`,
  `CREATE INDEX IF NOT EXISTS idx_documents_user ON documents(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_documents_user_hash ON documents(user_id, content_hash)`,
  `CREATE INDEX IF NOT EXISTS idx_quiz_sets_user ON quiz_sets(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_questions_quiz ON questions(quiz_set_id, order_index)`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_host ON quiz_sessions(host_user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_room ON quiz_sessions(room_code)`,
  `CREATE INDEX IF NOT EXISTS idx_participants_session ON session_participants(session_id)`,
  `CREATE INDEX IF NOT EXISTS idx_media_user_hash ON media_assets(user_id, content_hash)`,
  `CREATE INDEX IF NOT EXISTS idx_primary_exams_user ON primary_exam_sets(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_secondary_exam_sets_user ON secondary_exam_sets(user_id, updated_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_highschool_exam_sets_user ON highschool_exam_sets(user_id, updated_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_payment_orders_user ON payment_orders(user_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_payment_orders_status ON payment_orders(status, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_wallet_ledger_user ON wallet_ledger(user_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_wallet_ledger_type ON wallet_ledger(type, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_unmatched_status ON unmatched_webhooks(status, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_admin_audit_created ON admin_audit_logs(created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_ai_token_usage_created ON ai_token_usage(created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_ai_token_usage_user_created ON ai_token_usage(user_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_ai_token_usage_agent ON ai_token_usage(feature_agent, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_ai_token_usage_model ON ai_token_usage(model, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_saved_img_files_user ON saved_image_exam_files(user_id, expires_at)`,
  `CREATE INDEX IF NOT EXISTS idx_saved_img_files_exp ON saved_image_exam_files(expires_at)`,
  `CREATE INDEX IF NOT EXISTS idx_sepay_webhook_logs_created ON sepay_webhook_logs(created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_wallet_holds_user_created ON wallet_holds(user_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_wallet_holds_status_exp ON wallet_holds(status, expires_at)`
];

const DEFAULT_AI_MODELS = [
  ['gemini-2.5-flash', 'Gemini 2.5 Flash', 'gemini', 0.30, 2.50, 0.03, 1],
  ['gemini-2.5-flash-lite', 'Gemini 2.5 Flash-Lite', 'gemini', 0.10, 0.40, 0.01, 1],
  ['gemini-2.5-pro', 'Gemini 2.5 Pro', 'gemini', 1.25, 10.00, 0.125, 0],
  ['gemini-2.0-flash', 'Gemini 2.0 Flash', 'gemini', 0.10, 0.40, 0.025, 1],
  ['gemini-3-flash-preview', 'Gemini 3 Flash Preview', 'gemini', 0.30, 2.50, 0.03, 1],
  ['gemini-3.1-pro-preview', 'Gemini 3.1 Pro Preview', 'gemini', 1.25, 10.00, 0.125, 0],
  ['gpt-4o-mini', 'OpenAI GPT-4o Mini', 'openai', 0.15, 0.60, 0.075, 1],
  ['gpt-4o', 'OpenAI GPT-4o', 'openai', 2.50, 10.00, 1.25, 0],
  ['gpt-4.1-mini', 'OpenAI GPT-4.1 Mini', 'openai', 0.40, 1.60, 0.10, 1],
  ['gpt-4.1', 'OpenAI GPT-4.1', 'openai', 2.00, 8.00, 0.50, 0]
];

async function initDatabase() {
  if (initPromise) return initPromise;

  initPromise = (async () => {
    for (const stmt of SCHEMA_STATEMENTS) {
      await query(stmt);
    }
    for (const stmt of ALTER_AND_INDEX_STATEMENTS) {
      await query(stmt);
    }

    const nowIso = new Date().toISOString();
    for (const m of DEFAULT_AI_MODELS) {
      await query(
        `INSERT INTO ai_model_pricing
          (model_key, display_name, provider, input_usd_per_1m, output_usd_per_1m, cached_input_usd_per_1m, is_free_tier, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (model_key) DO NOTHING`,
        [...m, nowIso]
      );
    }

    await query(
      `INSERT INTO ai_telemetry_settings (key, value, updated_at)
       VALUES ('usd_to_vnd_rate', '25500', $1)
       ON CONFLICT (key) DO NOTHING`,
      [nowIso]
    );
  })().catch((err) => {
    initPromise = null;
    throw err;
  });

  return initPromise;
}

async function closeDatabase() {
  if (activePool) {
    const p = activePool;
    activePool = null;
    initPromise = null;
    await p.end();
  }
}

function newId(prefix) {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

function computeEstimatedDuration(questions) {
  return questions.reduce(
    (sum, q) => sum + (Number(q.timeLimitSec) || 20) + (Number(q.revealDurationSec) || 5),
    env.PREPARE_DURATION_SEC
  );
}

async function seedDefaultTemplateQuiz(userId) {
  const now = new Date().toISOString();
  const quizId = newId('quiz');
  const totalQuestions = DEFAULT_TEMPLATE_QUIZ.questions.length;
  const estSec = computeEstimatedDuration(DEFAULT_TEMPLATE_QUIZ.questions);

  await withTransaction(async (tx) => {
    await tx.query(
      `INSERT INTO quiz_sets (id, user_id, source_proposal_id, title, description, goal_type, total_questions, estimated_duration_sec, status, is_template, created_at, updated_at)
       VALUES ($1, $2, NULL, $3, $4, $5, $6, $7, 'ready', 1, $8, $9)`,
      [
        quizId,
        userId,
        DEFAULT_TEMPLATE_QUIZ.title,
        DEFAULT_TEMPLATE_QUIZ.description,
        DEFAULT_TEMPLATE_QUIZ.goalType,
        totalQuestions,
        estSec,
        now,
        now
      ]
    );

    for (let idx = 0; idx < DEFAULT_TEMPLATE_QUIZ.questions.length; idx += 1) {
      const q = DEFAULT_TEMPLATE_QUIZ.questions[idx];
      const qId = newId('q');
      const normalizedOpts = normalizeQuestionOptions(q.options, q.correctIndex, qId);
      await tx.query(
        `INSERT INTO questions (id, quiz_set_id, order_index, section, source_ref, difficulty, time_limit_sec, reveal_duration_sec, question_text, options_json, correct_index, explanation)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
        [
          qId,
          quizId,
          idx,
          q.section || '',
          q.sourceRef || '',
          q.difficulty || 'medium',
          Number(q.timeLimitSec) || 20,
          Number(q.revealDurationSec) || 5,
          q.question,
          JSON.stringify(normalizedOpts),
          Number(q.correctIndex),
          q.explanation || ''
        ]
      );
    }
  });

  return quizId;
}

module.exports = {
  get pool() {
    return getPool();
  },
  getPool,
  setPool,
  query,
  queryOne,
  queryAll,
  withTransaction,
  initDatabase,
  closeDatabase,
  newId,
  computeEstimatedDuration,
  seedDefaultTemplateQuiz
};
