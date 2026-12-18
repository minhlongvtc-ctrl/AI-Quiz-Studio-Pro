const os = require('os');
const crypto = require('crypto');
const QRCode = require('qrcode');
const env = require('../config/env');
const { query, queryOne, queryAll, newId } = require('../db/database');
const { buildTimeline, computeStudentTotals } = require('./quizClock');
const {
  normalizeQuestionOptions,
  generateExamCode,
  generateStudentExam
} = require('./antiCheatShuffle');
const { signedMediaUrl } = require('./mediaAccess');
const {
  normalizeRoomThemeValue,
  backfillQuizMediaIfNeeded
} = require('./quizMediaBackfill');

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const liveRooms = new Map(); // roomCode -> LiveRoom
const qrCache = new Map(); // url -> dataUrl

async function generateRoomCode() {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    let code = '';
    for (let i = 0; i < 6; i += 1) {
      code += ROOM_ALPHABET[crypto.randomInt(0, ROOM_ALPHABET.length)];
    }
    const exists = await queryOne('SELECT id FROM quiz_sessions WHERE room_code = $1', [code]);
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

function stripMediaToken(value) {
  const match = String(value || '').match(/\/api\/media\/([^/?#]+)/);
  return match ? `/api/media/${decodeURIComponent(match[1])}` : String(value || '');
}

/**
 * Ký tươi token ảnh cho 1 câu hỏi (cả questionImage lẫn từng opt.image) ngay lúc trả API phòng Live
 * -> đảm bảo học sinh không đăng nhập luôn tải được ảnh và token không bao giờ bị hết hạn 2 giờ.
 */
function signQuestionMedia(q) {
  if (!q || typeof q !== 'object') return q;
  return {
    ...q,
    questionImage: roomMediaUrl(q.questionImage),
    options: Array.isArray(q.options)
      ? q.options.map((o) => ({
          ...o,
          image: roomMediaUrl(o?.image)
        }))
      : []
  };
}

function normalizeSnapshotQuestion(q, idx) {
  const questionId = String(q.questionId || q.id || `q_${idx + 1}`);
  const options = normalizeQuestionOptions(q.options, q.correct, questionId).map((o) => ({
    ...o,
    image: stripMediaToken(o.image)
  }));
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
    questionImage: stripMediaToken(q.questionImage),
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

function mapDbQuestionRowsToRoomQuestions(qRows) {
  return (qRows || [])
    .filter((r) => (r.question_type || 'mcq') !== 'essay')
    .map((r, idx) => {
      const rawOpts = JSON.parse(r.options_json || '[]');
      const options = normalizeQuestionOptions(rawOpts, r.correct_index, r.id).map((o) => ({
        ...o,
        image: stripMediaToken(o.image)
      }));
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
        questionImage: stripMediaToken(r.question_image),
        questionType: r.question_type || 'mcq',
        options,
        correctOptionId: correctOpt ? correctOpt.id : '',
        correct: Math.max(0, options.findIndex((o) => o.isCorrect)),
        explanation: r.explanation
      };
    });
}

async function hydrateRoomFromDb(sessionRow) {
  const snapshot = JSON.parse(sessionRow.snapshot_json || '{}');
  let questions = (snapshot.questions || []).map(normalizeSnapshotQuestion);
  let roomTheme = normalizeRoomThemeValue(snapshot.roomTheme);

  // Bù ảnh tự động từ bảng questions (kèm backfill Studio cũ) nếu phòng được mở từ trước khi có ảnh hoặc đang ở sảnh WAITING
  if (sessionRow.quiz_set_id) {
    try {
      const quizRow = await queryOne('SELECT * FROM quiz_sets WHERE id = $1', [
        sessionRow.quiz_set_id
      ]);
      if (quizRow) {
        const qRows = await queryAll(
          'SELECT * FROM questions WHERE quiz_set_id = $1 ORDER BY order_index ASC',
          [quizRow.id]
        );
        await backfillQuizMediaIfNeeded(quizRow, qRows);
        roomTheme = normalizeRoomThemeValue(quizRow.room_theme || roomTheme);

        if (sessionRow.status === 'WAITING' && qRows.length > 0) {
          const refreshed = mapDbQuestionRowsToRoomQuestions(qRows);
          if (refreshed.length > 0) {
            questions = refreshed;
          }
        } else if (qRows.length > 0) {
          const dbQMap = new Map(qRows.map((r) => [r.id, r]));
          questions = questions.map((q, qIdx) => {
            const dbRow = dbQMap.get(q.questionId) || qRows[qIdx];
            if (!dbRow) return q;
            const dbOpts = normalizeQuestionOptions(
              JSON.parse(dbRow.options_json || '[]'),
              dbRow.correct_index,
              dbRow.id
            );
            const dbOptById = new Map(dbOpts.map((o) => [o.id, o]));
            return {
              ...q,
              questionImage: q.questionImage || stripMediaToken(dbRow.question_image),
              options: (q.options || []).map((opt, oi) => ({
                ...opt,
                image:
                  opt.image ||
                  stripMediaToken(dbOptById.get(opt.id)?.image || dbOpts[oi]?.image || '')
              }))
            };
          });
        }
      }
    } catch (err) {
      console.warn('[roomManager] Hydrate media sync warning:', err?.message || err);
    }
  }

  const questionById = new Map(questions.map((q) => [q.questionId, q]));
  const timeline = buildTimeline(questions);

  const participantRows = await queryAll(
    'SELECT * FROM session_participants WHERE session_id = $1 ORDER BY joined_order ASC',
    [sessionRow.id]
  );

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

    const ansRows = await queryAll(
      'SELECT * FROM participant_answers WHERE participant_id = $1',
      [p.id]
    );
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
        spent: Number(a.spent_sec) || 0,
        isRight: Boolean(a.is_correct),
        earned: Number(a.earned_score) || 0
      });
    }

    const finalRecord = p.submitted
      ? {
          id: p.id,
          name: p.name,
          mssv: p.student_code,
          examCode,
          score: Number(p.score) || 0,
          correctCount: Number(p.correct_count) || 0,
          totalQuestions: Number(p.total_questions) || questions.length,
          totalTime: Number(p.total_time_sec) || 0,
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
      joinedOrder: Number(p.joined_order) || 1,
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
    roomTheme,
    status: sessionRow.status,
    startedAt: sessionRow.started_at ? Number(sessionRow.started_at) : null,
    finishedAt: sessionRow.finished_at ? Number(sessionRow.finished_at) : null,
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

async function getRoom(roomCode) {
  const cleanCode = String(roomCode || '').trim().toUpperCase();
  if (!cleanCode) return null;
  if (liveRooms.has(cleanCode)) return liveRooms.get(cleanCode);

  const row = await queryOne('SELECT * FROM quiz_sessions WHERE room_code = $1', [cleanCode]);
  if (!row) return null;
  return hydrateRoomFromDb(row);
}

async function createRoomFromQuiz(hostUserId, quizSetId) {
  const quiz = await queryOne(
    'SELECT * FROM quiz_sets WHERE id = $1 AND user_id = $2',
    [quizSetId, hostUserId]
  );
  if (!quiz) {
    const err = new Error('Không tìm thấy bộ đề để mở phòng thi.');
    err.statusCode = 404;
    throw err;
  }

  const qRows = await queryAll(
    'SELECT * FROM questions WHERE quiz_set_id = $1 ORDER BY order_index ASC',
    [quiz.id]
  );
  if (qRows.length === 0) {
    const err = new Error('Bộ đề chưa có câu hỏi nào.');
    err.statusCode = 400;
    throw err;
  }

  await backfillQuizMediaIfNeeded(quiz, qRows);

  const questions = mapDbQuestionRowsToRoomQuestions(qRows);
  if (questions.length === 0) {
    const err = new Error('Bộ đề chưa có câu hỏi trắc nghiệm nào để mở phòng thi trực tuyến.');
    err.statusCode = 400;
    throw err;
  }

  const sessionId = newId('ses');
  const roomCode = await generateRoomCode();
  const now = new Date().toISOString();
  const snapshot = {
    title: quiz.title,
    description: quiz.description,
    goalType: quiz.goal_type,
    roomTheme: normalizeRoomThemeValue(quiz.room_theme),
    questions
  };

  await query(
    `INSERT INTO quiz_sessions (id, room_code, host_user_id, quiz_set_id, title, status, custom_base_url, snapshot_json, started_at, finished_at, created_at)
     VALUES ($1, $2, $3, $4, $5, 'WAITING', '', $6, NULL, NULL, $7)`,
    [sessionId, roomCode, hostUserId, quiz.id, quiz.title, JSON.stringify(snapshot), now]
  );

  const row = await queryOne('SELECT * FROM quiz_sessions WHERE id = $1', [sessionId]);
  return hydrateRoomFromDb(row);
}

async function persistRoomState(room) {
  await query(
    `UPDATE quiz_sessions
     SET status = $1, custom_base_url = $2, started_at = $3, finished_at = $4
     WHERE id = $5`,
    [room.status, room.customBaseUrl, room.startedAt, room.finishedAt, room.sessionId]
  );
}

function createAttemptToken() {
  return crypto.randomBytes(32).toString('base64url');
}

function hashAttemptToken(token) {
  return crypto.createHash('sha256').update(String(token || '')).digest('hex');
}

function verifyAttemptToken(state, token) {
  const actual = hashAttemptToken(token);
  return Boolean(
    state?.attemptTokenHash &&
      actual.length === state.attemptTokenHash.length &&
      crypto.timingSafeEqual(Buffer.from(actual), Buffer.from(state.attemptTokenHash))
  );
}

async function ensurePlayerProgress(room, name, mssv, attemptTokenHash = '') {
  const cleanMssv = String(mssv || '').trim().toUpperCase();
  const cleanName = String(name || '').trim();
  const examCode = generateExamCode(room.sessionId, cleanMssv);
  let state = room.playerProgress.get(cleanMssv);
  if (!state) {
    const participantId = newId('sv');
    const joinedOrder = room.registeredPlayers.length + 1;
    const now = new Date().toISOString();

    await query(
      `INSERT INTO session_participants (id, session_id, name, student_code, attempt_token_hash, score, correct_count, total_questions, total_time_sec, submitted, joined_order, joined_at)
       VALUES ($1, $2, $3, $4, $5, 0, 0, $6, 0, 0, $7, $8)
       ON CONFLICT (session_id, student_code) DO NOTHING`,
      [participantId, room.sessionId, cleanName, cleanMssv, attemptTokenHash, room.questions.length, joinedOrder, now]
    );

    const dbRow = await queryOne(
      'SELECT id, joined_order FROM session_participants WHERE session_id = $1 AND student_code = $2',
      [room.sessionId, cleanMssv]
    );

    state = {
      participantId: dbRow?.id || participantId,
      attemptTokenHash,
      name: cleanName,
      mssv: cleanMssv,
      examCode,
      joinedOrder: Number(dbRow?.joined_order) || joinedOrder,
      answersById: new Map(),
      submitted: false,
      finalRecord: null
    };
    room.playerProgress.set(cleanMssv, state);
  } else if (attemptTokenHash && !state.attemptTokenHash) {
    state.attemptTokenHash = attemptTokenHash;
    await query(
      'UPDATE session_participants SET attempt_token_hash = $1 WHERE id = $2',
      [attemptTokenHash, state.participantId]
    );
    if (cleanName && state.name !== cleanName) state.name = cleanName;
  } else if (cleanName && state.name !== cleanName) {
    state.name = cleanName;
    await query(
      'UPDATE session_participants SET name = $1 WHERE id = $2',
      [cleanName, state.participantId]
    );
  }
  return state;
}

async function persistAnswer(state, slotIdx, answerObj) {
  await query(
    `INSERT INTO participant_answers (id, participant_id, question_index, selected_index, question_id, selected_option_id, is_correct, spent_sec, earned_score, answered_at)
     VALUES ($1, $2, $3, -1, $4, $5, $6, $7, $8, $9)
     ON CONFLICT (participant_id, question_index) DO NOTHING`,
    [
      newId('ans'),
      state.participantId,
      slotIdx,
      answerObj.questionId,
      answerObj.selectedOptionId,
      answerObj.isRight ? 1 : 0,
      answerObj.spent,
      answerObj.earned,
      new Date().toISOString()
    ]
  );
}

async function persistSubmission(state, record) {
  await query(
    `UPDATE session_participants
     SET name = $1, score = $2, correct_count = $3, total_questions = $4, total_time_sec = $5, submitted = 1, finished_at = $6
     WHERE id = $7`,
    [
      record.name,
      record.score,
      record.correctCount,
      record.totalQuestions,
      record.totalTime,
      record.finishedAt,
      state.participantId
    ]
  );
}

async function checkAutoFinalize(room) {
  if (room.status !== 'LIVE' || room.registeredPlayers.length === 0) return false;
  const submittedSet = new Set(room.results.map((r) => r.mssv));
  const allDone = room.registeredPlayers.every((p) => submittedSet.has(p.mssv));
  if (allDone) {
    room.status = 'FINISHED';
    room.finishedAt = Date.now();
    await persistRoomState(room);
    return true;
  }
  return false;
}

async function finalizeRoom(room) {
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
      await persistSubmission(state, record);
    }
  }
  room.status = 'FINISHED';
  room.finishedAt = Date.now();
  await persistRoomState(room);
}

async function refreshRoomQuestionsFromQuizSet(room) {
  if (!room?.quizSetId) return false;
  const quiz = await queryOne('SELECT * FROM quiz_sets WHERE id = $1', [room.quizSetId]);
  if (!quiz) return false;
  const qRows = await queryAll(
    'SELECT * FROM questions WHERE quiz_set_id = $1 ORDER BY order_index ASC',
    [quiz.id]
  );
  await backfillQuizMediaIfNeeded(quiz, qRows);
  const nextQuestions = mapDbQuestionRowsToRoomQuestions(qRows);
  if (nextQuestions.length === 0) return false;

  room.title = quiz.title;
  room.description = quiz.description || '';
  room.goalType = quiz.goal_type || 'minigame';
  room.roomTheme = normalizeRoomThemeValue(quiz.room_theme);
  room.questions = nextQuestions;
  room.questionById = new Map(nextQuestions.map((q) => [q.questionId, q]));
  room.timeline = buildTimeline(nextQuestions);
  room.studentExams.clear();

  const snapshot = {
    title: room.title,
    description: room.description,
    goalType: room.goalType,
    roomTheme: room.roomTheme,
    questions: nextQuestions
  };
  await query(
    'UPDATE quiz_sessions SET title = $1, snapshot_json = $2 WHERE id = $3',
    [room.title, JSON.stringify(snapshot), room.sessionId]
  );
  return true;
}

/**
 * Đồng bộ ngay các phòng đang ở trạng thái WAITING khi giáo viên lưu chỉnh sửa câu hỏi / hình ảnh trong Editor
 */
async function syncWaitingRoomsForQuiz(quizSetId) {
  if (!quizSetId) return;
  try {
    const waitingRows = await queryAll(
      `SELECT id, room_code FROM quiz_sessions WHERE quiz_set_id = $1 AND status = 'WAITING'`,
      [quizSetId]
    );
    for (const r of waitingRows) {
      const code = String(r.room_code || '').toUpperCase();
      if (liveRooms.has(code)) {
        await refreshRoomQuestionsFromQuizSet(liveRooms.get(code));
      } else {
        // Khi phòng chưa nạp vào RAM, cập nhật lại snapshot_json trong DB thông qua hydrate + refresh
        const fullRow = await queryOne('SELECT * FROM quiz_sessions WHERE id = $1', [r.id]);
        if (fullRow) {
          const hydrated = await hydrateRoomFromDb(fullRow);
          await refreshRoomQuestionsFromQuizSet(hydrated);
        }
      }
    }
  } catch (err) {
    console.warn('[roomManager] syncWaitingRoomsForQuiz warning:', err?.message || err);
  }
}

async function resetRoom(room) {
  await query('DELETE FROM session_participants WHERE session_id = $1', [room.sessionId]);
  room.results = [];
  room.playerProgress.clear();
  room.studentExams.clear();
  room.registeredPlayers = [];
  room.status = 'WAITING';
  room.startedAt = null;
  room.finishedAt = null;
  await refreshRoomQuestionsFromQuizSet(room);
  await persistRoomState(room);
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
  syncWaitingRoomsForQuiz,
  getPlayUrl,
  getQrDataUrl,
  getLocalIPv4,
  normalizeBaseUrl,
  roomMediaUrl,
  signQuestionMedia,
  sortLeaderboard,
  sortLiveScores
};
