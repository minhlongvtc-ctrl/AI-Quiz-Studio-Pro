const env = require('../config/env');

function buildTimeline(questions) {
  let cursor = 0;
  const slots = questions.map((q, qIdx) => {
    const answerDurationSec = Number(q.timeLimitSec) || env.DEFAULT_ANSWER_DURATION_SEC;
    const revealDurationSec = Number(q.revealDurationSec) || env.DEFAULT_REVEAL_DURATION_SEC;
    const answerStartSec = cursor;
    const answerEndSec = answerStartSec + answerDurationSec;
    const revealEndSec = answerEndSec + revealDurationSec;
    cursor = revealEndSec;
    return {
      qIdx,
      questionId: q.questionId || String(q.id),
      answerStartSec,
      answerEndSec,
      revealEndSec,
      answerDurationSec,
      revealDurationSec
    };
  });
  return {
    slots,
    totalDurationSec: cursor
  };
}

function getClockForTimeline(status, startedAt, prepareDurationSec, timeline, now = Date.now()) {
  const prepSec = prepareDurationSec ?? env.PREPARE_DURATION_SEC;
  const { slots, totalDurationSec } = timeline;
  const totalQuestions = slots.length;

  if (status === 'WAITING' || !startedAt) {
    return {
      phase: 'WAITING',
      questionIndex: -1,
      questionId: null,
      phaseRemainingSec: 0,
      elapsedSec: 0,
      prepareDurationSec: prepSec,
      currentAnswerDurationSec: slots[0]?.answerDurationSec || env.DEFAULT_ANSWER_DURATION_SEC,
      currentRevealDurationSec: slots[0]?.revealDurationSec || env.DEFAULT_REVEAL_DURATION_SEC,
      totalQuestions,
      totalDurationSec
    };
  }

  if (status === 'FINISHED') {
    const last = slots[slots.length - 1];
    return {
      phase: 'ENDED',
      questionIndex: Math.max(0, totalQuestions - 1),
      questionId: last?.questionId || null,
      phaseRemainingSec: 0,
      elapsedSec: totalDurationSec,
      prepareDurationSec: prepSec,
      currentAnswerDurationSec: last?.answerDurationSec || env.DEFAULT_ANSWER_DURATION_SEC,
      currentRevealDurationSec: last?.revealDurationSec || env.DEFAULT_REVEAL_DURATION_SEC,
      totalQuestions,
      totalDurationSec
    };
  }

  if (now < startedAt) {
    const remPrep = (startedAt - now) / 1000;
    return {
      phase: 'PREPARE',
      questionIndex: -1,
      questionId: null,
      phaseRemainingSec: Number(remPrep.toFixed(1)),
      elapsedSec: (now - startedAt) / 1000,
      prepareDurationSec: prepSec,
      currentAnswerDurationSec: slots[0]?.answerDurationSec || env.DEFAULT_ANSWER_DURATION_SEC,
      currentRevealDurationSec: slots[0]?.revealDurationSec || env.DEFAULT_REVEAL_DURATION_SEC,
      totalQuestions,
      totalDurationSec
    };
  }

  const elapsedSec = Math.max(0, (now - startedAt) / 1000);
  if (elapsedSec >= totalDurationSec) {
    const last = slots[slots.length - 1];
    return {
      phase: 'ENDED',
      questionIndex: Math.max(0, totalQuestions - 1),
      questionId: last?.questionId || null,
      phaseRemainingSec: 0,
      elapsedSec,
      prepareDurationSec: prepSec,
      currentAnswerDurationSec: last?.answerDurationSec || env.DEFAULT_ANSWER_DURATION_SEC,
      currentRevealDurationSec: last?.revealDurationSec || env.DEFAULT_REVEAL_DURATION_SEC,
      totalQuestions,
      totalDurationSec
    };
  }

  for (const slot of slots) {
    if (elapsedSec < slot.answerEndSec) {
      return {
        phase: 'ANSWER',
        questionIndex: slot.qIdx,
        questionId: slot.questionId,
        phaseRemainingSec: Number((slot.answerEndSec - elapsedSec).toFixed(1)),
        elapsedSec,
        prepareDurationSec: prepSec,
        currentAnswerDurationSec: slot.answerDurationSec,
        currentRevealDurationSec: slot.revealDurationSec,
        totalQuestions,
        totalDurationSec
      };
    }
    if (elapsedSec < slot.revealEndSec) {
      return {
        phase: 'REVEAL',
        questionIndex: slot.qIdx,
        questionId: slot.questionId,
        phaseRemainingSec: Number((slot.revealEndSec - elapsedSec).toFixed(1)),
        elapsedSec,
        prepareDurationSec: prepSec,
        currentAnswerDurationSec: slot.answerDurationSec,
        currentRevealDurationSec: slot.revealDurationSec,
        totalQuestions,
        totalDurationSec
      };
    }
  }

  return {
    phase: 'ENDED',
    questionIndex: Math.max(0, totalQuestions - 1),
    questionId: slots[slots.length - 1]?.questionId || null,
    phaseRemainingSec: 0,
    elapsedSec,
    prepareDurationSec: prepSec,
    currentAnswerDurationSec: env.DEFAULT_ANSWER_DURATION_SEC,
    currentRevealDurationSec: env.DEFAULT_REVEAL_DURATION_SEC,
    totalQuestions,
    totalDurationSec
  };
}

function getQuizClock(room, now = Date.now()) {
  return getClockForTimeline(
    room.status,
    room.startedAt,
    room.prepareDurationSec,
    room.timeline,
    now
  );
}

function getStudentClock(room, studentTimeline, now = Date.now()) {
  return getClockForTimeline(
    room.status,
    room.startedAt,
    room.prepareDurationSec,
    studentTimeline,
    now
  );
}

function isStudentQuestionRevealable(room, studentTimeline, questionId, now = Date.now()) {
  if (room.status === 'FINISHED') return true;
  if (room.status !== 'LIVE' || !room.startedAt) return false;
  const slot = studentTimeline.slots.find((s) => s.questionId === questionId);
  if (!slot) return false;
  const revealAtMs = room.startedAt + slot.answerEndSec * 1000;
  return now + 250 >= revealAtMs;
}

function getMaxRevealedSlotIndex(room, clock) {
  if (room.status === 'FINISHED' || clock.phase === 'ENDED') {
    return room.questions.length - 1;
  }
  if (clock.phase === 'REVEAL') return clock.questionIndex;
  if (clock.phase === 'ANSWER') return clock.questionIndex - 1;
  return -1;
}

function computeStudentTotals(room, state, studentTimeline, maxSlotIdx) {
  if (!state) {
    return { score: 0, correctCount: 0, answeredCount: 0, totalTime: 0 };
  }
  if (state.finalRecord && maxSlotIdx >= studentTimeline.slots.length - 1 && state.answersById.size === 0) {
    return {
      score: state.finalRecord.score,
      correctCount: state.finalRecord.correctCount,
      answeredCount: state.finalRecord.totalQuestions,
      totalTime: state.finalRecord.totalTime
    };
  }
  if (maxSlotIdx < 0) {
    return { score: 0, correctCount: 0, answeredCount: 0, totalTime: 0 };
  }

  const limit = Math.min(maxSlotIdx, studentTimeline.slots.length - 1);
  let score = 0;
  let correctCount = 0;
  let answeredCount = 0;
  let totalTime = 0;

  for (let i = 0; i <= limit; i += 1) {
    const slot = studentTimeline.slots[i];
    const ans = state.answersById.get(slot.questionId);
    if (ans) {
      score += ans.earned;
      if (ans.isRight) correctCount += 1;
      answeredCount += 1;
      totalTime += ans.spent;
    } else {
      totalTime += slot.answerDurationSec;
    }
  }

  return {
    score,
    correctCount,
    answeredCount,
    totalTime: Number(totalTime.toFixed(2))
  };
}

module.exports = {
  buildTimeline,
  getClockForTimeline,
  getQuizClock,
  getStudentClock,
  isStudentQuestionRevealable,
  getMaxRevealedSlotIndex,
  computeStudentTotals
};
