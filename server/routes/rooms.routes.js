const express = require('express');
const env = require('../config/env');
const { queryAll } = require('../db/database');
const { requireAuth } = require('../middleware/auth');
const clockSvc = require('../services/quizClock');
const roomMgr = require('../services/roomManager');
const { gradeExamSubmission } = require('../services/antiCheatShuffle');

const router = express.Router();

async function requireRoomHost(req, res, next) {
  try {
    const room = await roomMgr.getRoom(req.params.roomCode);
    if (!room) {
      return res.status(404).json({ error: 'Không tìm thấy phòng thi với mã này.' });
    }
    if (!req.user || room.hostUserId !== req.user.id) {
      return res.status(403).json({ error: 'Bạn không có quyền điều khiển phòng thi này.' });
    }
    req.room = room;
    return next();
  } catch (err) {
    console.error('requireRoomHost error:', err);
    return res.status(500).json({ error: 'Không thể tải thông tin phòng thi.' });
  }
}

async function loadPublicRoom(req, res, next) {
  try {
    const room = await roomMgr.getRoom(req.params.roomCode);
    if (!room) {
      return res.status(404).json({ error: 'Mã phòng thi không tồn tại hoặc đã bị đóng.' });
    }
    req.room = room;
    return next();
  } catch (err) {
    console.error('loadPublicRoom error:', err);
    return res.status(500).json({ error: 'Không thể tải thông tin phòng thi.' });
  }
}

function requireAttempt(req, res, room, mssv) {
  const cleanMssv = String(mssv || '').trim().toUpperCase();
  const state = room.playerProgress.get(cleanMssv);
  if (!state || !roomMgr.verifyAttemptToken(state, req.get('x-attempt-token'))) {
    res.status(403).json({ error: 'Phiên làm bài không hợp lệ hoặc đã hết quyền truy cập.' });
    return null;
  }
  req.playerState = state;
  return state;
}

// ==================== HOST MANAGEMENT ROUTES ====================

router.post('/', requireAuth, async (req, res) => {
  try {
    const { quizSetId } = req.body || {};
    if (!quizSetId) {
      return res.status(400).json({ error: 'Thiếu mã bộ đề (quizSetId).' });
    }
    const room = await roomMgr.createRoomFromQuiz(req.user.id, quizSetId);
    return res.status(201).json({
      ok: true,
      room: {
        sessionId: room.sessionId,
        roomCode: room.roomCode,
        title: room.title,
        roomTheme: room.roomTheme || 'default',
        status: room.status,
        totalQuestions: room.questions.length,
        totalDurationSec: room.timeline.totalDurationSec
      }
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.message || 'Không thể mở phòng thi.' });
  }
});

router.get('/', requireAuth, async (req, res) => {
  try {
    const rows = await queryAll(
      `SELECT s.id, s.room_code, s.quiz_set_id, s.title, s.status, s.started_at, s.finished_at, s.created_at,
              (SELECT COUNT(*) FROM session_participants p WHERE p.session_id = s.id) AS participant_count,
              (SELECT COUNT(*) FROM session_participants p WHERE p.session_id = s.id AND p.submitted = 1) AS completed_count
       FROM quiz_sessions s
       WHERE s.host_user_id = $1
       ORDER BY s.created_at DESC
       LIMIT 30`,
      [req.user.id]
    );

    return res.json({
      ok: true,
      rooms: rows.map((r) => ({
        sessionId: r.id,
        roomCode: r.room_code,
        quizSetId: r.quiz_set_id,
        title: r.title,
        status: r.status,
        participantCount: Number(r.participant_count) || 0,
        completedCount: Number(r.completed_count) || 0,
        startedAt: r.started_at,
        finishedAt: r.finished_at,
        createdAt: r.created_at
      }))
    });
  } catch (err) {
    console.error('List rooms error:', err);
    return res.status(500).json({ error: 'Không thể tải danh sách phòng thi.' });
  }
});

router.post('/:roomCode/url', requireAuth, requireRoomHost, async (req, res) => {
  try {
    req.room.customBaseUrl = roomMgr.normalizeBaseUrl(req.body.customBaseUrl);
    await roomMgr.persistRoomState(req.room);
    return res.json({ ok: true, customBaseUrl: req.room.customBaseUrl });
  } catch (err) {
    console.error('Update room URL error:', err);
    return res.status(500).json({ error: 'Không thể cập nhật đường dẫn phòng thi.' });
  }
});

router.post('/:roomCode/start', requireAuth, requireRoomHost, async (req, res) => {
  try {
    const room = req.room;
    const now = Date.now();
    room.status = 'LIVE';
    room.startedAt = now + room.prepareDurationSec * 1000;
    room.finishedAt = null;
    await roomMgr.persistRoomState(room);
    return res.json({
      ok: true,
      status: room.status,
      startedAt: room.startedAt,
      serverNow: now,
      clock: clockSvc.getQuizClock(room, now)
    });
  } catch (err) {
    console.error('Start room error:', err);
    return res.status(500).json({ error: 'Không thể bắt đầu phiên thi.' });
  }
});

router.post('/:roomCode/open-lobby', requireAuth, requireRoomHost, async (req, res) => {
  try {
    const room = req.room;
    room.status = 'WAITING';
    room.startedAt = null;
    room.finishedAt = null;
    await roomMgr.persistRoomState(room);
    return res.json({ ok: true, status: room.status });
  } catch (err) {
    console.error('Open lobby error:', err);
    return res.status(500).json({ error: 'Không thể mở lại sảnh chờ.' });
  }
});

router.post('/:roomCode/finalize', requireAuth, requireRoomHost, async (req, res) => {
  try {
    await roomMgr.finalizeRoom(req.room);
    return res.json({
      ok: true,
      finalized: true,
      status: req.room.status,
      completedCount: req.room.results.length,
      registeredCount: req.room.registeredPlayers.length
    });
  } catch (err) {
    console.error('Finalize room error:', err);
    return res.status(500).json({ error: 'Không thể kết thúc phòng thi.' });
  }
});

router.post('/:roomCode/reset', requireAuth, requireRoomHost, async (req, res) => {
  try {
    await roomMgr.resetRoom(req.room);
    return res.json({ ok: true, status: req.room.status });
  } catch (err) {
    console.error('Reset room error:', err);
    return res.status(500).json({ error: 'Không thể đặt lại phòng thi.' });
  }
});

router.get('/:roomCode/export-csv', requireAuth, requireRoomHost, (req, res) => {
  const room = req.room;
  const sorted = roomMgr.sortLeaderboard(room.results);
  const headers = [
    'Hang',
    'Ho_va_Ten',
    'Ma_Dinh_Danh',
    'Ma_De',
    'So_Cau_Dung',
    'Tong_Thoi_Gian_Giay',
    'Tong_Diem',
    'Thoi_Diem'
  ];
  const rows = sorted.map((r, i) =>
    [
      i + 1,
      `"${String(r.name || '').replace(/"/g, '""')}"`,
      `"${String(r.mssv || '').replace(/"/g, '""')}"`,
      `"${String(r.examCode || '').replace(/"/g, '""')}"`,
      `${r.correctCount}/${r.totalQuestions}`,
      Number(r.totalTime || 0).toFixed(2),
      r.score,
      `"${new Date(r.finishedAt).toLocaleString('vi-VN')}"`
    ].join(',')
  );

  const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="Quiz_${room.roomCode}_Leaderboard.csv"`
  );
  res.send(csv);
});

// ==================== PUBLIC / PLAYER ROOM ROUTES ====================

router.get('/:roomCode/clock', loadPublicRoom, (req, res) => {
  const room = req.room;
  const now = Date.now();
  const cleanMssv = String(req.query.mssv || '').trim().toUpperCase();
  if (cleanMssv && !requireAttempt(req, res, room, cleanMssv)) return;
  const clock = cleanMssv
    ? clockSvc.getStudentClock(room, roomMgr.getStudentExamBundle(room, cleanMssv).timeline, now)
    : clockSvc.getQuizClock(room, now);

  res.json({
    roomCode: room.roomCode,
    status: room.status,
    startedAt: room.startedAt,
    serverNow: now,
    clock
  });
});

router.get('/:roomCode/session', loadPublicRoom, async (req, res) => {
  try {
    const room = req.room;
    await roomMgr.checkAutoFinalize(room);
    const now = Date.now();
    const cleanMssv = String(req.query.mssv || '').trim().toUpperCase();
    if (cleanMssv && !requireAttempt(req, res, room, cleanMssv)) return;
    const clock = cleanMssv
      ? clockSvc.getStudentClock(room, roomMgr.getStudentExamBundle(room, cleanMssv).timeline, now)
      : clockSvc.getQuizClock(room, now);

    if (req.query.lite === '1') {
      return res.json({
        sessionId: room.sessionId,
        roomCode: room.roomCode,
        title: room.title,
        description: room.description,
        roomTheme: room.roomTheme || 'default',
        status: room.status,
        finalized: room.status === 'FINISHED',
        serverNow: now,
        startedAt: room.startedAt,
        clock,
        totalQuestions: room.questions.length,
        completedCount: room.results.length,
        registeredCount: room.registeredPlayers.length
      });
    }

    const playUrl = roomMgr.getPlayUrl(room, req);
    const qrDataUrl = await roomMgr.getQrDataUrl(playUrl);
    const submittedSet = new Set(room.results.map((r) => r.mssv));
    const lobbyPlayers = room.registeredPlayers
      .map((p, idx) => ({
        ...p,
        order: idx + 1,
        hasSubmitted: submittedSet.has(p.mssv)
      }))
      .slice(-500)
      .reverse();

    return res.json({
      sessionId: room.sessionId,
      roomCode: room.roomCode,
      title: room.title,
      description: room.description,
      roomTheme: room.roomTheme || 'default',
      status: room.status,
      finalized: room.status === 'FINISHED',
      serverNow: now,
      startedAt: room.startedAt,
      finishedAt: room.finishedAt,
      clock,
      timeline: room.timeline.slots,
      playUrl,
      customBaseUrl: room.customBaseUrl,
      lanUrl: `http://${roomMgr.getLocalIPv4()}:${env.PORT}/play/${room.roomCode}`,
      qrDataUrl,
      registeredCount: room.registeredPlayers.length,
      registeredPlayers: lobbyPlayers,
      completedCount: room.results.length
    });
  } catch (err) {
    console.error('Get room session error:', err);
    return res.status(500).json({ error: 'Không thể tạo mã QR cho phòng thi.' });
  }
});

// Danh sách câu hỏi gốc cho Host preview (ẨN isCorrect & explanation, ký tươi token ảnh)
router.get('/:roomCode/questions', loadPublicRoom, (req, res) => {
  const safeQuestions = req.room.questions.map((q) => {
    const signed = roomMgr.signQuestionMedia(q);
    return {
      id: signed.id,
      questionId: signed.questionId,
      section: signed.section,
      sourceRef: signed.sourceRef,
      difficulty: signed.difficulty,
      timeLimitSec: signed.timeLimitSec,
      revealDurationSec: signed.revealDurationSec,
      question: signed.question,
      questionImage: signed.questionImage || '',
      options: (signed.options || []).map(({ id: optId, text, image }) => ({
        id: optId,
        text,
        image: image || ''
      }))
    };
  });
  res.json(safeQuestions);
});

// Đăng ký vào phòng thi -> cấp attemptId + examCode duy nhất cho thí sinh
router.post('/:roomCode/register', loadPublicRoom, async (req, res) => {
  try {
    const room = req.room;
    if (room.status === 'FINISHED') {
      return res.status(400).json({ error: 'Phiên thi này đã kết thúc. Vui lòng chờ Ban Tổ Chức mở phiên mới!' });
    }

    const name = String(req.body.name || '').trim();
    const mssv = String(req.body.mssv || '').trim().toUpperCase();
    if (!name || !mssv) {
      return res.status(400).json({ error: 'Vui lòng nhập đầy đủ Họ tên và MSSV / Mã định danh.' });
    }

    const existingState = room.playerProgress.get(mssv);
    if (existingState?.attemptTokenHash && !roomMgr.verifyAttemptToken(existingState, req.get('x-attempt-token'))) {
      return res.status(409).json({ error: 'Mã định danh đã được đăng ký trong phòng thi này.' });
    }
    const attemptToken = existingState?.attemptTokenHash ? null : roomMgr.createAttemptToken();
    const state = await roomMgr.ensurePlayerProgress(
      room,
      name,
      mssv,
      attemptToken ? roomMgr.hashAttemptToken(attemptToken) : ''
    );
    const bundle = roomMgr.getStudentExamBundle(room, mssv);

    let player = room.registeredPlayers.find((p) => p.mssv === mssv);
    if (!player) {
      player = {
        id: state.participantId,
        name,
        mssv,
        examCode: bundle.examCode,
        joinedAt: new Date().toISOString()
      };
      room.registeredPlayers.push(player);
    } else {
      player.name = name;
      player.examCode = bundle.examCode;
    }

    const now = Date.now();
    return res.json({
      ok: true,
      attemptId: state.participantId,
      examCode: bundle.examCode,
      ...(attemptToken ? { attemptToken } : {}),
      player,
      roomTitle: room.title,
      roomTheme: room.roomTheme || 'default',
      sessionStatus: room.status,
      startedAt: room.startedAt,
      serverNow: now,
      clock: clockSvc.getStudentClock(room, bundle.timeline, now),
      registeredCount: room.registeredPlayers.length
    });
  } catch (err) {
    console.error('Register player error:', err);
    return res.status(500).json({ error: 'Không thể đăng ký vào phòng thi.' });
  }
});

// API Lấy đề thi cá nhân hóa cho từng thí sinh (Đảo câu hỏi + Đảo đáp án theo Deterministic Seed, cắt bỏ isCorrect)
router.get('/:roomCode/exam', loadPublicRoom, (req, res) => {
  const room = req.room;
  const cleanMssv = String(req.query.mssv || '').trim().toUpperCase();
  if (!cleanMssv) {
    return res.status(400).json({ error: 'Thiếu mã định danh thí sinh (mssv).' });
  }

  const state = requireAttempt(req, res, room, cleanMssv);
  if (!state) return;
  if (!state) {
    return res.status(404).json({ error: 'Thí sinh chưa đăng ký vào phòng thi này.' });
  }

  const bundle = roomMgr.getStudentExamBundle(room, cleanMssv);
  const now = Date.now();

  const savedAnswers = {};
  for (const [qId, ans] of state.answersById.entries()) {
    savedAnswers[qId] = ans.selectedOptionId;
  }

  return res.json({
    ok: true,
    attemptId: state.participantId,
    examCode: bundle.examCode,
    roomId: room.sessionId,
    roomCode: room.roomCode,
    studentId: cleanMssv,
    studentName: state.name,
    roomTitle: room.title,
    roomTheme: room.roomTheme || 'default',
    status: room.status,
    startedAt: room.startedAt,
    serverNow: now,
    clock: clockSvc.getStudentClock(room, bundle.timeline, now),
    questions: (bundle.questions || []).map((q) => roomMgr.signQuestionMedia(q)), // Đã đảo thứ tự, cắt bỏ isCorrect/explanation và ký tươi token cho cả questionImage lẫn opt.image
    savedAnswers,
    submitted: state.submitted,
    finalRecord: state.finalRecord
  });
});

// Pha 1: Ghi nhận lựa chọn theo ID (questionId + selectedOptionId) — KHÔNG trả đúng/sai
router.post('/:roomCode/answer', loadPublicRoom, async (req, res) => {
  try {
    const room = req.room;
    if (room.status !== 'LIVE' || !room.startedAt) {
      return res.status(400).json({ error: 'Phiên thi chưa bắt đầu hoặc đã kết thúc.' });
    }

    const name = String(req.body.name || '').trim();
    const mssv = String(req.body.mssv || '').trim().toUpperCase();
    const questionId = String(req.body.questionId || '').trim();
    const selectedOptionId = String(req.body.selectedOptionId || '').trim();

    if (!name || !mssv || !questionId || !selectedOptionId) {
      return res.status(400).json({ error: 'Thiếu thông tin câu hỏi hoặc đáp án đã chọn.' });
    }

    const state = requireAttempt(req, res, room, mssv);
    if (!state) return;

    const rawQ = room.questionById.get(questionId);
    if (!rawQ) {
      return res.status(400).json({ error: 'Mã câu hỏi không hợp lệ.' });
    }

    const chosenOpt = rawQ.options.find((o) => o.id === selectedOptionId);
    if (!chosenOpt) {
      return res.status(400).json({ error: 'Mã phương án không hợp lệ.' });
    }

    const bundle = roomMgr.getStudentExamBundle(room, mssv);
    const slot = bundle.timeline.slots.find((s) => s.questionId === questionId);
    if (!slot) {
      return res.status(400).json({ error: 'Câu hỏi không nằm trong mã đề của thí sinh.' });
    }

    const clock = clockSvc.getStudentClock(room, bundle.timeline, Date.now());
    if (clock.phase === 'PREPARE') {
      return res.status(400).json({ error: 'Chưa bắt đầu câu hỏi.' });
    }
    if (clock.elapsedSec < slot.answerStartSec - 0.5 || clock.elapsedSec > slot.answerEndSec + 1.0) {
      return res.status(400).json({ error: 'Hết thời gian trả lời câu hỏi này.' });
    }

    if (state.answersById.has(questionId)) {
      const prev = state.answersById.get(questionId);
      return res.json({
        ok: true,
        alreadyAnswered: true,
        questionId,
        selectedOptionId: prev.selectedOptionId,
        spent: prev.spent
      });
    }

    const spent = Number(
      Math.min(slot.answerDurationSec, Math.max(0.1, clock.elapsedSec - slot.answerStartSec)).toFixed(2)
    );
    const timeLeft = Math.max(0, slot.answerDurationSec - spent);
    const isRight = Boolean(chosenOpt.isCorrect);
    const earned = isRight ? 500 + Math.round((timeLeft / slot.answerDurationSec) * 500) : 0;

    const ansObj = { questionId, selectedOptionId, spent, isRight, earned };
    state.answersById.set(questionId, ansObj);
    await roomMgr.persistAnswer(state, slot.qIdx, ansObj);

    return res.json({
      ok: true,
      questionId,
      selectedOptionId,
      spent
    });
  } catch (err) {
    console.error('Submit answer error:', err);
    return res.status(500).json({ error: 'Không thể lưu câu trả lời.' });
  }
});

// Pha 2: Công bố đáp án theo questionId (CHỈ mở sau khi Pha Trả Lời của thí sinh cho câu đó kết thúc)
router.get('/:roomCode/reveal/:questionId', loadPublicRoom, (req, res) => {
  const room = req.room;
  const questionId = String(req.params.questionId || '').trim();
  const cleanMssv = String(req.query.mssv || '').trim().toUpperCase();
  const state = requireAttempt(req, res, room, cleanMssv);
  if (!state) return;

  const rawQ = room.questionById.get(questionId);
  if (!rawQ) {
    return res.status(400).json({ error: 'Mã câu hỏi không hợp lệ.' });
  }
  if (!cleanMssv) {
    return res.status(400).json({ error: 'Thiếu mã thí sinh (mssv).' });
  }

  const bundle = roomMgr.getStudentExamBundle(room, cleanMssv);
  if (!clockSvc.isStudentQuestionRevealable(room, bundle.timeline, questionId)) {
    return res.status(403).json({ error: 'Chưa hết thời gian trả lời, chưa thể công bố đáp án.' });
  }

  const slot = bundle.timeline.slots.find((s) => s.questionId === questionId);
  const totals = clockSvc.computeStudentTotals(room, state, bundle.timeline, slot ? slot.qIdx : -1);
  const ans = state ? state.answersById.get(questionId) : null;

  res.json({
    ok: true,
    questionId,
    correctOptionId: rawQ.correctOptionId,
    explanation: rawQ.explanation,
    playerResult: {
      selectedOptionId: ans ? ans.selectedOptionId : null,
      spent: ans ? ans.spent : slot?.answerDurationSec || 20,
      isRight: ans ? ans.isRight : false,
      earned: ans ? ans.earned : 0,
      totalScore: totals.score,
      correctCount: totals.correctCount,
      totalTime: totals.totalTime
    }
  });
});

// Nộp bài & Chấm điểm bằng ID (questionId -> selectedOptionId)
router.post('/:roomCode/submit', loadPublicRoom, async (req, res) => {
  try {
    const room = req.room;
    const { name, mssv, answers } = req.body || {};
    if (!name || !mssv) {
      return res.status(400).json({ error: 'Thiếu thông tin người chơi.' });
    }

    const cleanMssv = String(mssv).trim().toUpperCase();
    const state = requireAttempt(req, res, room, cleanMssv);
    if (!state) return;
    const bundle = roomMgr.getStudentExamBundle(room, cleanMssv);

    // Đồng bộ các đáp án client gửi kèm (nếu có câu nào chưa kịp gọi /answer trước khi submit)
    if (answers && typeof answers === 'object') {
      for (const [qId, optId] of Object.entries(answers)) {
        if (!state.answersById.has(qId) && optId) {
          const rawQ = room.questionById.get(qId);
          const slot = bundle.timeline.slots.find((s) => s.questionId === qId);
          const chosenOpt = rawQ?.options?.find((o) => o.id === optId);
          if (rawQ && chosenOpt) {
            const isRight = Boolean(chosenOpt.isCorrect);
            const ansObj = {
              questionId: qId,
              selectedOptionId: optId,
              spent: slot?.answerDurationSec || 20,
              isRight,
              earned: isRight ? 500 : 0
            };
            state.answersById.set(qId, ansObj);
            await roomMgr.persistAnswer(state, slot ? slot.qIdx : 0, ansObj);
          }
        }
      }
    }

    // Chấm chéo bằng gradeExamSubmission theo optionId
    const answerMap = {};
    for (const [qId, ans] of state.answersById.entries()) {
      answerMap[qId] = ans.selectedOptionId;
    }
    const graded = gradeExamSubmission(room.questions, answerMap);
    const totals = clockSvc.computeStudentTotals(
      room,
      state,
      bundle.timeline,
      bundle.timeline.slots.length - 1
    );

    const record = {
      id: state.participantId,
      name: String(name).trim(),
      mssv: cleanMssv,
      examCode: bundle.examCode,
      score: totals.score,
      correctCount: graded.correctCount,
      totalQuestions: graded.totalQuestions,
      totalTime: totals.totalTime,
      finishedAt: new Date().toISOString()
    };

    const existingIdx = room.results.findIndex((r) => r.mssv === cleanMssv);
    if (existingIdx >= 0) {
      const prev = room.results[existingIdx];
      const isBetter =
        record.score > prev.score ||
        (record.score === prev.score && record.correctCount > prev.correctCount) ||
        (record.score === prev.score &&
          record.correctCount === prev.correctCount &&
          record.totalTime < prev.totalTime);
      if (isBetter) room.results[existingIdx] = record;
    } else {
      room.results.push(record);
    }

    const saved = existingIdx >= 0 ? room.results[existingIdx] : record;
    state.submitted = true;
    state.finalRecord = saved;
    await roomMgr.persistSubmission(state, saved);
    await roomMgr.checkAutoFinalize(room);

    const finalized = room.status === 'FINISHED';
    const sorted = roomMgr.sortLeaderboard(room.results);
    const rank = finalized ? sorted.findIndex((r) => r.mssv === cleanMssv) + 1 : null;
    const totalPlayers = finalized
      ? sorted.length
      : Math.max(room.registeredPlayers.length, room.results.length);

    return res.json({
      ok: true,
      finalized,
      rank,
      completedCount: room.results.length,
      registeredCount: room.registeredPlayers.length,
      totalPlayers,
      record: saved
    });
  } catch (err) {
    console.error('Submit room error:', err);
    return res.status(500).json({ error: 'Không thể nộp bài thi.' });
  }
});

router.get('/:roomCode/my-rank', loadPublicRoom, async (req, res) => {
  try {
    const room = req.room;
    await roomMgr.checkAutoFinalize(room);
    const cleanMssv = String(req.query.mssv || '').trim().toUpperCase();
    const state = requireAttempt(req, res, room, cleanMssv);
    if (!state) return;
    const finalized = room.status === 'FINISHED';
    const sorted = roomMgr.sortLeaderboard(room.results);
    const rank = finalized && cleanMssv ? sorted.findIndex((r) => r.mssv === cleanMssv) + 1 : null;
    return res.json({
      finalized,
      status: room.status,
      rank: rank && rank > 0 ? rank : null,
      totalPlayers: finalized
        ? sorted.length
        : Math.max(room.registeredPlayers.length, room.results.length),
      completedCount: room.results.length,
      registeredCount: room.registeredPlayers.length
    });
  } catch (err) {
    console.error('My rank error:', err);
    return res.status(500).json({ error: 'Không thể tải thứ hạng.' });
  }
});

// Live Top 10: tính điểm từng thí sinh trên các câu ĐÃ QUA Pha Trả Lời của chính thí sinh đó
router.get('/:roomCode/live-scores', loadPublicRoom, (req, res) => {
  const room = req.room;
  const now = Date.now();
  const list = Array.from(room.playerProgress.values()).map((state) => {
    const bundle = roomMgr.getStudentExamBundle(room, state.mssv);
    const sClock = clockSvc.getStudentClock(room, bundle.timeline, now);
    const maxSlot = clockSvc.getMaxRevealedSlotIndex(room, sClock);
    const totals = clockSvc.computeStudentTotals(room, state, bundle.timeline, maxSlot);
    return {
      name: state.name,
      mssv: state.mssv,
      examCode: bundle.examCode,
      score: totals.score,
      correctCount: totals.correctCount,
      answeredCount: totals.answeredCount,
      totalQuestions: room.questions.length,
      totalTime: totals.totalTime,
      finished: state.submitted,
      joinedOrder: state.joinedOrder
    };
  });
  res.json(roomMgr.sortLiveScores(list).slice(0, 10));
});

router.get('/:roomCode/leaderboard', loadPublicRoom, async (req, res) => {
  try {
    const room = req.room;
    await roomMgr.checkAutoFinalize(room);
    const finalized = room.status === 'FINISHED';
    return res.json({
      finalized,
      status: room.status,
      completedCount: room.results.length,
      registeredCount: room.registeredPlayers.length,
      leaderboard: finalized ? roomMgr.sortLeaderboard(room.results) : []
    });
  } catch (err) {
    console.error('Leaderboard error:', err);
    return res.status(500).json({ error: 'Không thể tải bảng xếp hạng.' });
  }
});

module.exports = router;
