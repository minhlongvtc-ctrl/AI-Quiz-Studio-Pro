const { query, queryAll } = require('../db/database');
const { normalizeQuestionOptions } = require('./antiCheatShuffle');
const {
  persistPrimaryVisualToMedia,
  persistDiagramSpecToMedia,
  persistTableToMedia
} = require('./quizMediaPersister');

function normalizeRoomThemeValue(theme) {
  return theme === 'cute-alism' || theme === 'cute' ? 'cute-alism' : 'default';
}

function normalizeGoalTypeValue(goalType) {
  return ['icebreaker', 'minigame', 'assessment', 'custom_prompt'].includes(goalType)
    ? goalType
    : 'assessment';
}

function rowHasAnyMedia(qRow) {
  if (qRow?.question_image && String(qRow.question_image).trim()) return true;
  try {
    const opts = JSON.parse(qRow?.options_json || '[]');
    return Array.isArray(opts) && opts.some((o) => o && typeof o === 'object' && String(o.image || '').trim());
  } catch {
    return false;
  }
}

/**
 * Tự động chuẩn hóa metadata (room_theme='cute' -> 'cute-alism', goal_type='imported' -> 'assessment')
 * và khôi phục (backfill) ảnh câu hỏi / ảnh đáp án cho các bộ đề đã chuyển đổi từ Studio Tiểu học / THCS / THPT trước đây.
 */
async function backfillQuizMediaIfNeeded(quizRow, qRows) {
  if (!quizRow || !Array.isArray(qRows)) return false;
  let mutated = false;

  const fixedTheme = normalizeRoomThemeValue(quizRow.room_theme);
  const fixedGoal = normalizeGoalTypeValue(quizRow.goal_type);
  if (quizRow.room_theme !== fixedTheme || quizRow.goal_type !== fixedGoal) {
    quizRow.room_theme = fixedTheme;
    quizRow.goal_type = fixedGoal;
    await query('UPDATE quiz_sets SET room_theme = $1, goal_type = $2 WHERE id = $3', [
      fixedTheme,
      fixedGoal,
      quizRow.id
    ]);
    mutated = true;
  }

  if (qRows.length === 0 || qRows.some(rowHasAnyMedia)) {
    return mutated;
  }

  const desc = String(quizRow.description || '');
  const title = String(quizRow.title || '');

  // 1. Khôi phục từ Primary Exam Studio
  const primaryMatch = desc.match(/^Chuyển đổi từ Primary Exam Studio \(([\s\S]+)\)$/);
  if (primaryMatch) {
    try {
      const sourceTitle = primaryMatch[1].trim();
      const examNumMatch = title.match(/Đề số\s*(\d+)/i);
      const targetExamNum = examNumMatch ? Number(examNumMatch[1]) : 1;

      const sets = await queryAll(
        'SELECT * FROM primary_exam_sets WHERE user_id = $1 ORDER BY updated_at DESC LIMIT 30',
        [quizRow.user_id]
      );
      const matchedSet =
        sets.find((s) => String(s.title || '').trim() === sourceTitle) || sets[0] || null;
      if (matchedSet) {
        const exams = JSON.parse(matchedSet.exams_json || '[]');
        const targetExam =
          exams.find((e) => Number(e?.examNumber) === targetExamNum) ||
          exams[Math.max(0, targetExamNum - 1)] ||
          exams[0];
        const mcqs =
          matchedSet.subject === 'vietnamese'
            ? targetExam?.sections?.[0]?.mcqs || []
            : targetExam?.sections?.[0]?.items || [];

        const limit = Math.min(qRows.length, mcqs.length);
        for (let idx = 0; idx < limit; idx += 1) {
          const srcQ = mcqs[idx];
          const qRow = qRows[idx];
          if (!srcQ || !qRow) continue;

          const qImg = srcQ.visual
            ? await persistPrimaryVisualToMedia(quizRow.user_id, srcQ.visual, { targetWidth: 440 })
            : '';

          const existingOpts = normalizeQuestionOptions(
            JSON.parse(qRow.options_json || '[]'),
            qRow.correct_index,
            qRow.id
          );
          const srcOpts = Array.isArray(srcQ.options) ? srcQ.options : [];
          const srcOptVisuals = Array.isArray(srcQ.optionVisuals) ? srcQ.optionVisuals : [];

          let optImgChanged = false;
          for (let oi = 0; oi < existingOpts.length; oi += 1) {
            const rawVis =
              (srcOpts[oi] && typeof srcOpts[oi] === 'object' ? srcOpts[oi].visual : null) ||
              srcOptVisuals[oi] ||
              null;
            if (rawVis && !existingOpts[oi].image) {
              const oImg = await persistPrimaryVisualToMedia(quizRow.user_id, rawVis, {
                targetWidth: 180
              });
              if (oImg) {
                existingOpts[oi].image = oImg;
                optImgChanged = true;
              }
            }
          }

          if (qImg || optImgChanged) {
            qRow.question_image = qImg || qRow.question_image || '';
            qRow.options_json = JSON.stringify(existingOpts);
            await query(
              'UPDATE questions SET question_image = $1, options_json = $2 WHERE id = $3',
              [qRow.question_image, qRow.options_json, qRow.id]
            );
            mutated = true;
          }
        }
      }
    } catch (err) {
      console.warn('[quizMediaBackfill] Primary backfill warning:', err?.message || err);
    }
    return mutated;
  }

  // 2. Khôi phục từ Secondary / HighSchool Exam Studio
  const isSecondary = desc.startsWith('Chuyển đổi từ Đề THCS');
  const isHighSchool = desc.startsWith('Chuyển đổi từ Đề THPT');
  if (isSecondary || isHighSchool) {
    try {
      const tableName = isSecondary ? 'secondary_exam_sets' : 'highschool_exam_sets';
      const baseTitle = title.split(' — Mã đề ')[0].trim();
      const codeMatch = title.match(/Mã đề\s+([^\s(]+)/i);
      const targetCode = codeMatch ? String(codeMatch[1]).trim() : '';

      const sets = await queryAll(
        `SELECT * FROM ${tableName} WHERE user_id = $1 ORDER BY updated_at DESC LIMIT 30`,
        [quizRow.user_id]
      );
      const matchedSet =
        sets.find((s) => String(s.title || '').trim() === baseTitle) || sets[0] || null;
      if (matchedSet) {
        const exams = JSON.parse(matchedSet.exams_json || '[]');
        const targetExam =
          (targetCode &&
            exams.find((e, idx) => String(e?.examCode || 101 + idx) === targetCode)) ||
          exams[0];
        const mcqs = targetExam?.mcq4 || [];
        const limit = Math.min(qRows.length, mcqs.length);

        for (let idx = 0; idx < limit; idx += 1) {
          const srcQ = mcqs[idx];
          const qRow = qRows[idx];
          if (!srcQ || !qRow) continue;

          const diagSpec = srcQ.diagramSpec || srcQ.diagram || null;
          let qImg = diagSpec ? await persistDiagramSpecToMedia(quizRow.user_id, diagSpec) : '';
          if (!qImg && srcQ.table) {
            qImg = await persistTableToMedia(quizRow.user_id, srcQ.table);
          }

          let nextText = String(qRow.question_text || '');
          const afterVis = String(srcQ.stemAfterVisual || '').trim();
          if (afterVis && !nextText.includes(afterVis)) {
            nextText = [nextText.trim(), afterVis].filter(Boolean).join('\n');
          }

          if (qImg || nextText !== qRow.question_text) {
            qRow.question_image = qImg || qRow.question_image || '';
            qRow.question_text = nextText;
            await query(
              'UPDATE questions SET question_image = $1, question_text = $2 WHERE id = $3',
              [qRow.question_image, qRow.question_text, qRow.id]
            );
            mutated = true;
          }
        }
      }
    } catch (err) {
      console.warn('[quizMediaBackfill] Secondary/HighSchool backfill warning:', err?.message || err);
    }
  }

  return mutated;
}

module.exports = {
  normalizeRoomThemeValue,
  normalizeGoalTypeValue,
  backfillQuizMediaIfNeeded
};
