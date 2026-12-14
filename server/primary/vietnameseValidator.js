const { getCurriculumProfile } = require('./curriculumMatrix');
const { VIET_ILLUS_IDS } = require('./vectorRenderer');

// Tập nguyên âm hàng trước tiếng Việt (e, ê, i + mọi thanh điệu ở dạng NFC)
const FRONT_VOWELS_RE = /^[eêièéẻẽẹềếểễệìíỉĩị]/i;

function normalizeNFC(str) {
  return String(str || '').normalize('NFC').trim();
}

function formatPointsVN(val) {
  const num = Number(val);
  if (!Number.isFinite(num)) return '0';
  return String(Number(num.toFixed(2))).replace('.', ',');
}

const ILLUS_KEYWORD_RULES = [
  { id: 'school_tree', keywords: ['mái trường', 'ngôi trường', 'trường học', 'sân trường', 'lớp học', 'cô giáo', 'thầy giáo', 'hoa phượng', 'cây phượng', 'cây bàng', 'tình bạn', 'bạn bè', 'cắp sách', 'đến trường', 'trống trường'] },
  { id: 'cat', keywords: ['con mèo', 'chú mèo', 'mèo con', 'mèo mướp', 'chú chó', 'con chó', 'cún con', 'thú cưng'] },
  { id: 'flower', keywords: ['bông hoa', 'vườn hoa', 'hoa đào', 'hoa mai', 'hoa cúc', 'hoa sen', 'hoa hồng', 'mùa xuân', 'cánh hoa', 'nở hoa'] },
  { id: 'house', keywords: ['gia đình', 'ngôi nhà', 'mái nhà', 'ông bà', 'cha mẹ', 'bố mẹ', 'mẹ em', 'bà ngoại', 'bà nội', 'ông nội', 'quê hương', 'làng quê', 'tổ ấm'] },
  { id: 'open_book', keywords: ['quyển sách', 'cuốn sách', 'đọc sách', 'trang sách', 'thư viện', 'học bài', 'câu chuyện', 'quyển vở'] },
  { id: 'pencil', keywords: ['bút chì', 'cây bút', 'viết chữ', 'tập viết', 'thước kẻ', 'đồ dùng học tập', 'hộp bút'] },
  { id: 'bee', keywords: ['con ong', 'chú ong', 'ong mật', 'ong vàng', 'tìm mật', 'mật ong'] },
  { id: 'butterfly', keywords: ['con bướm', 'cánh bướm', 'bươm bướm', 'chuồn chuồn'] },
  { id: 'fishbowl', keywords: ['con cá', 'cá vàng', 'bể cá', 'đàn cá', 'biển cả', 'đại dương'] },
  { id: 'duck_pond', keywords: ['con vịt', 'đàn vịt', 'ao làng', 'mặt hồ', 'con gà', 'chú gà', 'chim sẻ', 'tiếng chim'] },
  { id: 'paper_boat', keywords: ['thuyền giấy', 'con thuyền', 'chiếc thuyền', 'dòng sông', 'con suối', 'cơn mưa'] },
  { id: 'mango', keywords: ['quả xoài', 'cây xoài', 'trái cây', 'vườn cây', 'quả cam', 'quả táo', 'quả nhãn', 'quả na', 'quả bưởi'] },
  { id: 'birthday_cake', keywords: ['sinh nhật', 'bánh kem', 'ngày tết', 'bánh chưng', 'lễ hội', 'bữa tiệc'] },
  { id: 'sun', keywords: ['mặt trời', 'bình minh', 'ánh nắng', 'buổi sáng', 'mùa hè', 'hoàng hôn', 'ông mặt trời'] },
  { id: 'kite', keywords: ['cánh diều', 'thả diều', 'con diều', 'cánh đồng', 'làn gió'] }
];

function resolveIllustrationId(rawId, title, paragraphs = []) {
  const cleanRaw = String(rawId || '').trim();
  const titleLower = normalizeNFC(title).toLowerCase();
  const bodyLower = (Array.isArray(paragraphs) ? paragraphs : []).map((p) => normalizeNFC(p).toLowerCase()).join(' ');

  const scores = new Map();
  for (const rule of ILLUS_KEYWORD_RULES) {
    let score = 0;
    for (const kw of rule.keywords) {
      if (titleLower.includes(kw)) score += 3;
      if (bodyLower.includes(kw)) score += 1;
    }
    if (score > 0) scores.set(rule.id, score);
  }

  let bestId = null;
  let bestScore = 0;
  for (const [id, sc] of scores.entries()) {
    if (sc > bestScore) {
      bestScore = sc;
      bestId = id;
    }
  }

  const rawIsValid = VIET_ILLUS_IDS.includes(cleanRaw);
  const rawScore = rawIsValid ? scores.get(cleanRaw) || 0 : 0;

  // Nếu AI trả về mã hợp lệ và phù hợp từ khóa (hoặc không có mã nào khác trội rõ rệt) -> giữ nguyên
  if (rawIsValid && (rawScore > 0 || bestScore < 2)) {
    return cleanRaw;
  }
  if (bestId) return bestId;
  if (rawIsValid) return cleanRaw;
  return 'open_book';
}

/**
 * Xác định cặp quy tắc chính tả Việt Nam (c/k, g/gh, ng/ngh) từ nhãn bài tập
 */
function detectOrthographyPair(pairLabel) {
  const s = normalizeNFC(pairLabel).toLowerCase().replace(/\s+/g, '');
  if (s.includes('ngh')) return 'ng_ngh';
  if (s.includes('gh')) return 'g_gh';
  if (s.includes('c/k') || s.includes('k/c') || s === 'ck' || s === 'kc') return 'c_k';
  return null;
}

/**
 * Trích phần vần đứng ngay sau dấu chỗ trống ("..." hoặc "___") trong 1 cụm từ bài điền âm đầu
 * Ví dụ: "con ...á" -> "á", "...ế gỗ" -> "ế", "lắng ...e" -> "e"
 */
function extractRhymeAfterBlank(prompt) {
  const s = normalizeNFC(prompt);
  const m = s.match(/(?:\.{2,}|…|_{2,})\s*([a-zA-Zàáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ]+)/u);
  return m ? m[1] : '';
}

/**
 * Quy tắc chính tả tiếng Việt 100% tất định:
 * - Trước e, ê, i (mọi thanh điệu): BẮT BUỘC dùng k / gh / ngh
 * - Trước các nguyên âm còn lại: dùng c / g / ng
 */
function expectedInitialForPair(pairType, rhyme) {
  const isFront = FRONT_VOWELS_RE.test(normalizeNFC(rhyme));
  if (pairType === 'c_k') return isFront ? 'k' : 'c';
  if (pairType === 'g_gh') return isFront ? 'gh' : 'g';
  if (pairType === 'ng_ngh') return isFront ? 'ngh' : 'ng';
  return null;
}

function validateOrthographyItems(pairLabel, items, fixes) {
  const pairType = detectOrthographyPair(pairLabel);
  return (Array.isArray(items) ? items : []).map((it, idx) => {
    const prompt = normalizeNFC(it?.prompt || it?.text || '');
    let answer = normalizeNFC(it?.answer || '');
    if (pairType && prompt) {
      const rhyme = extractRhymeAfterBlank(prompt);
      if (rhyme) {
        const expected = expectedInitialForPair(pairType, rhyme);
        if (expected && answer.toLowerCase() !== expected) {
          fixes.push(
            `Sửa quy tắc chính tả (${pairLabel}) câu "${prompt}": "${answer || '?'}" → "${expected}"`
          );
          answer = expected;
        }
      }
    }
    return {
      id: it?.id || `orth_${idx + 1}`,
      prompt: prompt || '...',
      answer
    };
  });
}

function validateRhymeItems(items, fixes) {
  return (Array.isArray(items) ? items : []).map((it, idx) => {
    const prompt = normalizeNFC(it?.prompt || '');
    const correct = normalizeNFC(it?.correct || it?.answer || '');
    let distractor = normalizeNFC(it?.distractor || '');
    if (!distractor || distractor.toLowerCase() === correct.toLowerCase()) {
      distractor = correct.endsWith('n') ? `${correct.slice(0, -1)}ng` : `${correct}n`;
      fixes.push(`Bổ sung vần nhiễu khác đáp án đúng cho "${prompt}".`);
    }
    // Xáo vị trí cặp vần trong ngoặc (tránh đáp án đúng luôn đứng đầu)
    const pair = idx % 2 === 0 ? [correct, distractor] : [distractor, correct];
    return {
      id: it?.id || `rhyme_${idx + 1}`,
      prompt,
      choices: pair,
      correct,
      distractor
    };
  });
}

function validateMatchSentences(rawMatch, fixes) {
  const left = Array.isArray(rawMatch?.left) ? rawMatch.left.map(normalizeNFC).filter(Boolean) : [];
  const rightOrig = Array.isArray(rawMatch?.right)
    ? rawMatch.right.map(normalizeNFC).filter(Boolean)
    : [];

  const n = Math.min(left.length, rightOrig.length);
  if (n < 2) {
    return {
      left: left.slice(0, n),
      right: rightOrig.slice(0, n),
      pairs: left.slice(0, n).map((l, i) => ({ left: l, right: rightOrig[i] || '', leftIndex: i, rightIndex: i }))
    };
  }

  // Giả sử AI sinh cặp (left[i] khớp với rightOrig[i]), hoặc cung cấp mapping pairs.
  // Xáo cột phải sao cho không có phần tử nào nằm đối diện 1-1 ở cùng hàng (derangement)
  const L = left.slice(0, n);
  const R = rightOrig.slice(0, n);
  const perm = Array.from({ length: n }, (_, i) => (i + 1) % n);
  const shuffledRight = perm.map((origIdx) => R[origIdx]);
  const pairs = L.map((lText, leftIdx) => {
    const rightIdx = perm.indexOf(leftIdx);
    return {
      leftIndex: leftIdx,
      rightIndex: rightIdx,
      left: lText,
      right: shuffledRight[rightIdx]
    };
  });

  if (n >= 2) {
    fixes.push('Đã đảo cột phải bài nối câu để tránh xếp thẳng hàng 1–1.');
  }

  return { left: L, right: shuffledRight, pairs };
}

function buildDefaultEssayRubric(grade, totalPts) {
  if (grade >= 4) {
    return [
      { criterion: 'Bố cục rõ 3 phần (Mở bài, Thân bài, Kết bài), đúng yêu cầu đề bài', points: 2.5 },
      { criterion: 'Nội dung phong phú, chi tiết cụ thể, bộc lộ cảm xúc chân thực', points: 4.0 },
      { criterion: 'Dùng từ chính xác, đặt câu đúng ngữ pháp, có hình ảnh so sánh/nhân hóa', points: 2.0 },
      { criterion: 'Chính tả, dấu câu đúng; chữ viết sạch đẹp, trình bày khoa học', points: 1.5 }
    ];
  }
  if (grade >= 2) {
    const pts = Number(totalPts) || 4;
    return [
      { criterion: 'Viết đủ số câu theo yêu cầu, đúng chủ đề đoạn văn', points: Number((pts * 0.4).toFixed(1)) },
      { criterion: 'Nội dung rõ ràng, tự nhiên, biết diễn đạt ý mạch lạc', points: Number((pts * 0.35).toFixed(1)) },
      { criterion: 'Viết đúng chính tả, biết dùng dấu chấm, viết hoa đầu câu', points: Number((pts * 0.25).toFixed(1)) }
    ];
  }
  return [];
}

function computeVietCognitiveMatrix(readingItems, grade) {
  const levels = { m1: 0, m2: 0, m3: 0 };
  const strandMap = new Map();

  const register = (strand, level, pts) => {
    const p = Number(pts) || 0;
    const l = Number(level) || 1;
    if (l === 1) levels.m1 += p;
    else if (l === 2) levels.m2 += p;
    else levels.m3 += p;

    if (!strandMap.has(strand)) {
      strandMap.set(strand, { name: strand, m1: 0, m2: 0, m3: 0 });
    }
    const row = strandMap.get(strand);
    if (l === 1) row.m1 += p;
    else if (l === 2) row.m2 += p;
    else row.m3 += p;
  };

  readingItems.forEach((q) => {
    const strand = q.strand || (q.isLanguageKnowledge ? 'Kiến thức tiếng Việt' : 'Đọc hiểu văn bản');
    register(strand, q.level || 1, q.points || 1);
  });

  if (grade === 1) {
    register('Viết chính tả & Luyện tập', 1, 5);
    register('Viết chính tả & Luyện tập', 2, 5);
  } else if (grade <= 3) {
    register('Viết chính tả (Nghe – viết)', 1, 6);
    register('Viết đoạn văn', 3, 4);
  } else {
    register('Tập làm văn (Bài văn hoàn chỉnh)', 3, 10);
  }

  const r1 = (v) => Number(v.toFixed(2));
  return {
    levels: { m1: r1(levels.m1), m2: r1(levels.m2), m3: r1(levels.m3) },
    strands: Array.from(strandMap.values()).map((r) => ({
      name: r.name,
      m1: r1(r.m1),
      m2: r1(r.m2),
      m3: r1(r.m3)
    }))
  };
}

/**
 * Chuẩn hóa & kiểm định toàn bộ dữ liệu Micro-JSON tiếng Việt do Gemini trả về thành PrimaryExamDocument v2.
 */
function validateAndBuildVietnameseExam(raw, opts = {}) {
  const grade = Math.min(5, Math.max(1, Number(opts.grade || raw?.grade) || 1));
  const term = opts.term || raw?.term || 'ck1';
  const examNumber = Number(opts.examNumber || raw?.examNumber) || 1;
  const profile = getCurriculumProfile('vietnamese', grade, term);
  const fixes = [];

  const title = normalizeNFC(raw?.passage?.title || raw?.title || `Bài đọc số ${examNumber}`);
  const paragraphs = Array.isArray(raw?.passage?.paragraphs)
    ? raw.passage.paragraphs.map(normalizeNFC).filter(Boolean)
    : String(raw?.passage?.text || '')
        .split(/\n+/)
        .map(normalizeNFC)
        .filter(Boolean);
  const author = normalizeNFC(raw?.passage?.author || '(Sưu tầm)');
  const rawIllusId = String(raw?.passage?.illustrationId || '').trim();
  const illustrationId = resolveIllustrationId(rawIllusId, title, paragraphs);

  // Nguồn điểm chuẩn duy nhất từ curriculumMatrix
  const scoring = { ...profile.scoring };
  const readCompPts = Number(scoring.readComprehension) || (grade === 1 ? 3 : grade === 2 ? 6 : 7);
  const readAloudPts = Number(scoring.readAloud) || (grade === 1 ? 7 : grade === 2 ? 4 : 3);
  const readingTotalPts = Number(scoring.readingTotal) || 10;
  const writingTotalPts = Number(scoring.writingTotal) || 10;
  const targetWpm = profile.readingWpm || profile.readingAloudSpec?.speed || '60 tiếng/phút';

  // 1. Validate Reading Comprehension MCQs
  const expectedOptCount = grade === 1 ? 3 : 4;
  const rawMcqs = Array.isArray(raw?.readingMcqs) ? raw.readingMcqs : [];
  const mcqs = rawMcqs.map((q, idx) => {
    let options = Array.isArray(q.options)
      ? q.options
          .map((opt) => normalizeNFC(opt).replace(/^(?:\(?[A-Da-d]\s*[.):]\s*)+/, '').trim())
          .filter(Boolean)
      : [];
    while (options.length < expectedOptCount) {
      options.push(`Phương án ${String.fromCharCode(65 + options.length)}`);
    }
    if (options.length > expectedOptCount) {
      options = options.slice(0, expectedOptCount);
    }
    let correctIndex = Number.isInteger(q.correctIndex) ? q.correctIndex : 0;
    if (correctIndex < 0 || correctIndex >= expectedOptCount) correctIndex = 0;

    return {
      id: `v_mcq_${idx + 1}`,
      index: idx + 1,
      question: normalizeNFC(q.question || `Câu hỏi đọc hiểu số ${idx + 1}?`),
      options,
      correctIndex,
      points: Number(q.points) > 0 ? Number(q.points) : (grade === 1 ? (idx === 2 ? 1 : 0.5) : 0.5),
      level: Number(q.level) || (idx < 2 ? 1 : 2),
      strand: q.strand || (idx >= rawMcqs.length - 2 && grade >= 2 ? 'Kiến thức tiếng Việt' : 'Đọc hiểu văn bản'),
      explanation: normalizeNFC(q.explanation || '')
    };
  });

  // Phân bổ lại vị trí đáp án nếu toàn bộ correctIndex đều trùng 0
  if (mcqs.length >= 3 && mcqs.every((q) => q.correctIndex === mcqs[0].correctIndex)) {
    mcqs.forEach((q, idx) => {
      const target = idx % expectedOptCount;
      if (target !== q.correctIndex) {
        const tmp = q.options[target];
        q.options[target] = q.options[q.correctIndex];
        q.options[q.correctIndex] = tmp;
        q.correctIndex = target;
      }
    });
    fixes.push('Đã cân bằng phân bố đáp án A/B/C/D trong phần Đọc hiểu.');
  }

  // 2. Validate Reading Open-Ended Questions (Câu tự luận đọc hiểu + LTVC)
  const rawOpen = Array.isArray(raw?.readingOpenQuestions)
    ? raw.readingOpenQuestions
    : raw?.readingOpenQuestion
      ? [raw.readingOpenQuestion]
      : [];

  const openQuestions = rawOpen.map((oq, idx) => ({
    id: `v_open_${idx + 1}`,
    index: mcqs.length + idx + 1,
    question: normalizeNFC(oq.question || 'Em học được điều gì qua bài đọc trên?'),
    sampleAnswer: normalizeNFC(oq.sampleAnswer || oq.answer || ''),
    points: Number(oq.points) || 1,
    level: Number(oq.level) || 3,
    strand: oq.strand || 'Đọc hiểu văn bản',
    lineStyle: grade === 1 ? 'oly_4' : 'ruled',
    lineCount: Number(oq.lineCount) || (grade === 1 ? 2 : 3)
  }));

  // Chuẩn hóa tổng điểm phần Đọc hiểu khớp chính xác scoring.readComprehension (TT 27 & 89/2026)
  const readingAllItems = [...mcqs, ...openQuestions];
  if (readingAllItems.length > 0) {
    // Bước 1: Đảm bảo mọi câu đều có điểm dương hợp lệ (không NaN/undefined)
    readingAllItems.forEach((item) => {
      if (!Number.isFinite(Number(item.points)) || Number(item.points) <= 0) {
        item.points = 0.5;
      }
    });
    let currentReadSum = Number(readingAllItems.reduce((s, x) => s + Number(x.points), 0).toFixed(2));
    if (Math.abs(currentReadSum - readCompPts) > 0.01) {
      // Nếu là Lớp 1 (3đ): chuẩn 0.5 + 0.5 + 1.0 + 1.0 = 3.0đ
      if (grade === 1 && mcqs.length === 3 && openQuestions.length === 1) {
        mcqs[0].points = 0.5;
        mcqs[1].points = 0.5;
        mcqs[2].points = 1.0;
        openQuestions[0].points = 1.0;
      } else {
        // Cân chỉnh đều theo bậc 0,5 điểm để tổng khớp tuyệt đối readCompPts
        const stepUnits = Math.round(readCompPts * 2); // số đơn vị 0.5đ
        const n = readingAllItems.length;
        const baseUnits = Math.max(1, Math.floor(stepUnits / n));
        let remainder = stepUnits - baseUnits * n;
        for (let i = 0; i < n; i += 1) {
          readingAllItems[i].points = Number((baseUnits * 0.5).toFixed(2));
        }
        // Cộng phần dư ưu tiên cho câu tự luận (từ cuối lên)
        for (let i = n - 1; i >= 0 && remainder > 0; i -= 1) {
          readingAllItems[i].points = Number((readingAllItems[i].points + 0.5).toFixed(2));
          remainder -= 1;
        }
      }
      fixes.push(`Đã chuẩn hóa tổng điểm phần Đọc hiểu khớp ${formatPointsVN(readCompPts)} điểm.`);
    }
  }

  // 3. Build Writing Section + Teacher Pack theo từng khối lớp
  const writingBlocks = [];
  const answerKeyWriting = [];
  let dictationSlip = null;
  let essayRubric = [];

  if (grade === 1) {
    const copyPts = Number(scoring.writingMain) || 7;
    const copyText = normalizeNFC(
      raw?.writing?.copyText || paragraphs[0] || 'Bé chăm ngoan học giỏi, vâng lời ông bà, cha mẹ.'
    );
    const copyTitle = normalizeNFC(raw?.writing?.copyTitle || title);

    writingBlocks.push({
      type: 'viet_copy_writing',
      id: 'w_copy',
      title: '1. Chính tả (Tập chép)',
      points: copyPts,
      instruction: 'Nhìn – viết đoạn văn sau vào dòng kẻ ô li:',
      copyTitle,
      copyText,
      olyRows: 5,
      olyCols: 16
    });
    answerKeyWriting.push({
      title: '1. Chính tả (Tập chép)',
      points: copyPts,
      lines: [
        'Viết đúng mẫu chữ, đúng chính tả, trình bày sạch sẽ (sai mỗi lỗi trừ 0,25 điểm).'
      ]
    });

    const orthPairLabel = normalizeNFC(raw?.writing?.orthography?.pairLabel || 'c/k');
    const orthItems = validateOrthographyItems(
      orthPairLabel,
      raw?.writing?.orthography?.items || [],
      fixes
    );
    writingBlocks.push({
      type: 'viet_orthography_blank',
      id: 'w_orth',
      title: `2. Điền ${orthPairLabel} vào chỗ chấm:`,
      points: 1,
      pairLabel: orthPairLabel,
      items: orthItems
    });
    answerKeyWriting.push({
      title: `2. Điền ${orthPairLabel}`,
      points: 1,
      lines: [orthItems.map((it) => `${it.prompt.replace(/\.{2,}|…/g, `[${it.answer}]`)}`).join(';   ')]
    });

    const rhymeItems = validateRhymeItems(raw?.writing?.rhymes?.items || [], fixes);
    writingBlocks.push({
      type: 'viet_choose_rhyme',
      id: 'w_rhyme',
      title: '3. Chọn vần thích hợp trong ngoặc điền vào chỗ chấm:',
      points: 1.5,
      items: rhymeItems
    });
    answerKeyWriting.push({
      title: '3. Chọn vần thích hợp',
      points: 1.5,
      lines: [rhymeItems.map((it) => `${it.prompt} → ${it.correct}`).join(';   ')]
    });

    const matchData = validateMatchSentences(raw?.writing?.matchSentences || {}, fixes);
    writingBlocks.push({
      type: 'viet_match_sentences',
      id: 'w_match',
      title: '4. Nối từ ngữ ở cột A với cột B để tạo thành câu hoàn chỉnh:',
      points: 0.5,
      left: matchData.left,
      right: matchData.right,
      pairs: matchData.pairs
    });
    answerKeyWriting.push({
      title: '4. Nối câu hoàn chỉnh',
      points: 0.5,
      lines: matchData.pairs.map((p) => `${p.left} — ${p.right}`)
    });
  } else if (grade <= 3) {
    // Lớp 2–3: Chính tả (4đ) + Viết đoạn văn (6đ) = 10đ
    const dictTotalPts = Number(scoring.dictation) || 4;
    const compPts = Number(scoring.composition) || 6;
    const dictTitle = normalizeNFC(raw?.writing?.dictationTitle || `Nghe – viết: ${title}`);
    const dictText = normalizeNFC(
      raw?.writing?.dictationText || paragraphs.slice(0, 2).join(' ')
    );
    const dictAuthor = normalizeNFC(raw?.writing?.dictationAuthor || author);

    dictationSlip = {
      grade,
      title: dictTitle,
      text: dictText,
      author: dictAuthor,
      wordCount: dictText.split(/\s+/).filter(Boolean).length,
      teacherNote:
        grade === 2
          ? 'GV đọc chậm rãi từng cụm từ 2–3 tiếng (khoảng 15 phút), nhắc HS viết hoa đầu câu và tên riêng.'
          : 'GV đọc rõ ràng từng câu, cụm từ (khoảng 15 phút), chú ý các từ dễ lẫn lộn phụ âm đầu/vần.'
    };

    const dictLineStyle = grade === 2 && (term === 'gk1' || term === 'ck1') ? 'oly_4' : 'ruled';
    const orthPairLabel = normalizeNFC(raw?.writing?.orthography?.pairLabel || 'l/n hoặc s/x');
    const orthItems = validateOrthographyItems(
      orthPairLabel,
      raw?.writing?.orthography?.items || [],
      fixes
    );
    const hasOrthEx = orthItems.length > 0;
    const dictWritePts = hasOrthEx ? Math.max(2, dictTotalPts - 1) : dictTotalPts;
    const orthExPts = hasOrthEx ? Number((dictTotalPts - dictWritePts).toFixed(2)) : 0;

    writingBlocks.push({
      type: 'viet_dictation_blank',
      id: 'w_dictation',
      title: '1. Chính tả (Nghe – viết)',
      points: dictWritePts,
      instruction: `Nghe thầy (cô) đọc bài "${dictTitle}" và viết vào phần giấy dưới đây:`,
      lineStyle: dictLineStyle,
      lineCount: grade === 2 ? 7 : 8
    });

    if (hasOrthEx) {
      writingBlocks.push({
        type: 'viet_orthography_blank',
        id: 'w_orth',
        title: `2. Bài tập chính tả: Điền ${orthPairLabel} vào chỗ chấm:`,
        points: orthExPts,
        pairLabel: orthPairLabel,
        items: orthItems
      });
      answerKeyWriting.push({
        title: '1. Chính tả (Nghe – viết)',
        points: dictWritePts,
        lines: ['Viết đúng chính tả, đúng cỡ chữ, tốc độ quy định (sai 1 lỗi trừ 0,25–0,5đ). Xem Phiếu Chính tả GV.']
      });
      answerKeyWriting.push({
        title: `2. Bài tập chính tả (${orthPairLabel})`,
        points: orthExPts,
        lines: [orthItems.map((it) => `${it.prompt.replace(/\.{2,}|…/g, `[${it.answer}]`)}`).join(';   ')]
      });
    } else {
      answerKeyWriting.push({
        title: '1. Chính tả (Nghe – viết)',
        points: dictTotalPts,
        lines: ['Viết đúng chính tả, đúng cỡ chữ, trình bày sạch sẽ. Xem Phiếu Chính tả GV.']
      });
    }

    const essayPrompt = normalizeNFC(
      raw?.writing?.essayPrompt ||
        (grade === 2
          ? 'Viết đoạn văn ngắn (4 – 5 câu) kể về một việc làm tốt của em hoặc một đồ vật em yêu thích.'
          : 'Viết đoạn văn (6 – 8 câu) tả một cảnh đẹp quê hương hoặc kể lại một kỉ niệm đáng nhớ của em.')
    );
    const essayHints = Array.isArray(raw?.writing?.essayHints)
      ? raw.writing.essayHints.map(normalizeNFC).filter(Boolean)
      : [];

    writingBlocks.push({
      type: 'viet_essay_prompt',
      id: 'w_essay',
      title: hasOrthEx ? '3. Tập làm văn (Viết đoạn văn)' : '2. Tập làm văn (Viết đoạn văn)',
      points: compPts,
      prompt: essayPrompt,
      hints: essayHints,
      lineStyle: 'ruled',
      lineCount: grade === 2 ? 8 : 10
    });

    essayRubric =
      Array.isArray(raw?.writing?.essayRubric) && raw.writing.essayRubric.length >= 2
        ? raw.writing.essayRubric
        : buildDefaultEssayRubric(grade, compPts);

    answerKeyWriting.push({
      title: 'Tập làm văn (Viết đoạn văn)',
      points: compPts,
      lines: essayRubric.map((r) => `• ${r.criterion}: ${formatPointsVN(r.points)} điểm`)
    });
  } else {
    // Lớp 4–5: 100% Bài văn hoàn chỉnh (10đ) + Rubric 4 tiêu chí
    const essayPts = Number(scoring.essay) || 10;
    const essayChoices = Array.isArray(raw?.writing?.essayChoices) && raw.writing.essayChoices.length > 0
      ? raw.writing.essayChoices.map(normalizeNFC).filter(Boolean)
      : [
          normalizeNFC(
            raw?.writing?.essayPrompt ||
              (grade === 4
                ? 'Hãy viết bài văn miêu tả một cây cối (hoặc con vật) mà em yêu thích.'
                : 'Hãy viết bài văn tả một cảnh đẹp thiên nhiên hoặc một người thân đã để lại cho em nhiều ấn tượng sâu sắc.')
          )
        ];

    const essayHints = Array.isArray(raw?.writing?.essayHints)
      ? raw.writing.essayHints.map(normalizeNFC).filter(Boolean)
      : [
          'Mở bài: Giới thiệu đối tượng miêu tả / câu chuyện.',
          'Thân bài: Miêu tả chi tiết theo trình tự hợp lí, kết hợp hình ảnh so sánh, nhân hóa.',
          'Kết bài: Nêu tình cảm, suy nghĩ của em.'
        ];

    writingBlocks.push({
      type: 'viet_essay_prompt',
      id: 'w_essay_full',
      title: essayChoices.length > 1 ? 'Đề bài (Em chọn 1 trong các đề sau để viết bài văn):' : 'Đề bài:',
      points: essayPts,
      prompt: essayChoices[0],
      choices: essayChoices,
      hints: essayHints,
      lineStyle: 'ruled',
      lineCount: grade === 4 ? 18 : 22
    });

    essayRubric =
      Array.isArray(raw?.writing?.essayRubric) && raw.writing.essayRubric.length >= 3
        ? raw.writing.essayRubric
        : buildDefaultEssayRubric(grade, essayPts);

    answerKeyWriting.push({
      title: 'Kiểm tra Viết (Bài văn hoàn chỉnh)',
      points: essayPts,
      lines: essayRubric.map((r) => `• ${r.criterion}: ${formatPointsVN(r.points)} điểm`)
    });
  }

  // 4. Teacher Pack: Phiếu Đọc thành tiếng (dùng chung bài đọc hoặc đoạn trích của bài đọc)
  const loudExcerpt = normalizeNFC(
    raw?.readingLoud?.excerpt || paragraphs.slice(0, grade === 1 ? 2 : 3).join('\n')
  );
  const oralQuestion = normalizeNFC(
    raw?.readingLoud?.oralQuestion ||
      mcqs[0]?.question ||
      'Em thích nhất chi tiết nào trong đoạn vừa đọc? Vì sao?'
  );
  const oralAnswer = normalizeNFC(
    raw?.readingLoud?.oralAnswer ||
      (mcqs[0] ? mcqs[0].options[mcqs[0].correctIndex] : 'Học sinh trả lời đúng ý, diễn đạt rõ ràng.')
  );

  const teacherPack = {
    readingSlip: {
      grade,
      points: readAloudPts,
      targetWpm,
      title,
      author,
      excerpt: loudExcerpt,
      oralQuestion,
      oralAnswer,
      scoringGuide: [
        `Đọc vừa đủ nghe, rõ ràng, tốc độ khoảng ${targetWpm}: ${formatPointsVN(readAloudPts * 0.5)} điểm`,
        `Ngắt nghỉ hơi đúng dấu câu, diễn cảm phù hợp: ${formatPointsVN(readAloudPts * 0.25)} điểm`,
        `Trả lời đúng câu hỏi tìm hiểu nội dung đoạn đọc: ${formatPointsVN(readAloudPts * 0.25)} điểm`
      ]
    },
    dictationSlip,
    essayRubric
  };

  const doc = {
    schemaVersion: 2,
    subject: 'vietnamese',
    grade,
    term: profile.term,
    examNumber,
    scoring,
    meta: {
      title: `ĐỀ KIỂM TRA ${profile.termLabel}`,
      academicYear: opts.academicYear || '2026 – 2027',
      durationMinutes: profile.durationMinutes,
      schoolName: opts.schoolName || '',
      authorHeader: opts.authorHeader || '',
      scoreSummary:
        profile.scoreFormula ||
        `Đọc (${formatPointsVN(readCompPts)}đ hiểu + ${formatPointsVN(readAloudPts)}đ đọc thành tiếng = ${formatPointsVN(readingTotalPts)}đ) • Viết (${formatPointsVN(writingTotalPts)}đ)`
    },
    paperConfig: profile.paperConfig,
    cognitiveMatrix: computeVietCognitiveMatrix(readingAllItems, grade),
    sections: [
      {
        id: 'part_a_reading',
        title: `A. KIỂM TRA ĐỌC (${formatPointsVN(readCompPts)} điểm đọc hiểu + ${formatPointsVN(readAloudPts)} điểm đọc thành tiếng)`,
        kind: 'viet_reading',
        points: readCompPts,
        passage: {
          title,
          paragraphs,
          author,
          visual: { type: 'viet_illustration', illustrationId, id: illustrationId }
        },
        mcqs,
        openQuestions
      },
      {
        id: 'part_b_writing',
        title: `B. KIỂM TRA VIẾT (${formatPointsVN(writingTotalPts)} điểm)`,
        kind: 'viet_writing',
        points: writingTotalPts,
        items: writingBlocks
      }
    ],
    teacherPack,
    answerKey: {
      readingMcqs: mcqs.map((q) => ({
        index: q.index,
        letter: String.fromCharCode(65 + q.correctIndex),
        text: q.options[q.correctIndex],
        points: q.points
      })),
      readingOpen: openQuestions.map((oq) => ({
        index: oq.index,
        sampleAnswer: oq.sampleAnswer,
        points: oq.points
      })),
      writing: answerKeyWriting
    }
  };

  return {
    exam: doc,
    fixes
  };
}

module.exports = {
  detectOrthographyPair,
  extractRhymeAfterBlank,
  expectedInitialForPair,
  validateOrthographyItems,
  validateAndBuildVietnameseExam
};
