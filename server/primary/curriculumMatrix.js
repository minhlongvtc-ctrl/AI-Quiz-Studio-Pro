/**
 * Single Source of Truth — Hồ sơ Chương trình Tiểu học (Lớp 1–5 × 4 kỳ thi)
 * Tuân thủ CTGDPT 2018 & Thông tư 27/2020/TT-BGDĐT
 */

const TERM_LABELS = {
  gk1: 'KIỂM TRA ĐỊNH KÌ GIỮA HỌC KÌ I',
  ck1: 'KIỂM TRA ĐỊNH KÌ CUỐI HỌC KÌ I',
  gk2: 'KIỂM TRA ĐỊNH KÌ GIỮA HỌC KÌ II',
  ck2: 'KIỂM TRA ĐỊNH KÌ CUỐI HỌC KÌ II'
};

const TERM_SHORT = {
  gk1: 'Giữa HK I',
  ck1: 'Cuối HK I',
  gk2: 'Giữa HK II',
  ck2: 'Cuối HK II'
};

const MATH_PROFILES = {
  1: {
    grade: 1,
    durationMinutes: 40,
    paperConfig: { lineStyle: 'oly_4', targetPages: 2, includeMatrix: true },
    scoringRules: { mcqPoints: 3.0, mcqCount: 6, essayPoints: 7.0, total: 10.0 },
    cognitiveTargets: { m1: 4.5, m2: 3.5, m3: 2.0 },
    terms: {
      gk1: { scopeMax: 10, topics: ['count_items', 'compare_10', 'shapes_2d', 'spatial', 'add_sub_10', 'number_strip_10'] },
      ck1: { scopeMax: 10, topics: ['count_items', 'compare_10', 'sort_10', 'add_sub_10', 'shape_pattern', 'shapes_2d', 'cubes_3d', 'spatial', 'word_1step_10', 'number_bond', 'fact_family', 'picture_eq'] },
      gk2: { scopeMax: 20, topics: ['add_sub_20', 'compare_20', 'sort_20', 'shapes_2d', 'cubes_3d', 'word_1step_20', 'missing_op', 'picture_eq'] },
      ck2: { scopeMax: 100, topics: ['add_sub_100_nocarry', 'compare_100', 'sort_100', 'measure_cm', 'clock_hour', 'shapes_2d', 'word_1step_100', 'picture_eq'] }
    }
  },
  2: {
    grade: 2,
    durationMinutes: 40,
    paperConfig: { lineStyle: 'ruled', targetPages: 2, includeMatrix: true },
    scoringRules: { mcqPoints: 3.0, mcqCount: 6, essayPoints: 7.0, total: 10.0 },
    cognitiveTargets: { m1: 4.5, m2: 3.5, m3: 2.0 },
    terms: {
      gk1: { scopeMax: 100, topics: ['add_sub_100_carry', 'vertical_calc_100', 'compare_100', 'units_cm_dm_kg_l', 'more_less_word', 'polyline'] },
      ck1: { scopeMax: 100, topics: ['add_sub_100_carry', 'vertical_calc_100', 'clock_15m', 'units_cm_dm_kg_l', 'more_less_word', 'polyline', 'pictogram', 'solids_cyl_sphere'] },
      gk2: { scopeMax: 1000, topics: ['mul_div_2_5', 'vertical_calc_100', 'clock_15m', 'units_m_km', 'mul_div_word', 'polyline', 'pictogram'] },
      ck2: { scopeMax: 1000, topics: ['numbers_1000', 'vertical_calc_1000', 'mul_div_2_5', 'clock_15m', 'units_m_km', 'more_less_word', 'polyline', 'pictogram'] }
    }
  },
  3: {
    grade: 3,
    durationMinutes: 40,
    paperConfig: { lineStyle: 'ruled', targetPages: 2, includeMatrix: true },
    scoringRules: { mcqPoints: 3.0, mcqCount: 6, essayPoints: 7.0, total: 10.0 },
    cognitiveTargets: { m1: 4.0, m2: 4.0, m3: 2.0 },
    terms: {
      gk1: { scopeMax: 1000, topics: ['mul_div_table_9', 'vertical_calc_3d', 'expr_brackets', 'units_mm_g_ml', 'word_2step_fold', 'right_angle'] },
      ck1: { scopeMax: 1000, topics: ['mul_div_table_9', 'div_remainder', 'vertical_calc_3d', 'expr_brackets', 'clock_exact', 'word_2step_fold', 'perimeter_sq_rect', 'circle_radius'] },
      gk2: { scopeMax: 10000, topics: ['numbers_10000', 'roman_numerals', 'vertical_calc_4d', 'expr_brackets', 'word_2step_unitary', 'perimeter_sq_rect'] },
      ck2: { scopeMax: 100000, topics: ['numbers_100000', 'roman_numerals', 'vertical_calc_5d', 'expr_brackets', 'word_2step_unitary', 'area_perimeter_sq_rect', 'clock_exact'] }
    }
  },
  4: {
    grade: 4,
    durationMinutes: 40,
    paperConfig: { lineStyle: 'ruled', targetPages: 2, includeMatrix: true },
    scoringRules: { mcqPoints: 3.5, mcqCount: 7, essayPoints: 6.5, total: 10.0 },
    cognitiveTargets: { m1: 4.0, m2: 4.0, m3: 2.0 },
    terms: {
      gk1: { scopeMax: 1000000, topics: ['millions', 'vertical_calc_multi', 'units_yen_ta_tan_sec', 'angles_types', 'sum_diff_word', 'average_word'] },
      ck1: { scopeMax: 1000000, topics: ['millions', 'vertical_calc_multi', 'convenient_calc', 'units_area_m2_dm2', 'parallel_perp', 'sum_diff_word', 'bar_chart'] },
      gk2: { scopeMax: 1000000, topics: ['fractions_basic', 'fraction_ops', 'convenient_calc', 'units_area_m2_dm2', 'parallelogram_rhombus', 'fraction_of_num_word', 'bar_chart'] },
      ck2: { scopeMax: 1000000, topics: ['fractions_full', 'fraction_ops', 'convenient_calc', 'units_area_m2_dm2', 'sum_diff_word', 'fraction_of_num_word', 'bar_chart', 'composite_area'] }
    }
  },
  5: {
    grade: 5,
    durationMinutes: 40,
    paperConfig: { lineStyle: 'ruled', targetPages: 2, includeMatrix: true },
    scoringRules: { mcqPoints: 4.0, mcqCount: 8, essayPoints: 6.0, total: 10.0 },
    cognitiveTargets: { m1: 4.0, m2: 4.0, m3: 2.0 },
    terms: {
      gk1: { scopeMax: 10000, topics: ['decimals_basic', 'decimal_ops', 'units_ha_km2', 'sum_ratio_word', 'diff_ratio_word', 'triangle_area'] },
      ck1: { scopeMax: 10000, topics: ['decimals_full', 'decimal_ops', 'percent_basic', 'convenient_decimal', 'units_ha_km2', 'percent_word', 'triangle_trapezoid_area'] },
      gk2: { scopeMax: 10000, topics: ['percent_full', 'circle_area_circ', 'box_cube_volume', 'units_volume_m3_dm3', 'pie_chart', 'percent_word'] },
      ck2: { scopeMax: 10000, topics: ['decimal_ops', 'time_ops', 'percent_full', 'motion_uniform', 'box_cube_volume', 'triangle_trapezoid_circle', 'pie_chart', 'units_volume_m3_dm3'] }
    }
  }
};

const VIETNAMESE_PROFILES = {
  1: {
    grade: 1,
    durationMinutes: 50,
    paperConfig: { lineStyle: 'oly_4', targetPages: 2, includeMatrix: true },
    scoring: {
      readAloud: 7,
      readComprehension: 3,
      readingTotal: 10,
      writingMain: 7,
      writingExercise: 3,
      writingTotal: 10
    },
    scoringRules: {
      readingAloud: 7.0,
      readingComp: 3.0,
      writingDictation: 7.0,
      writingExercises: 3.0,
      mcqOptionCount: 3,
      hasDictationSlip: false,
      hasCopyWriting: true,
      hasEssay: false
    },
    readingWpm: '25–35 tiếng/phút',
    passageWords: { min: 28, max: 48 },
    readingAloudSpec: { mode: 'grade1_phonics', rhymesCount: 8, wordsCount: 4, passageWords: '25-35 tiếng', speed: '25–35 tiếng/phút' },
    promptHint: 'Tiếng Việt Lớp 1 (TT27): Đoạn đọc hiểu 3-4 câu ngắn (30-45 tiếng), 3 câu trắc nghiệm 3 đáp án A/B/C (0,5+0,5+1đ) + Câu 4 mở 1đ (2 dòng ô ly). Nhìn-viết 2 câu ngắn (14-18 tiếng, 5 dòng ô ly). Bài tập: c/k-g/gh-ng/ngh (1đ), chọn vần trong ngoặc 6 từ (1,5đ), nối 2 cặp câu (0,5đ). Kèm Phiếu đọc GV (8 vần, 4 từ, 1 đoạn 30 tiếng).'
  },
  2: {
    grade: 2,
    durationMinutes: 60,
    paperConfig: { lineStyle: 'oly_4', targetPages: 3, includeMatrix: true },
    scoring: {
      readAloud: 4,
      readComprehension: 6,
      readingTotal: 10,
      dictation: 4,
      composition: 6,
      writingTotal: 10
    },
    scoringRules: {
      readingAloud: 4.0,
      readingComp: 6.0,
      writingDictation: 4.0,
      writingExercises: 0,
      writingEssay: 6.0,
      mcqOptionCount: 4,
      hasDictationSlip: true,
      hasCopyWriting: false,
      hasEssay: true,
      essayMode: 'paragraph'
    },
    readingWpm: '40–60 tiếng/phút',
    passageWords: { min: 110, max: 170 },
    readingAloudSpec: { mode: 'grade2_5_passage', passageWords: '50-60 tiếng', speed: '40–60 tiếng/phút' },
    promptHint: 'Tiếng Việt Lớp 2 (TT27): Văn bản đọc hiểu 120-165 tiếng; 4 câu trắc nghiệm 4 đáp án A/B/C/D (2đ) + 2 câu tự luận & LTVC (từ chỉ sự vật/hoạt động/đặc điểm, câu Ai là gì/làm gì/thế nào, dấu câu) (4đ). Chính tả Nghe-viết 4đ (đoạn 45-55 chữ đưa vào phiếu GV, kèm bảng bài tập l/n hoặc s/x hoặc tr/ch). Viết đoạn văn 4-5 câu (6đ) kèm 3 gợi ý ngắn.'
  },
  3: {
    grade: 3,
    durationMinutes: 65,
    paperConfig: { lineStyle: 'ruled', targetPages: 3, includeMatrix: true },
    scoring: {
      readAloud: 3,
      readComprehension: 7,
      readingTotal: 10,
      dictation: 4,
      composition: 6,
      writingTotal: 10
    },
    scoringRules: {
      readingAloud: 3.0,
      readingComp: 7.0,
      writingDictation: 4.0,
      writingExercises: 0,
      writingEssay: 6.0,
      mcqOptionCount: 4,
      hasDictationSlip: true,
      hasCopyWriting: false,
      hasEssay: true,
      essayMode: 'paragraph'
    },
    readingWpm: '60–70 tiếng/phút',
    passageWords: { min: 170, max: 240 },
    readingAloudSpec: { mode: 'grade2_5_passage', passageWords: '65-75 tiếng', speed: '60–70 tiếng/phút' },
    promptHint: 'Tiếng Việt Lớp 3 (TT27): Văn bản đọc hiểu 180-230 tiếng; 5 câu trắc nghiệm A/B/C/D (3đ) + 3 câu tự luận & LTVC (từ giống/trái nghĩa, biện pháp so sánh, dấu phẩy/hai chấm/ngoặc kép, câu kể/hỏi/cảm/khiến) (4đ). Chính tả Nghe-viết 4đ (đoạn 60-70 chữ đưa vào phiếu GV + bài tập r/d/gi hoặc hỏi/ngã). Viết đoạn văn 7-9 câu (6đ).'
  },
  4: {
    grade: 4,
    durationMinutes: 70,
    paperConfig: { lineStyle: 'ruled', targetPages: 3, includeMatrix: true },
    scoring: {
      readAloud: 3,
      readComprehension: 7,
      readingTotal: 10,
      essay: 10,
      writingTotal: 10
    },
    scoringRules: {
      readingAloud: 3.0,
      readingComp: 7.0,
      writingDictation: 0,
      writingExercises: 0,
      writingEssay: 10.0,
      mcqOptionCount: 4,
      hasDictationSlip: false,
      hasCopyWriting: false,
      hasEssay: true,
      essayMode: 'full_essay'
    },
    readingWpm: '80–90 tiếng/phút',
    passageWords: { min: 230, max: 330 },
    readingAloudSpec: { mode: 'grade2_5_passage', passageWords: '80-90 tiếng', speed: '80–90 tiếng/phút' },
    promptHint: 'Tiếng Việt Lớp 4 (TT27): Văn bản đọc hiểu 240-320 tiếng; 5 câu trắc nghiệm A/B/C/D (3đ) + 3-4 câu tự luận & LTVC trích từ bài đọc (Danh từ/Động từ/Tính từ, Chủ ngữ-Vị ngữ-Trạng ngữ, biện pháp nhân hóa, câu hỏi Mức 3 liên hệ) (4đ). Phần Viết: 100% Viết bài văn hoàn chỉnh 10đ (kể chuyện / tả cây cối / tả con vật / nêu ý kiến) kèm 3 gợi ý bố cục và Rubric chấm 4 tiêu chí.'
  },
  5: {
    grade: 5,
    durationMinutes: 75,
    paperConfig: { lineStyle: 'ruled', targetPages: 4, includeMatrix: true },
    scoring: {
      readAloud: 3,
      readComprehension: 7,
      readingTotal: 10,
      essay: 10,
      writingTotal: 10
    },
    scoringRules: {
      readingAloud: 3.0,
      readingComp: 7.0,
      writingDictation: 0,
      writingExercises: 0,
      writingEssay: 10.0,
      mcqOptionCount: 4,
      hasDictationSlip: false,
      hasCopyWriting: false,
      hasEssay: true,
      essayMode: 'full_essay'
    },
    readingWpm: '90–100 tiếng/phút',
    passageWords: { min: 280, max: 380 },
    readingAloudSpec: { mode: 'grade2_5_passage', passageWords: '95-110 tiếng', speed: '90–100 tiếng/phút' },
    promptHint: 'Tiếng Việt Lớp 5 (TT27): Văn bản đọc hiểu 280-360 tiếng; 5 câu trắc nghiệm A/B/C/D (3đ) + 4 câu tự luận & LTVC trích từ bài đọc (Từ đồng nghĩa/đa nghĩa, Đại từ/Kết từ, Điệp từ/điệp ngữ, Câu ghép & liên kết câu, câu hỏi Mức 3 bày tỏ quan điểm) (4đ). Phần Viết: 100% Viết bài văn hoàn chỉnh 10đ (tả phong cảnh / tả người / kể chuyện sáng tạo / thể hiện cảm xúc) kèm Rubric chấm 4 tiêu chí.'
  }
};

function getCurriculumProfile(subject, grade, term = 'ck1') {
  const g = Math.min(5, Math.max(1, Number(grade) || 1));
  const t = TERM_LABELS[term] ? term : 'ck1';

  if (subject === 'vietnamese') {
    const base = VIETNAMESE_PROFILES[g];
    const lineStyle = g === 1 ? 'oly_4' : g === 2 && (t === 'gk1' || t === 'ck1') ? 'oly_4' : 'ruled';
    const sc = base.scoring;
    return {
      ...base,
      subject: 'vietnamese',
      term: t,
      termLabel: TERM_LABELS[t],
      termShort: TERM_SHORT[t],
      scoring: { ...sc },
      readingCompPoints: sc.readComprehension,
      readingLoudPoints: sc.readAloud,
      readingWpm: base.readingWpm || base.readingAloudSpec?.speed || '60 tiếng/phút',
      scoreFormula: `Đọc (${sc.readComprehension}đ hiểu + ${sc.readAloud}đ đọc thành tiếng = ${sc.readingTotal}đ) • Viết (${sc.writingTotal}đ)`,
      paperConfig: { ...base.paperConfig, lineStyle }
    };
  }

  const base = MATH_PROFILES[g];
  const termSpec = base.terms[t] || base.terms.ck1;
  return {
    ...base,
    subject: 'math',
    term: t,
    termLabel: TERM_LABELS[t],
    termShort: TERM_SHORT[t],
    scopeMax: termSpec.scopeMax,
    allowedTopics: termSpec.topics
  };
}

module.exports = {
  TERM_LABELS,
  TERM_SHORT,
  MATH_PROFILES,
  VIETNAMESE_PROFILES,
  getCurriculumProfile
};
