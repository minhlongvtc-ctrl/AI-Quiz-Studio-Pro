/**
 * Policy Engine cho Hệ thống Soạn Đề Thi AI Cấp THPT (Lớp 10 – Lớp 12)
 * Tuân thủ:
 * - CTGDPT 2018 (đủ 11 môn tính điểm + nhóm môn nhận xét Đạt/Chưa đạt)
 * - Thông tư 22/2021/TT-BGDĐT (Điều 5, Điều 7)
 * - Công văn 7991/BGDĐT-GDTrH (17/12/2024): kiểm tra định kì 3 mức Biết 40% - Hiểu 30% - Vận dụng 30%
 * - Công văn 3175/BGDĐT-GDTrH: Ngữ văn 100% tự luận, ngữ liệu ngoài SGK
 * - Quyết định 764/QĐ-BGDĐT (08/03/2024): cấu trúc đề thi Tốt nghiệp THPT từ năm 2025
 */

const { TF4_TIERED_SCORES, calculateTf4Score, roundScoreTT22 } = require('../secondary/policyEngine');

const HIGHSCHOOL_SUBJECTS = {
  math: {
    id: 'math',
    name: 'Toán học',
    shortName: 'Toán',
    group: 'mandatory',
    assessmentType: 'score',
    defaultDuration: 90,
    allowedDurations: [45, 60, 90],
    supportsShortAnswer: true,
    usesStemFormulas: true,
    usesDiagrams: true,
    graduation764: {
      durationMinutes: 90,
      parts: [
        { key: 'mcq4', label: 'PHẦN I. Trắc nghiệm nhiều phương án lựa chọn', count: 12, pointsEach: 0.25, totalPoints: 3.0 },
        { key: 'tf4', label: 'PHẦN II. Trắc nghiệm Đúng – Sai (4 ý a, b, c, d)', count: 4, pointsEach: 1.0, totalPoints: 4.0 },
        { key: 'short_answer', label: 'PHẦN III. Trắc nghiệm trả lời ngắn', count: 6, pointsEach: 0.5, totalPoints: 3.0 }
      ]
    },
    strandsByGrade: {
      10: ['Mệnh đề & Tập hợp', 'Bất phương trình & Hệ bất phương trình bậc nhất hai ẩn', 'Hàm số bậc hai & Dấu tam thức bậc hai', 'Hệ thức lượng, Vectơ & Phương pháp tọa độ Oxy', 'Đại số tổ hợp & Xác suất'],
      11: ['Hàm số lượng giác & Phương trình lượng giác', 'Dãy số, Cấp số cộng & Cấp số nhân', 'Giới hạn & Hàm số liên tục', 'Hàm số mũ, Logarit & Đạo hàm', 'Quan hệ song song, vuông góc trong không gian & Xác suất'],
      12: ['Ứng dụng đạo hàm khảo sát & vẽ đồ thị hàm số', 'Nguyên hàm, Tích phân & Ứng dụng', 'Vectơ & Hệ tọa độ trong không gian Oxyz', 'Phương trình mặt phẳng, đường thẳng & mặt cầu', 'Thống kê mẫu số liệu ghép nhóm & Xác suất có điều kiện']
    }
  },
  literature: {
    id: 'literature',
    name: 'Ngữ văn',
    shortName: 'Ngữ văn',
    group: 'mandatory',
    assessmentType: 'score',
    defaultDuration: 90,
    allowedDurations: [60, 90, 120],
    supportsShortAnswer: false,
    usesStemFormulas: false,
    usesDiagrams: false,
    essayOnlyCv3175: true,
    graduation764: {
      durationMinutes: 120,
      parts: [
        { key: 'essay', label: 'PHẦN I. ĐỌC HIỂU (4,0đ — Ngữ liệu ngoài SGK) & PHẦN II. VIẾT (6,0đ)', count: 3, pointsEach: 3.33, totalPoints: 10.0 }
      ]
    },
    strandsByGrade: {
      10: ['Đọc hiểu văn bản ngoài SGK (Thần thoại, Sử thi, Thơ Đường luật, Chèo/Tuồng)', 'Viết văn bản nghị luận xã hội & Phân tích tác phẩm văn học'],
      11: ['Đọc hiểu văn bản ngoài SGK (Truyện thơ Nôm, Kí, Truyện ngắn hiện đại, Bi kịch)', 'Viết bài văn nghị luận về vấn đề xã hội & tác phẩm văn học'],
      12: ['Đọc hiểu văn bản ngoài SGK (Truyện truyền kì, Hài kịch, Thơ hiện đại, Văn bản thông tin/nghị luận)', 'Viết đoạn văn (2,0đ) & Bài văn nghị luận xã hội / nghị luận văn học (4,0đ)']
    }
  },
  english: {
    id: 'english',
    name: 'Tiếng Anh (Ngoại ngữ 1)',
    shortName: 'Tiếng Anh',
    group: 'mandatory',
    assessmentType: 'score',
    defaultDuration: 60,
    allowedDurations: [45, 50, 60, 90],
    supportsShortAnswer: false,
    usesStemFormulas: false,
    usesDiagrams: false,
    graduation764: {
      durationMinutes: 50,
      parts: [
        { key: 'mcq4', label: 'MULTIPLE CHOICE QUESTIONS (40 câu — Chuẩn QĐ 764)', count: 40, pointsEach: 0.25, totalPoints: 10.0 }
      ]
    },
    strandsByGrade: {
      10: ['Cloze Advertisement / Announcement & Grammar', 'Utterance / Paragraph Arrangement', 'Reading Comprehension (Family, Environment, Music, Inventions)', 'Sentence Transformation & Writing'],
      11: ['Cloze & Vocabulary (Generation Gap, Cities of the Future, ASEAN, Global Warming)', 'Arrangement & Functional Reading', 'Reading Comprehension (8–10 questions)', 'Writing'],
      12: ['Announcement / Leaflet Cloze (12 câu)', 'Dialogue & Letter/Paragraph Arrangement (5 câu)', 'Functional Cloze & Reading Comprehension (23 câu — Life Stories, Green Living, AI, Urbanisation)']
    }
  },
  history: {
    id: 'history',
    name: 'Lịch sử',
    shortName: 'Lịch sử',
    group: 'mandatory',
    assessmentType: 'score',
    defaultDuration: 45,
    allowedDurations: [45, 50, 60],
    supportsShortAnswer: false,
    usesStemFormulas: false,
    usesDiagrams: false,
    graduation764: {
      durationMinutes: 50,
      parts: [
        { key: 'mcq4', label: 'PHẦN I. Trắc nghiệm nhiều phương án lựa chọn', count: 24, pointsEach: 0.25, totalPoints: 6.0 },
        { key: 'tf4', label: 'PHẦN II. Trắc nghiệm Đúng – Sai (4 ý a, b, c, d)', count: 4, pointsEach: 1.0, totalPoints: 4.0 }
      ]
    },
    strandsByGrade: {
      10: ['Hiện thực lịch sử & Sử học', 'Các nền văn minh thế giới cổ – trung đại & Các cuộc cách mạng công nghiệp', 'Văn minh Đại Việt & Cộng đồng các dân tộc Việt Nam'],
      11: ['Cách mạng tư sản & Chủ nghĩa tư bản', 'Chủ nghĩa xã hội từ 1917 đến nay & Quá trình giành độc lập ở Đông Nam Á', 'Chiến tranh bảo vệ Tổ quốc & Cải cách trong lịch sử Việt Nam'],
      12: ['Thế giới trong và sau Chiến tranh lạnh · ASEAN', 'Cách mạng tháng Tám 1945 & Các cuộc kháng chiến bảo vệ Tổ quốc (1945–1975)', 'Công cuộc Đổi mới từ 1986, Đối ngoại & Hồ Chí Minh trong lịch sử Việt Nam']
    }
  },
  physics: {
    id: 'physics',
    name: 'Vật lí',
    shortName: 'Vật lí',
    group: 'elective',
    assessmentType: 'score',
    defaultDuration: 45,
    allowedDurations: [45, 50, 60],
    supportsShortAnswer: true,
    usesStemFormulas: true,
    usesDiagrams: true,
    graduation764: {
      durationMinutes: 50,
      parts: [
        { key: 'mcq4', label: 'PHẦN I. Trắc nghiệm nhiều phương án lựa chọn', count: 18, pointsEach: 0.25, totalPoints: 4.5 },
        { key: 'tf4', label: 'PHẦN II. Trắc nghiệm Đúng – Sai (4 ý a, b, c, d)', count: 4, pointsEach: 1.0, totalPoints: 4.0 },
        { key: 'short_answer', label: 'PHẦN III. Trắc nghiệm trả lời ngắn', count: 6, pointsEach: 0.25, totalPoints: 1.5 }
      ]
    },
    strandsByGrade: {
      10: ['Động học & Chuyển động biến đổi đều', 'Động lực học (Các định luật Newton)', 'Năng lượng, Công, Công suất & Động lượng', 'Chuyển động tròn & Biến dạng vật rắn'],
      11: ['Dao động điều hòa & Con lắc', 'Sóng cơ, Giao thoa & Sóng dừng', 'Điện trường & Tụ điện', 'Dòng điện không đổi & Mạch điện'],
      12: ['Vật lí nhiệt (Nội năng, Nhiệt dung riêng, Nhiệt nóng chảy/hóa hơi)', 'Khí lí tưởng (Định luật Boyle, Charles, Phương trình trạng thái)', 'Từ trường, Cảm ứng điện từ & Dòng điện xoay chiều', 'Vật lí hạt nhân & Phóng xạ']
    }
  },
  chemistry: {
    id: 'chemistry',
    name: 'Hóa học',
    shortName: 'Hóa học',
    group: 'elective',
    assessmentType: 'score',
    defaultDuration: 45,
    allowedDurations: [45, 50, 60],
    supportsShortAnswer: true,
    usesStemFormulas: true,
    usesDiagrams: false,
    graduation764: {
      durationMinutes: 50,
      parts: [
        { key: 'mcq4', label: 'PHẦN I. Trắc nghiệm nhiều phương án lựa chọn', count: 18, pointsEach: 0.25, totalPoints: 4.5 },
        { key: 'tf4', label: 'PHẦN II. Trắc nghiệm Đúng – Sai (4 ý a, b, c, d)', count: 4, pointsEach: 1.0, totalPoints: 4.0 },
        { key: 'short_answer', label: 'PHẦN III. Trắc nghiệm trả lời ngắn', count: 6, pointsEach: 0.25, totalPoints: 1.5 }
      ]
    },
    strandsByGrade: {
      10: ['Cấu tạo nguyên tử & Bảng tuần hoàn', 'Liên kết hóa học & Phản ứng oxi hóa – khử', 'Năng lượng hóa học (Enthalpy) & Tốc độ phản ứng', 'Nguyên tố nhóm VIIA (Halogen)'],
      11: ['Cân bằng hóa học, pH & Chuẩn độ acid–base', 'Nitrogen & Sulfur', 'Đại cương Hóa học hữu cơ & Hydrocarbon (Alkane, Alkene, Alkyne, Arene)', 'Dẫn xuất halogen, Alcohol, Phenol, Aldehyde, Ketone & Carboxylic acid'],
      12: ['Ester – Lipid & Carbohydrate', 'Hợp chất chứa Nitrogen (Amine, Amino acid, Peptide, Protein) & Polymer', 'Pin điện, Điện phân & Đại cương Kim loại', 'Nguyên tố nhóm IA, IIA & Sơ lược Kim loại chuyển tiếp dãy thứ nhất / Phức chất']
    }
  },
  biology: {
    id: 'biology',
    name: 'Sinh học',
    shortName: 'Sinh học',
    group: 'elective',
    assessmentType: 'score',
    defaultDuration: 45,
    allowedDurations: [45, 50, 60],
    supportsShortAnswer: true,
    usesStemFormulas: true,
    usesDiagrams: false,
    graduation764: {
      durationMinutes: 50,
      parts: [
        { key: 'mcq4', label: 'PHẦN I. Trắc nghiệm nhiều phương án lựa chọn', count: 18, pointsEach: 0.25, totalPoints: 4.5 },
        { key: 'tf4', label: 'PHẦN II. Trắc nghiệm Đúng – Sai (4 ý a, b, c, d)', count: 4, pointsEach: 1.0, totalPoints: 4.0 },
        { key: 'short_answer', label: 'PHẦN III. Trắc nghiệm trả lời ngắn', count: 6, pointsEach: 0.25, totalPoints: 1.5 }
      ]
    },
    strandsByGrade: {
      10: ['Thành phần hóa học & Cấu trúc tế bào', 'Trao đổi chất, Chuyển hóa năng lượng & Chu kì tế bào', 'Sinh học vi sinh vật & Virus'],
      11: ['Trao đổi chất & Chuyển hóa năng lượng ở thực vật và động vật', 'Cảm ứng, Sinh trưởng, Phát triển & Sinh sản ở sinh vật'],
      12: ['Di truyền phân tử (DNA, RNA, Điều hòa biểu hiện gene, Đột biến)', 'Di truyền nhiễm sắc thể, Quy luật Mendel, Liên kết gene & Di truyền quần thể', 'Bằng chứng & Cơ chế tiến hóa', 'Sinh thái học quần thể, quần xã & Hệ sinh thái']
    }
  },
  geography: {
    id: 'geography',
    name: 'Địa lí',
    shortName: 'Địa lí',
    group: 'elective',
    assessmentType: 'score',
    defaultDuration: 45,
    allowedDurations: [45, 50, 60],
    supportsShortAnswer: true,
    usesStemFormulas: false,
    usesDiagrams: true,
    graduation764: {
      durationMinutes: 50,
      parts: [
        { key: 'mcq4', label: 'PHẦN I. Trắc nghiệm nhiều phương án lựa chọn', count: 18, pointsEach: 0.25, totalPoints: 4.5 },
        { key: 'tf4', label: 'PHẦN II. Trắc nghiệm Đúng – Sai (4 ý a, b, c, d)', count: 4, pointsEach: 1.0, totalPoints: 4.0 },
        { key: 'short_answer', label: 'PHẦN III. Trắc nghiệm trả lời ngắn (Tính toán số liệu Địa lí)', count: 6, pointsEach: 0.25, totalPoints: 1.5 }
      ]
    },
    strandsByGrade: {
      10: ['Bản đồ, Trái Đất, Thạch quyển, Khí quyển, Thủy quyển & Sinh quyển', 'Địa lí dân cư & Nguồn lực phát triển kinh tế', 'Địa lí các ngành Nông nghiệp, Công nghiệp & Dịch vụ'],
      11: ['Một số vấn đề kinh tế – xã hội thế giới (Toàn cầu hóa, Khu vực hóa)', 'Địa lí khu vực & quốc gia (Mĩ Latinh, EU, Đông Nam Á, Hoa Kì, Nga, Nhật Bản, Trung Quốc)'],
      12: ['Địa lí tự nhiên Việt Nam (Vị trí, Thiên nhiên nhiệt đới ẩm gió mùa, Phân hóa đa dạng)', 'Địa lí dân cư & Chuyển dịch cơ cấu kinh tế Việt Nam', 'Địa lí các ngành kinh tế & 7 vùng kinh tế – Biển đảo Việt Nam']
    }
  },
  econ_law: {
    id: 'econ_law',
    name: 'Giáo dục Kinh tế và Pháp luật (GDKT&PL)',
    shortName: 'GDKT&PL',
    group: 'elective',
    assessmentType: 'score',
    defaultDuration: 45,
    allowedDurations: [45, 50, 60],
    supportsShortAnswer: false,
    usesStemFormulas: false,
    usesDiagrams: false,
    graduation764: {
      durationMinutes: 50,
      parts: [
        { key: 'mcq4', label: 'PHẦN I. Trắc nghiệm nhiều phương án lựa chọn', count: 24, pointsEach: 0.25, totalPoints: 6.0 },
        { key: 'tf4', label: 'PHẦN II. Trắc nghiệm Đúng – Sai (4 ý a, b, c, d)', count: 4, pointsEach: 1.0, totalPoints: 4.0 }
      ]
    },
    strandsByGrade: {
      10: ['Nền kinh tế, Thị trường, Ngân sách nhà nước, Thuế & Tín dụng', 'Hệ thống chính trị & Pháp luật nước CHXHCN Việt Nam · Hiến pháp 2013'],
      11: ['Cạnh tranh, Cung – Cầu, Lạm phát, Thất nghiệp & Ý tưởng kinh doanh', 'Quyền bình đẳng của công dân & Quyền tự do cơ bản của công dân'],
      12: ['Tăng trưởng & Phát triển kinh tế, Hội nhập kinh tế quốc tế, Bảo hiểm & An sinh xã hội', 'Quản lí thu chi, Trách nhiệm xã hội của doanh nghiệp', 'Quyền và nghĩa vụ công dân về kinh doanh, nộp thuế, sở hữu tài sản, hôn nhân, học tập & Pháp luật quốc tế']
    }
  },
  informatics: {
    id: 'informatics',
    name: 'Tin học',
    shortName: 'Tin học',
    group: 'elective',
    assessmentType: 'score',
    defaultDuration: 45,
    allowedDurations: [45, 50, 60],
    supportsShortAnswer: false,
    usesStemFormulas: true,
    usesDiagrams: false,
    orientations: [
      { id: 'cs', label: 'Định hướng Khoa học máy tính (CS)' },
      { id: 'ict', label: 'Định hướng Tin học ứng dụng (ICT)' }
    ],
    graduation764: {
      durationMinutes: 50,
      parts: [
        { key: 'mcq4', label: 'PHẦN I. Trắc nghiệm nhiều phương án lựa chọn (24 câu chung)', count: 24, pointsEach: 0.25, totalPoints: 6.0 },
        { key: 'tf4', label: 'PHẦN II. Trắc nghiệm Đúng – Sai (2 câu chung + 2 câu theo định hướng đã chọn)', count: 4, pointsEach: 1.0, totalPoints: 4.0 }
      ]
    },
    strandsByGrade: {
      10: ['Máy tính & Xã hội tri thức, Mạng & Internet', 'Đạo đức, Pháp luật & Văn hóa số', 'Lập trình Python cơ bản & Giải quyết vấn đề'],
      11: ['Hệ điều hành, Phần mềm nguồn mở & Kiến trúc máy tính', 'Cơ sở dữ liệu quan hệ & SQL cơ bản', 'Thuật toán tìm kiếm/sắp xếp (CS) hoặc Thực hành CSDL (ICT)'],
      12: ['Trí tuệ nhân tạo (AI), Mạng máy tính & Giao thức TCP/IP', 'Thiết kế Web (HTML, CSS) & Đạo đức trong không gian mạng', 'Khoa học dữ liệu / Học máy (CS) hoặc Quản trị CSDL & Website (ICT)']
    }
  },
  technology: {
    id: 'technology',
    name: 'Công nghệ',
    shortName: 'Công nghệ',
    group: 'elective',
    assessmentType: 'score',
    defaultDuration: 45,
    allowedDurations: [45, 50, 60],
    supportsShortAnswer: false,
    usesStemFormulas: true,
    usesDiagrams: true,
    orientations: [
      { id: 'industrial', label: 'Công nghệ Công nghiệp' },
      { id: 'agricultural', label: 'Công nghệ Nông nghiệp' }
    ],
    graduation764: {
      durationMinutes: 50,
      parts: [
        { key: 'mcq4', label: 'PHẦN I. Trắc nghiệm nhiều phương án lựa chọn', count: 24, pointsEach: 0.25, totalPoints: 6.0 },
        { key: 'tf4', label: 'PHẦN II. Trắc nghiệm Đúng – Sai (4 ý a, b, c, d)', count: 4, pointsEach: 1.0, totalPoints: 4.0 }
      ]
    },
    strandsByGrade: {
      10: ['Thiết kế kĩ thuật & Vẽ kĩ thuật (Công nghiệp) / Công nghệ trồng trọt (Nông nghiệp)'],
      11: ['Công nghệ cơ khí (Cơ khí chế tạo & Động cơ đốt trong) / Công nghệ chăn nuôi'],
      12: ['Kĩ thuật điện (Mạch điện 3 pha, Hệ thống điện) & Kĩ thuật điện tử / Lâm nghiệp & Thủy sản']
    }
  },
  comment_only: {
    id: 'comment_only',
    name: 'Môn đánh giá bằng nhận xét (GDTC / GDQPAN / Nghệ thuật / HĐTN-HN / GDĐP)',
    shortName: 'Nhận xét (Đ/CĐ)',
    group: 'comment',
    assessmentType: 'comment',
    defaultDuration: 45,
    allowedDurations: [45, 60],
    supportsShortAnswer: false,
    usesStemFormulas: false,
    usesDiagrams: false,
    strandsByGrade: {
      10: ['Nhiệm vụ thực hành / Dự án học tập lớp 10', 'Bảng kiểm tiêu chí Đạt / Chưa đạt'],
      11: ['Nhiệm vụ thực hành / Dự án học tập lớp 11', 'Bảng kiểm tiêu chí Đạt / Chưa đạt'],
      12: ['Nhiệm vụ thực hành / Dự án định hướng nghề nghiệp lớp 12', 'Bảng kiểm tiêu chí Đạt / Chưa đạt']
    }
  }
};

const HIGHSCHOOL_TERMS = {
  gk1: { code: 'gk1', label: 'KIỂM TRA GIỮA HỌC KÌ I' },
  ck1: { code: 'ck1', label: 'KIỂM TRA CUỐI HỌC KÌ I' },
  gk2: { code: 'gk2', label: 'KIỂM TRA GIỮA HỌC KÌ II' },
  ck2: { code: 'ck2', label: 'KIỂM TRA CUỐI HỌC KÌ II' },
  graduation_764: { code: 'graduation_764', label: 'ĐỀ THI THỬ TỐT NGHIỆP THPT (CHUẨN QĐ 764)' }
};

function getHighSchoolSubjectPolicy(subjectId) {
  return HIGHSCHOOL_SUBJECTS[subjectId] || HIGHSCHOOL_SUBJECTS.math;
}

function resolveHighSchoolPolicy({
  subject = 'math',
  grade = 12,
  term = 'ck1',
  examMode = 'periodic_7991',
  orientation = '',
  durationMinutes
} = {}) {
  const subj = getHighSchoolSubjectPolicy(subject);
  const safeGrade = Math.min(12, Math.max(10, Math.floor(Number(grade) || 12)));
  const safeTerm = HIGHSCHOOL_TERMS[term] ? term : 'ck1';

  let resolvedMode = examMode;
  if (subj.assessmentType === 'comment') {
    resolvedMode = 'rubric_comment';
  } else if (safeTerm === 'graduation_764' && subj.graduation764) {
    resolvedMode = 'graduation_764';
  } else if (!['periodic_7991', 'graduation_764', 'rubric_comment'].includes(resolvedMode)) {
    resolvedMode = 'periodic_7991';
  }

  let safeDuration = Number(durationMinutes) || subj.defaultDuration;
  if (resolvedMode === 'graduation_764' && subj.graduation764) {
    safeDuration = subj.graduation764.durationMinutes;
  } else if (!subj.allowedDurations.includes(safeDuration)) {
    safeDuration = subj.defaultDuration;
  }

  const validOrientations = (subj.orientations || []).map((o) => o.id);
  const safeOrientation = validOrientations.includes(orientation)
    ? orientation
    : validOrientations[0] || '';
  const orientationLabel =
    (subj.orientations || []).find((o) => o.id === safeOrientation)?.label || '';

  const strands = subj.strandsByGrade[safeGrade] || subj.strandsByGrade[12];

  let blueprint;
  const isMath12Ck1Standard =
    subj.id === 'math' &&
    safeGrade === 12 &&
    (safeTerm === 'ck1' || resolvedMode === 'graduation_764');

  if (resolvedMode === 'rubric_comment') {
    blueprint = {
      totalPoints: 0,
      assessmentScale: 'Đạt / Chưa đạt (Thông tư 22/2021/TT-BGDĐT)',
      cognitiveRatios: { know: 40, understand: 30, apply: 30 },
      parts: [
        { key: 'rubric_tasks', label: 'Nhiệm vụ thực hành / Dự án đánh giá theo tiêu chí', count: 3, pointsEach: 0, totalPoints: 0 }
      ]
    };
  } else if (isMath12Ck1Standard) {
    blueprint = {
      totalPoints: 10,
      assessmentScale:
        safeTerm === 'ck1'
          ? 'Thang điểm 10 (Chuẩn CTGDPT 2018 – Định dạng TN THPT từ 2025: 22 câu = 34 đơn vị đánh giá)'
          : 'Thang điểm 10 (Quyết định 764/QĐ-BGDĐT — Tốt nghiệp THPT từ 2025)',
      cognitiveRatios: { know: 40, understand: 35, apply: 25 },
      isMath12Standard2025: true,
      parts: subj.graduation764.parts
    };
  } else if (resolvedMode === 'graduation_764' && subj.graduation764) {
    blueprint = {
      totalPoints: 10,
      assessmentScale: 'Thang điểm 10 (Quyết định 764/QĐ-BGDĐT — Tốt nghiệp THPT từ 2025)',
      cognitiveRatios: { know: 40, understand: 30, apply: 30 },
      parts: subj.graduation764.parts
    };
  } else if (subj.essayOnlyCv3175) {
    blueprint = {
      totalPoints: 10,
      assessmentScale: 'Thang điểm 10 (Công văn 3175/BGDĐT-GDTrH)',
      cognitiveRatios: { know: 40, understand: 30, apply: 30 },
      parts: [
        { key: 'essay', label: 'PHẦN I. ĐỌC HIỂU (4,0đ — Ngữ liệu ngoài SGK) & PHẦN II. VIẾT (6,0đ)', count: 3, pointsEach: 3.33, totalPoints: 10.0 }
      ]
    };
  } else if (subj.supportsShortAnswer) {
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
    termLabel: HIGHSCHOOL_TERMS[safeTerm].label,
    examMode: resolvedMode,
    orientation: safeOrientation,
    orientationLabel,
    durationMinutes: safeDuration,
    usesStemFormulas: subj.usesStemFormulas,
    usesDiagrams: subj.usesDiagrams,
    essayOnlyCv3175: Boolean(subj.essayOnlyCv3175),
    strands,
    blueprint,
    regulations: [
      'Thông tư 22/2021/TT-BGDĐT',
      resolvedMode === 'graduation_764'
        ? 'Quyết định 764/QĐ-BGDĐT (TN THPT 2025+)'
        : subj.essayOnlyCv3175
          ? 'Công văn 3175/BGDĐT-GDTrH'
          : 'Công văn 7991/BGDĐT-GDTrH (17/12/2024)'
    ]
  };
}

function listHighSchoolMetadata() {
  return {
    grades: [10, 11, 12],
    terms: Object.values(HIGHSCHOOL_TERMS),
    subjects: Object.values(HIGHSCHOOL_SUBJECTS).map((s) => ({
      id: s.id,
      name: s.name,
      shortName: s.shortName,
      group: s.group,
      assessmentType: s.assessmentType,
      defaultDuration: s.defaultDuration,
      allowedDurations: s.allowedDurations,
      usesStemFormulas: s.usesStemFormulas,
      usesDiagrams: s.usesDiagrams,
      orientations: s.orientations || null,
      supportsGraduation764: Boolean(s.graduation764)
    })),
    tf4TieredScores: TF4_TIERED_SCORES
  };
}

module.exports = {
  HIGHSCHOOL_SUBJECTS,
  HIGHSCHOOL_TERMS,
  TF4_TIERED_SCORES,
  calculateTf4Score,
  roundScoreTT22,
  getHighSchoolSubjectPolicy,
  resolveHighSchoolPolicy,
  listHighSchoolMetadata
};
