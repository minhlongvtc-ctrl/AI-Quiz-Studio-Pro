#!/usr/bin/env node
/**
 * Công cụ chuyển đổi dữ liệu 1 lần từ SQLite cũ (data/quiz.db + data/media + data/temp_exams)
 * sang PostgreSQL (DATABASE_URL).
 *
 * Đặc điểm:
 *  - An toàn để chạy lại nhiều lần (Idempotent: ON CONFLICT DO NOTHING cho dữ liệu người dùng,
 *    ON CONFLICT DO UPDATE cho bảng cấu hình/đơn giá).
 *  - Tự động nạp dữ liệu nhị phân (BYTEA) của ảnh câu hỏi (media_assets) và file .docx lưu tạm 24h
 *    (saved_image_exam_files) từ đĩa cục bộ vào PostgreSQL.
 *  - Giữ nguyên toàn vẹn khóa ngoại theo đúng thứ tự phụ thuộc của 21 bảng.
 *
 * Cách dùng:
 *   npm run db:migrate-from-sqlite
 *   node server/scripts/migrateSqliteToPg.js --source ./data/quiz.db
 */
const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const env = require('../config/env');
const { initDatabase, withTransaction, closeDatabase } = require('../db/database');

function resolveSourcePath() {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (a.startsWith('--source=')) {
      return path.resolve(a.slice('--source='.length));
    }
    if (a === '--source' && args[i + 1]) {
      return path.resolve(args[i + 1]);
    }
    if (!a.startsWith('-')) {
      return path.resolve(a);
    }
  }
  return path.resolve(env.DB_PATH || path.join(env.DATA_DIR, 'quiz.db'));
}

function getSqliteTables(sqliteDb) {
  const rows = sqliteDb
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
    .all();
  return new Set(rows.map((r) => r.name));
}

function getSqliteRows(sqliteDb, tableSet, tableName) {
  if (!tableSet.has(tableName)) return [];
  return sqliteDb.prepare(`SELECT * FROM "${tableName}"`).all();
}

function num(v, fallback = 0) {
  if (v === null || v === undefined || v === '') return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function nullableNum(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function str(v, fallback = '') {
  if (v === null || v === undefined) return fallback;
  return String(v);
}

function nullableStr(v) {
  if (v === null || v === undefined || v === '') return null;
  return String(v);
}

async function migrateTable(tx, tableName, rows, insertFn) {
  let inserted = 0;
  let skipped = 0;
  for (const row of rows) {
    const res = await insertFn(tx, row);
    if (res && res.rowCount > 0) inserted += 1;
    else skipped += 1;
  }
  return { table: tableName, source: rows.length, inserted, skipped };
}

async function main() {
  const sourcePath = resolveSourcePath();
  if (!fs.existsSync(sourcePath)) {
    console.error(`[Migrate] Không tìm thấy file SQLite nguồn: ${sourcePath}`);
    console.error('Nếu triển khai mới hoàn toàn trên PostgreSQL, bạn KHÔNG cần chạy script này.');
    return 1;
  }
  if (!env.DATABASE_URL) {
    console.error('[Migrate] Thiếu biến môi trường DATABASE_URL cho PostgreSQL đích!');
    console.error('Hãy khai báo DATABASE_URL trong file .env rồi chạy lại.');
    return 1;
  }

  console.log('==============================================================');
  console.log('  MIGRATE SQLITE -> POSTGRESQL (AI QUIZ STUDIO PRO)');
  console.log('==============================================================');
  console.log(`  SQLite nguồn : ${sourcePath}`);
  console.log(`  PostgreSQL   : ${env.DATABASE_URL.replace(/:[^:@/]+@/, ':***@')}`);
  console.log('--------------------------------------------------------------');

  await initDatabase();

  const sqliteDb = new DatabaseSync(sourcePath, { open: true, readOnly: true });
  const tables = getSqliteTables(sqliteDb);
  const nowIso = new Date().toISOString();

  let mediaBinariesLoaded = 0;
  let mediaBinariesMissing = 0;
  let docxBinariesLoaded = 0;
  let docxBinariesMissing = 0;

  const summary = [];

  try {
    await withTransaction(async (tx) => {
      // 1. users
      summary.push(
        await migrateTable(tx, 'users', getSqliteRows(sqliteDb, tables, 'users'), (t, r) =>
          t.query(
            `INSERT INTO users (
              id, email, password_hash, full_name, role, wallet_balance, free_trials_used,
              is_locked, totp_secret_enc, totp_enabled, totp_recovery_hashes, admin_token_version, created_at
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
            ON CONFLICT (id) DO NOTHING`,
            [
              str(r.id),
              str(r.email).toLowerCase(),
              str(r.password_hash),
              str(r.full_name, 'Người dùng'),
              str(r.role, 'user'),
              num(r.wallet_balance, 0),
              num(r.free_trials_used, 0),
              num(r.is_locked, 0),
              str(r.totp_secret_enc, ''),
              num(r.totp_enabled, 0),
              str(r.totp_recovery_hashes, '[]'),
              num(r.admin_token_version, 1),
              str(r.created_at, nowIso)
            ]
          )
        )
      );

      // 2. documents
      summary.push(
        await migrateTable(tx, 'documents', getSqliteRows(sqliteDb, tables, 'documents'), (t, r) =>
          t.query(
            `INSERT INTO documents (
              id, user_id, original_name, file_type, file_size, unit_count, unit_label,
              extracted_markdown, summary_markdown, outline_json, char_count, content_hash, ai_summarized, created_at
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
            ON CONFLICT (id) DO NOTHING`,
            [
              str(r.id),
              str(r.user_id),
              str(r.original_name),
              str(r.file_type, 'docx'),
              num(r.file_size, 0),
              num(r.unit_count, 0),
              str(r.unit_label, 'Mục'),
              str(r.extracted_markdown, ''),
              str(r.summary_markdown, ''),
              str(r.outline_json, '[]'),
              num(r.char_count, 0),
              str(r.content_hash, ''),
              num(r.ai_summarized, 0),
              str(r.created_at, nowIso)
            ]
          )
        )
      );

      // 3. ai_proposals
      summary.push(
        await migrateTable(tx, 'ai_proposals', getSqliteRows(sqliteDb, tables, 'ai_proposals'), (t, r) =>
          t.query(
            `INSERT INTO ai_proposals (id, user_id, document_ids_json, user_prompt, proposals_json, model_used, created_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7)
             ON CONFLICT (id) DO NOTHING`,
            [
              str(r.id),
              str(r.user_id),
              str(r.document_ids_json, '[]'),
              str(r.user_prompt, ''),
              str(r.proposals_json, '{}'),
              str(r.model_used, ''),
              str(r.created_at, nowIso)
            ]
          )
        )
      );

      // 4. quiz_sets
      summary.push(
        await migrateTable(tx, 'quiz_sets', getSqliteRows(sqliteDb, tables, 'quiz_sets'), (t, r) =>
          t.query(
            `INSERT INTO quiz_sets (
              id, user_id, source_proposal_id, title, description, goal_type, room_theme,
              total_questions, estimated_duration_sec, status, is_template, created_at, updated_at
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
            ON CONFLICT (id) DO NOTHING`,
            [
              str(r.id),
              str(r.user_id),
              nullableStr(r.source_proposal_id),
              str(r.title),
              str(r.description, ''),
              str(r.goal_type, 'minigame'),
              str(r.room_theme, 'default'),
              num(r.total_questions, 0),
              num(r.estimated_duration_sec, 0),
              str(r.status, 'ready'),
              num(r.is_template, 0),
              str(r.created_at, nowIso),
              str(r.updated_at, str(r.created_at, nowIso))
            ]
          )
        )
      );

      // 5. questions
      summary.push(
        await migrateTable(tx, 'questions', getSqliteRows(sqliteDb, tables, 'questions'), (t, r) =>
          t.query(
            `INSERT INTO questions (
              id, quiz_set_id, order_index, section, source_ref, difficulty, time_limit_sec,
              reveal_duration_sec, question_text, question_image, question_type, options_json, correct_index, explanation
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
            ON CONFLICT (id) DO NOTHING`,
            [
              str(r.id),
              str(r.quiz_set_id),
              num(r.order_index, 0),
              str(r.section, ''),
              str(r.source_ref, ''),
              str(r.difficulty, 'medium'),
              num(r.time_limit_sec, 20),
              num(r.reveal_duration_sec, 5),
              str(r.question_text, ''),
              str(r.question_image, ''),
              str(r.question_type, 'mcq'),
              str(r.options_json, '[]'),
              num(r.correct_index, 0),
              str(r.explanation, '')
            ]
          )
        )
      );

      // 6. quiz_sessions
      summary.push(
        await migrateTable(tx, 'quiz_sessions', getSqliteRows(sqliteDb, tables, 'quiz_sessions'), (t, r) =>
          t.query(
            `INSERT INTO quiz_sessions (
              id, room_code, host_user_id, quiz_set_id, title, status,
              custom_base_url, snapshot_json, started_at, finished_at, created_at
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
            ON CONFLICT (id) DO NOTHING`,
            [
              str(r.id),
              str(r.room_code),
              str(r.host_user_id),
              nullableStr(r.quiz_set_id),
              str(r.title),
              str(r.status, 'WAITING'),
              str(r.custom_base_url, ''),
              str(r.snapshot_json, '{}'),
              nullableNum(r.started_at),
              nullableNum(r.finished_at),
              str(r.created_at, nowIso)
            ]
          )
        )
      );

      // 7. session_participants
      summary.push(
        await migrateTable(
          tx,
          'session_participants',
          getSqliteRows(sqliteDb, tables, 'session_participants'),
          (t, r) =>
            t.query(
              `INSERT INTO session_participants (
                id, session_id, name, student_code, attempt_token_hash, score, correct_count,
                total_questions, total_time_sec, submitted, joined_order, joined_at, finished_at
              ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
              ON CONFLICT (id) DO NOTHING`,
              [
                str(r.id),
                str(r.session_id),
                str(r.name),
                str(r.student_code),
                str(r.attempt_token_hash, ''),
                num(r.score, 0),
                num(r.correct_count, 0),
                num(r.total_questions, 0),
                num(r.total_time_sec, 0),
                num(r.submitted, 0),
                num(r.joined_order, 1),
                str(r.joined_at, nowIso),
                nullableStr(r.finished_at)
              ]
            )
        )
      );

      // 8. participant_answers
      summary.push(
        await migrateTable(
          tx,
          'participant_answers',
          getSqliteRows(sqliteDb, tables, 'participant_answers'),
          (t, r) =>
            t.query(
              `INSERT INTO participant_answers (
                id, participant_id, question_index, selected_index, question_id,
                selected_option_id, is_correct, spent_sec, earned_score, answered_at
              ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
              ON CONFLICT (id) DO NOTHING`,
              [
                str(r.id),
                str(r.participant_id),
                num(r.question_index, 0),
                num(r.selected_index, 0),
                str(r.question_id, ''),
                str(r.selected_option_id, ''),
                num(r.is_correct, 0),
                num(r.spent_sec, 0),
                num(r.earned_score, 0),
                str(r.answered_at, nowIso)
              ]
            )
        )
      );

      // 9. media_assets (+ đọc file ảnh từ đĩa vào BYTEA)
      summary.push(
        await migrateTable(tx, 'media_assets', getSqliteRows(sqliteDb, tables, 'media_assets'), (t, r) => {
          let fileData = r.file_data ? Buffer.from(r.file_data) : null;
          if (!fileData && r.file_name) {
            const diskPath = path.join(env.MEDIA_DIR, str(r.file_name));
            if (fs.existsSync(diskPath)) {
              fileData = fs.readFileSync(diskPath);
              mediaBinariesLoaded += 1;
            } else {
              mediaBinariesMissing += 1;
            }
          }
          return t.query(
            `INSERT INTO media_assets (
              id, user_id, file_name, mime_type, file_size, width, height, content_hash, file_data, created_at
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
            ON CONFLICT (id) DO UPDATE SET
              file_data = COALESCE(media_assets.file_data, EXCLUDED.file_data)`,
            [
              str(r.id),
              str(r.user_id),
              str(r.file_name),
              str(r.mime_type, 'image/png'),
              fileData ? fileData.length : num(r.file_size, 0),
              num(r.width, 0),
              num(r.height, 0),
              str(r.content_hash, ''),
              fileData,
              str(r.created_at, nowIso)
            ]
          );
        })
      );

      // 10. primary_exam_sets
      summary.push(
        await migrateTable(
          tx,
          'primary_exam_sets',
          getSqliteRows(sqliteDb, tables, 'primary_exam_sets'),
          (t, r) =>
            t.query(
              `INSERT INTO primary_exam_sets (
                id, user_id, subject, grade, term, exam_term_code, schema_version,
                title, exam_term, academic_year, duration_minutes, school_name,
                exam_count, exams_json, prompt_used, tokens_used, created_at, updated_at
              ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)
              ON CONFLICT (id) DO NOTHING`,
              [
                str(r.id),
                str(r.user_id),
                str(r.subject, 'math'),
                num(r.grade, 1),
                str(r.term, 'ck1'),
                str(r.exam_term_code, str(r.term, 'ck1')),
                num(r.schema_version, 2),
                str(r.title),
                str(r.exam_term, 'KIỂM TRA ĐỊNH KÌ CUỐI HỌC KÌ I'),
                str(r.academic_year, '2026 – 2027'),
                num(r.duration_minutes, 40),
                str(r.school_name, ''),
                num(r.exam_count, 1),
                str(r.exams_json, '[]'),
                str(r.prompt_used, ''),
                num(r.tokens_used, 0),
                str(r.created_at, nowIso),
                str(r.updated_at, str(r.created_at, nowIso))
              ]
            )
        )
      );

      // 11. secondary_exam_sets
      summary.push(
        await migrateTable(
          tx,
          'secondary_exam_sets',
          getSqliteRows(sqliteDb, tables, 'secondary_exam_sets'),
          (t, r) =>
            t.query(
              `INSERT INTO secondary_exam_sets (
                id, user_id, subject, grade, term, exam_mode, duration_minutes,
                school_name, academic_year, title, prompt_used, matrix_json, spec_json,
                exams_json, exam_count, tokens_used, schema_version, created_at, updated_at
              ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
              ON CONFLICT (id) DO NOTHING`,
              [
                str(r.id),
                str(r.user_id),
                str(r.subject, 'math'),
                num(r.grade, 9),
                str(r.term, 'ck1'),
                str(r.exam_mode, 'periodic_7991'),
                num(r.duration_minutes, 60),
                str(r.school_name, ''),
                str(r.academic_year, '2026 – 2027'),
                str(r.title),
                str(r.prompt_used, ''),
                str(r.matrix_json, '{}'),
                str(r.spec_json, '{}'),
                str(r.exams_json, '[]'),
                num(r.exam_count, 1),
                num(r.tokens_used, 0),
                num(r.schema_version, 1),
                str(r.created_at, nowIso),
                str(r.updated_at, str(r.created_at, nowIso))
              ]
            )
        )
      );

      // 12. highschool_exam_sets
      summary.push(
        await migrateTable(
          tx,
          'highschool_exam_sets',
          getSqliteRows(sqliteDb, tables, 'highschool_exam_sets'),
          (t, r) =>
            t.query(
              `INSERT INTO highschool_exam_sets (
                id, user_id, subject, grade, term, exam_mode, orientation, duration_minutes,
                school_name, academic_year, title, prompt_used, matrix_json, spec_json,
                exams_json, exam_count, tokens_used, schema_version, created_at, updated_at
              ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20)
              ON CONFLICT (id) DO NOTHING`,
              [
                str(r.id),
                str(r.user_id),
                str(r.subject, 'math'),
                num(r.grade, 12),
                str(r.term, 'ck1'),
                str(r.exam_mode, 'periodic_7991'),
                str(r.orientation, ''),
                num(r.duration_minutes, 60),
                str(r.school_name, ''),
                str(r.academic_year, '2026 – 2027'),
                str(r.title),
                str(r.prompt_used, ''),
                str(r.matrix_json, '{}'),
                str(r.spec_json, '{}'),
                str(r.exams_json, '[]'),
                num(r.exam_count, 1),
                num(r.tokens_used, 0),
                num(r.schema_version, 1),
                str(r.created_at, nowIso),
                str(r.updated_at, str(r.created_at, nowIso))
              ]
            )
        )
      );

      // 13. payment_orders
      summary.push(
        await migrateTable(
          tx,
          'payment_orders',
          getSqliteRows(sqliteDb, tables, 'payment_orders'),
          (t, r) =>
            t.query(
              `INSERT INTO payment_orders (
                id, order_code, user_id, purpose, expected_amount, received_amount, status,
                sepay_tx_id, transfer_content, metadata_json, raw_webhook_json, expires_at, paid_at, created_at, updated_at
              ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
              ON CONFLICT (id) DO NOTHING`,
              [
                str(r.id),
                str(r.order_code),
                str(r.user_id),
                str(r.purpose, 'topup'),
                num(r.expected_amount, 0),
                num(r.received_amount, 0),
                str(r.status, 'pending'),
                nullableStr(r.sepay_tx_id),
                str(r.transfer_content, ''),
                str(r.metadata_json, '{}'),
                str(r.raw_webhook_json, ''),
                str(r.expires_at, nowIso),
                nullableStr(r.paid_at),
                str(r.created_at, nowIso),
                str(r.updated_at, str(r.created_at, nowIso))
              ]
            )
        )
      );

      // 14. wallet_ledger
      summary.push(
        await migrateTable(tx, 'wallet_ledger', getSqliteRows(sqliteDb, tables, 'wallet_ledger'), (t, r) =>
          t.query(
            `INSERT INTO wallet_ledger (
              id, user_id, order_id, type, amount_vnd, balance_before, balance_after,
              reference_type, reference_id, note, actor_id, created_at
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
            ON CONFLICT (id) DO NOTHING`,
            [
              str(r.id),
              str(r.user_id),
              nullableStr(r.order_id),
              str(r.type),
              num(r.amount_vnd, 0),
              num(r.balance_before, 0),
              num(r.balance_after, 0),
              str(r.reference_type, ''),
              str(r.reference_id, ''),
              str(r.note, ''),
              str(r.actor_id, 'system'),
              str(r.created_at, nowIso)
            ]
          )
        )
      );

      // 15. unmatched_webhooks
      summary.push(
        await migrateTable(
          tx,
          'unmatched_webhooks',
          getSqliteRows(sqliteDb, tables, 'unmatched_webhooks'),
          (t, r) =>
            t.query(
              `INSERT INTO unmatched_webhooks (
                id, sepay_tx_id, gateway, account_number, amount_vnd, transfer_content, status,
                assigned_user_id, resolved_by, resolved_note, raw_payload_json, created_at, resolved_at
              ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
              ON CONFLICT (id) DO NOTHING`,
              [
                str(r.id),
                str(r.sepay_tx_id),
                str(r.gateway, ''),
                str(r.account_number, ''),
                num(r.amount_vnd, 0),
                str(r.transfer_content, ''),
                str(r.status, 'unassigned'),
                nullableStr(r.assigned_user_id),
                nullableStr(r.resolved_by),
                str(r.resolved_note, ''),
                str(r.raw_payload_json, ''),
                str(r.created_at, nowIso),
                nullableStr(r.resolved_at)
              ]
            )
        )
      );

      // 16. admin_audit_logs
      summary.push(
        await migrateTable(
          tx,
          'admin_audit_logs',
          getSqliteRows(sqliteDb, tables, 'admin_audit_logs'),
          (t, r) =>
            t.query(
              `INSERT INTO admin_audit_logs (
                id, admin_id, action, target_type, target_id, reason, before_json, after_json, ip_address, created_at
              ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
              ON CONFLICT (id) DO NOTHING`,
              [
                str(r.id),
                str(r.admin_id),
                str(r.action),
                str(r.target_type, ''),
                str(r.target_id, ''),
                str(r.reason, ''),
                str(r.before_json, '{}'),
                str(r.after_json, '{}'),
                str(r.ip_address, ''),
                str(r.created_at, nowIso)
              ]
            )
        )
      );

      // 17. ai_token_usage
      summary.push(
        await migrateTable(
          tx,
          'ai_token_usage',
          getSqliteRows(sqliteDb, tables, 'ai_token_usage'),
          (t, r) =>
            t.query(
              `INSERT INTO ai_token_usage (
                id, user_id, feature_agent, provider, model, input_tokens, output_tokens, cached_tokens,
                total_tokens, latency_ms, status, error_message, projected_cost_usd, actual_cost_usd,
                exchange_rate_vnd, source_ref, metadata_json, created_at
              ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)
              ON CONFLICT (id) DO NOTHING`,
              [
                str(r.id),
                nullableStr(r.user_id),
                str(r.feature_agent, 'unknown'),
                str(r.provider, 'gemini'),
                str(r.model, ''),
                num(r.input_tokens, 0),
                num(r.output_tokens, 0),
                num(r.cached_tokens, 0),
                num(r.total_tokens, 0),
                num(r.latency_ms, 0),
                str(r.status, 'success'),
                str(r.error_message, ''),
                num(r.projected_cost_usd, 0),
                num(r.actual_cost_usd, 0),
                num(r.exchange_rate_vnd, 25500),
                nullableStr(r.source_ref),
                str(r.metadata_json, '{}'),
                str(r.created_at, nowIso)
              ]
            )
        )
      );

      // 18. ai_model_pricing
      summary.push(
        await migrateTable(
          tx,
          'ai_model_pricing',
          getSqliteRows(sqliteDb, tables, 'ai_model_pricing'),
          (t, r) =>
            t.query(
              `INSERT INTO ai_model_pricing (
                model_key, display_name, provider, input_usd_per_1m, output_usd_per_1m,
                cached_input_usd_per_1m, is_free_tier, updated_at
              ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
              ON CONFLICT (model_key) DO UPDATE SET
                display_name = EXCLUDED.display_name,
                provider = EXCLUDED.provider,
                input_usd_per_1m = EXCLUDED.input_usd_per_1m,
                output_usd_per_1m = EXCLUDED.output_usd_per_1m,
                cached_input_usd_per_1m = EXCLUDED.cached_input_usd_per_1m,
                is_free_tier = EXCLUDED.is_free_tier,
                updated_at = EXCLUDED.updated_at`,
              [
                str(r.model_key),
                str(r.display_name),
                str(r.provider, 'gemini'),
                num(r.input_usd_per_1m, 0),
                num(r.output_usd_per_1m, 0),
                num(r.cached_input_usd_per_1m, 0),
                num(r.is_free_tier, 1),
                str(r.updated_at, nowIso)
              ]
            )
        )
      );

      // 19. ai_telemetry_settings
      summary.push(
        await migrateTable(
          tx,
          'ai_telemetry_settings',
          getSqliteRows(sqliteDb, tables, 'ai_telemetry_settings'),
          (t, r) =>
            t.query(
              `INSERT INTO ai_telemetry_settings (key, value, updated_at)
               VALUES ($1, $2, $3)
               ON CONFLICT (key) DO UPDATE SET
                 value = EXCLUDED.value,
                 updated_at = EXCLUDED.updated_at`,
              [str(r.key), str(r.value), str(r.updated_at, nowIso)]
            )
        )
      );

      // 20. saved_image_exam_files (+ đọc file .docx còn hạn từ đĩa vào BYTEA)
      summary.push(
        await migrateTable(
          tx,
          'saved_image_exam_files',
          getSqliteRows(sqliteDb, tables, 'saved_image_exam_files'),
          (t, r) => {
            let fileData = r.file_data ? Buffer.from(r.file_data) : null;
            if (!fileData) {
              const candidates = [
                r.file_path ? path.resolve(str(r.file_path)) : '',
                r.file_name ? path.join(env.DATA_DIR, 'temp_exams', path.basename(str(r.file_name))) : ''
              ].filter(Boolean);
              const existingDisk = candidates.find((p) => fs.existsSync(p));
              if (existingDisk) {
                fileData = fs.readFileSync(existingDisk);
                docxBinariesLoaded += 1;
              } else {
                docxBinariesMissing += 1;
              }
            }
            return t.query(
              `INSERT INTO saved_image_exam_files (
                id, user_id, title, file_name, file_path, file_data, file_size,
                page_count, question_count, include_answers, created_at, expires_at
              ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
              ON CONFLICT (id) DO UPDATE SET
                file_data = COALESCE(saved_image_exam_files.file_data, EXCLUDED.file_data)`,
              [
                str(r.id),
                str(r.user_id),
                str(r.title),
                str(r.file_name),
                str(r.file_path, ''),
                fileData,
                fileData ? fileData.length : num(r.file_size, 0),
                num(r.page_count, 1),
                num(r.question_count, 0),
                num(r.include_answers, 1),
                str(r.created_at, nowIso),
                str(r.expires_at, nowIso)
              ]
            );
          }
        )
      );

      // 21. app_ui_settings (chuyển sang JSONB)
      summary.push(
        await migrateTable(
          tx,
          'app_ui_settings',
          getSqliteRows(sqliteDb, tables, 'app_ui_settings'),
          (t, r) => {
            let jsonStr = '{}';
            try {
              const parsed = typeof r.value_json === 'string' ? JSON.parse(r.value_json) : r.value_json || {};
              jsonStr = JSON.stringify(parsed);
            } catch {
              jsonStr = '{}';
            }
            return t.query(
              `INSERT INTO app_ui_settings (setting_key, value_json, version, updated_by, updated_at)
               VALUES ($1, $2::jsonb, $3, $4, NOW())
               ON CONFLICT (setting_key) DO UPDATE SET
                 value_json = EXCLUDED.value_json,
                 version = EXCLUDED.version,
                 updated_by = EXCLUDED.updated_by,
                 updated_at = NOW()`,
              [str(r.setting_key), jsonStr, num(r.version, 1), str(r.updated_by, 'admin')]
            );
          }
        )
      );
    });
  } finally {
    sqliteDb.close();
  }

  console.log('\nKết quả di chuyển dữ liệu từng bảng:');
  for (const s of summary) {
    const padTable = s.table.padEnd(26, ' ');
    console.log(
      `  ${padTable} | Nguồn: ${String(s.source).padStart(5, ' ')} | Đã ghi PG: ${String(s.inserted).padStart(5, ' ')} | Bỏ qua (đã có): ${String(s.skipped).padStart(5, ' ')}`
    );
  }
  console.log('--------------------------------------------------------------');
  console.log(`  Media BYTEA nạp từ đĩa    : ${mediaBinariesLoaded} thành công, ${mediaBinariesMissing} không có file trên đĩa`);
  console.log(`  Docx 24h BYTEA nạp từ đĩa : ${docxBinariesLoaded} thành công, ${docxBinariesMissing} không có file trên đĩa`);
  console.log('==============================================================');
  console.log('  HOÀN TẤT CHUYỂN ĐỔI SQLITE -> POSTGRESQL THÀNH CÔNG!');
  console.log('==============================================================\n');
  return 0;
}

main()
  .then(async (code) => {
    await closeDatabase();
    process.exit(code);
  })
  .catch(async (err) => {
    console.error('\n[Migrate FAILED] Lỗi trong quá trình chuyển đổi (đã ROLLBACK nguyên vẹn):', err);
    try {
      await closeDatabase();
    } catch {
      // ignore
    }
    process.exit(1);
  });
