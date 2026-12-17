const { DatabaseSync } = require('node:sqlite');
const crypto = require('crypto');
const env = require('../config/env');
const { DEFAULT_TEMPLATE_QUIZ } = require('./seedData');
const { normalizeQuestionOptions } = require('../services/antiCheatShuffle');

const db = new DatabaseSync(env.DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    full_name TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS documents (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    original_name TEXT NOT NULL,
    file_type TEXT NOT NULL,
    file_size INTEGER NOT NULL,
    unit_count INTEGER NOT NULL DEFAULT 0,
    unit_label TEXT NOT NULL DEFAULT 'Mục',
    extracted_markdown TEXT NOT NULL,
    summary_markdown TEXT NOT NULL,
    outline_json TEXT NOT NULL DEFAULT '[]',
    char_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS ai_proposals (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    document_ids_json TEXT NOT NULL,
    user_prompt TEXT NOT NULL,
    proposals_json TEXT NOT NULL,
    model_used TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS quiz_sets (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    source_proposal_id TEXT,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    goal_type TEXT NOT NULL DEFAULT 'minigame',
    total_questions INTEGER NOT NULL DEFAULT 0,
    estimated_duration_sec INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'ready',
    is_template INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS questions (
    id TEXT PRIMARY KEY,
    quiz_set_id TEXT NOT NULL,
    order_index INTEGER NOT NULL,
    section TEXT NOT NULL DEFAULT '',
    source_ref TEXT NOT NULL DEFAULT '',
    difficulty TEXT NOT NULL DEFAULT 'medium',
    time_limit_sec INTEGER NOT NULL DEFAULT 20,
    reveal_duration_sec INTEGER NOT NULL DEFAULT 5,
    question_text TEXT NOT NULL,
    options_json TEXT NOT NULL,
    correct_index INTEGER NOT NULL,
    explanation TEXT NOT NULL DEFAULT '',
    FOREIGN KEY (quiz_set_id) REFERENCES quiz_sets(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS quiz_sessions (
    id TEXT PRIMARY KEY,
    room_code TEXT UNIQUE NOT NULL,
    host_user_id TEXT NOT NULL,
    quiz_set_id TEXT,
    title TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'WAITING',
    custom_base_url TEXT NOT NULL DEFAULT '',
    snapshot_json TEXT NOT NULL,
    started_at INTEGER,
    finished_at INTEGER,
    created_at TEXT NOT NULL,
    FOREIGN KEY (host_user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS session_participants (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    name TEXT NOT NULL,
    student_code TEXT NOT NULL,
    score INTEGER NOT NULL DEFAULT 0,
    correct_count INTEGER NOT NULL DEFAULT 0,
    total_questions INTEGER NOT NULL DEFAULT 0,
    total_time_sec REAL NOT NULL DEFAULT 0,
    submitted INTEGER NOT NULL DEFAULT 0,
    joined_order INTEGER NOT NULL DEFAULT 1,
    joined_at TEXT NOT NULL,
    finished_at TEXT,
    UNIQUE(session_id, student_code),
    FOREIGN KEY (session_id) REFERENCES quiz_sessions(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS participant_answers (
    id TEXT PRIMARY KEY,
    participant_id TEXT NOT NULL,
    question_index INTEGER NOT NULL,
    selected_index INTEGER NOT NULL,
    is_correct INTEGER NOT NULL DEFAULT 0,
    spent_sec REAL NOT NULL DEFAULT 0,
    earned_score INTEGER NOT NULL DEFAULT 0,
    answered_at TEXT NOT NULL,
    UNIQUE(participant_id, question_index),
    FOREIGN KEY (participant_id) REFERENCES session_participants(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_documents_user ON documents(user_id);
  CREATE INDEX IF NOT EXISTS idx_quiz_sets_user ON quiz_sets(user_id);
  CREATE INDEX IF NOT EXISTS idx_questions_quiz ON questions(quiz_set_id, order_index);
  CREATE INDEX IF NOT EXISTS idx_sessions_host ON quiz_sessions(host_user_id);
  CREATE INDEX IF NOT EXISTS idx_sessions_room ON quiz_sessions(room_code);
  CREATE INDEX IF NOT EXISTS idx_participants_session ON session_participants(session_id);
`);

// Safe migration: add room_theme column to quiz_sets if missing
try {
  const cols = db.prepare('PRAGMA table_info(quiz_sets)').all();
  if (!cols.some((c) => c.name === 'room_theme')) {
    db.exec("ALTER TABLE quiz_sets ADD COLUMN room_theme TEXT NOT NULL DEFAULT 'default';");
  }
} catch (err) {
  console.error('Migration room_theme warning:', err.message);
}

// Safe migration: add ID-based columns to participant_answers
try {
  const ansCols = db.prepare('PRAGMA table_info(participant_answers)').all();
  if (!ansCols.some((c) => c.name === 'question_id')) {
    db.exec("ALTER TABLE participant_answers ADD COLUMN question_id TEXT NOT NULL DEFAULT '';");
  }
  if (!ansCols.some((c) => c.name === 'selected_option_id')) {
    db.exec("ALTER TABLE participant_answers ADD COLUMN selected_option_id TEXT NOT NULL DEFAULT '';");
  }
} catch (err) {
  console.error('Migration participant_answers warning:', err.message);
}

try {
  const participantCols = db.prepare('PRAGMA table_info(session_participants)').all();
  if (!participantCols.some((c) => c.name === 'attempt_token_hash')) {
    db.exec("ALTER TABLE session_participants ADD COLUMN attempt_token_hash TEXT NOT NULL DEFAULT '';" );
  }
} catch (err) {
  console.error('Migration attempt token warning:', err.message);
}

// Safe migration: add SHA-256 content_hash and ai_summarized cache columns to documents
try {
  const docCols = db.prepare('PRAGMA table_info(documents)').all();
  if (!docCols.some((c) => c.name === 'content_hash')) {
    db.exec("ALTER TABLE documents ADD COLUMN content_hash TEXT NOT NULL DEFAULT '';");
  }
  if (!docCols.some((c) => c.name === 'ai_summarized')) {
    db.exec('ALTER TABLE documents ADD COLUMN ai_summarized INTEGER NOT NULL DEFAULT 0;');
  }
  db.exec('CREATE INDEX IF NOT EXISTS idx_documents_user_hash ON documents(user_id, content_hash);');
} catch (err) {
  console.error('Migration documents cache columns warning:', err.message);
}

// Safe migration: add visual/primary-school columns to questions & media_assets table
try {
  const qCols = db.prepare('PRAGMA table_info(questions)').all();
  if (!qCols.some((c) => c.name === 'question_image')) {
    db.exec("ALTER TABLE questions ADD COLUMN question_image TEXT NOT NULL DEFAULT '';");
  }
  if (!qCols.some((c) => c.name === 'question_type')) {
    db.exec("ALTER TABLE questions ADD COLUMN question_type TEXT NOT NULL DEFAULT 'mcq';");
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS media_assets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      file_name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      file_size INTEGER NOT NULL,
      width INTEGER NOT NULL DEFAULT 0,
      height INTEGER NOT NULL DEFAULT 0,
      content_hash TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_media_user_hash ON media_assets(user_id, content_hash);
  `);
} catch (err) {
  console.error('Migration visual/media warning:', err.message);
}

// Safe migration: add primary_exam_sets table & idempotent column checks for Primary School Exam Studio (Grades 1-5)
try {
  db.exec(`
    CREATE TABLE IF NOT EXISTS primary_exam_sets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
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
      tokens_used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT '',
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_primary_exams_user ON primary_exam_sets(user_id);
  `);

  const pCols = db.prepare('PRAGMA table_info(primary_exam_sets)').all();
  const hasCol = (name) => pCols.some((c) => c.name === name);

  const requiredPrimaryCols = [
    { name: 'term', sql: "ALTER TABLE primary_exam_sets ADD COLUMN term TEXT NOT NULL DEFAULT 'ck1';" },
    { name: 'exam_term_code', sql: "ALTER TABLE primary_exam_sets ADD COLUMN exam_term_code TEXT NOT NULL DEFAULT 'ck1';" },
    { name: 'schema_version', sql: 'ALTER TABLE primary_exam_sets ADD COLUMN schema_version INTEGER NOT NULL DEFAULT 2;' },
    { name: 'exam_term', sql: "ALTER TABLE primary_exam_sets ADD COLUMN exam_term TEXT NOT NULL DEFAULT 'KIỂM TRA ĐỊNH KÌ CUỐI HỌC KÌ I';" },
    { name: 'academic_year', sql: "ALTER TABLE primary_exam_sets ADD COLUMN academic_year TEXT NOT NULL DEFAULT '2026 – 2027';" },
    { name: 'duration_minutes', sql: 'ALTER TABLE primary_exam_sets ADD COLUMN duration_minutes INTEGER NOT NULL DEFAULT 40;' },
    { name: 'school_name', sql: "ALTER TABLE primary_exam_sets ADD COLUMN school_name TEXT NOT NULL DEFAULT '';" },
    { name: 'exam_count', sql: 'ALTER TABLE primary_exam_sets ADD COLUMN exam_count INTEGER NOT NULL DEFAULT 1;' },
    { name: 'prompt_used', sql: "ALTER TABLE primary_exam_sets ADD COLUMN prompt_used TEXT NOT NULL DEFAULT '';" },
    { name: 'tokens_used', sql: 'ALTER TABLE primary_exam_sets ADD COLUMN tokens_used INTEGER NOT NULL DEFAULT 0;' }
  ];

  let addedTermNow = false;
  for (const col of requiredPrimaryCols) {
    if (!hasCol(col.name)) {
      db.exec(col.sql);
      if (col.name === 'term') addedTermNow = true;
    }
  }

  // Đồng bộ giá trị term từ exam_term_code cho các bản ghi cũ nếu cột term vừa được bổ sung
  if (addedTermNow && hasCol('exam_term_code')) {
    db.exec("UPDATE primary_exam_sets SET term = exam_term_code WHERE exam_term_code <> '';");
  }
} catch (err) {
  console.error('Migration primary_exam_sets warning:', err.message);
}

// Safe migration: Secondary Exam Sets (THCS Lớp 6–9, chuẩn TT 22/2021 & CV 7991/BGDĐT-GDTrH)
try {
  db.exec(`
    CREATE TABLE IF NOT EXISTS secondary_exam_sets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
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
      tokens_used INTEGER NOT NULL DEFAULT 0,
      schema_version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_secondary_exam_sets_user
      ON secondary_exam_sets(user_id, updated_at DESC);
  `);
} catch (err) {
  console.error('Migration secondary_exam_sets warning:', err.message);
}

// Safe migration: High School Exam Sets (THPT Lớp 10–12, chuẩn TT 22/2021, CV 7991 & QĐ 764)
try {
  db.exec(`
    CREATE TABLE IF NOT EXISTS highschool_exam_sets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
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
      tokens_used INTEGER NOT NULL DEFAULT 0,
      schema_version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_highschool_exam_sets_user
      ON highschool_exam_sets(user_id, updated_at DESC);
  `);
} catch (err) {
  console.error('Migration highschool_exam_sets warning:', err.message);
}

// Safe migration: Financial Wallet, SePay Payment Orders, Unmatched Webhooks & Admin Audit Logs
try {
  const userCols = db.prepare('PRAGMA table_info(users)').all();
  const hasUserCol = (name) => userCols.some((c) => c.name === name);
  if (!hasUserCol('role')) {
    db.exec("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user';");
  }
  if (!hasUserCol('wallet_balance')) {
    db.exec('ALTER TABLE users ADD COLUMN wallet_balance INTEGER NOT NULL DEFAULT 0;');
  }
  if (!hasUserCol('free_trials_used')) {
    db.exec('ALTER TABLE users ADD COLUMN free_trials_used INTEGER NOT NULL DEFAULT 0;');
  }
  if (!hasUserCol('is_locked')) {
    db.exec('ALTER TABLE users ADD COLUMN is_locked INTEGER NOT NULL DEFAULT 0;');
  }
  if (!hasUserCol('totp_secret_enc')) {
    db.exec("ALTER TABLE users ADD COLUMN totp_secret_enc TEXT NOT NULL DEFAULT '';");
  }
  if (!hasUserCol('totp_enabled')) {
    db.exec('ALTER TABLE users ADD COLUMN totp_enabled INTEGER NOT NULL DEFAULT 0;');
  }
  if (!hasUserCol('totp_recovery_hashes')) {
    db.exec("ALTER TABLE users ADD COLUMN totp_recovery_hashes TEXT NOT NULL DEFAULT '[]';");
  }
  if (!hasUserCol('admin_token_version')) {
    db.exec('ALTER TABLE users ADD COLUMN admin_token_version INTEGER NOT NULL DEFAULT 1;');
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS payment_orders (
      id TEXT PRIMARY KEY,
      order_code TEXT UNIQUE NOT NULL,
      user_id TEXT NOT NULL,
      purpose TEXT NOT NULL DEFAULT 'topup',
      expected_amount INTEGER NOT NULL,
      received_amount INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending',
      sepay_tx_id TEXT UNIQUE,
      transfer_content TEXT NOT NULL DEFAULT '',
      metadata_json TEXT NOT NULL DEFAULT '{}',
      raw_webhook_json TEXT NOT NULL DEFAULT '',
      expires_at TEXT NOT NULL,
      paid_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS wallet_ledger (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      order_id TEXT,
      type TEXT NOT NULL,
      amount_vnd INTEGER NOT NULL,
      balance_before INTEGER NOT NULL,
      balance_after INTEGER NOT NULL,
      reference_type TEXT NOT NULL DEFAULT '',
      reference_id TEXT NOT NULL DEFAULT '',
      note TEXT NOT NULL DEFAULT '',
      actor_id TEXT NOT NULL DEFAULT 'system',
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (order_id) REFERENCES payment_orders(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS unmatched_webhooks (
      id TEXT PRIMARY KEY,
      sepay_tx_id TEXT UNIQUE NOT NULL,
      gateway TEXT NOT NULL DEFAULT '',
      account_number TEXT NOT NULL DEFAULT '',
      amount_vnd INTEGER NOT NULL,
      transfer_content TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'unassigned',
      assigned_user_id TEXT,
      resolved_by TEXT,
      resolved_note TEXT NOT NULL DEFAULT '',
      raw_payload_json TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      resolved_at TEXT,
      FOREIGN KEY (assigned_user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS admin_audit_logs (
      id TEXT PRIMARY KEY,
      admin_id TEXT NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL DEFAULT '',
      target_id TEXT NOT NULL DEFAULT '',
      reason TEXT NOT NULL DEFAULT '',
      before_json TEXT NOT NULL DEFAULT '{}',
      after_json TEXT NOT NULL DEFAULT '{}',
      ip_address TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY (admin_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_payment_orders_user ON payment_orders(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_payment_orders_status ON payment_orders(status, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_wallet_ledger_user ON wallet_ledger(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_wallet_ledger_type ON wallet_ledger(type, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_unmatched_status ON unmatched_webhooks(status, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_admin_audit_created ON admin_audit_logs(created_at DESC);
  `);
} catch (err) {
  console.error('Migration billing/admin tables warning:', err.message);
}

// Safe migration: AI Token Telemetry Ledger, Model Pricing & Historical Backfill
try {
  db.exec(`
    CREATE TABLE IF NOT EXISTS ai_token_usage (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      feature_agent TEXT NOT NULL,
      provider TEXT NOT NULL DEFAULT 'gemini',
      model TEXT NOT NULL DEFAULT '',
      input_tokens INTEGER NOT NULL DEFAULT 0,
      output_tokens INTEGER NOT NULL DEFAULT 0,
      cached_tokens INTEGER NOT NULL DEFAULT 0,
      total_tokens INTEGER NOT NULL DEFAULT 0,
      latency_ms INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'success',
      error_message TEXT NOT NULL DEFAULT '',
      projected_cost_usd REAL NOT NULL DEFAULT 0,
      actual_cost_usd REAL NOT NULL DEFAULT 0,
      exchange_rate_vnd INTEGER NOT NULL DEFAULT 25500,
      source_ref TEXT UNIQUE,
      metadata_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS ai_model_pricing (
      model_key TEXT PRIMARY KEY,
      display_name TEXT NOT NULL,
      provider TEXT NOT NULL DEFAULT 'gemini',
      input_usd_per_1m REAL NOT NULL DEFAULT 0,
      output_usd_per_1m REAL NOT NULL DEFAULT 0,
      cached_input_usd_per_1m REAL NOT NULL DEFAULT 0,
      is_free_tier INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ai_telemetry_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_ai_token_usage_created ON ai_token_usage(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_ai_token_usage_user_created ON ai_token_usage(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_ai_token_usage_agent ON ai_token_usage(feature_agent, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_ai_token_usage_model ON ai_token_usage(model, created_at DESC);
  `);

  const nowIso = new Date().toISOString();
  const defaultModels = [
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
  const insertPricing = db.prepare(
    `INSERT OR IGNORE INTO ai_model_pricing
      (model_key, display_name, provider, input_usd_per_1m, output_usd_per_1m, cached_input_usd_per_1m, is_free_tier, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const m of defaultModels) {
    insertPricing.run(...m, nowIso);
  }

  db.prepare(
    `INSERT OR IGNORE INTO ai_telemetry_settings (key, value, updated_at) VALUES ('usd_to_vnd_rate', '25500', ?)`
  ).run(nowIso);

  // One-time idempotent backfill from legacy exam tables (uses source_ref UNIQUE)
  const backfillStmt = db.prepare(
    `INSERT OR IGNORE INTO ai_token_usage
      (id, user_id, feature_agent, provider, model, input_tokens, output_tokens, cached_tokens, total_tokens,
       latency_ms, status, error_message, projected_cost_usd, actual_cost_usd, exchange_rate_vnd, source_ref, metadata_json, created_at)
     VALUES (?, ?, ?, 'gemini', ?, ?, ?, 0, ?, 0, 'success', '', ?, 0, 25500, ?, ?, ?)`
  );
  const defaultModelName = env.GEMINI_MODEL || 'gemini-2.5-flash';
  const backfillSources = [
    {
      table: 'primary_exam_sets',
      agentFn: (r) => (r.subject === 'vietnamese' ? 'primary_vietnamese' : 'primary_math_ai'),
      prefix: 'backfill_primary_'
    },
    {
      table: 'secondary_exam_sets',
      agentFn: () => 'secondary_generate',
      prefix: 'backfill_secondary_'
    },
    {
      table: 'highschool_exam_sets',
      agentFn: () => 'highschool_generate',
      prefix: 'backfill_highschool_'
    }
  ];
  for (const src of backfillSources) {
    const legacyRows = db
      .prepare(`SELECT id, user_id, subject, grade, title, tokens_used, created_at FROM ${src.table} WHERE tokens_used > 0`)
      .all();
    for (const r of legacyRows) {
      const total = Math.max(0, Number(r.tokens_used) || 0);
      if (total <= 0) continue;
      // Estimate 65% input / 35% output for historical records that only stored total
      const inTok = Math.round(total * 0.65);
      const outTok = total - inTok;
      const projUsd = (inTok * 0.30 + outTok * 2.50) / 1_000_000;
      backfillStmt.run(
        `tok_${crypto.randomBytes(6).toString('hex')}`,
        r.user_id,
        src.agentFn(r),
        defaultModelName,
        inTok,
        outTok,
        total,
        projUsd,
        `${src.prefix}${r.id}`,
        JSON.stringify({ backfilled: true, subject: r.subject, grade: r.grade, title: r.title }),
        r.created_at || nowIso
      );
    }
  }
} catch (err) {
  console.error('Migration ai_token_usage warning:', err.message);
}

// Safe migration: convert legacy string[] options_json into ID-based [{ id, text, isCorrect, pinToBottom }]
try {
  const rows = db.prepare('SELECT id, options_json, correct_index FROM questions').all();
  const updateStmt = db.prepare('UPDATE questions SET options_json = ? WHERE id = ?');
  for (const r of rows) {
    let parsed;
    try {
      parsed = JSON.parse(r.options_json || '[]');
    } catch {
      continue;
    }
    if (Array.isArray(parsed) && parsed.length > 0 && typeof parsed[0] === 'string') {
      const normalized = normalizeQuestionOptions(parsed, r.correct_index, r.id);
      updateStmt.run(JSON.stringify(normalized), r.id);
    }
  }
} catch (err) {
  console.error('Migration options_json warning:', err.message);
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

function seedDefaultTemplateQuiz(userId) {
  const now = new Date().toISOString();
  const quizId = newId('quiz');
  const totalQuestions = DEFAULT_TEMPLATE_QUIZ.questions.length;
  const estSec = computeEstimatedDuration(DEFAULT_TEMPLATE_QUIZ.questions);

  db.prepare(
    `INSERT INTO quiz_sets (id, user_id, source_proposal_id, title, description, goal_type, total_questions, estimated_duration_sec, status, is_template, created_at, updated_at)
     VALUES (?, ?, NULL, ?, ?, ?, ?, ?, 'ready', 1, ?, ?)`
  ).run(
    quizId,
    userId,
    DEFAULT_TEMPLATE_QUIZ.title,
    DEFAULT_TEMPLATE_QUIZ.description,
    DEFAULT_TEMPLATE_QUIZ.goalType,
    totalQuestions,
    estSec,
    now,
    now
  );

  const insertQ = db.prepare(
    `INSERT INTO questions (id, quiz_set_id, order_index, section, source_ref, difficulty, time_limit_sec, reveal_duration_sec, question_text, options_json, correct_index, explanation)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  DEFAULT_TEMPLATE_QUIZ.questions.forEach((q, idx) => {
    const qId = newId('q');
    const normalizedOpts = normalizeQuestionOptions(q.options, q.correctIndex, qId);
    insertQ.run(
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
    );
  });

  return quizId;
}

// Bảng lưu tạm file .docx đề thi số hóa từ ảnh (tối đa 24 giờ, tự động dọn dẹp sau khi hết hạn)
db.exec(`
  CREATE TABLE IF NOT EXISTS saved_image_exam_files (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    title TEXT NOT NULL,
    file_name TEXT NOT NULL,
    file_path TEXT NOT NULL,
    file_size INTEGER NOT NULL DEFAULT 0,
    page_count INTEGER NOT NULL DEFAULT 1,
    question_count INTEGER NOT NULL DEFAULT 0,
    include_answers INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS idx_saved_img_files_user ON saved_image_exam_files(user_id, expires_at);
  CREATE INDEX IF NOT EXISTS idx_saved_img_files_exp ON saved_image_exam_files(expires_at);

  CREATE TABLE IF NOT EXISTS app_ui_settings (
    setting_key TEXT PRIMARY KEY,
    value_json  TEXT NOT NULL,
    version     INTEGER NOT NULL DEFAULT 1,
    updated_by  TEXT DEFAULT 'admin',
    updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

module.exports = {
  db,
  newId,
  computeEstimatedDuration,
  seedDefaultTemplateQuiz
};
