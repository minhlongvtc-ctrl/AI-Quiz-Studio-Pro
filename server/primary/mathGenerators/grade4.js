const { createSeededRandom, shuffleWithSeed } = require('../../services/antiCheatShuffle');
const {
  frac,
  fracAdd,
  fracSub,
  fracMul,
  fracToMarkup,
  formatIntVN,
  makeNumericDistractors
} = require('../exactMath');

function randInt(min, max, rng) {
  return min + Math.floor(rng() * (max - min + 1));
}

function numOpts(ans, suffix = '', minV = 0, maxV = 1000000, rng) {
  const d = makeNumericDistractors(ans, 3, minV, maxV, rng);
  const all = shuffleWithSeed([ans, ...d], `g4_${ans}_${Math.floor(rng() * 1e6)}`);
  return {
    options: all.map((v) => ({ text: `${formatIntVN(v)}${suffix}` })),
    correctIndex: all.indexOf(ans)
  };
}

function generateGrade4Math({ seed, term = 'ck1', examIndex = 0 }) {
  const rng = createSeededRandom(seed);
  const isHk2 = term === 'gk2' || term === 'ck2';

  // ==================== PHẦN I: TRẮC NGHIỆM (7 câu × 0,5đ = 3,5đ) ====================
  // Câu 1 (M1): Giá trị chữ số trong số lớp triệu
  const mil = randInt(2, 9, rng);
  const hTh = randInt(1, 8, rng);
  const tTh = randInt(1, 9, rng);
  const rest = randInt(105, 987, rng);
  const bigNum = mil * 1000000 + hTh * 100000 + tTh * 10000 + rest;
  const digitVal = hTh * 100000;
  const q1Choices = shuffleWithSeed(
    [formatIntVN(digitVal), formatIntVN(hTh * 10000), formatIntVN(hTh * 1000000), formatIntVN(hTh * 1000)],
    `g4_q1_${examIndex}`
  );
  const q1 = {
    id: 'mcq_1',
    level: 1,
    strand: 'Số và phép tính',
    points: 0.5,
    question: `Trong số ${formatIntVN(bigNum)}, giá trị của chữ số ${hTh} ở hàng trăm nghìn là:`,
    options: q1Choices.map((t) => ({ text: t })),
    correctIndex: q1Choices.indexOf(formatIntVN(digitVal))
  };

  // Câu 2 (M1): Phân số bằng nhau (HK2) hoặc Trung bình cộng 3 số (HK1)
  let q2;
  if (isHk2) {
    const fBase = frac(randInt(2, 5, rng), randInt(6, 9, rng));
    const k = randInt(3, 6, rng);
    const ansMarkup = fracToMarkup(fBase);
    const w1 = fracToMarkup(frac(fBase.n + 1, fBase.d));
    const w2 = fracToMarkup(frac(fBase.n, fBase.d + 1));
    const w3 = fracToMarkup(frac(fBase.n + 2, fBase.d + 2));
    const allF = shuffleWithSeed([ansMarkup, w1, w2, w3], `g4_f_${examIndex}`);
    q2 = {
      id: 'mcq_2',
      level: 1,
      strand: 'Số và phép tính',
      points: 0.5,
      question: `Phân số tối giản bằng phân số [[frac:${fBase.n * k}/${fBase.d * k}]] là:`,
      options: allF.map((t) => ({ text: t })),
      correctIndex: allF.indexOf(ansMarkup)
    };
  } else {
    const avg = randInt(24, 58, rng);
    const d1 = randInt(4, 12, rng);
    const n1 = avg - d1;
    const n2 = avg;
    const n3 = avg + d1;
    q2 = {
      id: 'mcq_2',
      level: 1,
      strand: 'Thống kê và Xác suất',
      points: 0.5,
      question: `Trung bình cộng của ba số ${n1}; ${n2}; ${n3} là:`,
      ...numOpts(avg, '', 10, 100, rng)
    };
  }

  // Câu 3 (M1): Đổi đơn vị diện tích m² -> dm²
  const m2 = randInt(3, 8, rng);
  const dm2 = randInt(15, 85, rng);
  const ansArea = m2 * 100 + dm2;
  const q3 = {
    id: 'mcq_3',
    level: 1,
    strand: 'Hình học và Đo lường',
    points: 0.5,
    question: `${m2} m^2 ${dm2} dm^2 = …… dm^2. Số thích hợp điền vào chỗ chấm là:`,
    ...numOpts(ansArea, '', 100, 1000, rng)
  };

  // Câu 4 (M1): Đổi đơn vị khối lượng (tấn / tạ / yến / kg)
  const tan = randInt(2, 6, rng);
  const ta = randInt(2, 8, rng);
  const ansKg = tan * 1000 + ta * 100;
  const q4 = {
    id: 'mcq_4',
    level: 1,
    strand: 'Hình học và Đo lường',
    points: 0.5,
    question: `${tan} tấn ${ta} tạ = …… kg. Số thích hợp điền vào chỗ chấm là:`,
    ...numOpts(ansKg, '', 1000, 9000, rng)
  };

  // Câu 5 (M2): Tìm phân số của một số (HK2) hoặc phép nhân nhẩm × 11 / × 100 (HK1)
  let q5;
  if (isHk2) {
    const den = [4, 5, 6, 8][examIndex % 4];
    const num = randInt(2, den - 1, rng);
    const mult = randInt(6, 14, rng);
    const whole = den * mult;
    const ans = num * mult;
    q5 = {
      id: 'mcq_5',
      level: 2,
      strand: 'Số và phép tính',
      points: 0.5,
      question: `[[frac:${num}/${den}]] của ${whole} kg là:`,
      ...numOpts(ans, ' kg', 4, 200, rng)
    };
  } else {
    const a5 = randInt(24, 65, rng);
    q5 = {
      id: 'mcq_5',
      level: 2,
      strand: 'Số và phép tính',
      points: 0.5,
      question: `Kết quả của phép tính ${a5} × 100 là:`,
      ...numOpts(a5 * 100, '', 1000, 9999, rng)
    };
  }

  // Câu 6 (M2): Hình bình hành (diện tích hoặc đặc điểm)
  const pBase = randInt(8, 16, rng);
  const pHeight = randInt(5, 9, rng);
  const q6 = {
    id: 'mcq_6',
    level: 2,
    strand: 'Hình học và Đo lường',
    points: 0.5,
    question: `Diện tích hình bình hành có độ dài đáy ${pBase} cm và chiều cao ${pHeight} cm là:`,
    visual: {
      type: 'geometry_2d_labeled',
      shape: 'parallelogram',
      labels: { base: `${pBase} cm`, height: `${pHeight} cm` }
    },
    ...numOpts(pBase * pHeight, ' cm^2', 20, 200, rng)
  };

  // Câu 7 (M3): Thế kỉ hoặc tìm hai số nhanh
  const year = [1945, 1975, 2026, 1890, 1010][examIndex % 5];
  const cent = Math.ceil(year / 100);
  const q7 = {
    id: 'mcq_7',
    level: 2,
    strand: 'Hình học và Đo lường',
    points: 0.5,
    question: `Năm ${year} thuộc thế kỉ thứ mấy?`,
    ...numOpts(cent, '', 10, 22, rng)
  };

  // ==================== PHẦN II: TỰ LUẬN (6,5đ) ====================
  // Bài 1 (2đ): Phép tính Phân số (HK2) hoặc Đặt tính nhân/chia 2 chữ số (HK1)
  let bai1;
  if (isHk2) {
    const fa = frac(randInt(1, 3, rng), 4);
    const fb = frac(randInt(1, 2, rng), 3);
    const fc = frac(randInt(5, 7, rng), 6);
    const fd = frac(1, 4);
    const fe = frac(randInt(2, 4, rng), 5);
    const ff = frac(randInt(3, 5, rng), 7);
    const r1 = fracAdd(fa, fb);
    const r2 = fracSub(fc, fd);
    const r3 = fracMul(fe, ff);
    bai1 = {
      id: 'essay_1',
      type: 'math_expression_value',
      title: 'Bài 1',
      points: 2.0,
      level: 1,
      strand: 'Số và phép tính',
      mode: 'standard',
      prompt: 'Tính (rút gọn kết quả về phân số tối giản):',
      rubricNote: 'Mỗi phép tính đúng được 0,5 điểm.',
      items: [
        { label: 'a)', expr: `${fracToMarkup(fa)} + ${fracToMarkup(fb)}`, steps: [`= ${fracToMarkup(r1)}`], answer: fracToMarkup(r1) },
        { label: 'b)', expr: `${fracToMarkup(fc)} – ${fracToMarkup(fd)}`, steps: [`= ${fracToMarkup(r2)}`], answer: fracToMarkup(r2) },
        { label: 'c)', expr: `${fracToMarkup(fe)} × ${fracToMarkup(ff)}`, steps: [`= ${fracToMarkup(r3)}`], answer: fracToMarkup(r3) },
        { label: 'd)', expr: `${fracToMarkup(fe)} : ${fracToMarkup(frac(2, 3))}`, steps: [`= ${fracToMarkup(fracMul(fe, frac(3, 2)))}`], answer: fracToMarkup(fracMul(fe, frac(3, 2))) }
      ]
    };
  } else {
    const mA = randInt(234, 485, rng), mB = randInt(14, 36, rng);
    const dB = randInt(14, 28, rng), dQ = randInt(24, 58, rng);
    const a1 = randInt(45280, 78920, rng), a2 = randInt(18450, 39640, rng);
    const s1 = randInt(68420, 95800, rng), s2 = randInt(24680, 52490, rng);
    bai1 = {
      id: 'essay_1',
      type: 'math_vertical_calc',
      title: 'Bài 1',
      points: 2.0,
      level: 1,
      strand: 'Số và phép tính',
      prompt: 'Đặt tính rồi tính:',
      rubricNote: 'Mỗi phép tính đúng được 0,5 điểm.',
      items: [
        { a: formatIntVN(a1), op: '+', b: formatIntVN(a2), answer: formatIntVN(a1 + a2) },
        { a: formatIntVN(s1), op: '–', b: formatIntVN(s2), answer: formatIntVN(s1 - s2) },
        { a: formatIntVN(mA), op: '×', b: String(mB), answer: formatIntVN(mA * mB) },
        { a: formatIntVN(dB * dQ), op: ':', b: String(dB), answer: formatIntVN(dQ) }
      ]
    };
  }

  // Bài 2 (1,5đ): Tính bằng cách thuận tiện nhất
  const kCommon = randInt(24, 68, rng);
  const pA = randInt(26, 64, rng);
  const pB = 100 - pA;
  const gA = randInt(125, 345, rng);
  const gB = 500 - gA;
  const gMid = randInt(114, 289, rng);
  const bai2 = {
    id: 'essay_2',
    type: 'math_expression_value',
    title: 'Bài 2',
    points: 1.5,
    level: 2,
    strand: 'Số và phép tính',
    mode: 'convenient',
    prompt: 'Tính bằng cách thuận tiện nhất:',
    rubricNote: 'Áp dụng đúng tính chất kết hợp/phân phối và tính đúng mỗi ý được 0,75 điểm.',
    items: [
      {
        label: 'a)',
        expr: `${kCommon} × ${pA} + ${kCommon} × ${pB}`,
        steps: [`= ${kCommon} × (${pA} + ${pB})`, `= ${kCommon} × 100 = ${formatIntVN(kCommon * 100)}`],
        answer: formatIntVN(kCommon * 100)
      },
      {
        label: 'b)',
        expr: `${gA} + ${gMid} + ${gB}`,
        steps: [`= (${gA} + ${gB}) + ${gMid}`, `= 500 + ${gMid} = ${500 + gMid}`],
        answer: String(500 + gMid)
      }
    ]
  };

  // Bài 3 (2đ): Toán lời văn điển hình — Tìm hai số khi biết Tổng và Hiệu (kèm Sơ đồ đoạn thẳng)
  const smallVal = randInt(24, 56, rng);
  const diffVal = randInt(12, 28, rng) * 2;
  const largeVal = smallVal + diffVal;
  const sumVal = smallVal + largeVal;
  const bai3 = {
    id: 'essay_3',
    type: 'math_word_problem',
    title: 'Bài 3',
    points: 2.0,
    level: 2,
    strand: 'Số và phép tính',
    pattern: 'sum_diff',
    prompt: `Một thư viện có tất cả ${sumVal} quyển sách gồm sách giáo khoa và truyện thiếu nhi. Số truyện thiếu nhi nhiều hơn số sách giáo khoa là ${diffVal} quyển. Hỏi thư viện có bao nhiêu quyển mỗi loại?`,
    visual: {
      type: 'tape_diagram',
      rows: [
        { label: 'Sách GK', parts: 2 },
        { label: 'Truyện TN', parts: 2, extraLabel: `+ ${diffVal} quyển` }
      ],
      totalLabel: `${sumVal} quyển`
    },
    solutionLines: 7,
    solutionSteps: [
      { statement: 'Số quyển sách giáo khoa là:', calculation: `(${sumVal} – ${diffVal}) : 2 = ${smallVal} (quyển)` },
      { statement: 'Số quyển truyện thiếu nhi là:', calculation: `${smallVal} + ${diffVal} = ${largeVal} (quyển)` }
    ],
    finalAnswer: `Sách giáo khoa: ${smallVal} quyển; Truyện thiếu nhi: ${largeVal} quyển`,
    rubricNote: 'Tìm đúng mỗi loại được 0,75đ; Đáp số đầy đủ được 0,5đ.'
  };

  // Bài 4 (1đ — M3): Đọc và phân tích Biểu đồ cột
  const c1 = randInt(18, 36, rng);
  const c2 = randInt(22, 42, rng);
  const c3 = randInt(16, 34, rng);
  const c4 = randInt(24, 44, rng);
  const sum4 = c1 + c2 + c3 + c4;
  // Điều chỉnh c4 để tổng chia hết cho 4 cho TBC đẹp
  const adj4 = c4 + ((4 - (sum4 % 4)) % 4);
  const totalTrees = c1 + c2 + c3 + adj4;
  const avgTrees = totalTrees / 4;

  const bai4 = {
    id: 'essay_4',
    type: 'math_chart_analysis',
    title: 'Bài 4',
    points: 1.0,
    level: 3,
    strand: 'Thống kê và Xác suất',
    prompt: 'Biểu đồ dưới đây cho biết số cây xanh trồng được của 4 lớp khối 4:',
    visual: {
      type: 'stat_chart',
      kind: 'bar',
      unit: 'cây',
      data: [
        { label: '4A', value: c1 },
        { label: '4B', value: c2 },
        { label: '4C', value: c3 },
        { label: '4D', value: adj4 }
      ]
    },
    subQuestions: [
      { label: 'a)', question: 'Cả 4 lớp trồng được tất cả bao nhiêu cây xanh?', answer: `${totalTrees} cây`, points: 0.5, lineCount: 1 },
      { label: 'b)', question: 'Trung bình mỗi lớp trồng được bao nhiêu cây xanh?', answer: `${avgTrees} cây`, points: 0.5, lineCount: 1 }
    ],
    rubricNote: 'Mỗi ý trả lời đúng được 0,5 điểm.'
  };

  return { mcqs: [q1, q2, q3, q4, q5, q6, q7], essays: [bai1, bai2, bai3, bai4] };
}

module.exports = { generateGrade4Math };
