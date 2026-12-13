const os = require('os');
const crypto = require('crypto');
const QRCode = require('qrcode');
const env = require('../config/env');
const { db, newId } = require('../db/database');
const { buildTimeline, computeStudentTotals } = require('./quizClock');
const {
  normalizeQuestionOptions,
  generateExamCode,
  generateStudentExam
} = require('./antiCheatShuffle');
const { signedMediaUrl } = require('./mediaAccess');

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const liveRooms = new Map(); // roomCode -> LiveRoom
const qrCache = new Map(); // url -> dataUrl

function generateRoomCode() {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    let code = '';
    for (let i = 0; i < 6; i += 1) {
      code += ROOM_ALPHABET[crypto.randomInt(0, ROOM_ALPHABET.length)];
    }
    const exists = db.prepare('SELECT id FROM quiz_sessions WHERE room_code = ?').get(code);
    if (!exists && !liveRooms.has(code)) return code;
  }
  return `Q${Date.now().toString(36).slice(-5).toUpperCase()}`;
}

function normalizeBaseUrl(rawUrl) {
  return String(rawUrl || '')
    .trim()
    .replace(/\/play(\/[^/]*)?\/?$/i, '')
    .replace(/\/+$/, '');
}

function getLocalIPv4() {
  const nets = os.networkInterfaces();
  const virtualRe = /vethernet|wsl|hyper-v|docker|vbox|vmware|virtual|loopback|tailscale|zerotier/i;
  let fallbackIp = '';
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      if (net.family === 'IPv4' && !net.internal) {
        if (!virtualRe.test(name)) return net.address;
        if (!fallbackIp) fallbackIp = net.address;
      }
    }
  }
  return fallbackIp || '127.0.0.1';
}

function isLocalHostHeader(host) {
  const hostname = String(host || '').split(':')[0].toLowerCase();
  return !hostname || hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '0.0.0.0';
}

function getPlayUrl(room, req) {
  const pathSuffix = `/play/${room.roomCode}`;
  const custom = normalizeBaseUrl(room.customBaseUrl);
  if (custom) return `${custom}${pathSuffix}`;

  const envPublic = normalizeBaseUrl(env.PUBLIC_URL);
  if (envPublic) return `${envPublic}${pathSuffix}`;

  if (req) {
    const reqHost = (req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim();
    if (reqHost && !isLocalHostHeader(reqHost)) {
      const proto = (req.get('x-forwarded-proto') || req.protocol || 'http').split(',')[0].trim();
      return `${proto}://${reqHost}${pathSuffix}`;
    }
  }

  const renderUrl = normalizeBaseUrl(env.RENDER_EXTERNAL_URL);
  if (renderUrl) return `${renderUrl}${pathSuffix}`;

  const ip = getLocalIPv4();
  return `http://${ip}:${env.PORT}${pathSuffix}`;
}

async function getQrDataUrl(url) {
  if (qrCache.has(url)) return qrCache.get(url);
  const dataUrl = await QRCode.toDataURL(url, {
    width: 340,
    margin: 2,
    color: { dark: '#0E2841', light: '#FFFFFF' }
  });
  if (qrCache.size > 200) qrCache.clear();
  qrCache.set(url, dataUrl);
  return dataUrl;
}

function sortLeaderboard(list) {
  return [...list].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.correctCount !== a.correctCount) return b.correctCount - a.correctCount;
    return a.totalTime - b.totalTime;
  });
}

function sortLiveScores(list) {
  return [...list].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.correctCount !== a.correctCount) return b.correctCount - a.correctCount;
    if (a.score > 0 || b.score > 0) {
      if (a.totalTime !== b.totalTime) return a.totalTime - b.totalTime;
    }
    if (b.answeredCount !== a.answeredCount) return b.answeredCount - a.answeredCount;
    return (a.joinedOrder || 0) - (b.joinedOrder || 0);
  });
}

function roomMediaUrl(value) {
  const match = String(value || '').match(/\/api\/media\/([^/?#]+)/);
  return match ? signedMediaUrl(decodeURIComponent(match[1])) : String(value || '');
}

function normalizeSnapshotQuestion(q, idx) {
  const questionId = String(q.questionId || q.id || `q_${idx + 1}`);
  const options = normalizeQuestionOptions(q.options, q.correct, questionId);
  const correctOpt = options.find((o) => o.isCorrect) || options[0];
  return {
    id: idx + 1,
    questionId,
    section: q.section || '',
    slide: q.sourceRef || q.slide || '',
    sourceRef: q.sourceRef || q.slide || '',
    difficulty: q.difficulty || 'medium',
    timeLimitSec: Number(q.timeLimitSec) || env.DEFAULT_ANSWER_DURATION_SEC,
    revealDurationSec: Number(q.revealDurationSec) || env.DEFAULT_REVEAL_DURATION_SEC,
    content: q.content || q.question,
    question: q.content || q.question,
    questionImage: roomMediaUrl(q.questionImage),
    questionType: q.questionType || 'mcq',
    options,
    correctOptionId: correctOpt ? correctOpt.id : '',
    correct: Math.max(0, options.findIndex((o) => o.isCorrect)),
    explanation: q.explanation || ''
  };
}

/**
 * Lấy (và cache) đề thi cá nhân hóa + timeline riêng cho thí sinh (roomId + studentId)
 */
function getStudentExamBundle(room, mssv) {
  const cleanMssv = String(mssv || '').trim().toUpperCase();
  if (!room.studentExams) room.studentExams = new Map();
  if (room.studentExams.has(cleanMssv)) {
    return room.studentExams.get(cleanMssv);
  }
  const examCode = generateExamCode(room.sessionId, cleanMssv);
  const questions = generateStudentExam(room.questions, room.sessionId, cleanMssv);
  const timeline = buildTimeline(questions);
  const bundle = { examCode, questions, timeline };
  room.studentExams.set(cleanMssv, bundle);
  return bundle;
}

function hydrateRoomFromDb(sessionRow) {
  const snapshot = JSON.parse(sessionRow.snapshot_json || '{}');
  const questions = (snapshot.questions || []).map(normalizeSnapshotQuestion);
  const questionById = new Map(questions.map((q) => [q.questionId, q]));
  const timeline = buildTimeline(questions);

  const participantRows = db
    .prepare('SELECT * FROM session_participants WHERE session_id = ? ORDER BY joined_order ASC')
    .all(sessionRow.id);

  const registeredPlayers = [];
  const playerProgress = new Map();
  const results = [];

  for (const p of participantRows) {
    const examCode = generateExamCode(sessionRow.id, p.student_code);
    registeredPlayers.push({
      id: p.id,
      name: p.name,
      mssv: p.student_code,
      examCode,
      joinedAt: p.joined_at
    });

    const ansRows = db
      .prepare('SELECT * FROM participant_answers WHERE participant_id = ?')
      .all(p.id);
    const answersById = new Map();
    for (const a of ansRows) {
      const qId =
        a.question_id ||
        questions[a.question_index]?.questionId ||
        String(a.question_index);
      const qObj = questionById.get(qId);
      const optId =
        a.selected_option_id ||
        qObj?.options?.[a.selected_index]?.id ||
        '';
      answersById.set(qId, {
        questionId: qId,
        selectedOptionId: optId,
        spent: a.spent_sec,
        isRight: Boolean(a.is_correct),
        earned: a.earned_score
      });
    }

    const finalRecord = p.submitted
      ? {
          id: p.id,
          name: p.name,
          mssv: p.student_code,
          examCode,
          score: p.score,
          correctCount: p.correct_count,
          totalQuestions: p.total_questions || questions.length,
          totalTime: p.total_time_sec,
          finishedAt: p.finished_at || p.joined_at
        }
      : null;

    if (finalRecord) results.push(finalRecord);

    playerProgress.set(p.student_code, {
      participantId: p.id,
      attemptTokenHash: p.attempt_token_hash || '',
      name: p.name,
      mssv: p.student_code,
      examCode,
      joinedOrder: p.joined_order,
      answersById,
      submitted: Boolean(p.submitted),
      finalRecord
    });
  }

  const room = {
    sessionId: sessionRow.id,
    roomCode: sessionRow.room_code,
    hostUserId: sessionRow.host_user_id,
    quizSetId: sessionRow.quiz_set_id,
    title: sessionRow.title,
    description: snapshot.description || '',
    goalType: snapshot.goalType || 'minigame',
    roomTheme: snapshot.roomTheme || 'default',
    status: sessionRow.status,
    startedAt: sessionRow.started_at || null,
    finishedAt: sessionRow.finished_at || null,
    customBaseUrl: sessionRow.custom_base_url || '',
    prepareDurationSec: env.PREPARE_DURATION_SEC,
    questions,
    questionById,
    timeline,
    studentExams: new Map(),
    registeredPlayers,
    playerProgress,
    results
  };

  liveRooms.set(room.roomCode, room);
  return room;
}

function getRoom(roomCode) {
  const cleanCode = String(roomCode || '').trim().toUpperCase();
  if (!cleanCode) return null;
  if (liveRooms.has(cleanCode)) return liveRooms.get(cleanCode);

  const row = db.prepare('SELECT * FROM quiz_sessions WHERE room_code = ?').get(cleanCode);
  if (!row) return null;
  return hydrateRoomFromDb(row);
}

function createRoomFromQuiz(hostUserId, quizSetId) {
  const quiz = db
    .prepare('SELECT * FROM quiz_sets WHERE id = ? AND user_id = ?')
    .get(quizSetId, hostUserId);
  if (!quiz) {
    const err = new Error('Không tìm thấy bộ đề để mở phòng thi.');
    err.statusCode = 404;
    throw err;
  }

  const qRows = db
    .prepare('SELECT * FROM questions WHERE quiz_set_id = ? ORDER BY order_index ASC')
    .all(quiz.id);
  if (qRows.length === 0) {
    const err = new Error('Bộ đề chưa có câu hỏi nào.');
    err.statusCode = 400;
    throw err;
  }

  const questions = qRows
    .filter((r) => (r.question_type || 'mcq') !== 'essay')
    .map((r, idx) => {
      const rawOpts = JSON.parse(r.options_json || '[]');
      const options = normalizeQuestionOptions(rawOpts, r.correct_index, r.id);
      const correctOpt = options.find((o) => o.isCorrect) || options[0];
      return {
        id: idx + 1,
        questionId: r.id,
        section: r.section,
        slide: r.source_ref,
        sourceRef: r.source_ref,
        difficulty: r.difficulty,
        timeLimitSec: Number(r.time_limit_sec) || env.DEFAULT_ANSWER_DURATION_SEC,
        revealDurationSec: Number(r.reveal_duration_sec) || env.DEFAULT_REVEAL_DURATION_SEC,
        content: r.question_text,
        question: r.question_text,
        questionImage: roomMediaUrl(r.question_image),
        questionType: r.question_type || 'mcq',
        options,
        correctOptionId: correctOpt ? correctOpt.id : '',
        correct: Math.max(0, options.findIndex((o) => o.isCorrect)),
        explanation: r.explanation
      };
    });

  const sessionId = newId('ses');
  const roomCode = generateRoomCode();
  const now = new Date().toISOString();
  const snapshot = {
    title: quiz.title,
    description: quiz.description,
    goalType: quiz.goal_type,
    roomTheme: quiz.room_theme || 'default',
    questions
  };

  db.prepare(
    `INSERT INTO quiz_sessions (id, room_code, host_user_id, quiz_set_id, title, status, custom_base_url, snapshot_json, started_at, finished_at, created_at)
     VALUES (?, ?, ?, ?, ?, 'WAITING', '', ?, NULL, NULL, ?)`
  ).run(sessionId, roomCode, hostUserId, quiz.id, quiz.title, JSON.stringify(snapshot), now);

  const row = db.prepare('SELECT * FROM quiz_sessions WHERE id = ?').get(sessionId);
  return hydrateRoomFromDb(row);
}

function persistRoomState(room) {
  db.prepare(
    `UPDATE quiz_sessions
     SET status = ?, custom_base_url = ?, started_at = ?, finished_at = ?
     WHERE id = ?`
  ).run(room.status, room.customBaseUrl, room.startedAt, room.finishedAt, room.sessionId);
}

function createAttemptToken() {
  return crypto.randomBytes(32).toString('base64url');
}

function hashAttemptToken(token) {
  return crypto.createHash('sha256').update(String(token || '')).digest('hex');
}

function verifyAttemptToken(state, token) {
  const actual = hashAttemptToken(token);
  return Boolean(state?.attemptTokenHash && actual.length === state.attemptTokenHash.length &&
    crypto.timingSafeEqual(Buffer.from(actual), Buffer.from(state.attemptTokenHash)));
}

function ensurePlayerProgress(room, name, mssv, attemptTokenHash = '') {
  const cleanMssv = String(mssv || '').trim().toUpperCase();
  const cleanName = String(name || '').trim();
  const examCode = generateExamCode(room.sessionId, cleanMssv);
  let state = room.playerProgress.get(cleanMssv);
  if (!state) {
    const participantId = newId('sv');
    const joinedOrder = room.registeredPlayers.length + 1;
    const now = new Date().toISOString();

    db.prepare(
      `INSERT OR IGNORE INTO session_participants (id, session_id, name, student_code, attempt_token_hash, score, correct_count, total_questions, total_time_sec, submitted, joined_order, joined_at)
       VALUES (?, ?, ?, ?, ?, 0, 0, ?, 0, 0, ?, ?)`
    ).run(participantId, room.sessionId, cleanName, cleanMssv, attemptTokenHash, room.questions.length, joinedOrder, now);

    const dbRow = db
      .prepare('SELECT id, joined_order FROM session_participants WHERE session_id = ? AND student_code = ?')
      .get(room.sessionId, cleanMssv);

    state = {
      participantId: dbRow?.id || participantId,
      attemptTokenHash,
      name: cleanName,
      mssv: cleanMssv,
      examCode,
      joinedOrder: dbRow?.joined_order || joinedOrder,
      answersById: new Map(),
      submitted: false,
      finalRecord: null
    };
    room.playerProgress.set(cleanMssv, state);
  } else if (attemptTokenHash && !state.attemptTokenHash) {
    state.attemptTokenHash = attemptTokenHash;
    db.prepare('UPDATE session_participants SET attempt_token_hash = ? WHERE id = ?').run(
      attemptTokenHash,
      state.participantId
    );
    if (cleanName && state.name !== cleanName) state.name = cleanName;
  } else if (cleanName && state.name !== cleanName) {
    state.name = cleanName;
    db.prepare('UPDATE session_participants SET name = ? WHERE id = ?').run(
      cleanName,
      state.participantId
    );
  }
  return state;
}

function persistAnswer(state, slotIdx, answerObj) {
  db.prepare(
    `INSERT OR IGNORE INTO participant_answers (id, participant_id, question_index, selected_index, question_id, selected_option_id, is_correct, spent_sec, earned_score, answered_at)
     VALUES (?, ?, ?, -1, ?, ?, ?, ?, ?, ?)`
  ).run(
    newId('ans'),
    state.participantId,
    slotIdx,
    answerObj.questionId,
    answerObj.selectedOptionId,
    answerObj.isRight ? 1 : 0,
    answerObj.spent,
    answerObj.earned,
    new Date().toISOString()
  );
}

function persistSubmission(state, record) {
  db.prepare(
    `UPDATE session_participants
     SET name = ?, score = ?, correct_count = ?, total_questions = ?, total_time_sec = ?, submitted = 1, finished_at = ?
     WHERE id = ?`
  ).run(
    record.name,
    record.score,
    record.correctCount,
    record.totalQuestions,
    record.totalTime,
    record.finishedAt,
    state.participantId
  );
}

function checkAutoFinalize(room) {
  if (room.status !== 'LIVE' || room.registeredPlayers.length === 0) return false;
  const submittedSet = new Set(room.results.map((r) => r.mssv));
  const allDone = room.registeredPlayers.every((p) => submittedSet.has(p.mssv));
  if (allDone) {
    room.status = 'FINISHED';
    room.finishedAt = Date.now();
    persistRoomState(room);
    return true;
  }
  return false;
}

function finalizeRoom(room) {
  const submittedSet = new Set(room.results.map((r) => r.mssv));
  for (const state of room.playerProgress.values()) {
    if (!submittedSet.has(state.mssv) && state.answersById.size > 0) {
      const bundle = getStudentExamBundle(room, state.mssv);
      const totals = computeStudentTotals(
        room,
        state,
        bundle.timeline,
        bundle.timeline.slots.length - 1
      );
      const record = {
        id: state.participantId,
        name: state.name,
        mssv: state.mssv,
        examCode: state.examCode,
        score: totals.score,
        correctCount: totals.correctCount,
        totalQuestions: room.questions.length,
        totalTime: totals.totalTime,
        finishedAt: new Date().toISOString()
      };
      room.results.push(record);
      submittedSet.add(state.mssv);
      state.submitted = true;
      state.finalRecord = record;
      persistSubmission(state, record);
    }
  }
  room.status = 'FINISHED';
  room.finishedAt = Date.now();
  persistRoomState(room);
}

function resetRoom(room) {
  db.prepare('DELETE FROM session_participants WHERE session_id = ?').run(room.sessionId);
  room.results = [];
  room.playerProgress.clear();
  room.studentExams.clear();
  room.registeredPlayers = [];
  room.status = 'WAITING';
  room.startedAt = null;
  room.finishedAt = null;
  persistRoomState(room);
}

module.exports = {
  getRoom,
  createRoomFromQuiz,
  getStudentExamBundle,
  createAttemptToken,
  hashAttemptToken,
  verifyAttemptToken,
  persistRoomState,
  ensurePlayerProgress,
  persistAnswer,
  persistSubmission,
  checkAutoFinalize,
  finalizeRoom,
  resetRoom,
  getPlayUrl,
  getQrDataUrl,
  getLocalIPv4,
  normalizeBaseUrl,
  sortLeaderboard,
  sortLiveScores
};
