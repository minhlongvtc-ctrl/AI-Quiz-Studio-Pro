const { createSeededRandom, shuffleWithSeed } = require('../../services/antiCheatShuffle');
const { makeNumericDistractors, formatIntVN } = require('../exactMath');

function randInt(min, max, rng) {
  return min + Math.floor(rng() * (max - min + 1));
}

function numOpts(ans, suffix = '', minV = 0, maxV = 100000, rng) {
  const d = makeNumericDistractors(ans, 3, minV, maxV, rng);
  const all = shuffleWithSeed([ans, ...d], `g3_${ans}_${Math.floor(rng() * 1e6)}`);
  return {
    options: all.map((v) => ({ text: `${formatIntVN(v)}${suffix}` })),
    correctIndex: all.indexOf(ans)
  };
}

const ROMAN_MAP = [
  [4, 'IV'], [6, 'VI'], [7, 'VII'], [8, 'VIII'], [9, 'IX'],
  [11, 'XI'], [12, 'XII'], [14, 'XIV'], [15, 'XV'], [19, 'XIX']
];

function generateGrade3Math({ seed, term = 'ck1', examIndex = 0 }) {
  const rng = createSeededRandom(seed);
  const isHk2 = term === 'gk2' || term === 'ck2';

  // ==================== PHẦN I: TRẮC NGHIỆM (6 câu × 0,5đ = 3đ) ====================
  // Câu 1 (M1): Số La Mã (HK2) hoặc Nhân nhẩm
  let q1;
  if (isHk2) {
    const pair = ROMAN_MAP[examIndex % ROMAN_MAP.length];
    const distractors = shuffleWithSeed(
      ROMAN_MAP.filter((p) => p[0] !== pair[0]).map((p) => p[1]),
      `rom_${examIndex}`
    ).slice(0, 3);
    const opts = shuffleWithSeed([pair[1], ...distractors], `rom_o_${examIndex}`);
    q1 = {
      id: 'mcq_1',
      level: 1,
      strand: 'Số và phép tính',
      points: 0.5,
      question: `Số ${pair[0]} viết bằng chữ số La Mã là:`,
      options: opts.map((t) => ({ text: t })),
      correctIndex: opts.indexOf(pair[1])
    };
  } else {
    const f1 = randInt(4, 9, rng);
    const f2 = randInt(6, 9, rng);
    q1 = {
      id: 'mcq_1',
      level: 1,
      strand: 'Số và phép tính',
      points: 0.5,
      question: `Giá trị của phép nhân ${f1} × ${f2} là:`,
      ...numOpts(f1 * f2, '', 10, 90, rng)
    };
  }

  // Câu 2 (M1): Phép chia có dư
  const divisor = randInt(4, 8, rng);
  const quot = randInt(5, 11, rng);
  const rem = randInt(1, divisor - 1, rng);
  const dividend = divisor * quot + rem;
  const q2 = {
    id: 'mcq_2',
    level: 1,
    strand: 'Số và phép tính',
    points: 0.5,
    question: `Số dư của phép chia ${dividend} : ${divisor} là:`,
    ...numOpts(rem, '', 0, divisor, rng)
  };

  // Câu 3 (M1): Đồng hồ chính xác từng phút
  const hr = randInt(2, 10, rng);
  const min = [10, 20, 25, 35, 40][examIndex % 5];
  const ansClock = `${hr} giờ ${min} phút`;
  const optsClock = shuffleWithSeed(
    [ansClock, `${hr} giờ ${(min + 15) % 60} phút`, `${hr + 1} giờ ${min} phút`, `${hr} giờ ${(min + 5) % 60} phút`],
    `g3_clk_${examIndex}`
  );
  const q3 = {
    id: 'mcq_3',
    level: 1,
    strand: 'Hình học và Đo lường',
    points: 0.5,
    question: 'Đồng hồ dưới đây chỉ mấy giờ?',
    visual: { type: 'analog_clock', hour: hr, minute: min },
    options: optsClock.map((t) => ({ text: t })),
    correctIndex: optsClock.indexOf(ansClock)
  };

  // Câu 4 (M2): Giá trị biểu thức có ngoặc
  const e1 = randInt(12, 28, rng);
  const e2 = randInt(6, 14, rng);
  const e3 = randInt(2, 5, rng);
  const eAns = (e1 + e2) * e3;
  const q4 = {
    id: 'mcq_4',
    level: 2,
    strand: 'Số và phép tính',
    points: 0.5,
    question: `Giá trị của biểu thức (${e1} + ${e2}) × ${e3} là:`,
    ...numOpts(eAns, '', 20, 400, rng)
  };

  // Câu 5 (M2): Hình tròn (bán kính ↔ đường kính)
  const rad = randInt(4, 12, rng);
  const q5 = {
    id: 'mcq_5',
    level: 2,
    strand: 'Hình học và Đo lường',
    points: 0.5,
    question: `Cho hình tròn tâm O có bán kính r = ${rad} cm. Đường kính của hình tròn đó dài bao nhiêu xăng-ti-mét?`,
    visual: { type: 'geometry_2d_labeled', shape: 'circle', labels: { radius: `${rad} cm` } },
    ...numOpts(rad * 2, ' cm', 4, 40, rng)
  };

  // Câu 6 (M3): Đổi đơn vị mm / g / ml
  const kgVal = randInt(2, 5, rng);
  const gVal = randInt(150, 650, rng);
  const q6 = {
    id: 'mcq_6',
    level: 2,
    strand: 'Hình học và Đo lường',
    points: 0.5,
    question: `${kgVal} kg ${gVal} g = …… g. Số thích hợp điền vào chỗ chấm là:`,
    ...numOpts(kgVal * 1000 + gVal, '', 1000, 9999, rng)
  };

  // ==================== PHẦN II: TỰ LUẬN (7đ) ====================
  // Bài 1 (2đ): Đặt tính rồi tính (4 phép + - × ÷)
  const mulA = randInt(124, 318, rng);
  const mulB = randInt(3, 6, rng);
  const divB = randInt(3, 7, rng);
  const divQ = randInt(42, 135, rng);
  const divA = divB * divQ;
  const addA = isHk2 ? randInt(2450, 5680, rng) : randInt(245, 580, rng);
  const addB = isHk2 ? randInt(1375, 3490, rng) : randInt(168, 395, rng);
  const subA = isHk2 ? randInt(6540, 9420, rng) : randInt(642, 935, rng);
  const subB = isHk2 ? randInt(2685, 5340, rng) : randInt(275, 548, rng);

  const bai1 = {
    id: 'essay_1',
    type: 'math_vertical_calc',
    title: 'Bài 1',
    points: 2.0,
    level: 1,
    strand: 'Số và phép tính',
    prompt: 'Đặt tính rồi tính:',
    rubricNote: 'Mỗi phép tính đúng được 0,5 điểm.',
    items: [
      { a: formatIntVN(addA), op: '+', b: formatIntVN(addB), answer: formatIntVN(addA + addB) },
      { a: formatIntVN(subA), op: '–', b: formatIntVN(subB), answer: formatIntVN(subA - subB) },
      { a: formatIntVN(mulA), op: '×', b: String(mulB), answer: formatIntVN(mulA * mulB) },
      { a: formatIntVN(divA), op: ':', b: String(divB), answer: formatIntVN(divQ) }
    ]
  };

  // Bài 2 (1,5đ): Tính giá trị biểu thức
  const x1 = randInt(120, 280, rng), x2 = randInt(14, 35, rng), x3 = randInt(3, 6, rng);
  const y1 = randInt(64, 120, rng), y2 = randInt(18, 42, rng), y3 = randInt(2, 4, rng);
  const ySum = y1 + y2;
  const yClean1 = y1 + (y3 - (ySum % y3)) % y3;
  const bai2 = {
    id: 'essay_2',
    type: 'math_expression_value',
    title: 'Bài 2',
    points: 1.5,
    level: 2,
    strand: 'Số và phép tính',
    mode: 'standard',
    prompt: 'Tính giá trị của biểu thức:',
    rubricNote: 'Mỗi biểu thức đúng các bước và kết quả được 0,75 điểm.',
    items: [
      {
        label: 'a)',
        expr: `${x1} + ${x2} × ${x3}`,
        steps: [`= ${x1} + ${x2 * x3}`, `= ${x1 + x2 * x3}`],
        answer: String(x1 + x2 * x3)
      },
      {
        label: 'b)',
        expr: `(${yClean1} + ${y2}) : ${y3}`,
        steps: [`= ${yClean1 + y2} : ${y3}`, `= ${(yClean1 + y2) / y3}`],
        answer: String((yClean1 + y2) / y3)
      }
    ]
  };

  // Bài 3 (2đ): Giải toán có lời văn 2 bước (Rút về đơn vị / Gấp số lần)
  const boxes = randInt(4, 7, rng);
  const perBox = randInt(12, 24, rng);
  const totalBooks = boxes * perBox;
  const targetBoxes = randInt(3, 8, rng);
  const finalBooks = perBox * targetBoxes;
  const bai3 = {
    id: 'essay_3',
    type: 'math_word_problem',
    title: 'Bài 3',
    points: 2.0,
    level: 2,
    strand: 'Số và phép tính',
    pattern: 'unitary_2step',
    prompt: `Người ta xếp đều ${totalBooks} quyển vở vào ${boxes} thùng. Hỏi ${targetBoxes} thùng như thế có bao nhiêu quyển vở?`,
    solutionLines: 6,
    solutionSteps: [
      { statement: 'Số quyển vở có trong mỗi thùng là:', calculation: `${totalBooks} : ${boxes} = ${perBox} (quyển)` },
      { statement: `Số quyển vở có trong ${targetBoxes} thùng là:`, calculation: `${perBox} × ${targetBoxes} = ${finalBooks} (quyển)` }
    ],
    finalAnswer: `${finalBooks} quyển vở`,
    rubricNote: 'Mỗi bước lời giải và phép tính đúng được 0,75đ; Đáp số đúng được 0,5đ.'
  };

  // Bài 4 (1,5đ): Chu vi & Diện tích hình chữ nhật
  const rectW = randInt(5, 9, rng);
  const rectL = rectW + randInt(4, 9, rng);
  const perim = (rectL + rectW) * 2;
  const area = rectL * rectW;
  const bai4 = {
    id: 'essay_4',
    type: 'math_geometry_problem',
    title: 'Bài 4',
    points: 1.5,
    level: 3,
    strand: 'Hình học và Đo lường',
    prompt: isHk2
      ? `Một tấm bìa hình chữ nhật có chiều dài ${rectL} cm, chiều rộng ${rectW} cm. Tính chu vi và diện tích tấm bìa đó.`
      : `Một khu vườn hình chữ nhật có chiều dài ${rectL} m, chiều rộng ${rectW} m. Tính chu vi khu vườn hình chữ nhật đó.`,
    visual: {
      type: 'geometry_2d_labeled',
      shape: 'rectangle',
      labels: { length: `${rectL} ${isHk2 ? 'cm' : 'm'}`, width: `${rectW} ${isHk2 ? 'cm' : 'm'}` }
    },
    solutionLines: 5,
    solutionSteps: isHk2
      ? [
          { statement: 'Chu vi tấm bìa hình chữ nhật là:', calculation: `(${rectL} + ${rectW}) × 2 = ${perim} (cm)` },
          { statement: 'Diện tích tấm bìa hình chữ nhật là:', calculation: `${rectL} × ${rectW} = ${area} (cm²)` }
        ]
      : [
          { statement: 'Chu vi khu vườn hình chữ nhật là:', calculation: `(${rectL} + ${rectW}) × 2 = ${perim} (m)` }
        ],
    finalAnswer: isHk2 ? `Chu vi: ${perim} cm; Diện tích: ${area} cm²` : `${perim} m`,
    rubricNote: 'Đúng công thức, phép tính và đơn vị đo được điểm tối đa.'
  };

  return { mcqs: [q1, q2, q3, q4, q5, q6], essays: [bai1, bai2, bai3, bai4] };
}

module.exports = { generateGrade3Math };
