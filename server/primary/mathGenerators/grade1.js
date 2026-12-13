const { createSeededRandom, shuffleWithSeed } = require('../../services/antiCheatShuffle');
const { makeNumericDistractors } = require('../exactMath');

function pick(arr, rng) {
  return arr[Math.floor(rng() * arr.length)];
}

function randInt(min, max, rng) {
  return min + Math.floor(rng() * (max - min + 1));
}

function buildNumericMcqOptions(correctVal, suffix = '', minVal = 0, maxVal = 20, rng) {
  const dists = makeNumericDistractors(correctVal, 3, minVal, maxVal, rng);
  const all = shuffleWithSeed([correctVal, ...dists], `opt_${correctVal}_${Math.floor(rng() * 1e6)}`);
  return {
    options: all.map((v) => ({ text: `${v}${suffix}` })),
    correctIndex: all.indexOf(correctVal)
  };
}

function makeGrade1Mcqs(rng, term = 'ck1', examIdx = 0) {
  const isHk2 = term === 'gk2' || term === 'ck2';
  const maxN = term === 'ck2' ? 99 : term === 'gk2' ? 20 : 10;

  // Câu 1 (M1): Đếm vật thể trực quan HOẶC số liền trước/liền sau / từ 0 đến N
  let q1;
  const q1Mode = examIdx % 3;
  if (q1Mode === 0) {
    const itemPool = [
      { item: 'fish', name: 'con cá', color: 'orange' },
      { item: 'balloon', name: 'quả bóng bay', color: 'purple' },
      { item: 'apple', name: 'quả táo', color: 'red' },
      { item: 'star', name: 'ngôi sao', color: 'yellow' }
    ];
    const obj = pick(itemPool, rng);
    const count = randInt(5, 9, rng);
    const { options, correctIndex } = buildNumericMcqOptions(count, '', 3, 10, rng);
    q1 = {
      id: 'mcq_1',
      level: 1,
      strand: 'Số và phép tính',
      points: 0.5,
      question: `Trong hình dưới đây có bao nhiêu ${obj.name}?`,
      visual: { type: 'count_items', item: obj.item, count, color: obj.color },
      options,
      correctIndex
    };
  } else if (q1Mode === 1) {
    const n = randInt(3, maxN - 2, rng);
    const askAfter = rng() > 0.5;
    const ans = askAfter ? n + 1 : n - 1;
    const { options, correctIndex } = buildNumericMcqOptions(ans, '', 0, maxN, rng);
    q1 = {
      id: 'mcq_1',
      level: 1,
      strand: 'Số và phép tính',
      points: 0.5,
      question: `Số liền ${askAfter ? 'sau' : 'trước'} của số ${n} là:`,
      options,
      correctIndex
    };
  } else {
    const total = randInt(6, 10, rng);
    const part1 = randInt(2, total - 2, rng);
    const ans = total - part1;
    const { options, correctIndex } = buildNumericMcqOptions(ans, '', 1, 9, rng);
    q1 = {
      id: 'mcq_1',
      level: 1,
      strand: 'Số và phép tính',
      points: 0.5,
      question: `Số ${total} gồm ${part1} và mấy?`,
      options,
      correctIndex
    };
  }

  // Câu 2 (M1): Phép tính cộng/trừ hoặc tìm số chưa biết
  const isAdd = rng() > 0.45;
  let a, b, ans2, q2Text;
  if (isHk2 && term === 'ck2') {
    const t1 = randInt(2, 6, rng) * 10 + randInt(1, 4, rng);
    const t2 = randInt(1, 3, rng) * 10 + randInt(1, 5, rng);
    if (isAdd) {
      a = t1; b = t2; ans2 = a + b;
      q2Text = `Kết quả của phép tính ${a} + ${b} là:`;
    } else {
      a = Math.max(t1, t2) + 10; b = Math.min(t1, t2);
      // đảm bảo không nhớ hàng đơn vị
      const uA = a % 10; const uB = b % 10;
      if (uA < uB) a = Math.floor(a / 10) * 10 + Math.max(uB, 7);
      ans2 = a - b;
      q2Text = `Kết quả của phép tính ${a} – ${b} là:`;
    }
  } else if (isAdd) {
    a = randInt(2, 6, rng);
    b = randInt(1, 10 - a, rng);
    ans2 = a + b;
    q2Text = `Kết quả của phép tính ${a} + ${b} là:`;
  } else {
    a = randInt(5, 10, rng);
    b = randInt(1, a - 1, rng);
    ans2 = a - b;
    q2Text = `Kết quả của phép tính ${a} – ${b} là:`;
  }
  const q2Opts = buildNumericMcqOptions(ans2, '', 0, maxN, rng);
  const q2 = {
    id: 'mcq_2',
    level: 1,
    strand: 'Số và phép tính',
    points: 0.5,
    question: q2Text,
    ...q2Opts
  };

  // Câu 3 (M2): Sắp xếp 4 số bé -> lớn hoặc lớn -> bé
  const numSet = new Set();
  while (numSet.size < 4) numSet.add(randInt(0, maxN, rng));
  const rawNums = Array.from(numSet);
  const asc = rng() > 0.5;
  const sorted = [...rawNums].sort((x, y) => (asc ? x - y : y - x));
  const wrong1 = [...sorted].reverse();
  const wrong2 = [sorted[1], sorted[0], sorted[2], sorted[3]];
  const wrong3 = [sorted[0], sorted[1], sorted[3], sorted[2]];
  const fmtList = (arr) => arr.join('; ');
  const q3All = shuffleWithSeed(
    [fmtList(sorted), fmtList(wrong1), fmtList(wrong2), fmtList(wrong3)],
    `q3_${examIdx}_${sorted.join('')}`
  );
  const q3 = {
    id: 'mcq_3',
    level: 2,
    strand: 'Số và phép tính',
    points: 0.5,
    question: `Các số ${fmtList(rawNums)} được sắp xếp theo thứ tự từ ${asc ? 'bé đến lớn' : 'lớn đến bé'} là:`,
    options: q3All.map((t) => ({ text: t })),
    correctIndex: q3All.indexOf(fmtList(sorted))
  };

  // Câu 4 (M2): Quy luật hình (đáp án là hình vẽ) HOẶC Nhận diện hình 1..4 HOẶC Đếm hình lưới
  let q4;
  const q4Mode = examIdx % 3;
  if (q4Mode === 0) {
    // Quy luật ABAB hoặc AAB -> 4 đáp án là hình!
    const patterns = [
      {
        seq: [
          { shape: 'circle', color: 'red' },
          { shape: 'triangle', color: 'green' },
          { shape: 'circle', color: 'red' },
          { shape: 'triangle', color: 'green' },
          { shape: 'circle', color: 'red' }
        ],
        ans: { shape: 'triangle', color: 'green' }
      },
      {
        seq: [
          { shape: 'square', color: 'blue' },
          { shape: 'circle', color: 'red' },
          { shape: 'circle', color: 'red' },
          { shape: 'square', color: 'blue' },
          { shape: 'circle', color: 'red' },
          { shape: 'circle', color: 'red' }
        ],
        ans: { shape: 'square', color: 'blue' }
      }
    ];
    const pat = patterns[examIdx % patterns.length];
    const shapePool = [
      { shape: 'rectangle', color: 'yellow' },
      { shape: 'square', color: 'blue' },
      { shape: 'circle', color: 'red' },
      { shape: 'triangle', color: 'green' }
    ];
    const opts = shuffleWithSeed(shapePool, `q4_pat_${examIdx}_${Math.floor(rng() * 1e5)}`);
    q4 = {
      id: 'mcq_4',
      level: 2,
      strand: 'Hình học và Đo lường',
      points: 0.5,
      question: 'Hình thích hợp đặt vào dấu “?” là:',
      visual: { type: 'shape_pattern', sequence: pat.seq },
      options: opts.map((s) => ({ text: '', visual: { type: 'single_shape', shape: s.shape, color: s.color } })),
      correctIndex: opts.findIndex((s) => s.shape === pat.ans.shape)
    };
  } else if (q4Mode === 1) {
    const labeled = shuffleWithSeed(
      [
        { shape: 'circle', color: 'red', vn: 'hình tròn' },
        { shape: 'triangle', color: 'green', vn: 'hình tam giác' },
        { shape: 'square', color: 'blue', vn: 'hình vuông' },
        { shape: 'rectangle', color: 'yellow', vn: 'hình chữ nhật' }
      ],
      `q4_lbl_${examIdx}_${Math.floor(rng() * 1e5)}`
    ).map((it, idx) => ({ ...it, label: `Hình ${idx + 1}` }));
    const target = pick(labeled, rng);
    const opts = shuffleWithSeed(labeled.map((l) => l.label), `q4_lo_${examIdx}`);
    q4 = {
      id: 'mcq_4',
      level: 1,
      strand: 'Hình học và Đo lường',
      points: 0.5,
      question: `Trong các hình dưới đây, ${target.vn} là:`,
      visual: { type: 'labeled_shapes', items: labeled },
      options: opts.map((t) => ({ text: t })),
      correctIndex: opts.indexOf(target.label)
    };
  } else {
    const palette = [
      { shape: 'triangle', color: 'green', vn: 'hình tam giác' },
      { shape: 'square', color: 'blue', vn: 'hình vuông' },
      { shape: 'circle', color: 'red', vn: 'hình tròn' },
      { shape: 'rectangle', color: 'yellow', vn: 'hình chữ nhật' }
    ];
    const items = Array.from({ length: 10 }, () => pick(palette, rng));
    // Đảm bảo hình hỏi có ít nhất 2 hình
    const target = palette[examIdx % 3];
    if (items.filter((x) => x.shape === target.shape).length < 2) {
      items[0] = target;
      items[4] = target;
    }
    const cnt = items.filter((x) => x.shape === target.shape).length;
    const { options, correctIndex } = buildNumericMcqOptions(cnt, '', 1, 8, rng);
    q4 = {
      id: 'mcq_4',
      level: 2,
      strand: 'Hình học và Đo lường',
      points: 0.5,
      question: `Hình dưới đây có bao nhiêu ${target.vn}?`,
      visual: { type: 'shape_grid', items },
      options,
      correctIndex
    };
  }

  // Câu 5 (M2): Hình khối 3D / Đếm khối lập phương / Vị trí không gian
  let q5;
  const q5Mode = examIdx % 3;
  if (q5Mode === 0) {
    const isBox = rng() > 0.4;
    const ansText = isBox ? 'Khối hộp chữ nhật' : 'Khối lập phương';
    const opts = shuffleWithSeed(
      ['Khối lập phương', 'Khối hộp chữ nhật', 'Hình chữ nhật', 'Hình vuông'],
      `q5_solid_${examIdx}`
    );
    q5 = {
      id: 'mcq_5',
      level: 1,
      strand: 'Hình học và Đo lường',
      points: 0.5,
      question: 'Hình dưới đây là khối gì?',
      visual: { type: 'solid_row', items: [{ kind: isBox ? 'box' : 'cube' }] },
      options: opts.map((t) => ({ text: t })),
      correctIndex: opts.indexOf(ansText)
    };
  } else if (q5Mode === 1) {
    const stacks = [
      [2, 1, 1], // 4
      [2, 2, 1], // 5
      [3, 2, 1], // 6
      [2, 1, 2]  // 5
    ];
    const cols = pick(stacks, rng);
    const totalCubes = cols.reduce((s, c) => s + c, 0);
    const { options, correctIndex } = buildNumericMcqOptions(totalCubes, '', 2, 9, rng);
    q5 = {
      id: 'mcq_5',
      level: 2,
      strand: 'Hình học và Đo lường',
      points: 0.5,
      question: 'Hình dưới đây có bao nhiêu khối lập phương?',
      visual: { type: 'cube_stack_3d', columns: cols },
      options,
      correctIndex
    };
  } else {
    const askBall = rng() > 0.5;
    const ans = askBall ? 'trên' : 'dưới';
    const opts = shuffleWithSeed(['trên', 'dưới', 'bên trái', 'bên phải'], `q5_sp_${examIdx}`);
    q5 = {
      id: 'mcq_5',
      level: 1,
      strand: 'Hình học và Đo lường',
      points: 0.5,
      question: askBall
        ? 'Quan sát tranh: Quả bóng ở …… cái bàn.'
        : 'Quan sát tranh: Cái hộp ở …… cái bàn.',
      visual: { type: 'spatial_scene', mode: 'table_ball_box' },
      options: opts.map((t) => ({ text: t })),
      correctIndex: opts.indexOf(ans)
    };
  }

  // Câu 6 (M3): Toán lời văn 1 bước hoặc phép tính giao hoán / tìm số
  let q6;
  if (examIdx % 2 === 0) {
    const a6 = randInt(4, 7, rng);
    const b6 = randInt(2, 10 - a6, rng);
    const isAdd6 = rng() > 0.45;
    const ans6 = isAdd6 ? a6 + b6 : a6 - b6;
    const text6 = isAdd6
      ? `Tổ Một có ${a6} bạn, Tổ Hai có ${b6} bạn. Cả hai tổ có tất cả bao nhiêu bạn?`
      : `Lan có ${a6} cái kẹo, Lan cho em ${b6} cái kẹo. Hỏi Lan còn lại mấy cái kẹo?`;
    const unit6 = isAdd6 ? ' bạn' : ' cái kẹo';
    const opts6 = buildNumericMcqOptions(ans6, unit6, 1, 10, rng);
    q6 = {
      id: 'mcq_6',
      level: 3,
      strand: 'Số và phép tính',
      points: 0.5,
      question: text6,
      ...opts6
    };
  } else {
    const n6 = randInt(3, 8, rng);
    const opts6 = buildNumericMcqOptions(n6, '', 0, 10, rng);
    q6 = {
      id: 'mcq_6',
      level: 2,
      strand: 'Số và phép tính',
      points: 0.5,
      question: `Số thích hợp điền vào chỗ chấm: ${n6} + 0 = 0 + …… là:`,
      ...opts6
    };
  }

  return [q1, q2, q3, q4, q5, q6];
}

function makeGrade1Essays(rng, term = 'ck1', examIdx = 0) {
  const isHk2 = term === 'ck2';

  // Bài 1 (2đ): Tính nhẩm 8 phép (6 phép 1 bước + 2 phép 2 bước)
  const calcItems = [];
  const usedExpr = new Set();
  for (let i = 0; i < 6; i += 1) {
    let expr = '';
    let ans = 0;
    for (let tries = 0; tries < 20; tries += 1) {
      const add = i % 2 === 0;
      if (isHk2) {
        const x = randInt(1, 5, rng) * 10 + randInt(1, 4, rng);
        const y = randInt(1, 3, rng) * 10 + randInt(1, 4, rng);
        expr = add ? `${x} + ${y}` : `${x + y} – ${y}`;
        ans = add ? x + y : x;
      } else if (add) {
        const x = randInt(1, 8, rng);
        const y = randInt(0, 10 - x, rng);
        expr = `${x} + ${y}`;
        ans = x + y;
      } else {
        const x = randInt(3, 10, rng);
        const y = randInt(1, x, rng);
        expr = `${x} – ${y}`;
        ans = x - y;
      }
      if (!usedExpr.has(expr)) {
        usedExpr.add(expr);
        break;
      }
    }
    calcItems.push({ expr, answer: String(ans) });
  }
  // 2 phép tính 2 bước
  const p1 = randInt(2, 5, rng);
  const p2 = randInt(1, 4, rng);
  const p3 = randInt(1, Math.max(1, 10 - p1 - p2), rng);
  calcItems.push({ expr: `${p1} + ${p2} + ${p3}`, answer: String(p1 + p2 + p3) });
  const m1 = randInt(7, 10, rng);
  const m2 = randInt(1, 3, rng);
  const m3 = randInt(1, Math.min(4, m1 - m2), rng);
  calcItems.push({ expr: `${m1} – ${m2} – ${m3}`, answer: String(m1 - m2 - m3) });

  const bai1 = {
    id: 'essay_1',
    type: 'math_calc_grid',
    title: 'Bài 1',
    points: 2.0,
    level: 1,
    strand: 'Số và phép tính',
    prompt: 'Tính:',
    rubricNote: 'Mỗi phép tính đúng được 0,25 điểm.',
    items: calcItems
  };

  // Bài 2 (2đ): Xoay vòng 5 mẫu (number_strip | compare_expr | match_calc | missing_operand | sort_numbers)
  let bai2;
  const b2Mode = examIdx % 5;
  if (b2Mode === 0) {
    const ascBlanks = [1, 4, 6, 7, 9];
    const descBlanks = [2, 3, 7, 8, 9];
    bai2 = {
      id: 'essay_2',
      type: 'math_number_strip',
      title: 'Bài 2',
      points: 2.0,
      level: 1,
      strand: 'Số và phép tính',
      prompt: 'Viết số thích hợp vào ô trống:',
      rubricNote: 'Mỗi dãy số điền đúng được 1 điểm (sai 1 số trừ 0,25 điểm).',
      strips: [
        Array.from({ length: 11 }, (_, i) => (ascBlanks.includes(i) ? null : i)),
        Array.from({ length: 11 }, (_, i) => (descBlanks.includes(i) ? null : 10 - i))
      ],
      answers: [
        '0; 1; 2; 3; 4; 5; 6; 7; 8; 9; 10',
        '10; 9; 8; 7; 6; 5; 4; 3; 2; 1; 0'
      ]
    };
  } else if (b2Mode === 1) {
    const cmpItems = [
      (() => { const x = randInt(2, 5, rng), y = randInt(1, 4, rng), z = randInt(2, 5, rng), w = randInt(1, 4, rng); const lv = x + y, rv = z + w; return { label: 'a)', left: `${x} + ${y}`, right: `${z} + ${w}`, answer: lv > rv ? '>' : lv < rv ? '<' : '=' }; })(),
      (() => { const x = randInt(1, 4, rng), y = randInt(2, 5, rng), r = randInt(4, 9, rng); const lv = x + y; return { label: 'b)', left: `${x} + ${y}`, right: `${r}`, answer: lv > r ? '>' : lv < r ? '<' : '=' }; })(),
      (() => { const x = randInt(6, 10, rng), y = randInt(1, 4, rng), z = randInt(1, 5, rng), w = randInt(1, 4, rng); const lv = x - y, rv = z + w; return { label: 'c)', left: `${x} – ${y}`, right: `${z} + ${w}`, answer: lv > rv ? '>' : lv < rv ? '<' : '=' }; })(),
      (() => { const x = randInt(3, 9, rng), y = randInt(2, 9, rng); return { label: 'd)', left: `${x}`, right: `${y}`, answer: x > y ? '>' : x < y ? '<' : '=' }; })()
    ];
    bai2 = {
      id: 'essay_2',
      type: 'math_compare',
      title: 'Bài 2',
      points: 2.0,
      level: 2,
      strand: 'Số và phép tính',
      prompt: 'Điền dấu >, <, = thích hợp vào chỗ chấm:',
      rubricNote: 'Mỗi dấu điền đúng được 0,5 điểm.',
      items: cmpItems
    };
  } else if (b2Mode === 2) {
    const results = shuffleWithSeed([3, 6, 7, 8, 9, 10], `match_${examIdx}`).slice(0, 4);
    const pairs = results.map((res, idx) => {
      if (idx % 2 === 0) {
        const x = randInt(1, res - 1, rng);
        return { left: `${x} + ${res - x}`, right: String(res) };
      }
      const x = randInt(res + 1, 10, rng);
      return { left: `${x} – ${x - res}`, right: String(res) };
    });
    const rightShuffled = shuffleWithSeed(pairs.map((p) => p.right), `mr_${examIdx}`);
    bai2 = {
      id: 'essay_2',
      type: 'math_matching',
      title: 'Bài 2',
      points: 2.0,
      level: 2,
      strand: 'Số và phép tính',
      prompt: 'Nối phép tính với kết quả đúng:',
      rubricNote: 'Mỗi phép nối đúng được 0,5 điểm.',
      leftItems: pairs.map((p) => p.left),
      rightItems: rightShuffled,
      pairs
    };
  } else if (b2Mode === 3) {
    const missItems = [
      (() => { const b = randInt(1, 4, rng), r = randInt(b + 2, 9, rng); return { label: 'a)', template: `…… + ${b} = ${r}`, answer: `${r - b} + ${b} = ${r}`, value: r - b }; })(),
      (() => { const b = randInt(1, 4, rng), r = randInt(1, 5, rng); return { label: 'b)', template: `…… – ${b} = ${r}`, answer: `${r + b} – ${b} = ${r}`, value: r + b }; })(),
      (() => { const a = randInt(2, 6, rng), r = randInt(a + 1, 10, rng); return { label: 'c)', template: `${a} + …… = ${r}`, answer: `${a} + ${r - a} = ${r}`, value: r - a }; })(),
      (() => { const a = randInt(6, 10, rng), r = randInt(1, a - 2, rng); return { label: 'd)', template: `${a} – …… = ${r}`, answer: `${a} – ${a - r} = ${r}`, value: a - r }; })()
    ];
    bai2 = {
      id: 'essay_2',
      type: 'math_missing_operand',
      title: 'Bài 2',
      points: 2.0,
      level: 2,
      strand: 'Số và phép tính',
      prompt: 'Số?',
      rubricNote: 'Mỗi số điền đúng được 0,5 điểm.',
      items: missItems
    };
  } else {
    const sSet = new Set();
    while (sSet.size < 5) sSet.add(randInt(1, 10, rng));
    const arr = Array.from(sSet);
    bai2 = {
      id: 'essay_2',
      type: 'math_sort_numbers',
      title: 'Bài 2',
      points: 2.0,
      level: 2,
      strand: 'Số và phép tính',
      prompt: `Cho các số: ${arr.join('; ')}.`,
      rubricNote: 'Mỗi phần đúng được 1 điểm.',
      numbers: arr,
      ascAnswer: [...arr].sort((a, b) => a - b).join('; '),
      descAnswer: [...arr].sort((a, b) => b - a).join('; ')
    };
  }

  // Bài 3 (1,5đ): Xoay vòng 5 mẫu (count_shapes | number_bond | spatial_fill | fact_family | count_solids)
  let bai3;
  const b3Mode = examIdx % 5;
  if (b3Mode === 0) {
    const shapeChoices = [
      { shape: 'triangle', color: 'green' },
      { shape: 'circle', color: 'red' },
      { shape: 'square', color: 'blue' }
    ];
    const grid = Array.from({ length: 10 }, () => pick(shapeChoices, rng));
    grid[0] = shapeChoices[0];
    grid[1] = shapeChoices[1];
    grid[2] = shapeChoices[2];
    const tri = grid.filter((x) => x.shape === 'triangle').length;
    const cir = grid.filter((x) => x.shape === 'circle').length;
    const sq = grid.filter((x) => x.shape === 'square').length;
    bai3 = {
      id: 'essay_3',
      type: 'math_count_shapes',
      title: 'Bài 3',
      points: 1.5,
      level: 2,
      strand: 'Hình học và Đo lường',
      prompt: 'Điền số thích hợp vào chỗ chấm:',
      rubricNote: 'Mỗi ý đúng được 0,5 điểm.',
      visual: { type: 'shape_grid', items: grid },
      template: 'Hình bên có: …… hình tam giác; …… hình tròn; …… hình vuông.',
      answer: `${tri} hình tam giác; ${cir} hình tròn; ${sq} hình vuông.`
    };
  } else if (b3Mode === 1) {
    const bonds = [
      (() => { const t = randInt(5, 8, rng), k = randInt(1, t - 1, rng); return { text: `${t} gồm ${k} và ……`, answer: `${t} gồm ${k} và ${t - k}` }; })(),
      (() => { const t = randInt(7, 9, rng), k = randInt(2, t - 2, rng); return { text: `${t} gồm …… và ${k}`, answer: `${t} gồm ${t - k} và ${k}` }; })(),
      (() => { const t = 10, k = randInt(2, 7, rng); return { text: `${t} gồm ${k} và ……`, answer: `${t} gồm ${k} và ${t - k}` }; })()
    ];
    bai3 = {
      id: 'essay_3',
      type: 'math_number_bond',
      title: 'Bài 3',
      points: 1.5,
      level: 2,
      strand: 'Số và phép tính',
      prompt: 'Số?',
      rubricNote: 'Mỗi ý đúng được 0,5 điểm.',
      visual: { type: 'dot_split', left: 5, right: 3 },
      exampleCaption: 'Ví dụ: 8 gồm 5 và 3',
      items: bonds
    };
  } else if (b3Mode === 2) {
    bai3 = {
      id: 'essay_3',
      type: 'math_spatial_fill',
      title: 'Bài 3',
      points: 1.5,
      level: 1,
      strand: 'Hình học và Đo lường',
      prompt: 'Quan sát tranh rồi viết từ trên, dưới, trái hoặc phải vào chỗ chấm:',
      rubricNote: 'Mỗi ý đúng được 0,5 điểm.',
      visual: { type: 'spatial_scene', mode: 'cross_5' },
      items: [
        { label: 'a)', text: 'Hình tròn ở phía …………… hình vuông.', answer: 'trên' },
        { label: 'b)', text: 'Hình tam giác ở phía …………… hình vuông.', answer: 'dưới' },
        { label: 'c)', text: 'Ngôi sao ở bên …………… hình vuông.', answer: 'trái' }
      ]
    };
  } else if (b3Mode === 3) {
    const a = randInt(2, 5, rng);
    const b = randInt(a + 1, 10 - a, rng);
    const c = a + b;
    bai3 = {
      id: 'essay_3',
      type: 'math_fact_family',
      title: 'Bài 3',
      points: 1.5,
      level: 3,
      strand: 'Số và phép tính',
      prompt: `Từ ba số ${a}; ${b}; ${c}, em hãy viết 3 phép tính đúng.`,
      rubricNote: 'Mỗi phép tính đúng được 0,5 điểm.',
      numbers: [a, b, c],
      rowCount: 3,
      answer: `Viết đúng 3 trong 4 phép tính: ${a} + ${b} = ${c}; ${b} + ${a} = ${c}; ${c} – ${a} = ${b}; ${c} – ${b} = ${a}.`
    };
  } else {
    const kinds = ['box', 'cube', 'cube', 'box', 'cube', 'box'];
    const shuffled = shuffleWithSeed(kinds, `solids_${examIdx}`).map((k, idx) => ({
      kind: k,
      label: String(idx + 1)
    }));
    const nCube = shuffled.filter((x) => x.kind === 'cube').length;
    const nBox = shuffled.filter((x) => x.kind === 'box').length;
    bai3 = {
      id: 'essay_3',
      type: 'math_count_solids',
      title: 'Bài 3',
      points: 1.5,
      level: 2,
      strand: 'Hình học và Đo lường',
      prompt: 'Quan sát hình rồi điền số thích hợp vào chỗ chấm:',
      rubricNote: 'Mỗi ý đúng được 0,5 điểm.',
      visual: { type: 'solid_row', items: shuffled },
      items: [
        { label: 'a)', text: 'Có …… khối lập phương.', answer: `${nCube} khối lập phương` },
        { label: 'b)', text: 'Có …… khối hộp chữ nhật.', answer: `${nBox} khối hộp chữ nhật` },
        { label: 'c)', text: 'Có tất cả …… khối.', answer: `${nCube + nBox} khối` }
      ]
    };
  }

  // Bài 4 (1,5đ): Viết phép tính thích hợp vào thanh 5 ô trống theo tranh
  const isAddPic = examIdx % 2 === 0;
  let bai4;
  if (isAddPic) {
    const themes = [
      { item: 'apple', c1: 'red', c2: 'green', n1: 'quả táo đỏ', n2: 'quả táo xanh' },
      { item: 'fish', c1: 'orange', c2: 'blue', n1: 'con cá vàng', n2: 'con cá xanh' },
      { item: 'star', c1: 'yellow', c2: 'orange', n1: 'ngôi sao vàng', n2: 'ngôi sao cam' },
      { item: 'heart', c1: 'red', c2: 'purple', n1: 'trái tim đỏ', n2: 'trái tim tím' }
    ];
    const th = themes[examIdx % themes.length];
    const g1 = randInt(3, 6, rng);
    const g2 = randInt(2, 10 - g1, rng);
    bai4 = {
      id: 'essay_4',
      type: 'math_picture_equation',
      title: 'Bài 4',
      points: 1.5,
      level: 3,
      strand: 'Số và phép tính',
      prompt: 'Viết phép tính thích hợp vào ô trống:',
      rubricNote: 'Viết đúng phép tính được 1,5 điểm (đúng phép tính sai kết quả được 1 điểm).',
      visual: {
        type: 'count_items',
        item: th.item,
        groups: [
          { count: g1, color: th.c1 },
          { count: g2, color: th.c2 }
        ]
      },
      caption: `Có ${g1} ${th.n1} và ${g2} ${th.n2}.`,
      answer: `${g1} + ${g2} = ${g1 + g2} (hoặc ${g2} + ${g1} = ${g1 + g2})`
    };
  } else {
    const subThemes = [
      { item: 'balloon', color: 'green', unit: 'quả bóng bay', action: 'bay mất', suffix: 'quả' },
      { item: 'apple', color: 'red', unit: 'quả táo', action: 'ăn hết', suffix: 'quả' },
      { item: 'cake', color: 'pink', unit: 'cái bánh', action: 'ăn hết', suffix: 'cái' }
    ];
    const th = subThemes[examIdx % subThemes.length];
    const total = randInt(7, 10, rng);
    const lost = randInt(2, 5, rng);
    bai4 = {
      id: 'essay_4',
      type: 'math_picture_equation',
      title: 'Bài 4',
      points: 1.5,
      level: 3,
      strand: 'Số và phép tính',
      prompt: 'Viết phép tính thích hợp vào ô trống:',
      rubricNote: 'Viết đúng phép tính được 1,5 điểm (đúng phép tính sai kết quả được 1 điểm).',
      visual: {
        type: 'count_items',
        item: th.item,
        groups: [{ count: total, color: th.color, crossedCount: lost }]
      },
      caption: `Có ${total} ${th.unit}, ${th.action} ${lost} ${th.suffix}.`,
      answer: `${total} – ${lost} = ${total - lost}`
    };
  }

  return [bai1, bai2, bai3, bai4];
}

function generateGrade1Math({ seed, term = 'ck1', examIndex = 0 }) {
  const rng = createSeededRandom(seed);
  const mcqs = makeGrade1Mcqs(rng, term, examIndex);
  const essays = makeGrade1Essays(rng, term, examIndex);
  return { mcqs, essays };
}

module.exports = { generateGrade1Math };
