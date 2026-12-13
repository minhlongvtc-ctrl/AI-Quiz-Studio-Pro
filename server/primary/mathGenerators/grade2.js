const { createSeededRandom, shuffleWithSeed } = require('../../services/antiCheatShuffle');
const { makeNumericDistractors } = require('../exactMath');

function randInt(min, max, rng) {
  return min + Math.floor(rng() * (max - min + 1));
}

function numOpts(ans, suffix = '', minV = 0, maxV = 1000, rng) {
  const d = makeNumericDistractors(ans, 3, minV, maxV, rng);
  const all = shuffleWithSeed([ans, ...d], `g2_${ans}_${Math.floor(rng() * 1e6)}`);
  return {
    options: all.map((v) => ({ text: `${v}${suffix}` })),
    correctIndex: all.indexOf(ans)
  };
}

function generateGrade2Math({ seed, term = 'ck1', examIndex = 0 }) {
  const rng = createSeededRandom(seed);
  const isHk2 = term === 'gk2' || term === 'ck2';

  // ==================== PHẦN I: TRẮC NGHIỆM (6 câu × 0,5đ = 3đ) ====================
  // Câu 1 (M1): Số học (tổng/hiệu hoặc cấu tạo số đến 1000)
  const a1 = randInt(26, 68, rng);
  const b1 = randInt(15, 99 - a1, rng);
  const q1 = {
    id: 'mcq_1',
    level: 1,
    strand: 'Số và phép tính',
    points: 0.5,
    question: `Tổng của ${a1} và ${b1} là:`,
    ...numOpts(a1 + b1, '', 20, 100, rng)
  };

  // Câu 2 (M1): Xem đồng hồ kim (giờ đúng / rưỡi / 15 phút)
  const hr = randInt(1, 11, rng);
  const mins = [0, 15, 30][examIndex % 3];
  const ansClock = mins === 0 ? `${hr} giờ` : mins === 30 ? `${hr} giờ 30 phút` : `${hr} giờ 15 phút`;
  const wrongClocks = [
    `${(hr % 12) + 1} giờ ${mins === 0 ? '30 phút' : '00 phút'}`.replace(' 00 phút', ''),
    `${hr} giờ ${mins === 15 ? '30 phút' : '15 phút'}`,
    `${hr === 1 ? 12 : hr - 1} giờ ${mins === 30 ? '15 phút' : '30 phút'}`
  ];
  const allClocks = shuffleWithSeed([ansClock, ...wrongClocks], `clk_${examIndex}`);
  const q2 = {
    id: 'mcq_2',
    level: 1,
    strand: 'Hình học và Đo lường',
    points: 0.5,
    question: 'Đồng hồ bên chỉ mấy giờ?',
    visual: { type: 'analog_clock', hour: hr, minute: mins },
    options: allClocks.map((t) => ({ text: t })),
    correctIndex: allClocks.indexOf(ansClock)
  };

  // Câu 3 (M1): Nhân chia 2/5 (HK2) hoặc phép trừ có nhớ (HK1)
  let q3;
  if (isHk2) {
    const factor = examIndex % 2 === 0 ? 2 : 5;
    const k = randInt(3, 9, rng);
    q3 = {
      id: 'mcq_3',
      level: 1,
      strand: 'Số và phép tính',
      points: 0.5,
      question: `Kết quả của phép tính ${factor} × ${k} là:`,
      ...numOpts(factor * k, '', 4, 60, rng)
    };
  } else {
    const x3 = randInt(52, 94, rng);
    const y3 = randInt(16, x3 - 12, rng);
    q3 = {
      id: 'mcq_3',
      level: 1,
      strand: 'Số và phép tính',
      points: 0.5,
      question: `Hiệu của ${x3} và ${y3} là:`,
      ...numOpts(x3 - y3, '', 5, 90, rng)
    };
  }

  // Câu 4 (M2): Khối trụ / Khối cầu
  const askCyl = examIndex % 2 === 0;
  const solidAns = askCyl ? 'Khối trụ' : 'Khối cầu';
  const solidOpts = shuffleWithSeed(['Khối trụ', 'Khối cầu', 'Khối lập phương', 'Khối hộp chữ nhật'], `g2_s_${examIndex}`);
  const q4 = {
    id: 'mcq_4',
    level: 1,
    strand: 'Hình học và Đo lường',
    points: 0.5,
    question: 'Hình dưới đây là khối gì?',
    visual: { type: 'solid_row', items: [{ kind: askCyl ? 'cylinder' : 'sphere' }] },
    options: solidOpts.map((t) => ({ text: t })),
    correctIndex: solidOpts.indexOf(solidAns)
  };

  // Câu 5 (M2): Đổi đơn vị cm / dm / m
  const dmVal = randInt(3, 8, rng);
  const cmExtra = randInt(2, 9, rng);
  const cmAns = dmVal * 10 + cmExtra;
  const q5 = {
    id: 'mcq_5',
    level: 2,
    strand: 'Hình học và Đo lường',
    points: 0.5,
    question: `Số thích hợp điền vào chỗ chấm: ${dmVal} dm ${cmExtra} cm = …… cm là:`,
    ...numOpts(cmAns, '', 10, 120, rng)
  };

  // Câu 6 (M3): Tìm số chưa biết / đố vui
  const addA = randInt(18, 45, rng);
  const sumR = randInt(60, 95, rng);
  const q6 = {
    id: 'mcq_6',
    level: 2,
    strand: 'Số và phép tính',
    points: 0.5,
    question: `Số thích hợp điền vào chỗ chấm: …… + ${addA} = ${sumR} là:`,
    ...numOpts(sumR - addA, '', 5, 90, rng)
  };

  // ==================== PHẦN II: TỰ LUẬN (7đ) ====================
  // Bài 1 (2đ): Đặt tính rồi tính (4 phép cộng/trừ có nhớ phạm vi 100 hoặc 1000)
  const vItems = [
    (() => { const a = randInt(27, 58, rng), b = randInt(16, 39, rng); return { a, op: '+', b, answer: String(a + b) }; })(),
    (() => { const a = randInt(62, 94, rng), b = randInt(17, 48, rng); return { a, op: '–', b, answer: String(a - b) }; })(),
    (() => { const a = isHk2 ? randInt(234, 540, rng) : randInt(35, 64, rng), b = isHk2 ? randInt(125, 340, rng) : randInt(18, 35, rng); return { a, op: '+', b, answer: String(a + b) }; })(),
    (() => { const a = isHk2 ? randInt(560, 895, rng) : randInt(70, 96, rng), b = isHk2 ? randInt(120, 430, rng) : randInt(24, 58, rng); return { a, op: '–', b, answer: String(a - b) }; })()
  ];
  const bai1 = {
    id: 'essay_1',
    type: 'math_vertical_calc',
    title: 'Bài 1',
    points: 2.0,
    level: 1,
    strand: 'Số và phép tính',
    prompt: 'Đặt tính rồi tính:',
    rubricNote: 'Mỗi phép tính đặt tính và tính đúng được 0,5 điểm.',
    items: vItems
  };

  // Bài 2 (1,5đ): Đổi đơn vị & So sánh
  const bai2 = {
    id: 'essay_2',
    type: 'math_unit_convert',
    title: 'Bài 2',
    points: 1.5,
    level: 2,
    strand: 'Hình học và Đo lường',
    prompt: 'Điền số thích hợp vào chỗ chấm:',
    rubricNote: 'Mỗi ý đúng được 0,5 điểm.',
    items: [
      (() => { const d = randInt(2, 9, rng); return { label: 'a)', leftExpr: `${d} dm`, targetUnit: 'cm', answer: String(d * 10) }; })(),
      (() => { const m = randInt(3, 8, rng); return { label: 'b)', leftExpr: `${m} m`, targetUnit: 'dm', answer: String(m * 10) }; })(),
      (() => { const l1 = randInt(14, 35, rng), l2 = randInt(12, 28, rng); return { label: 'c)', leftExpr: `${l1} l + ${l2} l`, targetUnit: 'l', answer: String(l1 + l2) }; })()
    ]
  };

  // Bài 3 (2đ): Giải toán có lời văn 1 bước (nhiều hơn / ít hơn)
  const baseQty = randInt(24, 48, rng);
  const diffQty = randInt(9, 18, rng);
  const isMore = examIndex % 2 === 0;
  const ansWord = isMore ? baseQty + diffQty : baseQty - diffQty;
  const bai3 = {
    id: 'essay_3',
    type: 'math_word_problem',
    title: 'Bài 3',
    points: 2.0,
    level: 2,
    strand: 'Số và phép tính',
    pattern: isMore ? 'more_than' : 'less_than',
    prompt: isMore
      ? `Thùng thứ nhất đựng ${baseQty} lít nước mắm. Thùng thứ hai đựng nhiều hơn thùng thứ nhất ${diffQty} lít nước mắm. Hỏi thùng thứ hai đựng bao nhiêu lít nước mắm?`
      : `Lớp 2A trồng được ${baseQty} cây hoa. Lớp 2B trồng được ít hơn lớp 2A ${diffQty} cây hoa. Hỏi lớp 2B trồng được bao nhiêu cây hoa?`,
    solutionLines: 5,
    solutionSteps: [
      {
        statement: isMore ? 'Số lít nước mắm thùng thứ hai đựng là:' : 'Số cây hoa lớp 2B trồng được là:',
        calculation: isMore ? `${baseQty} + ${diffQty} = ${ansWord} (lít)` : `${baseQty} – ${diffQty} = ${ansWord} (cây)`
      }
    ],
    finalAnswer: isMore ? `${ansWord} lít nước mắm` : `${ansWord} cây hoa`,
    rubricNote: 'Lời giải đúng: 0,5đ; Phép tính đúng: 1,0đ; Đáp số đúng: 0,5đ.'
  };

  // Bài 4 (1,5đ): Đường gấp khúc HOẶC Biểu đồ tranh
  let bai4;
  if (examIndex % 2 === 0) {
    const s1 = randInt(4, 9, rng);
    const s2 = randInt(5, 11, rng);
    const s3 = randInt(4, 9, rng);
    const totalLen = s1 + s2 + s3;
    bai4 = {
      id: 'essay_4',
      type: 'math_geometry_problem',
      title: 'Bài 4',
      points: 1.5,
      level: 3,
      strand: 'Hình học và Đo lường',
      prompt: 'Tính độ dài đường gấp khúc ABCD như hình vẽ:',
      visual: {
        type: 'polyline_measure',
        points: ['A', 'B', 'C', 'D'],
        lengths: [`${s1} cm`, `${s2} cm`, `${s3} cm`]
      },
      solutionLines: 4,
      solutionSteps: [
        {
          statement: 'Độ dài đường gấp khúc ABCD là:',
          calculation: `${s1} + ${s2} + ${s3} = ${totalLen} (cm)`
        }
      ],
      finalAnswer: `${totalLen} cm`,
      rubricNote: 'Lời giải đúng: 0,5đ; Phép tính đúng: 0,75đ; Đáp số: 0,25đ.'
    };
  } else {
    const cA = randInt(3, 6, rng);
    const cB = randInt(2, 5, rng);
    const cC = randInt(4, 7, rng);
    bai4 = {
      id: 'essay_4',
      type: 'math_chart_analysis',
      title: 'Bài 4',
      points: 1.5,
      level: 3,
      strand: 'Thống kê và Xác suất',
      prompt: 'Quan sát biểu đồ tranh số ngôi sao thi đua của 3 tổ rồi trả lời câu hỏi:',
      visual: {
        type: 'stat_chart',
        kind: 'pictogram',
        icon: 'star',
        legend: '(Mỗi ngôi sao ứng với 2 điểm thi đua)',
        data: [
          { label: 'Tổ 1', icons: cA },
          { label: 'Tổ 2', icons: cB },
          { label: 'Tổ 3', icons: cC }
        ]
      },
      subQuestions: [
        { label: 'a)', question: 'Tổ 1 đạt được bao nhiêu điểm thi đua?', answer: `${cA * 2} điểm`, points: 0.75, lineCount: 1 },
        { label: 'b)', question: 'Cả 3 tổ đạt được tất cả bao nhiêu điểm thi đua?', answer: `${(cA + cB + cC) * 2} điểm`, points: 0.75, lineCount: 1 }
      ],
      rubricNote: 'Mỗi ý trả lời đúng được 0,75 điểm.'
    };
  }

  return { mcqs: [q1, q2, q3, q4, q5, q6], essays: [bai1, bai2, bai3, bai4] };
}

module.exports = { generateGrade2Math };
