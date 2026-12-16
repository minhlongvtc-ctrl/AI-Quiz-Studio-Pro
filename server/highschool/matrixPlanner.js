/**
 * Deterministic Matrix & Specification Planner cho Cấp THPT (Lớp 10–12)
 * Hỗ trợ cả Kiểm tra định kì (CV 7991) & Thi thử Tốt nghiệp THPT (QĐ 764).
 */

function distributeAcrossTopics(totalCount, topicCount) {
  const out = new Array(topicCount).fill(0);
  if (totalCount <= 0 || topicCount <= 0) return out;
  const base = Math.floor(totalCount / topicCount);
  let rem = totalCount % topicCount;
  for (let i = 0; i < topicCount; i++) {
    out[i] = base + (rem > 0 ? 1 : 0);
    if (rem > 0) rem -= 1;
  }
  return out;
}

/**
 * Ma trận & Bản đặc tả chuẩn Toán 12 Cuối học kì I (41 tiết — 22 câu = 34 đơn vị đánh giá = 10,0 điểm)
 * Chuẩn CTGDPT 2018 – Định dạng Đề thi Tốt nghiệp THPT từ năm 2025 (theo TieuChuanDeThiTHPT.md)
 */
function buildMath12Ck1MatrixAndSpec(policy) {
  const parts = policy.blueprint.parts || [];
  const rows = [
    {
      order: 1,
      chapter: 'Ứng dụng đạo hàm để khảo sát và vẽ đồ thị hàm số (23 tiết)',
      topic: 'Tính đơn điệu, cực trị của hàm số (6 tiết)',
      countsByPart: { mcq4: 1, tf4: 2, short_answer: 0 },
      questionRefs: { mcq4_know: '1 (TD)', tf4_know: '13ab (TD)' },
      levelCounts: { know: 3, understand: 0, apply: 0 },
      levelPoints: { know: 0.75, understand: 0, apply: 0 },
      totalPoints: 0.75,
      percent: 7.5,
      chapterTotalPercent: 30
    },
    {
      order: 2,
      chapter: 'Ứng dụng đạo hàm để khảo sát và vẽ đồ thị hàm số (23 tiết)',
      topic: 'Giá trị lớn nhất, giá trị nhỏ nhất của hàm số (3 tiết)',
      countsByPart: { mcq4: 1, tf4: 1, short_answer: 0 },
      questionRefs: { mcq4_know: '2 (TD)', tf4_understand: '13c (TD)' },
      levelCounts: { know: 1, understand: 1, apply: 0 },
      levelPoints: { know: 0.25, understand: 0.25, apply: 0 },
      totalPoints: 0.5,
      percent: 5
    },
    {
      order: 3,
      chapter: 'Ứng dụng đạo hàm để khảo sát và vẽ đồ thị hàm số (23 tiết)',
      topic: 'Đường tiệm cận của đồ thị hàm số (4 tiết)',
      countsByPart: { mcq4: 1, tf4: 1, short_answer: 0 },
      questionRefs: { mcq4_know: '3 (TD)', tf4_apply: '13d (GQ)' },
      levelCounts: { know: 1, understand: 0, apply: 1 },
      levelPoints: { know: 0.25, understand: 0, apply: 0.25 },
      totalPoints: 0.5,
      percent: 5
    },
    {
      order: 4,
      chapter: 'Ứng dụng đạo hàm để khảo sát và vẽ đồ thị hàm số (23 tiết)',
      topic: 'Khảo sát và vẽ đồ thị của hàm số (5 tiết)',
      countsByPart: { mcq4: 1, tf4: 0, short_answer: 1 },
      questionRefs: { mcq4_understand: '4 (TD)', sa_apply: '19 (GQ)' },
      levelCounts: { know: 0, understand: 1, apply: 1 },
      levelPoints: { know: 0, understand: 0.25, apply: 0.5 },
      totalPoints: 0.75,
      percent: 7.5
    },
    {
      order: 5,
      chapter: 'Ứng dụng đạo hàm để khảo sát và vẽ đồ thị hàm số (23 tiết)',
      topic: 'Ứng dụng đạo hàm giải quyết vấn đề thực tiễn (4 tiết)',
      countsByPart: { mcq4: 0, tf4: 0, short_answer: 1 },
      questionRefs: { sa_apply: '20 (MH)' },
      levelCounts: { know: 0, understand: 0, apply: 1 },
      levelPoints: { know: 0, understand: 0, apply: 0.5 },
      totalPoints: 0.5,
      percent: 5
    },
    {
      order: 6,
      chapter: 'Vectơ và hệ trục toạ độ trong không gian (14 tiết)',
      topic: 'Vectơ trong không gian (6 tiết)',
      countsByPart: { mcq4: 3, tf4: 0, short_answer: 1 },
      questionRefs: { mcq4_know: '5, 6 (TD)', mcq4_understand: '7 (TD)', sa_apply: '21 (GQ)' },
      levelCounts: { know: 2, understand: 1, apply: 1 },
      levelPoints: { know: 0.5, understand: 0.25, apply: 0.5 },
      totalPoints: 1.25,
      percent: 12.5,
      chapterTotalPercent: 50
    },
    {
      order: 7,
      chapter: 'Vectơ và hệ trục toạ độ trong không gian (14 tiết)',
      topic: 'Hệ trục toạ độ trong không gian (4 tiết)',
      countsByPart: { mcq4: 2, tf4: 4, short_answer: 0 },
      questionRefs: { mcq4_know: '8 (TD)', mcq4_understand: '9 (TD)', tf4_know: '14ab (TD)', tf4_understand: '14cd (TD)' },
      levelCounts: { know: 3, understand: 3, apply: 0 },
      levelPoints: { know: 0.75, understand: 0.75, apply: 0 },
      totalPoints: 1.5,
      percent: 15
    },
    {
      order: 8,
      chapter: 'Vectơ và hệ trục toạ độ trong không gian (14 tiết)',
      topic: 'Biểu thức toạ độ của các phép toán vectơ (4 tiết)',
      countsByPart: { mcq4: 1, tf4: 4, short_answer: 2 },
      questionRefs: { mcq4_know: '10 (TD)', tf4_know: '15ab (TD)', tf4_understand: '15c (GQ)', tf4_apply: '15d (GQ)', sa_understand: '17 (GQ)', sa_apply: '22 (MH)' },
      levelCounts: { know: 2, understand: 3, apply: 2 },
      levelPoints: { know: 0.5, understand: 0.75, apply: 1.0 },
      totalPoints: 2.25,
      percent: 22.5
    },
    {
      order: 9,
      chapter: 'Các số đặc trưng đo mức độ phân tán của mẫu số liệu ghép nhóm (4 tiết)',
      topic: 'Khoảng biến thiên và khoảng tứ phân vị (2 tiết)',
      countsByPart: { mcq4: 1, tf4: 2, short_answer: 0 },
      questionRefs: { mcq4_know: '11 (TD)', tf4_know: '16ab (TD)' },
      levelCounts: { know: 3, understand: 0, apply: 0 },
      levelPoints: { know: 0.75, understand: 0, apply: 0 },
      totalPoints: 0.75,
      percent: 7.5,
      chapterTotalPercent: 20
    },
    {
      order: 10,
      chapter: 'Các số đặc trưng đo mức độ phân tán của mẫu số liệu ghép nhóm (4 tiết)',
      topic: 'Phương sai và độ lệch chuẩn (2 tiết)',
      countsByPart: { mcq4: 1, tf4: 2, short_answer: 1 },
      questionRefs: { mcq4_know: '12 (TD)', tf4_understand: '16cd (GQ)', sa_understand: '18 (GQ)' },
      levelCounts: { know: 1, understand: 3, apply: 0 },
      levelPoints: { know: 0.25, understand: 1.0, apply: 0 },
      totalPoints: 1.25,
      percent: 12.5
    }
  ];

  const specRows = [
    {
      order: 1,
      chapter: 'Ứng dụng đạo hàm để khảo sát và vẽ đồ thị hàm số (23 tiết)',
      topic: '1.1. Tính đơn điệu, cực trị của hàm số (6 tiết)',
      requirements: {
        know: 'Nhận biết tính đồng biến, nghịch biến của hàm số qua dấu đạo hàm cấp một, bảng biến thiên hoặc đồ thị; nhận biết điểm cực trị, giá trị cực trị.',
        understand: '—',
        apply: '—'
      },
      allocationNote: 'TNKQ (Biết): Câu 1 (TD) • Đúng–Sai (Biết): Câu 13a, 13b (TD)'
    },
    {
      order: 2,
      chapter: 'Ứng dụng đạo hàm để khảo sát và vẽ đồ thị hàm số (23 tiết)',
      topic: '1.2. Giá trị lớn nhất, giá trị nhỏ nhất của hàm số (3 tiết)',
      requirements: {
        know: 'Nhận biết giá trị lớn nhất, giá trị nhỏ nhất của hàm số trên tập xác định cho trước.',
        understand: 'Xác định GTLN, GTNN của hàm số bằng đạo hàm trong trường hợp đơn giản.',
        apply: '—'
      },
      allocationNote: 'TNKQ (Biết): Câu 2 (TD) • Đúng–Sai (Hiểu): Câu 13c (TD)'
    },
    {
      order: 3,
      chapter: 'Ứng dụng đạo hàm để khảo sát và vẽ đồ thị hàm số (23 tiết)',
      topic: '1.3. Đường tiệm cận của đồ thị hàm số (4 tiết)',
      requirements: {
        know: 'Nhận biết hình ảnh hình học của đường tiệm cận ngang, tiệm cận đứng, tiệm cận xiên.',
        understand: '—',
        apply: 'Vận dụng kiến thức về đường tiệm cận giải quyết bài toán hình học tọa độ liên quan.'
      },
      allocationNote: 'TNKQ (Biết): Câu 3 (TD) • Đúng–Sai (VD): Câu 13d (GQ)'
    },
    {
      order: 4,
      chapter: 'Ứng dụng đạo hàm để khảo sát và vẽ đồ thị hàm số (23 tiết)',
      topic: '1.4. Khảo sát và vẽ đồ thị của hàm số (5 tiết)',
      requirements: {
        know: '—',
        understand: 'Khảo sát, nhận diện đồ thị và tính đối xứng của hàm bậc ba, phân thức bậc nhất/bậc nhất, bậc hai/bậc nhất.',
        apply: 'Khai thác đồ thị/tính chất để tìm tham số, đếm nghiệm, tính toán đại số.'
      },
      allocationNote: 'TNKQ (Hiểu): Câu 4 (TD) • Trả lời ngắn (VD): Câu 19 (GQ)'
    },
    {
      order: 5,
      chapter: 'Ứng dụng đạo hàm để khảo sát và vẽ đồ thị hàm số (23 tiết)',
      topic: '1.5. Ứng dụng đạo hàm giải quyết vấn đề thực tiễn (4 tiết)',
      requirements: {
        know: '—',
        understand: '—',
        apply: 'Vận dụng đạo hàm và khảo sát hàm số giải bài toán tối ưu hóa thực tế, tốc độ tức thời.'
      },
      allocationNote: 'Trả lời ngắn (VD): Câu 20 (MH)'
    },
    {
      order: 6,
      chapter: 'Vectơ và hệ trục toạ độ trong không gian (14 tiết)',
      topic: '2.1. Vectơ trong không gian (6 tiết)',
      requirements: {
        know: 'Nhận biết hai vectơ cùng phương, cùng hướng/ngược hướng, bằng nhau và phép toán vectơ trong không gian.',
        understand: 'Tính tích vô hướng, góc giữa hai vectơ, phân tích vectơ.',
        apply: 'Giải bài toán hình học không gian bằng phương pháp vectơ (không dùng tọa độ).'
      },
      allocationNote: 'TNKQ (Biết): Câu 5, 6 (TD) • TNKQ (Hiểu): Câu 7 (TD) • Trả lời ngắn (VD): Câu 21 (GQ)'
    },
    {
      order: 7,
      chapter: 'Vectơ và hệ trục toạ độ trong không gian (14 tiết)',
      topic: '2.2. Hệ trục toạ độ trong không gian (4 tiết)',
      requirements: {
        know: 'Nhận biết tọa độ điểm, tọa độ vectơ đối với hệ trục Oxyz.',
        understand: 'Xác định tọa độ điểm đặc biệt (hình chiếu, đối xứng, đỉnh hình hộp/hình bình hành).',
        apply: '—'
      },
      allocationNote: 'TNKQ (Biết): Câu 8 (TD) • TNKQ (Hiểu): Câu 9 (TD) • Đúng–Sai (Biết): Câu 14a, 14b (TD) • Đúng–Sai (Hiểu): Câu 14c, 14d (TD)'
    },
    {
      order: 8,
      chapter: 'Vectơ và hệ trục toạ độ trong không gian (14 tiết)',
      topic: '2.3. Biểu thức toạ độ của các phép toán vectơ (4 tiết)',
      requirements: {
        know: 'Nhận biết và thực hiện biểu thức tọa độ các phép toán vectơ.',
        understand: 'Tính độ dài vectơ, góc, xét vuông góc/thẳng hàng.',
        apply: 'Vận dụng biểu thức tọa độ vectơ giải bài toán mô hình hóa thực tiễn trong Oxyz.'
      },
      allocationNote: 'TNKQ (Biết): Câu 10 (TD) • Đúng–Sai: Câu 15ab (Biết-TD), 15c (Hiểu-GQ), 15d (VD-GQ) • Trả lời ngắn: Câu 17 (Hiểu-GQ), Câu 22 (VD-MH)'
    },
    {
      order: 9,
      chapter: 'Các số đặc trưng đo mức độ phân tán của mẫu số liệu ghép nhóm (4 tiết)',
      topic: '3.1. Khoảng biến thiên và khoảng tứ phân vị (2 tiết)',
      requirements: {
        know: 'Tính khoảng biến thiên R và khoảng tứ phân vị Δ_Q của mẫu số liệu ghép nhóm.',
        understand: 'Hiểu ý nghĩa, vai trò đo mức độ phân tán.',
        apply: '—'
      },
      allocationNote: 'TNKQ (Biết): Câu 11 (TD) • Đúng–Sai (Biết): Câu 16a, 16b (TD)'
    },
    {
      order: 10,
      chapter: 'Các số đặc trưng đo mức độ phân tán của mẫu số liệu ghép nhóm (4 tiết)',
      topic: '3.2. Phương sai và độ lệch chuẩn (2 tiết)',
      requirements: {
        know: 'Tính phương sai s² và độ lệch chuẩn s của mẫu số liệu ghép nhóm.',
        understand: 'So sánh độ phân tán và áp dụng vào bài toán thực tế.',
        apply: '—'
      },
      allocationNote: 'TNKQ (Biết): Câu 12 (TD) • Đúng–Sai (Hiểu): Câu 16c, 16d (GQ) • Trả lời ngắn (Hiểu): Câu 18 (GQ)'
    }
  ];

  return {
    matrix: {
      title: `1. MA TRẬN ĐỀ ${policy.termLabel} — MÔN ${policy.subjectName.toUpperCase()} LỚP ${policy.grade}`,
      regulations: policy.regulations,
      assessmentScale: policy.blueprint.assessmentScale,
      cognitiveRatios: { know: 40, understand: 35, apply: 25 },
      cognitiveUnitTotals: { know: 16, understand: 12, apply: 6, total: 34 },
      competencyLegend: 'Mã năng lực: TD = Tư duy và lập luận toán học; GQ = Giải quyết vấn đề toán học; MH = Mô hình hóa toán học. Thang điểm Đúng–Sai: đúng 1 ý = 0,1đ; 2 ý = 0,25đ; 3 ý = 0,5đ; 4 ý = 1,0đ.',
      isMath12Standard2025: true,
      orientationLabel: policy.orientationLabel || '',
      parts: parts.map((p) => ({
        key: p.key,
        label: p.label,
        count: p.count,
        pointsEach: p.pointsEach,
        totalPoints: p.totalPoints
      })),
      rows,
      totalPoints: 10
    },
    specification: {
      title: `2. BẢN ĐẶC TẢ ĐỀ ${policy.termLabel} — MÔN ${policy.subjectName.toUpperCase()} LỚP ${policy.grade}`,
      regulations: policy.regulations,
      competencyLegend: 'Mã năng lực: TD (Tư duy & lập luận), GQ (Giải quyết vấn đề), MH (Mô hình hóa). Tổng: 22 câu hỏi lớn = 34 đơn vị đánh giá = 10,0 điểm (Biết 40% – Hiểu 35% – Vận dụng 25%).',
      rows: specRows
    }
  };
}

function buildHighSchoolMatrixAndSpec(policy) {
  if (policy?.subject === 'math' && policy?.grade === 12 && policy?.term === 'ck1') {
    return buildMath12Ck1MatrixAndSpec(policy);
  }
  const strands = policy.strands || ['Chủ đề trọng tâm THPT'];
  const parts = policy.blueprint.parts || [];
  const rows = [];
  const specRows = [];

  const partDistributions = {};
  for (const part of parts) {
    partDistributions[part.key] = distributeAcrossTopics(part.count, strands.length);
  }

  let runningPts = 0;
  strands.forEach((topic, idx) => {
    const countsByPart = {};
    let topicPoints = 0;

    for (const part of parts) {
      const c = partDistributions[part.key][idx] || 0;
      countsByPart[part.key] = c;
      topicPoints += c * (part.pointsEach || 0);
    }

    // Khớp chính xác tổng 10.00 ở dòng cuối nếu có sai số làm tròn (VD: Ngữ văn 3 câu = 10đ)
    if (idx === strands.length - 1 && policy.blueprint.totalPoints > 0) {
      topicPoints = Math.max(0, Math.round((policy.blueprint.totalPoints - runningPts) * 100) / 100);
    } else {
      topicPoints = Math.round(topicPoints * 100) / 100;
      runningPts = Math.round((runningPts + topicPoints) * 100) / 100;
    }

    const knowPts = Math.round(topicPoints * 0.4 * 100) / 100;
    const understandPts = Math.round(topicPoints * 0.3 * 100) / 100;
    const applyPts = Math.max(0, Math.round((topicPoints - knowPts - understandPts) * 100) / 100);

    rows.push({
      order: idx + 1,
      topic,
      countsByPart,
      levelPoints: {
        know: knowPts,
        understand: understandPts,
        apply: applyPts
      },
      totalPoints: topicPoints,
      percent: policy.blueprint.totalPoints > 0
        ? Math.round((topicPoints / policy.blueprint.totalPoints) * 100)
        : 0
    });

    specRows.push({
      order: idx + 1,
      topic,
      requirements: {
        know: `Nhận biết chính xác khái niệm, định lí, công thức và dữ kiện thuộc chuyên đề "${topic}".`,
        understand: `Phân tích, suy luận, biến đổi biểu thức hoặc giải thích bản chất vấn đề thuộc "${topic}".`,
        apply: `Vận dụng tổng hợp kiến thức "${topic}" để giải quyết bài toán liên môn hoặc tình huống thực tiễn.`
      },
      countsByPart
    });
  });

  const totalPoints = Math.round(rows.reduce((acc, r) => acc + r.totalPoints, 0) * 100) / 100;

  return {
    matrix: {
      title: `MA TRẬN ĐỀ ${policy.termLabel} — MÔN ${policy.subjectName.toUpperCase()} LỚP ${policy.grade}`,
      regulations: policy.regulations,
      assessmentScale: policy.blueprint.assessmentScale,
      cognitiveRatios: policy.blueprint.cognitiveRatios,
      orientationLabel: policy.orientationLabel || '',
      parts: parts.map((p) => ({
        key: p.key,
        label: p.label,
        count: p.count,
        pointsEach: p.pointsEach,
        totalPoints: p.totalPoints
      })),
      rows,
      totalPoints
    },
    specification: {
      title: `BẢN ĐẶC TẢ ĐỀ ${policy.termLabel} — MÔN ${policy.subjectName.toUpperCase()} LỚP ${policy.grade}`,
      regulations: policy.regulations,
      rows: specRows
    }
  };
}

module.exports = {
  buildHighSchoolMatrixAndSpec
};
