const { createSeededRandom, shuffleWithSeed } = require('../../services/antiCheatShuffle');
const {
  decFromScaled,
  decToVN,
  addTimeHM,
  formatTimeHM,
  formatIntVN,
  makeNumericDistractors
} = require('../exactMath');

function randInt(min, max, rng) {
  return min + Math.floor(rng() * (max - min + 1));
}

function decOpts(scaledAns, places = 2, suffix = '', rng) {
  const step = places === 1 ? 1 : 5;
  const d1 = scaledAns + step;
  const d2 = Math.max(1, scaledAns - step);
  const d3 = scaledAns + step * 2;
  const vals = [scaledAns, d1, d2, d3].map((v) => `${decToVN(decFromScaled(v, places))}${suffix}`);
  const unique = Array.from(new Set(vals));
  const correctStr = vals[0];
  const shuffled = shuffleWithSeed(unique, `g5d_${scaledAns}_${Math.floor(rng() * 1e6)}`);
  return {
    options: shuffled.map((t) => ({ text: t })),
    correctIndex: shuffled.indexOf(correctStr)
  };
}

function generateGrade5Math({ seed, term = 'ck1', examIndex = 0 }) {
  const rng = createSeededRandom(seed);
  const isHk2 = term === 'gk2' || term === 'ck2';

  // ==================== PHẦN I: TRẮC NGHIỆM (8 câu × 0,5đ = 4,0đ) ====================
  // Câu 1 (M1): Cấu tạo số thập phân
  const w1 = randInt(12, 58, rng);
  const d1 = randInt(1, 9, rng);
  const d2 = randInt(1, 9, rng);
  const decStr = `${w1},${d1}${d2}`;
  const q1Opts = shuffleWithSeed(
    [`[[frac:${d2}/100]]`, `[[frac:${d2}/10]]`, `[[frac:${d2}/1000]]`, String(d2)],
    `g5_q1_${examIndex}`
  );
  const q1 = {
    id: 'mcq_1',
    level: 1,
    strand: 'Số và phép tính',
    points: 0.5,
    question: `Chữ số ${d2} trong số thập phân ${decStr} có giá trị là:`,
    options: q1Opts.map((t) => ({ text: t })),
    correctIndex: q1Opts.indexOf(`[[frac:${d2}/100]]`)
  };

  // Câu 2 (M1): Tỉ số phần trăm
  const pctList = [15, 20, 25, 30, 40];
  const pct = pctList[examIndex % pctList.length];
  const baseAmt = randInt(2, 8, rng) * 100;
  const pctAns = (baseAmt * pct) / 100;
  const pctDists = makeNumericDistractors(pctAns, 3, 10, baseAmt, rng);
  const pctAll = shuffleWithSeed([pctAns, ...pctDists], `g5_pct_${examIndex}`);
  const q2 = {
    id: 'mcq_2',
    level: 1,
    strand: 'Số và phép tính',
    points: 0.5,
    question: `${pct}% của ${baseAmt} là:`,
    options: pctAll.map((v) => ({ text: formatIntVN(v) })),
    correctIndex: pctAll.indexOf(pctAns)
  };

  // Câu 3 (M1): Đổi đơn vị diện tích ha <-> m² hoặc thể tích m³ <-> dm³
  let q3;
  if (isHk2) {
    const m3 = randInt(2, 7, rng);
    const dm3 = randInt(15, 85, rng) * 10;
    const ansV = m3 * 1000 + dm3;
    const distV = [m3 * 100 + dm3, ansV + 100, Math.max(100, ansV - 100)];
    const allV = shuffleWithSeed([ansV, ...distV], `g5_v_${examIndex}`);
    q3 = {
      id: 'mcq_3',
      level: 1,
      strand: 'Hình học và Đo lường',
      points: 0.5,
      question: `${m3} m^3 ${dm3} dm^3 = …… dm^3. Số thích hợp điền vào chỗ chấm là:`,
      options: allV.map((v) => ({ text: formatIntVN(v) })),
      correctIndex: allV.indexOf(ansV)
    };
  } else {
    const haWhole = randInt(2, 6, rng);
    const haDec = [25, 50, 75][examIndex % 3];
    const m2Ans = haWhole * 10000 + haDec * 100;
    const allHa = shuffleWithSeed(
      [m2Ans, haWhole * 1000 + haDec * 10, m2Ans + 1000, m2Ans - 500],
      `g5_ha_${examIndex}`
    );
    q3 = {
      id: 'mcq_3',
      level: 1,
      strand: 'Hình học và Đo lường',
      points: 0.5,
      question: `${haWhole},${haDec === 50 ? '5' : haDec} ha = …… m^2. Số thích hợp điền vào chỗ chấm là:`,
      options: allHa.map((v) => ({ text: formatIntVN(v) })),
      correctIndex: allHa.indexOf(m2Ans)
    };
  }

  // Câu 4 (M1): Nhân/chia nhẩm số thập phân với 10, 100, 0,1
  const rawInt = randInt(124, 685, rng); // represents rawInt/100
  const ansScaled = rawInt; // multiplying (rawInt/100) * 10 = rawInt/10
  const correct4 = decToVN(decFromScaled(ansScaled, 1));
  const opts4 = shuffleWithSeed(
    [
      correct4,
      decToVN(decFromScaled(rawInt, 2)),
      decToVN(decFromScaled(rawInt * 10, 1)),
      decToVN(decFromScaled(rawInt, 3))
    ],
    `g5_q4_${examIndex}`
  );
  const q4 = {
    id: 'mcq_4',
    level: 1,
    strand: 'Số và phép tính',
    points: 0.5,
    question: `Kết quả của phép tính ${decToVN(decFromScaled(rawInt, 2))} × 10 là:`,
    options: opts4.map((t) => ({ text: t })),
    correctIndex: opts4.indexOf(correct4)
  };

  // Câu 5 (M2): Diện tích tam giác có hình vẽ
  const triBase = randInt(6, 14, rng) * 2;
  const triH = randInt(5, 11, rng);
  const triArea = (triBase * triH) / 2;
  const triDists = makeNumericDistractors(triArea, 3, 10, 200, rng);
  const triAll = shuffleWithSeed([triArea, ...triDists], `g5_tri_${examIndex}`);
  const q5 = {
    id: 'mcq_5',
    level: 2,
    strand: 'Hình học và Đo lường',
    points: 0.5,
    question: `Diện tích hình tam giác có độ dài đáy ${triBase} cm và chiều cao ${triH} cm là:`,
    visual: {
      type: 'geometry_2d_labeled',
      shape: 'triangle',
      labels: { base: `${triBase} cm`, height: `${triH} cm` }
    },
    options: triAll.map((v) => ({ text: `${v} cm^2` })),
    correctIndex: triAll.indexOf(triArea)
  };

  // Câu 6 (M2): Diện tích hình tròn / Hình thang
  const trapTop = randInt(6, 10, rng);
  const trapBot = trapTop + randInt(4, 8, rng);
  const trapH = randInt(4, 8, rng) * 2;
  const trapArea = ((trapTop + trapBot) * trapH) / 2;
  const trapDists = makeNumericDistractors(trapArea, 3, 20, 300, rng);
  const trapAll = shuffleWithSeed([trapArea, ...trapDists], `g5_trap_${examIndex}`);
  const q6 = {
    id: 'mcq_6',
    level: 2,
    strand: 'Hình học và Đo lường',
    points: 0.5,
    question: `Diện tích hình thang có đáy bé ${trapTop} cm, đáy lớn ${trapBot} cm và chiều cao ${trapH} cm là:`,
    visual: {
      type: 'geometry_2d_labeled',
      shape: 'trapezoid',
      labels: { topBase: `${trapTop} cm`, bottomBase: `${trapBot} cm`, height: `${trapH} cm` }
    },
    options: trapAll.map((v) => ({ text: `${v} cm^2` })),
    correctIndex: trapAll.indexOf(trapArea)
  };

  // Câu 7 (M2): Thể tích hình lập phương (HK2) hoặc Số đo thời gian / So sánh thập phân (HK1)
  let q7;
  if (isHk2) {
    const edge = randInt(3, 7, rng);
    const vol = edge * edge * edge;
    const allVol = shuffleWithSeed([vol, edge * edge * 6, edge * edge * 4, vol + edge], `g5_vol_${examIndex}`);
    q7 = {
      id: 'mcq_7',
      level: 2,
      strand: 'Hình học và Đo lường',
      points: 0.5,
      question: `Thể tích hình lập phương có cạnh ${edge} dm là:`,
      visual: { type: 'geometry_3d_labeled', shape: 'cube', labels: { length: `${edge} dm` } },
      options: allVol.map((v) => ({ text: `${v} dm^3` })),
      correctIndex: allVol.indexOf(vol)
    };
  } else {
    const hA = randInt(1, 3, rng), mA = [15, 30, 45][examIndex % 3];
    const totalMin = hA * 60 + mA;
    const allM = shuffleWithSeed([totalMin, hA * 100 + mA, totalMin + 30, totalMin - 15], `g5_tm_${examIndex}`);
    q7 = {
      id: 'mcq_7',
      level: 2,
      strand: 'Hình học và Đo lường',
      points: 0.5,
      question: `${hA} giờ ${mA} phút = …… phút. Số thích hợp điền vào chỗ chấm là:`,
      options: allM.map((v) => ({ text: `${v} phút` })),
      correctIndex: allM.indexOf(totalMin)
    };
  }

  // Câu 8 (M3): Biểu đồ hình quạt tròn
  const pGood = 35;
  const pFair = 40;
  const pAvg = 25;
  const totalStudents = [40, 80, 120, 200][examIndex % 4];
  const goodCount = (totalStudents * pGood) / 100;
  const goodDists = makeNumericDistractors(goodCount, 3, 5, totalStudents, rng);
  const goodAll = shuffleWithSeed([goodCount, ...goodDists], `g5_pie_${examIndex}`);
  const q8 = {
    id: 'mcq_8',
    level: 2,
    strand: 'Thống kê và Xác suất',
    points: 0.5,
    question: `Biểu đồ hình quạt tròn cho biết tỉ số phần trăm xếp loại học lực của ${totalStudents} học sinh khối 5. Số học sinh xếp loại Tốt (${pGood}%) là:`,
    visual: {
      type: 'stat_chart',
      kind: 'pie',
      data: [
        { label: 'Tốt', value: pGood },
        { label: 'Khá', value: pFair },
        { label: 'Đạt', value: pAvg }
      ]
    },
    options: goodAll.map((v) => ({ text: `${v} học sinh` })),
    correctIndex: goodAll.indexOf(goodCount)
  };

  // ==================== PHẦN II: TỰ LUẬN (6,0đ) ====================
  // Bài 1 (2đ): Đặt tính rồi tính (Số thập phân chính xác bằng Exact Math)
  const addA = randInt(1245, 4580, rng); // scale 100
  const addB = randInt(1035, 3420, rng);
  const subA = randInt(5240, 8960, rng);
  const subB = randInt(1855, 4125, rng);
  const mulA = randInt(125, 385, rng); // scale 10 -> 12.5..38.5
  const mulB = randInt(24, 65, rng);   // scale 10 -> 2.4..6.5
  const mulRes = mulA * mulB;          // scale 100
  const divBInt = randInt(12, 25, rng); // scale 10 -> 1.2..2.5
  const divQInt = randInt(24, 68, rng); // scale 10 -> 2.4..6.8
  const divAInt = divBInt * divQInt;    // scale 100

  const timeA = { h: randInt(2, 5, rng), m: randInt(25, 45, rng) };
  const timeB = { h: randInt(1, 3, rng), m: randInt(25, 40, rng) };
  const timeSum = addTimeHM(timeA.h, timeA.m, timeB.h, timeB.m);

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
      {
        a: decToVN(decFromScaled(addA, 2)),
        op: '+',
        b: decToVN(decFromScaled(addB, 2)),
        answer: decToVN(decFromScaled(addA + addB, 2))
      },
      {
        a: decToVN(decFromScaled(subA, 2)),
        op: '–',
        b: decToVN(decFromScaled(subB, 2)),
        answer: decToVN(decFromScaled(subA - subB, 2))
      },
      {
        a: decToVN(decFromScaled(mulA, 1)),
        op: '×',
        b: decToVN(decFromScaled(mulB, 1)),
        answer: decToVN(decFromScaled(mulRes, 2))
      },
      isHk2
        ? {
            a: formatTimeHM(timeA.h, timeA.m),
            op: '+',
            b: formatTimeHM(timeB.h, timeB.m),
            answer: formatTimeHM(timeSum.hours, timeSum.minutes)
          }
        : {
            a: decToVN(decFromScaled(divAInt, 2)),
            op: ':',
            b: decToVN(decFromScaled(divBInt, 1)),
            answer: decToVN(decFromScaled(divQInt, 1))
          }
    ]
  };

  // Bài 2 (2đ): Toán lời văn — Chuyển động đều (HK2) HOẶC Tỉ số phần trăm / Tổng-Tỉ (HK1)
  let bai2;
  if (term === 'ck2') {
    const v1 = randInt(36, 48, rng);
    const v2 = randInt(42, 54, rng);
    const tMeet = [2, 2.5, 3][examIndex % 3];
    const dist = Math.round((v1 + v2) * tMeet);
    bai2 = {
      id: 'essay_2',
      type: 'math_word_problem',
      title: 'Bài 2',
      points: 2.0,
      level: 2,
      strand: 'Số và phép tính',
      pattern: 'motion_opposite',
      prompt: `Quãng đường AB dài ${dist} km. Cùng một lúc, một ô tô đi từ A đến B với vận tốc ${v1} km/giờ và một xe máy đi từ B về A với vận tốc ${v2} km/giờ. Hỏi sau bao lâu hai xe gặp nhau?`,
      visual: {
        type: 'motion_diagram',
        direction: 'opposite',
        v1: `${v1} km/giờ`,
        v2: `${v2} km/giờ`,
        distance: `${dist} km`
      },
      solutionLines: 6,
      solutionSteps: [
        { statement: 'Tổng vận tốc của hai xe là:', calculation: `${v1} + ${v2} = ${v1 + v2} (km/giờ)` },
        { statement: 'Thời gian để hai xe gặp nhau là:', calculation: `${dist} : ${v1 + v2} = ${decToVN(tMeet)} (giờ)` }
      ],
      finalAnswer: `${decToVN(tMeet)} giờ`,
      rubricNote: 'Tìm đúng tổng vận tốc: 0,75đ; Tìm đúng thời gian gặp nhau: 1,0đ; Đáp số: 0,25đ.'
    };
  } else {
    const origPrice = randInt(3, 8, rng) * 100000;
    const discPct = [10, 15, 20, 25][examIndex % 4];
    const discAmt = (origPrice * discPct) / 100;
    const finalPrice = origPrice - discAmt;
    bai2 = {
      id: 'essay_2',
      type: 'math_word_problem',
      title: 'Bài 2',
      points: 2.0,
      level: 2,
      strand: 'Số và phép tính',
      pattern: 'percent_discount',
      prompt: `Một chiếc ba lô học sinh có giá niêm yết là ${formatIntVN(origPrice)} đồng. Nhân dịp đầu năm học, cửa hàng giảm giá ${discPct}%. Hỏi sau khi giảm giá, chiếc ba lô đó bán với giá bao nhiêu tiền?`,
      solutionLines: 6,
      solutionSteps: [
        { statement: 'Số tiền được giảm là:', calculation: `${formatIntVN(origPrice)} × ${discPct} : 100 = ${formatIntVN(discAmt)} (đồng)` },
        { statement: 'Giá bán chiếc ba lô sau khi giảm là:', calculation: `${formatIntVN(origPrice)} – ${formatIntVN(discAmt)} = ${formatIntVN(finalPrice)} (đồng)` }
      ],
      finalAnswer: `${formatIntVN(finalPrice)} đồng`,
      rubricNote: 'Tính đúng số tiền giảm: 0,75đ; Tính đúng giá bán sau giảm: 1,0đ; Đáp số: 0,25đ.'
    };
  }

  // Bài 3 (2đ — M3): Hình hộp chữ nhật (HK2) hoặc Tính thuận tiện số thập phân + Hình học (HK1)
  let bai3;
  if (isHk2) {
    const boxL = randInt(8, 12, rng);
    const boxW = randInt(5, 7, rng);
    const boxH = randInt(4, 6, rng);
    const sxq = (boxL + boxW) * 2 * boxH;
    const vol = boxL * boxW * boxH;
    bai3 = {
      id: 'essay_3',
      type: 'math_geometry_problem',
      title: 'Bài 3',
      points: 2.0,
      level: 3,
      strand: 'Hình học và Đo lường',
      prompt: `Một bể cá bằng kính dạng hình hộp chữ nhật (không có nắp) có chiều dài ${boxL} dm, chiều rộng ${boxW} dm và chiều cao ${boxH} dm. Tính diện tích xung quanh và thể tích của bể cá đó.`,
      visual: {
        type: 'geometry_3d_labeled',
        shape: 'box',
        labels: { length: `${boxL} dm`, width: `${boxW} dm`, height: `${boxH} dm` }
      },
      solutionLines: 6,
      solutionSteps: [
        { statement: 'Diện tích xung quanh bể cá là:', calculation: `(${boxL} + ${boxW}) × 2 × ${boxH} = ${sxq} (dm²)` },
        { statement: 'Thể tích của bể cá là:', calculation: `${boxL} × ${boxW} × ${boxH} = ${vol} (dm³)` }
      ],
      finalAnswer: `Diện tích xung quanh: ${sxq} dm²; Thể tích: ${vol} dm³`,
      rubricNote: 'Tính đúng diện tích xung quanh: 1,0đ; Tính đúng thể tích: 0,75đ; Đáp số: 0,25đ.'
    };
  } else {
    const kDec = randInt(32, 78, rng); // 3.2..7.8
    const p1 = randInt(24, 68, rng);   // 2.4..6.8
    const p2 = 100 - p1;               // 7.6..3.2 -> sum = 10
    const resScaled = kDec * 10;       // (kDec/10) * 10 = kDec
    bai3 = {
      id: 'essay_3',
      type: 'math_expression_value',
      title: 'Bài 3',
      points: 2.0,
      level: 3,
      strand: 'Số và phép tính',
      mode: 'convenient',
      prompt: 'Tính bằng cách thuận tiện nhất:',
      rubricNote: 'Áp dụng đúng tính chất phân phối/kết hợp để tính nhanh được điểm tối đa.',
      items: [
        {
          label: 'a)',
          expr: `${decToVN(decFromScaled(kDec, 1))} × ${decToVN(decFromScaled(p1, 1))} + ${decToVN(decFromScaled(kDec, 1))} × ${decToVN(decFromScaled(p2, 1))}`,
          steps: [
            `= ${decToVN(decFromScaled(kDec, 1))} × (${decToVN(decFromScaled(p1, 1))} + ${decToVN(decFromScaled(p2, 1))})`,
            `= ${decToVN(decFromScaled(kDec, 1))} × 10 = ${decToVN(decFromScaled(resScaled, 1))}`
          ],
          answer: decToVN(decFromScaled(resScaled, 1))
        },
        {
          label: 'b)',
          expr: `0,25 × ${randInt(3, 9, rng) * 2} × 4`,
          steps: [`= (0,25 × 4) × ...`, `= 1 × ...`],
          answer: 'Tính theo đề'
        }
      ]
    };
    const midN = randInt(12, 35, rng);
    bai3.items[1] = {
      label: 'b)',
      expr: `0,25 × ${midN} × 4`,
      steps: [`= (0,25 × 4) × ${midN}`, `= 1 × ${midN} = ${midN}`],
      answer: String(midN)
    };
  }

  return { mcqs: [q1, q2, q3, q4, q5, q6, q7, q8], essays: [bai1, bai2, bai3] };
}

module.exports = { generateGrade5Math };
