/**
 * Policy Engine cho Hệ thống Soạn Đề Thi Cấp THCS (Lớp 6 – Lớp 9)
 * Mã hóa trực tiếp các quy định hiện hành của Bộ GD&ĐT:
 * - Thông tư 22/2021/TT-BGDĐT (Điều 5, Điều 7): phân loại môn điểm số / nhận xét, thời lượng 45p & 60–90p
 * - Công văn 7991/BGDĐT-GDTrH (17/12/2024): 3 mức Biết 40% - Hiểu 30% - Vận dụng 30%, cấu trúc 4 phần, chấm TF4 phân tầng
 * - Công văn 3175/BGDĐT-GDTrH: Ngữ văn 100% Tự luận, ngữ liệu ngoài SGK
 * - Thông tư 30/2024/TT-BGDĐT: Tuyển sinh lớp 10 (Lớp 9)
 */

const SECONDARY_SUBJECTS = {
  math: {
    id: 'math',
    name: 'Toán học',
    shortName: 'Toán',
    assessmentType: 'score',
    defaultDuration: 90,
    allowedDurations: [45, 60, 90, 120],
    supportsShortAnswer: true,
    usesStemFormulas: true,
    usesDiagrams: true,
    strandsByGrade: {
      6: ['Số tự nhiên & Số nguyên', 'Phân số & Số thập phân', 'Hình học trực quan & Hình học phẳng', 'Thống kê & Xác suất'],
      7: ['Số hữu tỉ & Số thực', 'Biểu thức đại số & Đa thức một biến', 'Hình học phẳng (Tam giác bằng nhau)', 'Thống kê & Xác suất'],
      8: ['Đa thức & Hằng đẳng thức', 'Phân thức đại số & Phương trình bậc nhất', 'Hàm số bậc nhất & Định lí Thalès / Tam giác đồng dạng', 'Hình khối & Xác suất'],
      9: ['Hệ phương trình & Bất phương trình bậc nhất', 'Căn bậc hai, Căn bậc ba & Phương trình bậc hai (Viète)', 'Hệ thức lượng & Đường tròn', 'Hình trụ, Nón, Cầu & Thống kê–Xác suất']
    }
  },
  natural_science: {
    id: 'natural_science',
    name: 'Khoa học tự nhiên (Lí – Hóa – Sinh)',
    shortName: 'KHTN',
    assessmentType: 'score',
    defaultDuration: 60,
    allowedDurations: [45, 60, 90],
    supportsShortAnswer: true,
    usesStemFormulas: true,
    usesDiagrams: true,
    integratedBranches: [
      { id: 'physics', label: 'Vật lí', ratio: 0.35 },
      { id: 'chemistry', label: 'Hóa học', ratio: 0.35 },
      { id: 'biology', label: 'Sinh học', ratio: 0.3 }
    ],
    strandsByGrade: {
      6: ['Đo lường & Các thể của chất', 'Lực & Năng lượng', 'Tế bào & Đa dạng thế giới sống', 'Trái Đất & Bầu trời'],
      7: ['Nguyên tử, Nguyên tố & Liên kết hóa học', 'Tốc độ, Âm thanh, Ánh sáng & Từ trường', 'Trao đổi chất, Cảm ứng & Sinh trưởng ở sinh vật'],
      8: ['Phản ứng hóa học, Mol, Acid – Base – Oxide – Muối', 'Khối lượng riêng, Áp suất, Nhiệt & Dòng điện', 'Sinh học cơ thể người & Hệ sinh thái'],
      9: ['Năng lượng cơ học, Quang học (Thấu kính), Điện từ học', 'Kim loại, Phi kim, Hydrocarbon, Ethylic alcohol, Acetic acid, Polymer', 'Di truyền học Mendel, DNA/RNA & Tiến hóa']
    }
  },
  literature: {
    id: 'literature',
    name: 'Ngữ văn',
    shortName: 'Ngữ văn',
    assessmentType: 'score',
    defaultDuration: 90,
    allowedDurations: [60, 90, 120],
    supportsShortAnswer: false,
    usesStemFormulas: false,
    usesDiagrams: false,
    essayOnlyCv3175: true,
    strandsByGrade: {
      6: ['Đọc hiểu văn bản ngoài SGK (Truyện/Thơ/Kí)', 'Thực hành Tiếng Việt', 'Viết bài văn tự sự / miêu tả / thuyết minh'],
      7: ['Đọc hiểu văn bản ngoài SGK (Truyện/Thơ 4-5 chữ/Nghị luận)', 'Thực hành Tiếng Việt', 'Viết bài văn biểu cảm / nghị luận'],
      8: ['Đọc hiểu văn bản ngoài SGK (Truyện lịch sử/Hài kịch/Thơ Đường luật)', 'Thực hành Tiếng Việt', 'Viết bài văn nghị luận xã hội / phân tích tác phẩm'],
      9: ['Đọc hiểu văn bản ngoài SGK (Truyện truyền kì/Thơ song thất lục bát/Nghị luận)', 'Thực hành Tiếng Việt', 'Viết đoạn/bài văn NLXH & NLVH']
    }
  },
  english: {
    id: 'english',
    name: 'Tiếng Anh',
    shortName: 'Tiếng Anh',
    assessmentType: 'score',
    defaultDuration: 60,
    allowedDurations: [45, 60, 90],
    supportsShortAnswer: true,
    usesStemFormulas: false,
    usesDiagrams: false,
    strandsByGrade: {
      6: ['Phonetics & Vocabulary (My New School / Friends / Festivals)', 'Grammar (Present Simple, Continuous, Modal verbs)', 'Reading Comprehension', 'Sentence Transformation & Writing'],
      7: ['Phonetics & Vocabulary (Hobbies / Health / Community / Traffic)', 'Grammar (Past Simple, Comparisons, Passive intro)', 'Reading Comprehension', 'Writing'],
      8: ['Phonetics & Vocabulary (Leisure / Life in the Countryside / Teenagers / Environment)', 'Grammar (Complex sentences, Past Continuous, Reported Speech intro)', 'Reading Comprehension', 'Writing'],
      9: ['Phonetics & Vocabulary (Local Community / City Life / Healthy Living / Natural Wonders)', 'Grammar (Conditionals, Relative Clauses, Reported Speech, Wish)', 'Reading Comprehension', 'Sentence Rewriting & Paragraph Writing']
    }
  },
  history_geo: {
    id: 'history_geo',
    name: 'Lịch sử và Địa lí',
    shortName: 'LS & ĐL',
    assessmentType: 'score',
    defaultDuration: 60,
    allowedDurations: [45, 60, 90],
    supportsShortAnswer: true,
    usesStemFormulas: false,
    usesDiagrams: true,
    integratedBranches: [
      { id: 'history', label: 'Lịch sử', ratio: 0.5 },
      { id: 'geography', label: 'Địa lí', ratio: 0.5 }
    ],
    strandsByGrade: {
      6: ['Lịch sử xã hội nguyên thủy & cổ đại', 'Bản đồ, Trái Đất, Khí hậu & Thủy quyển'],
      7: ['Lịch sử phong kiến phương Tây, phương Đông & Việt Nam (thế kỉ X–XVI)', 'Thiên nhiên & Dân cư các châu lục (Âu, Á, Phi, Mĩ, Đại Dương)'],
      8: ['Lịch sử cận đại thế giới & Việt Nam (thế kỉ XVI–đầu XX)', 'Địa lí tự nhiên Việt Nam (Vị trí, Địa hình, Khí hậu, Biển đảo)'],
      9: ['Lịch sử thế giới & Việt Nam từ 1918 đến nay', 'Địa lí dân cư, kinh tế & 7 vùng kinh tế Việt Nam']
    }
  },
  informatics: {
    id: 'informatics',
    name: 'Tin học',
    shortName: 'Tin học',
    assessmentType: 'score',
    defaultDuration: 45,
    allowedDurations: [45, 60],
    supportsShortAnswer: true,
    usesStemFormulas: true,
    usesDiagrams: false,
    strandsByGrade: {
      6: ['Thông tin & Dữ liệu', 'Mạng máy tính & Internet', 'Soạn thảo văn bản & Sơ đồ tư duy', 'Thuật toán sơ cấp'],
      7: ['Thiết bị vào–ra & Hệ điều hành', 'Mạng xã hội & Văn hóa số', 'Bảng tính điện tử (Excel/Calc)', 'Thuật toán tìm kiếm & sắp xếp'],
      8: ['Lịch sử máy tính & Đạo đức số', 'Xử lí dữ liệu bảng tính nâng cao', 'Lập trình trực quan (Scratch/Python cơ bản)'],
      9: ['Thế giới kĩ thuật số & Pháp lí công nghệ', 'Phần mềm mô phỏng & Bảng tính giải bài toán', 'Lập trình cấu trúc & Hướng nghiệp Tin học']
    }
  },
  technology: {
    id: 'technology',
    name: 'Công nghệ',
    shortName: 'Công nghệ',
    assessmentType: 'score',
    defaultDuration: 45,
    allowedDurations: [45, 60],
    supportsShortAnswer: false,
    usesStemFormulas: true,
    usesDiagrams: true,
    strandsByGrade: {
      6: ['Nhà ở & Bảo quản chế biến thực phẩm', 'Trang phục & Thời trang', 'Đồ dùng điện trong gia đình'],
      7: ['Trồng trọt & Lâm nghiệp', 'Chăn nuôi & Thủy sản'],
      8: ['Vẽ kĩ thuật & Cơ khí', 'Kĩ thuật điện & An toàn điện', 'Thiết kế kĩ thuật'],
      9: ['Định hướng nghề nghiệp', 'Lắp đặt mạng điện trong nhà / Trải nghiệm nghề nghiệp']
    }
  },
  civic_ed: {
    id: 'civic_ed',
    name: 'Giáo dục công dân',
    shortName: 'GDCD',
    assessmentType: 'score',
    defaultDuration: 45,
    allowedDurations: [45, 60],
    supportsShortAnswer: false,
    usesStemFormulas: false,
    usesDiagrams: false,
    strandsByGrade: {
      6: ['Tự hào truyền thống gia đình, yêu thương con người', 'Siêng năng, tôn trọng sự thật, tự lập', 'Quyền cơ bản của trẻ em & Công dân nước CHXHCN Việt Nam'],
      7: ['Tự hào quê hương, quan tâm cảm thông', 'Giữ chữ tín, quản lí tiền, phòng chống bạo lực học đường', 'Phòng chống tệ nạn xã hội'],
      8: ['Tự hào dân tộc, tôn trọng đa dạng văn hóa', 'Lao động cần cù, bảo vệ môi trường, lập kế hoạch chi tiêu', 'Phòng chống bạo lực gia đình & Quyền nghĩa vụ lao động'],
      9: ['Sống có lí tưởng, khoan dung, tích cực hoạt động cộng đồng', 'Khách quan công bằng, quản lí thời gian, thích ứng thay đổi', 'Tiêu dùng thông minh & Quyền tự do kinh doanh, nộp thuế']
    }
  },
  comment_only: {
    id: 'comment_only',
    name: 'Môn đánh giá bằng nhận xét (Nghệ thuật / GDTC / GDĐP / HĐTN-HN)',
    shortName: 'Nhận xét (Đ/CĐ)',
    assessmentType: 'comment',
    defaultDuration: 45,
    allowedDurations: [45, 60],
    supportsShortAnswer: false,
    usesStemFormulas: false,
    usesDiagrams: false,
    strandsByGrade: {
      6: ['Nhiệm vụ thực hành / Dự án học tập theo YCCĐ lớp 6', 'Bảng kiểm tiêu chí Đạt / Chưa đạt'],
      7: ['Nhiệm vụ thực hành / Dự án học tập theo YCCĐ lớp 7', 'Bảng kiểm tiêu chí Đạt / Chưa đạt'],
      8: ['Nhiệm vụ thực hành / Dự án học tập theo YCCĐ lớp 8', 'Bảng kiểm tiêu chí Đạt / Chưa đạt'],
      9: ['Nhiệm vụ thực hành / Dự án học tập & Hướng nghiệp lớp 9', 'Bảng kiểm tiêu chí Đạt / Chưa đạt']
    }
  }
};

const EXAM_TERMS = {
  gk1: { code: 'gk1', label: 'KIỂM TRA GIỮA HỌC KÌ I' },
  ck1: { code: 'ck1', label: 'KIỂM TRA CUỐI HỌC KÌ I' },
  gk2: { code: 'gk2', label: 'KIỂM TRA GIỮA HỌC KÌ II' },
  ck2: { code: 'ck2', label: 'KIỂM TRA CUỐI HỌC KÌ II' },
  grade10_prep: { code: 'grade10_prep', label: 'ĐỀ THI THỬ TUYỂN SINH VÀO LỚP 10 THPT' }
};

/**
 * Cách tính điểm phân tầng câu Trắc nghiệm Đúng–Sai (4 ý) theo Công văn 7991/BGDĐT-GDTrH
 * 1 ý đúng: 0,1đ | 2 ý đúng: 0,25đ | 3 ý đúng: 0,5đ | 4 ý đúng: 1,0đ (không trừ điểm ý sai)
 */
const TF4_TIERED_SCORES = {
  0: 0,
  1: 0.1,
  2: 0.25,
  3: 0.5,
  4: 1.0
};

function calculateTf4Score(correctStatementCount, maxPoint = 1.0) {
  const n = Math.max(0, Math.min(4, Math.floor(Number(correctStatementCount) || 0)));
  const ratio = TF4_TIERED_SCORES[n] ?? 0;
  return Math.round(ratio * maxPoint * 100) / 100;
}

/**
 * Làm tròn điểm trung bình / điểm bài kiểm tra theo Thông tư 22/2021 (1 chữ số thập phân)
 */
function roundScoreTT22(rawScore) {
  const n = Number(rawScore);
  if (!Number.isFinite(n)) return 0;
  return Math.round(Math.max(0, Math.min(10, n)) * 10) / 10;
}

function getSubjectPolicy(subjectId) {
  return SECONDARY_SUBJECTS[subjectId] || SECONDARY_SUBJECTS.math;
}

function resolveExamPolicy({ subject = 'math', grade = 9, term = 'ck1', examMode = 'periodic_7991', durationMinutes } = {}) {
  const subj = getSubjectPolicy(subject);
  const safeGrade = Math.min(9, Math.max(6, Math.floor(Number(grade) || 9)));
  const safeTerm = EXAM_TERMS[term] ? term : 'ck1';

  let resolvedMode = examMode;
  if (subj.assessmentType === 'comment') {
    resolvedMode = 'rubric_comment';
  } else if (safeTerm === 'grade10_prep' && safeGrade === 9) {
    resolvedMode = 'grade10_prep';
  } else if (!['periodic_7991', 'grade10_prep', 'rubric_comment'].includes(resolvedMode)) {
    resolvedMode = 'periodic_7991';
  }

  let safeDuration = Number(durationMinutes) || subj.defaultDuration;
  if (resolvedMode === 'grade10_prep' && safeDuration < 60) {
    safeDuration = subj.id === 'english' ? 60 : 120;
  }
  if (!subj.allowedDurations.includes(safeDuration)) {
    safeDuration = subj.defaultDuration;
  }

  const strands = subj.strandsByGrade[safeGrade] || subj.strandsByGrade[9];

  // Cơ cấu điểm theo Công văn 7991 / CV 3175 / TT 22
  let blueprint;
  if (resolvedMode === 'rubric_comment') {
    blueprint = {
      totalPoints: 0,
      assessmentScale: 'Đạt / Chưa đạt (Thông tư 22/2021)',
      cognitiveRatios: { know: 40, understand: 30, apply: 30 },
      parts: [
        { key: 'rubric_tasks', label: 'Nhiệm vụ thực hành / Đánh giá theo tiêu chí', count: 3, pointsEach: 0, totalPoints: 0 }
      ]
    };
  } else if (subj.essayOnlyCv3175) {
    blueprint = {
      totalPoints: 10,
      assessmentScale: 'Thang điểm 10 (Công văn 3175/BGDĐT-GDTrH)',
      cognitiveRatios: { know: 40, understand: 30, apply: 30 },
      parts: [
        { key: 'reading', label: 'PHẦN I. ĐỌC HIỂU (Ngữ liệu ngoài SGK)', count: 4, pointsEach: 1.0, totalPoints: 4.0 },
        { key: 'writing', label: 'PHẦN II. VIẾT', count: 2, pointsEach: 3.0, totalPoints: 6.0 }
      ]
    };
  } else if (resolvedMode === 'grade10_prep' && subj.id === 'math') {
    blueprint = {
      totalPoints: 10,
      assessmentScale: 'Thang điểm 10 (Thông tư 30/2024/TT-BGDĐT — Tuyển sinh lớp 10)',
      cognitiveRatios: { know: 30, understand: 40, apply: 30 },
      parts: [
        { key: 'essay', label: 'PHẦN TỰ LUẬN TỔNG HỢP (5 Bài toán lớn)', count: 5, pointsEach: 2.0, totalPoints: 10.0 }
      ]
    };
  } else if (subj.supportsShortAnswer) {
    // Chuẩn 4 phần Công văn 7991: MCQ 3.0 + TF4 2.0 + Short 2.0 + Essay 3.0 = 10.0đ
    blueprint = {
      totalPoints: 10,
      assessmentScale: 'Thang điểm 10 (Công văn 7991/BGDĐT-GDTrH)',
      cognitiveRatios: { know: 40, understand: 30, apply: 30 },
      parts: [
        { key: 'mcq4', label: 'PHẦN I. Trắc nghiệm nhiều phương án lựa chọn', count: 12, pointsEach: 0.25, totalPoints: 3.0 },
        { key: 'tf4', label: 'PHẦN II. Trắc nghiệm Đúng – Sai (mỗi câu 4 ý a, b, c, d)', count: 2, pointsEach: 1.0, totalPoints: 2.0 },
        { key: 'short_answer', label: 'PHẦN III. Trắc nghiệm trả lời ngắn', count: 4, pointsEach: 0.5, totalPoints: 2.0 },
        { key: 'essay', label: 'PHẦN IV. Tự luận', count: 3, pointsEach: 1.0, totalPoints: 3.0 }
      ]
    };
  } else {
    // Môn không dùng trả lời ngắn -> chuyển 2.0đ sang Phần II (TF4 = 4.0đ) theo hướng dẫn CV 7991
    blueprint = {
      totalPoints: 10,
      assessmentScale: 'Thang điểm 10 (Công văn 7991/BGDĐT-GDTrH)',
      cognitiveRatios: { know: 40, understand: 30, apply: 30 },
      parts: [
        { key: 'mcq4', label: 'PHẦN I. Trắc nghiệm nhiều phương án lựa chọn', count: 12, pointsEach: 0.25, totalPoints: 3.0 },
        { key: 'tf4', label: 'PHẦN II. Trắc nghiệm Đúng – Sai (mỗi câu 4 ý a, b, c, d)', count: 4, pointsEach: 1.0, totalPoints: 4.0 },
        { key: 'essay', label: 'PHẦN III. Tự luận', count: 3, pointsEach: 1.0, totalPoints: 3.0 }
      ]
    };
  }

  return {
    subject: subj.id,
    subjectName: subj.name,
    shortName: subj.shortName,
    assessmentType: subj.assessmentType,
    grade: safeGrade,
    term: safeTerm,
    termLabel: EXAM_TERMS[safeTerm].label,
    examMode: resolvedMode,
    durationMinutes: safeDuration,
    usesStemFormulas: subj.usesStemFormulas,
    usesDiagrams: subj.usesDiagrams,
    essayOnlyCv3175: Boolean(subj.essayOnlyCv3175),
    integratedBranches: subj.integratedBranches || null,
    strands,
    blueprint,
    regulations: [
      'Thông tư 22/2021/TT-BGDĐT',
      resolvedMode === 'grade10_prep'
        ? 'Thông tư 30/2024/TT-BGDĐT'
        : subj.essayOnlyCv3175
          ? 'Công văn 3175/BGDĐT-GDTrH'
          : 'Công văn 7991/BGDĐT-GDTrH (17/12/2024)'
    ]
  };
}

function listSecondaryMetadata() {
  return {
    grades: [6, 7, 8, 9],
    terms: Object.values(EXAM_TERMS),
    subjects: Object.values(SECONDARY_SUBJECTS).map((s) => ({
      id: s.id,
      name: s.name,
      shortName: s.shortName,
      assessmentType: s.assessmentType,
      defaultDuration: s.defaultDuration,
      allowedDurations: s.allowedDurations,
      usesStemFormulas: s.usesStemFormulas,
      usesDiagrams: s.usesDiagrams,
      integratedBranches: s.integratedBranches || null
    })),
    tf4TieredScores: TF4_TIERED_SCORES
  };
}

module.exports = {
  SECONDARY_SUBJECTS,
  EXAM_TERMS,
  TF4_TIERED_SCORES,
  calculateTf4Score,
  roundScoreTT22,
  getSubjectPolicy,
  resolveExamPolicy,
  listSecondaryMetadata
};
